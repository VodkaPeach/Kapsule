'use strict';
window.SB.readerModule(() => {
  const B = window.SB,
    L = window.LD;
  const position = (o) => ({ x: o.x, y: o.y, angle: o.angle, speed: o.speed });
  const manualChange = (o, r, before, value) => ({ actor: o.id, plan: r?.id, before, value });
  const memoryKey = (sense, target) => JSON.stringify([sense, target]);
  const point = (o) => [o.x, o.y];
  const now = (sim) => sim.q.time;
  const bounds = (v, max) => Math.min(max, Math.max(0, v));
  function sceneSpace(config) {
    const rows = config.objects
      .filter((a) => ['wall', 'obstacle'].includes(a.kind) && a.enabled !== false)
      .map((o) => ({
        ...o,
        angle: o.angle || 0,
        kind: 'rect',
        w: o.w || 1,
        h: o.h || 1,
        blockEnemy: o.blockMove !== false,
        blockPlayer: o.blockMove !== false,
        blockSight: o.blockSight !== false
      }));
    return L.space({ rows, level: { grid: config.scene.grid || 1 } });
  }
  Object.assign(B.Simulation.prototype, {
    prepareWorld() {
      this.world = sceneSpace(this.config);
      this.zones = this.config.objects.filter((a) => a.kind === 'zone' && a.enabled !== false);
      this.q.occupied = new Set();
    },
    place(o, values, clamp = true) {
      for (const key of ['x', 'y', 'angle', 'speed']) if (Number.isFinite(values[key])) o[key] = values[key];
      if (clamp) {
        o.x = bounds(o.x, this.scene.width || 32);
        o.y = bounds(o.y, this.scene.height || 18);
      }
      const last = o.tracks.at(-1);
      if (!last || Math.hypot(last[0] - o.x, last[1] - o.y) > 0.01) {
        o.tracks.push(point(o));
        if (o.tracks.length > 120) o.tracks.shift();
      }
    },
    aim(o, r, a) {
      const name = a.destination?.trim();
      if (!name || ['目标', '最后位置', '当前目标'].includes(name)) return r.target.known;
      const pair = name.split(/[,，\s]+/).map(Number);
      if (pair.length === 2 && pair.every(Number.isFinite)) return { x: pair[0], y: pair[1] };
      const matches = (v) => v?.id === name || v?.name === name;
      return (
        [...r.senses.values(), ...r.reports].map((m) => m.known).find(matches) ||
        this.config.objects.find((v) => !B.isActor(v) && matches(v))
      );
    },
    steer(o, r, a, serial) {
      const target = this.aim(o, r, a),
        route = a.route
          ? this.config.objects.find((v) => v.kind === 'route' && [v.id, v.name].includes(a.route))
          : this.objects.get(o.routeId);
      if (a.kind === 'face') {
        if (target) o.angle = L.heading(point(o), point(target));
        return !!target;
      }
      if (a.kind === 'route' ? !route : !target) return false;
      if (o.motion?.step !== a.id)
        o.motion = {
          step: a.id,
          plan: r.id,
          serial,
          index: 0,
          routeId: a.kind === 'route' ? route.id : undefined
        };
      o.motion.speed = a.speed ?? o.speed;
      return true;
    },
    moveObjects(dt) {
      if (this.scene.mode !== 'space') return;
      for (const o of this.q.actors) {
        if (!o.active) continue;
        if (!o.motion && o.routeId && !o.routeEnded) o.motion = { index: 0, routeId: o.routeId };
        const motion = o.motion;
        if (!motion) continue;
        const r = motion.plan && this.run(o, motion.plan);
        if (r && !r.active) continue;
        const a = this.map.behaviorSteps.get(motion.step);
        const route = this.objects.get(motion.routeId);
        let budget = (motion.speed ?? o.speed) * dt;
        const points = route?.points;
        for (let n = 0; budget > 1e-8 && n <= (points?.length ?? 0); n++) {
          const end = points ? points[motion.index] : a && this.aim(o, r, a);
          if (!end) break;
          const start = point(o),
            target = Array.isArray(end) ? end : point(end);
          const d = L.dist(start, target),
            gap = a?.kind === 'distance' ? a.distance || 0 : 0,
            remaining = d - gap;
          if (Math.abs(remaining) > 1e-7 && d > 0) {
            const travel = Math.sign(remaining) * Math.min(Math.abs(remaining), budget),
              step = L.pointAt(start, target, travel / d);
            o.angle = L.heading(start, step);
            const hit = L.blocked(this.world, start, step, o.kind === 'player' ? 'player' : 'enemy', o.id);
            if (hit) {
              if (motion.blocked !== hit.id)
                this.record('blocked', o.name + ' 被「' + hit.name + '」挡住', { actor: o.id, by: hit.id });
              motion.blocked = hit.id;
              break;
            }
            delete motion.blocked;
            this.place(o, { x: B.seconds(step[0]), y: B.seconds(step[1]) });
            budget -= Math.abs(travel);
            if (Math.abs(remaining) > Math.abs(travel) + 1e-7) break;
          }
          if (points && ++motion.index < points.length) continue;
          if (points && (o.loop ?? route.loop)) {
            motion.index = 0;
            continue;
          }
          if (points) o.routeEnded = true;
          if (r) {
            r.results.push('success');
            this.topic(o, r, 'done', { stepId: motion.step });
          }
          delete o.motion;
          break;
        }
      }
    },
    event(o, id, extra = {}) {
      const input = this.map.behaviorInputs.get(id);
      if (!o?.active || input?.kind !== 'event') return;
      const base = (a) => {
        while (a?.baseId) a = this.map.behaviorInputs.get(a.baseId);
        return a?.id;
      };
      // A public event uses an explicit key. Equal display names alone never join two plans.
      const key = input.sharedKey?.trim();
      const listeners =
        key || !this.run(o, input.planId)
          ? this.d.behaviorInputs.filter(
              (a) =>
                a.kind === 'event' &&
                this.run(o, a.planId) &&
                (key ? a.sharedKey?.trim() === key : base(a) === base(input))
            )
          : [];
      const messages = (listeners.length ? listeners : [input]).map((listener) => ({
        ...extra,
        id: listener.id,
        eventId: listener.id,
        receiver: o.id,
        time: this.q.time,
        payload: B.payload(this.d, listener.id, extra.payload)
      }));
      for (const msg of messages) {
        const listener = this.map.behaviorInputs.get(msg.id);
        o.inbox.push(msg);
        this.record('event', o.name + ' · ' + listener.name, {
          ...msg,
          actor: o.id,
          plan: listener.planId
        });
      }
    },
    topic(o, r, topic, extra = {}, preferred) {
      const ids = new Set(preferred ? [preferred] : []);
      for (const i of this.chart(r.main).inputs)
        if (i.kind === 'event' && i.topic === topic && (!preferred || i.id === preferred)) ids.add(i.id);
      for (const id of ids) this.event(o, id, { ...extra, topic });
    },
    on_input(o, _, job) {
      const { row: a, origin } = job,
        manual = origin === 'manual';
      if (!o) return;
      const i = this.map.behaviorInputs.get(a.inputId);
      const owner =
        a.solutionId ||
        i?.planId ||
        this.map.behaviorSenses.get(a.senseId)?.planId ||
        this.map.machines.get(this.map.states.get(a.stateId)?.machineId)?.planId;
      const r = this.run(o, owner);
      const data = { actor: o.id, plan: r?.id, manual, origin, input: a.id };
      if (a.kind === 'event') {
        this.event(o, a.eventId, {
          ...data,
          source: a.sourceId || o.id,
          target: a.subjectId,
          payload: a.payload
        });
        return;
      }
      let before,
        value = a.value;
      switch (a.kind) {
        case 'position':
          before = position(o);
          this.place(o, a, this.scene.mode === 'space');
          value = position(o);
          break;
        case 'enable':
          before = !!r?.enabled;
          this.enable(o, a.solutionId, a.value);
          break;
        case 'timer': {
          const t = this.q.timers.find(
            (t) =>
              t.actor === o.id &&
              (!a.solutionId || t.plan === a.solutionId) &&
              (a.stepId ? t.stepId === a.stepId : t.edge === a.transitionId)
          );
          if (!t) return this.halt('未找到正在运行的计时器 · ' + a.name);
          return this.changeTimer(t.uid, a.value, false);
        }
        case 'answer': {
          const id = a.transitionId || a.nodeId || a.stepId;
          const scope = r || o.runs[0];
          if (scope) {
            scope.presets ??= new Map();
            before = scope.presets.get(id);
            scope.presets.set(id, value);
          } else {
            before = this.q.presets.get(id);
            this.q.presets.set(id, value);
          }
          break;
        }
        default: {
          if (!r) throw Error('「' + o.name + '」未启用该输入所属的行为');
          if (a.kind === 'value') {
            before = r.values.get(a.inputId);
            this.write(o, r, i, value, true);
          } else if (a.kind === 'state') {
            before = r.at;
            value = a.stateId;
            r.forced.push(a.stateId);
          } else if (a.kind === 'sense') {
            const key = memoryKey(a.senseId, a.subjectId);
            before = r.given.get(key);
            if (a.value === undefined) r.given.delete(key);
            else r.given.set(key, value);
          } else if (a.kind === 'target') {
            const target = this.actor(a.subjectId);
            before = r.target.id;
            value = target?.id;
            r.target = target
              ? {
                  id: target.id,
                  known: { id: target.id, name: target.name, ...position(target) },
                  since: this.q.time,
                  ids: [target.id],
                  manual: true
                }
              : {};
            r.released = !target;
          } else if (a.kind === 'forget') {
            before = r.senses.size;
            r.senses.clear();
            r.reports = [];
            r.target = {};
            r.given.clear();
            value = 0;
          }
        }
      }
      this.record('edit', (manual ? '临时修改 · ' : '') + (a.name || B.signalTypes[a.kind]), {
        ...data,
        ...manualChange(o, r, before, value),
        field: a.kind,
        inputId: a.inputId
      });
    },
    on_delivery(o, _, job) {
      this.event(o, job.message.eventId, job.message);
    },
    on_sense() {
      const q = this.q;
      for (const o of q.actors)
        if (o.active) {
          o.stateId = o.runs.find((r) => r.active)?.at || o.runs[0]?.at;
          o.state = this.map.states.get(o.stateId)?.name;
          if (this.scene.mode === 'space')
            for (const zone of this.zones) {
              const key = JSON.stringify([o.id, zone.id]);
              if (
                !L.inRange(
                  this.world,
                  zone,
                  { shape: 'rect', w: zone.w || 2, h: zone.h || 2, block: 'none' },
                  point(o)
                )
              ) {
                q.occupied.delete(key);
                continue;
              }
              if (!q.occupied.has(key)) {
                q.occupied.add(key);
                this.event(this.actor(zone.receiverId) || o, zone.eventId, {
                  source: o.id,
                  position: position(o),
                  zoneId: zone.id
                });
              }
            }
        }
      if (this.options.nested) return;
      q.reports = q.reports.filter((report) => report.expires > q.time);
      for (const o of q.actors) if (o.active) for (const r of o.runs) if (r.enabled) this.observe(o, r);
      for (const o of q.actors)
        if (o.active)
          for (const r of o.runs)
            if (r.enabled) {
              const teams = this.rows('behaviorTeams', r);
              r.reports = teams.flatMap((team) =>
                q.reports
                  .filter((v) => v.by !== o.id)
                  .map((v) => B.teamMemory(team, v, q.time))
                  .filter(Boolean)
              );
              if (r.target.manual && this.actor(r.target.id)?.active === false) r.target = {};
              const rule = this.rows('behaviorTargets', r)[0];
              if (rule && !r.target.manual && !r.released) this.pickTarget(o, r, rule);
            }
    },
    observe(o, r) {
      const time = now(this),
        q = this.q;
      for (const sense of this.rows('behaviorSenses', r)) {
        for (const target of q.actors) {
          if (o === target) continue;
          const key = memoryKey(sense.id, target.id),
            prev = r.senses.get(key);
          const seen =
            r.given.get(key) ??
            (this.scene.mode === 'space' &&
              B.senseHit(this.s, { ...o, stateId: r.at }, sense, target, this.worldFor?.(o) || this.world));
          if (!prev && !seen) continue;
          const memo = B.perceive(sense, prev, { time, seen, target, start: B.seconds(time - q.dt) });
          if (!memo.known && !memo.tracking && !memo.level && !prev?.known) {
            r.senses.delete(key);
            continue;
          }
          memo.senseId = sense.id;
          memo.targetId = target.id;
          r.senses.set(key, memo);
          if (sense.levelName) {
            const input = this.chart(r.main).inputs.find(
              (i) => i.name === sense.levelName && B.numericKinds.includes(i.kind)
            );
            if (input) this.write(o, r, input, memo.level, true);
          }
          for (const e of memo.events) {
            const start = ['found', 'again'].includes(e.topic);
            const details = {
              source: target.id,
              known: memo.known,
              position: memo.known && position(memo.known),
              senseId: sense.id,
              confidence: memo.confidence,
              level: memo.level
            };
            if (e.topic !== 'sensed')
              this.record('sense', o.name + ' · ' + sense.name + ' · ' + (B.topics[e.topic] || '遗忘'), {
                ...details,
                actor: o.id,
                plan: r.id,
                topic: e.topic
              });
            if (start) r.released = false;
            if (start && sense.eventId) this.topic(o, r, e.topic, details, sense.eventId);
            else if (e.topic !== 'forgotten' && (e.topic !== 'sensed' || q.dt > 0))
              this.topic(o, r, e.topic, details);
            if (
              e.topic === 'again' &&
              sense.eventId &&
              this.map.behaviorInputs.get(sense.eventId)?.topic !== 'again'
            )
              this.topic(o, r, 'again', details);
          }
          if (memo.seen && memo.tracking)
            for (const team of this.rows('behaviorTeams', r)) {
              const report = B.reportTeam(team, o, memo);
              const i = q.reports.findIndex(
                (a) => a.by === o.id && a.team === report.team && a.target?.id === report.target?.id
              );
              if (i === -1) q.reports.push(report);
              else q.reports[i] = report;
            }
        }
      }
    },
    pickTarget(o, r, rule, force = false) {
      const previous = r.target;
      const candidate = B.chooseTargets(
        rule,
        { ...this.context(o, r), force, memory: [...r.senses.values()], reports: r.reports, ignore: r.ignore },
        previous
      );
      r.target = candidate;
      if (previous.id !== candidate.id)
        this.record('target', o.name + ' · ' + (candidate.known?.name || '放弃目标') + ' · ' + candidate.why, {
          actor: o.id,
          plan: r.id,
          before: previous.id,
          value: candidate.id,
          scores: candidate.scores
        });
      return candidate;
    }
  });
  B.sceneSpace = sceneSpace;
});
