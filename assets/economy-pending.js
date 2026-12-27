'use strict';
(() => {
  const E = window.EC,
    { token, check } = E;
  const kinds = ['items', ...E.collections];
  function validatePending(list) {
    if (list === undefined) return;
    const X = window.WorkspaceIO;
    check(
      Array.isArray(list) &&
        list.every(
          (a) =>
            a &&
            X.validId(a.id) &&
            a.file?.workspace === 'economy' &&
            a.file.scope === 'selection' &&
            a.file.mode === 'delta' &&
            Array.isArray(a.missing) &&
            a.missing.every(
              (r) => r && kinds.includes(r.kind) && X.validId(r.id) && typeof r.name === 'string'
            )
        ),
      '数值工作区的待解析内容无效'
    );
    for (const a of list) X.parse(a.file);
  }
  // Keep incomplete operations outside the live design. Complete, unrelated rows can still merge.
  function holdSelection(d, m, exchange, opt) {
    const X = window.WorkspaceIO,
      result = { held: [], missing: [], resolved: [] };
    const prior = exchange.economyPending || [],
      info = d.ecScope;
    if (!info && !prior.length) return null;
    const entries = new Map(),
      reverse = new Map(),
      blocked = new Set();
    const edge = (from, to) => {
      if (!reverse.has(from)) reverse.set(from, new Set());
      reverse.get(from).add(to);
    };
    for (const k of kinds) for (const r of d[k]) entries.set(token(k, r.id), [k, r]);
    if (prior.length) {
      const left = prior.filter(
        (a) =>
          !(
            a.file.source === m.source &&
            (a.id === opt.revisit ||
              kinds.every((k) => (a.file[k] || []).every((r) => entries.has(token(k, r.id)))))
          )
      );
      if (left.length) exchange.economyPending = left;
      else delete exchange.economyPending;
    }
    if (!info?.external.length) return result;
    const present = E.byId({ items: m.local.items, economy: m.local });
    for (const [key, [k, r]] of entries) {
      if (k === 'items') {
        for (const a of r.attrs || [])
          if (a.type === 'capsule' && a.value) edge(token('items', a.value), key);
        continue;
      }
      for (const [target, id] of E.refs(k, r, d)) edge(token(target, id), key);
      // Do not publish half a recipe, a partial settlement or a different random distribution.
      const owner = E.parent(k, r);
      if (owner && entries.has(token(...owner))) edge(key, token(...owner));
    }
    for (const ext of info.external) {
      const { kind, id } = ext,
        key = token(kind, id);
      const linked = m.resolve(kind, id);
      if (linked && present[kind].has(linked)) continue;
      const assign = opt.matches?.[key],
        found = present[kind].get(assign);
      const candidates = m.local[kind].map((r) => ({ id: r.id, name: E.display(present, kind, r) }));
      m.choices.push({
        t: key,
        k: kind,
        r: ext,
        pending: true,
        candidates,
        selection: found ? assign : '',
        reason: '外部引用'
      });
      if (found) {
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
            workspace: 'economy'
          });
        result.resolved.push(ext);
      } else {
        result.missing.push(ext);
        if (reverse.has(key)) for (const dep of reverse.get(key)) blocked.add(dep);
        else for (const dep of E.selectionKeys(info)) if (entries.has(dep)) blocked.add(dep);
      }
    }
    if (!result.missing.length) return result;
    for (const key of blocked) for (const dep of reverse.get(key) || []) blocked.add(dep);
    if (!blocked.size) return result;
    const file = {
      ...X.defaults,
      workspace: 'economy',
      mode: 'delta',
      scope: 'selection',
      source: m.source,
      name: d.name || '数值组合选区',
      ecScope: X.copy(info),
      baseline: {}
    };
    for (const key of blocked) {
      const [kind, r] = entries.get(key);
      (file[kind] ??= []).push(r);
      result.held.push({ kind, id: r.id, name: X.name(r) });
      if (d.baseline?.[key]) file.baseline[key] = d.baseline[key];
    }
    for (const k of kinds) d[k] = d[k].filter((r) => !blocked.has(token(k, r.id)));
    (exchange.economyPending ??= []).push({
      id: token(m.source, [...blocked].sort()),
      file,
      missing: result.missing
    });
    return result;
  }
  Object.assign(E, { holdSelection, validatePending });
})();
