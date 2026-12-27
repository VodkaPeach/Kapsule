'use strict';
(() => {
  const E = window.EC,
    { check } = E;
  const formatted = (v, unit = '') => {
    if (v == null) return '未验证';
    if (Array.isArray(v)) return v.join('～') + unit;
    return (
      (typeof v === 'number' ? v.toLocaleString('zh-CN', { maximumFractionDigits: 8 }) : String(v)) + unit
    );
  };
  const expression = (m, value) =>
    String(value ?? '').replace(/\[([a-zA-Z]+):([^\[\]\r\n]+)\]/g, (v, tag, id) => {
      const k = E.expressionRefs[tag],
        r = m[k]?.get(id);
      return r
        ? '[' + (tag === 'prev' ? '上行 · ' : tag === 'next' ? '下行 · ' : '') + E.display(m, k, r) + ']'
        : v;
    });
  const note = (r, opt) => (opt.includeNotes ? r.notes || r.description || '' : '');
  function playback(m, events) {
    return events.map((e) => ({
      name: e.name,
      step: e.position ?? e.index,
      round: e.round ?? 1,
      at: e.at ?? e.time,
      status: e.status,
      wallet: e.wallet,
      net: e.net,
      reason: e.reason,
      changes:
        e.changes?.map((a) => ({
          name: m.ecStocks.get(a.stockId)?.name || a.stockId,
          before: a.before,
          after: a.after,
          unit: m.ecResources.get(m.ecStocks.get(a.stockId)?.resourceId)?.unit || ''
        })) || []
    }));
  }
  function deliveryAnalysis(record, opt) {
    const { meta, payload, rows } = record,
      { design, spec, engine } = payload;
    const info = {
      name: meta.name,
      engine,
      state: meta.state,
      created: meta.created || meta.time,
      total: spec?.runs,
      done: rows?.length
    };
    if (meta.kind === 'checkpoint') {
      const result = E.campaign(design, payload.scenarioId, payload.options);
      check(
        result.last?.at === payload.at &&
          result.stop.kind === payload.stop.kind &&
          window.WorkspaceIO.canonical(result.stats) === window.WorkspaceIO.canonical(payload.stats),
        '推演进度与原记录不同，请核对原设计'
      );
      return {
        ...info,
        type: 'kapsule-economy-replay',
        version: 1,
        scenarioId: payload.scenarioId,
        index: payload.index,
        seed: result.seed,
        stats: result.stats,
        stop: result.stop,
        events: result.events
      };
    }
    check(rows?.length, '所选实验尚无可交付的样本');
    if (engine === 'studies') {
      const ctx = E.prepareStudy(design, spec.studyId),
        ids = E.sampleIds(opt.samples);
      const selected = rows.filter((r) => ids.has(r.sample));
      check(ids.size === selected.length, '选定组合不在该记录中');
      return { ...info, ...E.studyMaterial(ctx, rows, selected) };
    }
    if (engine === 'comparisons') {
      const { task, raw, options } = payload.attributes;
      const p = E.previewProposal(design, task, raw, options);
      const material = E.trialMaterial(E.trialEvidence(design, p, spec, rows));
      return { ...info, ...material };
    }
    const result = E.analysisMaterial(design, spec, rows, {
      samples: opt.samples,
      checks: opt.checks,
      detail: opt.detail
    });
    const metrics = {},
      charts = {},
      valid = rows.filter((r) => r.valid);
    for (const k of opt.metrics) {
      const proof = result.metrics[k] || E.estimate(rows, k);
      if (!proof.count) continue;
      metrics[k] = proof;
      charts[k] = E.histogram(valid, k, Math.max(4, Math.min(22, Math.round(Math.sqrt(proof.count)))));
    }
    const verdicts = design.economy.ecCases
      .filter((r) => r.batchId === spec.id)
      .map((test) => {
        const source = design.economy.ecBatches.find((r) => r.id === test.batchId);
        const same = E.caseSpec(source, test);
        const q = design.economy.ecScenarios.find((r) => r.id === source.scenarioId);
        same.strategyId ??= q.strategyId;
        same.planId ??= q.planId;
        same.seed ??= q.seed ?? design.economy.ecModels.find((r) => r.id === q.targetModelId)?.seed ?? '1';
        same.rounds ??= q.rounds ?? 1;
        if (
          ['scenarioId', 'strategyId', 'planId', 'seed', 'rounds', 'manual', 'stockId'].some(
            (k) => same[k] !== result.terms[k]
          )
        )
          return { name: test.name, status: 'unverified', reason: '实验条件与用例不同' };
        return { name: test.name, ...E.verifyExperiment(test, rows) };
      });
    return { ...info, ...result, metrics, charts, verdicts: opt.checks ? verdicts : [] };
  }
  function analysisBundle(records, opt) {
    check(records.length, '请选择要交付的实验或推演记录');
    return {
      type: 'kapsule-economy-analysis',
      version: 1,
      name: opt.name,
      results: records.map((r) => deliveryAnalysis(r, opt))
    };
  }
  function reportModel(ctx, model, book) {
    const { project, opt } = ctx,
      sc = E.scene(project, model.id, opt.planIdForReport),
      m = sc.m;
    const run = E.simulate(sc);
    const stocks = sc.stocks.map((r) => ({
      id: r.id,
      name: r.name,
      resource: E.display(m, 'ecResources', m.ecResources.get(r.resourceId)),
      initial: run.initial.get(r.id),
      ...(opt.examples && !run.issues.length ? { final: run.balances.get(r.id) } : {}),
      unit: sc.stockUnit(r),
      capacity: expression(m, r.capacity)
    }));
    const rules = sc.rules.map((r) => {
      const moves = E.flows(sc, r).map((q) => ({
        stockId: q.stockId,
        side: q.side,
        name: m.ecStocks.get(q.stockId)?.name,
        amount: expression(m, q.amount)
      }));
      const sources = r.offerId
        ? sc.d.ecPrices.filter((t) => t.offerId === r.offerId)
        : r.endingId
          ? sc.d.ecDisposals.filter((t) => t.endingId === r.endingId && t.method === 'sell')
          : [r];
      const methods = new Set(sources.filter((t) => t.rounding && t.rounding !== 'none').map(E.roundingText));
      return {
        id: r.id,
        name: r.name,
        kind: [E.operations[r.kind] || r.kind, ...methods].join(' · '),
        condition: expression(m, r.condition),
        external: r.external,
        enabled: r.enabled !== false,
        moves
      };
    });
    if (opt.examples)
      book.replays.push({
        name: model.name,
        modelId: model.id,
        seed: String(model.seed ?? '1'),
        unit: run.unit,
        events: playback(m, run.events)
      });
    const issues = run.issues.map((x) => E.deliveryIssue(m, x));
    return {
      id: model.id,
      name: model.name,
      notes: note(model, opt),
      stocks,
      rules,
      issues,
      unit: run.unit,
      ...(opt.examples && !issues.length
        ? { net: run.last.net, wallet: run.last.wallet, income: run.last.income, expense: run.last.expense }
        : {})
    };
  }
  function reportPlans(ctx) {
    const { project, d, m, opt } = ctx;
    const sources = [{ name: '基础设计' }, ...d.ecPlans];
    return sources.map((plan) => {
      const changes = plan.id
        ? E.planDiff(project, plan.id).map(({ r, name, key, current, conflict }) => {
            const a = m[E.targets[key]].get(r[key]);
            const unit =
              key === 'definitionId'
                ? E.unitName(a)
                : key === 'bindingId'
                  ? E.unitName(m.ecDefinitions.get(a.definitionId))
                  : key === 'stockId'
                    ? m.ecResources.get(a.resourceId)?.unit
                    : '';
            const value = (formula, raw, itemId) =>
              formula != null
                ? expression(m, formula)
                : itemId
                  ? m.items.get(itemId)?.title
                  : formatted(raw, unit);
            return {
              key: E.identifier(r),
              name,
              before: value(current.beforeFormula, current.beforeValue, current.beforeItemId),
              after: value(r.formula, r.value, r.itemId),
              conflict
            };
          })
        : [];
      const results = opt.examples
        ? d.ecModels.map((model) => {
            try {
              const run = E.simulate(E.scene(project, model.id, plan.id));
              if (run.issues.length) return { name: model.name, issue: E.deliveryIssue(m, run.issues[0]) };
              return { name: model.name, wallet: run.last.wallet, net: run.last.net, unit: run.unit };
            } catch (err) {
              return { name: model.name, issue: err.message };
            }
          })
        : [];
      return { id: plan.id, name: plan.name, notes: note(plan, opt), changes, results };
    });
  }
  function reportValues(ctx, book) {
    const { sc, context: c, opt } = ctx,
      grid = c.grid();
    for (const [k, items] of [
      ['ecDefinitions', sc.d.ecDefinitions],
      ['ecBindings', sc.d.ecBindings]
    ]) {
      for (const r of items) {
        let value, source, error;
        try {
          ({ value, source } = c.resolve(E.keyOf(k, r.id)));
        } catch (e) {
          error = e.message;
        }
        const def = k === 'ecDefinitions' ? r : sc.m.ecDefinitions.get(r.definitionId);
        book.definitions.push({
          id: r.id,
          name: E.display(sc.m, k, r),
          role: k === 'ecBindings' ? '胶囊属性' : E.roles[r.role] || '数值',
          type: E.types[def.type || 'number'],
          unit: E.unitName(def),
          value,
          source,
          formula: expression(sc.m, r.formula),
          error
        });
      }
    }
    for (const t of sc.d.ecTables) {
      const columns = grid.columns.get(t.id) || [],
        records = grid.rows.get(t.id) || [];
      const rows = records.map((r) => ({
        id: r.id,
        name: E.display(sc.m, 'ecRows', r),
        values: columns.map((col) => {
          const cell = grid.safe(r.id, col.id);
          return cell.error ? '未验证 · ' + cell.error : (cell.value ?? '');
        })
      }));
      book.tables.push({
        id: t.id,
        name: t.name,
        notes: note(t, opt),
        columns: columns.map((r) => ({
          name: r.name,
          unit: E.unitName(E.definition(sc.m, r)),
          formula: expression(sc.m, r.formula)
        })),
        rows
      });
    }
    for (const curve of sc.d.ecCurves) {
      const row = {
        id: curve.id,
        name: curve.name,
        inputUnit: curve.inputUnit || '',
        unit: curve.unit || '',
        formula: expression(sc.m, curve.formula)
      };
      try {
        Object.assign(row, c.curve().series(curve.id, opt.segments));
      } catch (e) {
        row.warnings = [e.message];
        row.samples = [];
      }
      book.curves.push(row);
    }
  }
  function deliveryReport(s, settings = {}, records = [], design) {
    if (E.historyOnly(settings)) {
      const opt = E.deliveryOptions(s, settings);
      return {
        name: opt.name,
        models: [],
        replays: [],
        tables: [],
        metrics: E.metrics,
        rates: E.rateMetrics,
        analysis: records.map((r) => deliveryAnalysis(r, opt))
      };
    }
    const ctx = E.deliveryContext(s, settings, design),
      { opt, d, m } = ctx;
    const book = {
      name: opt.name,
      plan: m.ecPlans.get(opt.planIdForReport)?.name || '基础设计',
      models: [],
      plans: [],
      tables: [],
      curves: [],
      replays: [],
      analysis: [],
      definitions: [],
      metrics: E.metrics,
      rates: E.rateMetrics
    };
    for (const r of d.ecModels) book.models.push(reportModel(ctx, r, book));
    reportValues(ctx, book);
    book.plans = reportPlans(ctx);
    for (const archive of records) {
      const report = deliveryAnalysis(archive, opt),
        local = E.byId(archive.payload.design);
      if (report.events) {
        book.replays.push({
          name: report.name,
          seed: report.seed,
          unit: report.stats.unit,
          index: report.index,
          events: playback(local, report.events)
        });
        delete report.events;
      }
      if (report.samples)
        for (const sample of report.samples)
          if (sample.events)
            book.replays.push({
              name: report.name + ' · 样本 ' + sample.sample,
              seed: sample.seed,
              unit: report.statement?.unit,
              events: playback(local, sample.events)
            });
      book.analysis.push(report);
    }
    return book;
  }
  Object.assign(E, {
    deliveryAnalysis,
    analysisBundle,
    deliveryReport,
    reportValue: formatted,
    reportExpression: expression
  });
})();
