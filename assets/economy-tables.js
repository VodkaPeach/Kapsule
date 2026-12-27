'use strict';
(() => {
  const E = window.EC,
    { register, check, clean, token } = E;
  const tableModes = { config: '独立配置表', attributes: '胶囊属性表', parameters: '参数对照表' };
  const matches = {
    exact: '精确匹配',
    pair: '双键交叉',
    interval: '区间',
    band: '分类与区间',
    nearest: '最近值',
    below: '向下档',
    above: '向上档',
    linear: '线性插值'
  };
  Object.assign(E.expressionRefs, {
    col: 'ecColumns',
    prev: 'ecColumns',
    next: 'ecColumns',
    row: 'ecRows',
    cell: 'ecCells',
    query: 'ecQueries',
    curve: 'ecCurves'
  });
  const belongs = (r, m, req) => {
    for (const key of ['keyId', 'key2Id', 'endId', 'columnId', 'xId', 'yId'])
      if (r[key]) req(m.ecColumns.get(r[key]).tableId === r.tableId, '引用了其他表的列');
  };
  E.expressionRefs.subject = 'ecSubjects';
  register('ecSubjects', '情境取值', 'name bindingId', { name: 'text', bindingId: '@ecBindings' });
  register(
    'ecAssignments',
    '情境取值覆盖',
    'modelId subjectId bindingId',
    { modelId: '@ecModels', subjectId: '@ecSubjects', bindingId: '@ecBindings' },
    {
      display: (m, r) => m.ecModels.get(r.modelId)?.name + ' · ' + m.ecSubjects.get(r.subjectId)?.name,
      checkLinks(r, m, req) {
        const from = m.ecBindings.get(m.ecSubjects.get(r.subjectId).bindingId);
        req(m.ecBindings.get(r.bindingId).definitionId === from.definitionId, '取值对象须共用原来的数值定义');
      }
    }
  );
  register('ecTemplates', '属性模板', 'name definitionIds', {
    name: 'text',
    definitionIds: '*ecDefinitions',
    capsuleIds: '*items'
  });
  register('ecTables', '数值表', 'name mode', {
    name: 'text',
    mode: Object.keys(tableModes),
    description: 'text',
    freeze: 'bool'
  });
  register(
    'ecColumns',
    '数值列',
    'tableId name',
    {
      tableId: '@ecTables',
      name: 'text',
      order: 'number',
      definitionId: '@ecDefinitions',
      unit: 'text',
      type: Object.keys(E.types),
      options: 'list',
      min: 'expr',
      max: 'expr',
      step: 'positive',
      digits: 'count',
      formula: 'expr',
      width: 'positive',
      hidden: 'bool',
      unique: 'bool',
      rounding: Object.keys(E.rounding),
      precision: 'count'
    },
    {
      checkRow(r, req) {
        req((r.digits ?? 0) <= 10 && (r.precision ?? 0) <= 10, '精度须为 0 到 10 位');
      },
      checkLinks(r, m, req) {
        if (m.ecTables.get(r.tableId).mode !== 'config')
          req(r.definitionId && r.formula === undefined, '共享列须选择已有定义，公式在来源中调整');
      }
    }
  );
  register(
    'ecRows',
    '数值行',
    'tableId order',
    {
      tableId: '@ecTables',
      name: 'text',
      order: 'number',
      capsuleId: '@items',
      objectId: 'id',
      targetModelId: '@ecModels',
      planId: '@ecPlans'
    },
    {
      display: (m, r) =>
        r.name ||
        m.items.get(r.capsuleId)?.title ||
        m.ecModels.get(r.targetModelId)?.name ||
        m.ecPlans.get(r.planId)?.name ||
        '第 ' + r.order + ' 行',
      checkLinks(r, m, req) {
        const mode = m.ecTables.get(r.tableId).mode;
        req(!r.objectId || r.capsuleId, '实例需要指定胶囊');
        req((mode === 'attributes') === !!r.capsuleId, '胶囊属性行须指定胶囊');
        req(mode === 'parameters' || !(r.targetModelId || r.planId), '仅参数对照表可指定模型或方案');
        req(!r.targetModelId || !r.planId, '每行只选择一个覆盖来源');
      }
    }
  );
  register(
    'ecCells',
    '单元格',
    'rowId columnId',
    {
      rowId: '@ecRows',
      columnId: '@ecColumns',
      value: 'value',
      itemId: '@items',
      formula: 'expr',
      original: 'text'
    },
    {
      usesCapsules: true,
      display: (m, r) =>
        E.display(m, 'ecRows', m.ecRows.get(r.rowId)) + ' · ' + (m.ecColumns.get(r.columnId)?.name || '缺列'),
      checkRow(r, req) {
        req(
          [r.itemId, r.value, r.formula].filter((x) => x !== undefined).length <= 1,
          '值、胶囊和公式只能填写一项'
        );
      },
      checkLinks(r, m, req) {
        const row = m.ecRows.get(r.rowId),
          col = m.ecColumns.get(r.columnId);
        req(
          row.tableId === col.tableId && m.ecTables.get(row.tableId).mode === 'config',
          '单元格只能存在于所属配置表内'
        );
        const t = (m.ecDefinitions.get(col.definitionId) || col).type;
        if (r.itemId || r.value !== undefined) req((t === 'capsule') === !!r.itemId, '胶囊列使用 itemId');
      }
    }
  );
  register(
    'ecQueries',
    '查表规则',
    'name tableId columnId keyId match',
    {
      name: 'text',
      tableId: '@ecTables',
      columnId: '@ecColumns',
      keyId: '@ecColumns',
      key2Id: '@ecColumns',
      endId: '@ecColumns',
      match: Object.keys(matches),
      leftOpen: 'bool',
      rightClosed: 'bool',
      fallback: 'value'
    },
    {
      checkLinks: belongs,
      checkRow(r, req) {
        if (['band', 'interval'].includes(r.match)) req(r.endId, '请选择区间上限列');
        if (['band', 'pair'].includes(r.match)) req(r.key2Id, '请选择第二个键');
      }
    }
  );
  E.checkDesign.push((s, m) => {
    const owned = new Set();
    for (const a of s.economy.ecAssignments) {
      const key = token(a.modelId, a.subjectId);
      check(!owned.has(key), '同一模型重复指定了取值对象');
      owned.add(key);
    }
    const seen = new Map();
    for (const a of s.economy.ecCells) {
      if (!seen.has(a.rowId)) seen.set(a.rowId, new Set());
      const taken = seen.get(a.rowId);
      check(!taken.has(a.columnId), '单元格重复 · ' + E.display(m, 'ecCells', a));
      taken.add(a.columnId);
    }
  });
  function tableIndex(sc) {
    if (sc.tables) return sc.tables;
    const { d } = sc,
      rows = new Map(),
      columns = new Map(),
      cells = new Map(),
      bindings = new Map(),
      positions = new Map(),
      objects = new Map();
    const push = (map, k, r) => {
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(r);
    };
    for (const r of d.ecRows) push(rows, r.tableId, r);
    for (const c of d.ecColumns) push(columns, c.tableId, c);
    const order = (a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.id > b.id) - (a.id < b.id);
    for (const list of columns.values()) list.sort(order);
    for (const list of rows.values()) list.sort(order).forEach((r, i) => positions.set(r.id, i));
    for (const c of d.ecCells) {
      if (!cells.has(c.rowId)) cells.set(c.rowId, new Map());
      cells.get(c.rowId).set(c.columnId, c);
    }
    for (const b of d.ecBindings)
      push(bindings, JSON.stringify([b.capsuleId, b.definitionId, b.objectId || '']), b);
    for (const o of sc.s.levelDesign?.objects || []) objects.set(o.id, o);
    return (sc.tables = { rows, columns, cells, bindings, positions, objects });
  }
  const definition = (m, col) => m.ecDefinitions.get(col.definitionId) || col;
  function bindingFor(sc, row, col) {
    const { bindings, objects } = tableIndex(sc);
    const look = (id) => bindings.get(JSON.stringify([row.capsuleId, col.definitionId, id || ''])) || [];
    const list = look(row.objectId);
    const found = list.length ? list : look();
    check(
      found.length === 1,
      found.length ? '同一定义关联了多项属性，请先区分' : '该胶囊还没有关联「' + col.name + '」'
    );
    const binding = found[0],
      item = sc.m.items.get(row.capsuleId);
    const attrs = item?.attrs?.filter((a) => a.key === binding.key);
    check(attrs?.length === 1, '找不到唯一属性 · ' + binding.key);
    const object = objects.get(row.objectId);
    check(!row.objectId || object?.capsuleId === row.capsuleId, '关卡实例已失效，请重新关联');
    return { binding, item, attr: attrs[0], object };
  }
  function convert(sc, value, from, to) {
    if (typeof value !== 'number' || from === to) return value;
    const a = sc.unit(from),
      b = sc.unit(to);
    check(E.same(a.dims, b.dims), '单位不兼容 · ' + (from || '无单位') + ' 与 ' + (to || '无单位'));
    const n = clean((value * a.scale) / b.scale);
    check(Number.isFinite(n), '单位换算超出范围');
    return n;
  }
  function asQuantity(sc, value, u) {
    const unit = sc.unit(u);
    return E.quantity(typeof value === 'number' ? value * unit.scale : value, unit.dims);
  }
  function argument(sc, def, q, literal = false) {
    const u = sc.unit(E.unitName(def));
    if (typeof q.v !== 'number') return E.inputValue(def, q.v, sc.m);
    if (literal && !q.dims.size) return q.v;
    check(E.same(q.dims, u.dims), '查询输入单位不兼容，需要' + (E.unitName(def) || '无单位'));
    return clean(q.v / u.scale);
  }
  function tableContext(sc, c) {
    const { m, d } = sc,
      t = tableIndex(sc),
      memo = new Map(),
      visiting = new Set(),
      contexts = new Map(),
      indices = new Map();
    const colDef = (col) => definition(m, col);
    // A table row referring to an instance writes only that instance's own override.
    function linked(row, col, def) {
      if (row.capsuleId) {
        const { binding, object, attr } = bindingFor(sc, row, col);
        const local = object && Object.hasOwn(object.attrs || {}, binding.key);
        const raw = object ? window.LD.attrValue(object, attr) : attr.value;
        const inherit = raw === '' && def.type !== 'text';
        const value = inherit ? base().resolve('def:' + def.id).value : c.readTyped(def, raw);
        return {
          value,
          raw,
          source: local ? '关卡实例覆盖' : object ? '继承胶囊属性' : inherit ? '继承定义默认值' : '胶囊属性',
          binding,
          object,
          local
        };
      }
      const current = base(row.targetModelId, row.planId);
      const a = current.resolve('def:' + def.id);
      const override = row.targetModelId && current.sc.overrides.get('def:' + def.id);
      const adjustment =
        row.planId && d.ecAdjustments.find((r) => r.planId === row.planId && r.definitionId === def.id);
      return {
        ...a,
        raw: a.value,
        source: adjustment
          ? '方案覆盖'
          : row.planId || row.targetModelId
            ? override
              ? '模型覆盖'
              : '继承定义'
            : a.source,
        local: override || adjustment,
        formula: (override || adjustment || def).formula
      };
    }
    function base(modelId, planId) {
      const id = token(modelId, planId);
      if (!modelId && !planId && !sc.model && !sc.plan) return c;
      if (!contexts.has(id)) {
        const project = planId ? E.planProject(sc.s, planId) : sc.s;
        contexts.set(
          id,
          E.context(E.scene(project, modelId || null, null, true), undefined, undefined, undefined, c.path)
        );
      }
      return contexts.get(id);
    }
    function read(rowId, columnId) {
      const key = token(rowId, columnId);
      if (memo.has(key)) return memo.get(key);
      const row = m.ecRows.get(rowId),
        col = m.ecColumns.get(columnId);
      check(row && col && row.tableId === col.tableId, '单元格引用已失效或跨表');
      check(!visiting.has(key) && !c.path.has(key), '单元格循环引用 · ' + col.name);
      check(visiting.size < 160 && c.path.size < 180, '单元格依赖过深，请检查业务顺序');
      visiting.add(key);
      c.path.add(key);
      try {
        const def = colDef(col),
          unit = E.unitName(def);
        const cell = t.cells.get(rowId)?.get(columnId);
        let out;
        if (m.ecTables.get(row.tableId).mode !== 'config') out = linked(row, col, def);
        else {
          check(
            !cell?.original || cell.value !== undefined || cell.formula !== undefined,
            '保留了外部公式原文，尚未提供可计算的值'
          );
          const raw = cell?.itemId ?? cell?.value;
          const own = raw !== undefined || cell?.formula !== undefined;
          const formula = own ? cell.formula : (col.formula ?? def.formula);
          let val = raw ?? def.value;
          if (formula !== undefined) {
            const seq = t.rows.get(row.tableId),
              i = t.positions.get(row.id);
            const get = (key) => {
              if (key === 'index') return E.quantity(i + 1);
              if (key === 'first' || key === 'last')
                return E.quantity(key === 'first' ? i === 0 : i === seq.length - 1);
              const ref = /^(prev|next|col):(.+)$/.exec(key);
              if (!ref) return;
              const at = i + { prev: -1, col: 0, next: 1 }[ref[1]];
              check(seq[at], '此行没有' + (at < 0 ? '上一行' : '下一行'));
              return read(seq[at].id, ref[2]).quantity;
            };
            val = c.typedExpression(def, formula, get);
          }
          const value = c.readTyped(def, val);
          out = {
            value,
            raw: raw ?? val,
            formula,
            source: own
              ? col.formula
                ? '单格覆盖'
                : cell.formula
                  ? '单格公式'
                  : '配置值'
              : formula
                ? '整列公式'
                : '继承定义',
            local: own,
            original: cell?.original
          };
        }
        const result = { ...out, row, col, cell, def, unit, quantity: asQuantity(sc, out.value, unit) };
        memo.set(key, result);
        return result;
      } catch (e) {
        throw Error((row.name || '第 ' + row.order + ' 行') + ' · ' + col.name + ' · ' + e.message);
      } finally {
        visiting.delete(key);
        c.path.delete(key);
      }
    }
    const safe = (rowId, colId) => {
      try {
        return read(rowId, colId);
      } catch (e) {
        return { error: e.message, cell: t.cells.get(rowId)?.get(colId) };
      }
    };
    function lookup(id, args, literals = []) {
      const q = m.ecQueries.get(id);
      check(q, '查表规则已失效');
      const key = colDef(m.ecColumns.get(q.keyId)),
        out = colDef(m.ecColumns.get(q.columnId)),
        mode = q.match;
      const two = mode === 'pair' || mode === 'band';
      check(args.length === (two ? 2 : 1), '查表需要 ' + (two ? 2 : 1) + ' 个输入');
      const x = argument(sc, key, args[0], literals[0]);
      const extra = two && argument(sc, colDef(m.ecColumns.get(q.key2Id)), args[1], literals[1]);
      const exact = mode === 'exact' || mode === 'pair',
        range = mode === 'interval' || mode === 'band';
      const idx = token(id, extra);
      if (!indices.has(idx)) {
        const list = [],
          keys = new Map();
        for (const row of t.rows.get(q.tableId) || []) {
          if (two && read(row.id, q.key2Id).value !== extra) continue;
          const a = read(row.id, q.keyId).value;
          check(exact || Number.isFinite(a), '区间、档位和插值需要数值键');
          check(!keys.has(a), '重复匹配 · ' + a);
          keys.set(a, row.id);
          let b;
          if (range) {
            const end = read(row.id, q.endId);
            b = convert(sc, end.value, end.unit, E.unitName(key));
            check(Number.isFinite(b) && b > a, '区间上限须大于下限');
          }
          list.push({ a, b, id: row.id });
        }
        if (!exact) list.sort((a, b) => a.a - b.a);
        if (range)
          for (let i = 1; i < list.length; i++) {
            const left = list[i - 1].b,
              right = list[i].a;
            check(left < right || (left === right && (!q.rightClosed || q.leftOpen)), '区间重叠 · ' + right);
          }
        indices.set(idx, { list, keys });
      }
      const { list, keys } = indices.get(idx);
      const get = (rid) => read(rid, q.columnId).value;
      let hit;
      if (exact) hit = keys.get(x);
      else {
        check(Number.isFinite(x), '查询键须为数值');
        let lo = 0,
          hi = list.length;
        while (lo < hi) {
          const i = (lo + hi) >> 1;
          if (list[i].a < x || (list[i].a === x && !(range && q.leftOpen))) lo = i + 1;
          else hi = i;
        }
        const l = list[lo - 1],
          h = list[lo];
        if (range) hit = l && (q.rightClosed ? x <= l.b : x < l.b) ? l.id : null;
        else if (l?.a === x || mode === 'below') hit = l?.id;
        else if (mode === 'above') hit = h?.id;
        else if (mode === 'nearest') hit = !l ? h?.id : !h || x - l.a <= h.a - x ? l.id : h.id;
        else if (l && h) {
          const a = get(l.id),
            b = get(h.id);
          check(Number.isFinite(a) && Number.isFinite(b), '插值需要数值结果列');
          return asQuantity(sc, clean(a + ((b - a) * (x - l.a)) / (h.a - l.a)), E.unitName(out));
        }
      }
      check(hit || q.fallback !== undefined, q.name + ' · 未命中 ' + x + '，请检查空缺或指定默认值');
      const value = hit ? get(hit) : c.readTyped(out, q.fallback);
      return asQuantity(sc, value, E.unitName(out));
    }
    return { read, safe, lookup, ...t };
  }
  Object.assign(E, {
    tableModes,
    matches,
    tableIndex,
    tableContext,
    bindingFor,
    definition,
    convert,
    argument,
    asQuantity
  });
})();
