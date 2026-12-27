'use strict';
(() => {
  const P = window.PG,
    { check, valid } = P;
  const graph = [
    'growthGraphs',
    'growthItems',
    'growthPaths',
    'growthConditions',
    'growthCosts',
    'growthEffects',
    'growthLimits',
    'growthTiers',
    'growthZones'
  ];
  const curve = ['growthCurves', 'growthTracks', 'growthRewards', 'growthShared', 'growthStats'];
  const tests = [
    'growthCases',
    'growthChecks',
    'growthPlans',
    'growthSteps',
    'growthProfiles',
    'growthSeeds'
  ];
  const settlement = [
    'growthSettlements',
    'growthRetentions',
    'growthRespecs',
    'growthRefunds',
    'growthResets',
    'growthOutcomes'
  ];
  const changes = [
    'amount',
    'value',
    'high',
    'overrides',
    'parameters',
    'rate',
    'base',
    'step',
    'exponent',
    'maxLevel',
    'min',
    'max',
    'points',
    'values',
    'formula',
    'priority',
    'params'
  ];
  const rules = [
    'kind',
    'mode',
    'operator',
    'compare',
    'key',
    'purpose',
    'targetId',
    'capsuleId',
    'parentId',
    'requirePathId',
    'limitIds',
    'curveId',
    'policy',
    'statOp',
    'duration',
    'retention',
    'custom',
    'ruleId',
    'stack',
    'upgrade',
    'continuous',
    'overflow',
    'overflowId',
    'breakpoint',
    'required',
    'source',
    'target',
    'outcome',
    'refund',
    'gate',
    'depend',
    'fee',
    'effectId',
    'scope',
    'convertId',
    'keepIds',
    'pathId',
    'profileId',
    'profileIds',
    'subjectId',
    'planId',
    'operation'
  ];
  const writing = ['name', 'description', 'notes', 'tags', 'markers'];
  const taskKinds = {
    xp: { name: '调整逐级经验', scope: 'growthTracks', edit: ['overrides'] },
    graph: { name: '生成成长图', scope: 'all', edit: [], create: graph },
    branch: {
      name: '扩展下游分支',
      scope: 'growthBranches',
      edit: [],
      create: graph.filter((k) => k !== 'growthGraphs')
    },
    upgrades: {
      name: '设计装备升级',
      scope: 'growthItems',
      edit: [...changes, ...rules],
      create: ['growthTiers', 'growthCosts', 'growthConditions', 'growthEffects', 'growthPaths']
    },
    curve: {
      name: '设计成长曲线',
      scope: 'growthCurves',
      edit: [...changes, 'kind', 'markers', 'segments', 'interpolation', 'round', 'precision', 'count'],
      create: ['growthCurves']
    },
    tune: { name: '调整数值', scope: 'growthItems', edit: changes },
    inspect: { name: '分析取得路线', scope: 'growthItems', edit: [] },
    fix: {
      name: '修复检查问题',
      scope: 'growthGraphs',
      edit: [...changes, ...rules, ...writing],
      create: graph.slice(1)
    },
    cases: { name: '生成验证用例', scope: 'growthGraphs', edit: [], create: tests },
    settlement: {
      name: '设计结算规则',
      scope: 'growthSettlements',
      edit: [...changes, ...rules],
      create: settlement
    },
    custom: {
      name: '自定义任务',
      scope: 'growthItems',
      edit: [...changes, ...rules, ...writing, 'x', 'y', 'zoneId'],
      create: [...graph, ...curve, ...tests, ...settlement]
    }
  };
  const taskFields = {
    amount: '数量',
    value: '目标值',
    overrides: '单级覆盖',
    parameters: '独立参数',
    base: '基础值',
    step: '步长或预期步骤',
    points: '关键点',
    markers: '解锁标记',
    values: '逐级数值',
    high: '上限',
    maxLevel: '等级上限',
    min: '下限',
    max: '最大值',
    formula: '公式',
    exponent: '指数',
    params: '公式参数',
    rate: '倍率',
    priority: '优先级',
    kind: '类型',
    mode: '方式',
    key: '判断项',
    operator: '条件组合',
    compare: '比较',
    purpose: '用途',
    targetId: '目标',
    capsuleId: '胶囊',
    parentId: '所属条件组',
    requirePathId: '领取前置',
    limitIds: '互斥组',
    curveId: '所用曲线',
    policy: '领取次数',
    statOp: '属性运算',
    duration: '持续时间',
    retention: '保留方式',
    custom: '单级自定义',
    ruleId: '所用规则',
    stack: '叠加方式',
    upgrade: '升级方式',
    continuous: '连续升级',
    overflow: '溢出处理',
    overflowId: '溢出资源',
    breakpoint: '关键等级',
    required: '必须可达',
    source: '来源',
    target: '结算对象',
    outcome: '结局',
    refund: '退款方式',
    gate: '限制',
    depend: '下游处理',
    fee: '费用',
    effectId: '指定效果',
    scope: '适用范围',
    convertId: '转换效果',
    keepIds: '保留项',
    pathId: '指定途径',
    profileId: '起点',
    profileIds: '起点列表',
    subjectId: '模拟对象',
    planId: '方案',
    operation: '操作',
    name: '名称',
    description: '说明',
    notes: '备注',
    tags: '标签',
    x: '横坐标',
    y: '纵坐标',
    zoneId: '所属分区',
    count: '等级数',
    interpolation: '插值',
    round: '取整',
    precision: '计算精度',
    segments: '分段',
    graphId: '所属成长图',
    itemId: '所属成长项',
    at: '指定等级',
    level: '等级',
    title: '胶囊名',
    attrs: '胶囊属性',
    updated: '更新时间'
  };
  const sharedKinds = ['items', 'groups', 'growthShared', 'growthStats', 'growthCurves'];
  function ownership(a, k, r) {
    const parents = [];
    while (r) {
      parents.push([k, r.id, r.at ?? null, r.level ?? null]);
      if (!P.owners[k]) break;
      const [field, kind] = P.owners[k];
      k = kind;
      r = a[k].get(r[field]);
    }
    return JSON.stringify(parents);
  }
  function authorTask(state, opt) {
    const X = window.WorkspaceIO;
    const kind = opt.kind,
      preset = Object.hasOwn(taskKinds, kind) && taskKinds[kind];
    check(preset && valid(opt.request), '请选择任务并填写具体要求');
    const source = state.exchange?.source || opt.source;
    check(valid(source), '请先保存当前工程的身份');
    const a = P.index(state);
    const scope = ['graph', 'xp'].includes(kind) ? preset.scope : opt.scope || preset.scope;
    const ids = opt.ids || [],
      from = opt.from,
      to = opt.to;
    if (kind === 'xp') {
      const t = a.growthTracks.get(ids[0]);
      check(ids.length === 1 && t?.mode === 'experience', '请选择按经验升级的等级体系');
      check(
        Number.isSafeInteger(from) &&
          Number.isSafeInteger(to) &&
          from > t.start &&
          to >= from &&
          (!t.max || to <= t.max),
        '请填写可升级的等级区间'
      );
    }
    const file = X.exportData(state, 'progression', { scope, ids, source });
    if (kind === 'graph')
      X.dependencies(file, X.rows(state), new Set(state.items.map((r) => r.id)), 'progression');
    const focus = scope === 'all' ? {} : P.focusRows(file);
    const rights = [],
      base = {},
      refs = {};
    const fields = [...new Set(opt.fields || preset.edit)],
      create = [...new Set(opt.create ?? (kind === 'custom' ? [] : preset.create || []))];
    check(
      fields.every((f) => preset.edit.includes(f)) && create.every((k) => preset.create?.includes(k)),
      '存在任务未开放的修改范围'
    );
    const context = {};
    for (const k of X.allowed.progression) {
      if (
        ['growthTemplates', 'growthVersions', 'growthReviews', 'growthRuns', 'growthPresets'].includes(k) ||
        !file[k]?.length
      )
        continue;
      refs[k] = file[k].map((r) => r.id);
      context[k] = file[k].map((r) => {
        const t = X.token(k, r.id);
        base[t] = X.baseOf(r, k);
        if (
          kind !== 'graph' &&
          (kind !== 'settlement' || settlement.includes(k)) &&
          (scope === 'all' || focus[k]?.has(r.id)) &&
          P.collections.includes(k) &&
          (!sharedKinds.includes(k) || scope === k || kind === 'custom') &&
          (kind !== 'xp' || k === 'growthTracks')
        ) {
          rights.push({ kind: k, id: r.id, fields, owner: ownership(a, k, r) });
        }
        return r;
      });
    }
    check(
      kind === 'inspect' || create.length || (rights.length && fields.length),
      '请选出允许修改的字段或允许添加的内容'
    );
    const record = {
      id: P.id(),
      name: preset.name,
      kind,
      source,
      scope,
      ids,
      request: opt.request.trim(),
      time: Date.now(),
      base,
      refs,
      rights,
      create,
      ...(kind === 'xp' ? { from, to } : {})
    };
    const response = {
      ...X.defaults,
      workspace: 'progression',
      scope: 'all',
      mode: 'delta',
      source,
      growthTaskId: record.id
    };
    if (kind === 'xp') {
      const r = a.growthTracks.get(ids[0]);
      response.growthEdits = [
        { kind: 'growthTracks', id: r.id, field: 'overrides', level: from, value: P.point(a, r, from).value }
      ];
    } else if (create.length) {
      response[create[0]] = [];
    } else if (rights.length) response[rights[0].kind] = [{ id: rights[0].id }];
    const lines = ['成长与解锁 · ' + record.name, record.request];
    if (kind === 'inspect') lines.push('只返回分析报告。列出前置、可选路线、成本与待确认条件，不修改设计。');
    else {
      lines.push(
        '仅返回一个工作区 JSON 增量对象。保持 source 和 growthTaskId。省略未改的对象与字段。不返回基准、删除、布局或共享胶囊。新增对象使用新的唯一 id，引用使用下面的稳定标识。',
        '允许修改（其余上下文只读）\n' +
          JSON.stringify(
            rights.filter((r) => r.fields.length).map(({ kind, id, fields }) => ({ kind, id, fields }))
          ),
        '允许新增的集合\n' + JSON.stringify(create)
      );
      if (kind === 'xp')
        lines.push(
          '只用 growthEdits 修改 ' +
            from +
            '–' +
            to +
            ' 级（含两端）的所需经验。每级一条 overrides，value 为正数。保留其他等级、奖励和共享曲线。'
        );
      else lines.push(P.aiRules);
      lines.push('返回结构示意，示意值不代表建议值\n' + JSON.stringify(response));
    }
    if (kind === 'fix')
      lines.push(
        '当前检查\n' +
          JSON.stringify(
            P.auditGrowth(a)
              .rows.filter((r) => r.ids.some((id) => focus.growthItems?.has(id)))
              .map(({ reason, basis, ids }) => ({ reason, basis, ids }))
          )
      );
    lines.push('当前设计与依赖\n' + JSON.stringify(context));
    return { record, response, text: lines.join('\n\n') };
  }
  function checkTask(state, d, opt) {
    const t = opt.growthTask;
    check(
      t &&
        t.id === d.growthTaskId &&
        t.source === d.source &&
        t.source === (state.exchange?.source || opt.source) &&
        d.workspace === 'progression' &&
        d.mode === 'delta',
      '请从当前工程的「AI 任务」选择原任务，核对标识和来源'
    );
    check(t.kind !== 'inspect', '分析任务只接收报告');
    check(
      !opt.copy &&
        !Object.keys(opt.matches || {}).length &&
        (!opt.mode || opt.mode === 'merge') &&
        opt.layout !== 'reset',
      '任务回传不能替换、重新排布或更换对应'
    );
    check(!d.growthScope, '任务回传的修改范围由原任务指定');
    d.baseline = structuredClone(t.base);
  }
  function permissions(a, task, d) {
    const X = window.WorkspaceIO;
    const rights = new Map(task.rights.map((r) => [X.token(r.kind, r.id), r]));
    const born = new Set();
    for (const k of task.create) for (const row of d[k]) if (!a[k].has(row.id)) born.add(X.token(k, row.id));
    return function (k, r, prev, f, n, action) {
      const grant = rights.get(X.token(k, r.id));
      if (action === 'remove') return '删除未获授权';
      if (action === 'add') {
        if (
          k === 'growthCases' &&
          r.graphId &&
          task.scope === 'growthGraphs' &&
          !task.ids.includes(r.graphId)
        )
          return '用例不在指定成长图';
        if (!born.has(X.token(k, r.id))) return '不允许新增' + P.labels[k];
        if (P.owners[k]) {
          const [field, pk] = P.owners[k];
          const parent = X.token(pk, r[field]);
          if (
            !born.has(parent) &&
            !rights.has(parent) &&
            !(
              pk === 'growthGraphs' &&
              task.kind === 'branch' &&
              task.ids.some((id) => a.growthItems.get(id)?.graphId === r[field])
            )
          )
            return '新增内容不在指定范围';
        }
        return '';
      }
      if (!grant || !prev || prev.id !== r.id)
        return sharedKinds.includes(k) ? '共享定义只读' : '对象不在任务范围';
      if (grant.owner !== ownership(a, k, prev)) return '所属对象或级别已变化';
      if (!grant.fields.includes(f)) return '字段未获授权';
      if (
        task.kind === 'xp' &&
        (f !== 'overrides' || !Number.isSafeInteger(n) || n < task.from || n > task.to)
      )
        return '仅可调整 ' + task.from + '–' + task.to + ' 级经验';
      return '';
    };
  }
  Object.assign(P, { taskKinds, taskFields, sharedKinds, authorTask, checkTask, permissions });
})();
