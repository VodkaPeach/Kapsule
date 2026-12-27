'use strict';
(() => {
  const B = window.SB;
  const plain = (value) =>
    JSON.parse(JSON.stringify(value, (_, v) => (v instanceof Map || v instanceof Set ? [...v] : v)));
  // External inputs are recorded between operations. Replay consumes them only on the original branch.
  const at = (sim) => ({ op: sim.q.op, time: sim.q.time, cmd: sim.commands.length });
  const prior = (a, b) => a.op <= (b.op ?? Infinity) && a.time <= b.time && a.cmd <= b.cmd;
  function replayCommand(sim, a) {
    if (a.kind === 'inject') sim.inject(a.rows, a.origin);
    else if (a.kind === 'timer') sim.changeTimer(a.uid, a.remaining);
    else if (a.kind === 'answer' && sim.q.pending?.key === a.key) sim.answer(a.value);
    else if (a.kind === 'walk' && sim.replayWalk) sim.replayWalk(a);
    else throw Error('记录中的操作与当时的现场不符');
  }
  function replay(sim, source, end) {
    const partial = end.op == null,
      total = partial ? Infinity : end.op;
    const commands = source.commands,
      count = end.cmd ?? commands.length;
    let budget = 1000000;
    while (budget-- > 0) {
      const q = sim.q,
        cmd = sim.commands.length < count && commands[sim.commands.length];
      if (cmd && cmd.op === q.op && cmd.time <= end.time) {
        if (cmd.time < q.time || cmd.time > sim.nextDue()) throw Error('输入时刻超出记录范围');
        if (cmd.time > q.time) sim.advance(B.seconds(cmd.time - q.time));
        replayCommand(sim, cmd);
        continue;
      }
      if (q.op >= total || !sim.perform(end.time)) break;
    }
    if (budget <= 0 || (!partial && (sim.q.op !== end.op || sim.commands.length !== count)))
      throw Error('无法还原指定操作，记录缺少执行信息');
    if (!end.immediate && !sim.q.pending && !sim.q.stop && sim.q.time < end.time && sim.nextDue() > end.time)
      sim.advance(B.seconds(end.time - sim.q.time));
    return sim;
  }
  // Only the optional correspondence to *present* objects changes during import.
  function identityOf(record) {
    const index = new Map((record?.identities || []).map((v) => [JSON.stringify([v.kind, v.key]), v.id]));
    return (kind, id) => index.get(JSON.stringify([kind, id])) || id;
  }
  function importIdentities(record, prev, resolve) {
    const data = record.data || prev?.data;
    if (!data) return;
    const lookup = identityOf(record),
      ids = [];
    for (const kind of ['items', 'groups', ...B.blueprintKinds])
      for (const { id: key } of data[kind] || []) {
        const source = lookup(kind, key),
          id = resolve(kind, source) || source;
        if (id !== key) ids.push({ kind, key, id });
      }
    if (ids.length || record.identities) record.identities = ids;
  }
  function historyState(data) {
    const behavior = B.expandBlueprint(data);
    return { items: behavior.items, groups: behavior.groups, levelDesign: { objects: [] }, behavior };
  }
  function currentDesign(s, draft) {
    const state = { ...s, behavior: { ...s.behavior } };
    for (const k of B.sceneKinds)
      state.behavior[k] = s.behavior[k].filter((a) => (a.sceneId || a.id) !== draft.scene.id);
    state.behavior.behaviorScenes.push(draft.scene);
    state.behavior.behaviorObjects.push(...draft.objects);
    state.behavior.behaviorSignals.push(...draft.signals);
    return B.blueprint(state, draft.scene.planId);
  }
  function preserve(s, sim, name, notes = '', parent = '') {
    const planId = sim.scene.planId;
    if (!B.find(s.behavior.behaviorPlans, planId)) throw Error('该历史方案未在本工程中，请保留原记录');
    const data = currentDesign(sim.s, sim.config);
    const history = plain({
      scene: sim.scene.id,
      ...at(sim),
      seed: sim.q.seed,
      mode: sim.q.mode,
      commands: sim.commands,
      events: sim.log,
      earlier: sim.earlier?.length ? sim.earlier : undefined
    });
    return B.append(s.behavior.behaviorRecords, {
      planId,
      name,
      notes,
      parent,
      created: Date.now(),
      data,
      history,
      ...(B.find(s.behavior.behaviorScenes, sim.scene.id) ? { sceneId: sim.scene.id } : {})
    });
  }
  function compatible(sim, s, draft) {
    const d = s.behavior;
    const initial = B.byId(draft.objects);
    for (const o of sim.q.actors) {
      const a = initial.get(o.id);
      if (
        !a ||
        !B.equal(B.actorPlans(s, a).slice().sort(), B.actorPlans(sim.s, sim.objects.get(o.id)).slice().sort())
      )
        return '对象或使用方案已变化 · ' + o.name;
      for (const r of o.runs) {
        if (B.find(d.behaviorPlans, r.id)?.mainId !== r.main) return '主图已更换';
        for (const node of r.path)
          if (B.find(d.states, node.at)?.machineId !== node.machineId)
            return '当前状态已删除或移到其他图 · ' + (sim.map.states.get(node.at)?.name || node.at);
        const keys = (rows) =>
          rows
            .filter((i) => i.planId === r.id)
            .map((i) => [i.id, i.kind, i.scope, i.sharedKey])
            .sort();
        if (!B.equal(keys(d.behaviorInputs), keys(sim.d.behaviorInputs)))
          return '参数、事件或变量结构已变化 · ' + o.name;
        for (const a of r.waiting)
          if (a.stepId && !B.find(d.behaviorSteps, a.stepId)) return '等待中的步骤已删除';
      }
    }
    for (const k of ['behaviorNodes', 'behaviorSteps', 'machines', 'transitions', 'states', 'behaviorRows']) {
      const next = B.byId(d[k]);
      for (const old of sim.d[k])
        if (!next.has(old.id)) return B.labels[k] + '已删除 · ' + (old.name || old.text || old.id);
    }
    if (
      !B.equal(sim.config.signals, draft.signals) ||
      !B.equal(sim.config.objects, draft.objects) ||
      sim.scene.mode !== draft.scene.mode ||
      sim.scene.delta !== draft.scene.delta
    )
      return '初始布置、时钟或输入序列已改变';
  }
  function revise(sim, s, draft) {
    const issue = compatible(sim, s, draft);
    if (issue) throw Error(issue + '。请从头重试。');
    const next = new B.Simulation(s, draft, { ...sim.options, defer: true });
    next.q = structuredClone(sim.q);
    next.commands = structuredClone(sim.commands);
    next.log = structuredClone(sim.log);
    next.earlier = [...(sim.earlier || []), { ...at(sim), design: currentDesign(sim.s, sim.config) }];
    for (const o of next.q.actors)
      for (const r of o.runs) {
        const { values, details } = B.inputValues(s, r.id, o, { shared: o.shared, public: next.q.public });
        for (const [id, v] of values) {
          const i = next.map.behaviorInputs.get(id);
          if (
            i &&
            (i.scope || 'parameter') === 'parameter' &&
            !o.values?.some((a) => a.inputId === id) &&
            !B.equal(i.value, sim.map.behaviorInputs.get(id)?.value)
          ) {
            r.values.set(id, v);
            r.details.set(id, details.get(id));
          }
        }
      }
    return next;
  }
  function stateAt(src, end, points = [], decorate) {
    const top = src.q ? src.q : src,
      scene = src.config?.scene.id || src.scene;
    const earlier = src.earlier || [];
    const make = (s, config) => {
      const sim = new B.Simulation(s, config, {
        ...src.options,
        history: 0,
        defer: true,
        seed: top.seed,
        mode: top.mode
      });
      decorate?.(sim);
      return sim;
    };
    const remaining = earlier.findIndex((p) => !prior(p, end));
    const depth = remaining < 0 ? earlier.length : remaining;
    const start = points.findLast((p) => prior(p, end) && p.depth <= depth);
    const state = (i) => (earlier[i] ? historyState(earlier[i].design) : src.s);
    const d = start?.depth || 0;
    let sim = make(state(d), earlier[d] ? scene : src.config || scene);
    if (start) {
      sim.log = src.log.slice(0, start.logLength);
      sim.commands = src.commands.slice(0, start.commandLength);
      sim.restore(start);
      sim.earlier = earlier.slice(0, d);
    }
    for (let i = d; i < depth; i++) {
      replay(sim, src, earlier[i]);
      const updated = state(i + 1);
      sim = revise(sim, updated, B.readScene(updated.behavior, scene));
    }
    sim.archive = src.archive;
    return replay(sim, src, end);
  }
  function recall(record) {
    const h = record.history;
    const sim = stateAt(
      { ...h, s: historyState(record.data) },
      { op: h.op, time: h.time, cmd: h.commands.length }
    );
    if (!B.equal(plain(sim.log), h.events)) throw Error('现场与当时记录不符。原始证据保留在记录中。');
    sim.archive = record;
    return sim;
  }
  function evaluate(b, sim, e) {
    if (b.actorId && e.actor !== b.actorId) return false;
    if (b.solutionId && e.plan !== b.solutionId) return false;
    if (
      (b.nodeId && e.nodeId !== b.nodeId) ||
      (b.stateId && e.state !== b.stateId) ||
      (b.inputId && e.inputId !== b.inputId) ||
      (b.transitionId && e.edge !== b.transitionId) ||
      (b.eventId && e.eventId !== b.eventId)
    )
      return false;
    if (b.expression) {
      const o = sim.actor(e.actor || b.actorId) || sim.q.actors[0],
        r = o && sim.run(o, e.plan || b.solutionId);
      return !!r && B.formula(b.expression, B.variables(sim.d, r.id, sim.context(o, r))).value === true;
    }
    return true;
  }
  function matches(b, e) {
    if (b.kind === 'success' || b.kind === 'failure') return e.kind === 'node' && e.status === b.kind;
    if (b.kind === 'condition') return e.kind === 'condition' && e.ok;
    if (b.kind === 'conflict') return e.kind === 'interrupt';
    return b.kind === e.kind;
  }
  class History {
    constructor(sim, name = '原始推演', decorate) {
      this.branches = [];
      this.decorate = decorate;
      this.breaks = [];
      this.add(sim, name);
    }
    add(sim, name, notes = '', parent = '') {
      const b = {
        id: B.id(),
        name,
        notes,
        parent,
        tip: sim,
        points: [],
        marks: [],
        counts: new Map(),
        steps: sim.log.map((e) => ({ ...e }))
      };
      this.branches.push(b);
      this.current = b;
      this.sim = sim;
      this.watch(b);
      return b;
    }
    watch(b) {
      const sim = b.tip;
      sim.options.history = 0;
      let scanned = sim.log.length;
      const save = () => {
        b.points.push({ ...sim.snapshot(), ...at(sim), depth: sim.earlier?.length || 0 });
        if (b.points.length > 160) b.points = b.points.filter((_, i) => !(i % 2));
      };
      save();
      const hit = (bp, e) => {
        if (
          bp.enabled === false ||
          sim.paused ||
          (bp.sceneId && bp.sceneId !== sim.scene.id) ||
          !evaluate(bp, sim, e)
        )
          return;
        const count = (b.counts.get(bp.id) || 0) + 1;
        b.counts.set(bp.id, count);
        b.marks.push({ ...at(sim), id: bp.id });
        const hits = Math.max(1, bp.hits || 1);
        if (count % hits || (bp.once && count > hits)) return;
        sim.paused = { name: bp.name, id: bp.id, entry: e, count };
      };
      const before = sim.stopBefore,
        after = sim.afterOperation;
      sim.stopBefore = (due, limit) => {
        if (before?.(due, limit)) return true;
        const q = sim.q;
        const live = this.breaks.filter((a) => a.enabled !== false && (!a.sceneId || a.sceneId === sim.scene.id));
        if (!live.length) return false;
        for (const p of live
          .filter(
            (a) => a.kind === 'time' && a.time >= q.time && a.time <= Math.min(due, limit) && !b.counts.has(a.id)
          )
          .sort((a, b) => a.time - b.time)) {
          const time = q.time;
          q.time = p.time;
          hit(p, { kind: 'time', actor: p.actorId, plan: p.solutionId, text: p.time + ' 秒' });
          if (sim.paused) return true;
          q.time = time;
        }
        if (q.jobs[0]?.kind !== 'arbitrate' || b.skipped === q.op || !live.some((a) => a.kind === 'interrupt'))
          return false;
        b.skipped = q.op;
        for (const o of q.actors)
          if (o.active)
            for (const loser of sim.channelContest(o).losers)
              if (sim.run(o, loser.id).active)
                for (const p of live)
                  if (p.kind === 'interrupt')
                    hit(p, { kind: 'interrupt', actor: o.id, plan: loser.id, text: loser.reason });
        return !!sim.paused;
      };
      sim.afterOperation = (job) => {
        after?.(job);
        b.steps.push({ ...at(sim), actor: job.actor, plan: job.plan, kind: job.kind });
        if (this.breaks.length)
          for (const e of sim.log.slice(scanned))
            for (const p of this.breaks) if (p.kind !== 'interrupt' && matches(p, e)) hit(p, e);
        scanned = sim.log.length;
        if (!(sim.q.op % 128) || sim.paused) save();
      };
    }
    select(id) {
      const b = B.find(this.branches, id);
      if (!b) throw Error('没有可切换的分支');
      this.current = b;
      return (this.sim = b.tip);
    }
    remove(id) {
      if (this.branches.length < 2) throw Error('请至少保留一条分支');
      this.branches = this.branches.filter((a) => a.id !== id);
      if (this.current.id === id) this.select(this.branches[0].id);
    }
    read(b, op, time, cmd) {
      const end = {
        op,
        time: Math.min(b.tip.q.time, time ?? b.tip.q.time),
        cmd: cmd ?? b.tip.commands.filter((a) => (op == null || a.op < op) && a.time <= (time ?? Infinity)).length
      };
      if (op != null && time == null) {
        const p = b.points.findLast((a) => a.op <= op && a.cmd <= end.cmd);
        end.time = b.tip.q.time;
        if (p && p.op === op) end.time = p.time;
        else {
          // Stop immediately after the selected operation, before any idle time or manual answer.
          end.immediate = true;
        }
      }
      return stateAt(b.tip, end, b.points, this.decorate);
    }
    seek(op, time, cmd) {
      const b = this.current;
      if (op === b.tip.q.op && time == null && cmd == null && !b.tip.commands.some((a) => a.op === op))
        return (this.sim = b.tip);
      return (this.sim = this.read(b, op, time, cmd));
    }
    back() {
      const s = this.sim,
        q = s.q;
      if (s.commands.at(-1)?.op === q.op) return this.seek(q.op, s.commands.at(-1).time, s.commands.length - 1);
      if (q.op) return this.seek(q.op - 1);
      return s;
    }
    fork(name = '分支 ' + this.branches.length, notes = '', sim = this.sim) {
      const parent = this.current,
        now = at(sim);
      const child = stateAt(sim, now, parent.points, this.decorate);
      const b = this.add(child, name, notes, parent.name);
      b.steps = parent.steps.filter((a) => a.op <= now.op);
      b.points.unshift(...parent.points.filter((a) => prior(a, now) && a.op < now.op));
      b.marks = parent.marks.filter((a) => prior(a, now));
      for (const m of b.marks) b.counts.set(m.id, 1 + (b.counts.get(m.id) || 0));
      if (parent.skipped === now.op) b.skipped = now.op;
      return b;
    }
    resume() {
      if (this.sim !== this.current.tip) this.fork();
      this.sim.paused = null;
      return this.sim;
    }
  }
  Object.assign(B, {
    identityOf,
    importIdentities,
    History,
    historyState,
    currentDesign,
    evidenceAt: (sim, time, op, cmd) =>
      stateAt(sim, { time, op, cmd: cmd ?? sim.commands.filter((a) => a.time <= time).length }),
    preserve,
    recall,
    revise,
    compatible,
    plain
  });
})();
