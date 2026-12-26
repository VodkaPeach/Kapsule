'use strict';
(() => {
  const E = window.EC,
    { check, unitName, clean, numericLiteral } = E;
  const objectName = (s, id) => s.levelDesign?.objects.find((r) => r.id === id)?.name || id;
  const numericTypes = new Set(['number', 'integer', 'percent', 'ratio', 'probability', 'duration']);
  function scene(s, modelId) {
    const d = s.economy,
      m = E.byId(s);
    const model = m.ecModels.get(modelId) || (!modelId && d.ecModels[0]);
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
    function entry(key) {
      const found = entries.get(key);
      if (found) return found;
      const candidates = names.get(key);
      check(candidates?.length, '找不到数值「' + key + '」');
      check(candidates.length === 1, '有多项「' + key + '」，请从引用列表选择');
      return candidates[0];
    }
    // Names only exist at the editing boundary. Ambiguous names keep their stable key visible.
    function readable(v) {
      if (typeof v !== 'string') return v;
      return v.replace(/\[([^\]]+)\]/g, (raw, key) => {
        const a = entries.get(key);
        return a && names.get(a.name)?.length === 1 && !/[\[\]\n\r]/.test(a.name) && !entries.has(a.name)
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
          return '[' + entry(bracket || raw).key + ']';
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
    if (sc.m.ecResources.get(s.resourceId).integer) check(Number.isSafeInteger(n), s.name + ' 按整数计量');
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
  function context(sc, balances = new Map(), variables = new Map(), temporary = new Map()) {
    const { m, unit, entry, tree } = sc;
    const computed = new Map(),
      stack = new Set(),
      reads = new Map();
    function formula(text) {
      return E.calculate(tree(text), (key) => {
        check(sc.entries.has(key), '找不到稳定引用「' + key + '」，请从数值列表重新选择');
        const a = resolve(key);
        reads.set(key, a);
        return a.quantity;
      });
    }
    function number(input, expected = '') {
      const u = unit(expected);
      if (typeof input === 'number' || (typeof input === 'string' && numericLiteral.test(input.trim()))) {
        check(Number.isFinite(+input), '数值无效');
        return +input;
      }
      const q = formula(input);
      check(E.same(u.dims, q.dims), '单位不兼容，需要' + (expected || '无单位数值'));
      const result = E.numeric(q) / u.scale;
      check(Number.isFinite(result), '单位换算超出范围');
      return clean(result);
    }
    function readTyped(def, val, expr) {
      if (expr !== undefined && expr !== '') {
        if (numericTypes.has(def.type || 'number')) val = number(expr, unitName(def));
        else val = formula(expr).v;
      }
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
    return { resolve, number, formula, readTyped, reads };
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
