'use strict';
window.LD.readerModule(() => {
  const L = window.LD,
    { xy, dist, placed, add, sub, rotate, around, hit } = L;
  function boundaryAllows(limit, a, b, r = 0) {
    if (!limit) return true;
    return (
      L.inPoly(a, limit) &&
      L.inPoly(b, limit) &&
      !L.edges(limit, true).some(([u, v]) => L.closeSegments(a, b, u, v, r))
    );
  }
  // Sweep a translated footprint. Capsules split into a central strip and two round caps.
  function travelBlock(world, start, end, model, ignore, role = 'player') {
    const { w, h, shape } = model,
      r = Math.min(w, h) / 2;
    const test = (a, b, radius = 0) =>
      !boundaryAllows(world.sc.level.boundary, a, b, radius)
        ? { id: '', kind: 'boundary', name: '关卡边界' }
        : L.blocked(world, a, b, role, ignore, radius);
    if (shape === 'circle' || !shape) return test(start, end, r);
    const long = Math.max(w, h),
      half = long / 2 - (shape === 'capsule' ? r : 0);
    const left = w > h ? [half, 0] : [0, half],
      side = w > h ? [0, r] : [r, 0];
    if (shape === 'capsule') {
      const obstacle = test(add(start, left), add(end, left), r) || test(sub(start, left), sub(end, left), r);
      if (obstacle) return obstacle;
    }
    const corners = [add(left, side), sub(left, side), sub([0, 0], add(left, side)), sub(side, left)];
    for (const [a, b] of L.edges(corners, true)) {
      const o = test(add(start, a), add(end, a)) || test(add(end, a), add(end, b));
      if (o) return o;
    }
    return test(start, end);
  }
  function walkGeometry(sc, disabled = () => false, controlled) {
    const tracks = L.tracks(sc).filter((t) => !controlled?.has(t.actor.id)),
      doors = new Set(sc.d.passages.map((a) => a.doorId).filter((key) => sc.map.has(key)));
    const dynamic = new Set([...doors, ...tracks.map((t) => t.actor.id)]);
    if (controlled) for (const id of controlled) if (sc.map.has(id)) dynamic.add(id);
    const regions = sc.rows.filter(
      (o) => placed(o) && (o.kind === 'area' || o.use === '触发区域' || o.use === '危险区域')
    );
    const size = Math.max(sc.level.grid * 8, 0.001);
    const regionIndex = new L.Index(regions, size),
      grounds = new L.Index(
        sc.rows.filter((o) => placed(o) && o.speed && o.speed !== 1),
        size
      );
    const index = new L.Index(sc.rows.filter(placed), size);
    const areaIds = (p) =>
      regionIndex
        .query(around(p, 0))
        .filter((o) => hit(o, p) && !disabled(o))
        .sort((a, b) => a.w * a.h - b.w * b.h)
        .map((o) => o.id);
    const speedAt = (p) =>
      grounds.query(around(p, 0)).reduce((v, o) => (!disabled(o) && hit(o, p) ? v * o.speed : v), 1);
    let actors = new Map(),
      blockers = [],
      stamp;
    const world = L.space(sc, { omit: dynamic, disabled, moving: () => blockers });
    function update(q, revision) {
      if (stamp === revision) return actors;
      stamp = revision;
      actors = L.poses(tracks, q.t);
      if (controlled)
        for (const o of q.joint.actors) {
          if (o.floorId !== sc.floor.id || !controlled.has(o.id)) continue;
          actors.set(o.id, { ...sc.map.get(o.id), x: o.x, y: o.y, angle: o.angle });
        }
      for (const g of q.groups)
        for (const row of g.rows) if (row.floorId === sc.floor.id) actors.set(row.id, sc.data(row));
      for (const id of doors) {
        const o = actors.get(id) || sc.map.get(id),
          closed = q.doors.get(id) && q.doors.get(id) !== 'open';
        actors.set(id, {
          ...o,
          blockPlayer: !!closed,
          blockEnemy: !!closed,
          blockSight: !!closed,
          blockShot: !!closed,
          color: closed ? '#b94b38' : o.color
        });
      }
      for (const [id, o] of actors) if (disabled(o)) actors.delete(id);
      blockers = [...actors.values()].filter(
        (o) => o.blockPlayer || o.blockEnemy || o.blockSight || o.blockShot
      );
      return actors;
    }
    const sensors = sc.rows.filter((o) => !dynamic.has(o.id) && o.ranges?.length);
    return { sc, tracks, doors, sensors, dynamic, regionIndex, index, areaIds, speedAt, world, update };
  }
  function playerSight(q, model) {
    return {
      id: 'view',
      name: '玩家视野',
      shape: model.arc < 360 ? 'sector' : 'circle',
      radius: model.sight,
      arc: model.arc,
      block: 'sight',
      follow: true
    };
  }
  function seen(world, q, model, p, ignore) {
    if (
      model.screen &&
      (Math.abs(q.pos[0] - p[0]) > (model.screenW || model.sight * 2) / 2 ||
        Math.abs(q.pos[1] - p[1]) > (model.screenH || model.sight * 2) / 2)
    )
      return false;
    return L.inRange(
      world,
      { id: model.objectId, x: q.pos[0], y: q.pos[1], angle: q.angle },
      playerSight(q, model),
      p,
      ignore
    );
  }
  function visibleArea(world, q, model) {
    const center = q.pos,
      r = model.sight;
    const outline = L.visibility(world, center, r, 'sight', model.objectId);
    const eye = L.rangeGeometry({ x: center[0], y: center[1], angle: q.angle }, playerSight(q, model));
    return {
      center,
      outline,
      shape: eye.points,
      w: model.screen ? model.screenW || r * 2 : 0,
      h: model.screen ? model.screenH || r * 2 : 0
    };
  }
  function surroundings(w) {
    const q = w.q,
      player = w.model,
      geo = w.geometry(),
      world = geo.world;
    const visible = new Set(),
      audio = [],
      risks = [];
    const radius = Math.max(player.sight, player.hearing || 0);
    const dynamic = w.actors();
    const candidates = geo.index.query(around(q.pos, radius)).filter((o) => !geo.dynamic.has(o.id));
    for (const o of candidates.concat([...dynamic.values()])) {
      if (w.disabled(o) || !placed(o) || q.hidden.has(o.id)) continue;
      const p = xy(o);
      if (seen(world, q, player, p, o.id)) visible.add(o.id);
      else if (player.hear !== false && o.ranges?.length && dist(q.pos, p) <= player.hearing)
        audio.push({ id: o.id, name: geo.sc.name(o), distance: dist(q.pos, p), angle: L.heading(q.pos, p) });
    }
    for (const o of [...geo.sensors, ...dynamic.values()]) {
      if (w.disabled(o) || !placed(o)) continue;
      const r = o.ranges?.find((r) => r.block === 'sight' && L.inRange(world, o, r, q.pos, player.objectId));
      if (r) risks.push({ id: o.id, name: geo.sc.name(o), range: r.name });
    }
    return { visible, audio, risks };
  }
  // One visibility policy for the player's walkthrough and the UI map.
  function knownMarkers(w, visible) {
    const { model, q } = w,
      geo = w.geometry(),
      sc = geo.sc,
      observer = w.observe();
    const known = new Map();
    const mark = (o) => {
      if (o && o.floorId === q.floorId && visible(o) && !observer.visible.has(o.id)) known.set(o.id, o);
    };
    if (model.showGoals !== false) for (const id of q.known) mark(w.object(id));
    if (model.showEnemies) {
      geo.sensors.forEach(mark);
      for (const o of w.actors().values()) if (o.ranges?.length) mark(o);
    }
    if (model.showItems)
      for (const t of w.rules('interact'))
        if (t.responses.some((a) => a.type === 'give' || a.type === 'resource')) {
          if (t.event.objectId) mark(w.object(t.event.objectId));
          if (t.event.capsuleId)
            for (const o of sc.rows) if (o.capsuleId === t.event.capsuleId) mark(w.object(o.id));
        }

    return known;
  }
  Object.assign(L, {
    knownMarkers,
    boundaryAllows,
    travelBlock,
    walkGeometry,
    playerSight,
    seen,
    visibleArea,
    surroundings
  });
});
