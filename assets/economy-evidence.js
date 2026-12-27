'use strict';
(() => {
  const E = window.EC,
    { check } = E;
  const proofs = new WeakMap();
  function decisionKey(s, p) {
    const map = E.byId(p.candidate);
    return window.WorkspaceIO.canonical({
      task: p.task.id,
      revision: p.task.revision,
      policy: p.task.policy,
      basis: p.basis,
      choices: p.chosen.map((a) => [a.key, a.value]),
      candidate: p.local.map(({ k, id }) => map[k].get(id)),
      decisions: p.options.decisions,
      source: p.source,
      analysis: p.analysis
    });
  }
  function trialSide(s, task, spec, rows, side, local = []) {
    const m = E.byId(s),
      study = m.ecStudies.get(task.studyId);
    const batch = spec.groups[0]?.spec;
    const scenario = m.ecScenarios.get(batch?.scenarioId);
    const sc = E.scene(s, scenario?.targetModelId, study?.planId ?? batch?.planId, true);
    const series = (g) => rows.slice(g.from, g.from + g.spec.runs).map((a) => a[side]);
    const main = batch ? series(spec.groups[0]) : [];
    const metrics = {};
    for (const k of Object.keys(E.metrics)) {
      const d = E.estimate(main, k);
      if (d.count) metrics[k] = d;
    }
    const cases = spec.groups
      .slice(1)
      .map((g) => ({ id: g.test.id, name: g.test.name, ...E.verifyExperiment(g.test, series(g)) }));
    const goals = (task.design.ecGoals || [])
      .filter((g) => g.studyId === task.studyId)
      .map((g) => {
        try {
          const k = g.measure || 'mean';
          const value = g.metric
            ? ['mean', 'lower', 'upper'].includes(k)
              ? metrics[g.metric]?.[k]
              : E.distribution(main.map((r) => r[g.metric]))[k]
            : E.context(sc).resolve('def:' + g.definitionId).value;
          const score = E.goalScore(g, value);
          return { id: g.id, name: g.name, ...score, status: score.met ? 'passed' : 'failed' };
        } catch (e) {
          return { id: g.id, name: g.name, status: 'unverified', reason: e.message };
        }
      });
    const summary = E.experimentSummary(main);
    const errors = [];
    const selected = new Set();
    for (const k of E.collections) for (const row of task.design[k] || []) selected.add(E.token(k, row.id));
    for (const a of local) selected.add(E.token(a.k, a.id));
    const visible = (k, id) => selected.has(E.token(k, id));
    const tables = new Set(),
      curves = new Set();
    for (const k of ['ecRows', 'ecCells', 'ecTables', 'ecColumns', 'ecQueries', 'ecCurves', 'ecPoints']) {
      for (const r of s.economy[k]) {
        if (!visible(k, r.id)) continue;
        const t = k === 'ecTables' ? r.id : r.tableId || m.ecRows.get(r.rowId)?.tableId;
        const c = k === 'ecCurves' ? r.id : r.curveId;
        if (t) tables.add(t);
        if (c) curves.add(c);
      }
    }
    if (tables.size || curves.size) {
      const d = {
        ...sc.d,
        ecTables: sc.d.ecTables.filter((a) => tables.has(a.id)),
        ecQueries: sc.d.ecQueries.filter((a) => tables.has(a.tableId)),
        ecCurves: sc.d.ecCurves.filter((a) => curves.has(a.id))
      };
      for (const issue of E.auditTables({ ...sc, d }, 1000).issues) errors.push(issue);
    }
    for (const [key, v] of E.inspect(sc))
      if (v.error) {
        const item = sc.entries.get(key);
        if (!item || !visible(item.k, item.row.id)) continue;
        if (
          item.k === 'ecDefinitions' &&
          item.row.role === 'attribute' &&
          item.row.value == null &&
          !item.row.formula
        )
          continue;
        errors.push({ key, message: v.name + ' · ' + v.error });
      }
    return { metrics, cases, goals, summary, errors };
  }
  const reading = (r) => (!!r && Number.isFinite(r.mean) ? r.mean : null);
  function trialEvidence(s, p, spec, rows) {
    check(p.allowed && p.candidate, '请先排除越界变更并解决冲突');
    check(p.basis === E.taskBasis(E.taskContext(s, p.task.origin)), '本地输入已变化，请重新预览并重验');
    check(rows.length === spec.runs && rows.every((a, i) => a.sample === i + 1), '对照实验未完成');
    const { candidate, task } = p;
    const before = trialSide(s, task, spec, rows, 'before'),
      after = trialSide(candidate, task, spec, rows, 'after', p.local);
    const checks = [...after.goals, ...after.cases];
    const status =
      after.errors.length || after.summary.incomplete || checks.some((a) => a.status === 'unverified')
        ? 'unverified'
        : checks.some((a) => a.status === 'failed')
          ? 'failed'
          : checks.length
            ? 'passed'
            : 'measured';
    const diffs = {};
    for (const k of Object.keys(E.metrics)) {
      const a = reading(before.metrics[k]),
        b = reading(after.metrics[k]);
      if (a != null && b != null) diffs[k] = E.clean(b - a);
    }
    const batch = spec.groups[0]?.spec;
    let compare = {},
      formulas;
    if (batch) {
      const row = rows
        .slice(0, batch.runs)
        .find(
          (r) =>
            r.before.profit !== r.after.profit ||
            r.before.stop !== r.after.stop ||
            r.before.balance !== r.after.balance
        );
      compare = E.compareExperiments({ s, batch }, { s: candidate, batch }, row?.before.sample ?? 1);
      const scene = (project) =>
        E.prepareExperiment(project, batch.scenarioId, E.experimentOptions(batch)).sc;
      formulas = E.formulaDiff(scene(s), scene(candidate));
    } else formulas = E.formulaDiff(E.scene(s, null, null, true), E.scene(candidate, null, null, true));
    const result = {
      origin: 'local',
      taskId: task.id,
      revision: task.revision,
      at: Date.now(),
      status,
      source: p.source,
      analysis: p.analysis,
      changes: p.chosen.map(({ k, id, field, action, value, current }) => ({
        k,
        id,
        field,
        action,
        value,
        current
      })),
      inputs: p.changes,
      spec,
      before,
      after,
      formulas,
      diffs,
      first: compare.first,
      sample: compare.sample
    };
    proofs.set(result, { status, key: decisionKey(s, p) });
    return result;
  }
  function trialProposal(s, p) {
    check(p.allowed && p.candidate, '请先排除越界变更并解决冲突');
    const spec = E.trialSpec(s, p.task),
      rows = [];
    for (const a of E.comparisonSeries({ design: s, spec, attributes: { candidate: p.candidate } }))
      if (a) rows.push(a);
    return trialEvidence(s, p, spec, rows);
  }
  function applyProposal(s, p, evidence, { acknowledge = false } = {}) {
    const local = proofs.get(evidence);
    check(local, '需要在当前页面进行本地试算');
    const latest = E.previewProposal(s, p.task, p.raw, p.options);
    check(
      latest.allowed && local.key === decisionKey(s, latest),
      '设计、任务权限或候选内容已变化，请重新试算'
    );
    check(
      !['failed', 'unverified'].includes(local.status) || acknowledge,
      '仍有未通过或未验证的项目，请先核对差异'
    );
    latest.candidate.snapshots[0].name = '采纳前 · ' + p.task.origin.name;
    return latest.candidate;
  }
  Object.assign(E, { trialSide, trialEvidence, trialProposal, applyProposal });
})();
