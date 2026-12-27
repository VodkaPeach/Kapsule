'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const message = (m, kind, row) => {
    switch (kind) {
      case 'nodeStart':
        return '开始 · ' + row.name;
      case 'node':
        return row.name + ' · ' + B.statuses[row.status] + (row.reason ? ' · ' + row.reason : '');
      case 'call':
        return '进入子行为「' + m.name + '」';
      case 'return':
        return '返回「' + m.name + '」 · ' + (B.statuses[row.result] || row.result);
      case 'rules':
        return (
          m.name +
          ' · ' +
          (row.decision.error || row.decision.results.map((a) => a.result).join('、') || '未命中')
        );
      default:
        return m.name + ' · ' + row.entry.reason;
    }
  };
  Object.assign(B.Simulation.prototype, {
    // A called state chart has private inputs and progress. It consumes the caller's time and inbox.
    substate(o, r, m, values, previous, stack, trace) {
      const subject = {
        id: o.id,
        streamId: o.streamId,
        name: o.name,
        kind: 'actor',
        solutionId: m.planId,
        capsuleId: o.capsuleId,
        x: o.x,
        y: o.y,
        angle: o.angle
      };
      const child = new B.Simulation(
        this.s,
        { scene: { ...this.scene, mode: 'logic' }, objects: [subject], signals: [] },
        { nested: true, defer: true, stack: stack.slice(0, -1), seed: this.q.seed }
      );
      const now = this.q.time;
      if (previous?.exec) child.q = structuredClone(previous.exec);
      else child.q.time = child.q.lastMove = now;
      const actor = child.actor(o.id),
        local = actor.runs[0];
      local.main = m.id;
      local.values = new Map(values);
      local.target = structuredClone(r.target);
      child.q.presets = this.context(o, r).answers;
      Object.assign(actor, subject);
      const dt = B.seconds(now - child.q.time);
      for (const message of o.inbox) child.schedule({ kind: 'delivery', actor: o.id, message }, dt);
      if (!dt) child.q.soon = true;
      const emitted = [];
      child.onEmit = (o, r, i) => emitted.push(i.id);
      child.advance(dt);
      for (const entry of child.log)
        if (entry.kind !== 'decision') trace('nested', m, { entry: { ...entry, reason: entry.text } });
      const state = this.map.states.get(local.at);
      const pending = child.q.pending;
      if (pending) trace('nested', m, { entry: { reason: pending.question }, pending });
      if (child.q.stop || pending)
        return { status: 'unknown', reason: child.q.stop?.reason || pending.question, values: local.values };
      const due = child.nextDue();
      if (!state?.final && Number.isFinite(due) && due > now && due < B.nowPlus(now, this.delta)) {
        this.schedule(this.job('pulse', o, r), B.seconds(due - now), {
          actor: o.id,
          plan: r.id,
          owner: r.path.at(-1)?.serial,
          name: m.name
        });
      }
      return {
        status: state?.final ? 'success' : 'running',
        result: state?.result || state?.name,
        values: local.values,
        exec: child.q,
        emitted
      };
    },
    on_evaluate(o, r, job) {
      const { machineId, root, stepId, waiter } = job;
      const q = this.q,
        m = this.map.machines.get(machineId);
      if (!m) throw Error('缺少被调用的图表');
      const prev = root ? (r.tree.status ? r.tree : null) : r.calls.get(stepId);
      if (
        prev &&
        ((m.sampling === 'event' && !o.inbox.length) ||
          (m.sampling === 'interval' && !r.pulse && q.time < (prev.time || 0) + (m.interval || 1)))
      )
        return;
      r.pulse = false;
      const context = this.context(o, r);
      const jobs = [];
      let missing;
      const trace = (type, machine, info) => {
        if (type === 'node' && info.status === 'unknown' && !missing) missing = info.nodeId;
        if (info.pending) missing = info.pending.id;
        jobs.push(
          this.job('trace', o, r, { type, machineId: machine.id, message: message(machine, type, info), info })
        );
      };
      const caller = stepId && this.map.behaviorSteps.get(stepId);
      const turn = r.count;
      const cmd = {
        ...context,
        runState: (m, values, prev, stack) => this.substate(o, r, m, values, prev, stack, trace),
        advance: q.dt,
        events: o.inbox.map((e) => e.id),
        seed: JSON.stringify([q.seed, o.streamId || o.id, r.id, machineId, stepId, turn]),
        trace,
        stack: root ? [machineId] : [...(this.options.stack || []), ...r.path.map((v) => v.machineId)]
      };
      let result;
      if (caller) result = B.invoke(this.d, caller, r.values, prev, cmd);
      else if (B.chartType(m) === 'tree') result = B.tickTree(this.d, m, prev || {}, cmd);
      else {
        const decision = B.decide(this.d, machineId, r.values, cmd);
        trace('rules', m, { decision });
        const writes = new Map();
        for (const a of decision.results)
          for (const field of a.outputs)
            if (field.inputId && field.value !== undefined) writes.set(field.inputId, field.value);
        result = {
          decision,
          reason: decision.error,
          status: decision.error ? 'unknown' : decision.results.length ? 'success' : 'failure',
          writes,
          time: q.time,
          result: decision.results[0]?.result
        };
      }
      if (result.status === 'unknown') {
        const reason = result.reason || '无法判断「' + m.name + '」';
        if (!missing || /循环调用|层级|结构|缺少调用/.test(reason)) {
          const path = reason.includes(' → ') ? reason.split(' · ').at(-1).split(' → ') : undefined;
          return this.halt(reason, { path, machineId });
        }
        const node = this.map.behaviorNodes.get(missing) || this.map.behaviorSteps.get(missing);
        if (context.answers.has(missing)) return this.halt(reason, { machineId });
        return this.ask(o, r, missing, reason, node?.nodeType === 'action' || node?.kind ? 'step' : 'condition');
      }
      r.count++;
      this.prepend(...jobs, this.job('commitChart', o, r, { result, root, waiter, machineId, stepId }));
    },
    on_trace(o, r, job) {
      const { type, message, machineId, info } = job;
      const q = this.q;
      if (type === 'call') q.depth = (q.depth || 0) + 1;
      if (type === 'return') q.depth = Math.max(0, (q.depth || 0) - 1);
      if (type === 'node') {
        const node = this.map.behaviorNodes.get(info.nodeId);
        if (node?.protected) {
          if (info.status === 'running') r.locks.add(node.id);
          else r.locks.delete(node.id);
        }
      }
      this.record(type, message, { ...info, machineId, depth: q.depth || 0 });
    },
    on_commitChart(o, r, { result, root, waiter, stepId }) {
      const writes = (root && result.values) || result.writes || [];
      for (const [id, v] of writes)
        if (!B.equal(r.values.get(id), v)) this.write(o, r, this.map.behaviorInputs.get(id), v);
      for (const inputId of result.emitted || []) this.deliver(o, r, { inputId });
      if (root) {
        r.tree = result;
        return;
      }
      if (result.status === 'running') {
        r.calls.set(stepId, { ...result, time: this.q.time });
        return;
      }
      this.completeWait(
        o,
        r,
        waiter,
        result.result || result.status,
        '子行为 · ' + (B.statuses[result.result] || result.result || B.statuses[result.status])
      );
    }
  });
});
