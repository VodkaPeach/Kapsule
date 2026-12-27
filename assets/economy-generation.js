'use strict';
(() => {
  const E = window.EC,
    { check, token } = E;
  const common = 'kind tableId ';
  const fill = 'columnId rowIds offset count ';
  const syntax = {
    rows: 'prefix count first',
    values: fill + 'values',
    fill: fill + 'formula',
    series: fill + 'start step growth every multiplier digits'
  };
  const order = (a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.id > b.id) - (a.id < b.id);
  const integral = (n, lo = 0) => Number.isSafeInteger(n) && n >= lo;
  // The generator expands into ordinary workspace rows. Permissions, conflicts and
  // the editable preview are evaluated on every individual field of that delta.
  function expandProposal(task, patch, rules) {
    check(Array.isArray(rules) && rules.length <= 1000, 'generate 请提供至多 1,000 条规则，分批提交');
    function view(k) {
      const map = new Map((task.design[k] || []).map((a) => [a.id, a]));
      if (patch[k] != null) check(Array.isArray(patch[k]), k + ' 需要数组');
      for (const a of patch[k] || []) {
        E.validateRow(k, a, true);
        const r = { ...map.get(a.id), ...a };
        for (const field of a.unset || []) delete r[field];
        map.set(a.id, r);
      }
      return map;
    }
    const tables = view('ecTables'),
      rows = view('ecRows'),
      cols = view('ecColumns'),
      byId = view('ecCells');
    const taken = new Set((patch.ecCells || []).map((a) => a.id));
    const cells = new Map([...byId.values()].map((a) => [token(a.rowId, a.columnId), a]));
    const groups = new Map();
    function group(id) {
      if (!groups.has(id)) groups.set(id, []);
      return groups.get(id);
    }
    for (const r of rows.values()) group(r.tableId).push(r);
    let remaining = 50000;
    const reserve = (count) => {
      check(integral(count, 1) && count <= remaining, '数量应为正整数，单次最多展开 50,000 项，请分批提交');
      remaining -= count;
    };
    const makeSeries = (r) => {
      const { start, step = 0, growth = 1, every = 1, multiplier = 1, digits } = r;
      check(
        [start, step, growth, multiplier].every(Number.isFinite),
        'start、step、growth 和 multiplier 需要有限数字'
      );
      check(
        integral(every, 1) && (r.multiplier == null) === (r.every == null),
        '请同时指定正整数周期 every 和倍率 multiplier'
      );
      check(digits === undefined || (integral(digits) && digits <= 10), 'digits 请填 0 至 10 的整数');
      return (i) => {
        const value = (start + i * step) * growth ** i * multiplier ** Math.floor(i / every);
        check(Number.isFinite(value), '第 ' + (i + 1) + ' 项超出范围');
        return digits == null ? E.clean(value) : Number(value.toFixed(digits));
      };
    };
    function expand(r, index) {
      check(r && Object.hasOwn(syntax, r.kind), '请选择 rows、values、series 或 fill');
      const keys = new Set((common + syntax[r.kind]).split(' '));
      for (const k of Object.keys(r)) check(keys.has(k), '未知生成字段 ' + k);
      const { tableId, columnId, kind } = r;
      check(tables.get(tableId)?.mode === 'config', '只可在任务可读或本次新建的独立配置表中生成内容');
      const list = group(tableId);
      if (kind === 'rows') {
        const { count, first = 1, prefix } = r;
        reserve(count);
        check(
          typeof prefix === 'string' && prefix.trim() && integral(first) && integral(first + count),
          '请指定有效的行标识前缀和起始序号'
        );
        for (let i = 0; i < count; i++) {
          const id = prefix + '-' + (i + first);
          check(!rows.has(id), '已有同名行 · ' + id);
          const row = { id, tableId, order: first + i };
          rows.set(id, row);
          list.push(row);
          (patch.ecRows ??= []).push(row);
        }
        return;
      }
      check(cols.get(columnId)?.tableId === tableId, 'columnId 不属于这张表');
      check(
        r.rowIds == null || (Array.isArray(r.rowIds) && new Set(r.rowIds).size === r.rowIds.length),
        'rowIds 请提供不重复的行标识'
      );
      check(kind !== 'values' || Array.isArray(r.values), 'values 需要数组');
      check(kind !== 'fill' || (typeof r.formula === 'string' && r.formula.trim()), 'formula 需要公式');
      const offset = r.offset ?? 0;
      const all = r.rowIds ?? list.sort(order).map((a) => a.id);
      const count = r.count ?? r.values?.length ?? all.length - offset;
      reserve(count);
      check(integral(offset) && offset + count <= all.length, '行范围超出表格');
      check(kind !== 'values' || r.values.length === count, '数值数量与选择范围不一致');
      const calc = kind === 'series' ? makeSeries(r) : (i) => (kind === 'values' ? r.values[i] : r.formula);
      const field = kind === 'fill' ? 'formula' : 'value';
      for (let i = 0; i < count; i++) {
        const rowId = all[offset + i];
        check(rows.get(rowId)?.tableId === tableId, '行不属于本表 · ' + rowId);
        const key = token(rowId, columnId),
          cell = cells.get(key);
        const id = cell?.id || 'generated-' + index + '-' + i;
        check(!taken.has(id) && (!byId.has(id) || cell), '单元格重复，检查 ' + rowId + ' · ' + columnId);
        taken.add(id);
        const a = cell ? { id } : { id, rowId, columnId };
        a[field] = calc(i);
        if (cell) {
          const unset = ['formula', 'value', 'itemId', 'original'].filter(
            (k) => k !== field && Object.hasOwn(cell, k)
          );
          if (unset.length) a.unset = unset;
        }
        cells.set(key, a);
        (patch.ecCells ??= []).push(a);
      }
    }
    rules.forEach((r, i) => {
      try {
        expand(r, i);
      } catch (err) {
        throw Error('generate[' + i + '] · ' + err.message);
      }
    });
  }
  function proposalError(task, preview, proof) {
    const reverse = new Map((preview.local || []).map((a, i) => [token(a.k, a.id), preview.chosen[i].id]));
    const source = (k, id) => reverse.get(token(k, id)) || id;
    const errors = (preview.blocked || []).map((a) => ({
      path: a.k + '[' + a.id + ']' + (a.field ? '.' + a.field : ''),
      action: a.action,
      message: a.reason
    }));
    for (const message of preview.issues || (preview.message ? [preview.message] : [])) {
      const path = message.match(/(?:ec\w+|generate)\[[^\]]+\]/)?.[0];
      errors.push({ path, message });
    }
    for (const c of preview.conflicts || [])
      errors.push({ path: c.label, message: '本地与建议均已改动，请确认应保留的值' });
    for (const a of proof?.after?.errors || []) {
      const { tableId, rowId, columnId, curveId, key, message } = a;
      const at =
        columnId &&
        preview.patch?.ecCells?.find(
          (r) => r.rowId === source('ecRows', rowId) && r.columnId === source('ecColumns', columnId)
        );
      errors.push({
        message,
        path: at ? 'ecCells[' + at.id + ']' : key,
        field: at?.formula != null ? 'formula' : at ? 'value' : undefined,
        tableId: source('ecTables', tableId),
        rowId: source('ecRows', rowId),
        columnId: source('ecColumns', columnId),
        curveId: source('ecCurves', curveId)
      });
    }
    return {
      type: 'kapsule-economy-errors',
      version: 1,
      taskId: task.id,
      revision: task.revision,
      errors,
      instructions:
        '请保留原任务 source 和对象标识，移除越界内容，核对单位、公式依赖和必填字段，给出修正后的完整建议。'
    };
  }
  Object.assign(E, { expandProposal, proposalError });
})();
