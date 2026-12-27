'use strict';
(function pathQuery() {
  const L = window.LD;
  L.pathQuery = pathQuery;
  const { xy, point, dist, hit, placed, byId, box, rect, pointAt } = L;
  const modes = {
    distance: '最短距离',
    time: '最短时间',
    stealth: '低暴露',
    reach: '可达范围',
    timed: '限时可达'
  };
  const compare = (a, b) => a.score - b.score || a.tie - b.tie || a.key - b.key;
  class Frontier {
    rows = [];
    push(a) {
      let i = this.rows.length;
      while (i) {
        const parent = (i - 1) >> 1;
        if (compare(a, this.rows[parent]) >= 0) break;
        this.rows[i] = this.rows[parent];
        i = parent;
      }
      this.rows[i] = a;
    }
    pop() {
      const rows = this.rows,
        first = rows[0],
        tail = rows.pop();
      if (rows.length) {
        let i = 0;
        while (i * 2 + 1 < rows.length) {
          let j = i * 2 + 1;
          if (rows[j + 1] && compare(rows[j + 1], rows[j]) < 0) j++;
          if (compare(rows[j], tail) >= 0) break;
          rows[i] = rows[j];
          i = j;
        }
        rows[i] = tail;
      }
      return first;
    }
  }
  function pathConfig(sc, opt = {}) {
    const d = sc.d,
      levelId = sc.level.id;
    const stored = opt.model || d.players.find((a) => a.id === opt.playerId);
    const model = L.player(sc, stored),
      mode = model.modes.find((a) => a.id === opt.mode) || model.modes[0];
    const paths = d.passages.filter((a) => a.levelId === levelId);
    const q = {
      items: new Map(),
      states: new Map(Object.entries(model.states || {})),
      resources: new Map((model.resources || []).map((a) => [a.key, a.amount])),
      attributes: new Map(Object.entries(model.attributes || {})),
      t: opt.time || 0,
      doors: new Map(),
      regions: new Set(),
      paths: new Map()
    };
    for (const a of model.inventory || []) q.items.set(a.itemId, (q.items.get(a.itemId) || 0) + a.count);
    const notes = [],
      chosen = new Set();
    const change = (k, id, state) => {
      const door = k === 'door' ? id : paths.find((a) => a.id === id)?.doorId;
      if (k === 'passage') q.paths.set(id, state);
      if (door) {
        q.doors.set(door, state);
        for (const a of paths) if (a.doorId === door) q.paths.set(a.id, state);
      }
    };
    for (const a of paths) change('passage', a.id, a.initial || 'open');
    for (const a of opt.setup || []) {
      if (a.type === 'item') q.items.set(a.ref, a.value);
      if (a.type === 'state') q.states.set(a.key, a.value);
      if (a.type === 'resource') q.resources.set(a.key, a.value);
    }
    // Apply only explicitly selected, currently satisfied opening assumptions. No event chain runs here.
    for (const t of d.triggers) {
      if (t.levelId !== levelId || t.enabled === false || !opt.openers?.includes(t.id)) continue;
      if (L.evaluateCondition(t.condition, q) !== true) {
        notes.push(t.name + ' · 开门条件未满足或待判断');
        continue;
      }
      for (const a of t.responses)
        if (a.type === 'open' && ['object', 'passage'].includes(a.target.kind)) {
          change(a.target.kind === 'passage' ? 'passage' : 'door', a.target.ref, 'open');
          notes.push(t.name + ' · 假设已开门');
        }
    }
    for (const a of opt.setup || [])
      if (a.type === 'door' || a.type === 'passage') {
        change(a.type, a.ref, a.value);
        for (const p of paths) if (a.type === 'door' ? p.doorId === a.ref : p.id === a.ref) chosen.add(p.id);
      }
    for (const a of paths)
      if (a.condition && !chosen.has(a.id) && q.paths.get(a.id) === 'open') {
        change('passage', a.id, 'closed');
        notes.push(a.name + ' · 文字条件未确认，按关闭计算');
      }
    return { model, mode, q, paths, notes };
  }
  function pathSpace(sc, opt = {}) {
    const config = pathConfig(sc, opt);
    const { model, q, paths } = config;
    const track = L.poses(L.tracks(sc), q.t);
    const overrides = new Map((opt.enemies || []).map((a) => [a.objectId, a]));
    const rows = sc.rows
      .filter((o) => o.id !== model.objectId && o.enabled !== false && placed(o))
      .map((o) => {
        const pos = overrides.get(o.id);
        let a = track.get(o.id) || o;
        if (pos) a = { ...a, x: pos.x, y: pos.y, angle: pos.angle ?? a.angle };
        if (q.doors.has(o.id)) {
          const closed = q.doors.get(o.id) !== 'open';
          return {
            ...a,
            blockPlayer: closed,
            blockEnemy: closed,
            blockSight: closed,
            blockShot: closed,
            color: closed ? '#b94b38' : a.color
          };
        }
        return a;
      });
    const map = byId(rows),
      world = L.space(sc, { rows }),
      size = Math.max(sc.level.grid * 4, 0.001);
    const ground = new L.Index(
      rows.filter((o) => o.speed && o.speed !== 1),
      size
    );
    const speedAt = (p) =>
      ground.query(L.around(p, 0)).reduce((v, o) => (hit(o, p) ? v * o.speed : v), config.mode.speed);
    const sensors = [];
    for (const o of rows)
      for (const r of o.ranges || [])
        if (r.block === 'sight' && !r.disabled) {
          const { center, radius } = L.rangeGeometry(o, r);
          sensors.push({ kind: 'rect', x: center[0], y: center[1], w: radius * 2, h: radius * 2, o, r });
        }
    const views = new L.Index(sensors, size);
    const riskAt = (p) =>
      views.query(L.around(p, 0)).some(({ o, r }) => L.inRange(world, o, r, p, model.objectId));
    const gates = [];
    for (const a of paths) {
      const from = map.get(a.from),
        to = map.get(a.to),
        door = map.get(a.doorId);
      if (!from || !to) continue;
      if (door) {
        const normal = L.rotate(door.w <= door.h ? [1, 0] : [0, 1], door.angle || 0);
        const side = (p) => normal[0] * (p[0] - door.x) + normal[1] * (p[1] - door.y);
        const direction = side(xy(to)) >= side(xy(from)) ? 1 : -1;
        gates.push({ a, door, side: (p) => direction * side(p) });
      } else gates.push({ a, from, to });
    }
    function toll(p, b) {
      let seconds = 0;
      for (const { a, door, side, from, to } of gates) {
        let forward, back;
        if (door) {
          const entry = side(p),
            exit = side(b);
          forward = entry < 0 && exit >= 0;
          back = entry >= 0 && exit < 0;
          if (!(forward || back) || !L.crosses(door, p, b)) continue;
        } else {
          forward = hit(from, p) && !hit(to, p) && hit(to, b);
          back = hit(to, p) && !hit(from, p) && hit(from, b);
          if (!forward && !back) continue;
        }
        if ((back && a.oneWay) || q.paths.get(a.id) !== 'open') return Infinity;
        seconds += a.cost ?? 1;
      }
      return seconds;
    }
    return { ...config, world, sensors, speedAt, riskAt, toll, rows };
  }
  function straight(points) {
    const out = [];
    for (const p of points) {
      while (out.length > 1) {
        const a = out.at(-2),
          b = out.at(-1);
        if (dist(b, L.nearest(b, a, p)) > 1e-8) break;
        out.pop();
      }
      out.push(p);
    }
    return out;
  }
  const moves = [
    [-1, 0],
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ];
  // Exact endpoints with an eight-neighbour lattice anchored at the start. Costs belong to swept edges.
  function* findPath(sc, opt) {
    const kind = opt.kind || 'distance',
      range = ['reach', 'timed'].includes(kind),
      start = opt.start,
      end = opt.end;
    const step = opt.step ?? sc.level.grid;
    if (!point(start) || (!range && !point(end))) throw Error('请在平面指定起点和终点');
    if (!L.positive(step) || !Object.hasOwn(modes, kind)) throw Error('请选择查询方式和正数步长');
    if (kind === 'timed' && !L.nonnegative(opt.seconds)) throw Error('请给出时间上限');
    const env = opt.environment || pathSpace(sc, opt),
      { model, world, notes, sensors } = env;
    const target = opt.targetId && sc.map.get(opt.targetId);
    const blocker = env.blocker || ((p, b) => L.travelBlock(world, p, b, model, model.objectId));
    for (const [label, p] of [
      ['起点', start],
      ['终点', end]
    ])
      if (label === '起点' || (!range && !target)) {
        const o = blocker(p, p);
        if (o) throw Error(label + '受阻 · ' + (o.name || sc.name(o)));
      }
    if (kind === 'stealth' && !sensors.length) throw Error('本层未配置视野范围，无法计算低暴露路径');
    const bounds =
      opt.bounds ||
      (sc.level.boundary
        ? box(sc.level.boundary)
        : L.pad(
            box([start, ...(point(end) ? [end] : []), ...env.rows.flatMap((o) => rect(L.bounds(o)))]),
            Math.max(6 * step, 5 * sc.level.grid)
          ));
    const left = Math.floor((bounds.l - start[0]) / step),
      top = Math.floor((bounds.t - start[1]) / step);
    const w = Math.ceil((bounds.r - start[0]) / step) - left + 1,
      h = Math.ceil((bounds.b - start[1]) / step) - top + 1;
    const size = w * h;
    if (!Number.isSafeInteger(size) || size < 1 || size > 160000)
      throw Error('计算范围超过 16 万格，请增大步长或缩小查询范围');
    const frontier = new Frontier(),
      best = new Array(size + 1),
      reached = [],
      done = new Uint8Array(size + 1);
    const index = (x, y) => (y - top) * w + x - left;
    const pointFor = (x, y) => [start[0] + x * step, start[1] + y * step];
    const first = {
      p: start,
      x: 0,
      y: 0,
      key: index(0, 0),
      score: 0,
      tie: 0,
      time: 0,
      distance: 0,
      toll: 0,
      risk: 0
    };
    best[first.key] = first;
    frontier.push(first);
    const limit = kind === 'timed' ? opt.seconds : Infinity;
    const result = {
      kind,
      step,
      bounds,
      notes,
      reached,
      model: model.name,
      mode: env.mode.name,
      hasSight: !!sensors.length
    };
    let count = 0;
    while (frontier.rows.length) {
      const a = frontier.pop();
      if (done[a.key]) continue;
      done[a.key] = 1;
      if (++count % 40 === 1) yield { count, size, step: '搜索' + modes[kind] };
      const goal =
        !range &&
        (target
          ? L.nearestWithin(target, a.p) <= model.reach &&
            !L.blocked(world, a.p, end, 'direct', new Set([model.objectId, target.id]))
          : a.key === size || dist(a.p, end) < 1e-8);
      if (!range && goal) {
        const points = [],
          segments = [];
        for (let b = a; b; b = b.prev) {
          points.push(b.p);
          if (b.prev) segments.push({ from: b.prev.p, to: b.p, risk: b.risk > b.prev.risk });
        }
        return {
          ...result,
          count,
          points: straight(points.reverse()),
          segments: segments.reverse(),
          time: a.time,
          distance: a.distance,
          toll: a.toll,
          exposure: sensors.length ? a.risk : null
        };
      }
      if (range) reached.push({ p: a.p, time: a.time });
      function relax(x, y, key, p) {
        if (done[key]) return;
        const length = dist(a.p, p);
        if (!length) return;
        const distance = a.distance + length * sc.level.meters;
        if (kind === 'distance' && best[key] && distance > best[key].distance + 1e-9) return;
        if (blocker(a.p, p)) return;
        const toll = env.toll(a.p, p);
        if (!Number.isFinite(toll)) return;
        const mid = pointAt(a.p, p, 0.5);
        const dt = length / env.speedAt(mid) + toll,
          time = a.time + dt;
        if (!Number.isFinite(time) || time > limit + 1e-9) return;
        const risk = a.risk + (sensors.length && env.riskAt(mid) ? dt : 0);
        const score = kind === 'distance' ? distance : kind === 'stealth' ? risk : time;
        const next = {
          p,
          key,
          x,
          y,
          time,
          distance,
          risk,
          toll: a.toll + toll,
          score,
          tie: ['distance', 'stealth'].includes(kind) ? time : distance,
          prev: a
        };
        if (best[key] && compare(next, best[key]) >= 0) return;
        best[key] = next;
        frontier.push(next);
      }
      if (!range && dist(a.p, end) <= step * Math.SQRT2 + 1e-7) relax(0, 0, size, end);
      for (const [dx, dy] of moves) {
        const x = a.x + dx,
          y = a.y + dy;
        if (x < left || y < top || x >= left + w || y >= top + h) continue;
        relax(x, y, index(x, y), pointFor(x, y));
      }
    }
    return { ...result, count, points: [], unreachable: !range };
  }
  function suggestedRoute(sc, result, name) {
    if (!result.points || result.points.length < 2) throw Error('请先找到一条有不同起终点的路线');
    return {
      id: L.id(),
      levelId: sc.level.id,
      floorId: sc.floor.id,
      name: name || modes[result.kind] + '建议',
      style: 'polyline',
      mode: 'once',
      points: result.points.map(([x, y]) => ({ id: L.id(), x, y }))
    };
  }
  Object.assign(L, { pathModes: modes, pathConfig, pathSpace, findPath, suggestedRoute });
})();
