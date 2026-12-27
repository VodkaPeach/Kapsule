'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const modes = {
    first: '首条命中',
    priority: '最高优先级',
    all: '全部命中',
    unique: '唯一命中',
    weighted: '加权选择'
  };
  const types = {
    flag: '布尔',
    number: '数值',
    enum: '枚举',
    capsule: '胶囊',
    text: '文本',
    behavior: '行为选择'
  };
  const column = (d, machineId, name, role = 'in', itemType = 'flag', values = {}) =>
    B.create(d, 'behaviorColumns', machineId, { name, role, itemType, ...values });
  const rule = (d, machineId, name, values = {}) =>
    B.create(d, 'behaviorRows', machineId, { name, priority: 50, ...values });
  function writeCell(d, rowId, columnId, fields) {
    const prev = d.behaviorCells.find((c) => c.rowId === rowId && c.columnId === columnId);
    const m = B.find(d.behaviorRows, rowId)?.machineId;
    if (!m || B.find(d.behaviorColumns, columnId)?.machineId !== m) throw Error('请选择同一张表内的行与列');
    if (!fields) {
      if (prev) d.behaviorCells.splice(d.behaviorCells.indexOf(prev), 1);
      return;
    }
    if (prev) {
      d.behaviorCells.splice(d.behaviorCells.indexOf(prev), 1, {
        id: prev.id,
        machineId: m,
        rowId,
        columnId,
        ...fields
      });
      return;
    }
    return B.append(d.behaviorCells, { machineId: m, rowId, columnId, ...fields });
  }
  function tableData(d, machineId) {
    const cols = B.rows(d, 'behaviorColumns', machineId),
      rules = B.rows(d, 'behaviorRows', machineId),
      byRow = new Map();
    for (const a of d.behaviorCells)
      if (a.machineId === machineId) {
        if (!byRow.has(a.rowId)) byRow.set(a.rowId, new Map());
        byRow.get(a.rowId).set(a.columnId, a);
      }
    const get = (r, c) => byRow.get(r.id)?.get(c.id);
    return {
      m: B.find(d.machines, machineId),
      cols,
      rules,
      get,
      inputs: cols.filter((c) => c.role === 'in'),
      outputs: cols.filter((c) => c.role === 'out')
    };
  }
  const showValue = (v) => (v === true ? '是' : v === false ? '否' : String(v ?? ''));
  const ops = { eq: '=', ne: '≠', lt: '<', lte: '≤', gt: '>', gte: '≥' };
  function cellText(a, names) {
    if (!a || a.test === 'any') return '*';
    if (a.test === 'range') return (a.boundary || '[]')[0] + a.low + ', ' + a.high + (a.boundary || '[]')[1];
    if (a.test === 'formula') return '=' + a.formula;
    if (a.test === 'ref') return '@' + (names?.get(a.inputId) || a.inputId || '');
    if (a.test === 'behavior') return names?.get(a.targetId) || a.targetId || '';
    return (
      (a.test && a.test !== 'eq' ? ops[a.test] : '') +
      (a.capsuleId ? names?.get(a.capsuleId) || a.capsuleId : showValue(a.literal))
    );
  }
  const enums = (c) =>
    (c.choices || '')
      .split(/[、,，\n|]/)
      .map((v) => v.trim())
      .filter(Boolean);
  function readCell(text, c, options = {}) {
    const raw = String(text).trim();
    if (raw === '' || raw === '*' || raw === '任意') return null;
    function resolve(key, list) {
      const matches = (list || []).filter((a) => a.id === key || a.title === key || a.name === key);
      if (matches.length !== 1) throw Error('「' + key + '」未找到或有重名，请在属性栏选择');
      return matches[0].id;
    }
    if (raw[0] === '=') {
      B.parseFormula(raw.slice(1));
      return { test: 'formula', formula: raw.slice(1) };
    }
    if (raw[0] === '@') return { test: 'ref', inputId: resolve(raw.slice(1), options.inputs) };
    if (c.itemType === 'behavior') return { test: 'behavior', targetId: resolve(raw, options.machines) };
    if (c.itemType === 'capsule') return { test: 'eq', capsuleId: resolve(raw, options.items) };
    if (c.itemType === 'number') {
      const range = raw.match(/^([[(])\s*([^,，]+)[,，]\s*([^\])]+)([\])])$/);
      if (range) {
        if (c.role === 'out') throw Error('数值结果请使用固定数值、参数或公式');
        const low = Number(range[2]),
          high = Number(range[3]);
        if (!Number.isFinite(low) || !Number.isFinite(high) || low > high) throw Error('请检查区间上下限');
        return { test: 'range', low, high, boundary: range[1] + range[4] };
      }
      const [, prefix, literal] = raw.match(/^(>=|<=|≥|≤|!=|≠|>|<)?\s*(.*)$/);
      if (c.role === 'out' && prefix) throw Error('数值结果请使用固定数值、参数或公式');
      if (!literal || !Number.isFinite(Number(literal))) throw Error('请填写数值或区间，例如 [0, 10)');
      return {
        test:
          { '>=': 'gte', '<=': 'lte', '≤': 'lte', '≥': 'gte', '!=': 'ne', '≠': 'ne', '>': 'gt', '<': 'lt' }[
            prefix
          ] || 'eq',
        literal: Number(literal)
      };
    }
    if (c.itemType === 'flag') {
      const flag = raw.toLowerCase();
      if (!['true', 'false', '是', '否', '1', '0'].includes(flag)) throw Error('请选择是或否');
      return { test: 'eq', literal: ['true', '是', '1'].includes(flag) };
    }
    if (c.itemType === 'enum' && !enums(c).includes(raw)) throw Error('请从「' + c.name + '」的枚举项中选择');
    return { test: 'eq', literal: raw };
  }
  function cellValue(a, values) {
    if (!a) return {};
    if (a.test === 'formula') return B.formula(a.formula || '', values);
    if (a.test === 'ref')
      return values.has(a.inputId) ? { value: values.get(a.inputId) } : { error: '缺少引用参数' };
    if (a.test === 'behavior')
      return a.targetId ? { value: a.targetId, behavior: true } : { error: '未选择行为' };
    return { value: a.capsuleId ?? a.literal };
  }
  function matches(a, v, values) {
    if (!a || a.test === 'any') return true;
    if (a.test === 'formula') {
      const r = cellValue(a, values);
      return typeof r.value === 'boolean' ? r.value : undefined;
    }
    if (v === undefined) return;
    if (a.test === 'range') {
      const [l, h] = a.boundary || '[]';
      return (l === '[' ? v >= a.low : v > a.low) && (h === ']' ? v <= a.high : v < a.high);
    }
    return B.compare(v, a.test === 'ref' ? 'eq' : a.test, cellValue(a, values).value);
  }
  // A preview returns references, never invokes them. The runner decides whether to call an output.
  function decide(d, id, assumptions = new Map(), opts = {}) {
    const t = tableData(d, id),
      mode = t.m.policy || 'first';
    const values = new Map(assumptions instanceof Map ? assumptions : Object.entries(assumptions));
    for (const i of d.behaviorInputs)
      if (i.planId === t.m.planId && i.kind !== 'event') {
        if (!values.has(i.id)) values.set(i.id, i.value);
        values.set(i.name, values.get(i.id));
      }
    for (const c of t.inputs) {
      const value = values.get(c.id) ?? values.get(c.name) ?? values.get(c.inputId) ?? c.literal;
      values.set(c.id, value);
      values.set(c.name, value);
    }
    const hits = [],
      log = [],
      missing = [],
      fallback = [];
    for (const r of t.rules) {
      if (r.enabled === false) continue;
      if (r.fallback) {
        fallback.push(r);
        continue;
      }
      const results = t.inputs.map((c) => ({
        name: c.name,
        value: values.get(c.id),
        test: cellText(t.get(r, c)),
        ok: matches(t.get(r, c), values.get(c.id), values)
      }));
      const any = r.join === 'any',
        determined = results.some((a) => a.ok === any);
      const ok = determined ? any : results.some((a) => a.ok === undefined) ? undefined : !any;
      if (ok) hits.push(r);
      if (ok === undefined) missing.push(r);
      log.push({ id: r.id, name: r.name, results, ok });
    }
    const eligible = hits.length ? hits : fallback;
    let winners = eligible.slice(),
      error;
    if (missing.length && !(mode === 'first' && hits.length && B.byOrder(hits[0], missing[0]) < 0))
      error = '条件未确定 · ' + missing.map((r) => r.name).join('、');
    else if (mode === 'unique' && eligible.length !== 1)
      error = '唯一命中需要一条规则，当前命中 ' + eligible.length + ' 条';
    else if (mode === 'priority')
      winners.sort((a, b) => (b.priority ?? 50) - (a.priority ?? 50) || B.byOrder(a, b));
    else if (mode === 'weighted' && eligible.length) {
      const chosen = B.pickWeighted(eligible, opts.random || B.random(opts.seed));
      if (!chosen) error = '命中行权重均为零';
      else winners = [chosen];
    }
    if (error) winners = [];
    if (mode !== 'all') winners = winners.slice(0, 1);
    const results = winners.map((r) => {
      const outputs = t.outputs.map((c) => {
        const value = cellValue(t.get(r, c), values);
        if (value.error) error = c.name + ' · ' + value.error;
        return { id: c.id, name: c.name, inputId: c.inputId, ...value };
      });
      return { id: r.id, name: r.name, result: r.result || r.name, outputs };
    });
    return { results, hits: hits.map((r) => r.id), log, error, defaulted: !hits.length && !!winners.length };
  }
  function copyRules(d, machineId, ids) {
    const rules = B.rows(d, 'behaviorRows', machineId),
      chosen = rules.filter((r) => ids.has(r.id));
    const resolve = B.cloneRows(
      d,
      { behaviorRows: chosen, behaviorCells: d.behaviorCells.filter((c) => ids.has(c.rowId)) },
      (k, r) => {
        if (k === 'behaviorRows') r.name += ' 副本';
      }
    );
    let order = 0;
    for (const row of rules) {
      row.order = ++order;
      if (ids.has(row.id)) B.find(d.behaviorRows, resolve('behaviorRows', row.id)).order = ++order;
    }
    return chosen.map((r) => resolve('behaviorRows', r.id));
  }
  Object.assign(B, {
    ruleModes: modes,
    columnTypes: types,
    column,
    rule,
    writeCell,
    tableData,
    readCell,
    cellText,
    showValue,
    enums,
    cellValue,
    matches,
    decide,
    copyRules
  });
});
