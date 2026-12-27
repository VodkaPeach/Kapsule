'use strict';
(() => {
  const E = window.EC,
    { token, check } = E;
  // Row and column IDs also address calculated cells that have no stored value.
  function selection(a, ids, options = {}) {
    const X = window.WorkspaceIO,
      m = E.byId({ items: a.items, economy: a }),
      children = E.contents(a);
    const excluded = new Set(options.exclude || []),
      partial = options.dependencies === 'picked';
    const wanted = new Set(),
      focus = new Set(),
      ownedByFocus = new Set(),
      whole = new Set(),
      pending = [],
      regions = new Set(),
      grid = new Map(),
      rows = new Map(),
      cols = new Map();
    const add = (kind, id, expand = false, root = false, inScope = root) => {
      const key = token(kind, id);
      if (root) focus.add(key);
      if (!wanted.has(key) || (expand && !whole.has(key)) || (partial && inScope && !ownedByFocus.has(key))) {
        if (inScope) ownedByFocus.add(key);
        if (expand) whole.add(key);
        wanted.add(key);
        pending.push([kind, id]);
      }
    };
    const append = (map, id, r) => {
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(r);
    };
    for (const r of a.ecRows) append(rows, r.tableId, r);
    for (const r of a.ecColumns) append(cols, r.tableId, r);
    for (const r of a.ecCells) grid.set(token(r.rowId, r.columnId), r);
    const positions = new Map(),
      orderedTables = new Set();
    for (const list of rows.values())
      list.sort((a, b) => a.order - b.order).forEach((r, i) => positions.set(r.id, i));
    function region(rowId, columnId, root = false, inScope = root) {
      const r = m.ecRows.get(rowId),
        c = m.ecColumns.get(columnId),
        key = token(rowId, columnId);
      check(r && c && r.tableId === c.tableId, '选区中的行或列已移除，请重新选择');
      const entry = grid.get(key);
      add('ecRows', rowId, false, root, inScope);
      add('ecColumns', columnId, false, root, inScope);
      if (entry) add('ecCells', entry.id, false, root, inScope);
      regions.add(key);
    }
    for (const key of ids) {
      const [k, id] = JSON.parse(key);
      if (k === 'region') {
        region(id[0], id[1], true);
        continue;
      }
      check(
        E.collections.includes(k) && m[k].has(id),
        '要交付的' + (E.labels[k] || '对象') + '已移除，请重新选择'
      );
      add(k, id, true, true);
    }
    check(focus.size, '请选择要交付的内容');
    const owned = new Map();
    for (const r of a.ecBindings)
      owned.set(JSON.stringify([r.capsuleId, r.objectId || '', r.definitionId]), r.id);
    const override = new Map();
    for (const r of a.ecOverrides) append(override, r.modelId, r);
    function more(k, r) {
      if (k === 'items') {
        for (const attr of r.attrs || []) if (attr.type === 'capsule' && attr.value) add(k, attr.value);
        return;
      }
      const expand = whole.has(token(k, r.id)),
        own = ownedByFocus.has(token(k, r.id));
      if (k === 'ecRows' && expand) for (const c of cols.get(r.tableId) || []) region(r.id, c.id, false, own);
      if (k === 'ecColumns' && expand)
        for (const row of rows.get(r.tableId) || []) region(row.id, r.id, false, own);
      if (k === 'ecCells') region(r.rowId, r.columnId, false, own);
      if (expand || !['ecTables', 'ecRows', 'ecModels'].includes(k))
        for (const [kind, id] of children.get(token(k, r.id)) || [])
          add(kind, id, kind === 'ecRows', false, own);
      if (k === 'ecBins') for (const stock of a.ecStocks) if (stock.binId === r.id) add('ecStocks', stock.id);
      if (k === 'ecTemplates')
        for (const id of r.capsuleIds || [])
          for (const def of r.definitionIds) {
            const b = owned.get(JSON.stringify([id, '', def]));
            if (b) add('ecBindings', b);
          }
      if (k === 'ecRows' && r.targetModelId)
        for (const v of override.get(r.targetModelId) || []) add('ecOverrides', v.id);
      for (const [kind, id] of E.refs(k, r, a)) {
        const table = kind === 'ecTables' && ['ecCurves', 'ecQueries'].includes(k);
        const model =
          kind === 'ecModels' &&
          ['ecScenarios', 'ecStrategies', 'ecRules'].includes(k) &&
          [r.childId, r.targetModelId].includes(id);
        add(kind, id, table || model);
      }
    }
    const include = (key) => focus.has(key) || ((!partial || ownedByFocus.has(key)) && !excluded.has(key));
    let index = 0;
    const flush = () => {
      while (index < pending.length) {
        const [k, id] = pending[index++],
          r = m[k]?.get(id);
        if (r && include(token(k, id))) more(k, r);
      }
    };
    flush();
    // Resolve positional expressions on the source order, even when rows are filtered in the editor.
    for (const pair of regions) {
      const [rowId, columnId] = JSON.parse(pair),
        row = m.ecRows.get(rowId),
        col = m.ecColumns.get(columnId),
        entry = grid.get(pair);
      if (!include(token('ecRows', rowId)) || !include(token('ecColumns', columnId))) continue;
      const seq = rows.get(row.tableId),
        i = positions.get(rowId);
      if (row.capsuleId && col.definitionId) {
        const binding =
          owned.get(JSON.stringify([row.capsuleId, row.objectId || '', col.definitionId])) ||
          owned.get(JSON.stringify([row.capsuleId, '', col.definitionId]));
        if (binding) add('ecBindings', binding);
      }
      for (const expression of [entry?.formula, col.formula, col.min, col.max]) {
        if (typeof expression !== 'string') continue;
        if (!orderedTables.has(row.tableId) && /\[(index|first|last)\]/.test(expression)) {
          orderedTables.add(row.tableId);
          for (const r of seq) add('ecRows', r.id);
        }
        for (const [, tag, id] of expression.matchAll(/\[(prev|next|col):([^\]]+)\]/g)) {
          const other = seq[i + { prev: -1, next: 1, col: 0 }[tag]];
          if (other && m.ecColumns.get(id)?.tableId === row.tableId) region(other.id, id);
        }
        for (const [, otherId] of expression.matchAll(/\[row:([^\]]+)\]/g))
          for (const [, c] of expression.matchAll(/\[col:([^\]]+)\]/g))
            if (m.ecRows.get(otherId)?.tableId === m.ecColumns.get(c)?.tableId && m.ecRows.has(otherId))
              region(otherId, c);
      }
      flush();
    }
    const part = E.empty(),
      selected = new Set(),
      external = [],
      primary = {};
    for (const key of wanted) {
      const [kind, id] = JSON.parse(key),
        r = m[kind]?.get(id);
      if (focus.has(key)) (primary[kind] ??= []).push(id);
      if (r && include(key)) selected.add(key);
      else external.push({ kind, id, name: r ? E.display(m, kind, r) : id });
    }
    for (const k of E.collections) part[k] = a[k].filter((r) => selected.has(token(k, r.id)));
    X.dependencies(
      part,
      a,
      new Set(a.items.filter((r) => selected.has(token('items', r.id))).map((r) => r.id)),
      'economy'
    );
    part.ecScope = { focus: primary, external };
    return part;
  }
  function selectionInfo(d) {
    const X = window.WorkspaceIO,
      info = d.ecScope;
    if (d.ecTargets !== undefined) {
      check(
        ['ecModels', 'ecTables', 'ecCurves', 'ecPlans', 'ecScenarios'].includes(d.scope) &&
          Array.isArray(d.ecTargets) &&
          d.ecTargets.length &&
          d.ecTargets.every(X.validId) &&
          new Set(d.ecTargets).size === d.ecTargets.length,
        '替换目标范围无效'
      );
      if (d.mode === 'full') {
        const ids = new Set(d[d.scope].map((r) => r.id));
        check(
          d.ecTargets.every((id) => ids.has(id)),
          '不能指定文件中没有的替换目标'
        );
      }
    }
    if (d.scope !== 'selection') {
      check(!Object.hasOwn(d, 'ecScope'), 'ecScope 只用于组合选区');
      return;
    }
    check(
      info &&
        info.focus &&
        Array.isArray(info.external) &&
        Object.keys(info).every((k) => ['focus', 'external'].includes(k)),
      '组合选区需要 ecScope.focus 和 external'
    );
    const keys = Object.keys(info.focus);
    check(keys.length && keys.every((k) => E.collections.includes(k)), '组合选区缺少有效的来源类型');
    for (const [k, ids] of Object.entries(info.focus)) {
      check(
        Array.isArray(ids) && ids.length && ids.every(X.validId) && new Set(ids).size === ids.length,
        '选区标识无效或重复 · ' + k
      );
      if (d.mode === 'full') {
        const included = new Set(d[k].map((r) => r.id));
        check(
          ids.every((id) => included.has(id)),
          '选区中缺少' + E.labels[k]
        );
      }
    }
    const seen = new Set(),
      included = new Set();
    for (const k of [...E.collections, 'items']) for (const r of d[k]) included.add(token(k, r.id));
    for (const r of info.external) {
      check(
        r &&
          (r.kind === 'items' || E.collections.includes(r.kind)) &&
          X.validId(r.id) &&
          typeof r.name === 'string' &&
          Object.keys(r).every((k) => ['kind', 'id', 'name'].includes(k)),
        '选区外部引用无效'
      );
      const key = token(r.kind, r.id);
      check(!seen.has(key) && !included.has(key), '随附内容与外部引用重复');
      seen.add(key);
    }
  }
  function selectionKeys(info) {
    return Object.entries(info.focus)
      .flatMap(([k, ids]) => ids.map((id) => token(k, id)))
      .sort();
  }
  function selectionBaseline(snapshot, opt) {
    const m = E.byId(snapshot);
    const ids = opt.ids.filter((key) => {
      const [k, id] = JSON.parse(key);
      return k === 'region' ? m.ecRows.has(id[0]) && m.ecColumns.has(id[1]) : m[k].has(id);
    });
    return ids.length
      ? window.WorkspaceIO.exportData(snapshot, 'economy', { ...opt, ids })
      : { baseline: {} };
  }
  // A cleared cell no longer has a row in the current file. Compare the original coordinate
  // fingerprints, not the enclosing table alone, so adjacent deletions stay local.
  function selectionDeletes(ids, links, old) {
    const X = window.WorkspaceIO,
      focus = new Set(ids),
      regions = new Set(),
      rows = new Set(),
      cols = new Set();
    for (const key of ids) {
      const [k, id] = JSON.parse(key);
      if (k === 'region') regions.add(token(X.fingerprint(id[0]), X.fingerprint(id[1])));
      if (k === 'ecRows') rows.add(X.fingerprint(id));
      if (k === 'ecColumns') cols.add(X.fingerprint(id));
    }
    const origin = new Map(links.map((l) => [token(l.kind, l.id), l]));
    const snapshot = old && E.byId({ items: old.items || [], economy: old });
    function member(k, r) {
      if (!r || !E.schema[k]) return false;
      if (focus.has(token(k, r.id))) return true;
      if (k === 'ecCells') {
        const base = old ? old.baseline[token(k, r.id)] : r.synced;
        if (
          base &&
          (rows.has(base.rowId) || cols.has(base.columnId) || regions.has(token(base.rowId, base.columnId)))
        )
          return true;
      }
      if (snapshot) {
        const parent = E.parent(k, r);
        return !!parent && member(parent[0], snapshot[parent[0]].get(parent[1]));
      }
      const owner = k === 'ecCells' ? 'ecTables' : E.schema[k].refs?.[E.owners[k] || 'modelId'];
      if (!owner) return false;
      const parentId = r.owners?.[0];
      if (!parentId) return false;
      const key = token(owner, parentId);
      return focus.has(key) || member(owner, origin.get(key));
    }
    return member;
  }
  function mapSelection(info, ref) {
    const focus = Object.fromEntries(
      Object.entries(info.focus).map(([k, ids]) => [k, ids.map((id) => ref(k, id))])
    );
    return { focus, external: info.external.map((r) => ({ ...r, id: ref(r.kind, r.id) })) };
  }
  Object.assign(E, {
    selection,
    selectionInfo,
    selectionKeys,
    selectionBaseline,
    selectionDeletes,
    mapSelection
  });
})();
