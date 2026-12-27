'use strict';
(() => {
  const E = window.EC,
    { check } = E;
  const studyModes = { grid: '全部组合', single: '逐个参数', sample: '区间抽样', solve: '目标求解' };
  const goalDirections = { ge: '不低于', le: '不高于', eq: '接近目标', max: '尽量高', min: '尽量低' };
  const studyMeasures = {
    mean: '平均值',
    p10: 'P10',
    p50: '中位数',
    p90: 'P90',
    p95: 'P95',
    min: '最低值',
    max: '最高值',
    lower: '95% 区间下界',
    upper: '95% 区间上界'
  };
  const keys = ['definitionId', 'bindingId', 'cellId', 'stockId', 'pointId'];
  const axisKey = (a) => keys.find((k) => a[k]);
  const targetOf = (a) => ({ [axisKey(a)]: a[axisKey(a)], field: a.field || 'value' });
  const axisName = (m, r) => E.display(m, E.targets[axisKey(r)], m[E.targets[axisKey(r)]].get(r[axisKey(r)]));
  const studyLimits = { runs: 100000, dims: 32 };
  const valueList = (text) => {
    const tokens = text
      .trim()
      .split(/[\s,，]+/)
      .filter(Boolean);
    check(
      tokens.length &&
        tokens.length <= studyLimits.runs &&
        tokens.every(
          (t) => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(t) && Number.isFinite(Number(t))
        ),
      '请用逗号分隔有限数值'
    );
    return [...new Set(tokens.map(Number))];
  };
  E.register(
    'ecStudies',
    '参数实验',
    'name mode',
    {
      name: 'text',
      mode: Object.keys(studyModes),
      batchId: '@ecBatches',
      planId: '@ecPlans',
      limit: 'count',
      seed: 'text',
      constraint: 'expr',
      budgetTime: 'positive',
      budgetMB: 'positive',
      notes: 'text'
    },
    {
      checkRow(a, req) {
        req((a.limit ?? 1) > 0 && (a.limit ?? 1) <= studyLimits.runs, '搜索次数须在 1 到 100000 之间');
        req(a.mode !== 'sample' || a.limit, '抽样时请指定组合数');
      }
    }
  );
  E.register(
    'ecAxes',
    '遍历参数',
    'studyId',
    {
      studyId: '@ecStudies',
      ...Object.fromEntries(keys.map((k) => [k, '@' + E.targets[k]])),
      field: [
        'value',
        'initial',
        'capacity',
        'minimum',
        'price',
        'at',
        'amount',
        'inX',
        'inY',
        'outX',
        'outY'
      ],
      values: 'text',
      lower: 'number',
      upper: 'number',
      step: 'positive',
      locked: 'bool'
    },
    {
      display: axisName,
      checkRow(a, req) {
        req(keys.filter((k) => a[k]).length === 1, '选择一个要调整的参数');
        req(E.targetFields[axisKey(a)].includes(a.field || 'value'), '参数与调整字段不匹配');
        if (a.locked) return;
        if (a.values != null) {
          req(a.lower == null && a.upper == null && a.step == null, '候选值与参数区间只能选一种');
          valueList(a.values);
        } else req(a.lower != null && a.upper != null && a.lower <= a.upper, '请填写有效的参数上下限');
      },
      checkLinks(a, m, req) {
        req(
          a.locked || a.values != null || a.step || m.ecStudies.get(a.studyId).mode === 'sample',
          '遍历区间需要步长'
        );
        const def = a.definitionId
          ? m.ecDefinitions.get(a.definitionId)
          : a.bindingId
            ? m.ecDefinitions.get(m.ecBindings.get(a.bindingId).definitionId)
            : null;
        if (def) req(E.numericTypes.has(def.type || 'number'), '可调参数需要数值类型');
        if (a.pointId)
          req(
            m.ecCurves.get(m.ecPoints.get(a.pointId).curveId).origin !== 'reference',
            '不能调整只读参考曲线'
          );
      }
    }
  );
  E.register(
    'ecGoals',
    '调优目标',
    'name studyId direction',
    {
      name: 'text',
      studyId: '@ecStudies',
      direction: Object.keys(goalDirections),
      target: 'number',
      tolerance: 'number',
      priority: 'count',
      weight: 'positive',
      metric: Object.keys(E.metrics),
      measure: Object.keys(studyMeasures),
      definitionId: '@ecDefinitions'
    },
    {
      checkRow(a, req) {
        req(!!a.metric !== !!a.definitionId, '请选择一个推演指标或数值定义');
        req(['min', 'max'].includes(a.direction) || Number.isFinite(a.target), '请填写目标值');
        req((a.tolerance ?? 0) >= 0 && (a.priority ?? 1) >= 1, '目标偏差不得为负，优先级从 1 开始');
      },
      checkLinks(a, m, req) {
        if (a.metric) req(m.ecStudies.get(a.studyId).batchId, '推演指标需要关联独立实验');
        if (a.definitionId)
          req(
            E.numericTypes.has(m.ecDefinitions.get(a.definitionId).type || 'number'),
            '调优目标需要数值类型'
          );
      }
    }
  );
  Object.assign(E.owners, { ecAxes: 'studyId', ecGoals: 'studyId' });
  E.checkDesign.push((s) => {
    const axes = new Map();
    for (const a of s.economy.ecAxes) {
      if (!axes.has(a.studyId)) axes.set(a.studyId, new Set());
      const keys = axes.get(a.studyId),
        id = E.identifier(targetOf(a));
      check(!keys.has(id), '同一个实验不能重复遍历同一参数');
      keys.add(id);
      check(keys.size <= studyLimits.dims, '单次最多遍历 ' + studyLimits.dims + ' 个参数');
    }
  });
  E.studyGuide = () => [
    'ecStudies 填 name、mode。mode 为 grid、single、sample 或 solve。可关联 batchId 和 planId，sample 要求 limit。constraint 是带单位的条件公式，预算填 budgetTime 秒和 budgetMB。只保存设计，不写入试算结果。',
    'ecAxes 填 studyId 以及一个可调整的 definitionId、bindingId、cellId、stockId 或 pointId。按目标填写 field，默认 value。values 用逗号分开，或填 lower、upper、step。locked 保留原值。',
    'ecGoals 填 name、studyId、direction，指定 definitionId 或推演指标 metric 二选一。ge、le、eq 需要 target，可附 tolerance。min、max 用于偏好，priority 从 1 开始，weight 为正数。'
  ];
  Object.assign(E, {
    studyModes,
    goalDirections,
    studyMeasures,
    studyLimits,
    axisKey,
    targetOf,
    axisName,
    valueList
  });
})();
