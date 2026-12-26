'use strict';
window.LD.readerModule(() => {
  const L = window.LD;
  const { id, requireValid: check } = L;
  const clone = structuredClone;
  function placeKit(sc, kit, point, layerId = '', angle = 0, scale = 1) {
    const ids = new Map();
    const rows = L.replicate(kit.members, ids);
    const layers = sc.layers.filter((l) => !l.hidden && !l.locked);
    for (const o of rows) {
      const layer = layerId
        ? layers.find((l) => l.id === layerId)
        : layers.find((l) => l.name === o.layerName) || layers[0];
      check(layer, '请先选择可见且未锁定的图层');
      const [x, y] = L.add(point, L.rotate([o.x * scale, o.y * scale], angle));
      const v = sc.data(o);
      if (angle) o.angle = v.angle + angle;
      if (scale !== 1) {
        o.w = v.w * scale;
        o.h = v.h * scale;
      }
      Object.assign(o, { x, y, floorId: sc.floor.id, layerId: layer.id });
      if (!o.areaId && o.kind !== 'area') o.areaId = L.regionAt(sc, [x, y]);
      delete o.node;
      delete o.layerName;
      delete o.hidden;
      delete o.locked;
      delete o.refAttrs;
    }
    const links = (kit.links || []).map((a) => ({
      ...clone(a),
      id: id(),
      levelId: sc.level.id,
      from: ids.get(a.from),
      to: ids.get(a.to),
      doorId: ids.get(a.doorId) || ''
    }));
    return { rows, links };
  }
  L.placeKit = placeKit;
});

(() => {
  const L = window.LD;
  const { id, byId, requireValid: check, inside, placed, translateExtra } = L;
  const clone = structuredClone;
  const canon = (v) => window.WorkspaceIO.canonical(v);
  const equal = (a, b) => canon(a) === canon(b);
  const localKinds = () => [
    'levels',
    'floors',
    'layers',
    'objects',
    ...Object.entries(L.records)
      .filter(([, r]) => !r.project && !r.history)
      .map(([k]) => k)
  ];
  function makeKit(sc, selection, name, category) {
    const ids = L.descendants(sc.all, new Set(selection));
    const source = sc.all.filter((o) => ids.has(o.id) && placed(o));
    check(source.length, '请先选择已布置的内容');
    const members = clone(source),
      chosen = byId(members);
    const { x, y } = L.boundAll(source.map(sc.data));
    for (const o of members) {
      o.x = L.round(o.x - x, 7);
      o.y = L.round(o.y - y, 7);
      o.layerName = sc.layerMap.get(o.layerId).name;
      if (!chosen.has(o.areaId)) delete o.areaId;
      delete o.layerId;
      delete o.floorId;
      const refs = sc.items.get(o.capsuleId)?.attrs.filter((a) => a.type === 'capsule' && o.attrs?.[a.key]);
      if (refs?.length) o.refAttrs = refs.map((a) => a.key);
      L.prepareMember?.(o, chosen);
    }
    const links = clone(sc.d.passages.filter((p) => chosen.has(p.from) && chosen.has(p.to)));
    for (const a of links) {
      if (!chosen.has(a.doorId)) delete a.doorId;
      delete a.levelId;
    }
    return { id: id(), name, category, members, links };
  }
  function portableKit(s, kit) {
    const used = new Set(),
      media = new Set(),
      items = byId(s.items);
    L.references('kits', kit, (k, key) => {
      if (k === 'items') used.add(key);
      if (k === 'levelMedia') media.add(key);
    });
    for (const key of used) {
      const item = items.get(key);
      if (item?.appearance?.imageId) media.add(item.appearance.imageId);
      for (const a of item?.attrs || []) if (a.type === 'capsule' && a.value) used.add(a.value);
    }
    const list = s.items.filter((a) => used.has(a.id)),
      groups = new Set(list.map((a) => a.groupId));
    return clone({
      type: 'kapsule-level-kit',
      version: 1,
      id: id(),
      name: kit.name,
      kit,
      items: list,
      groups: s.groups.filter((g) => groups.has(g.id)),
      levelMedia: s.levelDesign.levelMedia.filter((m) => media.has(m.id))
    });
  }
  function validateKit(file) {
    check(
      file?.type === 'kapsule-level-kit' && file.version === 1 && typeof file.kit?.name === 'string',
      '请选择关卡组合模板'
    );
    const d = { ...L.empty(), levelMedia: file.levelMedia, kits: [file.kit] };
    const state = window.KapsuleProjects.normalize({
      version: 7,
      levelDesign: d,
      meta: { title: '组合模板' },
      groups: file.groups,
      items: file.items,
      viewport: { x: 0, y: 0, zoom: 1 },
      relationTypes: [{ id: 'depends', name: '依赖', color: '#526687' }],
      instances: [],
      edges: [],
      systems: [],
      cycle: window.KapsuleProjects.emptyCycle()
    });
    return {
      ...file,
      name: file.kit.name,
      items: state.items,
      groups: file.groups,
      kit: state.levelDesign.kits[0]
    };
  }
  function capture(s, levelId, name, notes = '') {
    const X = window.WorkspaceIO;
    const file = X.exportData(s, 'level', { scope: 'levels', ids: [levelId], light: true });
    const saved = {},
      aliases = {};
    for (const k of ['groups', 'items', ...L.collections]) {
      saved[k] = clone(file[k] || []);
      if (L.records[k]?.history) saved[k] = [];
      aliases[k] = saved[k].map(({ id }) => ({ id, live: id }));
    }
    for (const p of saved.portals)
      if (p.targetId) {
        aliases.portals.push({ id: p.targetId, live: p.targetId });
        p.unresolved = p.targetId;
        p.wasEnabled = p.enabled;
        p.targetId = '';
        p.enabled = false;
      }
    return { id: id(), name, levelId, notes, time: Date.now(), saved, aliases };
  }
  function lookup(v) {
    const maps = Object.fromEntries(
      Object.entries(v.aliases).map(([k, rows]) => [k, new Map(rows.map((r) => [r.id, r.live]))])
    );
    return (k, key) => maps[k]?.get(key);
  }
  function differences(s, v) {
    const live = lookup(v),
      d = s.levelDesign;
    const items = byId(s.items),
      history = byId(v.saved.items);
    const changed = v.saved.items
      .filter((i) => {
        const current = items.get(live('items', i.id));
        if (!current) return true;
        const copy = clone(i);
        copy.id = current.id;
        if (copy.groupId) copy.groupId = live('groups', copy.groupId);
        window.WorkspaceIO.translateLevel('items', copy, (k, id) => live(k, id) || id);
        return !equal(copy, current);
      })
      .map((i) => ({ saved: i, local: items.get(live('items', i.id)) }));
    const before = v.saved.objects,
      after = inside(d, v.levelId).objects;
    const current = byId(after),
      seen = new Set(),
      rows = [];
    for (const a of before) {
      const b = current.get(live('objects', a.id));
      const name = L.title(a, history);
      if (!b) {
        rows.push({ name, action: '移除', before: a });
        continue;
      }
      seen.add(b.id);
      const mapped = clone(a);
      window.WorkspaceIO.translateLevel('objects', mapped, (k, id) => live(k, id) || id);
      window.WorkspaceIO.attributeRefs(mapped, history.get(a.capsuleId), (k, id) => live(k, id) || id);
      mapped.id = b.id;
      const moved = ['x', 'y', 'floorId', 'angle'].filter((key) => mapped[key] !== b[key]);
      const props = [...new Set([...Object.keys(mapped), ...Object.keys(b)])].filter(
        (k) => !moved.includes(k) && !equal(mapped[k], b[k])
      );
      if (moved.length || props.length)
        rows.push({
          name,
          action: [moved.length ? '移动' : '', props.length ? '属性变化' : ''].filter(Boolean).join('、'),
          before: a,
          after: b,
          fields: [...moved, ...props]
        });
    }
    for (const b of after)
      if (!seen.has(b.id)) rows.push({ name: L.title(b, items), action: '新增', after: b });
    const scope = inside(d, v.levelId);
    const labels = { levels: '关卡', floors: '空间层', layers: '图层' };
    const ref = (kind, key) => live(kind, key) || key;
    for (const kind of localKinds()) {
      if (kind === 'objects') continue;
      const source = v.saved[kind] || [];
      const dest =
        kind === 'levels'
          ? d.levels.filter((r) => r.id === v.levelId)
          : scope[kind] || d[kind].filter((r) => r.levelId === v.levelId);
      const left = byId(dest);
      const label = (r) => (labels[kind] || L.records[kind]?.label) + ' · ' + (r.name || r.id);
      for (const row of source) {
        const other = left.get(live(kind, row.id));
        if (!other) {
          rows.push({ name: label(row), action: '移除', before: row });
          continue;
        }
        left.delete(other.id);
        const original = clone(row);
        if (kind === 'portals' && original.wasEnabled !== undefined) {
          original.targetId = original.unresolved;
          original.enabled = original.wasEnabled;
          delete original.unresolved;
          delete original.wasEnabled;
        }
        window.WorkspaceIO.translateLevel(kind, original, ref);
        const fields = [...new Set([...Object.keys(original), ...Object.keys(other)])].filter(
          (key) => !['id', 'updated', 'targetName'].includes(key) && !equal(original[key], other[key])
        );
        if (fields.length)
          rows.push({ name: label(row), action: '属性变化', before: row, after: other, fields });
      }
      for (const r of left.values()) rows.push({ name: label(r), action: '新增', after: r });
    }
    return { changed, rows };
  }
  function matchCapsules(s, source, live) {
    const canUse = (i, a) => {
      const current = s.groups.find((g) => g.id === i.groupId)?.fixedRole;
      const original = source.groups.find((g) => g.id === a.groupId)?.fixedRole;
      return current === original;
    };
    return source.items.map((a) => {
      const choices = s.items.filter((i) => canUse(i, a));
      const local = choices.find((i) => i.id === live?.('items', a.id));
      const same = choices.filter((i) => i.title === a.title);
      const candidate = local || (!live && same.length === 1 ? same[0] : null);
      return { a, choices, candidate };
    });
  }
  // New definitions are appended only. Existing shared data is never overwritten.
  function bindDefinitions(s, source, choice = {}, live = null) {
    const d = s.levelDesign,
      maps = { items: new Map(), groups: new Map(), levelMedia: new Map() };
    const ref = (type, k) => maps[type]?.get(k) || live?.(type, k) || k;
    for (const m of source.levelMedia) {
      const found = d.levelMedia.find(
        (a) => a.id === live?.('levelMedia', m.id) || (m.data && a.data === m.data)
      );
      const key = found?.id || id();
      if (!found) d.levelMedia.push({ ...clone(m), id: key });
      maps.levelMedia.set(m.id, key);
    }
    const resolveGroup = (key) => {
      if (maps.groups.has(key)) return maps.groups.get(key);
      const g = source.groups.find((r) => r.id === key);
      if (!g) return '';
      const old = s.groups.find((r) =>
        g.fixedRole
          ? r.fixedRole === g.fixedRole
          : !r.fixedRole && (r.id === live?.('groups', g.id) || r.name === g.name)
      );
      const next = old?.id || id();
      if (!old) s.groups.push({ ...clone(g), id: next });
      maps.groups.set(key, next);
      return next;
    };
    for (const f of source.filters || []) if (f.groupId) resolveGroup(f.groupId);
    const created = [];
    for (const { a, choices, candidate } of matchCapsules(s, source, live)) {
      const mode = choice[a.id] || candidate?.id || '@new';
      if (mode === '@layout') {
        maps.items.set(a.id, mode);
        continue;
      }
      if (mode !== '@new') {
        check(
          choices.some((i) => i.id === mode),
          '找不到可复用的胶囊'
        );
        maps.items.set(a.id, mode);
        continue;
      }
      const n = clone(a);
      n.id = id();
      if (a.groupId) n.groupId = resolveGroup(a.groupId) || null;
      maps.items.set(a.id, n.id);
      created.push(n);
    }
    for (const n of created) {
      window.WorkspaceIO.translateLevel('items', n, ref);
      for (const a of n.attrs) if (a.type === 'capsule' && a.value === '@layout') a.value = '';
      s.items.push(n);
    }
    return { ref, maps };
  }
  function installKit(s, file, choice) {
    const { kit, items } = validateKit(file);
    const copy = clone(kit);
    if (file.items.every((i) => choice[i.id] === '@layout'))
      file = {
        ...file,
        levelMedia: file.levelMedia.filter((m) => kit.members.some((o) => o.imageId === m.id))
      };
    const { ref } = bindDefinitions(s, file, choice);
    const defs = byId(items);
    for (const o of copy.members)
      if (o.capsuleId && choice[o.capsuleId] === '@layout') {
        if (o.kind === 'instance') {
          const v = L.effective(o, defs.get(o.capsuleId));
          Object.assign(o, {
            kind: v.shape === 'ellipse' ? 'ellipse' : 'rect',
            w: v.w,
            h: v.h,
            angle: v.angle,
            color: v.color,
            name: o.name || defs.get(o.capsuleId).title
          });
        }
        delete o.capsuleId;
        delete o.attrs;
        delete o.refAttrs;
      }
    translateExtra('kits', copy, ref);
    for (const p of copy.links || []) if (p.capsuleId === '@layout') p.capsuleId = '';
    for (const o of copy.members)
      for (const key of o.refAttrs || []) if (o.attrs?.[key] === '@layout') o.attrs[key] = '';
    copy.id = id();
    s.levelDesign.kits.push(copy);
    return copy;
  }
  function materialize(s, v, choice = {}, fresh = false, name = '') {
    const live = lookup(v),
      d = s.levelDesign,
      source = v.saved;
    const { maps, ref } = bindDefinitions(s, source, choice, live);
    const existing = new Set(d.floors.filter((f) => f.levelId === v.levelId).map((f) => f.id));
    const here = (k, o) =>
      k === 'levels' ? o.id === v.levelId : o.levelId === v.levelId || existing.has(o.floorId);
    for (const k of localKinds()) {
      maps[k] = new Map();
      const elsewhere = new Set(d[k].filter((r) => fresh || !here(k, r)).map((r) => r.id));
      for (const r of source[k] || []) {
        const key = live(k, r.id);
        maps[k].set(r.id, fresh || !key || elsewhere.has(key) ? id() : key);
      }
    }
    maps.kits = new Map();
    for (const row of source.kits || []) {
      const key = live('kits', row.id);
      if (key && d.kits.some((a) => a.id === key)) maps.kits.set(row.id, key);
      else {
        const a = clone(row);
        a.id = id();
        maps.kits.set(row.id, a.id);
        translateExtra('kits', a, ref);
        d.kits.push(a);
      }
    }
    let levelId = ref('levels', source.levels[0].id);
    if (!fresh) {
      check(levelId === v.levelId, '当前关卡和快照无法对应');
      d.versions.unshift(capture(s, v.levelId, '恢复前 · ' + d.levels.find((r) => r.id === v.levelId).name));
    }
    const oldPorts = d.portals.filter((r) => r.levelId === v.levelId);
    const oldIndex = d.levels.findIndex((l) => l.id === v.levelId);
    for (const k of localKinds()) {
      if (!fresh) d[k] = d[k].filter((r) => !here(k, r));
      for (const row of source[k] || []) {
        const a = clone(row);
        a.id = ref(k, row.id);
        window.WorkspaceIO.translateLevel(k, a, ref);
        if (k === 'objects')
          window.WorkspaceIO.attributeRefs(
            a,
            source.items.find((i) => i.id === row.capsuleId),
            ref
          );
        if (k === 'levels') {
          if (name) a.name = name;
          if (fresh) {
            a.favorite = false;
            delete a.node;
          }
          a.updated = Date.now();
          if (!fresh) {
            d.levels.splice(oldIndex, 0, a);
            continue;
          }
        }
        if (k === 'portals' && a.unresolved) {
          const target = live('portals', a.unresolved);
          if (target && d.portals.some((p) => p.id === target && p.levelId !== levelId)) {
            a.targetId = target;
            a.enabled = !fresh && !!a.wasEnabled;
            delete a.unresolved;
          }
          delete a.wasEnabled;
        }
        d[k].push(a);
      }
    }
    if (!fresh)
      L.clean(d, {
        portals: new Set(oldPorts.filter((p) => !d.portals.some((a) => a.id === p.id)).map((a) => a.id))
      });
    L.reconcile(s);
    return levelId;
  }
  function trial(s, work) {
    const copy = clone(s);
    const value = work(copy);
    const checked = window.KapsuleProjects.normalize(copy);
    return { state: checked, value };
  }
  Object.assign(L, {
    localKinds,
    makeKit,
    portableKit,
    validateKit,
    capture,
    lookup,
    differences,
    matchCapsules,
    installKit,
    materialize,
    trial
  });
})();
