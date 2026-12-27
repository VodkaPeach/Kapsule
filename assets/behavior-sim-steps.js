'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const policy = (a) => a.timerPolicy || (a.survive ? 'keep' : 'cancel');
  function nextStep(job) {
    if (job.ids.length > 1)
      return { ...job, ids: job.ids.slice(1), delayed: false, resumed: false, timeout: job.timeout };
  }
  Object.assign(B.Simulation.prototype, {
    draw(o, r, key, rule, choices) {
      const ctx = this.context(o, r);
      const roll = B.draw(
        rule,
        choices,
        { ...ctx, nodeId: key, values: B.variables(this.d, r.id, ctx) },
        r.draws.get(key)
      );
      r.draws.set(key, roll.state);
      this.record('random', roll.error || (rule.name || '抽取') + ' · ' + B.valueText(roll.value), {
        key,
        turn: roll.state.turn,
        weights: roll.weights,
        value: roll.value,
        randomKey: roll.key
      });
      return roll;
    },
    notify(o, r, topic, details) {
      for (const i of this.chart(r.main).inputs)
        if (i.kind === 'event' && i.topic === topic) {
          this.deliver(o, r, { inputId: i.id }, details);
        }
    },
    deliver(o, r, a, extra = {}) {
      const eventId = a.inputId || a.waitEventId;
      const input = this.map.behaviorInputs.get(eventId);
      if (!input || input.kind !== 'event') throw Error('请指定发送事件');
      const cause = o.inbox.find((v) => v.id === this.map.transitions.get(r.winner?.edge)?.eventId) || o.inbox[0];
      const event = {
        eventId,
        sender: o.id,
        source: cause?.source || o.id,
        via: cause?.via || [],
        cause: cause?.eventId,
        target: r.target.id,
        participants: [
          ...new Set([...(cause?.participants || []), cause?.source, o.id, r.target.id].filter(Boolean))
        ],
        position: { x: o.x, y: o.y },
        payload: B.payload(this.d, input.id, a.payload),
        ...extra
      };
      const rule = { ...a };
      if (rule.receiver === 'object' && rule.recipient)
        rule.recipient =
          this.q.actors.find((v) => v.name === rule.recipient || v.id === rule.recipient)?.id || rule.recipient;
      const messages = B.dispatch(this.d, event, this.q.actors, rule);
      for (const message of messages) this.schedule({ kind: 'delivery', actor: message.receiver, message }, 0);
      this.onEmit?.(o, r, input, event, a, messages);
      this.record('emit', o.name + ' 发出「' + input.name + '」', {
        eventId: input.id,
        payload: event.payload,
        recipients: messages.map((v) => v.receiver),
        stepId: a.id
      });
    },
    chainFor(o, r, layer, when, owner = layer.at) {
      const sc = this.chart(layer.machineId),
        rows = sc.actions(owner, when);
      if (!rows.length) return;
      return this.job('chain', o, r, {
        machineId: layer.machineId,
        serial: layer.serial,
        when,
        ids: rows.map((a) => a.id)
      });
    },
    ownedTimer(o, r, job, a, duration, task, fields = {}) {
      const carry = policy(a),
        owner = job.serial;
      return this.schedule(task, duration, {
        name: a.text || B.operations[a.kind],
        actor: o.id,
        plan: r.id,
        owner,
        policy: carry,
        stepId: a.id,
        ...fields
      });
    },
    awaitStep(o, r, job, a, extras = {}) {
      const wait = {
        serial: job.serial,
        stepId: a.id,
        chain: nextStep(job),
        survive: ['keep', 'object'].includes(policy(a)),
        ...extras
      };
      const limit = a.deadline ?? job.timeout;
      if (limit != null) {
        wait.deadline = B.nowPlus(this.q.time, limit);
        wait.clock = this.ownedTimer(o, r, job, a, limit, this.job('pulse', o, r)).uid;
      }
      r.waiting.push(wait);
      if (a.protected || a.interrupt === 'protect' || a.interrupt === 'wait') r.locks.add(a.id);
      return wait;
    },
    completeWait(o, r, item, result, reason) {
      r.waiting = r.waiting.filter((w) => w !== item);
      if (item.clock || item.alarm)
        this.q.timers = this.q.timers.filter((t) => t.uid !== item.clock && t.uid !== item.alarm);
      r.calls.delete(item.stepId);
      r.locks.delete(item.stepId);
      this.record('step', reason, { stepId: item.stepId, result });
      this.result(o, r, result, item.stepId);
      if (result !== 'failure' && item.chain) this.prepend(item.chain);
    },
    result(o, r, result, stepId) {
      const event = this.job('result', o, r, { result, stepId });
      if (
        r.path.some((layer) =>
          this.chart(layer.machineId)
            .outgoing.get(layer.at)
            ?.some((t) => t.trigger === 'result' && (!t.result || t.result === result))
        )
      )
        this.schedule(event, 0);
      this.notify(o, r, 'done', { result, stepId });
    },
    on_result(o, r, job) {
      r.results.push(job.result);
    },
    on_resumeStep(o, r, { waiter }) {
      const a = this.map.behaviorSteps.get(waiter.stepId);
      if (!r.waiting.includes(waiter)) return;
      if (a.kind === 'call') {
        this.next('evaluate', o, r, { machineId: a.targetId, stepId: a.id, waiter });
        return;
      }
      if (waiter.manual) {
        const answer = this.context(o, r).answers.get(a.id);
        if (answer == null || answer === 'running') return;
        return this.completeWait(o, r, waiter, answer, B.statuses[answer] || answer);
      }
      if (waiter.until != null && waiter.until > this.q.time) return;
      if (a.kind === 'waitEvent' && !o.inbox.some((e) => e.id === a.waitEventId)) return;
      if (waiter.moving && o.motion?.step === a.id) return;
      const condition = a.completionId && B.evaluateCondition(this.d, a.completionId, this.context(o, r));
      if (condition && condition.value !== true) return;
      this.completeWait(o, r, waiter, 'success', (a.text || B.operations[a.kind]) + ' · 已完成');
    },
    on_fire(o, r, { stepId }) {
      const a = this.map.behaviorSteps.get(stepId);
      this.record('timer', '计时到期 · ' + (a.text || B.operations[a.kind]), { stepId });
      this.deliver(o, r, a);
    },
    on_chain(o, r, job) {
      const q = this.q,
        a = this.map.behaviorSteps.get(job.ids[0]),
        sc = this.chart(job.machineId),
        next = nextStep(job);
      if (!a) return;
      const details = { stepId: a.id, when: job.when, serial: job.serial };
      const name = [B.phases[job.when], this.caps.get(a.capsuleId)?.title || a.text || B.operations[a.kind]].join(
        ' · '
      );
      const finish = (text, info = {}, resume = true) => {
        this.record('step', text ? name + ' · ' + text : name, { ...details, ...info });
        if (resume && next) this.prepend(next);
      };
      if (a.draft) return finish('待完善，已跳过', { skipped: true });
      if (a.ruleId) {
        const gate = B.evaluateCondition(this.d, a.ruleId, this.context(o, r));
        if (gate.value === undefined && !this.context(o, r).answers.has(a.id))
          return this.ask(o, r, a.id, gate.error || '开始条件是否成立？', 'condition');
        if (!(gate.value ?? this.context(o, r).answers.get(a.id)))
          return finish('开始条件不成立', { skipped: true, evidence: gate.evidence });
      }
      if (
        !job.delayed &&
        a.kind === 'timer' &&
        ['pause', 'restart'].includes(policy(a)) &&
        q.timers.some((t) => t.stepId === a.id && t.actor === o.id && t.owner === job.serial)
      )
        return finish('恢复原计时');
      if (a.delay && !job.delayed) {
        const resume = { ...job, delayed: true };
        this.ownedTimer(o, r, job, a, a.delay, this.job('ready', o, r, { resume }));
        return finish('延迟 ' + a.delay + ' 秒', {}, false);
      }
      const ctx = this.context(
        o,
        r,
        r.path.find((layer) => layer.serial === job.serial)
      );
      let duration = a.seconds ?? 0,
        custom,
        value,
        prev;
      if (a.randomId) {
        const roll = this.draw(o, r, a.id, this.map.behaviorRandoms.get(a.randomId), []);
        if (roll.error) return this.halt(roll.error);
        if (!Number.isFinite(roll.value)) return this.halt('执行步骤需要随机数值区间');
        duration = roll.value;
        custom = roll.value;
      }
      if (B.variableOps.includes(a.kind)) {
        const result = B.operation(sc, custom == null ? a : { ...a, value: custom }, ctx);
        if (result.error) return this.halt(result.error, { stepId: a.id });
        this.write(o, r, result.input, result.value);
        this.notify(o, r, 'changed', { inputId: a.inputId, value: result.value });
        return finish(result.input.name + ' · ' + B.fmt(result.before) + ' → ' + B.fmt(result.value), {
          inputId: a.inputId,
          before: result.before,
          value: result.value
        });
      }
      if (['manual', 'external'].includes(a.kind) || ['manual', 'external'].includes(a.execution)) {
        const ans = ctx.answers.get(a.id);
        if (ans === undefined) return this.ask(o, r, a.id, a.text || name, 'step');
        const result = ans === true ? 'success' : ans === false ? 'failure' : ans;
        if (result === 'running') {
          this.awaitStep(o, r, job, a, { manual: true });
          return finish('运行中', { result }, false);
        }
        this.result(o, r, result, a.id);
        return finish(
          B.statuses[result] || result,
          { result, manual: r.answers.has(a.id), preset: q.presets.has(a.id) || r.presets?.has(a.id) },
          result !== 'failure'
        );
      }
      switch (a.kind) {
        case 'call': {
          const waiter = this.awaitStep(o, r, job, a);
          this.next('evaluate', o, r, { machineId: a.targetId, stepId: a.id, waiter, fresh: true });
          return finish('调用子行为', {}, false);
        }
        case 'timer': {
          if (!a.waitEventId) return this.halt('计时步骤缺少到期事件');
          const t = this.ownedTimer(o, r, job, a, duration, this.job('fire', o, r, { stepId: a.id }), {
            interval: a.interval,
            count: a.count || undefined
          });
          return finish(t.due + ' 秒到期', { due: t.due, uid: t.uid });
        }
        case 'waitEvent':
        case 'wait': {
          if (a.kind === 'waitEvent' && o.inbox.some((e) => e.id === a.waitEventId)) break;
          const waiter = this.awaitStep(o, r, job, a);
          if (a.kind === 'wait') {
            waiter.until = B.nowPlus(q.time, duration);
            waiter.alarm = this.ownedTimer(o, r, job, a, duration, this.job('pulse', o, r)).uid;
          }
          return finish(
            a.kind === 'wait' ? '等待 ' + duration + ' 秒' : this.map.behaviorInputs.get(a.waitEventId)?.name,
            {},
            false
          );
        }
        case 'cooldown': {
          const until = r.cool.get(a.id);
          if (until > q.time) return finish('冷却到 ' + until + ' 秒', {}, false);
          r.cool.set(a.id, B.nowPlus(q.time, duration));
          break;
        }
        case 'timeout':
          if (next) next.timeout = duration;
          break;
        case 'emit':
        case 'interact':
          this.deliver(o, r, a);
          break;
        case 'start':
        case 'stop':
          this.enable(o, a.runPlanId, a.kind === 'start');
          break;
        case 'goto':
          if (a.targetStateId) {
            r.forced.push(a.targetStateId);
            q.soon = true;
          }
          break;
        case 'choose':
        case 'switch': {
          const rule = this.map.behaviorTargets.get(a.targetRuleId) || this.rows('behaviorTargets', r)[0];
          if (!rule) return this.halt('请指定目标选择规则');
          prev = r.target.id;
          r.released = false;
          value = this.pickTarget(o, r, rule, a.kind === 'switch').id;
          break;
        }
        case 'release':
        case 'forget':
        case 'ignore': {
          prev = r.target.id;
          if (a.kind === 'ignore' && prev) r.ignore.set(prev, B.nowPlus(q.time, duration));
          if (a.kind === 'forget')
            for (const [key, m] of r.senses) if (!a.senseId || m.senseId === a.senseId) r.senses.delete(key);
          r.target = {};
          r.released = a.kind === 'release';
          break;
        }
        case 'move':
        case 'face':
        case 'route':
        case 'distance': {
          const ok = this.steer(o, r, a, job.serial);
          if (!ok) return finish('没有可用的路线或已知位置', { result: 'failure' }, false);
          if (a.kind !== 'face' && a.when !== 'during' && a.execution !== 'instant') {
            this.awaitStep(o, r, job, a, { moving: true });
            return finish('移动中', {}, false);
          }
          break;
        }
        case 'action':
          if (!a.completionId) this.result(o, r, a.result || 'success', a.id);
          break;
      }
      if (a.execution === 'until' || a.completionId) {
        if (!a.completionId || B.evaluateCondition(this.d, a.completionId, ctx).value !== true) {
          this.awaitStep(o, r, job, a);
          return finish('等待完成条件', {}, false);
        }
      }
      finish(a.kind === 'describe' ? '说明' : undefined, { before: prev, value });
    }
  });
});
