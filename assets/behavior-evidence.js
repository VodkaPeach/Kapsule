'use strict';
(() => {
  const B = window.SB,
    X = window.WorkspaceIO;
  function publicCopy(data) {
    const privateFields = new Set([
      'notes',
      'reasonNote',
      'profiles',
      'summary',
      'appearance',
      'mappingColor',
      'engineRefs',
      'objectSource',
      'image',
      'picture',
      'stamp',
      'reviewer',
      'attrs',
      'url'
    ]);
    return JSON.parse(JSON.stringify(B.plain(data), (k, v) => (privateFields.has(k) ? undefined : v)));
  }
  // Reconstruct from the captured branch, never from the editor's current design or its personal library.
  function frame(sim) {
    const { q } = sim;
    return {
      time: q.time,
      op: q.op,
      actors: q.actors.map((o) => ({
        id: o.id,
        x: o.x,
        y: o.y,
        angle: o.angle,
        active: o.active,
        state: o.state,
        channels: o.channels,
        shared: o.shared,
        plans: o.runs.map((r) => ({
          id: r.id,
          at: r.at,
          path: r.path,
          calls: r.calls,
          values: r.values,
          target: r.target,
          waiting: r.waiting,
          locks: r.locks,
          cool: r.cool,
          draws: r.draws
        }))
      })),
      timers: q.timers,
      pending: q.pending?.question,
      stop: q.stop?.reason
    };
  }
  function describe(sim) {
    const plans = new Set([sim.scene.planId]);
    for (const o of sim.q.actors) for (const r of o.runs) plans.add(r.id);
    const data = {},
      d = sim.d,
      own = B.owners(d);
    const keys = B.inheritedKinds.filter(
      (k) => !B.sceneKinds.includes(k) && !B.testKinds.includes(k) && !B.privateCollections.includes(k)
    );
    for (const id of plans)
      for (const row of d.behaviorSteps)
        if (row.runPlanId && own.plan('behaviorSteps', row) === id) plans.add(row.runPlanId);
    const caps = new Set(sim.config.objects.map((o) => o.capsuleId));
    for (const k of keys) {
      const rows = d[k].filter((r) => plans.has(own.plan(k, r)));
      if (!rows.length) continue;
      for (const r of rows) {
        if (r.capsuleId) caps.add(r.capsuleId);
        if (r.targetCapsuleId) caps.add(r.targetCapsuleId);
      }
      data[k] = rows;
    }
    data.items = sim.s.items.filter((a) => caps.has(a.id)).map(({ id, title }) => ({ id, title }));
    return data;
  }
  function failurePacket(sim, options = {}) {
    const { from = 0, to = sim.q.time, sample, includeDesign = true, includeExpected = true } = options;
    X.check(
      [from, to].every(Number.isFinite) && from >= 0 && from <= to && to <= sim.q.time,
      '请在本次推演范围内选择起止时间'
    );
    const within = (a) => a.time >= from && a.time <= to;
    const start = B.evidenceAt(sim, from),
      end = sim.q.time === to ? sim : B.evidenceAt(sim, to);
    const data = {
      from,
      to,
      seed: sim.q.seed,
      mode: sim.q.mode,
      scene: sim.scene,
      initial: sim.config.objects,
      before: frame(start),
      after: frame(end),
      signals: sim.config.signals.filter(within),
      inputs: sim.commands.filter(within),
      events: sim.log.filter(within)
    };
    if (includeDesign) {
      data.design = describe(start);
      const changes = (sim.earlier || []).filter(within);
      if (changes.length)
        data.revisions = changes.map((a) => ({
          time: a.time,
          op: a.op,
          design: describe(B.evidenceAt(sim, a.time, a.op, a.cmd))
        }));
    }
    if (sample && includeExpected) {
      data.expected = sim.d.behaviorExpectations.filter((a) => a.caseId === sample.caseId);
      data.observed = {
        name: sample.name,
        status: sample.status,
        variation: sample.variation,
        first: sample.first,
        results: sample.results
      };
    }
    return publicCopy(data);
  }
  function analysisTask(sim, { source, goal, ...opt }) {
    X.check(goal?.trim(), '请输入分析目标');
    const packet = failurePacket(sim, opt);
    const record = {
      id: B.id(),
      time: Date.now(),
      kind: 'analysis',
      status: 'open',
      source,
      planId: sim.scene.planId,
      scope: 'evidence',
      rights: [],
      protected: ['整个工程'],
      goal: goal.trim()
    };
    const text = [
      record.goal,
      '仅分析这段推演，按「已确认的事实」「推断」「待验证的假设」分别作答。引用时间、对象、输入、实际条件值、通道或调用轨迹作为证据。区分人工判断与自动决策，列出最短复现和验证步骤。证据不足时说明缺口。只返回报告，不提交任何设计修改。',
      'before 为开始时刻已处理的操作，events 含起止时刻的日志。初始对象、参数和设计来自当时的推演，不能据此推定当前工程仍相同。',
      JSON.stringify(packet)
    ].join('\n\n');
    return { record, text };
  }
  Object.assign(B, { failurePacket, analysisTask, publicCopy });
})();
