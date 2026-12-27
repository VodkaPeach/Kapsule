'use strict';
(() => {
  const B = window.SB;
  const evidenceKey = (k, id, side = '') => JSON.stringify([k, id, side]);
  function exercised(sim) {
    const hit = new Set();
    const add = (k, id, side) => {
      if (id) hit.add(evidenceKey(k, id, side));
    };
    for (const a of sim.log) {
      const e = a.kind === 'nested' ? a.entry : a;
      if (!e) continue;
      switch (e.kind) {
        case 'enter':
          add('states', e.state);
          break;
        case 'transition':
          add('transitions', e.edge);
          break;
        case 'nodeStart':
          add('behaviorNodes', e.nodeId);
          break;
        case 'step':
          if (!e.skipped) add('behaviorSteps', e.stepId);
          break;
        case 'call':
          add('machines', e.machineId);
          break;
        case 'interrupt':
          if (e.interrupted) add('branch', 'interrupt');
          break;
        case 'stop':
          add('branch', 'stop');
          break;
        case 'timer':
          if (e.edge) add('branch', 'timeout');
          break;
        case 'rules':
          for (const id of e.decision.hits || []) add('behaviorRows', id);
          break;
        case 'condition':
          if (typeof e.ok === 'boolean') add('transitions', e.edge, String(e.ok));
          for (const r of e.evidence || [])
            if (typeof r.value === 'boolean') add('behaviorConditions', r.id, String(r.value));
      }
    }
    return [...hit];
  }
  function coverage(d, report, planId) {
    const byKey = new Map(),
      items = [],
      nodes = new Map();
    for (const a of report.samples || []) {
      for (const key of a.covered || []) {
        if (!byKey.has(key)) byKey.set(key, new Set());
        byKey.get(key).add(a.caseId);
      }
    }
    const add = (k, id, name, machineId, side = '', unreachable = false) => {
      const key = evidenceKey(k, id, side),
        cases = [...(byKey.get(key) || [])];
      const status = cases.length ? 'covered' : unreachable ? 'unreachable' : 'uncovered';
      const r = { k, id, key, machineId, side, name, status, cases };
      items.push(r);
      if (!side) nodes.set(key, r);
    };
    for (const m of d.machines) {
      if (planId && m.planId !== planId) continue;
      if (m.id !== B.find(d.behaviorPlans, m.planId)?.mainId && B.chartType(m) !== 'sequence')
        add('machines', m.id, '调用 · ' + m.name, m.id);
      if (B.chartType(m) === 'state') {
        const sc = B.scene(d, m.id);
        const reached = new Set(m.initialId ? [m.initialId] : []);
        for (const a of d.states) if (a.linkId === m.id && a.child && a.entryId) reached.add(a.entryId);
        for (const id of reached)
          if (!sc.stateMap.get(id)?.final) for (const edge of sc.outgoing.get(id) || []) reached.add(edge.to);
        for (const r of B.rows(d, 'states', m.id))
          add('states', r.id, r.name, m.id, '', !!m.initialId && !reached.has(r.id));
        for (const r of B.rows(d, 'transitions', m.id)) {
          const title = sc.stateMap.get(r.from)?.name + ' → ' + sc.stateMap.get(r.to)?.name;
          const unreachable = !!m.initialId && (!reached.has(r.from) || sc.stateMap.get(r.from)?.final);
          add('transitions', r.id, title, m.id, '', unreachable);
          if (r.condition && r.condition !== 'always')
            for (const side of ['true', 'false'])
              add(
                'transitions',
                r.id,
                title + ' · ' + (side === 'true' ? '成立' : '不成立'),
                m.id,
                side,
                unreachable
              );
        }
      }
      for (const k of ['behaviorNodes', 'behaviorRows'])
        for (const a of B.rows(d, k, m.id)) add(k, a.id, a.name, m.id);
    }
    for (const a of d.behaviorConditions)
      if (!planId || a.planId === planId)
        for (const side of ['true', 'false'])
          add('behaviorConditions', a.id, a.name + ' · ' + (side === 'true' ? '成立' : '不成立'), '', side);
    for (const [id, label] of [
      ['stop', '异常暂停'],
      ['timeout', '状态超时'],
      ['interrupt', '中断']
    ])
      add('branch', id, label);
    const counts = { covered: 0, unreachable: 0, uncovered: 0 };
    for (const a of items) counts[a.status]++;
    return { items, counts, get: (k, id) => nodes.get(evidenceKey(k, id)) };
  }
  function metrics(sim, ctx) {
    const { actorId, planId, trackId } = ctx;
    const o = sim.actor(actorId),
      r = sim.run(o, planId);
    const events = sim.log.filter((e) => e.actor === o.id && e.plan === planId);
    const main = events.filter((e) => e.kind === 'enter' && e.machineId === r?.main);
    const initial = main[0]?.state;
    const moved = main.findIndex((e) => e.state !== initial);
    const returned = moved < 0 ? undefined : main.slice(moved).some((e) => e.state === initial);
    const branches = new Map();
    let start,
      total = 0;
    for (const e of events) {
      if (e.kind === 'transition') branches.set(e.edge, 1 + (branches.get(e.edge) || 0));
      if (trackId && e.state === trackId && e.kind === 'enter') start = e.time;
      if (trackId && e.state === trackId && e.kind === 'exit' && start != null) {
        total += e.time - start;
        start = undefined;
      }
    }
    if (start != null) total += sim.q.time - start;
    return {
      detected: events.some((e) => e.kind === 'target' && e.value),
      tracked: trackId ? B.seconds(total) : undefined,
      returned,
      branches: [...branches],
      errors: sim.log.filter((e) => e.kind === 'stop').length
    };
  }
  const fraction = (n, d) => (d ? B.seconds(n / d) : null);
  function stats(samples) {
    const counts = { pass: 0, fail: 0, pending: 0, unverified: 0 },
      branches = new Map(),
      reasons = new Map();
    let detected = 0,
      tracked = 0,
      tracks = 0,
      returned = 0,
      moved = 0,
      errors = 0,
      executed = 0,
      response = 0,
      answers = 0;
    for (const row of samples) {
      counts[row.status]++;
      for (const v of row.results) {
        if (v.status !== 'pass') reasons.set(v.reason, (reasons.get(v.reason) || 0) + 1);
        for (const seconds of v.intervals || []) {
          response += seconds;
          answers++;
        }
      }
      const m = row.metrics;
      if (!m) continue;
      executed++;
      errors += m.errors;
      if (m.detected) detected++;
      if (m.returned !== undefined) {
        moved++;
        if (m.returned) returned++;
      }
      if (m.tracked !== undefined) {
        tracks++;
        tracked += m.tracked;
      }
      for (const [key, n] of m.branches) branches.set(key, (branches.get(key) || 0) + n);
    }
    return {
      size: samples.length,
      executed,
      ...counts,
      errors,
      detected,
      discovery: fraction(detected, executed),
      answers,
      response: fraction(response, answers),
      tracks,
      tracking: fraction(tracked, tracks),
      returned,
      moved,
      returnRate: fraction(returned, moved),
      branches: [...branches],
      reasons: [...reasons]
    };
  }
  function matrix(exp) {
    const options = (a) => (a?.length ? a : [undefined]);
    const params = [...(exp.dimensions || [])];
    if (exp.inputId) {
      if (!exp.values?.length) throw Error('请指定实验参数的取值');
      params.unshift({ inputId: exp.inputId, values: exp.values });
    }
    const axes = [
      exp.caseIds,
      options(exp.seeds),
      options(exp.plans),
      options(exp.profiles),
      ...params.map((p) => p.values)
    ];
    const n = exp.repeats ?? 1;
    const total = axes.reduce((a, b) => a * b.length, n);
    if (!Number.isSafeInteger(total) || !total || !Number.isSafeInteger(n) || n < 1)
      throw Error('请检查用例、参数和重复次数');
    return {
      total,
      at(index) {
        const repeat = (index % n) + 1;
        let i = Math.floor(index / n);
        const [caseId, seed, planId, profile, ...values] = axes.map((axis) => {
          const value = axis[i % axis.length];
          i = Math.floor(i / axis.length);
          return value;
        });
        return {
          caseId,
          actorId: exp.actorId,
          planId,
          ...(profile ? { profile } : {}),
          trackId: exp.trackId,
          repeat,
          seed,
          params: values.map((value, j) => ({ inputId: params[j].inputId, value }))
        };
      }
    };
  }
  class Experiment {
    constructor(s, exp, retry) {
      this.config = structuredClone(exp);
      this.samples = [];
      this.data = B.blueprint(s, exp.planId);
      this.s = B.historyState(this.data);
      this.grid = retry ? { total: retry.length, at: (i) => retry[i].variation } : matrix(this.config);
      this.total = this.grid.total;
      this.status = this.total ? 'running' : 'complete';
    }
    pause() {
      if (this.status === 'running') this.status = 'paused';
    }
    resume() {
      if (this.status === 'paused') this.status = 'running';
    }
    cancel() {
      if (!['cancelled', 'complete'].includes(this.status)) {
        this.status = 'cancelled';
        this.task = null;
      }
    }
    step(budget = 600) {
      if (this.status !== 'running') return;
      const n = this.samples.length;
      if (!this.task) {
        const opt = this.grid.at(n);
        this.task = new B.CaseRun(this.s, opt.caseId, opt);
      }
      const row = this.task.run(budget);
      if (!row) return;
      const { sim, ctx } = this.task;
      if (sim && ctx) {
        row.covered = exercised(sim);
        row.metrics = B.plain(metrics(sim, ctx));
      }
      this.samples.push(row);
      this.task = null;
      if (this.samples.length === this.total) this.status = 'complete';
      return row;
    }
    report() {
      return B.plain({
        samples: this.samples,
        total: this.total,
        status: this.status,
        stats: stats(this.samples),
        config: this.config
      });
    }
    failures(s = this.s) {
      const failed = this.samples.filter((r) => r.status === 'fail');
      if (!failed.length) throw Error('没有未通过的样本');
      return new Experiment(s, this.config, failed);
    }
    save(s, name, notes = '') {
      if (this.status === 'running' || this.status === 'paused') throw Error('请先结束实验');
      const d = s.behavior,
        exp = this.config;
      const owner = B.find(d.behaviorExperiments, exp.id);
      const single = exp.caseIds.length === 1 ? B.find(d.behaviorCases, exp.caseIds[0]) : undefined;
      return B.append(d.behaviorResults, {
        name,
        notes,
        planId: exp.planId,
        created: Date.now(),
        ...(owner ? { experimentId: owner.id } : {}),
        ...(single ? { caseId: single.id } : {}),
        data: structuredClone(this.data),
        report: this.report()
      });
    }
  }
  function retryArchived(s, record) {
    const id = B.identityOf(record),
      report = record.report;
    const config = B.translate('behaviorExperiments', structuredClone(report.config), id);
    if (!B.find(s.behavior.behaviorPlans, config.planId)) throw Error('请先导入记录对应的方案与用例');
    const retry = report.samples
      .filter((a) => a.status === 'fail')
      .map((a) => {
        const variation = structuredClone(a.variation);
        for (const [k, t] of Object.entries({
          actorId: 'behaviorObjects',
          planId: 'behaviorPlans',
          caseId: 'behaviorCases',
          trackId: 'states',
          inputId: 'behaviorInputs'
        }))
          if (variation[k]) variation[k] = id(t, variation[k]);
        if (variation.profile) B.translate('behaviorExperiments', { profiles: [variation.profile] }, id);
        for (const p of variation.params || []) p.inputId = id('behaviorInputs', p.inputId);
        return { variation };
      });
    return new Experiment(s, config, retry);
  }
  function assess(report, index, id, status, reason) {
    if (!['pass', 'fail'].includes(status) || !reason.trim()) throw Error('请填写人工验收依据');
    const row = report.samples[index],
      v = B.find(row.results, id);
    if (v?.status !== 'pending' || v.kind !== 'manual') throw Error('请在推演中回答待定的判断');
    v.status = status;
    v.reason = '人工验收 · ' + reason.trim();
    v.reviewed = true;
    row.status = B.statusOf(row.results);
    row.first = row.results.filter((a) => a.status === 'fail').sort((a, b) => a.time - b.time)[0];
    report.stats = stats(report.samples);
  }
  Object.assign(B, { retryArchived, Experiment, exercised, coverage, stats, matrix, assess });
})();
