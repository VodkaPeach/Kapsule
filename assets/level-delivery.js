'use strict';
(() => {
  const L = window.LD,
    { byId, requireValid: check } = L;
  const annotations = new Set(['pin', 'note', 'dimension', 'text', 'arrow']);
  const blocks = (o) => Object.keys(L.roles).filter((k) => o[k]);
  const decoration = (o) => !o.ranges?.length && !blocks(o).length && (!o.use || o.use === '普通');
  const optionalMark = (o) => decoration(o) && annotations.has(o.kind);
  const engineKey = (row, engine) =>
    row?.engineRefs?.find((x) => x.engine.toLowerCase().trim() === engine.trim().toLowerCase())?.key || '';
  const unmappedItems = (items, engine) =>
    items.filter((i) => (engine ? !engineKey(i, engine) : !i.engineRefs?.length));
  function deliveryMapping({ state, opt }) {
    const engine = opt.engine.trim(),
      missing = new Set(unmappedItems(state.items, engine)),
      mapped = state.items.filter((item) => !missing.has(item));
    const instances = state.levelDesign.objects.filter((o) => o.kind === 'instance');
    const placed = instances.filter(L.placed).length;
    return { engine, missing: [...missing], mapped, placed, unplaced: instances.length - placed };
  }
  function deliveryOptions(sc, preset = {}) {
    const d = sc.d,
      levelId = sc.level.id;
    const levelIds = [
      levelId,
      ...(preset.levelIds || []).filter((id) => id !== levelId && d.levels.some((l) => l.id === id))
    ];
    const floors = d.floors.filter((f) => levelIds.includes(f.levelId));
    const keys = new Set(floors.map((f) => f.id));
    const layers = d.layers.filter((l) => keys.has(l.floorId));
    const defaults = {
      grid: false,
      coords: true,
      scale: true,
      names: true,
      routes: true,
      ranges: false,
      notes: true,
      beats: true,
      checks: true,
      reports: true,
      legend: true,
      background: false
    };
    return {
      levelId,
      levelIds,
      views: preset.views?.slice() || ['plane'],
      name: preset.name || sc.level.name,
      floorIds: preset.floorIds?.slice() || floors.map((r) => r.id),
      layerIds: preset.layerIds?.slice() || layers.map((r) => r.id),
      include: { ...defaults, ...preset.include },
      engine: preset.engine ?? '',
      unit: preset.unit || 1
    };
  }
  // Build a new read-only document. Never serialize the surrounding project, its snapshots or import history.
  function deliverySlice(s, settings) {
    const opt = structuredClone(settings),
      src = s.levelDesign,
      show = opt.include,
      d = L.empty();
    const ids = new Set(opt.levelIds),
      floors = new Set(opt.floorIds),
      layers = new Set(opt.layerIds);
    check(opt.views.length, '请选择至少一种视图');
    check(L.positive(opt.unit), '每米对应的引擎单位数必须大于零');
    d.levels = src.levels
      .filter((r) => ids.has(r.id))
      .sort((a, b) => opt.levelIds.indexOf(a.id) - opt.levelIds.indexOf(b.id));
    const eligible = src.floors.filter((r) => ids.has(r.levelId));
    d.floors = eligible.filter((r) => floors.has(r.id));
    const fMap = byId(d.floors);
    d.layers = src.layers
      .filter((a) => fMap.has(a.floorId) && layers.has(a.id))
      .map(({ id, name, order, opacity, floorId }) => ({ id, name, order, opacity, floorId }));
    const lMap = byId(d.layers),
      full = new Set(ids),
      issues = [];
    for (const f of eligible)
      if (!fMap.has(f.id) || src.layers.some((a) => a.floorId === f.id && !lMap.has(a.id)))
        full.delete(f.levelId);
    check(
      d.levels.length && d.levels.every((r) => d.floors.some((f) => f.levelId === r.id)),
      '每个关卡至少要选一个空间层'
    );
    check(
      d.floors.every((f) => d.layers.some((a) => a.floorId === f.id)),
      '每个选中的空间层至少要选一个图层'
    );
    d.objects = src.objects.filter(
      (o) =>
        lMap.has(o.layerId) &&
        (show.notes || !optionalMark(o)) &&
        (show.background || o.kind !== 'background' || !decoration(o))
    );
    const objects = byId(d.objects);
    d.objects = d.objects.map((o) => (o.areaId && !objects.has(o.areaId) ? { ...o, areaId: '' } : o));
    for (const k of [
      'passages',
      'portals',
      'routes',
      'patrols',
      'generators',
      'triggers',
      'players',
      'journeys',
      'cases'
    ]) {
      d[k] = src[k].filter(
        (r) => ids.has(r.levelId) && (!r.floorId || fMap.has(r.floorId)) && (!r.layerId || lMap.has(r.layerId))
      );
    }
    // Never expand a layer selection to satisfy an event. Omit dependent rows transitively.
    const links = new Map(),
      excluded = new Set(),
      keys = new Set(),
      token = (k, id) => JSON.stringify([k, id]);
    for (const k of L.collections) for (const row of d[k]) keys.add(token(k, row.id));
    for (const k of Object.keys(L.records))
      for (const row of d[k]) {
        const key = token(k, row.id);
        L.references(k, row, (type, id) => {
          if (!id || ['items', 'kits', 'groups', 'levelMedia'].includes(type)) return;
          const dep = token(type, id);
          if (k === 'portals' && type === 'portals') return;
          if (!keys.has(dep)) excluded.add(key);
          if (!links.has(dep)) links.set(dep, []);
          links.get(dep).push(key);
        });
      }
    for (const key of excluded) for (const child of links.get(key) || []) excluded.add(child);
    for (const k of Object.keys(L.records))
      d[k] = d[k].filter((r) => {
        if (!excluded.has(token(k, r.id))) return true;
        full.delete(r.levelId);
        return false;
      });
    const portals = byId(d.portals);
    d.portals = d.portals.map((p) => {
      if (!p.targetId || portals.has(p.targetId)) return p;
      if (p.enabled) full.delete(p.levelId);
      return { ...p, targetId: '', unresolved: p.targetId, enabled: false, targetName: '' };
    });
    for (let changed = true; changed;) {
      changed = false;
      for (const p of d.portals)
        if (p.enabled && !full.has(portals.get(p.targetId)?.levelId) && full.delete(p.levelId)) changed = true;
    }
    if (excluded.size) issues.push(excluded.size + ' 条配置引用了范围外的内容，已略过。');
    for (const l of d.levels)
      if (!full.has(l.id))
        issues.push(l.name + ' 仅提供局部资料。完整检查、记录与走查需要选全空间层、图层和关联关卡。');
    if (show.reports)
      d.runs = src.runs.filter(
        (r) => full.has(r.levelId) && r.floors.every((f) => full.has(fMap.get(f.live)?.levelId))
      );
    if (show.checks) d.reviews = src.reviews.filter((r) => full.has(r.levelId));
    const kits = new Set(d.generators.flatMap((g) => g.pool.filter((x) => x.type === 'kit').map((x) => x.ref)));
    d.kits = src.kits.filter((r) => kits.has(r.id));
    const items = byId(s.items),
      used = { items: new Set(), groups: new Set(), levelMedia: new Set() };
    const need = (k, id) => used[k]?.add(id);
    for (const k of L.collections) for (const r of d[k]) L.refsFor(k, r, items, need);
    for (const id of used.items) if (items.has(id)) L.refsFor('items', items.get(id), items, need);
    d.levelMedia = src.levelMedia.filter((r) => used.levelMedia.has(r.id));
    const state = structuredClone({
      levelDesign: d,
      groups: s.groups.filter((r) => used.groups.has(r.id)).map(({ id, name, color }) => ({ id, name, color })),
      items: s.items
        .filter((r) => used.items.has(r.id))
        .map(({ id, groupId, title, attrs, appearance, engineRefs, notes, summary, tags }) => ({
          id,
          groupId,
          title,
          attrs,
          appearance,
          engineRefs,
          notes,
          summary,
          tags
        }))
    });
    const doc = state.levelDesign;
    if (!show.notes) {
      for (const rows of [state.items, ...Object.values(doc)])
        for (const r of rows) {
          delete r.notes;
          delete r.summary;
        }
      for (const r of doc.routes) for (const p of r.points) delete p.notes;
    }
    if (!show.beats)
      for (const r of [...doc.journeys, ...doc.runs.map((r) => r.journey).filter(Boolean)]) {
        delete r.beats;
        delete r.curve;
      }
    for (const a of doc.objects) delete a.locked;
    opt.floorIds = doc.floors.map((r) => r.id);
    opt.layerIds = doc.layers.map((r) => r.id);
    window.SB?.jointSlice?.(s, state, full, issues);
    return { state, opt, full: [...full], issues, checks: [] };
  }
  function* prepareDelivery(s, opt) {
    yield { count: 0, size: 1, step: '整理交付内容' };
    const pkg = deliverySlice(s, opt);
    if (opt.include.checks)
      for (const id of pkg.full) {
        const sc = L.scene(pkg.state, id);
        const list = yield* L.levelChecks(sc);
        const reviewed = new Map(sc.d.reviews.map((r) => [L.reviewId(r), r]));
        for (const a of list) {
          const review = reviewed.get(a.id);
          if (review)
            a.decision =
              review.evidence === a.detail && review.name === a.message ? review.decision : 'changed';
          pkg.checks.push(a);
        }
      }
    return pkg;
  }
  Object.assign(L, {
    deliveryOptions,
    deliverySlice,
    deliveryMapping,
    prepareDelivery,
    engineKey,
    unmappedItems,
    deliveryBlocks: blocks,
    optionalMark
  });
})();
