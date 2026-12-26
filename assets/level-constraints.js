'use strict';
(() => {
  const L = window.LD;
  const { placed, xy, random, hit, envelope, requireValid: check } = L;
  const member = (r, i) => 'placement/' + r.id + '/' + (i + 1);
  const obstacle = (o) => o.kind === 'wall' || o.kind === 'instance' || o.blockPlayer || o.blockEnemy;
  function candidateSource(rule, sc, ref, shape, rng) {
    const d = sc.d,
      id = (k, key) => key && ref(k, key);
    const target = sc.map.get(id('objects', rule.targetId)),
      area = sc.map.get(id('objects', rule.areaId)),
      entrance = d.portals.find((a) => a.id === id('portals', rule.portalId)),
      route = d.routes.find((a) => a.id === id('routes', rule.routeId));
    if (rule.areaId) check(area?.kind === 'area' && placed(area), '请选择同一空间层中已布置的区域');
    const zone = area && L.box(L.vertices(area));
    const path = route && L.pathSampler(L.routePath(route));
    const wall = target?.kind === 'wall' && placed(target) && L.pathSampler(L.vertices(target));
    const spacing = Math.max(
      rule.gap || 0,
      rule.avoid === false ? 0 : Math.max(shape.w, shape.h),
      sc.level.grid * 0.25
    );
    const origin = rule.mode === 'entrance' ? entrance || target : target;
    if (['near', 'entrance'].includes(rule.mode))
      check(origin && origin.floorId === sc.floor.id && placed(origin), '靠近布置需要同层入口或对象');
    if (rule.mode === 'path') check(path && route.floorId === sc.floor.id, '请选择同一空间层的完整路线');
    if (rule.mode === 'wall') check(wall, '沿墙布置需要同层已绘制的墙体');
    const cursor = (i) => {
      let angle = rule.angle ?? 0,
        p;
      if (rule.mode === 'path' || rule.mode === 'wall') {
        const at = rule.mode === 'wall' ? wall : path;
        const u = i < rule.count ? (i + 0.5) / rule.count : rng();
        const station = at.sample(at.length * u);
        p = station.p;
        const slide =
          rule.offset ?? (wall ? Math.hypot(shape.w, shape.h) / 2 + (target.thickness || 0) / 2 + 0.05 : 0);
        if (slide)
          p = L.add(p, L.rotate([0, slide * (wall && i >= rule.count && i % 2 ? -1 : 1)], station.angle));
        if (rule.face) angle += station.angle;
      } else if (rule.mode === 'center') {
        const distance = spacing * Math.sqrt(i);
        p = L.add(xy(area), L.rotate([distance, 0], i * 137.507764));
      } else if (rule.mode === 'scatter') p = [zone.l + rng() * zone.w, zone.t + rng() * zone.h];
      else {
        const radius = rule.radius ?? Math.max(4 * sc.level.grid, spacing * 2);
        p = L.add(xy(origin), L.rotate([radius * Math.sqrt(rng()), 0], rng() * 360));
      }
      return { x: L.round(p[0], 7), y: L.round(p[1], 7), angle: L.round(angle, 6) };
    };
    return { area, cursor };
  }
  // Materialize once for this preview. ID assignment and collision tests ignore members of the same incoming batch.
  function* layoutFile(state, raw, opt = {}) {
    const X = window.WorkspaceIO;
    const file = typeof raw === 'string' ? JSON.parse(raw) : structuredClone(raw);
    const parsed = X.parse(file),
      rules = parsed.placements || [];
    if (!rules.length) return { file, summaries: [] };
    if (opt.guard) L.guardInput(state, parsed, opt);
    if (!file.source) file.source = 'input-' + X.fingerprint(parsed);
    delete file.placements;
    file.objects ??= [];
    const design = X.preview(state, file, { ...opt, review: false, reject: [] });
    const { m, result } = design,
      d = result.levelDesign;
    const existing = new Set(file.objects.map((r) => r.id)),
      members = new Set(),
      summaries = [];
    const all = rules.reduce((sum, r) => sum + r.count, 0);
    let count = 0;
    for (const rule of rules) {
      for (let i = 0; i < rule.count; i++) {
        const id = member(rule, i);
        check(!existing.has(id), '精确位置和布置规则标识重复 · ' + id);
        const live = m.resolve('objects', id);
        if (live) {
          check(
            m.link('objects', id) || !d.objects.some((o) => o.id === live),
            '布置标识已由其他对象使用 · ' + id
          );
          members.add(live);
        }
      }
    }
    const spaces = new Map();
    for (const rule of rules) {
      const ref = design.ref,
        floorId = ref('floors', rule.floorId),
        layerId = ref('layers', rule.layerId),
        capsuleId = ref('items', rule.capsuleId);
      if (!spaces.has(floorId)) {
        const f = d.floors.find((r) => r.id === floorId);
        check(f, '无法定位布置规则的空间层');
        const sc = L.scene(result, f.levelId, floorId);
        const obstacles = new L.Index(
          sc.rows.filter((o) => placed(o) && obstacle(o) && !members.has(o.id)),
          Math.max(0.001, sc.level.grid) * 8
        );
        spaces.set(floorId, { sc, obstacles });
      }
      const { sc, obstacles } = spaces.get(floorId);
      check(sc.layerMap.has(layerId) && sc.items.has(capsuleId), '布置规则的胶囊或图层无效');
      const shape = sc.data({ kind: 'instance', capsuleId, layerId, floorId });
      const seed = opt.layoutSeed ?? rule.seed ?? 1,
        rng = random(seed),
        apart = L.separation(rule.gap || 0);
      const { area, cursor } = candidateSource(rule, sc, ref, shape, rng);
      const limit = Math.max(128, rule.count * 45),
        placedRows = [],
        reasons = new Set();
      let attempts = 0;
      while (placedRows.length < rule.count && attempts < limit) {
        if (attempts % 32 === 0)
          yield { step: L.placementModes[rule.mode], count: count + placedRows.length, size: all, attempts };
        const point = cursor(attempts++),
          o = { ...shape, ...point };
        const contour = area || sc.level.boundary ? envelope(o) : [];
        if (
          (area && !contour.every((p) => hit(area, p))) ||
          (sc.level.boundary && !contour.every((p) => L.inPoly(p, sc.level.boundary)))
        ) {
          reasons.add('超出边界');
          continue;
        }
        if (
          rule.avoid !== false &&
          obstacles.query(L.bounds(o)).some((a) => L.overlaps(o, a) || L.overlaps(a, o))
        ) {
          reasons.add('与已有占地重叠');
          continue;
        }
        if (!apart(xy(o))) {
          reasons.add('间距不足');
          continue;
        }
        placedRows.push(point);
        obstacles.add(o);
      }
      for (let i = 0; i < rule.count; i++) {
        if (i && i % 256 === 0) yield { step: '生成实例', count: count + i, size: all };
        const row = {
          id: member(rule, i),
          kind: 'instance',
          floorId: rule.floorId,
          layerId: rule.layerId,
          capsuleId: rule.capsuleId
        };
        if (rule.areaId) row.areaId = rule.areaId;
        Object.assign(row, placedRows[i] || {});
        file.objects.push(row);
      }
      count += rule.count;
      summaries.push({
        name: sc.items.get(capsuleId).title,
        mode: rule.mode,
        id: rule.id,
        seed,
        requested: rule.count,
        placed: placedRows.length,
        attempts,
        reasons: [...reasons]
      });
    }
    return { file, summaries };
  }
  Object.assign(L, { layoutFile, placementMember: member });
})();
