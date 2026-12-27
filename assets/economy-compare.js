'use strict';
(() => {
  const E = window.EC,
    { check } = E;
  const fields = (r, allowed) =>
    check(
      r && typeof r === 'object' && !Array.isArray(r) && Object.keys(r).every((k) => allowed.includes(k)),
      '结果文件包含未知字段或格式错误'
    );
  const outcome = { passed: '一致', failed: '不一致', unverified: '未验证' };
  // Compare the decimal readings that made the JSON round trip. An epsilon scaled by the
  // wallet size would silently allow a larger absolute error on high-value inventories.
  function compareNumbers(actual, expected, tolerance) {
    if (actual === expected) return { delta: 0, match: true };
    const parts = [actual, expected, tolerance].map((n) => {
      const [base, exponent = '0'] = String(n).split('e');
      const [whole, fraction = ''] = base.split('.');
      return { mantissa: BigInt(whole + fraction), power: Number(exponent) - fraction.length };
    });
    const power = Math.min(...parts.map((r) => r.power));
    const [a, b, limit] = parts.map((r) => r.mantissa * 10n ** BigInt(r.power - power));
    const difference = a - b,
      exact = difference + 'e' + power;
    const delta = Number(exact);
    return {
      delta: Number.isFinite(delta) ? delta : exact,
      match: difference >= -limit && difference <= limit
    };
  }
  function statistical(row, test) {
    const metric = test.criterion.metric,
      values = row?.observations || [];
    if (row)
      check(
        Array.isArray(row.observations) && row.observations.length <= 100000 && values.every(Number.isFinite),
        '统计读数须为最多 100,000 项的数值列表'
      );
    if (E.binaryMetrics.includes(metric))
      check(
        values.every((n) => n === 0 || n === 1),
        '事件结果只能填 0 或 1'
      );
    if (['exitRate', 'lossRate'].includes(metric))
      check(
        values.every((n) => n >= 0 && n <= 1),
        '发生率须在 0 到 1 之间'
      );
    const { status, reason, proof } = E.verifyExperiment(
      test.criterion,
      values.map((value) => ({ valid: true, [metric]: value }))
    );
    const { target, tolerance = 0, compare } = test.criterion;
    return {
      name: test.name,
      caseId: test.caseId,
      modelId: test.modelId,
      id: test.id,
      key: metric,
      status,
      reason,
      proof,
      compare,
      tolerance,
      expected: target,
      actual: proof.count ? proof.mean : null,
      delta: proof.count ? E.clean(proof.mean - target) : null
    };
  }
  function compareDelivery(file, raw) {
    check(file?.type === 'kapsule-economy-engine' && file.verification, '请先生成含验证样例的引擎数据');
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw,
      { revision, cases } = file.verification;
    fields(data, ['type', 'version', 'revision', 'cases']);
    check(
      data.type === 'kapsule-economy-results' && data.version === 1 && Array.isArray(data.cases),
      '请选择开发端实际结果 JSON'
    );
    check(data.revision === revision, '交付批次不同，请核对所选设计、方案与验证条件');
    const tests = new Map(cases.map((c) => [c.id, c])),
      got = new Map();
    for (const row of data.cases) {
      const spec = tests.get(row?.id);
      check(spec, '当前交付未包含此验证样例 · ' + String(row?.id));
      check(!got.has(row.id), '验证样例重复 · ' + spec.name);
      fields(
        row,
        spec.kind === 'statistical'
          ? ['id', 'observations']
          : spec.kind === 'seeded'
            ? ['id', 'seed', 'sample', 'values']
            : ['id', 'values']
      );
      if (spec.kind === 'seeded' && (Object.hasOwn(row, 'seed') || Object.hasOwn(row, 'sample'))) {
        check(
          typeof row.seed === 'string' &&
            row.seed.length &&
            Number.isSafeInteger(row.sample) &&
            row.sample > 0,
          '种子应为文本，样本编号应为正整数'
        );
      }
      if (spec.kind !== 'statistical') {
        const keys = new Set(spec.readings.map((r) => r.key));
        check(
          row.values && typeof row.values === 'object' && !Array.isArray(row.values),
          '请提供数值对象 values'
        );
        for (const [k, v] of Object.entries(row.values)) {
          check(keys.has(k), spec.name + ' 中包含未知读数 · ' + k);
          check(v === null || Number.isFinite(v), spec.name + ' · ' + k + ' 只能填写数值或 null');
        }
      }
      got.set(row.id, row);
    }
    const rows = [];
    for (const c of cases) {
      const row = got.get(c.id);
      if (c.kind === 'statistical') {
        rows.push(statistical(row, c));
        continue;
      }
      const wrongSeed = c.kind === 'seeded' && row && (row.seed !== c.seed || row.sample !== c.sample);
      for (const r of c.readings) {
        const actual = row?.values[r.key] ?? null,
          measured = actual === null ? null : compareNumbers(actual, r.expected, r.tolerance);
        const delta = measured?.delta ?? null;
        let status = 'unverified',
          reason = '缺少实际读数';
        if (wrongSeed) reason = '种子或样本编号不一致';
        else if (actual !== null) {
          const { match } = measured;
          status = match ? 'passed' : 'failed';
          reason = match ? '在允许误差内' : '超出允许误差';
        }
        rows.push({
          ...r,
          name: c.name + ' · ' + r.name,
          id: c.id,
          caseId: c.caseId,
          modelId: c.modelId,
          status,
          actual,
          delta,
          reason
        });
      }
    }
    const report = { revision, rows, passed: 0, failed: 0, unverified: 0 };
    for (const r of rows) report[r.status]++;
    return report;
  }
  Object.assign(E, { compareDelivery, deliveryOutcomes: outcome });
})();
