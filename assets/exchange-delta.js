'use strict';
(() => {
  const X = window.WorkspaceIO;
  const { token, check, copy } = X;
  // Translate references, never captions, notes, scene-local keys or control IDs.
  function translate(k, row, id, whole, rows) {
    const r = copy(row);
    r.id = id(k, r.id);
    function one(key, kind) {
      if (r[key]) r[key] = id(kind, r[key]);
    }
    function many(key, kind) {
      if (r[key]) r[key] = r[key].map((v) => id(kind, v));
    }
    if (k === 'items') one('groupId', 'groups');
    if (k === 'instances') one('capsuleId', 'items');
    if (k === 'edges' || k === 'flows') {
      for (const key of ['from', 'to']) one(key, k === 'edges' ? 'instances' : 'phases');
      one('relationTypeId', 'relationTypes');
      many('media', 'items');
    }
    if (k === 'systems') many('nodeIds', 'instances');
    if (k === 'phases') {
      many('systems', 'systems');
      many('capsules', 'items');
    }
    if (k === 'loops') {
      one('start', 'phases');
      one('parent', 'loops');
      many('phases', 'phases');
      many('flows', 'flows');
      many('defaults', 'flows');
    }
    if (k === 'plans') {
      window.UID.references(r.nodes,id);
      const item = (v) => id('items', v);
      for (const b of r.bindings || [])
        for (const v of [b.base, ...Object.values(b.changes || {})].filter(Boolean)) {
          v.targets = v.targets.map(item);
          if (v.refs) v.refs = v.refs.map(item);
        }
      for (const n of r.nodes || []) {
        if (n.icon) n.icon = id('media', n.icon);
        if (n.capsuleId) n.capsuleId = item(n.capsuleId);
      }
      for (const b of Object.values(r.backgrounds || {})) {
        b.id = id('media', b.id);
        if(b.assetId) b.assetId = id('uiAssets',b.assetId);
      }
      for (const group of r.combos || []) group.ids = group.ids.map(item);
      many('order', 'items');
      for (const key of ['frequency', 'requirements'])
        if (r[key]) r[key] = Object.fromEntries(Object.entries(r[key]).map(([key, v]) => [item(key), v]));
      for (const a of r.reviews || []) {
        a.parts[0] = r.id;
        a.parts[4] = item(a.parts[4]);
      }
    }
    if (X.progression.includes(k)) X.translateGrowth(k, r, id, row);
    if (X.economy.includes(k)) {
      window.EC.translate(k, r, id, window.EC.valueType(k, whole, rows));
      X.translateEconomyContext(r, id);
      if (k === 'ecDeliveries') window.EC.translateDelivery(r, id);
    }
    if (X.uiKinds.includes(k)) X.translateInterface(k, r, id);
    if (X.behavior.includes(k)) {
      const B = window.SB;
      if (k === 'behaviorOverrides' && r.values && rows) {
        const inputs = B.byId(rows.behaviorInputs);
        for (const v of B.overrideCapsules(r, inputs)) v.value = id('items', v.value);
      }
      B.translate(k, r, id);
    }
    if (X.level.includes(k) || k === 'items') X.translateLevel?.(k, r, id);
    return r;
  }
  X.translateRow = translate;
  X.delta = (s, w, opt) => {
    if (w === 'writing') return window.GW.deltaFile(s, opt);
    const current = X.exportData(s, w, opt);
    const snapshot = s.snapshots?.find((a) => a.id === opt.snapshot)?.data;
    const origin = opt.origin;
    const links = s.exchange?.links?.filter((a) => a.source === origin) || [];
    check(snapshot || links.length, '请选择比较基准');
    const index = new Map(links.map((l) => [token(l.kind, l.id), l]));
    const id = (k, key) => index.get(token(k, key))?.key || key;
    const old = snapshot
      ? current.uiScope ? window.UID.scopedBaseline(snapshot, opt)
      : current.ecScope ? window.EC.selectionBaseline(snapshot,opt)
      : w === 'progression' && current.growthScope
        ? window.PG.scopeBaseline(snapshot, opt)
        : w === 'mapping' &&
        (!snapshot.controls ||
          (opt.scope === 'plans' && !snapshot.controls.plans.some((p) => opt.ids.includes(p.id))))
        ? { baseline: {} }
        : X.exportData(snapshot, w, { ...opt, attachments: [] })
      : null;
    const { workspace, name, scope } = current;
    const out = {
      ...X.defaults,
      workspace,
      name,
      scope,
      mode: 'delta',
      source: origin || current.source,
      baseline: {},
      delete: {}
    };
    const rows = X.rows(s);
    const definitions = window.LD.byId(rows.items);
    // A region is an object. It has no separate workspace collection to look up
    // once one of its children has been removed.
    const owners = new Set(
      scope === 'areas' && w === 'level'
        ? (current.objects || [])
            .filter((r) => r.kind === 'area' && current.scopeInfo?.focus.objects?.includes(r.id))
            .map((r) => r.id)
        : current.uiScope ? current.uiScope.ids.map(key=>token(scope,key))
        : current.growthScope
          ? Object.values(current.growthScope.focus).flat()
          : (current[scope] || []).map((r) => r.id)
    );
    const inSelection = current.ecScope && window.EC.selectionDeletes(opt.ids, links, old);
    for (const k of X.allowed[w]) {
      if (w === 'level' && window.LD.records[k]?.history && !opt.history && scope !== k) continue;
      if (!current[k] || (w === 'cycle' && X.graph.includes(k))) continue;
      const before = old ? old[k] || [] : links.filter((l) => l.kind === k && l.workspace === w);
      for (const row of current[k]) {
        const key = token(k, row.id),
          link = index.get(key);
        const base = old ? old.baseline[key] : link?.synced;
        if (!base && row.fixedRole && row.id === 'fixed-' + row.fixedRole) continue;
        const changed = base
          ? Object.fromEntries(
              Object.entries(row).filter(([key, v]) => key === 'id' || base[key] !== X.fingerprint(v))
            )
          : row;
        const optional =
          w === 'level' ? window.LD.optionalFields[k] :
          w === 'progression' ? window.PG.optionalFields?.[k] :
          w === 'ui' ? X.interfaceOptional[k] :
          w === 'behavior' ? X.behaviorOptional[k] :
          w === 'economy' ? window.EC.schema[k]?.optional : null;
        if (base && optional) {
          const unset = optional.filter((key) => base[key] !== undefined && !(key in row));
          if (unset.length) changed.unset = unset;
        }
        if (base && X.progression.includes(k)) {
          const edits = window.PG.deltaCells(k, id(k, row.id), row, changed, base, current.growthScope);
          if (edits.length) {
            (out.growthEdits ??= []).push(...edits);
            out.baseline[token(k, id(k, row.id))] = old ? base : { ...link.base, ...link.external };
          }
        }
        if (base && Object.keys(changed).length === 1) continue;
        if (X.progression.includes(k) && ('targetId' in changed || 'capsuleId' in changed) && row.kind) changed.kind = row.kind;
        const data = translate(k, changed, id, row, rows);
        if (k === 'objects') X.attributeRefs(data, definitions.get(row.capsuleId), id);
        if (k === 'media' && data.sameAs) {
          delete data.sameAs;
          data.data = rows.media.find((a) => a.id === row.id).data;
        }
        (out[k] ??= []).push(data);
        if (base) out.baseline[token(k, data.id)] = old ? base : { ...link.base, ...link.external };
      }
      const currentIds = new Set(rows[k].map((r) => r.id));
      for (const a of before) {
        if (currentIds.has(a.id) || (w === 'ui' && !X.uiKinds.includes(k))) continue;
        if (current.uiScope && !(old ? window.UID.scopeOwners(k,a) : a.owners || []).some(key=>owners.has(key))) continue;
        if (inSelection ? !inSelection(k, a) : scope !== 'all' && !old && !a.owners?.some((owner) => owners.has(owner))) continue;
        if (scope !== 'all' && ['items', 'groups', 'relationTypes', 'media'].includes(k)) continue;
        if (['level', 'progression', 'economy', 'behavior'].includes(w) && ['items', 'groups', 'levelMedia'].includes(k)) continue;
        const key = id(k, a.id);
        (out.delete[k] ??= []).push(key);
        if (['level', 'progression', 'economy', 'behavior', 'ui'].includes(w)) {
          const base = old ? old.baseline[token(k, a.id)] : a.external ? { ...a.base, ...a.external } : a.base;
          if (base) out.baseline[token(k, key)] = base;
        }
      }
    }
    if (current.uiScope) out.uiScope = {...current.uiScope, ids: current.uiScope.ids.map(key => id(scope,key))};
    if (current.ecTargets) out.ecTargets = current.ecTargets.map(key => id(scope, key));
    if (current.ecScope) out.ecScope = window.EC.mapSelection(current.ecScope, id);
    if (current.growthScope) out.growthScope = window.PG.mapScope(current.growthScope, id);
    if (current.growthRefs) out.growthRefs = current.growthRefs.map(r => ({...r, id:id(r.kind,r.id)}));
    if (current.scopeInfo) out.scopeInfo = window.LD.translateInfo(current.scopeInfo, id);
    if (current.refs)
      out.refs = current.refs.map((r) => ({ ...r, id: id(r.kind === 'system' ? 'systems' : 'loops', r.id) }));
    return out;
  };
})();
