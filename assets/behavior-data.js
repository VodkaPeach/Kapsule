'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const valueKinds = {
    number: '小数',
    integer: '整数',
    flag: '布尔',
    text: '文本',
    enum: '枚举',
    time: '时间（秒）',
    point: '坐标',
    direction: '方向（度）',
    capsule: '胶囊引用',
    object: '对象引用',
    objects: '对象集合'
  };
  const scopes = {
    parameter: '行为参数',
    attribute: '胶囊属性',
    shared: '对象共享变量',
    local: '局部变量',
    public: '关卡公共状态'
  };
  const topics = {
    custom: '自定义',
    enter: '进入状态',
    exit: '退出状态',
    found: '开始感知',
    sensed: '持续感知',
    lost: '失去感知',
    again: '再次发现',
    interact: '交互',
    done: '动作完成',
    timer: '计时到期',
    changed: '属性变化',
    report: '报告目标',
    help: '求助',
    assign: '任务请求'
  };
  const receivers = {
    self: '自身',
    object: '指定对象',
    capsule: '同类胶囊实例',
    nearby: '范围内对象',
    participants: '事件参与者',
    all: '全部对象',
    team: '协作组'
  };
  const kinds = Object.keys(valueKinds);
  const numericKinds = ['number', 'integer', 'time', 'direction'];
  const isPoint = (v) =>
    B.object(v) && Object.keys(v).length === 2 && Number.isFinite(v.x) && Number.isFinite(v.y);
  const uniqueStrings = (v) =>
    Array.isArray(v) && v.every((x) => typeof x === 'string') && new Set(v).size === v.length;
  const isValue = (v) =>
    typeof v === 'boolean' || typeof v === 'string' || Number.isFinite(v) || isPoint(v) || uniqueStrings(v);
  const isProps = (v) => B.object(v) && Object.entries(v).every(([k, a]) => B.types.id(k) && isValue(a));
  Object.assign(B.types, {
    value: isValue,
    literal: isValue,
    strings: uniqueStrings,
    props: isProps,
    whole: (v) => Number.isSafeInteger(v) && v >= 0
  });
  const parseList = (s) => [
    ...new Set(
      String(s ?? '')
        .split(/[、,，\n|]/)
        .map((v) => v.trim())
        .filter(Boolean)
    )
  ];
  function acceptsValue(i, v) {
    switch (i?.kind) {
      case 'flag':
        return typeof v === 'boolean';
      case 'integer':
        return Number.isSafeInteger(v);
      case 'number':
      case 'direction':
        return Number.isFinite(v);
      case 'time':
        return Number.isFinite(v) && v >= 0;
      case 'point':
        return isPoint(v);
      case 'enum':
        return typeof v === 'string' && parseList(i.choices).includes(v);
      case 'capsule':
      case 'object':
      case 'text':
        return typeof v === 'string';
      case 'objects':
        return uniqueStrings(v);
      default:
        return false;
    }
  }
  function initialValue(kind, choices) {
    if (kind === 'flag') return false;
    if (kind === 'point') return { x: 0, y: 0 };
    if (kind === 'objects') return [];
    if (kind === 'enum') return parseList(choices)[0] || '';
    if (numericKinds.includes(kind)) return 0;
    return '';
  }
  const valueText = (v) =>
    isPoint(v)
      ? v.x + ', ' + v.y
      : Array.isArray(v)
        ? v.join('、')
        : typeof v === 'boolean'
          ? v
            ? '是'
            : '否'
          : String(v ?? '');
  function parseData(i, raw) {
    if (acceptsValue(i, raw)) return raw;
    let v = raw;
    if (i.kind === 'flag') {
      if (!['true', 'false', '1', '0', '是', '否', '开', '关', '开启', '关闭'].includes(String(raw)))
        throw Error('请填写是或否');
      v = ['true', '1', '是', '开', '开启'].includes(String(raw));
    } else if (numericKinds.includes(i.kind)) v = String(raw).trim() === '' ? NaN : Number(raw);
    else if (i.kind === 'objects') v = parseList(raw);
    else if (i.kind === 'point') {
      const list = String(raw)
        .trim()
        .split(/[\s,，、]+/);
      if (list.length === 2 && list.every(Boolean)) v = { x: Number(list[0]), y: Number(list[1]) };
    }
    if (!acceptsValue(i, v))
      throw Error(
        '「' + (i.name || '输入') + '」需要' + valueKinds[i.kind] + (i.kind === 'point' ? '，例如 12, 5' : '')
      );
    return v;
  }
  function attribute(s, i, o = {}) {
    const subject = i.capsuleId || o?.capsuleId,
      cap = B.find(s.items, subject);
    const attr = cap?.attrs?.find((a) => a.key === i.attrKey);
    if (!attr) return { error: '缺少来源属性 · ' + (i.attrKey || i.name) };
    const local = (o?.capsuleId === subject && o) || {},
      raw = window.LD.attrValue(local, attr);
    const source = Object.hasOwn(local.attrs || {}, attr.key) ? '实例覆盖' : '胶囊属性';
    try {
      return { source, raw, value: parseData(i, raw) };
    } catch (err) {
      return { source, raw, error: err.message };
    }
  }
  const planRows = (d, k, id) => B.ordered(d[k].filter((r) => r.planId === id));
  function addConfig(d, k, planId, name, fields = {}) {
    const order = d[k].reduce((n, a) => (a.planId === planId ? Math.max(n, a.order || 0) : n), 0) + 1;
    return B.append(d[k], { planId, name, order, ...fields });
  }
  const privateCollections = ['behaviorVersions'];
  const configKinds = [];
  function config(k, label, fields, required = [], refs = {}, copy = true) {
    B.register(
      k,
      label,
      { planId: 'id', name: 'name', order: 'number', notes: 'text', ...fields },
      ['planId', 'name', ...required],
      { planId: 'behaviorPlans', ...refs },
      copy
    );
    configKinds.push(k);
  }
  Object.assign(B, {
    valueKinds,
    numericKinds,
    scopes,
    topics,
    receivers,
    parseList,
    acceptsValue,
    initialValue,
    valueText,
    parseData,
    attribute,
    planRows,
    addConfig,
    config,
    configKinds,
    privateCollections
  });
  B.fields.behaviorInputs.kind.push(...kinds.filter((k) => !B.fields.behaviorInputs.kind.includes(k)));
  B.extend('behaviorInputs', {
    order: 'number',
    scope: Object.keys(scopes),
    sharedKey: 'text',
    attrKey: 'text',
    choices: 'text',
    topic: Object.keys(topics),
    unit: 'text'
  });
  B.extend('behaviorOverrides', { plans: 'ids' });
  B.extend('behaviorPlans', {
    priority: 'number',
    interrupt: ['pause', 'cancel', 'wait', 'protect'],
    folder: 'text'
  });
  B.extend('behaviorBindings', { combination: ['choice', 'parallel'], slot: 'text', enabled: 'boolean' });
  B.extend(
    'behaviorNodes',
    { ruleId: 'ref', randomId: 'ref', weightExpr: 'text', cooldown: 'seconds' },
    { ruleId: 'behaviorConditions', randomId: 'behaviorRandoms' }
  );
  B.extend(
    'transitions',
    {
      ruleId: 'ref',
      expression: 'text',
      chance: 'seconds',
      cooldown: 'seconds',
      weight: 'seconds',
      randomId: 'ref'
    },
    { ruleId: 'behaviorConditions', randomId: 'behaviorRandoms' }
  );
  B.fields.transitions.condition.push('expression', 'group');
  B.extend(
    'behaviorSteps',
    {
      expression: 'text',
      amount: 'number',
      seconds: 'seconds',
      delay: 'seconds',
      deadline: 'seconds',
      waitEventId: 'ref',
      targetStateId: 'ref',
      ruleId: 'ref',
      completionId: 'ref',
      runPlanId: 'ref',
      targetRuleId: 'ref',
      senseId: 'ref',
      randomId: 'ref',
      receiver: Object.keys(receivers),
      recipient: 'text',
      radius: 'seconds',
      payload: 'props',
      execution: ['instant', 'until', 'manual', 'external'],
      route: 'text',
      destination: 'text',
      speed: 'seconds',
      distance: 'seconds',
      survive: 'boolean',
      interrupt: ['pause', 'cancel', 'wait', 'protect']
    },
    {
      waitEventId: 'behaviorInputs',
      targetStateId: 'states',
      ruleId: 'behaviorConditions',
      completionId: 'behaviorConditions',
      runPlanId: 'behaviorPlans',
      targetRuleId: 'behaviorTargets',
      senseId: 'behaviorSenses',
      randomId: 'behaviorRandoms'
    }
  );
  const operations = {
    describe: '动作或说明',
    set: '设置变量',
    increase: '增加变量',
    decrease: '减少变量',
    clear: '清空变量',
    emit: '发送事件',
    waitEvent: '等待事件',
    wait: '等待时长',
    timer: '设置计时',
    cooldown: '冷却',
    timeout: '执行超时',
    goto: '切换状态',
    start: '启动行为',
    stop: '停止行为',
    move: '移动到位置',
    route: '沿路线移动',
    face: '转向',
    distance: '保持距离',
    choose: '查找目标',
    switch: '切换目标',
    release: '放弃目标',
    ignore: '忽略目标',
    forget: '清除记忆',
    interact: '请求交互',
    action: '调用动作胶囊',
    call: '调用子行为',
    manual: '人工执行',
    external: '外部逻辑'
  };
  B.fields.behaviorSteps.kind.push(
    ...Object.keys(operations).filter((k) => !B.fields.behaviorSteps.kind.includes(k))
  );
  B.operations = operations;
  config(
    'behaviorEventFields',
    '事件参数',
    { eventId: 'id', kind: kinds, required: 'boolean', value: 'value', choices: 'text' },
    ['eventId', 'kind'],
    { eventId: 'behaviorInputs' }
  );
  config(
    'behaviorConditions',
    '条件组',
    {
      parentId: 'ref',
      operator: [
        'all',
        'any',
        'not',
        'compare',
        'range',
        'contains',
        'exists',
        'state',
        'event',
        'space',
        'time',
        'expr',
        'ref'
      ],
      op: ['eq', 'ne', 'gt', 'gte', 'lt', 'lte'],
      value: 'value',
      high: 'number',
      inputId: 'ref',
      compareId: 'ref',
      eventId: 'ref',
      checkStateId: 'ref',
      groupId: 'ref',
      field: 'text',
      expression: 'text'
    },
    ['operator'],
    {
      parentId: 'behaviorConditions',
      inputId: 'behaviorInputs',
      compareId: 'behaviorInputs',
      eventId: 'behaviorInputs',
      checkStateId: 'states',
      groupId: 'behaviorConditions'
    }
  );
  config(
    'behaviorSenses',
    '感知方式',
    {
      kind: ['vision', 'sound', 'touch', 'distance', 'custom'],
      capsuleId: 'ref',
      rangeId: 'text',
      targetCapsuleId: 'ref',
      tag: 'text',
      targetState: 'text',
      stateId: 'ref',
      eventId: 'ref',
      levelName: 'text',
      gradual: 'boolean',
      gain: 'seconds',
      decay: 'seconds',
      delay: 'seconds',
      low: 'number',
      high: 'number',
      enter: 'number',
      leave: 'number',
      thresholds: 'text',
      ttl: 'seconds',
      confidence: 'number',
      loss: 'seconds',
      omniscient: 'boolean',
      enabled: 'boolean'
    },
    ['kind'],
    { capsuleId: 'items', targetCapsuleId: 'items', stateId: 'states', eventId: 'behaviorInputs' }
  );
  config(
    'behaviorTargets',
    '目标选择',
    {
      sources: 'strings',
      strategy: ['nearest', 'farthest', 'first', 'last', 'threat', 'health', 'random', 'weighted', 'score'],
      capsuleId: 'ref',
      tag: 'text',
      faction: 'text',
      state: 'text',
      maxDistance: 'seconds',
      limit: 'whole',
      weights: 'props',
      hold: 'seconds',
      margin: 'seconds',
      untilInvalid: 'boolean',
      pursue: 'seconds',
      forceEventId: 'ref',
      inputId: 'ref'
    },
    ['strategy'],
    { capsuleId: 'items', forceEventId: 'behaviorInputs', inputId: 'behaviorInputs' }
  );
  config(
    'behaviorChannels',
    '行为通道',
    {
      mode: ['exclusive', 'shared'],
      stateId: 'ref',
      priority: 'number',
      interrupt: ['pause', 'cancel', 'wait', 'protect']
    },
    ['mode'],
    { stateId: 'states' }
  );
  config('behaviorTeams', '协作组', {
    shareTargets: 'boolean',
    sharePosition: 'boolean',
    shareAlert: 'boolean',
    shareTasks: 'boolean',
    confidence: 'number',
    ttl: 'seconds'
  });
  config('behaviorRandoms', '随机选择', {
    mode: ['uniform', 'weighted', 'bag', 'range'],
    repeat: 'boolean',
    cooldown: 'seconds',
    low: 'number',
    high: 'number',
    integer: 'boolean',
    expression: 'text'
  });
  const variables = ['set', 'increase', 'decrease', 'clear'];
  B.variableOps = variables;
  B.translators.push((k, r, resolve) => {
    if (k === 'behaviorOverrides' && r.plans)
      r.plans = r.plans.map((id) => resolve('behaviorPlans', id, 'plans'));
    if (k === 'behaviorInputs' && r.kind === 'capsule' && r.value) r.value = resolve('items', r.value, 'value');
  });
  B.integrity.push((s, maps, check) => {
    const d = s.behavior,
      own = B.owners(d),
      seen = new Set();
    for (const k of [...configKinds, 'behaviorInputs', 'behaviorNodes', 'behaviorSteps', 'transitions']) {
      for (const r of d[k]) {
        const p = own.plan(k, r);
        for (const [f, kind] of Object.entries(B.references[k])) {
          if (!r[f] || f === 'baseId' || kind === 'items' || kind === 'behaviorPlans') continue;
          if (configKinds.includes(kind) || configKinds.includes(k))
            check(own.plan(kind, maps[kind].get(r[f])) === p, B.labels[k] + ' 引用了其他方案的内容');
        }
        if (k === 'behaviorInputs' && r.kind === 'capsule' && r.value)
          check(maps.items.has(r.value), '行为参数指向不存在的胶囊');
        if (k === 'behaviorEventFields') {
          const key = JSON.stringify([r.eventId, r.name]);
          check(!seen.has(key), '同一事件的参数名不能重复');
          seen.add(key);
          if (r.value !== undefined) check(acceptsValue(r, r.value), '事件参数默认值类型不符');
        }
        if (k === 'behaviorConditions' && r.inputId && r.value !== undefined && r.operator === 'compare')
          check(acceptsValue(maps.behaviorInputs.get(r.inputId), r.value), '条件比较值类型不符');
        if (k === 'behaviorSteps' && r.targetStateId)
          check(maps.states.get(r.targetStateId).machineId === own.chart(k, r), '步骤的目标状态不属于当前图');
        for (const field of ['eventId', 'forceEventId', 'waitEventId'])
          if (r[field])
            check(
              maps.behaviorInputs.get(r[field])?.kind === 'event' &&
                maps.behaviorInputs.get(r[field])?.planId === p,
              '事件归属或类型不符'
            );
        if (k === 'behaviorTargets') {
          if (r.sources)
            check(
              r.sources.every((v) => ['sensed', 'memory', 'event', 'set', 'team'].includes(v)),
              '无效的候选来源'
            );
          if (r.weights) check(Object.values(r.weights).every(Number.isFinite), '目标评分的系数应为有限数值');
        }
      }
    }
    for (const a of d.behaviorOverrides)
      if (a.plans)
        for (const id of a.plans)
          check(
            d.behaviorBindings.some((b) => B.subjectKey(b) === B.subjectKey(a) && b.planId === id),
            '组合中的方案不属于此主体'
          );
    for (const a of d.behaviorConditions) {
      const path = new Set();
      let cur = a;
      while (cur) {
        check(!path.has(cur.id), '条件组层级不能循环');
        path.add(cur.id);
        cur = maps.behaviorConditions.get(cur.parentId);
      }
    }
  });
  B.cleanups.push((d, removed, gone, drop) => {
    const deleted = new Set(removed.behaviorConditions);
    for (const id of deleted) for (const r of d.behaviorConditions) if (r.parentId === id) deleted.add(r.id);
    for (const k of configKinds)
      drop(
        k,
        (r) =>
          gone('behaviorPlans', r.planId) ||
          (k === 'behaviorConditions' && deleted.has(r.id)) ||
          (k === 'behaviorEventFields' && gone('behaviorInputs', r.eventId))
      );
    for (const k of [...configKinds, 'behaviorSteps', 'transitions', 'behaviorNodes'])
      for (const r of d[k])
        for (const [f, target] of Object.entries(B.references[k])) {
          if (f !== 'baseId' && gone(target, r[f])) {
            delete r[f];
            if (k === 'behaviorSteps' || k === 'transitions' || k === 'behaviorNodes') r.draft = true;
          }
        }
    for (const a of d.behaviorOverrides)
      if (a.plans) a.plans = a.plans.filter((id) => !gone('behaviorPlans', id));
  });
  B.scopedRows.push(({ a, out, plans, scope, keys, inputs, wholePlan, all, machines }, phase) => {
    if (phase === 'before' && wholePlan && !all) {
      for (const id of plans) for (const a of aSteps(id)) if (a.runPlanId) plans.add(a.runPlanId);
      function aSteps(id) {
        const owner = B.owners(a);
        return a.behaviorSteps.filter((r) => owner.plan('behaviorSteps', r) === id);
      }
    }
    if (phase !== 'select') return;
    for (const k of configKinds) if (wholePlan) out[k] = a[k].filter((r) => all || plans.has(r.planId));
    if (!wholePlan) {
      const needed = new Map(configKinds.map((k) => [k, new Set()]));
      const put = (k, r) => {
        for (const [f, t] of Object.entries(B.references[k]))
          if (f !== 'baseId' && r[f]) {
            if (needed.has(t)) needed.get(t).add(r[f]);
            if (t === 'behaviorInputs') inputs.add(r[f]);
          }
      };
      for (const k of B.collections) for (const row of out[k]) put(k, row);
      const formulas = Object.values(out)
        .flat()
        .map((r) => r.expression || r.test || r.formula || r.weightExpr || '');
      for (const i of a.behaviorInputs)
        if (
          plans.has(i.planId) &&
          formulas.some((text) => text.includes('[' + i.name + ']') || text.includes('[' + i.id + ']'))
        )
          inputs.add(i.id);
      const available = Object.fromEntries(configKinds.map((k) => [k, B.byId(a[k])]));
      for (const id of needed.get('behaviorConditions')) {
        const row = available.behaviorConditions.get(id);
        if (row) put('behaviorConditions', row);
        for (const n of a.behaviorConditions) if (n.parentId === id) needed.get('behaviorConditions').add(n.id);
      }
      for (const k of configKinds) for (const r of a[k]) if (needed.get(k).has(r.id)) put(k, r);
      for (const k of configKinds) {
        for (const r of a[k]) {
          if (!needed.get(k).has(r.id) && !(k === 'behaviorEventFields' && inputs.has(r.eventId))) continue;
          const copy = { ...r };
          for (const key of ['checkStateId', 'stateId'])
            if (copy[key] && !out.states.some((n) => n.id === copy[key])) delete copy[key];
          out[k].push(copy);
          put(k, copy);
        }
      }
    }
  });
  B.logicKeys.push(
    'scope',
    'sharedKey',
    'attrKey',
    'topic',
    'unit',
    'interrupt',
    'ruleId',
    'completionId',
    'expression',
    'chance',
    'cooldown',
    'weightExpr',
    'randomId',
    'waitEventId',
    'targetStateId',
    'runPlanId',
    'targetRuleId',
    'senseId',
    'receiver',
    'recipient',
    'radius',
    'payload',
    'execution',
    'route',
    'destination',
    'speed',
    'distance',
    'survive',
    'operator',
    'high',
    'checkStateId',
    'groupId',
    'field',
    'rangeId',
    'targetCapsuleId',
    'tag',
    'targetState',
    'levelName',
    'gradual',
    'gain',
    'decay',
    'low',
    'enter',
    'leave',
    'thresholds',
    'ttl',
    'confidence',
    'loss',
    'omniscient',
    'sources',
    'strategy',
    'faction',
    'maxDistance',
    'limit',
    'weights',
    'hold',
    'margin',
    'untilInvalid',
    'pursue',
    'forceEventId',
    'shareTargets',
    'sharePosition',
    'shareAlert',
    'shareTasks',
    'repeat',
    'integer'
  );
  B.generation.push(
    'behaviorInputs.kind 可为 event、number、integer、flag、text、enum、time、point、direction、capsule、object、objects。scope 可为 parameter、attribute、shared、local、public。behaviorConditions 以 parentId 组织 all、any、not，ruleId 引用条件组。behaviorSenses、behaviorTargets、behaviorChannels、behaviorTeams、behaviorRandoms 与 behaviorEventFields 均写 planId 和 name。对象识别与已知位置分开，未配置全知时不能读取失去感知后的实时坐标。'
  );
});
