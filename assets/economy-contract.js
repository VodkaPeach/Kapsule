'use strict';
(() => {
  const E = window.EC,
    { check, clean } = E;
  function roundingText(r) {
    const position = { unit: '逐件', deal: '整笔', round: '每局', final: '最终结算' };
    const method = { floor: '向下取整', ceil: '向上取整' }[r.rounding] || E.rounding[r.rounding || 'none'];
    return (position[r.roundAt || 'deal'] || '') + method + (r.digits ? '，保留 ' + r.digits + ' 位' : '');
  }
  function receiptSteps(sc, run, readings, tolerance) {
    return run.events.slice(1).map((event) => {
      const rule = sc.m.ecRules.get(event.id),
        step = event.index;
      const roundAt = rule?.roundAt || 'deal',
        rounding = rule?.rounding || 'none',
        digits = rule?.digits ?? 0;
      const outputs = (event.requested || []).filter((a) => a.side === '收入');
      const receipts = (
        event.lines?.length
          ? event.lines
          : outputs.map((r) => ({ raw: r.raw, total: r.amount, unit: r.unit }))
      )
        .filter((r) => Number.isFinite(r.total))
        .map((line, i) => {
          const item = {
            ...line,
            roundAt: line.roundAt || roundAt,
            rounding: line.rounding || rounding,
            digits: line.digits ?? digits
          };
          if (item.later) item.total = item.raw;
          if (item.roundAt === 'unit' && item.units > 0) {
            item.unitRaw = clean(item.raw / item.units);
            item.unitRounded = clean(item.total / item.units);
          }
          const add = (name, key, expected) => {
            if (Number.isFinite(expected))
              readings.push({
                key: 'step.' + step + '.' + key + '.' + (i + 1),
                name: event.name + ' · ' + name,
                step,
                ruleId: rule?.id,
                unit: item.unit || '',
                expected,
                tolerance
              });
          };
          add('取整前', 'raw', item.raw);
          add(item.later ? '待结算' : '取整后', 'amount', item.total);
          return item;
        });
      const first = receipts[0];
      const uniform =
        first &&
        receipts.every(
          (a) => a.roundAt === first.roundAt && a.rounding === first.rounding && a.digits === first.digits
        );
      return {
        step,
        ruleId: rule?.id,
        name: event.name,
        seconds: event.time,
        status: event.status,
        reason: event.reason,
        ...(uniform ? { rounding: first.rounding, digits: first.digits, roundAt: first.roundAt } : {}),
        inputs: event.reads || [],
        receipts,
        changes: event.changes,
        draws: event.draws
      };
    });
  }
  function deliveryIssue(index, issue) {
    const row = index[issue.kind]?.get(issue.id);
    const name = row && E.display(index, issue.kind, row);
    return name && !issue.reason.includes(name) ? name + ' · ' + issue.reason : issue.reason;
  }
  function modelCase(ctx, model, tolerance) {
    const { project, opt } = ctx;
    const sc = E.scene(project, model.id, opt.planIdForReport);
    const seed = String(model.seed ?? '1'),
      run = E.simulate(sc, { seed });
    if (run.issues.length) throw Error(deliveryIssue(sc.m, run.issues[0]));
    const readings = [];
    const steps = receiptSteps(sc, run, readings, tolerance);
    const inputs = [];
    for (const stock of sc.stocks) {
      const unit = sc.stockUnit(stock);
      inputs.push({ id: stock.id, name: stock.name, initial: run.initial.get(stock.id), unit });
      const expected = run.balances.get(stock.id);
      if (Number.isFinite(expected))
        readings.push({
          key: 'stock.' + stock.id,
          stockId: stock.id,
          name: stock.name + ' · 期末',
          expected,
          unit,
          tolerance
        });
    }
    for (const [key, name] of [
      ['wallet', '期末钱包'],
      ['net', '净收益']
    ]) {
      const expected = run.last[key];
      if (Number.isFinite(expected)) readings.push({ key, name, expected, unit: run.unit, tolerance });
    }
    check(readings.length, '模型中没有可核对的读数');
    const random =
      run.state?.rngState?.length || run.events.some((a) => a.draws?.some((x) => Number.isFinite(x.roll)));
    return {
      id: 'model.' + model.id,
      modelId: model.id,
      planId: opt.planIdForReport,
      name: model.name,
      kind: random ? 'seeded' : 'fixed',
      ...(random ? { seed, sample: 1 } : {}),
      inputs,
      steps,
      readings
    };
  }
  function testCase(ctx, t, tolerance) {
    const { project, m } = ctx,
      batch = m.ecBatches.get(t.batchId);
    const spec = E.caseSpec(batch, t),
      q = m.ecScenarios.get(batch.scenarioId);
    const row = {
      id: 'case.' + t.id,
      caseId: t.id,
      modelId: q.targetModelId,
      kind: t.kind,
      name: t.name,
      inputs: E.publicDesign(spec),
      criterion: E.publicDesign(t)
    };
    if (t.kind === 'statistical') return row;
    const sample = E.experiments(project, spec).rows[0];
    check(sample.valid && Number.isFinite(sample[t.metric]), sample.reason || '用例没有有效读数');
    check(!(sample.random && t.kind === 'fixed'), '此用例有随机抽取，请指定种子');
    if (t.kind === 'seeded') Object.assign(row, { seed: String(spec.seed), sample: spec.firstSample });
    row.readings = [
      {
        key: t.metric,
        name: E.metrics[t.metric],
        expected: sample[t.metric],
        tolerance,
        unit: E.rateMetrics.includes(t.metric) ? '比例' : ''
      }
    ];
    row.designResult = E.verifyExperiment(t, [sample]).status;
    return row;
  }
  function engineCases(ctx, file) {
    const cases = [],
      tolerance = ctx.opt.tolerance ?? 1e-9;
    const add = (kind, row, make) => {
      try {
        cases.push(make(ctx, row, tolerance));
      } catch (e) {
        file.unverified.push({ kind, id: row.id, name: row.name, reason: e.message });
      }
    };
    for (const m of ctx.d.ecModels) add('ecModels', m, modelCase);
    for (const t of ctx.d.ecCases) add('ecCases', t, testCase);
    if (!cases.length) {
      const data = file.static || E.staticValues(ctx, E.runtimeValues(ctx), file.unverified);
      const readings = [];
      for (const [kind, list] of [
        ['definition', data.definitions],
        ['binding', data.bindings]
      ])
        for (const r of list)
          if (Number.isFinite(r.value))
            readings.push({
              key: kind + '.' + r.id,
              [kind + 'Id']: r.id,
              name: r.name,
              expected: r.value,
              unit: r.unit,
              tolerance
            });
      for (const c of data.curves)
        for (const i of new Set([0, Math.floor(c.samples.length / 2), c.samples.length - 1])) {
          const p = c.samples[i];
          if (p)
            readings.push({
              key: 'curve.' + c.id + '.' + i,
              curveId: c.id,
              name: c.name + ' · ' + p.x + c.inputUnit,
              input: p.x,
              expected: p.y,
              unit: c.unit,
              tolerance
            });
        }
      for (const t of data.tables)
        for (const i of new Set([0, t.rows.length - 1])) {
          const r = t.rows[i];
          r?.values.forEach((v, j) => {
            if (Number.isFinite(v))
              readings.push({
                key: 'cell.' + r.id + '.' + j,
                rowId: r.id,
                columnId: t.columns[j].id,
                name: t.name + ' · 第 ' + (i + 1) + ' 行 · ' + t.columns[j].name,
                expected: v,
                unit: t.columns[j].unit,
                tolerance
              });
          });
        }
      if (readings.length) cases.push({ id: 'static', name: '静态配置', kind: 'fixed', readings });
    }
    const revision = window.WorkspaceIO.fingerprint([
      file.source,
      file.engine,
      file.mode,
      file.config,
      file.capsules,
      file.contexts,
      file.modelId,
      file.planId,
      file.static,
      cases
    ]);
    return { revision, cases };
  }
  function engineTemplate(file) {
    check(file?.verification?.cases?.length, '请先生成含验证样例的引擎数据');
    const { revision, cases } = file.verification;
    return {
      type: 'kapsule-economy-results',
      version: 1,
      revision,
      cases: cases.map((c) => ({
        id: c.id,
        ...(c.kind === 'seeded' ? { seed: c.seed, sample: c.sample } : {}),
        ...(c.kind === 'statistical'
          ? { observations: [] }
          : { values: Object.fromEntries(c.readings.map((r) => [r.key, null])) })
      }))
    };
  }
  Object.assign(E, { roundingText, deliveryIssue, receiptSteps, engineCases, engineTemplate });
})();
