'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const priority = (t) => t.priority ?? 50;
  const order = (a, b) => priority(b.t) - priority(a.t) || b.depth - a.depth || B.byOrder(a.t, b.t);
  const atTime = (q, item) => item?.deadline == null || q.time < item.deadline;
  Object.assign(B.Simulation.prototype, {
    edgeTimer(o, r, layer, t) {
      const name = B.trigger(this.chart(t.machineId), t);
      return this.schedule(this.job('due', o, r, { edge: t.id, name }), B.waitSeconds(t, r), {
        actor: o.id,
        plan: r.id,
        owner: layer.serial,
        edge: t.id,
        interval: t.interval,
        name
      });
    },
    on_enter(o, r, job) {
      const { at, machineId } = job,
        q = this.q,
        sc = this.chart(machineId),
        n = sc.stateMap.get(at);
      if (!n) throw Error('「' + sc.machine.name + '」缺少初始状态或入口');
      if (r.path.some((a) => a.machineId === machineId) || r.path.length >= 64) {
        const path = [...r.path.map((a) => this.map.machines.get(a.machineId).name), sc.machine.name];
        return this.halt('循环调用 · ' + path.join(' → '), { path });
      }
      const layer = { machineId, at, entered: q.time, serial: ++q.serial };
      r.path.push(layer);
      r.at = r.path[0].at;
      const edges = sc.outgoing.get(at) || [];
      const during = sc.actions(at, 'during');
      layer.continuous =
        edges.some((t) => t.trigger === 'condition') ||
        during.some((a) => !['describe', 'call'].includes(a.kind));
      for (const t of edges) if (t.trigger === 'timeout') this.edgeTimer(o, r, layer, t);
      const saved = r.saved.get(at);
      if (saved?.timers?.length) {
        for (const item of saved.timers) {
          item.owner = layer.serial;
          if (item.task.resume) item.task.resume.serial = layer.serial;
        }
        this.unfreeze(saved.timers);
      }
      this.record('enter', '进入「' + n.name + '」', { state: at, machineId, initial: !!job.initial });
      this.notify(o, r, 'enter', { stateId: n.id });
      if (n.final) {
        r.results.push(n.result || n.name);
        q.soon = true;
      }
      const jobs = [this.chainFor(o, r, layer, 'enter')];
      if (n.child && n.linkId) {
        const m = this.map.machines.get(n.linkId);
        const history = job.history || (!job.entryId && n.history && n.history !== 'start' && saved?.path);
        const state = job.entryId || history?.[0] || n.entryId || m.initialId;
        jobs.push(
          this.job('enter', o, r, {
            at: state,
            machineId: n.linkId,
            history: job.history || n.history === 'deep' ? history?.slice(1) : undefined
          })
        );
      }
      this.prepend(...jobs);
    },
    on_consider(o, r) {
      if (!r.active) return;
      const q = this.q;
      delete r.winner;
      if (r.forced.length) {
        const to = r.forced.shift();
        const index = r.path.findIndex((a) => a.machineId === this.map.states.get(to)?.machineId);
        if (index < 0) throw Error('指定状态不属于当前活动的状态图');
        r.winner = { to, depth: index, manual: true, why: '临时指定状态' };
        return;
      }
      const candidates = [];
      for (const [depth, layer] of r.path.entries()) {
        const sc = this.chart(layer.machineId),
          child = this.map.states.get(r.path[depth + 1]?.at);
        if (sc.stateMap.get(layer.at)?.final) continue;
        for (const t of sc.outgoing.get(layer.at) || []) {
          const incoming = o.inbox.filter((e) => e.id === t.eventId);
          let eligible = false;
          switch (t.trigger) {
            case 'condition':
              eligible = true;
              break;
            case 'result': {
              const results = [...r.results, ...(child?.final ? [child.result || child.name] : [])];
              eligible = results.some((a) => !t.result || t.result === a);
              break;
            }
            case 'timeout':
              eligible = r.due.has(t.id);
              break;
            case 'delay':
              if (incoming.length && B.waitSeconds(t, r) > 0) this.edgeTimer(o, r, layer, t);
              eligible = r.due.has(t.id) || (!B.waitSeconds(t, r) && incoming.length > 0);
              break;
            default:
              eligible = !!incoming.length;
          }
          if (!eligible) continue;
          if (r.cool.get(t.id) > q.time) {
            this.record('reject', '尚在冷却 · ' + B.trigger(sc, t), { edge: t.id, until: r.cool.get(t.id) });
            continue;
          }
          candidates.push({ t, depth, event: incoming[0] });
        }
      }
      candidates.sort(order);
      this.prepend(
        ...candidates.map((a, i) =>
          this.job('check', o, r, {
            edge: a.t.id,
            depth: a.depth,
            event: a.event,
            tied: candidates.some((b, j) => i !== j && b.depth === a.depth && priority(a.t) === priority(b.t))
          })
        )
      );
    },
    on_check(o, r, job) {
      const { edge, depth, event } = job,
        q = this.q,
        t = this.map.transitions.get(edge),
        layer = r.path[depth],
        sc = this.chart(t.machineId);
      if (r.winner) {
        this.record('reject', B.trigger(sc, t) + ' · 已采用更优先的转换', {
          edge,
          by: r.winner.edge,
          priority: priority(t),
          tied: job.tied
        });
        return;
      }
      const ctx = this.context(o, r, layer);
      if (event) ctx.payload = event.payload;
      const answer = ctx.answers.get(edge),
        result = B.reason(sc, t, r.values, answer, ctx);
      if (result.ask) return this.ask(o, r, edge, result.why, 'condition');
      const info = {
        edge,
        depth,
        priority: priority(t),
        evidence: result.evidence,
        manual: r.answers.has(edge),
        preset: q.presets.has(edge) || r.presets?.has(edge),
        tied: job.tied
      };
      if (!result.ok) r.hold.delete(edge);
      if (result.ok && t.held) {
        if (!r.hold.has(edge)) {
          r.hold.set(edge, q.time);
          this.schedule(this.job('pulse', o, r), t.held, {
            actor: o.id,
            plan: r.id,
            owner: layer.serial,
            name: '条件连续成立'
          });
        }
        if (q.time < B.nowPlus(r.hold.get(edge), t.held)) {
          result.ok = false;
          result.why += ' · 等待连续成立 ' + t.held + ' 秒';
        }
      }
      if (result.ok && t.chance != null && t.chance < 1) {
        const roll = this.draw(o, r, edge, { id: edge, mode: 'range', low: 0, high: 1 }, []);
        result.ok = roll.value < t.chance;
        result.why += ' · 抽取 ' + B.seconds(roll.value) + (result.ok ? ' < ' : ' ≥ ') + t.chance;
      }
      if (result.ok && t.randomId) {
        const rule = this.map.behaviorRandoms.get(t.randomId);
        const choices = (sc.outgoing.get(layer.at) || []).filter(
          (a) => a.randomId === rule.id && !a.draft && a.trigger === t.trigger && a.eventId === t.eventId
        );
        const selected = (r.selection ??= new Map());
        if (!selected.has(rule.id)) selected.set(rule.id, this.draw(o, r, rule.id, rule, choices));
        const roll = selected.get(rule.id);
        if (roll.error || roll.id !== edge) {
          result.ok = false;
          result.why += ' · ' + (roll.error || '随机选择了其他转换');
        }
      }
      this.record('condition', B.trigger(sc, t) + ' · ' + result.why, { ...info, ok: result.ok });
      if (result.ok) r.winner = { edge, depth, to: t.to, why: result.why };
    },
    leave(o, r, depth) {
      const q = this.q,
        path = r.path.slice();
      for (let i = path.length - 1; i >= depth; i--) {
        const layer = path[i],
          n = this.map.states.get(layer.at),
          saved = { path: path.slice(i + 1).map((a) => a.at), timers: [] };
        r.saved.set(layer.at, saved);
        q.timers = q.timers.filter((t) => {
          if (t.owner !== layer.serial || ['keep', 'object'].includes(t.policy)) return true;
          if (['pause', 'restart'].includes(t.policy)) {
            saved.timers.push({ ...t, remaining: t.policy === 'pause' ? B.seconds(t.due - q.time) : t.duration });
            this.record('pause', '保留计时 · ' + t.name, { uid: t.uid });
          } else this.cancelNotice(o, r, t);
          return false;
        });
        for (const t of this.chart(layer.machineId).outgoing.get(layer.at) || []) r.hold.delete(t.id);
        r.waiting = r.waiting.filter((w) => {
          if (w.serial !== layer.serial || w.survive) return true;
          r.locks.delete(w.stepId);
          r.calls.delete(w.stepId);
          return false;
        });
        if (o.motion?.serial === layer.serial) delete o.motion;
        if (o.turn?.serial === layer.serial) delete o.turn;
        this.record('exit', '离开「' + n.name + '」', { state: n.id });
        this.notify(o, r, 'exit', { stateId: n.id });
      }
      r.path.length = depth;
    },
    on_apply(o, r) {
      if (!r.active) return;
      delete r.selection;
      const win = r.winner;
      if (win) {
        const layer = r.path[win.depth],
          t = this.map.transitions.get(win.edge);
        const retain = t?.retain && layer.at === win.to;
        const jobs = retain
          ? []
          : r.path
              .slice(win.depth)
              .reverse()
              .map((a) => this.chainFor(o, r, a, 'exit'));
        jobs.push(this.job('switch', o, r, { ...win, retain, from: layer.at, machineId: layer.machineId }));
        this.prepend(...jobs);
        return;
      }
      const jobs = [...r.ready];
      r.ready = [];
      const busy = new Set();
      for (const waiter of r.waiting.slice()) {
        busy.add(waiter.serial);
        if (!atTime(this.q, waiter)) {
          this.completeWait(o, r, waiter, 'failure', '执行超时');
          continue;
        }
        jobs.push(this.job('resumeStep', o, r, { waiter }));
      }
      for (const layer of r.path) if (!busy.has(layer.serial)) jobs.push(this.chainFor(o, r, layer, 'during'));
      this.prepend(...jobs);
    },
    on_switch(o, r, job) {
      const q = this.q,
        { from, to, edge, machineId, depth, retain } = job;
      const sc = this.chart(machineId),
        t = sc.edgeMap.get(edge),
        source = sc.stateMap.get(from),
        dest = sc.stateMap.get(to);
      const label = source.name + ' → ' + dest.name;
      const prior = r.path[depth];
      if (!retain) this.leave(o, r, depth);
      if (t?.cooldown) r.cool.set(edge, B.nowPlus(q.time, t.cooldown));
      q.trail.push(o.name + ' · ' + label);
      const jobs = [];
      if (t) jobs.push(this.chainFor(o, r, prior, 'effect', edge));
      if (!retain) {
        jobs.push(this.job('enter', o, r, { machineId, at: to, entryId: t?.entryId }));
        q.soon = true;
      }
      this.prepend(
        ...jobs,
        this.job('arrived', o, r, {
          text: label,
          from,
          to,
          edge,
          priority: t && priority(t),
          manual: job.manual,
          why: job.why
        })
      );
    },
    on_arrived(o, r, { text, from, to, edge, priority, manual, why }) {
      this.record('transition', text, { from, to, edge, priority, manual, why });
      this.onTransition?.(o, r, { from, to, edge });
    }
  });
});
