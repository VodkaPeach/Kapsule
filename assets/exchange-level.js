'use strict';
(() => {
  const X = window.WorkspaceIO,
    L = window.LD;
  const { check, copy, canonical } = X;
  L.optionalFields = {
    ...Object.fromEntries(Object.entries(L.records).map(([k, spec]) => [k, spec.optional || []])),
    levels: ['boundary', 'capsuleId', 'node'],
    objects: [
      ...Object.keys(L.defaults),
      'node',
      'ranges',
      'bundle',
      'attrs',
      'crop',
      'capsuleId',
      'areaId',
      'dashed',
      'flipX',
      'flipY',
      'stroke',
      'fill',
      'fillOpacity',
      'opacity',
      'thickness'
    ]
  };
  const references = {
    levels: { capsuleId: 'items' },
    floors: { levelId: 'levels' },
    layers: { floorId: 'floors' },
    objects: {
      floorId: 'floors',
      layerId: 'layers',
      areaId: 'objects',
      capsuleId: 'items',
      imageId: 'levelMedia'
    }
  };
  // References are translated in both directions. Drawn coordinates are never laid out.
  function translateLevel(k, r, ref) {
    for (const [field, kind] of Object.entries(references[k] || {}))
      if (r[field]) r[field] = ref(kind, r[field]);
    if (k === 'items' && r.appearance?.imageId) r.appearance.imageId = ref('levelMedia', r.appearance.imageId);
    if (k === 'items' && Array.isArray(r.attrs))
      for (const a of r.attrs) if (a.type === 'capsule' && a.value) a.value = ref('items', a.value);
    L.translateExtra?.(k, r, ref);
    return r;
  }
  function attributeRefs(o, item, ref) {
    if (!o.attrs) return;
    for (const attr of item?.attrs || []) {
      if (attr.type === 'capsule' && Object.hasOwn(o.attrs, attr.key) && o.attrs[attr.key]) {
        o.attrs[attr.key] = ref('items', o.attrs[attr.key]);
      }
    }
  }
  X.attributeRefs = attributeRefs;
  function prepareLevels(d) {
    check(
      !d.delete?.items?.length && !d.delete?.groups?.length,
      '关卡文件不能彻底删除胶囊或分组，请从胶囊库操作'
    );
    for (const k of X.level) {
      d[k] ??= [];
      X.index(d[k], k);
      for (const r of d[k])
        if ('unset' in r) {
          check(
            Array.isArray(r.unset) && r.unset.every((key) => L.optionalFields[k]?.includes(key) && !(key in r)),
            k + ' · unset 只能移除本次未赋值的可选字段'
          );
        }
    }
    if (d.mode === 'full') {
      for (const level of d.levels)
        if (!d.floors.some((f) => f.levelId === level.id))
          d.floors.push({ id: level.id + '/floor', levelId: level.id, name: '空间层 1' });
      for (const f of d.floors)
        if (!d.layers.some((l) => l.floorId === f.id))
          d.layers.push({ id: f.id + '/layer', floorId: f.id, name: '地形' });
      const layers = new Map();
      for (const l of d.layers) if (!layers.has(l.floorId)) layers.set(l.floorId, l.id);
      for (const o of d.objects) {
        if (!o.floorId && d.floors.length === 1) o.floorId = d.floors[0].id;
        if (!o.layerId) o.layerId = layers.get(o.floorId);
      }
    }
    L.prepareExtra?.(d);
  }
  const defaults = {
    levels: () => ({ ...L.levelDefaults(), updated: 0 }),
    floors: () => ({ height: 0 }),
    layers: () => ({ order: 0 })
  };
  for (const k of X.level)
    X.adapters[k] = (c, r, prev) => {
      translateLevel(k, r, c.ref);
      if (k === 'objects' && r.attrs) {
        c.definitions ??= L.byId(c.out.items);
        attributeRefs(r, c.definitions.get(r.capsuleId || prev?.capsuleId), c.ref);
      }
      if (!prev && k === 'objects')
        check(r.kind && r.floorId && r.layerId, '新增关卡对象需要 kind、floorId 和 layerId');
      if (!prev && k === 'levels' && !r.name) throw Error('新增关卡需要名称');
      if (!prev && k === 'objects' && !L.placed(r)) c.warnings.push('待布置 · ' + X.name(r));
      if (k === 'objects' && r.bundle) {
        const match = prev;
        c.bundles ??= new Map();
        if (c.m.same) c.bundles.set(r.bundle, r.bundle);
        if (match?.bundle && !c.bundles.has(r.bundle)) c.bundles.set(r.bundle, match.bundle);
        r.bundle = L.mapId(c.bundles, r.bundle);
      }
      return !prev && defaults[k] ? { ...defaults[k](), ...r } : r;
    };
  function levelOwners(k, r, maps) {
    if (k === 'levels') return [r.id];
    if (k === 'floors') return [r.levelId];
    return [r.layerId, r.floorId, maps.floors.get(r.floorId)?.levelId, r.levelId, r.areaId].filter(Boolean);
  }
  function descendants(objects, ids) {
    const tree = new Map();
    for (const o of objects)
      if (o.areaId) {
        if (!tree.has(o.areaId)) tree.set(o.areaId, []);
        tree.get(o.areaId).push(o.id);
      }
    for (const id of ids) for (const child of tree.get(id) || []) ids.add(child);
    return ids;
  }
  function exportLevel(a, scope, ids, opt, s) {
    const keys = new Set(ids);
    const selected = scope === 'areas' ? descendants(a.objects, keys) : keys;
    const chosen = new Set(
      a.floors
        .filter(
          (f) =>
            scope === 'all' ||
            (scope === 'levels' && keys.has(f.levelId)) ||
            (scope === 'floors' && keys.has(f.id))
        )
        .map((f) => f.id)
    );
    const layers = a.layers.filter((l) => chosen.has(l.floorId) || (scope === 'layers' && keys.has(l.id)));
    const layerIds = new Set(layers.map((l) => l.id));
    const objects = a.objects.filter(
      (o) => layerIds.has(o.layerId) || (['selection', 'areas'].includes(scope) && selected.has(o.id))
    );
    if (['selection', 'areas'].includes(scope)) check(objects.length || opt.snapshot, '请先在平面选择关卡内容');
    const included = new Set(objects.map((r) => r.id));
    const focus = L.scopeFocus(a, scope, ids, objects);
    const selectedRecords = {};
    L.scopeRecords?.({ a, scope, ids, selectedRecords, objects, chosen, included, layerIds, opt });
    const parents = L.byId(a.objects);
    if (!opt.only)
      for (const o of objects)
        if (o.areaId && !included.has(o.areaId) && parents.has(o.areaId)) {
          objects.push(parents.get(o.areaId));
          included.add(o.areaId);
        }
    for (const o of objects) layerIds.add(o.layerId);
    const out = { objects, layers: a.layers.filter((l) => layerIds.has(l.id)) };
    for (const l of out.layers) chosen.add(l.floorId);
    out.floors = a.floors.filter((f) => chosen.has(f.id));
    const levels = new Set(out.floors.map((f) => f.levelId));
    out.levels = a.levels.filter((l) => levels.has(l.id));
    const used = new Set([...objects, ...out.levels].map((o) => o.capsuleId).filter(Boolean));
    const media = new Set(objects.map((o) => o.imageId)),
      groups = new Set();
    L.exportExtra?.({
      a,
      out,
      scope,
      ids,
      opt,
      s,
      used,
      included,
      levels,
      chosen,
      media,
      groups,
      selectedRecords
    });
    for (const [kind, id] of opt.extend || []) if (kind === 'items') used.add(id);
    const items = L.byId(a.items);
    for (const o of objects)
      if (o.attrs)
        attributeRefs(o, items.get(o.capsuleId), (_, id) => {
          used.add(id);
          return id;
        });
    for (const id of used)
      for (const attr of items.get(id)?.attrs || [])
        if (attr.type === 'capsule' && attr.value) used.add(attr.value);
    X.dependencies(out, a, used, 'level');
    if (groups.size) {
      for (const g of out.groups) groups.add(g.id);
      out.groups = a.groups.filter((g) => groups.has(g.id));
    }
    for (const item of out.items) if (item.appearance?.imageId) media.add(item.appearance.imageId);
    out.levelMedia = a.levelMedia
      .filter((r) => media.has(r.id))
      .map((r) => (opt.light ? { id: r.id, name: r.name || r.id } : r));
    L.scopeDetails(a, out, scope, focus, opt);
    return out;
  }
  function sharedFields(prev, next) {
    const values = {},
      style = {};
    for (const a of next.attrs || [])
      if (a.value !== prev.attrs?.find((p) => p.key === a.key)?.value) values[a.key] = a.value;
    for (const k of Object.keys(L.defaults))
      if (next.appearance?.[k] !== prev.appearance?.[k]) style[k] = next.appearance?.[k] ?? L.defaults[k];
    L.sharedAppearance?.(prev, next, style);
    const global = ['title', 'groupId', 'tags', 'summary', 'notes', 'engineRefs'].filter(
      (k) => canonical(prev[k]) !== canonical(next[k])
    );
    return { values, style, global };
  }
  function levelImpact(c, k, prev, next, users) {
    if (k === 'levelMedia' && prev.data) {
      const usersOf = c.out.objects.filter((r) => r.imageId === prev.id && !c.included.objects.has(r.id));
      if (usersOf.length || c.out.items.some((r) => r.appearance?.imageId === prev.id))
        users.push('其他关卡内容或默认表现');
    }
    if (k !== 'items') return;
    const usage = L.usage(c.s, prev.id);
    if (!usage.rows.length && c.d.workspace !== 'level') return;
    const { values, style, global } = sharedFields(prev, next);
    const changed = usage.rows.filter(
      (o) =>
        global.length ||
        Object.keys(values).some((k) => !Object.hasOwn(o.attrs || {}, k)) ||
        Object.keys(style).some((k) => L.affects?.(o, k, prev, next) ?? !Object.hasOwn(o, k))
    );
    (c.impacts ??= []).push({
      id: prev.id,
      title: prev.title,
      names: usage.names,
      total: usage.rows.length,
      affected: changed.length,
      global,
      local: usage.rows.filter((o) => c.included.objects.has(o.id)).length
    });
    users.push(
      (usage.names.join('、') || '胶囊库') +
        ' · ' +
        usage.rows.length +
        ' 个关卡实例，影响 ' +
        changed.length +
        ' 个' +
        (global.length ? '。名称、分组、标签和说明只随共享定义更新' : '')
    );
  }
  function finishLevels(c) {
    const focus = c.d.scopeInfo?.focus?.objects;
    const chosen = focus ? new Set(focus.map((id) => c.m.resolve('objects', id))) : c.included.objects;
    for (const [before, after] of c.forks || []) {
      for (const o of c.out.objects)
        if (o.capsuleId === before && o.kind === 'instance' && chosen.has(o.id) && c.included.objects.has(o.id))
          o.capsuleId = after;
    }
    for (const [before, after] of c.overrides || []) {
      const { values, style } = sharedFields(before, after);
      let n = 0;
      for (const o of c.out.objects)
        if (
          o.capsuleId === before.id &&
          o.kind === 'instance' &&
          chosen.has(o.id) &&
          c.included.objects.has(o.id)
        ) {
          for (const [k, v] of Object.entries(style)) {
            if (!L.overrideAppearance?.(o, k, v, before, after) && !Object.hasOwn(o, k)) o[k] = v;
          }
          o.attrs = { ...values, ...o.attrs };
          n++;
        }
      c.warnings.push('保留胶囊「' + before.title + '」，仅在本次 ' + n + ' 个实例上覆盖未改写的属性与表现');
    }
    L.finishExtra?.(c);
  }
  function removeLevelRows(c, remove) {
    const { out, included, opt, d } = c;
    const replace = opt.mode === 'replace' && d.workspace === 'level';
    const within = new Set(out.floors.filter((f) => included.levels.has(f.levelId)).map((f) => f.id));
    for (const f of out.floors)
      if (remove.levels.has(f.levelId) || (replace && within.has(f.id) && !included.floors.has(f.id)))
        remove.floors.add(f.id);
    for (const l of out.layers)
      if (remove.floors.has(l.floorId) || (replace && within.has(l.floorId) && !included.layers.has(l.id)))
        remove.layers.add(l.id);
    for (const o of out.objects) {
      if (remove.layers.has(o.layerId) || (replace && within.has(o.floorId) && !included.objects.has(o.id)))
        remove.objects.add(o.id);
      if (remove.items.has(o.capsuleId)) {
        if (o.kind === 'instance') remove.objects.add(o.id);
        else delete o.capsuleId;
      }
    }
    for (const l of out.levels) if (remove.items.has(l.capsuleId)) delete l.capsuleId;
    for (const o of out.objects) if (remove.objects.has(o.areaId)) o.areaId = '';
    L.removeExtra?.(c, remove);
  }
  Object.assign(X, {
    prepareLevels,
    translateLevel,
    levelOwners,
    levelImpact,
    finishLevels,
    removeLevelRows,
    levelRefs: references
  });
  Object.assign(L, { descendants, sharedFields });
  X.exporters.level = exportLevel;
})();
