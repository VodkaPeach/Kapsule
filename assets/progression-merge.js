'use strict';
(() => {
  const P = window.PG,
    { check, valid } = P;
  const columns = { overrides: '单级覆盖', points: '曲线关键点', values: '逐级数值', markers: '关键解锁' };
  const families = ['growthCosts', 'growthEffects', 'growthRewards', 'growthTracks'];
  const fields = (k) =>
    k === 'growthCurves' ? Object.keys(columns) : families.includes(k) ? ['overrides'] : [];
  const cellKey = (field, level) => '@' + field + ':' + level;
  const inScope = (scope, n) => !scope || scope.from === undefined || (n >= scope.from && n <= scope.to);
  function mapScope(scope, id) {
    const focus = Object.fromEntries(
      Object.entries(scope.focus).map(([k, list]) => [k, list.map((key) => id(k, key))])
    );
    return { ...scope, focus };
  }
  function cells(row, f, start = row?.start ?? 1) {
    const map = new Map(),
      values = row?.[f];
    if (!values) return map;
    if (f === 'points') for (const p of values) map.set(p.level, p.value);
    else if (f === 'values') values.forEach((value, i) => map.set(i + start, value));
    else for (const [key, value] of Object.entries(values)) map.set(+key, value);
    return map;
  }
  function levels(base, f) {
    const start = cellKey(f, '');
    return Object.keys(base)
      .filter((key) => key.startsWith(start))
      .map((k) => +k.slice(start.length));
  }
  // Leaf fingerprints are separate from the field fingerprint. Old, field-only
  // baselines must not be treated as proof that every level started empty.
  function markCells(base, k, row) {
    const X = window.WorkspaceIO;
    if (!fields(k).length) return;
    base['@levels'] = '1';
    for (const f of fields(k))
      for (const [n, value] of cells(row, f)) base[cellKey(f, n)] = X.fingerprint(value);
  }
  function prepareEdits(d) {
    const X = window.WorkspaceIO;
    check(d.mode === 'delta' && Array.isArray(d.growthEdits), '逐级修改只能在增量中使用');
    const seen = new Set(),
      tables = new Map();
    for (const edit of d.growthEdits) {
      check(
        edit &&
          fields(edit.kind).includes(edit.field) &&
          valid(edit.id) &&
          Number.isSafeInteger(edit.level) &&
          edit.level >= 0 &&
          Object.keys(edit).every((k) => ['id', 'kind', 'field', 'level', 'value', 'clear'].includes(k)),
        '逐级修改需要对象、等级和支持的字段'
      );
      const { kind: k, id, field: f, level: n } = edit;
      const key = X.token([k, id], cellKey(f, n));
      check(!seen.has(key), '同一级、同一字段只能修改一次');
      seen.add(key);
      if (Object.hasOwn(edit, 'clear'))
        check(
          edit.clear === true && !Object.hasOwn(edit, 'value') && f !== 'values',
          '清除覆盖时请省略数值。逐级数值表不能留空'
        );
      else
        check(
          f === 'markers' ? valid(edit.value) : Number.isFinite(edit.value),
          '逐级修改缺少有效数值或解锁名称'
        );
      if (!tables.has(k)) {
        check(Array.isArray((d[k] ??= [])), '逐级修改的对象应为列表');
        tables.set(k, P.byId(d[k]));
      }
      const table = tables.get(k);
      if (!table.has(id)) {
        const r = { id };
        table.set(id, r);
        d[k].push(r);
      }
      const r = table.get(id);
      check(!Object.hasOwn(r, f) && !r.unset?.includes(f), '不要同时修改整个字段及其中一级');
      if (f === 'values') check(!Object.hasOwn(r, 'start'), '调整起始等级时请提供完整数值表');
    }
  }
  function editGroups(d) {
    const X = window.WorkspaceIO,
      map = new Map();
    for (const e of d.growthEdits || []) {
      const t = X.token(e.kind, e.id);
      if (!map.has(t)) map.set(t, new Map());
      const fs = map.get(t);
      if (!fs.has(e.field)) fs.set(e.field, []);
      fs.get(e.field).push(e);
    }
    return map;
  }
  function deltaCells(k, id, row, changed, base, scope) {
    const X = window.WorkspaceIO,
      edits = [];
    if (!base['@levels']) return edits;
    for (const f of fields(k)) {
      const cleared = !Object.hasOwn(row, f);
      if (cleared && (!changed.unset?.includes(f) || !['overrides', 'markers'].includes(f))) continue;
      const after = cells(row, f),
        before = levels(base, f);
      if ((f === 'points' || f === 'values') && changed.kind !== undefined) continue;
      if (cleared) {
        changed.unset = changed.unset.filter((field) => field !== f);
        if (!changed.unset.length) delete changed.unset;
      }
      if (
        f === 'values' &&
        (changed.start !== undefined || after.size !== before.length || before.some((n) => !after.has(n)))
      )
        continue;
      for (const n of new Set([...after.keys(), ...before])) {
        if (!inScope(scope, n)) continue;
        const key = cellKey(f, n),
          value = after.get(n);
        if ((base[key] ?? X.fingerprint(undefined)) === X.fingerprint(value)) continue;
        edits.push({
          kind: k,
          id,
          field: f,
          level: n,
          ...(value === undefined ? { clear: true } : { value })
        });
      }
      delete changed[f];
    }
    return edits;
  }
  function assignCells(row, f, all) {
    if (f === 'points')
      row[f] = [...all].sort(([a], [b]) => a - b).map(([level, value]) => ({ level, value }));
    else if (f === 'values') row[f] = [...all.values()];
    else row[f] = Object.fromEntries(all);
  }
  function mergeCells(ctx, k, r, incoming, prev, next, base, stamp, title) {
    if (!fields(k).length) return;
    const X = window.WorkspaceIO,
      t = X.token(k, r.id),
      groups = (ctx.growthEdits ??= editGroups(ctx.d)).get(t);
    if (groups) check(prev, '逐级修改找不到已有的' + P.labels[k] + ' · ' + r.id);
    if (!prev) return;
    for (const f of fields(k)) {
      const edits = groups?.get(f);
      if (!edits && !Object.hasOwn(incoming, f)) continue;
      const before = cells(prev, f),
        after = new Map(before);
      let entries;
      if (edits) {
        if (f === 'values')
          check(
            Array.isArray(prev.values) && edits.every((e) => before.has(e.level)),
            '逐级修改超出数值表范围'
          );
        if (f === 'points') check((incoming.kind ?? prev.kind) === 'keys', '请选择关键点曲线');
        entries = edits.map((e) => [e.level, e.value]);
      } else {
        const data = incoming[f];
        if (f === 'points' || f === 'values') {
          check(Array.isArray(data), '曲线数值应为列表');
          if (f === 'points')
            check(
              data.every(
                (p, i) =>
                  Number.isSafeInteger(p.level) &&
                  p.level >= 0 &&
                  Number.isFinite(p.value) &&
                  (!i || p.level > data[i - 1].level)
              ),
              '关键点需按等级递增且不重复'
            );
          if (
            f === 'values' &&
            ((incoming.start ?? prev.start) !== prev.start || data.length !== before.size)
          )
            continue;
        } else {
          check(
            data &&
              typeof data === 'object' &&
              !Array.isArray(data) &&
              Object.keys(data).every((n) => /^(0|[1-9]\d*)$/.test(n) && Number.isSafeInteger(+n)),
            '单级覆盖需要用等级标识'
          );
        }
        const remote = cells(incoming, f, prev.start);
        if (ctx.d.mode === 'full')
          for (const n of levels(base, f))
            if (!remote.has(n) && inScope(ctx.d.growthScope, n)) remote.set(n, undefined);
        entries = [...remote];
        delete incoming[f];
      }
      const reliable =
        base['@levels'] === '1' || (base[f] !== undefined && X.fingerprint(prev[f]) === base[f]);
      for (const [n, value] of entries) {
        const key = cellKey(f, n),
          local = before.get(n),
          origin = base['@levels'] === '1' ? (base[key] ?? X.fingerprint(undefined)) : X.fingerprint(local);
        stamp[key] = X.fingerprint(value);
        if (local === value || (reliable && origin === stamp[key])) continue;
        if (!reliable || origin !== X.fingerprint(local)) {
          const label = title + ' · ' + n + ' 级' + columns[f] + (reliable ? '' : '（缺少逐级基准）');
          if (!X.conflict(ctx, X.token(t, key), label, local ?? '继承', value ?? '恢复继承')) continue;
        }
        if (value === undefined) after.delete(n);
        else after.set(n, value);
      }
      if (after.size || Object.hasOwn(prev, f)) assignCells(next, f, after);
    }
  }
  function syncCells(k, before, after, base) {
    if (!before || !fields(k).length) return;
    const X = window.WorkspaceIO;
    for (const f of fields(k)) {
      const old = cells(before, f),
        now = cells(after, f);
      let dirty = false;
      for (const n of new Set([...old.keys(), ...now.keys()])) {
        if (old.get(n) === now.get(n)) continue;
        dirty = true;
        const key = cellKey(f, n);
        if (now.has(n)) base[key] = X.fingerprint(now.get(n));
        else delete base[key];
      }
      // Update the aggregate fingerprint only if all local levels are in sync.
      // Otherwise an unrelated local edit could disappear from the return delta.
      if (
        dirty &&
        [...now].every(([n, v]) => base[cellKey(f, n)] === X.fingerprint(v)) &&
        levels(base, f).every((n) => now.has(n))
      ) {
        if (Object.hasOwn(after, f)) base[f] = X.fingerprint(after[f]);
        else delete base[f];
      }
    }
  }
  Object.assign(P, {
    columns,
    cellFields: fields,
    cellKey,
    cells,
    assignCells,
    cellLevels: levels,
    inScope,
    mapScope,
    prepareEdits,
    editGroups,
    markCells,
    deltaCells,
    mergeCells,
    syncCells
  });
})();
