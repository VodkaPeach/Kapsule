'use strict';
(() => {
  const E = window.EC;
  const metrics = {
    wallet: '期末钱包',
    profit: '累计净收益',
    income: '累计收入',
    expense: '累计支出',
    roi: '收益率',
    growth: '每局净收益',
    assets: '期末持有估值',
    loot: '各局新增估值峰值之和',
    seconds: '经过秒数',
    rounds: '完成局数',
    exitSuccess: '末局撤离成功',
    exitRate: '逐局撤离成功率',
    lossRate: '逐局亏损率',
    longestFailure: '最长连续撤离失败',
    negative: '整段亏损',
    risk: '已确认经济死局',
    interrupted: '无力继续或策略中止',
    balance: '观察库存期末',
    minimum: '观察库存最低值',
    peak: '观察库存峰值',
    overflow: '溢出量',
    shortfall: '缺口',
    consumed: '累计消耗',
    burn: '每局消耗',
    goal: '达成停止目标',
    goalRounds: '达标局数',
    goalSeconds: '达标秒数',
    goalCost: '达标支出'
  };
  const binaryMetrics = ['risk', 'negative', 'exitSuccess', 'interrupted', 'goal'];
  const rateMetrics = [...binaryMetrics, 'exitRate', 'lossRate', 'roi'];
  const metricUnit = (ctx, spec, metric) => {
    if (rateMetrics.includes(metric)) return '%';
    if (['balance', 'minimum', 'peak', 'overflow', 'shortfall', 'consumed', 'burn'].includes(metric))
      return spec.stockId ? ctx.sc.stockUnit(ctx.sc.m.ecStocks.get(spec.stockId)) : '';
    if (['seconds', 'goalSeconds'].includes(metric)) return '秒';
    if (['rounds', 'longestFailure', 'goalRounds'].includes(metric)) return '局';
    return ctx.sc.model.walletId ? ctx.sc.stockUnit(ctx.sc.m.ecStocks.get(ctx.sc.model.walletId)) : '';
  };
  function estimate(rows, metric, confidence = 95) {
    const values = [];
    for (const r of rows) if (r.valid && Number.isFinite(r[metric])) values.push(r[metric]);
    if (binaryMetrics.includes(metric))
      return E.proportion(
        values.reduce((n, a) => n + a, 0),
        values.length,
        confidence
      );
    return E.distribution(values, confidence);
  }
  function verifyExperiment(test, rows) {
    const { kind, metric, compare, target, tolerance = 0 } = test;
    const selected = kind === 'statistical' ? rows : rows.filter((r) => r.sample === (test.sample ?? 1));
    const proof = estimate(selected, metric, test.confidence || 95);
    const report = (status, reason) => ({ status, reason, proof });
    const unknown = (message) => report('unverified', message);
    if (!proof.count) return unknown('没有可核对的有效读数');
    if (kind === 'fixed' && selected.some((r) => r.random))
      return unknown('出现了随机抽取，请指定种子或使用统计目标');
    let low = proof.mean,
      high = proof.mean;
    if (kind === 'statistical') {
      if (proof.count < (test.required ?? 1))
        return unknown('需要 ' + test.required + ' 个有效读数，当前 ' + proof.count + ' 个');
      if (proof.count !== selected.length && !['goalRounds', 'goalSeconds', 'goalCost'].includes(metric))
        return unknown('有未完成实验或缺失读数');
      if (selected.some((a) => !a.valid)) return unknown('有未完成实验');
      if (proof.error == null || proof.error > (test.error ?? Infinity)) return unknown('估计误差仍过大');
      low = proof.lower;
      high = proof.upper;
    }
    const a = target - tolerance,
      b = target + tolerance;
    const pass = compare === 'eq' ? low >= a && high <= b : compare === 'le' ? high <= b : low >= a;
    const fail = compare === 'eq' ? high < a || low > b : compare === 'le' ? low > b : high < a;
    return pass
      ? report('passed', '满足预期')
      : fail
        ? report('failed', '超出预期范围')
        : unknown('区间跨过目标边界');
  }
  Object.assign(E, { metrics, binaryMetrics, rateMetrics, metricUnit, estimate, verifyExperiment });
})();
