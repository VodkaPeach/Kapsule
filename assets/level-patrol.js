'use strict';
window.LD.readerModule(() => {
  const L = window.LD,
    { xy, clamp, pointAt, heading } = L;
  const mod = (x, n) => ((x % n) + n) % n;
  const blend = (p, a, b, c, t) =>
    0.5 * (2 * a + (b - p) * t + (2 * p - 5 * a + 4 * b - c) * t * t + (-p + 3 * a - 3 * b + c) * t * t * t);
  function routePart(route, i, j) {
    const list = route.points,
      n = list.length,
      a = xy(list[i]),
      b = xy(list[j]);
    if (route.style !== 'smooth' || n < 3 || L.dist(a, b) === 0) return [a, b];
    const step = mod(j - i, n) === 1 ? 1 : -1;
    const at = (i) => xy(list[route.mode === 'loop' ? mod(i, n) : clamp(i, 0, n - 1)]);
    const p = at(i - step),
      q = at(j + step);
    const ps = [a];
    for (let k = 1; k < 24; k++)
      ps.push([0, 1].map((axis) => blend(p[axis], a[axis], b[axis], q[axis], k / 24)));
    ps.push(b);
    return ps;
  }
  function routePath(route) {
    const ps = [xy(route.points[0])],
      n = route.points.length;
    for (let i = 0; i < n - (route.mode === 'loop' ? 0 : 1); i++)
      ps.push(...routePart(route, i, (i + 1) % n).slice(1));
    return ps;
  }
  function itinerary(route, job) {
    const n = route.points.length,
      back = (job.direction || route.direction) === 'reverse';
    const start = clamp(job.start ?? route.start ?? (back ? n - 1 : 0), 0, n - 1),
      direction = back ? -1 : 1;
    if (route.mode === 'loop') return Array.from({ length: n + 1 }, (_, i) => mod(start + i * direction, n));
    if (route.mode === 'pingpong') {
      const period = 2 * n - 2;
      return Array.from(
        { length: period + 1 },
        (_, i) => n - 1 - Math.abs(mod(start + i * direction, period) - (n - 1))
      );
    }
    return Array.from({ length: back ? start + 1 : n - start }, (_, i) => start + i * direction);
  }
  function compileTrack(route, job = {}, actor = {}, item, level) {
    const path = itinerary(route, job),
      phases = [],
      visits = [],
      points = route.points,
      repeat = route.mode === 'loop' || route.mode === 'pingpong';
    const attr = item?.attrs?.find((a) => a.key === job.speedAttr);
    const factor = attr?.unit === 'm/s' || attr?.unit === '米/秒' ? 1 / (level?.meters || 1) : 1;
    const value = Number(actor.attrs?.[job.speedAttr] ?? attr?.value) * factor;
    const normal = job.speed || (L.positive(value) ? value : route.speed || 1);
    const delay = job.delay || 0,
      offset = job.offset ?? route.offset ?? 0;
    let duration = 0,
      angle = actor.angle || 0;
    const stage = (len, spec) => {
      if (len > 0) {
        phases.push({ ...spec, from: duration, to: duration + len });
        duration += len;
      }
    };
    for (let i = 0; i < path.length; i++) {
      const a = path[i],
        b = path[i + 1],
        p = points[a],
        more = b != null;
      if (!more && repeat) break;
      const line = more ? L.pathSampler(routePart(route, a, b)) : null;
      const face = p.angle ?? (i === 0 && line ? line.sample(0).angle : angle);
      visits.push({ time: duration, point: p, index: a });
      const hold = { pos: xy(p), angle: face, point: p, index: a };
      stage(p.wait || 0, hold);
      if (more) {
        if (line.length) {
          stage(line.length / (p.speed || normal), { line, index: a, point: p, end: b });
          angle = line.sample(line.length).angle;
        } else angle = face;
      } else angle = face;
    }
    const last = points[path.at(-1)];
    function at(time) {
      const start = Math.max(0, time - delay) + offset;
      const t = repeat && duration > 0 ? mod(start, duration) : Math.min(duration, start);
      let lo = 0,
        hi = phases.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (phases[mid].to <= t) lo = mid + 1;
        else hi = mid;
      }
      const unit = phases[lo],
        point = unit?.point || last;
      const pose = unit?.line
        ? unit.line.sample(unit.line.length * clamp((t - unit.from) / (unit.to - unit.from), 0, 1))
        : { p: unit?.pos || xy(last), angle: unit?.angle ?? angle };
      return {
        x: pose.p[0],
        y: pose.p[1],
        angle: job.follow === false ? actor.angle || 0 : pose.angle,
        point: point.id,
        index: unit?.index ?? path.at(-1),
        waiting: time < delay || !unit?.line,
        ended: !repeat && start >= duration
      };
    }
    // Half-open intervals prevent duplicate events on pause, seek or a shared endpoint.
    function arrivals(from, to, limit = 10000) {
      const list = [];
      if (to < delay || to < from) return list;
      const first = repeat && duration ? Math.max(0, Math.floor((from - delay + offset) / duration)) : 0;
      const end = repeat && duration ? Math.floor((to - delay + offset) / duration) : 0;
      for (let n = 0; n <= end - first && list.length < limit && n <= limit; n++)
        for (const v of visits) {
          const i = first + n;
          const time = delay + i * duration + v.time - offset;
          if (time >= delay && time > from && time <= to && list.length < limit) list.push({ ...v, time });
        }
      return list;
    }
    return { at, arrivals, phases, visits, path, duration, delay, offset, route, job, actor, normal };
  }
  function tracks(sc) {
    const routes = L.byId(sc.d.routes);
    return sc.d.patrols
      .filter((job) => job.enabled !== false && sc.map.has(job.objectId) && routes.has(job.routeId))
      .map((job) => {
        const o = sc.map.get(job.objectId);
        return compileTrack(routes.get(job.routeId), job, o, sc.items.get(o.capsuleId), sc.level);
      });
  }
  function poses(tracks, t) {
    const map = new Map();
    for (const track of tracks) map.set(track.actor.id, { ...track.actor, ...track.at(t) });
    return map;
  }
  function copyRoute(r, fields = {}) {
    return { ...structuredClone(r), id: L.id(), name: r.name + ' 副本', ...fields };
  }
  // A move across decks preserves the patrol on an independent copy. Other actors keep the source route.
  function transferPatrols(d, ids, floorId) {
    const remap = new Map(),
      layer = d.layers.find((l) => l.floorId === floorId && l.name === '路线');
    for (const job of d.patrols)
      if (ids.has(job.objectId)) {
        if (!remap.has(job.routeId)) {
          const a = d.routes.find((r) => r.id === job.routeId);
          const next = copyRoute(a, { floorId, layerId: layer?.id || '' });
          d.routes.push(next);
          remap.set(job.routeId, next.id);
        }
        job.routeId = remap.get(job.routeId);
      }
  }
  Object.assign(L, {
    routePart,
    routePath,
    itinerary,
    compileTrack,
    tracks,
    poses,
    copyRoute,
    transferPatrols
  });
});
