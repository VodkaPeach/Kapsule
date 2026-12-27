'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  function shiftClock(frame, dt) {
    if (!frame || typeof frame !== 'object') return;
    for (const key of ['time', 'start', 'ready', 'entered', 'deadline'])
      if (Number.isFinite(frame[key])) frame[key] = B.seconds(frame[key] + dt);
    for (const row of frame.memory?.values?.() || []) shiftClock(row, dt);
    if (frame.frame) shiftClock(frame.frame, dt);
    if (frame.call) shiftClock(frame.call, dt);
  }
  Object.assign(B.Simulation.prototype, {
    enable(o, id, enabled) {
      let r = this.run(o, id);
      if ((!r && !enabled) || r?.enabled === enabled) return;
      if (!r) r = this.createRun(o, id);
      if (!enabled) {
        this.cancelRun(o, r);
        r.enabled = false;
      } else r.enabled = true;
      this.q.soon = true;
    },
    cancelRun(o, r) {
      this.pauseTimers(o, r, true);
      if (o.turn?.plan === r.id) delete o.turn;
      if (o.motion?.plan === r.id) delete o.motion;
      Object.assign(r, {
        active: false,
        path: [],
        at: undefined,
        ready: [],
        saved: new Map(),
        timers: [],
        waiting: [],
        tree: {},
        calls: new Map(),
        cool: new Map(),
        hold: new Map(),
        locks: new Set(),
        initialized: false,
        paused: undefined
      });
    },
    pauseTimers(o, r, cancel = false) {
      const q = this.q;
      q.timers = q.timers.filter((t) => {
        if (t.actor !== o.id || t.plan !== r.id || t.policy === 'object') return true;
        if (cancel) this.cancelNotice(o, r, t);
        else r.timers.push({ ...t, remaining: B.seconds(t.due - q.time) });
        return false;
      });
    },
    cancelNotice(o, r, t) {
      const left = B.seconds(t.due - this.q.time);
      this.record('cancel', '取消「' + (t.name || '计时') + '」 · 剩余 ' + left + ' 秒', {
        actor: o.id,
        plan: r.id,
        edge: t.edge,
        stepId: t.stepId,
        due: t.due,
        remaining: left,
        uid: t.uid
      });
    },
    unfreeze(timers) {
      for (const t of timers) {
        t.due = B.nowPlus(this.q.time, t.remaining);
        delete t.remaining;
        this.q.timers.push(t);
      }
      timers.length = 0;
    },
    resume(o, r) {
      const p = this.map.behaviorPlans.get(r.id);
      const valid =
        (!r.paused.target || r.target.id === r.paused.target) &&
        (!p.resumeRuleId || B.evaluateCondition(this.d, p.resumeRuleId, this.context(o, r)).value === true);
      const mode = valid ? p.resume || 'decide' : 'restart';
      this.record('resume', p.name + ' · ' + (valid ? '' : '原目标或条件已失效，') + B.resumeModes[mode], {
        ...this.actorState(o, r),
        mode
      });
      if (mode === 'follow' && p.followId && p.followId !== r.id) {
        this.enable(o, r.id, false);
        this.enable(o, p.followId, true);
        return;
      }
      if (mode === 'restart') {
        const source = B.inputValues(this.s, p.id, o, { shared: o.shared, public: this.q.public });
        this.cancelRun(o, r);
        r.values = source.values;
        for (const a of o.values || []) if (r.values.has(a.inputId)) r.values.set(a.inputId, a.value);
      } else {
        const dt = B.seconds(this.q.time - r.paused.at);
        for (const layer of r.path) layer.entered = B.seconds(layer.entered + dt);
        for (const [k, v] of r.hold) r.hold.set(k, B.seconds(v + dt));
        for (const [k, v] of r.cool) r.cool.set(k, B.seconds(v + dt));
        for (const item of r.waiting) {
          shiftClock(item, dt);
          if (item.until != null) item.until = B.seconds(item.until + dt);
        }
        for (const frame of r.calls.values()) shiftClock(frame, dt);
        shiftClock(r.tree, dt);
        this.unfreeze(r.timers);
        if (mode === 'continue') {
          if (r.paused.motion) {
            const m = (o.motion = r.paused.motion);
            for (const k of ['started', 'retry', 'next']) if (m[k] != null) m[k] = B.nowPlus(m[k], dt);
            // Another plan may have moved the actor while this one was paused.
            delete m.path;
            if (m.mode === 'route') m.rejoin = true;
          }
          if (r.paused.turn) o.turn = r.paused.turn;
        }
        if (mode === 'decide') {
          r.tree = {};
          r.calls.clear();
          r.waiting = [];
          r.locks.clear();
          if (o.motion?.plan === r.id) delete o.motion;
        }
        delete r.paused;
      }
    },
    channelContest(o) {
      const entries = o.runs
        .filter((r) => r.enabled)
        .map((r) => {
          const p = this.map.behaviorPlans.get(r.id);
          const restricted = p.interruptEventId || p.interruptPlanId;
          const allowed =
            o.inbox.some((e) => e.eventId === p.interruptEventId) ||
            o.runs.some((a) => a.id === p.interruptPlanId && a.enabled);
          const at = r.at || this.map.machines.get(r.main)?.initialId;
          const protect = !!(r.locks.size || (restricted && !allowed));
          return { id: r.id, at, protect };
        });
      const active = o.runs.filter((r) => r.active).map((r) => r.id);
      return B.contend(this.d, entries, active);
    },
    on_arbitrate() {
      const q = this.q;
      if (this.options.nested) {
        for (const o of q.actors) for (const r of o.runs) r.active = r.enabled;
        return;
      }
      const cleanup = [];
      for (const o of q.actors) {
        if (!o.active) continue;
        const contest = this.channelContest(o);
        o.channels = contest.used;
        for (const loser of contest.losers) {
          const r = this.run(o, loser.id);
          const reason = loser.reason;
          const step = r.waiting.find((w) => w.stepId);
          const action = this.map.behaviorSteps.get(step?.stepId)?.interrupt || loser.action;
          if (r.active || r.blocked !== reason)
            this.record(
              'interrupt',
              this.map.behaviorPlans.get(r.id).name + ' · ' + reason + '，' + B.interrupts[action],
              { ...this.actorState(o, r), ...loser, action, interrupted: r.active }
            );
          r.blocked = reason;
          if (!r.active) continue;
          for (const layer of r.path.slice().reverse()) cleanup.push(this.chainFor(o, r, layer, 'interrupt'));
          if (action === 'cancel') this.cancelRun(o, r);
          else {
            this.pauseTimers(o, r);
            r.paused = { at: q.time, target: r.target.id };
            for (const key of ['motion', 'turn'])
              if (o[key]?.plan === r.id) {
                r.paused[key] = o[key];
                delete o[key];
              }
            r.active = false;
          }
        }
        for (const id of contest.winners) {
          const r = this.run(o, id);
          if (r.paused) this.resume(o, r);
          delete r.blocked;
          r.active = r.enabled;
        }
      }
      this.prepend(...cleanup);
    },
    write(o, r, i, value, external = false) {
      if (!B.accepts(i, value)) throw Error('「' + (i?.name || '输入') + '」类型不符');
      const before = r.values.get(i.id);
      if (!B.equal(before, value)) {
        if (!external) this.q.soon = true;
        this.record('write', i.name + ' · ' + B.fmt(before) + ' → ' + B.fmt(value), {
          ...this.actorState(o, r),
          inputId: i.id,
          before,
          value,
          external,
          stepId: this.current?.ids?.[0]
        });
      }
      r.values.set(i.id, value);
      if (!['shared', 'public'].includes(i.scope)) return;
      const key = i.sharedKey || i.name,
        table = i.scope === 'public' ? this.q.public : o.shared;
      table.set(key, value);
      for (const peer of i.scope === 'public' ? this.q.actors : [o])
        for (const plan of peer.runs)
          for (const field of this.chart(plan.main).inputs) {
            if (field.scope === i.scope && (field.sharedKey || field.name) === key && B.accepts(field, value))
              plan.values.set(field.id, value);
          }
      if (!external) this.onWrite?.(o, r, i, value);
    },
    on_prepare() {
      const init = [],
        proposals = [],
        effects = [];
      for (const o of this.q.actors)
        for (const r of o.runs)
          if (o.active && r.active) {
            const m = this.map.machines.get(r.main);
            if (!m) throw Error(o.name + ' · 方案缺少主图');
            if (!r.initialized) {
              r.initialized = true;
              if (B.chartType(m) === 'state') {
                const start =
                  (o.solutionId === r.id || !o.solutionId) &&
                  o.initialId &&
                  this.map.states.get(o.initialId)?.machineId === m.id
                    ? o.initialId
                    : m.initialId;
                init.push(this.job('enter', o, r, { at: start, machineId: m.id, initial: true }));
              } else if (m.sampling === 'interval') {
                this.schedule(this.job('pulse', o, r), m.interval || 1, {
                  actor: o.id,
                  plan: r.id,
                  interval: m.interval || 1,
                  name: m.name
                });
              }
            }
            if (B.chartType(m) === 'state') {
              proposals.push(this.job('consider', o, r));
              effects.push(this.job('apply', o, r));
            } else if (B.chartType(m) !== 'sequence') {
              effects.push(this.job('evaluate', o, r, { machineId: m.id, root: true }));
            }
          }
      this.prepend(...init, ...proposals, ...effects);
    },
    on_pulse(o, r) {
      r.pulse = true;
    },
    on_ready(o, r, job) {
      r.ready.push(job.resume);
    },
    on_due(o, r, job) {
      r.due.add(job.edge);
      this.record('timer', '计时到期 · ' + job.name, { edge: job.edge });
    }
  });
});
