'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const conditionKinds = {
    all: '全部满足（AND）',
    any: '任一满足（OR）',
    not: '取反（NOT）',
    compare: '比较',
    range: '区间',
    contains: '集合包含',
    exists: '对象存在',
    state: '处于状态',
    event: '事件或事件参数',
    space: '与目标的距离',
    time: '时间',
    expr: '表达式',
    ref: '引用条件组'
  };
  function variables(d, planId, ctx = {}) {
    const vars = new Map(ctx.values);
    for (const input of d.behaviorInputs) {
      if (input.planId !== planId || input.kind === 'event') continue;
      if (!vars.has(input.id) && !ctx.values) vars.set(input.id, input.value);
      if (vars.has(input.id)) vars.set(input.name, vars.get(input.id));
    }
    if (ctx.time != null) vars.set('当前时间', ctx.time);
    if (ctx.elapsed != null) vars.set('状态时长', ctx.elapsed);
    if (ctx.target && ctx.self)
      vars.set('目标距离', Math.hypot(ctx.self.x - ctx.target.x, ctx.self.y - ctx.target.y));
    for (const [key, value] of Object.entries(ctx.payload || {})) vars.set('事件.' + key, value);
    return vars;
  }
  const compare = (a, op, b) =>
    a == null || b == null
      ? undefined
      : op === 'ne'
        ? !B.equal(a, b)
        : !op || op === 'eq'
          ? B.equal(a, b)
          : B.compare(a, op, b);
  const conditionTree = (d, planId) => {
    const rows = B.planRows(d, 'behaviorConditions', planId),
      map = B.byId(rows),
      groups = new Map();
    for (const a of rows) {
      const parent = a.parentId || '';
      if (!groups.has(parent)) groups.set(parent, []);
      groups.get(parent).push(a);
    }
    return { map, rows, children: (id) => groups.get(id || '') || [] };
  };
  // Missing information is distinct from a failed predicate. A false AND or true OR can still be decisive.
  function evaluateCondition(d, id, ctx = {}) {
    const root = B.find(d.behaviorConditions, id);
    if (!root) return { error: '未选择条件组', evidence: [] };
    const { map, children } = conditionTree(d, root.planId),
      vars = variables(d, root.planId, ctx),
      evidence = [],
      path = new Set(),
      cache = new Map();
    function run(row) {
      if (!row) return { error: '缺少引用的条件组' };
      if (path.has(row.id)) return { error: '条件组循环引用 · ' + row.name };
      if (path.size >= 128) return { error: '条件层级超过 128 层' };
      if (cache.has(row.id)) return cache.get(row.id);
      path.add(row.id);
      let left = vars.get(row.inputId),
        right = row.compareId ? vars.get(row.compareId) : row.value,
        value,
        error;
      const op = row.operator;
      if (['all', 'any', 'not'].includes(op)) {
        const results = children(row.id).map(run);
        if (!results.length || (op === 'not' && results.length !== 1))
          error = op === 'not' ? '取反需要一个子条件' : '请添加子条件';
        else if (op === 'all' && results.some((r) => r.value === false)) value = false;
        else if (op === 'any' && results.some((r) => r.value === true)) value = true;
        else if (results.some((r) => r.error)) error = results.find((r) => r.error).error;
        else value = op === 'not' ? !results[0].value : op === 'all';
      } else if (op === 'ref') ({ value, error } = run(map.get(row.groupId)));
      else if (op === 'expr') ({ value, error } = B.formula(row.expression || '', vars));
      else if (op === 'range') {
        if ([left, right, row.high].every(Number.isFinite)) value = left >= right && left <= row.high;
      } else if (op === 'contains') {
        if ((typeof left === 'string' || Array.isArray(left)) && right != null) value = left.includes(right);
      } else if (op === 'exists') {
        if (left != null && ctx.objects) value = ctx.objects.some((o) => o.id === left && o.active !== false);
      } else if (op === 'state') {
        if (row.checkStateId && ctx.stateId)
          value = ctx.stateId === row.checkStateId || !!ctx.path?.includes(row.checkStateId);
      } else if (op === 'event') {
        const event = ctx.events?.find((v) => (v?.id || v?.eventId || v) === row.eventId);
        if (ctx.events && row.eventId) {
          if (!event || !row.field) value = !!event;
          else {
            left = (event.payload || ctx.payload)?.[row.field];
            value = compare(left, row.op, right);
          }
        }
      } else {
        if (op === 'time') left = row.field === 'time' ? ctx.time : ctx.elapsed;
        if (op === 'space') left = vars.get('目标距离');
        if (!Number.isNaN(left)) value = compare(left, row.op, right);
      }
      if (typeof value !== 'boolean') {
        value = undefined;
        error ||= '「' + row.name + '」缺少判断数据或布尔结果';
      }
      const result = { value, error };
      path.delete(row.id);
      cache.set(row.id, result);
      evidence.push({
        id: row.id,
        name: row.name,
        op,
        predicate: row.op || 'eq',
        left,
        right,
        high: row.high,
        ...result
      });
      return result;
    }
    return { ...run(root), evidence };
  }
  function conditionResult(sc, t, values, answer, ctx = {}) {
    const context = { ...ctx, values },
      r =
        t.condition === 'group'
          ? evaluateCondition(sc.design, t.ruleId, context)
          : B.formula(t.expression || '', variables(sc.design, sc.plan.id, context));
    const label = B.condition(sc, t),
      undecided = typeof r.value !== 'boolean';
    const ok = undecided ? answer === true : r.value;
    const explanation = r.evidence
      ?.filter((a) => a.left != null)
      .map(
        (a) =>
          a.name +
          ' ' +
          B.valueText(a.left) +
          ' ' +
          (a.op === 'range' ? '落在' : a.op === 'contains' ? '包含' : B.operators[a.predicate] || '') +
          ' ' +
          B.valueText(a.right) +
          (a.op === 'range' ? ' 至 ' + B.valueText(a.high) : '')
      )
      .join('、');
    return {
      ask: undecided && answer === undefined,
      ok,
      why: [
        label,
        explanation,
        undecided ? '无法判断 · ' + (r.error || '表达式应返回布尔值') : '自动判断',
        undecided && answer === undefined ? '' : (undecided ? '人工判断 · ' : '') + (ok ? '成立' : '不成立')
      ]
        .filter(Boolean)
        .join(' · '),
      evidence: r.evidence
    };
  }
  function operation(sc, a, ctx) {
    const input = sc.inputMap.get(a.inputId);
    if (!input || input.kind === 'event') return { error: '请指定变量' };
    if (input.scope === 'attribute') return { error: '胶囊基础属性只读' };
    const before = ctx.values.get(input.id);
    let value = a.value ?? a.amount;
    if (a.expression) {
      const result = B.formula(a.expression, variables(sc.design, sc.plan.id, ctx));
      if (result.error) return result;
      value = result.value;
    }
    if (a.kind === 'increase' || a.kind === 'decrease') {
      if (!Number.isFinite(before) || !Number.isFinite(value ?? 1)) return { error: '增减需要数值' };
      value = before + (a.kind === 'increase' ? 1 : -1) * (value ?? 1);
    } else if (a.kind === 'clear') value = B.initialValue(input.kind, input.choices);
    if (!B.accepts(input, value)) return { error: '写入值与「' + input.name + '」类型不同' };
    return { input, before, value };
  }
  function inputValues(s, planId, o = {}, sources = {}) {
    const d = s.behavior,
      local = d.behaviorOverrides.find((a) => a.objectId === o.id && !a.objectSource);
    const values = new Map(),
      details = new Map();
    for (const i of d.behaviorInputs) {
      if (i.planId !== planId || i.kind === 'event') continue;
      const key = i.sharedKey || i.name,
        scope = i.scope || 'parameter',
        ov = local?.values?.find((v) => v.inputId === i.id);
      let detail = { source: B.scopes[scope], value: i.value };
      if (scope === 'attribute') detail = B.attribute(s, i, o);
      else if (scope === 'shared' || scope === 'public') {
        if (sources[scope]?.has(key)) detail.value = sources[scope].get(key);
      } else if (ov) detail = { source: '实例覆盖', value: ov.value };
      if (detail.value !== undefined && B.accepts(i, detail.value)) values.set(i.id, detail.value);
      else detail.error ||= '「' + i.name + '」类型不匹配';
      details.set(i.id, detail);
    }
    return { values, details };
  }
  function formulaSyntax(text) {
    try {
      B.parseFormula(text || '');
    } catch (err) {
      return err.message;
    }
  }
  B.diagnostics.push((s, sc, add) => {
    const d = s.behavior;
    for (const t of sc.transitions) {
      if (t.condition === 'group' && !t.ruleId) add('compare-group', '请选择条件组', null, t, '错误');
      if (t.condition === 'expression') {
        const fail = formulaSyntax(t.expression);
        if (fail) add('compare-formula', fail, null, t, '错误');
      }
      if (t.chance > 1) add('chance', '触发概率应在 0 至 1 之间', null, t, '错误');
    }
    for (const a of sc.steps) {
      let why;
      if (a.expression) why = formulaSyntax(a.expression);
      const input = sc.inputMap.get(a.inputId);
      if (B.variableOps.includes(a.kind) && (!input || input.scope === 'attribute'))
        why = input ? '胶囊基础属性只读' : '请指定变量';
      if (['increase', 'decrease'].includes(a.kind) && input && !B.numericKinds.includes(input.kind))
        why = '增减只适用于数值';
      if (a.kind === 'emit' && input)
        try {
          B.payload(d, a.inputId, a.payload);
        } catch (err) {
          why = err.message;
        }
      if (['start', 'stop'].includes(a.kind) && !a.runPlanId) why = '请选择启停的方案';
      if (a.kind === 'goto' && !a.targetStateId) why = '请选择目标状态';
      if (a.kind === 'waitEvent' && !a.waitEventId) why = '请选择等待的事件';
      if (why) add('step-' + a.id, why, sc.stateMap.get(a.stateId), sc.edgeMap.get(a.transitionId), '错误');
    }
    if (sc.machine.id !== sc.plan?.mainId) return;
    const v = inputValues(s, sc.plan.id, {
      capsuleId: d.behaviorBindings.find((r) => r.planId === sc.plan.id)?.capsuleId
    });
    for (const i of sc.inputs)
      if (v.details.get(i.id)?.error)
        B.checkRow(add, '引用', 'behaviorInputs', i, 'src', v.details.get(i.id).error);
    const tree = conditionTree(d, sc.plan.id);
    for (const r of tree.rows) {
      const o = r.operator,
        subs = tree.children(r.id);
      let why;
      if (['any', 'all', 'not'].includes(o) && (!subs.length || (o === 'not' && subs.length !== 1)))
        why = o === 'not' ? '取反需要一个子条件' : '请添加子条件';
      else if (!['any', 'all', 'not'].includes(o) && subs.length) why = '仅逻辑组可以添加子条件';
      if (o === 'range' && !(r.value <= r.high)) why = '区间下限不能大于上限';
      if (['compare', 'range', 'contains', 'exists'].includes(o) && !r.inputId) why = '请指定输入';
      if (o === 'expr') why = formulaSyntax(r.expression);
      if (o === 'ref' && !r.groupId) why = '请选择引用的条件组';
      if (
        o === 'ref' &&
        r.groupId &&
        evaluateCondition(d, r.id).evidence.some((a) => a.error?.includes('循环引用'))
      )
        why = '条件组循环引用';
      if (o === 'state' && !r.checkStateId) why = '请选择状态';
      if (o === 'event' && !r.eventId) why = '请选择事件';
      if (why)
        B.checkRow(add, '事件与条件', 'behaviorConditions', r, 'test', r.name + ' · ' + why, '错误', [
          r.operator
        ]);
    }
  });
  Object.assign(B, {
    predicateKinds: conditionKinds,
    conditionTree,
    evaluateCondition,
    conditionResult,
    variables,
    operation,
    inputValues,
    formulaSyntax
  });
});
