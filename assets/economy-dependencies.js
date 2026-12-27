'use strict';
(() => {
  const E = window.EC,
    { token, check } = E;
  // Ownership controls whole-object export and removal. Referencing a definition never owns it.
  const owners = {
    ecColumns: 'tableId',
    ecRows: 'tableId',
    ecCells: 'rowId',
    ecQueries: 'tableId',
    ecPoints: 'curveId',
    ecAdjustments: 'planId',
    ecPins: 'planId'
  };
  function parent(k, r) {
    const field = owners[k] || (E.schema[k]?.refs?.modelId ? 'modelId' : null);
    if (field && r[field]) return [E.schema[k].refs[field], r[field]];
  }
  function contents(d) {
    const index = new Map();
    const add = (owner, k, r) => {
      const key = token(...owner);
      if (!index.has(key)) index.set(key, []);
      index.get(key).push([k, r.id]);
    };
    for (const k of E.collections)
      for (const r of d[k]) {
        const owning = parent(k, r);
        if (owning) add(owning, k, r);
      }
    return index;
  }
  function cascade(d, remove, replace) {
    const kids = contents(d),
      queue = [];
    for (const k of E.collections) for (const id of remove[k]) queue.push([k, id]);
    if (replace)
      for (const id of replace.ids)
        for (const [k, key] of kids.get(token(replace.kind, id)) || []) {
          if (!replace.included[k].has(key)) queue.push([k, key]);
          if (k === 'ecRows' || k === 'ecOffers')
            for (const [ck, cell] of kids.get(token(k, key)) || [])
              if (!replace.included[ck].has(cell)) queue.push([ck, cell]);
        }
    for (const [k, key] of queue) {
      remove[k].add(key);
      for (const child of kids.get(token(k, key)) || [])
        if (!remove[child[0]].has(child[1])) queue.push(child);
    }
    for (const a of d.ecCells) if (remove.ecColumns.has(a.columnId)) remove.ecCells.add(a.id);
  }
  function removeObject(s, k, id) {
    const d = s.economy,
      remove = Object.fromEntries(E.collections.map((key) => [key, new Set()]));
    remove[k].add(id);
    cascade(d, remove);
    const m = E.byId(s);
    for (const kind of E.collections)
      for (const r of d[kind]) {
        if (remove[kind].has(r.id)) continue;
        for (const [to, key] of E.refs(kind, r, d))
          check(
            !remove[to]?.has(key),
            '请先解除' + E.labels[kind] + '「' + E.display(m, kind, r) + '」的引用'
          );
      }
    for (const kind of E.collections)
      if (remove[kind].size) d[kind] = d[kind].filter((r) => !remove[kind].has(r.id));
  }
  function duplicateObject(d, k, key, name, uid = () => window.WorkspaceIO.uid()) {
    const nested = contents(d),
      all = new Map(),
      queue = [[k, key]];
    for (const [kind, id] of queue) {
      all.set(token(kind, id), uid());
      queue.push(...(nested.get(token(kind, id)) || []));
    }
    const map = (kind, id) => all.get(token(kind, id)) || id;
    for (const kind of E.collections) {
      for (const row of d[kind].slice()) {
        const id = all.get(token(kind, row.id));
        if (!id) continue;
        const copy = { ...structuredClone(row), id };
        if (kind === k) copy.name = name;
        E.translate(kind, copy, map, E.valueType(kind, row, d));
        d[kind].push(copy);
      }
    }
    return map(k, key);
  }
  function auditTables(sc, max = 100) {
    const c = E.context(sc),
      grid = c.grid(),
      issues = [],
      duplicates = new Set();
    const add = (message, row = {}) => {
      if (issues.length < max) issues.push({ message, ...row });
    };
    for (const table of sc.d.ecTables) {
      const rows = grid.rows.get(table.id) || [],
        cols = grid.columns.get(table.id) || [];
      if (!rows.length || !cols.length) add(table.name + ' · 请补充行列', { tableId: table.id });
      for (const col of cols) {
        const keys = new Map();
        for (const row of rows) {
          const cell = grid.safe(row.id, col.id);
          if (cell.error)
            add(table.name + ' · ' + cell.error, { tableId: table.id, rowId: row.id, columnId: col.id });
          if (col.unique && cell.value !== undefined) {
            const key = JSON.stringify(cell.value),
              other = keys.get(key);
            if (other) {
              duplicates.add(token(other, col.id));
              duplicates.add(token(row.id, col.id));
              add(table.name + ' · ' + col.name + ' 重复键 ' + cell.value, {
                tableId: table.id,
                rowId: row.id,
                columnId: col.id
              });
            } else keys.set(key, row.id);
          }
        }
      }
    }
    for (const q of sc.d.ecQueries) {
      const groups = new Map();
      for (const row of grid.rows.get(q.tableId) || []) {
        const key = grid.safe(row.id, q.keyId);
        const category = q.key2Id ? grid.safe(row.id, q.key2Id).value : '';
        if (key.error) continue;
        if (!groups.has(category)) groups.set(category, []);
        groups
          .get(category)
          .push({ a: key.value, end: q.endId ? grid.safe(row.id, q.endId) : null, u: key.unit, row });
      }
      for (const list of groups.values()) {
        list.sort((a, b) => (typeof a.a === 'number' ? a.a - b.a : String(a.a).localeCompare(String(b.a))));
        for (let i = 0; i < list.length; i++) {
          const a = list[i],
            b = list[i + 1],
            at = { tableId: q.tableId, rowId: a.row.id, columnId: q.keyId };
          if (b && a.a === b.a) add(q.name + ' · 重复匹配 ' + a.a, at);
          if (a.end)
            try {
              const end = E.convert(sc, a.end.value, a.end.unit, a.u);
              if (!Number.isFinite(end) || end <= a.a) add(q.name + ' · 区间上限须大于下限', at);
              else if (b) {
                if (end > b.a || (end === b.a && q.rightClosed && !q.leftOpen))
                  add(q.name + ' · 区间重叠 ' + b.a, at);
                if (end < b.a || (end === b.a && !q.rightClosed && q.leftOpen))
                  add(q.name + ' · 区间空缺 ' + end + ' ～ ' + b.a, at);
              }
            } catch (e) {
              add(q.name + ' · ' + e.message, at);
            }
        }
      }
    }
    for (const a of sc.d.ecCurves) {
      try {
        for (const issue of c.curve().series(a.id, 48).warnings)
          add(a.name + ' · ' + issue, { curveId: a.id });
      } catch (e) {
        add(a.name + ' · ' + e.message, { curveId: a.id });
      }
    }
    return { issues, duplicates };
  }
  // A cell supplies its column's values and a control point supplies a curve. Keep
  // these calculation edges separate from ownership and deletion constraints.
  function valueUsers(d) {
    const index = E.reverse(d),
      rowCaps = new Map(),
      columns = new Map();
    const add = (kind, key, to, row) => {
      const t = token(kind, key);
      if (!index.has(t)) index.set(t, []);
      index.get(t).push([to, row]);
    };
    const byId = (kind) => new Map(d[kind].map((a) => [a.id, a]));
    const invert = (kind, owner, field) => {
      const targets = byId(owner);
      for (const id of targets.keys()) {
        const key = token(owner, id);
        if (index.has(key))
          index.set(
            key,
            index.get(key).filter(([k, r]) => k !== kind || r[field] !== id)
          );
      }
      for (const r of d[kind]) {
        const obj = targets.get(r[field]);
        if (obj) add(kind, r.id, owner, obj);
      }
    };
    for (const kind of [
      'ecParts',
      'ecRewards',
      'ecPrices',
      'ecDisposals',
      'ecLinks',
      'ecChannels',
      'ecDecisions',
      'ecInputs',
      'ecRoutes',
      'ecWatches',
      'ecSteps',
      'ecLots'
    ]) {
      const field = owners[kind];
      invert(kind, E.schema[kind].refs[field], field);
    }
    invert('ecCells', 'ecColumns', 'columnId');
    invert('ecPoints', 'ecCurves', 'curveId');
    invert('ecAssignments', 'ecSubjects', 'subjectId');
    invert('ecAdjustments', 'ecPlans', 'planId');
    invert('ecPins', 'ecPlans', 'planId');
    for (const row of d.ecRows)
      if (row.capsuleId) {
        if (!rowCaps.has(row.tableId)) rowCaps.set(row.tableId, new Set());
        rowCaps.get(row.tableId).add(row.capsuleId);
      }
    for (const col of d.ecColumns)
      if (col.definitionId) {
        if (!columns.has(col.definitionId)) columns.set(col.definitionId, []);
        columns.get(col.definitionId).push(col);
      }
    for (const b of d.ecBindings)
      for (const col of columns.get(b.definitionId) || []) {
        if (rowCaps.get(col.tableId)?.has(b.capsuleId)) add('ecBindings', b.id, 'ecColumns', col);
      }
    return index;
  }
  function dependencyTree(sc, kind, id, direction = 'sources', limit = 120) {
    const rows = [],
      seen = new Set(),
      m = sc.m,
      d = sc.d,
      back = direction === 'users' ? valueUsers(d) : null;
    function visit(k, id, depth, chain) {
      if (rows.length >= limit || depth > 24) return;
      const r = m[k]?.get(id);
      if (!r) return;
      const key = token(k, id),
        cycle = chain.has(key);
      rows.push({ k, id, name: E.display(m, k, r), depth, cycle, repeated: seen.has(key) });
      if (seen.has(key)) return;
      seen.add(key);
      const path = new Set(chain);
      path.add(key);
      let refs;
      if (direction === 'users')
        refs = (back.get(key) || []).filter(([t]) => t !== 'ecNodes').map(([t, o]) => [t, o.id]);
      else {
        refs = E.refs(k, r, d);
        if (k === 'ecSubjects') refs = [['ecBindings', sc.subjects.get(id)]];
        if (k === 'ecColumns')
          for (const a of d.ecCells) if (a.columnId === r.id) refs.push(['ecCells', a.id]);
        if (k === 'ecCurves') for (const p of d.ecPoints) if (p.curveId === id) refs.push(['ecPoints', p.id]);
        if (k === 'ecDefinitions') {
          const override = sc.overrides.get('def:' + id);
          if (override) refs = [['ecOverrides', override.id]];
        }
      }
      for (const [t, next] of refs) {
        if (rows.length >= limit) break;
        if (
          t === 'ecModels' ||
          (k === 'ecCells' && t === 'ecColumns' && chain.has(token(t, next))) ||
          (direction === 'sources' && k === 'ecPoints' && t === 'ecCurves') ||
          (k === 'ecOverrides' && t === 'ecDefinitions' && r.definitionId === next)
        )
          continue;
        visit(t, next, depth + 1, path);
      }
    }
    visit(kind, id, 0, new Set());
    return rows;
  }
  Object.assign(E, {
    owners,
    parent,
    contents,
    cascade,
    removeObject,
    duplicateObject,
    auditTables,
    valueUsers,
    dependencyTree
  });
})();
