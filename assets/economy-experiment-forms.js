'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    F = E.forms,
    O = E.opFields,
    { esc } = K;
  const tests = { le: '不高于', ge: '不低于', eq: '等于' };
  const fmt = (n, d = 2) =>
    Number.isFinite(n) ? n.toLocaleString('zh-CN', { maximumFractionDigits: d }) : '—';
  const percent = (n, d = 2) => (Number.isFinite(n) ? fmt(100 * n, d) + '%' : '—');
  const display = (metric, n, unit = '') =>
    E.rateMetrics.includes(metric) ? percent(n) : fmt(n) + (unit && Number.isFinite(n) ? ' ' + unit : '');
  const labels = {
    interrupted: '经营中止率',
    risk: '确认死局率',
    exitSuccess: '末局撤离成功率',
    negative: '整段亏损率',
    goal: '目标达成率'
  };
  const testText = (q) =>
    ((q.kind === 'statistical' && labels[q.metric]) || E.metrics[q.metric]) +
    tests[q.compare] +
    display(q.metric, q.target) +
    (q.tolerance ? ' ± ' + display(q.metric, q.tolerance) : '');
  const statuses = { passed: '通过', failed: '未通过', unverified: '未验证' };
  const fieldNames = {
    runs: '独立实验次数',
    rounds: '每次最多几局',
    stockId: '观察库存',
    accountIds: '收支统计范围',
    budgetTime: '计算预算（秒）',
    budgetMB: '存储预算（MiB）',
    swingLimit: '单笔钱包变化达到',
    lowStock: '观察库存降至',
    inflationLimit: '平均每局净收益超过',
    acceptedIds: '已有设计意图的规则',
    notes: '备注',
    keepers: '样本序号（用逗号分开）',
    required: '至少需要多少个样本',
    error: '允许的估计误差',
    target: '目标值',
    tolerance: '目标允许偏差',
    sample: '样本序号',
    seed: '随机种子'
  };
  const options = {
    store: ['保留流水', E.recordModes, '默认摘要和代表样本'],
    manual: [
      '遇到人工判断时',
      { default: '采用各题默认回答', random: '按各题概率抽取', unverified: '标为未验证' },
      '沿用推演方案'
    ],
    kind: ['验证方式', E.caseKinds],
    metric: ['核对指标', E.metrics],
    confidence: ['置信水平', { 90: '90%', 95: '95%', 99: '99%' }, '默认 95%'],
    compare: ['判定条件', tests]
  };
  function editor(v, k, r) {
    const test = k === 'ecCases';
    const scenario = v.sc.m.ecScenarios.get(
      test ? v.sc.m.ecBatches.get(r.batchId)?.scenarioId : r.scenarioId
    );
    const modelId = scenario?.targetModelId || v.modelId;
    const f = (key) => {
      if (key === 'name') return B.field(key, '名称', r[key] || '', 'required autofocus');
      if (key === 'scenarioId' || key === 'batchId') {
        const a = key === 'scenarioId' ? v.d.ecScenarios : v.d.ecBatches;
        return B.choose(key, key === 'scenarioId' ? '推演方案' : '独立实验', B.pairs(a), r[key]);
      }
      if (options[key]) {
        const [title, names, blank] = options[key],
          pairs = Object.entries(names);
        return B.choose(key, title, blank ? F.blank(pairs, blank) : pairs, r[key] || '');
      }
      let html = O.field({ ...v, modelId }, k, r, key);
      const title = fieldNames[key];
      if (!title) return html;
      return html.replace(/^(<label[^>]*><span>|<details[^>]*><summary>)[^<]+/, (_, s) => s + esc(title));
    };
    const group = (keys) => keys.split(' ').map(f).join('');
    const more = (label, keys) =>
      F.details(
        label,
        group(keys),
        keys.split(' ').some((key) => r[key] != null && r[key] !== '' && r[key]?.length !== 0)
      );
    const tail = more('其他运行条件', 'rounds strategyId planId manual');
    return (
      '<div data-experiment-fields>' +
      f('name') +
      (test
        ? group('batchId kind') +
          (r.kind === 'statistical'
            ? group('required error confidence seed')
            : r.kind === 'seeded'
              ? group('seed sample')
              : '') +
          f('metric') +
          F.duo(f('compare'), f('target')) +
          f('tolerance') +
          F.note(
            E.rateMetrics.includes(r.metric)
              ? '比例按小数填写。例如 10% 填 0.1，误差 2 个百分点填 0.02。'
              : '目标与偏差采用指标的原单位。'
          ) +
          tail +
          f('notes')
        : group('scenarioId runs rounds strategyId seed') +
          more('数值方案和人工判断', 'planId manual') +
          more('观察与收支', 'stockId accountIds') +
          F.note('收支默认统计钱包。合计时选择同一种资源的库存。') +
          f('store') +
          (r.store === 'specified' ? f('keepers') : '') +
          more('计算与存储上限', 'budgetTime budgetMB') +
          more('预警与已知风险', 'lowStock swingLimit inflationLimit acceptedIds notes')) +
      '</div>'
    );
  }
  function formValues(v, form, k, old) {
    const r = { ...old };
    for (const el of form.querySelectorAll('input[type=checkbox]')) delete r[el.name];
    O.saveFields(v, form, r, k);
    if (k === 'ecCases') {
      if (r.kind !== 'statistical') for (const key of ['confidence', 'required', 'error']) delete r[key];
      if (r.kind !== 'seeded') delete r.sample;
      if (r.kind === 'fixed') delete r.seed;
    } else if (r.store !== 'specified') delete r.keepers;
    return r;
  }
  E.experimentUI = { fmt, percent, display, testText, statuses, editor, formValues };
})();
