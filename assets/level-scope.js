'use strict';
(() => {
  const L = window.LD;
  const refsFor = (k, row, items, visit) => {
    if (L.records[k]?.history) return;
    const X = window.WorkspaceIO;
    const ref = (type, id) => {
      if (id) visit(type, id, false);
      return id;
    };
    ref.maybe = ref.optional = (type, id) => {
      if (id) visit(type, id, true);
      return id;
    };
    const copy = structuredClone(row);
    if (k === 'items' && copy.groupId) ref('groups', copy.groupId);
    if (k === 'objects') X.attributeRefs(copy, items.get(copy.capsuleId), ref);
    X.translateLevel(k, copy, ref);
  };
  const sections = () => ['groups', 'items', ...L.collections];
  function scopeFocus(a, scope, ids, objects) {
    if (scope === 'all') return {};
    const focus = { [scope === 'areas' || scope === 'selection' ? 'objects' : scope]: [...ids] };
    if (['levels', 'areas', 'floors', 'layers'].includes(scope)) focus.objects = objects.map((o) => o.id);
    const members = new Set(focus.objects);
    if (['layers', 'floors', 'areas', 'selection'].includes(scope)) {
      const take = (k, pred) => {
        const keys = a[k].filter(pred).map((r) => r.id);
        if (keys.length) focus[k] = keys;
      };
      take('patrols', (r) => members.has(r.objectId));
      take('triggers', (r) => members.has(r.event.objectId) || members.has(r.event.areaId));
      take('generators', (r) => members.has(r.areaId));
      take('passages', (r) => members.has(r.from) && members.has(r.to));
      take('portals', (r) => members.has(r.areaId) || members.has(r.objectId));
      if (scope === 'floors' || scope === 'layers')
        take('routes', (r) => ids.includes(scope === 'floors' ? r.floorId : r.layerId));
    }
    return focus;
  }
  L.hook(L, 'scopeExtra', ({ a, scope, pick, included, opt }) => {
    for (const [kind, id] of opt.extend || []) if (L.collections.includes(kind)) pick(kind, id);
    if (['areas', 'layers', 'selection'].includes(scope)) {
      for (const t of a.triggers) if (included.has(t.event.areaId)) pick('triggers', t.id);
      for (const p of a.passages) if (included.has(p.from) && included.has(p.to)) pick('passages', p.id);
    }
  });
  function describe(a, kind, id, maps) {
    const map = (k) => (maps[k] ??= L.byId(a[k] || []));
    const row = map(kind).get(id);
    const floor = map('floors').get(row?.floorId);
    const level = map('levels').get(row?.levelId || floor?.levelId);
    const name = row?.name || row?.title || map('items').get(row?.capsuleId)?.title || L.kinds[row?.kind] || id;
    return {
      kind,
      id,
      name,
      ...(row?.kind ? { type: row.kind } : {}),
      ...(floor ? { floor: floor.name } : {}),
      ...(level ? { level: level.name } : {})
    };
  }
  // A connection identifies the far end by name and key. The rest of that room stays outside the file.
  function scopeDetails(a, out, scope, focus, opt) {
    if (scope === 'all') return;
    const X = window.WorkspaceIO;
    const maps = {},
      external = new Map(),
      connections = [];
    const focused = new Set(focus.objects || []);
    const entries = Object.entries(focus);
    const only = opt.only || opt.deps === 'only';
    const keys = Object.fromEntries(entries.map(([k, ids]) => [k, new Set(ids)]));
    const routes = opt.fullRoutes !== false;
    if (scope !== 'levels' && only) {
      for (const k of sections())
        if (!['floors', 'layers', 'levels'].includes(k))
          out[k] = (out[k] || []).filter((r) => keys[k]?.has(r.id));
    }
    if (scope !== 'levels' && !routes && scope !== 'routes') {
      out.routes = out.routes.filter((r) => keys.routes?.has(r.id));
    }
    const sent = Object.fromEntries(sections().map((k) => [k, new Set((out[k] || []).map((r) => r.id))]));
    const note = (kind, id) => {
      if (!id || sent[kind]?.has(id)) return;
      const t = X.token(kind, id);
      if (!external.has(t)) external.set(t, describe(a, kind, id, maps));
    };
    for (const k of sections())
      for (const r of out[k] || []) refsFor(k, r, (maps.items ??= L.byId(a.items)), note);
    for (const r of a.passages) {
      if (![r.from, r.to, r.doorId].some((id) => focused.has(id)) || sent.passages.has(r.id)) continue;
      const c = { id: r.id, name: r.name, from: r.from, to: r.to };
      for (const key of ['doorId', 'cost', 'oneWay', 'initial', 'condition', 'type'])
        if (r[key] != null) c[key] = r[key];
      connections.push(c);
      for (const id of [r.from, r.to, r.doorId]) note('objects', id);
    }
    if (scope !== 'levels' || connections.length || external.size) {
      out.scopeInfo = {
        focus: scope === 'levels' ? { levels: focus.levels } : focus,
        external: [...external.values()],
        connections
      };
    }
  }
  function translateInfo(info, ref) {
    const focus = Object.fromEntries(
      Object.entries(info.focus).map(([k, list]) => [k, list.map((id) => ref(k, id))])
    );
    return {
      focus,
      external: info.external.map((a) => ({ ...a, id: ref(a.kind, a.id) })),
      connections: (info.connections || []).map((a) => ({
        ...a,
        id: ref('passages', a.id),
        from: ref('objects', a.from),
        to: ref('objects', a.to),
        ...(a.doorId ? { doorId: ref('objects', a.doorId) } : {})
      }))
    };
  }
  // Keep incomplete rows outside the live design. Resolution always goes through the same preview, undo and snapshot.
  function holdMissing(d, m, exchange, opt) {
    const X = window.WorkspaceIO;
    const result = { missing: [], held: [], resolved: [] };
    const pending = exchange.levelPending || [];
    if (!d.scopeInfo && !opt.revisit && !pending.length) return result;
    const token = X.token,
      info = d.scopeInfo || { focus: {}, external: [] };
    const catalog = new Map(info.external.map((a) => [token(a.kind, a.id), a]));
    const entries = new Map(),
      blocked = new Set(),
      missing = new Map(),
      dependencies = new Map(),
      reverse = new Map();
    for (const k of sections()) for (const row of d[k]) entries.set(token(k, row.id), [k, row]);
    const items = L.byId([...m.local.items, ...d.items]);
    const present = Object.fromEntries(sections().map((k) => [k, L.byId(m.local[k])]));
    for (const [key, [k, row]] of entries)
      refsFor(k, row, items, (kind, id, optional) => {
        if (optional) return;
        const t = token(kind, id);
        if (entries.has(t)) {
          if (!reverse.has(t)) reverse.set(t, []);
          reverse.get(t).push(key);
          return;
        }
        const ext = catalog.get(t);
        if (!ext) return;
        const live = m.resolve(kind, id);
        if (live && present[kind]?.has(live)) return;
        const assign = opt.matches?.[t];
        if (assign && present[kind]?.has(assign)) {
          m.bind(kind, id, assign);
          const link = m.link(kind, id);
          if (link) Object.assign(link, { id: assign, reference: true, base: {} });
          else
            exchange.links.push({
              source: m.source,
              kind,
              key: id,
              id: assign,
              reference: true,
              base: {},
              workspace: 'level'
            });
          result.resolved.push(ext);
        } else {
          missing.set(t, ext);
          blocked.add(key);
        }
        if (!dependencies.has(t)) {
          const candidates = m.local[kind].filter((r) => !ext.type || r.kind === ext.type);
          const choice = {
            t,
            k: kind,
            r: ext,
            pending: true,
            candidates,
            selection: assign || '',
            reason: '外部引用'
          };
          dependencies.set(t, choice);
          m.choices.push(choice);
        }
      });
    for (const key of blocked) for (const owner of reverse.get(key) || []) blocked.add(owner);
    const replaced = new Set([...entries.keys()]);
    if (pending.length) {
      exchange.levelPending = pending.filter(
        (a) =>
          a.id !== opt.revisit &&
          !(
            a.file.source === m.source &&
            sections().every((k) => (a.file[k] || []).every((r) => replaced.has(token(k, r.id))))
          )
      );
      if (!exchange.levelPending.length) delete exchange.levelPending;
    }
    if (!blocked.size) return result;
    X.check(opt.mode !== 'replace', '外部引用尚未指定，不能替换关卡。请先合并或补齐依赖。');
    const file = {
      ...X.defaults,
      workspace: 'level',
      source: m.source,
      name: d.name || '关卡外部引用',
      mode: 'delta',
      scope: d.scope,
      baseline: {},
      scopeInfo: info
    };
    for (const key of blocked) {
      const [kind, r] = entries.get(key);
      (file[kind] ??= []).push(r);
      result.held.push({ kind, id: r.id, name: X.name(r) });
      if (d.baseline?.[key]) file.baseline[key] = d.baseline[key];
    }
    result.missing = [...missing.values()];
    for (const kind of sections()) d[kind] = d[kind].filter((r) => !blocked.has(token(kind, r.id)));
    const id = X.token(m.source, [...blocked].sort());
    (exchange.levelPending ??= []).push({ id, file, missing: result.missing });
    return result;
  }
  // A delta may change only a shared definition. Its exported focus identifies the local instances in scope.
  function includeInstances(s, d, opt) {
    const keys = d.scopeInfo?.focus?.objects;
    if (!keys?.length || !d.items.length || d.mode !== 'delta') return;
    const same = (s.exchange?.source || opt.source) === d.source;
    const links = new Map(
      (s.exchange?.links || [])
        .filter((a) => a.source === d.source && !a.range)
        .map((a) => [window.WorkspaceIO.token(a.kind, a.key), a.id])
    );
    const resolve = (k, id) => links.get(window.WorkspaceIO.token(k, id)) || (same ? id : null);
    const items = new Set(d.items.map((r) => resolve('items', r.id))),
      objects = L.byId(s.levelDesign.objects);
    const skip = new Set([...d.objects.map((a) => a.id), ...(d.delete?.objects || [])]);
    for (const id of keys) {
      if (skip.has(id)) continue;
      const o = objects.get(resolve('objects', id));
      if (o?.kind === 'instance' && items.has(o.capsuleId)) d.objects.push({ id });
    }
  }
  Object.assign(L, {
    includeInstances,
    scopeFocus,
    scopeDetails,
    translateInfo,
    holdMissing,
    refsFor,
    describe
  });
})();
