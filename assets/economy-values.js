'use strict';
(() => {
  const E = window.EC,
    { check, unitName, clean, numericLiteral } = E;
  const objectName = (s, id) => s.levelDesign?.objects.find((r) => r.id === id)?.name || id;
  const numericTypes = new Set(['number', 'integer', 'percent', 'ratio', 'probability', 'duration']);
  function scene(s, modelId, planId, independent = false) {
    const plan = planId && s.economy.ecPlans.find((a) => a.id === planId);
    if (planId) s = E.planProject(s, planId);
    const d = s.economy,
      m = E.byId(s);
    const model = m.ecModels.get(modelId) || (!modelId && !independent && d.ecModels[0]);
    const owned = (r) => model && r.modelId === model.id;
    const stocks = d.ecStocks.filter(owned);
    const rules = d.ecRules.filter(owned).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const names = new Map(),
      entries = new Map(),
      overrides = new Map(),
      cache = new Map();
    const level = model?.scaleLevelId && s.levelDesign?.levels.find((a) => a.id === model.scaleLevelId);
    const unit = E.unitLibrary(d.ecUnits, model?.scaleLevelId ? level?.grid * level?.meters : undefined);
    const stockUnit = (r) => m.ecResources.get(r.resourceId).unit;
    for (const r of d.ecOverrides.filter(owned))
      overrides.set(r.bindingId ? 'attr:' + r.bindingId : 'def:' + r.definitionId, r);
    for (const [tag, k] of Object.entries(E.keyFor))
      for (const row of k === 'ecStocks' ? stocks : d[k]) {
        const key = tag + ':' + row.id;
        const name = E.display(m, k, row) + (row.objectId ? ' · ' + objectName(s, row.objectId) : '');
        const def = tag === 'attr' ? m.ecDefinitions.get(row.definitionId) : row;
        const info = { k, row, key, name, def, unit: tag === 'stock' ? stockUnit(row) : unitName(def) };
        if (!names.has(name)) names.set(name, []);
        names.get(name).push(info);
        entries.set(key, info);
      }
    const symbols = new Map(),
      aliases = new Map();
    function symbol(key, name) {
      symbols.set(key, name);
      if (!aliases.has(name)) aliases.set(name, []);
      aliases.get(name).push(key);
    }
    for (const [prefix, kind] of [
      ['curve', 'ecCurves'],
      ['query', 'ecQueries'],
      ['subject', 'ecSubjects']
    ])
      for (const r of d[kind] || []) symbol(prefix + ':' + r.id, r.name);
    for (const col of d.ecColumns || []) {
      const title = m.ecTables.get(col.tableId)?.name + ' · ' + col.name;
      for (const [tag, label] of [
        ['col', '本行'],
        ['prev', '上行'],
        ['next', '下行']
      ])
        symbol(tag + ':' + col.id, label + ' · ' + title);
    }
    const subjects = new Map(d.ecSubjects.map((r) => [r.id, r.bindingId]));
    for (const a of d.ecAssignments.filter(owned)) subjects.set(a.subjectId, a.bindingId);
    function entry(key) {
      const found = entries.get(key);
      if (found) return found;
      const candidates = names.get(key);
      check(candidates?.length, '找不到数值「' + key + '」');
      check(candidates.length === 1, '有多项「' + key + '」，请从引用列表选择');
      return candidates[0];
    }
    // Names only exist at the editing boundary. Ambiguous names keep their stable key visible.
    const specialToken = (name) =>
      ['x', 'input', 'first', 'last', 'index'].includes(name) ||
      /^(col|prev|next|row|cell|curve|query|subject):/.test(name);
    function readable(v) {
      if (typeof v !== 'string') return v;
      return v.replace(/\[([^\]]+)\]/g, (raw, key) => {
        const title = symbols.get(key);
        if (
          title &&
          aliases.get(title)?.length === 1 &&
          !names.has(title) &&
          !specialToken(title) &&
          !/[\[\]\n\r]/.test(title) &&
          !entries.has(title) &&
          !symbols.has(title)
        )
          return '[' + title + ']';
        const a = entries.get(key);
        return a &&
          names.get(a.name)?.length === 1 &&
          !/[\[\]\n\r]/.test(a.name) &&
          !entries.has(a.name) &&
          !aliases.has(a.name) &&
          !specialToken(a.name)
          ? '[' + a.name + ']'
          : raw;
      });
    }
    function bind(input) {
      if (typeof input !== 'string') return input;
      const v = input.trim();
      if (numericLiteral.test(v)) return Number(v);
      return v.replace(
        /\[([^\]\r\n]+)\]|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[\p{L}_][\p{L}\p{N}_]*/gu,
        (raw, bracket, pos) => {
          if (
            !bracket &&
            (/^(?:\d|\.)/.test(raw) ||
              ['true', 'false', '真', '假'].includes(raw) ||
              /^\s*\(/.test(v.slice(pos + raw.length)))
          )
            return raw;
          const name = bracket || raw;
          if (bracket && specialToken(name)) return raw;
          if (!entries.has(name) && aliases.has(name)) {
            check(
              aliases.get(name).length === 1 && !names.has(name),
              '有多项「' + name + '」，请选择带标识的引用'
            );
            return '[' + aliases.get(name)[0] + ']';
          }
          return '[' + entry(name).key + ']';
        }
      );
    }
    function tree(formula) {
      if (!cache.has(formula)) cache.set(formula, E.compile(formula));
      return cache.get(formula);
    }
    return {
      s,
      d,
      m,
      model,
      plan,
      symbols,
      subjects,
      stocks,
      rules,
      entries,
      names,
      entry,
      overrides,
      unit,
      stockUnit,
      bind,
      readable,
      tree
    };
  }
  function inputValue(def, value, m) {
    const type = def.type || 'number';
    check(
      value !== undefined &&
        value !== null &&
        !(typeof value === 'string' && !value.trim() && type !== 'text'),
      '缺少输入'
    );
    if (type === 'boolean') {
      const b = window.LD.scalarInput(value);
      check(typeof b === 'boolean', '应填写是或否');
      return b;
    }
    if (type === 'range') {
      const pair =
        typeof value === 'string'
          ? value.split(/[~～,，]/).map((v) => (v.trim() === '' ? NaN : Number(v)))
          : value;
      check(
        Array.isArray(pair) && pair.length === 2 && pair.every(Number.isFinite) && pair[0] <= pair[1],
        '区间应为下限～上限'
      );
      return pair;
    }
    if (!numericTypes.has(type)) {
      check(typeof value === 'string', '需要文字或引用');
      if (type === 'enum') check(def.options?.includes(value), '枚举选项不存在');
      if (type === 'capsule') check(m.items.has(value), '胶囊引用已失效');
      return value;
    }
    check(
      typeof value === 'number' || (typeof value === 'string' && numericLiteral.test(value.trim())),
      '需要数值'
    );
    const v = Number(value);
    check(Number.isFinite(v), '数值超出范围');
    if (type === 'integer') check(Number.isSafeInteger(v), '应为安全范围内的整数');
    if (type === 'probability') check(v >= 0 && v <= 1, '概率应在 0 到 1 之间');
    if (type === 'duration') check(v >= 0, '时长不能为负');
    return v;
  }
  const checkCount = (sc, s, n) => {
    check(Number.isFinite(n), s.name + ' 数量无效');
    const res = sc.m.ecResources.get(s.resourceId);
    if (res.integer || ['count', 'stack', 'individual'].includes(s.storage || res.storage))
      check(Number.isSafeInteger(n), s.name + ' 按整数计量');
    return n;
  };
  function limits(sc, c, s) {
    const unit = sc.stockUnit(s);
    const min = checkCount(sc, s, c.number(s.minimum ?? 0, unit));
    const max = s.capacity === undefined ? Infinity : checkCount(sc, s, c.number(s.capacity, unit));
    check(min <= 0 && max >= 0, s.name + ' 需要非正的下限和非负的容量');
    return { min, max };
  }
  // Resolve every expression in the same pre-transaction environment, without mutating the project.
  function context(sc, balances = new Map(), variables = new Map(), temporary = new Map(), path = new Set()) {
    const { m, unit, entry, tree } = sc;
    const computed = new Map(),
      stack = new Set(),
      reads = new Map();
    let tables, curves;
    const grid = () => (tables ??= E.tableContext(sc, api));
    const curve = () => (curves ??= E.curveContext(sc, api));
    function invoke(op, args, evaluate) {
      check(!sc.limited, '策略只能通过已公开的数值读取表格或曲线');
      const id = (a, tag) => {
        check(a?.ref?.startsWith(tag + ':'), '请为函数选择' + E.labels[E.expressionRefs[tag]]);
        return a.ref.slice(tag.length + 1);
      };
      if (op === 'at') {
        check(args.length === 2, '指定行需要列和行');
        return grid().read(id(args[1], 'row'), id(args[0], 'col')).quantity;
      }
      const values = args.slice(1).map(evaluate);
      const literal = (a) => 'n' in a || (['u+', 'u-'].includes(a.op) && 'n' in a.args[0]);
      if (op === 'lookup') return grid().lookup(id(args[0], 'query'), values, args.slice(1).map(literal));
      check(values.length === 1, '曲线采样需要一个输入');
      return curve().sample(id(args[0], 'curve'), values[0], literal(args[1]));
    }
    function formula(text, local) {
      return E.calculate(
        tree(text),
        (key) => {
          const special = local?.(key);
          if (special) return special;
          if (key.startsWith('subject:')) {
            const id = key.slice(8),
              subject = m.ecSubjects.get(id);
            check(subject, '情境取值已失效');
            const target = temporary.get(key) ?? sc.subjects.get(id);
            check(
              m.ecBindings.get(target)?.definitionId === m.ecBindings.get(subject.bindingId)?.definitionId,
              '取值对象未关联相同定义'
            );
            const a = resolve('attr:' + target);
            reads.set(key, { ...a, name: subject.name + ' → ' + a.name });
            return a.quantity;
          }
          if (key.startsWith('cell:')) {
            check(!sc.limited, '策略只能读取已公开的数值');
            const cell = m.ecCells.get(key.slice(5));
            check(cell, '单元格已失效');
            return grid().read(cell.rowId, cell.columnId).quantity;
          }
          check(sc.entries.has(key), '找不到稳定引用「' + key + '」，请从数值列表重新选择');
          const a = resolve(key);
          reads.set(key, a);
          return a.quantity;
        },
        invoke
      );
    }
    function number(input, expected = '', local) {
      const u = unit(expected);
      if (typeof input === 'number' || (typeof input === 'string' && numericLiteral.test(input.trim()))) {
        check(Number.isFinite(+input), '数值无效');
        return +input;
      }
      const q = formula(input, local);
      check(E.same(u.dims, q.dims), '单位不兼容，需要' + (expected || '无单位数值'));
      const result = E.numeric(q) / u.scale;
      check(Number.isFinite(result), '单位换算超出范围');
      return clean(result);
    }
    function typedExpression(def, expr, local) {
      return numericTypes.has(def.type || 'number')
        ? number(expr, unitName(def), local)
        : formula(expr, local).v;
    }
    function readTyped(def, val, expr) {
      if (expr !== undefined && expr !== '') val = typedExpression(def, expr);
      if (def.rounding && def.rounding !== 'none' && numericTypes.has(def.type || 'number')) {
        if (typeof val === 'string' && numericLiteral.test(val.trim())) val = Number(val);
        if (typeof val === 'number') val = E.roundTo(val, def.rounding, def.precision || 0);
      }
      const result = inputValue(def, val, m);
      if (typeof result === 'number') {
        const u = unitName(def);
        const min = def.min !== undefined ? number(def.min, u) : -Infinity;
        const max = def.max !== undefined ? number(def.max, u) : Infinity;
        check(min <= max, '下限不能超过上限');
        check(
          result >= min && result <= max,
          '超出允许范围 ' + (min === -Infinity ? '不限' : min) + ' ～ ' + (max === Infinity ? '不限' : max)
        );
        if (def.step) {
          const step = (result - (Number.isFinite(min) ? min : 0)) / def.step;
          check(Math.abs(step - Math.round(step)) < 1e-8, '应按步长 ' + def.step + ' 调整');
        }
      }
      return result;
    }
    function resolve(key) {
      const info = entry(key);
      key = info.key;
      if (computed.has(key)) return computed.get(key);
      check(!stack.has(key), '循环引用 · ' + [...stack, key].map((k) => entry(k).name).join(' → '));
      check(stack.size < 128, '引用层级过深');
      stack.add(key);
      try {
        const { k, row, def } = info;
        const local = sc.overrides.get(key);
        let source, value;
        if (k === 'ecStocks') {
          if (balances.has(row.id)) {
            value = balances.get(row.id);
            source = '当前持有量';
            check(value !== undefined, '库存初值未验证');
          } else {
            value = checkCount(sc, row, number(row.initial, info.unit));
            const { min, max } = limits(sc, { number }, row);
            check(value >= min && value <= max, '初始数量超出限制');
            source = '推演初值';
          }
        } else if (temporary.has(key) && !(k === 'ecDefinitions' && variables.has(row.id))) {
          value = readTyped(def, temporary.get(key));
          source = '本次试算';
        } else if (k === 'ecDefinitions' && variables.has(row.id)) {
          value = readTyped(def, variables.get(row.id));
          source = '本局变量';
        } else if (local) {
          value = readTyped(def, local.value, local.formula);
          source = '模型覆盖';
        } else if (k === 'ecBindings') {
          const item = m.items.get(row.capsuleId);
          const attrs = item?.attrs?.filter((a) => a.key === row.key);
          check(attrs?.length === 1, attrs?.length ? '胶囊属性重名，请先区分' : '找不到关联的胶囊属性');
          let attr = attrs[0];
          if (row.objectId) {
            const object = sc.s.levelDesign?.objects.find(
              (o) => o.id === row.objectId && o.capsuleId === row.capsuleId
            );
            check(object, '找不到关联的关卡实例');
            source = Object.hasOwn(object.attrs || {}, row.key) ? '关卡实例覆盖' : '继承胶囊属性';
            value = window.LD.attrValue(object, attr);
          } else {
            value = attr.value;
            source = '胶囊属性';
          }
          if (value === '' && def.type !== 'text' && (def.value !== undefined || def.formula !== undefined)) {
            source = '继承定义默认值';
            value = resolve('def:' + def.id).value;
          } else value = readTyped(def, value);
        } else {
          value = readTyped(def, def.value, def.formula);
          source = def.formula !== undefined ? '公式计算' : def.role === 'variable' ? '变量初值' : '工程定义';
        }
        const u = unit(info.unit);
        if (typeof value === 'number') check(Number.isFinite(value * u.scale), '单位换算超出范围');
        const q = E.quantity(typeof value === 'number' ? value * u.scale : value, u.dims);
        const result = { key, name: info.name, value, source, unit: info.unit, quantity: q };
        computed.set(key, result);
        return result;
      } catch (e) {
        throw Error(info.name + ' · ' + e.message);
      } finally {
        stack.delete(key);
      }
    }
    const api = { sc, resolve, number, formula, readTyped, typedExpression, reads, grid, curve, path };
    return api;
  }
  function inspect(sc, balances, variables, temporary) {
    const c = context(sc, balances, variables, temporary),
      values = new Map();
    for (const [key] of sc.entries) {
      try {
        values.set(key, c.resolve(key));
      } catch (e) {
        values.set(key, { error: e.message });
      }
    }
    return values;
  }
  Object.assign(E, { scene, context, inspect, inputValue, numericTypes, checkCount, limits });
})();
