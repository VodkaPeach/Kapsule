'use strict';
window.LD.readerModule(() => {
  const L = window.LD;
  const valueAt = (rows, key) => rows?.find((a) => a.name === key)?.value;
  function quantities(map, before, caption) {
    return [...map].map(([id, value]) => ({
      id,
      name: caption ? caption(id) : id,
      value,
      start: before?.get(id) ?? 0
    }));
  }
  function counts(rows, getId, name) {
    const byKey = new Map();
    for (const row of rows) {
      const id = getId(row);
      if (!id) continue;
      if (!byKey.has(id)) byKey.set(id, { id, name: name(id), count: 0 });
      byKey.get(id).count++;
    }
    return [...byKey.values()];
  }
  function sightIntervals(frames, configured, name, hazards = false) {
    const sensors = new Map();
    let exposure = 0,
      entries = 0,
      safe = 0,
      multi = 0,
      clear = 0,
      overlap = 0;
    for (const [i, a] of frames.entries()) {
      const prev = frames[i - 1],
        duration = (frames[i + 1]?.t ?? a.t) - a.t;
      const exposed = a.exposure.length;
      for (const id of a.exposure) {
        if (!sensors.has(id)) sensors.set(id, { id, name: name(id), seconds: 0, count: 0 });
        const row = sensors.get(id);
        if (!prev?.exposure.includes(id)) row.count++;
        row.seconds += duration;
      }
      if (exposed && !prev?.exposure.length) entries++;
      if (exposed) exposure += duration;
      clear = exposed || a.danger ? 0 : clear + duration;
      overlap = exposed > 1 ? overlap + duration : 0;
      safe = Math.max(safe, clear);
      multi = Math.max(multi, overlap);
    }
    const stats =
      configured || sensors.size
        ? { exposure, entries, safe, multi }
        : { exposure: null, entries: null, safe: hazards ? safe : null, multi: null };
    return { ...stats, sensors: [...sensors.values()] };
  }
  // A door crossing requires a change of side. Standing inside a doorway does not count again at every frame.
  function passages(w, source, log) {
    const stats = [];
    const explicit = log.filter((a) => a.type === 'passage');
    for (const a of w.d.passages) {
      if (!w.q.initialized.has(a.levelId)) continue;
      const door = w.maps.objects.get(a.doorId),
        from = w.maps.objects.get(a.from),
        to = w.maps.objects.get(a.to);
      let count = explicit.filter((e) => e.passageId === a.id).length;
      const physical = door && L.placed(door) && from.floorId === to.floorId && L.placed(from) && L.placed(to);
      if (physical) {
        const o = w.geometry(door.floorId).sc.map.get(door.id);
        const dir = L.sub(L.xy(to), L.xy(from));
        const side = (p) => Math.sign((p[0] - o.x) * dir[0] + (p[1] - o.y) * dir[1]);
        let last = 0,
          hit = false;
        for (const [i, { q }] of source.entries()) {
          const prev = source[i - 1]?.q;
          if (
            !prev ||
            q.floorId !== door.floorId ||
            prev.floorId !== q.floorId ||
            (q.distance === prev.distance && L.dist(q.pos, prev.pos) > 0)
          ) {
            last = 0;
            hit = false;
            continue;
          }
          last ||= side(prev.pos);
          hit ||= L.crosses(o, prev.pos, q.pos);
          const next = side(q.pos);
          if (next && last && next !== last) {
            if (hit) count++;
            hit = false;
          }
          if (!L.hit(o, q.pos) && !L.crosses(o, prev.pos, q.pos)) hit = false;
          if (next) last = next;
        }
      }
      stats.push({
        id: a.id,
        name: a.name,
        shortcut: [a.type, a.name].some((s) => s?.includes('捷径')),
        count,
        physical: !!physical,
        open: w.q.paths.get(a.id) === 'open'
      });
    }
    return stats;
  }
  function report(w) {
    const q = w.q,
      src = w.frames.slice(0, w.cursor + 1);
    const log = JSON.parse(JSON.stringify(w.log.slice(0, q.logEnd))),
      name = (id) => w.name(id) || id;
    const resources = quantities(q.resources, w.initial.resources);
    const frames = src.map(({ q: a, exposure }) => ({
      t: a.t,
      p: [...a.pos],
      floorId: a.floorId,
      transit: a.transit,
      distance: a.distance,
      exposure: [...exposure],
      resources: resources.map(({ id }) => a.resources.get(id) ?? 0)
    }));
    const floors = new Set(frames.map((a) => a.floorId)),
      hazards = new Set();
    let configured = false;
    for (const id of floors) {
      const sc = w.geometry(id).sc;
      for (const o of sc.rows) {
        if (o.ranges?.some((r) => r.block === 'sight') && o.id !== w.model.objectId) configured = true;
        if (o.use === '危险区域') hazards.add(o.id);
      }
    }
    for (const [i, { q: a }] of src.entries()) frames[i].danger = [...a.regions].some((id) => hazards.has(id));
    const generated = q.groups.flatMap((g) => g.rows);
    for (const o of generated)
      if (
        floors.has(o.floorId) &&
        w
          .geometry(o.floorId)
          .sc.data(o)
          .ranges?.some((r) => r.block === 'sight')
      )
        configured = true;
    const visits = counts(
      log.filter((a) => a.type === 'enter'),
      (a) => a.objectId,
      name
    );
    const danger = hazards.size ? visits.reduce((sum, r) => sum + (hazards.has(r.id) ? r.count : 0), 0) : null;
    const active = w.d.triggers.filter((r) => q.initialized.has(r.levelId));
    const hasResponse = (type) => active.some((r) => r.responses.some((a) => a.type === type));
    return {
      time: q.t,
      distance: q.distance,
      moving: q.moving,
      waiting: q.waiting,
      interacting: q.interacting,
      transit: q.transit,
      visits,
      repeats: visits.reduce((n, a) => n + a.count - 1, 0),
      danger,
      ...sightIntervals(frames, configured, name, hazards.size > 0),
      items: quantities(q.items, w.initial.items, name),
      states: quantities(q.states),
      resources,
      goals: [...q.goals].map((name) => ({ name })),
      goalDefined: hasResponse('goal'),
      exitDefined: hasResponse('escape'),
      passages: passages(w, src, log),
      spawns: counts(generated, (a) => a.capsuleId, name),
      events: log.filter((e) => e.type === 'rule').length,
      interactions: log.filter((e) => e.type === 'interact').length,
      exited: q.exited,
      finished: q.finished,
      manual: q.manual,
      blocked: q.block,
      pending: q.pending?.title || q.pending?.text || (q.pending ? '待人工判断' : ''),
      frames,
      log
    };
  }
  function recordRun(w, name = '') {
    const result = report(w);
    const floors = [...new Set(result.frames.map((a) => a.floorId))].map((id) => ({
      id,
      live: id,
      name: w.maps.floors.get(id).name
    }));
    const record = JSON.parse(
      JSON.stringify({
        id: L.id(),
        levelId: w.model.levelId,
        name: name || [w.journey?.name || '自由走查', w.model.name].join(' · '),
        time: Date.now(),
        model: w.model,
        journey: w.journey || null,
        seed: w.seed,
        setup: w.setup,
        inputs: w.pastInputs(),
        floors,
        result
      })
    );
    record.links = L.runLinks(record);
    return record;
  }
  // Return samples on the real time axis. Density is counted in a trailing five-second window.
  function rhythm(run) {
    const { frames, log } = run.result,
      uses = log.filter((a) => a.type === 'interact');
    let start = 0,
      end = 0;
    return frames.map((a, i) => {
      const prev = frames[i - 1],
        dt = prev ? a.t - prev.t : 0;
      while (end < uses.length && uses[end].t <= a.t) end++;
      while (start < end && uses[start].t <= a.t - 5) start++;
      return {
        t: a.t,
        coverage: run.result.exposure == null ? null : a.exposure.length,
        interactions: end - start,
        speed: dt ? (a.distance - prev.distance) / dt : 0,
        resources: a.resources
      };
    });
  }
  function beatTimes(run) {
    const log = run.result.log;
    let expected = 0,
      prior = 0;
    return (run.journey?.beats || []).map((b) => {
      const event = log.find(
        (e) =>
          e.t >= prior &&
          (b.stepId
            ? e.type === 'step' && e.stepId === b.stepId
            : b.triggerId
              ? e.type === 'rule' && e.ruleId === b.triggerId
              : b.areaId
                ? e.type === 'enter' && e.objectId === b.areaId
                : b.routeId
                  ? e.type === 'arrival' && e.routeId === b.routeId && (!b.pointId || e.pointId === b.pointId)
                  : b.objectId
                    ? e.objectId === b.objectId
                    : false)
      );
      const seconds = event ? event.t - prior : null;
      if (event) prior = event.t;
      expected += b.seconds || 0;
      return { beat: b, expected, seconds, at: event?.t ?? null };
    });
  }
  Object.assign(L, { report, recordRun, sightIntervals, rhythm, beatTimes, valueAt });
});
