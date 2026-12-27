'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const stepUnits = {
    time: '按秒推进',
    operation: '一个操作',
    event: '下个事件',
    decision: '一轮决策',
    condition: '下个条件',
    transition: '下次转换',
    node: '树节点',
    step: '执行步骤',
    into: '进入子行为',
    over: '越过子行为',
    out: '运行到返回'
  };
  const stamp = (a, b) => a.due - b.due || a.uid - b.uid;
  const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const nowPlus = (t, s) => B.seconds(t + Math.max(0, s || 0));
  // Only q contains mutable execution state. Its pending work is data, never closures or a browser timer.
  class Simulation {
    constructor(s, source, options = {}) {
      this.s = s;
      this.d = s.behavior;
      this.options = options;
      const config = typeof source === 'string' ? B.readScene(this.d, source) : structuredClone(source);
      this.config = config;
      this.scene = config.scene;
      this.map = Object.fromEntries(B.collections.map((k) => [k, B.byId(this.d[k])]));
      this.caps = B.byId(s.items);
      this.objects = B.byId(config.objects);
      this.charts = new Map();
      this.groups = new Map();
      this.log = [];
      this.past = [];
      this.commands = [];
      this.delta = Math.max(0.000001, B.seconds(config.scene.delta || 0.1));
      this.q = {
        time: 0,
        round: 0,
        serial: 0,
        op: 0,
        instant: 0,
        trail: [],
        lastMove: 0,
        beat: 0,
        soon: true,
        public: new Map(options.public),
        actors: [],
        jobs: [],
        timers: [],
        reports: [],
        presets: new Map(options.answers),
        seed: String(options.seed ?? this.scene.seed ?? 1),
        mode: options.mode || this.scene.answers || 'interactive'
      };
      this.prepareWorld();
      for (const a of config.objects.filter(B.isActor).sort(byId)) this.addActor(a);
      for (const row of B.ordered(config.signals)) if (!row.preset) this.enqueue(row, 'sequence');
      if (!options.defer) this.advance(0);
    }
    chart(id) {
      if (!this.charts.has(id)) this.charts.set(id, B.scene(this.d, id));
      return this.charts.get(id);
    }
    actor(id) {
      return B.find(this.q.actors, id);
    }
    run(o, id) {
      return id ? B.find(o.runs, id) : o.runs[0];
    }
    addActor(def) {
      const cap = this.caps.get(def.capsuleId);
      const o = {
        angle: 0,
        speed: 0,
        tags: cap?.tags || [],
        ...structuredClone(def),
        shared: new Map(),
        runs: [],
        teams: [],
        inbox: [],
        tracks: [[def.x, def.y]],
        active: def.enabled !== false
      };
      this.q.actors.push(o);
      for (const id of B.actorPlans(this.s, o)) this.createRun(o, id);
      return o;
    }
    createRun(o, id) {
      const p = this.map.behaviorPlans.get(id);
      if (!p) throw Error('未找到行为方案');
      const { values, details } = B.inputValues(this.s, p.id, o, { shared: o.shared, public: this.q.public });
      for (const a of o.values || [])
        if (this.map.behaviorInputs.get(a.inputId)?.planId === id) values.set(a.inputId, a.value);
      const r = {
        id,
        main: p.mainId,
        enabled: true,
        active: false,
        values,
        details,
        draws: new Map(),
        senses: new Map(),
        given: new Map(),
        reports: [],
        ignore: new Map(),
        target: {},
        answers: new Map(),
        path: [],
        saved: new Map(),
        cool: new Map(),
        waiting: [],
        timers: [],
        results: [],
        calls: new Map(),
        due: new Set(),
        forced: [],
        ready: [],
        locks: new Set(),
        hold: new Map(),
        tree: {},
        count: 0
      };
      o.runs.push(r);
      o.runs.sort(byId);
      for (const row of this.rows('behaviorTeams', r)) if (!o.teams.includes(row.name)) o.teams.push(row.name);
      return r;
    }
    rows(k, r) {
      if (!this.groups.has(k)) this.groups.set(k, new Map());
      const group = this.groups.get(k);
      if (!group.has(r.id)) group.set(r.id, B.planRows(this.d, k, r.id));
      return group.get(r.id);
    }
    actorState(o, r) {
      return { actor: o.id, plan: r?.id };
    }
    context(o, r, layer = r.path[0]) {
      const q = this.q;
      return {
        time: q.time,
        elapsed: B.seconds(q.time - (layer?.entered ?? 0)),
        stateId: layer?.at,
        path: r.path.map((a) => a.at),
        inbox: o.inbox,
        events: o.inbox,
        payload: o.inbox[0]?.payload,
        objectId: o.id,
        streamId: o.streamId || o.id,
        self: o,
        target: r.target.known,
        objects: q.actors,
        values: r.values,
        seed: q.seed,
        answers: new Map([...q.presets, ...(r.presets || []), ...r.answers])
      };
    }
    job(kind, o, r, data = {}) {
      return { kind, actor: o?.id, plan: r?.id, ...data };
    }
    prepend(...jobs) {
      this.q.jobs.unshift(...jobs.filter(Boolean));
    }
    next(kind, o, r, data) {
      this.prepend(this.job(kind, o, r, data));
    }
    record(kind, text, data = {}) {
      const q = this.q,
        task = this.current;
      const entry = {
        kind,
        text,
        time: q.time,
        round: q.round,
        op: q.op,
        actor: task?.actor,
        plan: task?.plan,
        ...data
      };
      if (kind === 'stop' && data.kind) {
        entry.stopKind = data.kind;
        entry.kind = 'stop';
      }
      this.log.push(entry);
      if (this.options.logLimit && this.log.length > this.options.logLimit)
        this.log.splice(0, this.log.length - this.options.logLimit);
      this.onRecord?.(entry);
      return entry;
    }
    halt(reason, data = {}) {
      this.q.stop = { reason, ...data };
      this.record('stop', reason, data);
    }
    ask(o, r, key, question, kind = 'answer') {
      const q = this.q;
      if (q.mode === 'strict') return this.halt('缺少自动判断 · ' + question, { key, kind: 'missing' });
      q.pending = { actor: o.id, plan: r.id, key, question, kind };
      this.prepend(this.current);
      this.record('ask', question, { key });
    }
    answer(value) {
      const q = this.q,
        p = q.pending;
      if (!p) throw Error('当前没有待回答的问题');
      this.savePoint();
      const r = this.run(this.actor(p.actor), p.plan);
      r.answers.set(p.key, value);
      delete q.pending;
      this.commands.push({ kind: 'answer', op: q.op, time: q.time, value, key: p.key });
      this.record('answer', p.question + ' · ' + B.valueText(value), {
        actor: p.actor,
        plan: p.plan,
        key: p.key,
        value,
        manual: true
      });
    }
    schedule(task, seconds, fields = {}) {
      const q = this.q,
        timer = { uid: ++q.serial, due: nowPlus(q.time, seconds), duration: seconds || 0, task, ...fields };
      q.timers.push(timer);
      return timer;
    }
    enqueue(row, origin = 'manual') {
      if (!Number.isFinite(row.time ?? 0) || (row.time ?? 0) < 0) throw Error('发送时间应为非负秒数');
      const err = B.signalIssue(this.d, row, this.objects);
      if (err) throw Error(row.name + ' · ' + err);
      return this.schedule(
        { kind: 'input', actor: row.receiverId, row: structuredClone(row), origin },
        row.time,
        { interval: row.interval, count: row.count || 1 }
      );
    }
    inject(rows, origin = 'manual') {
      const list = Array.isArray(rows) ? rows : [rows];
      const q = this.q,
        n = q.timers.length,
        serial = q.serial;
      this.savePoint();
      try {
        for (const row of list) this.enqueue(row, origin);
      } catch (err) {
        q.timers.length = n;
        q.serial = serial;
        throw err;
      }
      if (!q.jobs.length) {
        q.instant = 0;
        q.trail = [];
      }
      this.commands.push({ kind: 'inject', op: q.op, time: q.time, rows: structuredClone(list), origin });
    }
    changeTimer(uid, remaining, manual = true) {
      if (!Number.isFinite(remaining) || remaining < 0) throw Error('请填写非负的剩余秒数');
      const t = this.q.timers.find((t) => t.uid === uid);
      if (!t) throw Error('该计时已结束');
      this.savePoint();
      const before = B.seconds(t.due - this.q.time);
      t.due = nowPlus(this.q.time, remaining);
      const owner = t.actor && this.actor(t.actor);
      if (owner && t.plan)
        for (const w of this.run(owner, t.plan)?.waiting || []) {
          if (w.clock === uid) w.deadline = t.due;
          if (w.alarm === uid) w.until = t.due;
        }
      if (manual)
        this.commands.push({
          kind: 'timer',
          op: this.q.op,
          time: this.q.time,
          uid,
          remaining,
          actor: t.actor,
          plan: t.plan,
          edge: t.edge,
          stepId: t.stepId
        });
      this.record('edit', '计时剩余 ' + before + ' 秒 → ' + remaining + ' 秒', {
        uid,
        before,
        value: remaining,
        manual
      });
    }
    savePoint() {
      if (!this.options.history) return;
      this.past.push(this.snapshot());
      if (this.past.length > this.options.history) this.past.shift();
    }
    snapshot() {
      return { q: structuredClone(this.q), logLength: this.log.length, commandLength: this.commands.length };
    }
    restore(point) {
      this.q = structuredClone(point.q);
      this.log.length = point.logLength;
      this.commands.length = point.commandLength;
      this.afterRestore?.();
    }
    back() {
      const point = this.past.pop();
      if (!point) return false;
      this.restore(point);
      return true;
    }
    nextDue() {
      const q = this.q;
      if (q.jobs.length || q.soon) return q.time;
      let due = Infinity;
      for (const t of q.timers) due = Math.min(due, t.due);
      if (this.needsBeat())
        due = Math.min(due, B.seconds((Math.floor(q.time / this.delta + 1e-7) + 1) * this.delta));
      return due;
    }
    needsBeat() {
      if (this.scene.mode === 'space' || this.options.clock) return true;
      for (const o of this.q.actors)
        for (const r of o.runs)
          if (r.active) {
            if (
              r.waiting.length ||
              [...r.senses.values()].some((m) => m.known) ||
              r.calls.size ||
              r.path.some((a) => a.continuous)
            )
              return true;
            if (
              this.map.machines.get(r.main)?.kind === 'tree' &&
              !['event', 'interval'].includes(this.map.machines.get(r.main).sampling)
            )
              return true;
          }
      return false;
    }
    beginRound(time) {
      const q = this.q,
        advanced = time > q.time;
      if (advanced) {
        q.instant = 0;
        q.trail = [];
      }
      q.time = time;
      q.soon = false;
      if (++q.instant > 64)
        return this.halt('同一时刻连续执行了 64 轮，已暂停 · ' + q.trail.join(' → '), { path: [...q.trail] });
      q.round++;
      const dt = B.seconds(time - q.lastMove);
      q.lastMove = time;
      q.dt = dt;
      for (const o of q.actors) {
        o.inbox = [];
        for (const r of o.runs) {
          r.due.clear();
          r.ready = [];
          r.results = [];
        }
      }
      this.beforeRound?.(time, dt);
      if (dt > 0) this.moveObjects(dt);
      const pending = q.timers.filter((a) => a.due <= time).sort(stamp);
      q.timers = q.timers.filter((a) => a.due > time);
      for (const t of pending) {
        q.jobs.push({ ...t.task, timerId: t.uid });
        if (t.interval && (t.count === undefined || t.count > 1)) {
          t.due = nowPlus(time, t.interval);
          if (t.count) t.count--;
          q.timers.push(t);
        }
      }
      q.jobs.push({ kind: 'sense' }, { kind: 'arbitrate' }, { kind: 'prepare' }, { kind: 'finish' });
    }
    perform(limit = Infinity) {
      const q = this.q;
      if (q.pending || q.stop || this.paused) return false;
      const due = this.nextDue();
      if (this.stopBefore?.(due, limit)) return false;
      if (due > limit || !Number.isFinite(due)) return false;
      this.savePoint();
      q.op++;
      if (!q.jobs.length) this.beginRound(due);
      const job = q.jobs.shift();
      if (!job) {
        if (q.stop) this.afterOperation?.({ kind: 'stop' });
        return false;
      }
      this.current = job;
      const o = job.actor && this.actor(job.actor),
        r = job.plan && this.run(o, job.plan);
      try {
        const fn = this['on_' + job.kind];
        if (!fn) throw Error('无法处理的推演操作 · ' + job.kind);
        fn.call(this, o, r, job);
      } catch (err) {
        this.halt(err.message, { error: true });
        if (this.options.throwErrors) throw err;
      }
      this.current = null;
      this.afterOperation?.(job);
      return true;
    }
    advance(seconds = 0) {
      if (!Number.isFinite(seconds) || seconds < 0) throw Error('请输入非负秒数');
      const q = this.q,
        limit = nowPlus(q.time, seconds);
      let ops = 0;
      while (this.perform(limit)) {
        if (++ops > 1000000) {
          this.halt('单次推进操作过多，请缩短时长或调整间隔。');
          break;
        }
      }
      if (!q.pending && !q.stop && !this.paused && q.time !== limit) {
        this.savePoint();
        q.time = limit;
        q.instant = 0;
        q.trail = [];
      }
      return q;
    }
    step(unit = 'operation', amount = 1) {
      if (unit === 'time') return this.advance(amount);
      const q = this.q,
        limit = nowPlus(q.time, Math.max(1, amount) * 60),
        depth = q.depth || 0;
      for (let i = 0; i < 10000; i++) {
        const n = this.log.length;
        if (!this.perform(limit)) break;
        const events = this.log.slice(n);
        if (unit === 'operation' || events.some((e) => e.kind === unit)) break;
        if (unit === 'into' && events.some((e) => e.kind === 'call')) break;
        if (unit === 'out' && events.some((e) => e.kind === 'return') && (q.depth || 0) < Math.max(depth, 1))
          break;
        if (
          unit === 'over' &&
          (q.depth || 0) <= depth &&
          events.some((e) => ['step', 'return', 'transition', 'node'].includes(e.kind))
        )
          break;
      }
      return q;
    }
    on_finish() {
      const q = this.q;
      this.afterRound?.();
      for (const o of q.actors) for (const r of o.runs) r.answers.clear();
      this.record('decision', '第 ' + q.round + ' 轮决策结束');
    }
  }
  Object.assign(B, { Simulation, stepUnits, nowPlus });
});
