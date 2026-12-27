'use strict';
(() => {
  // Only design data lives in the project. A model never owns an extra copy of a capsule.
  const E = (window.EC = {});
  const roles = { parameter: '参数', variable: '变量', attribute: '属性', result: '计算结果' };
  const types = {
    number: '小数',
    integer: '整数',
    boolean: '布尔值',
    percent: '百分比',
    ratio: '倍率',
    probability: '概率',
    duration: '时长',
    enum: '枚举',
    range: '数值区间',
    capsule: '胶囊引用',
    text: '文本'
  };
  const operations = {
    produce: '产出',
    consume: '消耗',
    transfer: '转移',
    convert: '转换',
    trade: '交易',
    exit: '撤离判定',
    assign: '设置变量'
  };
  const rounding = { none: '不取整', floor: '向下', ceil: '向上', round: '四舍五入', trunc: '截断' };
  const when = { always: '任意阶段', running: '撤离前', success: '撤离成功后', failure: '撤离失败后' };
  const overflow = {
    reject: '拒绝整笔',
    partial: '部分接收',
    leave: '余量留在来源',
    loss: '记录溢出损失',
    redirect: '多余量转入备用库存'
  };
  const schema = {
    ecUnits: { label: '自定义单位', fields: 'name base factor', required: 'name' },
    ecDefinitions: {
      label: '数值定义',
      fields:
        'name role type unit value formula min max suggestMin suggestMax step digits rounding precision options',
      required: 'name'
    },
    ecResources: {
      label: '资源',
      fields: 'capsuleId unit integer levelKey',
      required: 'capsuleId unit',
      refs: { capsuleId: 'items' }
    },
    ecBindings: {
      label: '属性关联',
      fields: 'definitionId capsuleId key objectId',
      required: 'definitionId capsuleId key',
      refs: { definitionId: 'ecDefinitions', capsuleId: 'items' }
    },
    ecModels: {
      label: '经济模型',
      fields: 'name walletId outcome scaleLevelId',
      required: 'name',
      refs: { walletId: 'ecStocks' }
    },
    ecOverrides: {
      label: '模型覆盖',
      fields: 'modelId definitionId bindingId value formula',
      required: 'modelId',
      refs: { definitionId: 'ecDefinitions', bindingId: 'ecBindings' }
    },
    ecStocks: {
      label: '库存',
      fields: 'name modelId resourceId ownerId initial capacity minimum price priceAt',
      required: 'name modelId resourceId initial',
      refs: { resourceId: 'ecResources', ownerId: 'items' }
    },
    ecRules: {
      label: '经济规则',
      fields:
        'name modelId kind order enabled draft inputs outputs when condition duration shortage overflow overflowId onFailure rounding digits lossIds variableId amount event edgeIds external',
      required: 'name modelId kind',
      refs: { overflowId: 'ecStocks', variableId: 'ecDefinitions' }
    },
    ecNodes: {
      label: '图上展示',
      fields: 'modelId stockId ruleId x y',
      required: 'modelId x y',
      refs: { stockId: 'ecStocks', ruleId: 'ecRules' }
    }
  };
  const collections = Object.keys(schema);
  const labels = Object.fromEntries(collections.map((k) => [k, schema[k].label]));
  for (const d of Object.values(schema)) {
    d.fields = d.fields.split(' ');
    d.required = d.required.split(' ');
    if (d.fields.includes('modelId')) d.refs.modelId = 'ecModels';
    d.optional = d.fields.filter((k) => !d.required.includes(k));
  }
  const enums = {
    role: roles,
    type: types,
    kind: operations,
    rounding,
    when,
    overflow,
    outcome: { success: '正常撤离', failure: '撤离失败' },
    priceAt: { live: '实时', receive: '取得时', exit: '撤离时' },
    shortage: { reject: '拒绝整笔', drain: '扣至下限并记短缺' },
    onFailure: { continue: '继续', stop: '结束本局', fail: '判为撤离失败' }
  };
  const empty = () => Object.fromEntries(collections.map((k) => [k, []]));
  const record = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const nonblank = (v) => typeof v === 'string' && v.trim().length > 0;
  const validId = (v) => nonblank(v) && !['__proto__', 'constructor', 'prototype'].includes(v);
  const check = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  const keyFor = { def: 'ecDefinitions', stock: 'ecStocks', attr: 'ecBindings' };
  const tagFor = new Map(Object.entries(keyFor).map(([tag, kind]) => [kind, tag]));
  const keyOf = (kind, id) => (tagFor.has(kind) ? tagFor.get(kind) + ':' + id : undefined);
  const expressionRefs = { ...keyFor };
  const refPattern = /\[([a-zA-Z]+):([^\[\]\r\n]+)\]/g;
  const expressionKeys = {
    ecDefinitions: ['formula', 'min', 'max'],
    ecOverrides: ['formula'],
    ecStocks: ['initial', 'capacity', 'minimum', 'price'],
    ecRules: ['condition', 'amount', 'duration']
  };
  // One traversal for exchange, local copies, usage lists and protected deletion.
  function valueType(kind, row, data) {
    if (kind === 'ecDefinitions') return row.type;
    if (schema[kind]?.valueType) return schema[kind].valueType(row, data);
    if (kind !== 'ecOverrides' || !data) return;
    const id = row.definitionId || data.ecBindings.find((a) => a.id === row.bindingId)?.definitionId;
    return data.ecDefinitions.find((a) => a.id === id)?.type;
  }
  function translate(kind, row, ref, type = row.type) {
    for (const [key, target] of Object.entries(schema[kind]?.refs || {}))
      if (row[key]) row[key] = ref(target, row[key]);
    const expression = (v) =>
      typeof v === 'string'
        ? v.replace(
            refPattern,
            (_, tag, id) => '[' + tag + ':' + (expressionRefs[tag] ? ref(expressionRefs[tag], id) : id) + ']'
          )
        : v;
    for (const key of expressionKeys[kind] || [])
      if (Object.hasOwn(row, key)) row[key] = expression(row[key]);
    for (const [field, target] of Object.entries(schema[kind]?.many || {}))
      if (row[field]) row[field] = row[field].map((id) => ref(target, id));
    schema[kind]?.translate?.(row, ref, expression, type);
    if (kind === 'ecRules') {
      for (const k of ['inputs', 'outputs'])
        if (row[k])
          row[k] = row[k].map((leg) => ({
            ...leg,
            stockId: ref('ecStocks', leg.stockId),
            amount: expression(leg.amount)
          }));
      if (row.lossIds) row.lossIds = row.lossIds.map((id) => ref('ecStocks', id));
    }
    if (type === 'capsule' && row.value) row.value = ref('items', row.value);
    return row;
  }
  function refs(kind, row, data) {
    const result = [];
    translate(
      kind,
      // Standard fields are replaced on the copy. A custom translator can also touch nested data.
      schema[kind]?.translate ? structuredClone(row) : { ...row },
      (k, id) => {
        result.push([k, id]);
        return id;
      },
      valueType(kind, row, data)
    );
    if (data?.ecUnits?.length && (row.unit || row.base || row.inputUnit)) {
      const names = [row.unit, row.base, row.inputUnit]
        .filter(Boolean)
        .join('*')
        .split(/[*/·]/)
        .map((s) => s.trim());
      for (const u of data.ecUnits) if (names.includes(u.name)) result.push(['ecUnits', u.id]);
    }
    return result;
  }
  const token = (k, id) => JSON.stringify([k, id]);
  function byId(s) {
    const maps = { items: new Map(s.items.map((r) => [r.id, r])) };
    for (const k of collections) {
      const map = (maps[k] = new Map());
      for (const r of s.economy[k] || []) map.set(r.id, r);
    }
    return maps;
  }
  function display(m, k, r) {
    if (!r) return '引用已失效';
    if (k === 'items') return r.title;
    if (k === 'ecResources') return m.items.get(r.capsuleId)?.title || '缺少胶囊';
    if (k === 'ecBindings') return (m.items.get(r.capsuleId)?.title || '未知胶囊') + ' · ' + r.key;
    if (k === 'ecOverrides')
      return display(
        m,
        r.bindingId ? 'ecBindings' : 'ecDefinitions',
        r.bindingId ? m.ecBindings.get(r.bindingId) : m.ecDefinitions.get(r.definitionId)
      );
    if (k === 'ecNodes')
      return m.ecStocks.get(r.stockId)?.name || m.ecRules.get(r.ruleId)?.name || '图上展示';
    return schema[k]?.display?.(m, r) || r.name || r.id;
  }
  function reverse(data) {
    const index = new Map();
    for (const k of collections)
      for (const r of data[k]) {
        for (const [to, id] of refs(k, r, data)) {
          const t = token(to, id);
          if (!index.has(t)) index.set(t, []);
          index.get(t).push([k, r]);
        }
      }
    return index;
  }
  function dependents(data, kind, id, deep = true, back = reverse(data)) {
    const found = new Map(),
      queue = [token(kind, id)];
    for (const from of queue)
      for (const [k, r] of back.get(from) || []) {
        const t = token(k, r.id);
        if (found.has(t) || t === queue[0]) continue;
        found.set(t, [k, r]);
        if (deep && k !== 'ecModels') queue.push(t);
      }
    return [...found.values()];
  }
  function capsuleUsage(data, ids) {
    if (!data) return [];
    const matched = [];
    for (const k of ['ecResources', 'ecBindings', 'ecStocks', 'ecDefinitions', 'ecOverrides'])
      for (const r of data[k])
        if (
          ids.has(r.capsuleId) ||
          ids.has(r.ownerId) ||
          (valueType(k, r, data) === 'capsule' && ids.has(r.value))
        )
          matched.push([k, r]);
    for (const k of collections)
      if (schema[k].extended)
        for (const r of data[k] || []) {
          if (
            ids.has(r.capsuleId) ||
            r.capsuleIds?.some((id) => ids.has(id)) ||
            (schema[k].usesCapsules &&
              refs(k, r, data).some(([target, id]) => target === 'items' && ids.has(id)))
          )
            matched.push([k, r]);
        }
    return matched;
  }
  const expression = (v) => Number.isFinite(v) || (typeof v === 'string' && v.length <= 1024);
  function validateRow(k, r, partial = false) {
    const d = schema[k],
      p = k + '[' + r?.id + ']';
    const req = (ok, why) => check(ok, p + ' · ' + why);
    req(record(r) && validId(r.id) && !/[\[\]\r\n]/.test(r.id), '标识无效');
    for (const [key, val] of Object.entries(r)) {
      if (key === 'id') continue;
      if (key === 'unset' && partial) {
        req(
          Array.isArray(val) && val.every((a) => d.optional.includes(a) && !(a in r)),
          'unset 只能移除未同时赋值的可选字段'
        );
        continue;
      }
      req(d.fields.includes(key), '未知字段 ' + key);
      if (d.spec?.[key]) {
        const t = d.spec[key];
        const ok =
          t === 'selection'
            ? E.validSelection(val, validId)
            : Array.isArray(t)
              ? t.includes(val)
              : t[0] === '@' || t === 'id'
                ? validId(val)
                : t[0] === '*' || t === 'list'
                  ? Array.isArray(val) && val.every(validId) && new Set(val).size === val.length
                  : t === 'expr'
                    ? expression(val)
                    : t === 'value'
                      ? expression(val) ||
                        typeof val === 'boolean' ||
                        (Array.isArray(val) && val.length === 2 && val.every(Number.isFinite))
                      : t === 'number'
                        ? Number.isFinite(val)
                        : t === 'positive'
                          ? Number.isFinite(val) && val > 0
                          : t === 'count'
                            ? Number.isSafeInteger(val) && val >= 0
                            : t === 'bool'
                              ? typeof val === 'boolean'
                              : t === 'text'
                                ? typeof val === 'string' && (!d.required.includes(key) || nonblank(val))
                                : false;
        req(ok, key + ' 格式或取值无效');
      } else if (Object.hasOwn(enums, key))
        req(typeof val === 'string' && Object.hasOwn(enums[key], val), key + ' 选项无效');
      else if (d.refs?.[key] || ['objectId', 'scaleLevelId'].includes(key))
        req(validId(val), key + ' 引用无效');
      else if (['inputs', 'outputs'].includes(key)) {
        req(
          Array.isArray(val) &&
            val.every(
              (a) =>
                record(a) &&
                validId(a.stockId) &&
                expression(a.amount) &&
                Object.keys(a).every((t) => ['stockId', 'amount'].includes(t))
            ),
          key + ' 须逐项填写库存和数量'
        );
      } else if (['lossIds', 'edgeIds', 'options'].includes(key))
        req(
          Array.isArray(val) && val.every(validId) && new Set(val).size === val.length,
          key + ' 应为不重复的列表'
        );
      else if (['enabled', 'integer', 'draft'].includes(key))
        req(typeof val === 'boolean', key + ' 应为布尔值');
      else if (['digits', 'precision'].includes(key))
        req(Number.isInteger(val) && val >= 0 && val <= 10, key + ' 应在 0 到 10 之间');
      else if (['factor', 'step'].includes(key)) req(Number.isFinite(val) && val > 0, key + ' 应为正数');
      else if (['x', 'y', 'order', 'suggestMin', 'suggestMax'].includes(key))
        req(Number.isFinite(val), key + ' 应为有限数');
      else if (key === 'value')
        req(
          expression(val) ||
            typeof val === 'boolean' ||
            (Array.isArray(val) && val.length === 2 && val.every(Number.isFinite)),
          key + ' 无效'
        );
      else if (expressionKeys[k]?.includes(key)) req(expression(val), key + ' 须为数字或公式');
      else req(typeof val === 'string' && (!d.required.includes(key) || nonblank(val)), key + ' 须填写文字');
    }
    if (partial) return;
    for (const key of d.required) req(Object.hasOwn(r, key), '缺少 ' + key);
    d.checkRow?.(r, req);
    if (k === 'ecDefinitions' && r.suggestMin !== undefined && r.suggestMax !== undefined)
      req(r.suggestMin <= r.suggestMax, '建议下限不能超过建议上限');
    if (k === 'ecOverrides') req(!!r.definitionId !== !!r.bindingId, '请选择一项定义或属性');
    if (k === 'ecNodes') req(!!r.stockId !== !!r.ruleId, '请选择一个库存或规则');
    if (k === 'ecUnits') req(!/[*/·\s]/.test(r.name), '单位名不能包含空格、乘除符号');
    if (k === 'ecRules' && !r.draft) {
      const n = r.inputs?.length || 0,
        m = r.outputs?.length || 0;
      if (r.kind === 'transfer')
        req(n === 1 && m === 1 && r.inputs[0].stockId !== r.outputs[0].stockId, '转移需要两个不同库存');
      if (r.kind === 'trade' || r.kind === 'convert') req(n && m, '必须同时配置投入和产出');
      if (r.kind === 'produce') req(!n && m, '产出只配置接收库存');
      if (r.kind === 'consume') req(n && !m, '消耗只配置来源库存');
      if (['exit', 'assign'].includes(r.kind)) req(!n && !m, '此操作不能直接收支');
      if (r.kind === 'assign') req(r.variableId && r.amount !== undefined, '请选择变量并指定取值');
      if (r.overflow === 'redirect') req(r.overflowId, '请指定溢出库存');
      if (r.shortage === 'drain') req(r.kind === 'consume' && n === 1, '耗尽仅用于单一消耗');
      if (['partial', 'leave'].includes(r.overflow))
        req(r.kind === 'transfer' || (r.kind === 'produce' && m === 1), '部分接收仅适用于转移或单项产出');
    }
  }
  function validate(s) {
    const data = s.economy;
    if (s.exchange?.economyPending !== undefined) E.validatePending(s.exchange.economyPending);
    check(record(data) && Object.keys(data).every((k) => collections.includes(k)), '数值工作区数据不兼容');
    for (const k of collections) {
      if (schema[k].extended && !Object.hasOwn(data, k)) data[k] = [];
      check(Array.isArray(data[k]), '数值工作区缺少 ' + k);
      const ids = new Set();
      for (const row of data[k]) {
        validateRow(k, row);
        check(!ids.has(row.id), labels[k] + '标识重复 · ' + row.id);
        ids.add(row.id);
      }
    }
    const m = byId(s);
    for (const k of collections)
      for (const r of data[k]) {
        const req = (ok, msg) => check(ok, labels[k] + '「' + display(m, k, r) + '」' + msg);
        for (const [field, target] of Object.entries(schema[k].refs || {})) {
          if (!r[field]) continue;
          const obj = m[target].get(r[field]);
          req(obj, '找不到' + (labels[target] || '胶囊') + ' · ' + r[field]);
          if (
            (target === 'ecStocks' || target === 'ecRules') &&
            (!schema[k].extended || schema[k].modelOwned)
          )
            req(obj.modelId === (k === 'ecModels' ? r.id : r.modelId), '引用了其他模型的库存或规则');
        }
        for (const [field, target] of Object.entries(schema[k].many || {}))
          for (const id of r[field] || [])
            req(m[target].has(id), '找不到' + (labels[target] || '胶囊') + ' · ' + id);
        schema[k].checkLinks?.(r, m, req);
        if (valueType(k, r, data) === 'capsule' && r.value) req(m.items.has(r.value), '引用的胶囊不存在');
        if (k === 'ecRules') {
          for (const id of [...(r.inputs || []), ...(r.outputs || [])]
            .map((a) => a.stockId)
            .concat(r.lossIds || []))
            req(m.ecStocks.get(id)?.modelId === r.modelId, '库存不存在或属于其他模型 · ' + id);
          if (r.draft) continue;
          if (r.kind === 'transfer')
            req(
              m.ecStocks.get(r.inputs[0].stockId).resourceId ===
                m.ecStocks.get(r.outputs[0].stockId).resourceId,
              '只能转移同一种资源'
            );
          if (r.kind === 'assign') req(m.ecDefinitions.get(r.variableId).role === 'variable', '只能设置变量');
          if (r.overflow === 'redirect')
            req(
              r.outputs?.length === 1 &&
                r.outputs[0].stockId !== r.overflowId &&
                m.ecStocks.get(r.outputs[0].stockId).resourceId === m.ecStocks.get(r.overflowId).resourceId,
              '备用库存须独立且资源相同'
            );
        }
      }
    for (const [k, rowKey] of [
      ['ecResources', (r) => r.capsuleId],
      ['ecUnits', (r) => r.name],
      ['ecOverrides', (r) => token(r.modelId, r.bindingId ? 'a:' + r.bindingId : 'd:' + r.definitionId)],
      ['ecBindings', (r) => JSON.stringify([r.capsuleId, r.key, r.objectId || ''])]
    ]) {
      const keys = data[k].map(rowKey);
      check(new Set(keys).size === keys.length, labels[k] + '重复，请复用已有对象');
    }
    for (const verify of E.checkDesign) verify(s, m);
    return m;
  }
  // Extensions declare fields once so imports, drafts, selective removal and remapping agree.
  function register(kind, label, required, spec, config = {}) {
    const fields = Object.keys(spec),
      must = required.split(' ').filter(Boolean);
    const refs = {},
      many = {};
    expressionKeys[kind] = [];
    for (const [key, type] of Object.entries(spec)) {
      if (type[0] === '@') refs[key] = type.slice(1);
      if (type[0] === '*') many[key] = type.slice(1);
      if (type === 'expr') expressionKeys[kind].push(key);
    }
    schema[kind] = {
      label,
      fields,
      required: must,
      optional: fields.filter((key) => !must.includes(key)),
      refs,
      many,
      spec,
      extended: true,
      ...config
    };
    labels[kind] = label;
    collections.push(kind);
  }
  // A later stage may add optional fields to a shared row without introducing a second identity.
  function extend(kind, spec) {
    const d = schema[kind];
    d.spec ??= {};
    d.many ??= {};
    expressionKeys[kind] ??= [];
    for (const [key, t] of Object.entries(spec)) {
      check(!d.fields.includes(key), '重复字段 ' + kind + '.' + key);
      d.fields.push(key);
      d.optional.push(key);
      d.spec[key] = t;
      if (t[0] === '@') (d.refs ??= {})[key] = t.slice(1);
      if (t[0] === '*') d.many[key] = t.slice(1);
      if (t === 'expr') expressionKeys[kind].push(key);
    }
  }
  function copyModel(data, id, uid) {
    const model = data.ecModels.find((a) => a.id === id);
    check(model, '没有找到要复制的模型');
    const ids = new Map(),
      rows = [];
    for (const k of collections)
      for (const row of data[k])
        if (row === model || row.modelId === id) {
          ids.set(token(k, row.id), uid());
          rows.push([k, structuredClone(row)]);
        }
    const ref = (k, id) => ids.get(token(k, id)) || id;
    for (const [k, r] of rows) {
      r.id = ref(k, r.id);
      translate(k, r, ref);
      if (k === 'ecModels') r.name += ' 副本';
      data[k].push(r);
    }
    // Bind a model-specific stock expression to its new stock without cloning the shared definition.
    const modelId = ref('ecModels', id);
    for (const def of data.ecDefinitions) {
      if (!def.formula || data.ecOverrides.some((r) => r.definitionId === def.id && r.modelId === modelId))
        continue;
      const { formula } = translate('ecDefinitions', { formula: def.formula }, ref);
      if (formula !== def.formula)
        data.ecOverrides.push({ id: uid(), modelId, definitionId: def.id, formula });
    }
    return modelId;
  }
  function startLayout(data) {
    const nodes = [];
    for (const m of data.ecModels) {
      const entries = [...data.ecStocks, ...data.ecRules].filter((a) => a.modelId === m.id);
      const columns = Math.max(2, Math.ceil(Math.sqrt(entries.length * 1.3)));
      entries.forEach((r, i) =>
        nodes.push({
          id: 'view-' + (r.kind ? 'rule-' : 'stock-') + r.id,
          modelId: m.id,
          [r.kind ? 'ruleId' : 'stockId']: r.id,
          x: 32 + 248 * (i % columns),
          y: 36 + 172 * Math.floor(i / columns)
        })
      );
    }
    return nodes;
  }
  Object.assign(E, {
    register,
    extend,
    expressionRefs,
    checkDesign: [],
    startLayout,
    copyModel,
    schema,
    collections,
    labels,
    roles,
    types,
    operations,
    rounding,
    when,
    overflow,
    enums,
    empty,
    byId,
    token,
    keyFor,
    keyOf,
    translate,
    valueType,
    refs,
    reverse,
    dependents,
    display,
    validateRow,
    validate,
    check,
    capsuleUsage
  });
})();
