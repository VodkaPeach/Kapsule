'use strict';
(() => {
  const E = window.EC;
  const recordModes = {
    typical: '摘要和代表样本',
    summary: '仅摘要',
    specified: '指定样本',
    anomaly: '所有异常实验',
    full: '所有实验流水'
  };
  const caseKinds = { fixed: '确定性', seeded: '指定种子', statistical: '统计目标' };
  function sampleIds(text = '') {
    const ids = new Set();
    for (const word of text
      .trim()
      .split(/[,，\s]+/)
      .filter(Boolean)) {
      const id = Number(word);
      E.check(Number.isSafeInteger(id) && id > 0, '样本序号从 1 开始，用逗号分开');
      ids.add(id);
    }
    return ids;
  }
  const options = {
    rounds: 'count',
    seed: 'text',
    strategyId: '@ecStrategies',
    planId: '@ecPlans',
    manual: ['default', 'random', 'unverified']
  };
  function optionsValid(r, req) {
    req((r.rounds ?? 1) > 0 && (r.rounds ?? 1) <= 100000, '连续局数须为 1 到 100000');
  }
  function linked(r, m, q, req) {
    if (r.strategyId)
      req(m.ecStrategies.get(r.strategyId).targetModelId === q.targetModelId, '策略来自其他模型');
  }
  E.register(
    'ecBatches',
    '独立实验',
    'name scenarioId runs',
    {
      name: 'text',
      scenarioId: '@ecScenarios',
      runs: 'count',
      ...options,
      stockId: '@ecStocks',
      accountIds: '*ecStocks',
      store: Object.keys(recordModes),
      keepers: 'text',
      budgetTime: 'positive',
      budgetMB: 'positive',
      swingLimit: 'positive',
      inflationLimit: 'positive',
      lowStock: 'number',
      acceptedIds: '*ecRules',
      notes: 'text'
    },
    {
      checkRow(r, req) {
        optionsValid(r, req);
        req(r.runs > 0 && r.runs <= 100000, '独立实验次数须为 1 到 100000');
        if (r.store === 'specified') {
          const ids = sampleIds(r.keepers);
          req(ids.size && [...ids].every((k) => k <= r.runs), '请指定实验范围内的样本序号');
        }
        req(r.lowStock == null || r.stockId, '设置库存阈值时请选择观察库存');
      },
      checkLinks(r, m, req) {
        const q = m.ecScenarios.get(r.scenarioId);
        linked(r, m, q, req);
        for (const id of [r.stockId, ...(r.accountIds || [])].filter(Boolean))
          req(m.ecStocks.get(id).modelId === q.targetModelId, '库存不属于推演方案的模型');
        for (const id of r.acceptedIds || [])
          req(m.ecRules.get(id).modelId === q.targetModelId, '已知风险规则来自其他模型');
        req(
          new Set(r.accountIds?.map((id) => m.ecStocks.get(id).resourceId)).size <= 1,
          '收支统计范围只能包含同一种资源'
        );
      }
    }
  );
  E.register(
    'ecCases',
    '数值验证用例',
    'name batchId kind metric compare target',
    {
      name: 'text',
      batchId: '@ecBatches',
      kind: Object.keys(caseKinds),
      metric: Object.keys(E.metrics),
      compare: ['le', 'ge', 'eq'],
      target: 'number',
      tolerance: 'number',
      required: 'count',
      error: 'positive',
      confidence: ['90', '95', '99'],
      sample: 'count',
      ...options,
      notes: 'text'
    },
    {
      checkRow(r, req) {
        optionsValid(r, req);
        req((r.sample ?? 1) > 0, '样本序号从 1 开始');
        req((r.tolerance ?? 0) >= 0, '目标允许偏差不能为负');
        if (r.kind === 'statistical')
          req(r.required >= 1 && r.required <= 100000 && r.error > 0, '统计验证需要样本量和允许的估计误差');
        if (r.kind === 'seeded') req(r.seed?.trim(), '请填写用于重放的种子');
      },
      checkLinks(r, m, req) {
        linked(r, m, m.ecScenarios.get(m.ecBatches.get(r.batchId).scenarioId), req);
      }
    }
  );
  function caseSpec(batch, test) {
    if (!test) return { ...batch };
    E.check(test.batchId === batch.id, '用例与独立实验不匹配');
    const copy = { ...batch };
    for (const key of Object.keys(options)) if (test[key] !== undefined) copy[key] = test[key];
    const stat = test.kind === 'statistical';
    return {
      ...copy,
      name: test.name,
      firstSample: stat ? 1 : (test.sample ?? 1),
      runs: stat ? test.required : 1,
      store: stat ? 'typical' : 'full'
    };
  }
  E.batchGuide = () => [
    'ecBatches 填 name、scenarioId、runs。rounds 是每次实验的连续局数。stockId 为观察库存，accountIds 必须是同模型同一资源。store 可选 ' +
      Object.keys(recordModes).join('、') +
      '。只保留记录策略，不传本机进度。人工未决不能自动通过。',
    'ecCases 填 name、batchId、kind、metric、compare、target。kind 选 fixed、seeded、statistical。seeded 指定 seed、sample，statistical 还要 required 和 error，confidence 选字符串 90、95 或 99。compare 选 ge、le 或 eq。比例用 0 到 1 的小数。metric 可选 ' +
      Object.keys(E.metrics).join('、') +
      '。'
  ];
  Object.assign(E, { recordModes, caseKinds, caseSpec, sampleIds });
})();
