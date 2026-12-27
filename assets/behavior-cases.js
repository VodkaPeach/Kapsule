'use strict';
window.SB.caseModule = () => {
  const B = window.SB;
  const instant = new Set(['at', 'value', 'position', 'target', 'parallel']);
  const base = (v, c) => v.time ?? v.end ?? c.duration;
  function expectIssue(v, c, d) {
    if (!v) return '没有预期';
    if ((v.start || 0) > (v.end ?? c.duration)) return '检查窗口的开始不能晚于结束';
    if ((v.end ?? 0) > c.duration || (instant.has(v.kind) && base(v, c) > c.duration))
      return '检查时刻超出用例时长';
    if (v.kind !== 'manual' && !v.actorId) return '请选择要观察的对象';
    if (v.actorId && !B.isActor(B.find(d.behaviorObjects, v.actorId))) return '预期需要行为主体或玩家';
    if (['at', 'never', 'response', 'duration'].includes(v.kind) && !v.stateId) return '请选择预期状态';
    if (['response', 'duration'].includes(v.kind) && v.time == null) return '请填写时限或持续时间';
    if (['event', 'emit', 'response'].includes(v.kind) && !v.eventId) return '请选择事件';
    if (v.kind === 'order' && !v.states?.length) return '请指定状态顺序';
    if (v.kind === 'forbid' && !v.stepId) return '请选择禁止执行的步骤';
    if (v.kind === 'value' && (!v.inputId || v.value === undefined)) return '请选择参数或变量并填写预期值';
    if (v.kind === 'position' && !(Number.isFinite(v.x) && Number.isFinite(v.y))) return '请填写位置坐标';
    if (v.kind === 'parallel' && !(v.plans?.length >= 2)) return '请指定至少两个并行方案';
    if (v.kind === 'node' && (!v.nodeId || !v.value)) return '请选择树节点和预期结果';
    if (v.kind === 'rule' && !v.rowId) return '请选择要命中的规则行';
  }
  function scenarioOf(sim, name) {
    const draft = structuredClone(sim.config),
      scene = draft.scene;
    scene.name = name;
    scene.seed = sim.q.seed;
    scene.answers = sim.q.mode;
    const insert = (row, time) => {
      const f = Object.fromEntries(
        Object.entries(row).filter(([k, v]) => Object.hasOwn(B.fields.behaviorSignals, k) && v !== undefined)
      );
      draft.signals.push({
        ...f,
        id: B.id(),
        planId: scene.planId,
        sceneId: scene.id,
        name: row.name || B.signalTypes[row.kind],
        time: B.nowPlus(time, row.time),
        preset: false,
        order: 1 + Math.max(0, ...draft.signals.map((a) => a.order || 0))
      });
    };
    for (const cmd of sim.commands) {
      if (cmd.kind === 'inject') for (const row of cmd.rows) insert(row, cmd.time);
      if (cmd.kind === 'timer') {
        if (!cmd.actor || !(cmd.edge || cmd.stepId)) throw Error('找不到计时器来源，请先补充输入序列');
        insert(
          {
            kind: 'timer',
            receiverId: cmd.actor,
            solutionId: cmd.plan,
            transitionId: cmd.edge,
            stepId: cmd.stepId,
            value: cmd.remaining
          },
          cmd.time
        );
      }
    }
    return draft;
  }
  function caseFromRun(s, sim, name, actorId, watch = true) {
    const d = s.behavior;
    const { scene, objects, signals } = scenarioOf(sim, name + ' · 输入');
    const idOf = B.identityOf(sim.archive);
    for (const [k, list] of [
      ['behaviorScenes', [scene]],
      ['behaviorObjects', objects],
      ['behaviorSignals', signals]
    ])
      for (const r of list) B.translate(k, r, (t, id) => (B.sceneKinds.includes(t) ? id : idOf(t, id)));
    if (!B.find(d.behaviorPlans, scene.planId)) throw Error('历史方案与本地身份不同，请先将记录对应到本工程');
    for (const o of objects) if (B.isActor(o)) o.streamId ??= o.id;
    scene.order = 1 + Math.max(0, ...d.behaviorScenes.map((a) => a.order || 0));
    const resolve = B.cloneRows(d, {
      behaviorScenes: [scene],
      behaviorObjects: objects,
      behaviorSignals: signals
    });
    const c = B.append(d.behaviorCases, {
      order: 1 + Math.max(0, ...d.behaviorCases.map((a) => a.order || 0)),
      planId: scene.planId,
      name,
      sceneId: resolve('behaviorScenes', scene.id),
      duration: sim.q.time,
      seed: sim.q.seed,
      answers: sim.q.mode
    });
    if (watch)
      for (const o of sim.q.actors) {
        if (actorId && o.id !== actorId) continue;
        for (const r of o.runs) {
          const states = sim.log
            .filter((e) => e.actor === o.id && e.plan === r.id && e.kind === 'enter' && e.machineId === r.main)
            .map((e) => idOf('states', e.state));
          if (states.length)
            B.append(d.behaviorExpectations, {
              caseId: c.id,
              planId: c.planId,
              solutionId: idOf('behaviorPlans', r.id),
              actorId: resolve('behaviorObjects', o.id),
              name: o.name + ' · 状态顺序',
              kind: 'order',
              states
            });
        }
      }
    return c;
  }
  function fromSequence(d, c, sequenceId, actorId) {
    const objects = B.inScene(d, 'behaviorObjects', c.sceneId).filter(B.isActor);
    const { actors, rows } = B.timeline(d, sequenceId);
    return rows
      .filter((a) => ['message', 'self', 'return'].includes(a.kind))
      .map((a, i) => {
        const cap = B.find(actors, a.toId || a.fromId)?.capsuleId;
        const target = objects.find((o) => cap && o.capsuleId === cap);
        return {
          kind: a.eventId ? 'event' : 'manual',
          name: a.name,
          caseId: c.id,
          planId: c.planId,
          order: i + 1,
          actorId: target?.id || actorId || objects[0]?.id || '',
          start: B.seconds(a.start),
          end: B.seconds(a.end),
          ...(a.eventId ? { eventId: a.eventId } : {})
        };
      });
  }
  function variation(s, c, opt = {}) {
    const d = s.behavior,
      draft = B.readScene(d, c.sceneId),
      checks = structuredClone(B.casesFor(d, c.id));
    const o = opt.actorId
      ? B.find(draft.objects, opt.actorId)
      : draft.objects.find((a) => B.isActor(a) && B.actorPlans(s, a).includes(c.planId)) ||
        draft.objects.find(B.isActor);
    if (!o) throw Error('请为该场景选择有效的比较对象');
    let trackId = opt.trackId;
    if (opt.profile) o.initialId = opt.profile.initialId || '';
    const settings = structuredClone([...(opt.profile?.values || []), ...(opt.params || [])]);
    if (opt.inputId && opt.value !== undefined) settings.push({ inputId: opt.inputId, value: opt.value });
    const planId = opt.planId || o.solutionId || B.actorPlans(s, o)[0];
    if (opt.planId && !B.actorPlans(s, o).includes(planId)) {
      const original = o.solutionId || c.planId;
      const own = B.owners(d),
        lookup = new Map();
      const translate = (k, id) => {
        if (k === 'behaviorPlans') return id === original ? planId : id;
        if (!B.inheritedKinds.includes(k)) return id;
        const a = B.find(d[k], id);
        if (!a || own.plan(k, a) !== original) return id;
        if (!lookup.has(k)) {
          const all = B.byId(d[k]);
          const root = (v) => {
            while (v?.baseId && all.has(v.baseId)) v = all.get(v.baseId);
            return v?.id;
          };
          const to = new Map(d[k].filter((r) => own.plan(k, r) === planId).map((r) => [root(r), r.id]));
          lookup.set(k, (v) => to.get(root(v)));
        }
        const result = lookup.get(k)(a);
        if (!result) throw Error('对照方案没有对应的' + B.labels[k] + ' · ' + (a.name || a.id));
        return result;
      };
      if (o.plans) o.plans = o.plans.map((id) => translate('behaviorPlans', id));
      else o.solutionId = planId;
      if (o.initialId) o.initialId = translate('states', o.initialId);
      for (const v of o.values || []) v.inputId = translate('behaviorInputs', v.inputId);
      for (const [k, rows] of [
        ['behaviorSignals', draft.signals],
        ['behaviorExpectations', checks]
      ])
        for (const v of rows)
          if ((v.receiverId || v.actorId) === o.id)
            B.translate(k, v, (type, id, f) => (f === 'planId' ? id : translate(type, id)));
      for (const a of settings) a.inputId = translate('behaviorInputs', a.inputId);
      if (trackId) trackId = translate('states', trackId);
    }
    if (
      opt.profile &&
      o.initialId &&
      B.find(d.states, o.initialId)?.machineId !== B.find(d.behaviorPlans, planId)?.mainId
    )
      throw Error('实例配置的初始状态与比较方案不符');
    for (const { inputId, value } of settings) {
      const field = B.find(d.behaviorInputs, inputId);
      if (!field || !B.actorPlans(s, o).includes(field.planId) || !B.accepts(field, value))
        throw Error('对照参数与当前方案不符');
      o.values = [...(o.values || []).filter((v) => v.inputId !== inputId), { inputId, value }];
    }
    draft.scene.seed = String(opt.seed ?? c.seed ?? draft.scene.seed ?? 1);
    draft.scene.answers = c.answers || draft.scene.answers || 'interactive';
    return { draft, checks, actorId: o.id, planId, trackId };
  }
  const bounds = (v, c) => [
    Math.max(0, B.seconds((v.start ?? 0) - (v.jitter || 0))),
    Math.min(c.duration, B.nowPlus(v.end ?? c.duration, v.jitter))
  ];
  function observe(v, sim) {
    const o = sim.actor(v.actorId);
    if (!o) return;
    const selected = o.runs.filter((r) => !v.solutionId || r.id === v.solutionId);
    let value, ok, reason;
    const tolerance = v.tolerance || 0;
    switch (v.kind) {
      case 'at': {
        const path = selected.filter((r) => r.active).flatMap((r) => r.path.map((a) => a.at));
        if (!path.length && !selected.length) return;
        ok = path.includes(v.stateId);
        value = path.map((id) => sim.map.states.get(id)?.name).join(' › ') || '没有活动状态';
        break;
      }
      case 'value': {
        value = selected.find((r) => r.values.has(v.inputId))?.values.get(v.inputId);
        if (value === undefined) return;
        ok =
          v.op && v.op !== 'eq' && v.op !== 'ne'
            ? B.compare(value, v.op, v.value)
            : (v.op !== 'ne') ===
              (typeof v.value === 'number' ? Math.abs(value - v.value) <= tolerance : B.equal(value, v.value));
        reason = sim.map.behaviorInputs.get(v.inputId)?.name + ' · ' + B.fmt(value);
        break;
      }
      case 'target': {
        if (!selected.length) return;
        const id = selected.find((r) => r.target.id)?.target.id;
        ok = (v.targetId || '') === (id || '');
        value = sim.actor(id)?.name || '无目标';
        break;
      }
      case 'position': {
        const distance = Math.hypot(o.x - v.x, o.y - v.y);
        ok = distance <= tolerance + 1e-9;
        value = B.seconds(o.x) + ', ' + B.seconds(o.y) + ' · 偏差 ' + B.seconds(distance);
        break;
      }
      case 'parallel': {
        const active = o.runs.filter((r) => r.active).map((r) => r.id);
        ok = v.plans.every((id) => active.includes(id));
        value = active.map((id) => sim.map.behaviorPlans.get(id).name).join('、') || '没有活动方案';
        break;
      }
    }
    return { ok, reason: reason || String(value), time: sim.q.time, op: sim.q.op };
  }
  function judge(v, c, sim, frames) {
    const q = sim.q,
      issue = expectIssue(v, c, sim.d);
    const evidence = sim.log.filter((e) => e.actor === v.actorId && (!v.solutionId || e.plan === v.solutionId));
    const [lo, hi] = bounds(v, c);
    const events = evidence.filter((e) => e.time >= lo && e.time <= hi);
    const done = (t) => q.time > t || (q.time === t && !q.pending && !q.stop && !q.jobs.length);
    const result = (status, reason, a = {}, extra = {}) => {
      const time = a.time ?? Math.min(hi, q.time);
      const at = sim.log.findLast((e) => e.time <= time);
      const cause = evidence.findLast(
        (e) => e.time <= time && (e.edge || e.nodeId || e.stepId || e.kind === 'rules')
      );
      return {
        id: v.id,
        name: v.name,
        kind: v.kind,
        actor: v.actorId,
        status,
        time,
        op: a.op ?? at?.op ?? 0,
        reason,
        edge: a.edge || cause?.edge,
        nodeId: a.nodeId || cause?.nodeId,
        stepId: a.stepId || cause?.stepId,
        rowId: v.rowId,
        ...extra
      };
    };
    const pass = (msg, e, extra) => result('pass', msg, e, extra),
      fail = (msg, e) => result('fail', msg, e);
    const incomplete = () =>
      q.pending
        ? result('pending', q.pending.question)
        : result('unverified', q.stop?.reason || '该时段尚未执行完');
    const absent = (msg, t = hi) => (done(t) ? fail(msg, { time: t }) : incomplete());
    if (issue) return result('unverified', issue);
    if (v.kind === 'manual') return done(hi) ? result('pending', v.notes || '需要人工验收') : incomplete();
    if (!sim.actor(v.actorId)) return result('unverified', '对象未参与推演');
    if (instant.has(v.kind)) {
      const t = base(v, c),
        limit = Math.min(c.duration, B.nowPlus(t, v.jitter));
      const first = frames?.find((a) => a.ok);
      if (first) return pass(first.reason, first);
      if (!done(limit)) return incomplete();
      const at = frames?.find((a) => a.time === t) || frames?.at(-1);
      return at
        ? fail(v.kind === 'at' ? '实际处于「' + at.reason + '」' : '实际为 ' + at.reason, at)
        : result('unverified', '没有可读取的值或活动方案');
    }
    const entered = events.filter((e) => e.kind === 'enter');
    if (v.kind === 'order') {
      const charts = new Set(v.states.map((id) => sim.map.states.get(id)?.machineId));
      let i = 0;
      for (const e of entered)
        if (charts.has(e.machineId)) {
          if (e.state !== v.states[i])
            return fail('预期「' + sim.map.states.get(v.states[i])?.name + '」，实际' + e.text, e);
          if (++i === v.states.length) return pass('按顺序进入 ' + i + ' 个状态', e);
        }
      return absent('未进入「' + sim.map.states.get(v.states[i])?.name + '」');
    }
    if (v.kind === 'never' || v.kind === 'forbid') {
      const hit = events.find((e) =>
        v.kind === 'never'
          ? e.kind === 'enter' && e.state === v.stateId
          : e.kind === 'step' && e.stepId === v.stepId && !e.skipped
      );
      return hit ? fail(hit.text, hit) : done(hi) ? pass('检查窗口内未发生') : incomplete();
    }
    if (v.kind === 'response') {
      const signals = events.filter((e) => e.kind === 'event' && e.eventId === v.eventId);
      if (!signals.length) return done(hi) ? result('unverified', '未收到作为起点的事件') : incomplete();
      const intervals = [];
      for (const first of signals) {
        const deadline = B.nowPlus(first.time, B.nowPlus(v.time, v.jitter));
        const hit = entered.find((e) => e.state === v.stateId && e.op >= first.op && e.time <= deadline);
        if (!hit)
          return deadline > hi
            ? result('unverified', '检查窗口短于响应时限')
            : absent('在 ' + v.time + ' 秒内未响应', deadline);
        intervals.push(B.seconds(hit.time - first.time));
      }
      return pass('最长响应 ' + Math.max(...intervals) + ' 秒', signals[0], { intervals });
    }
    if (v.kind === 'duration') {
      const entry = entered.find((e) => e.state === v.stateId);
      if (!entry) return absent('没有进入待计时状态');
      const exit = events.find((e) => e.kind === 'exit' && e.state === v.stateId && e.op > entry.op);
      const deadline = B.nowPlus(entry.time, B.nowPlus(v.time, v.jitter));
      if (!exit)
        return done(deadline) && deadline <= hi ? fail('到期后仍停留在状态中', { time: deadline }) : incomplete();
      const dt = B.seconds(exit.time - entry.time);
      return Math.abs(dt - v.time) <= (v.jitter || 0) + 1e-9
        ? pass('持续 ' + dt + ' 秒', exit)
        : fail('实际持续 ' + dt + ' 秒', { time: Math.min(deadline, exit.time) });
    }
    const found = events.filter((e) => {
      if (v.kind === 'node') return e.kind === 'node' && e.nodeId === v.nodeId && e.status === v.value;
      if (v.kind === 'rule') return e.kind === 'rules' && e.decision?.hits.includes(v.rowId);
      if (v.kind === 'interrupt') return e.kind === 'interrupt' && e.interrupted;
      if (v.kind === 'resume') return e.kind === 'resume';
      return e.kind === v.kind && e.eventId === v.eventId;
    });
    const n = v.count ?? 1;
    return found.length >= n
      ? pass('发生 ' + found.length + ' 次', found[n - 1])
      : absent('预期至少 ' + n + ' 次，实际 ' + found.length + ' 次');
  }
  const statusOf = (rows) =>
    ['fail', 'pending', 'unverified', 'pass'].find((s) => rows.some((r) => r.status === s)) || 'unverified';
  class CaseRun {
    constructor(s, id, opt = {}) {
      this.s = s;
      this.opt = opt;
      this.id = id;
      this.frames = new Map();
      const c = (this.c = typeof id === 'string' ? B.find(s.behavior.behaviorCases, id) : id);
      if (!c) return void this.end('找不到验证用例');
      if (c.enabled === false) return void this.end('用例未启用');
      try {
        const ctx = (this.ctx = variation(s, c, opt));
        this.sim = new B.Simulation(s, ctx.draft, { defer: true });
        const times = new Set([c.duration]);
        for (const v of ctx.checks)
          if (instant.has(v.kind) && !expectIssue(v, c, s.behavior)) {
            const t = base(v, c);
            this.frames.set(v, []);
            times.add(t);
            if (v.jitter) {
              times.add(Math.max(0, B.seconds(t - v.jitter)));
              times.add(Math.min(c.duration, B.nowPlus(t, v.jitter)));
            }
          }
        this.times = [...times].sort((a, b) => a - b);
        this.ops = 0;
      } catch (err) {
        this.end(err.message);
      }
    }
    end(error) {
      const c = this.c,
        sim = this.sim,
        ctx = this.ctx;
      let results =
        ctx?.checks.map((v) =>
          error
            ? { id: v.id, name: v.name, status: 'unverified', reason: error }
            : judge(v, c, sim, this.frames.get(v))
        ) || [];
      if (!results.length) results = [{ name: '用例', status: 'unverified', reason: error || '没有启用的预期' }];
      const stop = sim?.q.stop,
        pending = sim?.q.pending;
      if ((stop || pending) && !results.some((a) => ['unverified', 'pending'].includes(a.status)))
        results.push({
          name: '推演中止',
          status: pending ? 'pending' : 'unverified',
          time: sim.q.time,
          op: sim.q.op,
          reason: stop?.reason || pending.question
        });
      const first = results.filter((a) => a.status === 'fail').sort((a, b) => a.time - b.time || a.op - b.op)[0];
      const preset = !!sim?.log.some((e) => e.preset || e.field === 'answer');
      this.report = B.plain({
        name: c?.name || '用例已删除',
        caseId: c?.id,
        seed: sim?.q.seed,
        variation: this.opt,
        status: statusOf(results),
        results,
        first,
        preset,
        stopped: stop?.reason,
        elapsed: sim?.q.time
      });
      return this.report;
    }
    run(budget = Infinity) {
      if (this.report) return this.report;
      const sim = this.sim,
        q = sim.q;
      while (this.times.length && budget-- > 0) {
        const t = this.times[0];
        if (sim.paused) return this.end('推演已在断点暂停');
        if (++this.ops > 1000000) return this.end('执行超过百万步，请缩短用例时长');
        if (sim.perform(t)) {
          if (q.stop || q.pending) break;
          if (q.jobs.length || q.soon || sim.nextDue() <= q.time) continue;
        } else if (!q.stop && !q.pending) sim.advance(B.seconds(t - q.time));
        if (q.stop || q.pending) break;
        for (const [v, list] of this.frames)
          if (Math.abs(q.time - base(v, this.c)) <= (v.jitter || 0) + 1e-9) {
            if (!list.some((a) => a.ok) && list.at(-1)?.time !== q.time) {
              const frame = observe(v, sim);
              if (frame) list.push(frame);
            }
          }
        if (q.time >= t) this.times.shift();
      }
      if (!this.times.length || q.stop || q.pending) return this.end();
    }
  }
  function runCase(s, id, opt = {}) {
    const task = new CaseRun(s, id, opt);
    const report = task.run();
    return { ...report, sim: task.sim };
  }
  Object.assign(B, { expectIssue, scenarioOf, caseFromRun, fromSequence, variation, CaseRun, runCase, statusOf });
};
window.SB.caseModule();
