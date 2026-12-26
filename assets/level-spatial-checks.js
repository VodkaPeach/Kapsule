'use strict';
(() => {
  const L = window.LD,
    { xy, dist, pointAt, nearest, edges, inPoly, blocked, placed, box } = L;
  function problem(sc, code, keys, message, detail, targets = {}) {
    const floorId = sc.floor.id;
    return {
      id: JSON.stringify([floorId, code, ...keys]),
      floorId,
      levelId: sc.level.id,
      category: 'space',
      severity: 'warning',
      code,
      message,
      detail,
      ...targets
    };
  }
  function collisionPoint(o, a, b) {
    if (L.crosses(o, a, a)) return a;
    let low = 0,
      high = 1;
    for (let i = 0; i < 20; i++) {
      const m = (low + high) / 2;
      if (L.crosses(o, a, pointAt(a, b, m))) high = m;
      else low = m;
    }
    return pointAt(a, b, high);
  }
  function* routeChecks(sc, tracks = L.tracks(sc), world = L.space(sc), all = true) {
    const routes = all
      ? sc.d.routes.filter((r) => r.floorId === sc.floor.id)
      : [...new Set(tracks.map((t) => t.route))];
    const ignore = new Set(tracks.map((t) => t.actor.id));
    const warnings = [];
    for (const [i, route] of routes.entries()) {
      if (i % 10 === 0) yield { count: i, size: routes.length, step: '检查路线' };
      const n = route.points.length,
        last = route.mode === 'loop' ? n : n - 1;
      for (let j = 0; j < last; j++) {
        if (j % 128 === 127) yield { count: i, size: routes.length, step: '检查路线点' };
        const k = (j + 1) % n;
        const segment = L.routePart(route, j, k);
        const found = new Set();
        for (let m = 1; m < segment.length; m++) {
          const a = segment[m - 1],
            b = segment[m];
          for (const o of world.query(box([a, b]), 'enemy', ignore)) {
            if (found.has(o.id) || !L.crosses(o, a, b)) continue;
            found.add(o.id);
            warnings.push(
              problem(
                sc,
                'blocked-route',
                [route.id, route.points[j].id, route.points[k].id, o.id],
                route.name + ' · 点 ' + (j + 1) + ' → ' + (k + 1) + ' 受阻',
                '路线穿过「' + sc.name(o) + '」。可调整路线点，或核对该对象的“阻挡敌人”。',
                { routeId: route.id, objectId: o.id, point: collisionPoint(o, a, b), severity: 'error' }
              )
            );
          }
        }
      }
    }
    return warnings;
  }
  const routeObstacles = (sc, tracks, world) => L.consume(routeChecks(sc, tracks, world, false));
  function outside(shape, polygon, border) {
    for (const p of shape)
      if (!inPoly(p, polygon) && !border.some(([a, b]) => dist(p, nearest(p, a, b)) < 1e-6)) return p;
    return null;
  }
  function* spatialChecks(sc, { world = L.space(sc), tracks = L.tracks(sc), checkGenerators = true } = {}) {
    const result = [],
      polygon = sc.level.boundary,
      border = polygon && edges(polygon, true);
    const patrols = new Set(tracks.map((t) => t.actor.id));
    const blockers = new Set(world.rows.filter((o) => o.blockEnemy || o.blockPlayer).map((o) => o.id));
    const candidates = sc.rows.filter((o) => placed(o) && o.kind !== 'background');
    for (const [i, o] of candidates.entries()) {
      if (i % 64 === 0) yield { count: i, size: candidates.length, step: '检查位置' };
      if (polygon) {
        const point = outside(L.envelope(o), polygon, border);
        if (point)
          result.push(
            problem(sc, 'bounds', [o.id], sc.name(o) + ' 超出关卡边界', '移动对象或调整关卡边界。', {
              objectId: o.id,
              point
            })
          );
      }
      if (o.kind !== 'instance') continue;
      const key = patrols.has(o.id) ? 'enemy' : 'player';
      if (blockers.has(o.id)) {
        for (const other of world.query(L.bounds(o), key, o.id)) {
          if (other.kind !== 'instance' || o.id >= other.id || !L.overlaps(o, other)) continue;
          result.push(
            problem(
              sc,
              'overlap',
              [o.id, other.id],
              sc.name(o) + ' 与 ' + sc.name(other) + ' 占地重叠',
              '两个阻挡物相交。若要组合成一个障碍，可保留。',
              { objectId: o.id, otherId: other.id, point: pointAt(xy(o), xy(other), 0.5) }
            )
          );
        }
      } else {
        const obstacle = blocked(world, xy(o), xy(o), key, o.id);
        if (obstacle)
          result.push(
            problem(
              sc,
              'blocked-origin',
              [o.id, obstacle.id],
              sc.name(o) + ' 的初始位置受阻',
              '中心位于「' + sc.name(obstacle) + '」内，请核对出生或交互位置。',
              { objectId: o.id, otherId: obstacle.id, point: xy(o), severity: 'error' }
            )
          );
      }
    }
    result.push(...(yield* routeChecks(sc, tracks, world)));
    if (checkGenerators)
      for (const a of sc.d.generators.filter((a) => a.floorId === sc.floor.id && a.enabled !== false)) {
        const state = L.startGenerator(a);
        const wave = yield* L.spawnWave(sc, a, state, { world });
        if (wave.short)
          result.push(
            problem(
              sc,
              'spawn-short',
              [a.id],
              a.name + ' · 缺少 ' + wave.short + ' 组',
              '首波按种子 ' +
                (a.seed ?? 0) +
                ' 请求 ' +
                wave.count +
                ' 组，放下 ' +
                wave.groups.length +
                ' 组。' +
                wave.reasons.join('、') +
                '。',
              { generatorId: a.id, point: xy(a), severity: 'error', category: 'spawn' }
            )
          );
      }
    return result;
  }
  Object.assign(L, { problem, routeObstacles, routeChecks, spatialChecks });
})();
