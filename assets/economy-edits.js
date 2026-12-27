'use strict';
(() => {
  const E = window.EC,
    { check, token, clean } = E;
  const uid = () => window.WorkspaceIO.uid();
  const operations = {
    set: '设为',
    add: '加上',
    subtract: '减去',
    multiply: '乘以',
    divide: '除以',
    percent: '增减百分比',
    series: '等差序列',
    powers: '等比序列',
    restore: '恢复继承'
  };
  function bindTemplates(s, template, capsuleIds, linked = true, id = uid) {
    const d = s.economy,
      m = E.byId(s),
      pending = [],
      names = new Map();
    for (const capsuleId of new Set(capsuleIds)) {
      const item = m.items.get(capsuleId);
      check(item, '没有找到要关联的胶囊');
      names.set(capsuleId, new Set());
      for (const definitionId of new Set(template.definitionIds)) {
        const def = m.ecDefinitions.get(definitionId);
        check(def, '属性定义已失效');
        if (
          d.ecBindings.some(
            (b) => !b.objectId && b.capsuleId === capsuleId && b.definitionId === definitionId
          )
        )
          continue;
        const key = def.name,
          attrs = item.attrs.filter((a) => a.key === key);
        check(
          window.LD.safeId(key) && attrs.length <= 1 && !names.get(capsuleId).has(key),
          '请先区分同名属性 · ' + key
        );
        check(
          !d.ecBindings.some(
            (b) => b.capsuleId === capsuleId && b.key === key && b.definitionId !== definitionId
          ),
          '属性「' + key + '」已关联其他定义'
        );
        names.get(capsuleId).add(key);
        let attr;
        if (!attrs.length) {
          const type = E.numericTypes.has(def.type || 'number')
            ? def.type === 'integer'
              ? 'integer'
              : def.unit
                ? 'quantity'
                : 'decimal'
            : def.type;
          attr = { key, value: def.value !== undefined ? E.stored(def.value) : '', type };
          if (def.options) attr.options = [...def.options];
          if (E.unitName(def)) attr.unit = E.unitName(def);
        }
        pending.push({ item, attr, binding: { id: id(), capsuleId, definitionId, key } });
      }
    }
    for (const { item, attr, binding } of pending) {
      if (attr) item.attrs.push(attr);
      d.ecBindings.push(binding);
    }
    if (linked) template.capsuleIds = [...new Set([...(template.capsuleIds || []), ...capsuleIds])];
    return pending.length;
  }
  function parseInput(sc, c, def, input) {
    if (input === null || input === undefined) return null;
    if (typeof input === 'object' && !Array.isArray(input) && Object.hasOwn(input, 'original')) return input;
    if (typeof input === 'string' && input.startsWith('=')) {
      const formula = sc.bind(input.slice(1));
      E.compile(formula);
      return { formula };
    }
    let value = input;
    if (def.type === 'capsule' && !sc.m.items.has(input)) {
      const choices = sc.s.items.filter((a) => a.title === input);
      check(choices.length === 1, '找不到唯一胶囊，请填写胶囊标识');
      value = choices[0].id;
    } else if (typeof input === 'string' && E.numericTypes.has(def.type || 'number')) {
      const match = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?)\s*([^\d\s].*?)\s*$/.exec(input);
      if (match && !E.numericLiteral.test(input.trim()))
        value = E.convert(sc, +match[1], match[2], E.unitName(def));
    }
    value = c.readTyped(def, value);
    return { [def.type === 'capsule' ? 'itemId' : 'value']: value };
  }
  function editSource(sc, row, col, c) {
    const { m } = sc,
      table = m.ecTables.get(row.tableId),
      def = E.definition(m, col);
    const current = c.grid().safe(row.id, col.id);
    if (table.mode === 'attributes') {
      const { binding, object } = E.bindingFor(sc, row, col);
      const b = { ...binding };
      if (object) b.objectId = object.id;
      return {
        key: JSON.stringify(['attribute', row.capsuleId, b.key, row.objectId || '']),
        binding: b,
        def,
        current
      };
    }
    if (table.mode === 'parameters')
      return {
        key: JSON.stringify(['parameter', def.id, row.targetModelId || '', row.planId || '']),
        def,
        current
      };
    return { key: token(row.id, col.id), def, current };
  }
  function planEdits(sc, requests) {
    const c = E.context(sc),
      changes = new Map(),
      issues = [],
      t = c.grid();
    let duplicate = 0,
      unchanged = 0;
    for (const request of requests) {
      const { rowId, columnId, input, operation = 'set', index = 0, increment = 1 } = request;
      const row = sc.m.ecRows.get(rowId),
        col = sc.m.ecColumns.get(columnId);
      const label = (row?.name || '第 ' + (row?.order ?? '?') + ' 行') + ' · ' + (col?.name || '缺列');
      try {
        check(row && col && col.tableId === row.tableId, '行列不属于同一张表');
        const source = editSource(sc, row, col, c);
        const { key, binding, def, current } = source,
          old = current.value;
        let proposal = input;
        if (operation === 'restore') proposal = null;
        else if (operation !== 'set') {
          check(Object.hasOwn(operations, operation), '找不到该批量操作');
          const n = Number(input);
          check(input !== '' && Number.isFinite(n), '请填写调整幅度');
          if (['series', 'powers'].includes(operation)) {
            check(Number.isFinite(increment), '请输入步长或公比');
            proposal = operation === 'series' ? n + index * increment : n * increment ** index;
          } else {
            check(Number.isFinite(old), '当前值无效，不能进行算术调整');
            check(operation !== 'divide' || n !== 0, '不能除以零');
            proposal = {
              add: old + n,
              subtract: old - n,
              multiply: old * n,
              divide: old / n,
              percent: old * (1 + n / 100)
            }[operation];
          }
          check(Number.isFinite(proposal), '结果超出范围');
          proposal = clean(proposal);
        }
        const patch = parseInput(sc, c, def, proposal);
        if (patch?.formula !== undefined && binding) throw Error('胶囊属性填写实际值，公式请放到计算列');
        if (patch?.original !== undefined && (binding || sc.m.ecTables.get(row.tableId).mode !== 'config'))
          throw Error('外部公式原文仅能保存在独立配置表');
        if (
          patch === null &&
          sc.m.ecTables.get(row.tableId).mode === 'parameters' &&
          !row.targetModelId &&
          !row.planId
        )
          throw Error('工程基础定义没有上级可继承');
        if (
          !binding &&
          !row.targetModelId &&
          !row.planId &&
          sc.m.ecTables.get(row.tableId).mode === 'config'
        ) {
          const oldCell = t.cells.get(rowId)?.get(columnId);
          const identical =
            oldCell &&
            patch &&
            ['value', 'formula', 'original', 'itemId'].every(
              (k) => JSON.stringify(oldCell[k]) === JSON.stringify(patch[k])
            );
          if (identical || (!patch && !oldCell)) {
            unchanged++;
            continue;
          }
        }
        const entry = {
          ...source,
          label,
          row,
          col,
          patch,
          old,
          next:
            patch?.formula !== undefined
              ? '=' + sc.readable(patch.formula)
              : (patch?.itemId ?? patch?.value ?? patch?.original ?? '恢复继承')
        };
        if (changes.has(key)) {
          duplicate++;
          check(
            JSON.stringify(changes.get(key).patch) === JSON.stringify(patch),
            '同一来源收到不同修改，请核对重复行'
          );
        } else changes.set(key, entry);
      } catch (e) {
        issues.push(label + ' · ' + e.message);
      }
    }
    const affected = new Set();
    for (const { binding } of changes.values())
      if (binding && !binding.objectId)
        for (const o of sc.s.levelDesign?.objects || [])
          if (o.capsuleId === binding.capsuleId && !Object.hasOwn(o.attrs || {}, binding.key))
            affected.add(o.id);
    return { changes: [...changes.values()], issues, duplicate, unchanged, affected: affected.size };
  }
  function applyEdits(s, preview, id = uid) {
    check(!preview.issues.length, preview.issues[0]);
    const d = s.economy,
      m = E.byId(s);
    for (const { row, col, binding, def, patch, current } of preview.changes) {
      check(m.ecRows.has(row.id) && m.ecColumns.has(col.id), '表格已变化，请重新预览');
      const direct = patch?.itemId ?? patch?.value;
      if (binding) setAttribute(binding, direct, !patch);
      else if (row.planId) {
        if (!patch)
          d.ecAdjustments = d.ecAdjustments.filter(
            (a) => a.planId !== row.planId || a.definitionId !== def.id
          );
        else
          E.adjust(
            s,
            row.planId,
            { definitionId: def.id, field: patch.formula !== undefined ? 'formula' : 'value', ...patch },
            id
          );
      } else if (m.ecTables.get(row.tableId).mode === 'parameters') {
        const edit = patch?.formula !== undefined ? { formula: patch.formula } : { value: direct };
        if (row.targetModelId) {
          const i = d.ecOverrides.findIndex(
            (a) => a.modelId === row.targetModelId && a.definitionId === def.id
          );
          const next = {
            id: d.ecOverrides[i]?.id || id(),
            modelId: row.targetModelId,
            definitionId: def.id,
            ...edit
          };
          if (!patch) {
            if (i >= 0) d.ecOverrides.splice(i, 1);
          } else if (i < 0) d.ecOverrides.push(next);
          else d.ecOverrides[i] = next;
        } else {
          const target = m.ecDefinitions.get(def.id);
          delete target.value;
          delete target.formula;
          Object.assign(target, edit);
        }
      } else {
        let cell = m.ecCells.get(current.cell?.id);
        if (!cell) {
          cell = { id: id(), rowId: row.id, columnId: col.id };
          d.ecCells.push(cell);
        }
        for (const key of ['value', 'formula', 'itemId', 'original']) delete cell[key];
        if (patch) Object.assign(cell, patch);
      }
    }
    function setAttribute(b, value, restore) {
      E.setAttribute(s, b, value, restore);
    }
  }
  function moveControl(s, curveId, pointId, at, amount, id = uid) {
    const sc = E.scene(s),
      c = E.context(sc),
      a = sc.m.ecCurves.get(curveId);
    check(a && a.origin !== 'reference', '参考曲线只读');
    check([at, amount].every(Number.isFinite), '请输入有效坐标');
    if (a.origin === 'table') {
      const x = c.grid().read(pointId, a.xId),
        y = c.grid().read(pointId, a.yId);
      const edits = [];
      for (const [current, n, u] of [
        [x, at, a.inputUnit],
        [y, amount, a.unit]
      ]) {
        const next = E.convert(sc, n, u, current.unit);
        if (current.value !== next) edits.push({ rowId: pointId, columnId: current.col.id, input: next });
      }
      applyEdits(s, planEdits(sc, edits), id);
    } else {
      const p = sc.m.ecPoints.get(pointId);
      check(!pointId || p?.curveId === curveId, '控制点不属于此曲线');
      if (p) Object.assign(p, { at, amount });
      else sc.d.ecPoints.push({ id: id(), curveId, at, amount });
    }
    E.context(E.scene(s)).curve().prepare(curveId);
  }
  function freezeSamples(sc, curveId, name, from, to, steps, id = uid) {
    const tableId = id(),
      xId = id(),
      yId = id(),
      c = E.context(sc),
      { a } = c.curve().prepare(curveId);
    check(
      Number.isSafeInteger(steps) &&
        steps > 0 &&
        steps <= 100000 &&
        Number.isFinite(from) &&
        Number.isFinite(to) &&
        to > from,
      '请输入有效范围和 1 至 100,000 段'
    );
    const ecRows = [],
      ecCells = [];
    for (let i = 0; i <= steps; i++) {
      const at = clean(from + ((to - from) * i) / steps),
        rowId = id();
      ecRows.push({ id: rowId, tableId, order: i + 1 });
      ecCells.push(
        { id: id(), rowId, columnId: xId, value: at },
        { id: id(), rowId, columnId: yId, value: c.curve().value(curveId, at) }
      );
    }
    return {
      ecTables: [{ id: tableId, mode: 'config', name }],
      ecColumns: [
        { id: xId, tableId, name: a.input || '输入', order: 1, unit: a.inputUnit || '', unique: true },
        { id: yId, tableId, name: a.output || '输出', order: 2, unit: a.unit || '' }
      ],
      ecRows,
      ecCells
    };
  }
  function filterRows(sc, tableId, options = {}, ctx = E.context(sc)) {
    const t = ctx.grid(),
      columns = t.columns.get(tableId) || [];
    let rows = t.rows.get(tableId) || [];
    const text = options.search?.trim().toLocaleLowerCase();
    const values = (r, k) => t.safe(r.id, k).value;
    const matches = (r, f) => {
      const value = values(r, f.id);
      if (f.op === 'missing') return value === undefined;
      if (value === undefined) return false;
      const target = typeof value === 'number' ? Number(f.value) : f.value;
      return {
        contains: String(value).includes(f.value),
        eq: String(value) === String(f.value),
        gt: value > target,
        ge: value >= target,
        lt: value < target,
        le: value <= target,
        ne: String(value) !== String(f.value)
      }[f.op];
    };
    if (text || options.filters?.length)
      rows = rows.filter(
        (r) =>
          (!text ||
            E.display(sc.m, 'ecRows', r).toLocaleLowerCase().includes(text) ||
            columns.some((c) =>
              String(values(r, c.id) ?? '')
                .toLocaleLowerCase()
                .includes(text)
            )) &&
          (options.filters || []).every((f) => matches(r, f))
      );
    if (options.sort) {
      const compare = (a, b) =>
        typeof a === 'number' && typeof b === 'number'
          ? a - b
          : String(a ?? '').localeCompare(String(b ?? ''), 'zh-CN', { numeric: true });
      rows = rows
        .slice()
        .sort((a, b) => (options.desc ? -1 : 1) * compare(values(a, options.sort), values(b, options.sort)));
    }
    if (options.group) {
      const groups = new Map();
      for (const r of rows) {
        const key = String(values(r, options.group) ?? '未填写');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(r);
      }
      rows = [...groups].flatMap(([key, rows]) => [
        { groupKey: key, count: rows.length },
        ...(options.folded?.has(key) ? [] : rows)
      ]);
    }
    return rows;
  }
  Object.assign(E, {
    operationsForCells: operations,
    bindTemplates,
    parseInput,
    planEdits,
    applyEdits,
    moveControl,
    freezeSamples,
    filterRows
  });
})();
