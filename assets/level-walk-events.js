'use strict';
window.LD.readerModule(() => {
  const L = window.LD,
    { xy, round } = L;
  const eps = 1e-7;
  const methods = {
    schedule(task, delay = 0) {
      const q = this.q;
      task.at = round(q.t + delay, 8);
      task.order = ++q.serial;
      let left = 0,
        right = q.queue.length;
      while (left < right) {
        const m = (left + right) >> 1;
        if (q.queue[m].at > task.at) right = m;
        else left = m + 1;
      }
      q.queue.splice(left, 0, task);
    },
    startLevel() {
      const q = this.q;
      if (q.initialized.has(q.levelId)) return;
      q.initialized.add(q.levelId);
      for (const rule of this.rules('timer'))
        this.schedule({ type: 'timer', ruleId: rule.id }, rule.event.seconds);
      for (const g of this.d.generators)
        if (g.levelId === q.levelId) {
          const state = L.startGenerator(g, q.seed === '' ? g.seed : q.seed);
          if (state.next != null) state.next += q.t;
          q.generators.set(g.id, state);
        }
      this.signal({ type: 'start' });
      this.patrolSignals(-eps, 0);
    },
    signalsDue() {
      const q = this.q;
      for (const [id, state] of q.generators)
        if (state.enabled && state.next != null && state.next <= q.t + eps) this.generate(id);
    },
    generate(id, force = false) {
      const q = this.q,
        gen = this.maps.generators.get(id),
        state = q.generators.get(id);
      if (!gen || !state?.enabled || q.disabled.has(id) || q.removed.has(id)) return false;
      if (
        force &&
        ((state.wave && state.last + (gen.cooldown || 0) > q.t) || (gen.waves && state.wave >= gen.waves))
      )
        return false;
      const g = this.geometry(gen.floorId);
      const open = q.groups.filter((group) => group.rows.some((o) => !q.removed.has(o.id)));
      const wave = L.consume(L.spawnWave(g.sc, gen, state, { world: g.world, previous: open, time: q.t }));
      q.groups = q.groups.concat(wave.groups);
      this.version++;
      this.note(
        'spawn',
        gen.name +
          ' · 生成 ' +
          wave.groups.length +
          ' 组' +
          (wave.short ? '，少 ' + wave.short + ' 组 · ' + wave.reasons.join('、') : ''),
        { generatorId: id, count: wave.groups.length, short: wave.short }
      );
      for (const group of wave.groups)
        for (const o of group.rows)
          this.signal({ type: 'spawn', levelId: gen.levelId, objectId: o.id, capsuleId: o.capsuleId });
      return true;
    },
    signal(ev) {
      const q = this.q,
        levelId = ev.levelId || q.levelId;
      const event = { levelId, ...ev };
      if (ev.type === 'custom') this.joint?.receive(event);
      if (ev.type === 'custom') this.note('signal', '事件 · ' + ev.key, { key: ev.key });
      for (const a of this.index.get(levelId + '/' + ev.type) || []) {
        if (a.event.type === 'stay' || a.event.type === 'timer') continue;
        if (q.disabled.has(a.id) || !L.eventMatches(a.event, ev)) continue;
        this.schedule({ type: 'fire', ruleId: a.id, event });
      }
      if (['custom', 'enter'].includes(ev.type))
        for (const [id, state] of q.generators) {
          const g = this.maps.generators.get(id);
          if (g.levelId === levelId)
            L.signalGenerator(g, state, q.t, ev.type === 'enter' ? 'enter' : 'event', ev.key || ev.objectId);
        }
    },
    regions(force) {
      const q = this.q,
        geo = this.geometry();
      const ids = force ? [force] : geo.areaIds(q.pos);
      const next = new Set(ids);
      for (const id of q.regions)
        if (!next.has(id)) {
          q.entered.delete(id);
          this.signal({
            type: 'leave',
            objectId: id,
            levelId: this.maps.floors.get(this.maps.objects.get(id)?.floorId)?.levelId
          });
          this.note('leave', '离开 · ' + this.name(id), { objectId: id });
        }
      q.areaId = ids.find((key) => geo.sc.map.get(key)?.kind === 'area') || '';
      for (const id of ids)
        if (!q.regions.has(id)) {
          q.entered.set(id, q.t);
          this.note('enter', '进入 · ' + this.name(id), { objectId: id });
          this.signal({ type: 'enter', objectId: id });
          for (const rule of this.rules('stay'))
            if (rule.event.objectId === id)
              this.schedule({ type: 'stay', ruleId: rule.id, entered: q.t }, rule.event.seconds);
        }
      q.regions = next;
    },
    patrolSignals(from, to) {
      const q = this.q;
      for (const f of this.d.floors)
        if (f.levelId === q.levelId) {
          for (const track of this.geometry(f.id).tracks) {
            if (this.disabled(track.actor)) continue;
            for (const v of track.arrivals(from, to, 128)) {
              this.patrolArrival(track, v.point);
            }
          }
        }
    },
    patrolArrival(track, p) {
      const event = {
        type: 'arrival',
        levelId: this.maps.floors.get(track.actor.floorId)?.levelId || this.q.levelId,
        objectId: track.actor.id,
        capsuleId: track.actor.capsuleId,
        routeId: track.route.id,
        pointId: p.id
      };
      if (p.behavior || p.actionId)
        this.note(
          'behavior',
          this.name(track.actor.id) +
            ' · ' +
            [p.behavior, this.maps.items.get(p.actionId)?.title].filter(Boolean).join(' · '),
          { objectId: track.actor.id, pointId: p.id }
        );
      this.signal(event);
      if (p.event) this.signal({ ...event, type: 'custom', key: p.event });
    },
    fire(task) {
      const q = this.q,
        rule = this.maps.triggers.get(task.ruleId);
      if (!rule || q.disabled.has(rule.id) || rule.missing?.length) return;
      const last = q.fired.get(rule.id);
      if (last != null && (rule.once || q.t + eps < last + (rule.cooldown || 0))) return;
      const test = L.evaluateCondition(rule.condition, q, task.answers);
      if (typeof test !== 'boolean') {
        q.pending = { kind: 'condition', task, path: test.path, text: test.text, title: rule.name };
        this.note('question', '待确认 · ' + test.text, { ruleId: rule.id });
        return;
      }
      if (!test) {
        this.note('condition', rule.name + ' · 条件未满足', { ruleId: rule.id });
        return;
      }
      q.eventCount++;
      q.fired.set(rule.id, q.t);
      this.note('rule', '触发 · ' + rule.name, { ruleId: rule.id });
      this.resolve(rule, task.event, 0);
    },
    resolve(rule, event, start) {
      const q = this.q;
      for (let i = start; i < rule.responses.length; i++) {
        const a = rule.responses[i];
        if (a.type === 'delay') {
          this.schedule({ type: 'continue', ruleId: rule.id, event, index: i + 1 }, a.seconds);
          this.note('delay', rule.name + ' · ' + a.seconds + ' 秒后继续', { ruleId: rule.id });
          return;
        }
        if (a.type === 'manual') {
          q.pending = { kind: 'manual', title: rule.name, text: a.text, ruleId: rule.id, event, index: i + 1 };
          this.note('question', '人工推进 · ' + a.text, { ruleId: rule.id });
          return;
        }
        this.respond(rule, event, a);
        if (q.exited || q.block) return;
      }
    },
    setDoor(id, state, passage = false) {
      const q = this.q,
        a = passage && this.maps.passages.get(id);
      if (a) q.paths.set(id, state);
      const door = a ? a.doorId : id;
      if (door) {
        q.doors.set(door, state);
        for (const p of this.d.passages) if (p.doorId === door) q.paths.set(p.id, state);
      }
      this.version++;
      const name = a?.name || this.d.passages.find((p) => p.doorId === id)?.name || this.name(id);
      this.note('door', name + ' · ' + { open: '开启', closed: '关闭', locked: '上锁' }[state], {
        objectId: door,
        pathId: a?.id,
        value: state
      });
    },
    respond(r, event, a) {
      const q = this.q,
        type = a.type;
      if (L.objectOps.has(type)) {
        const t = a.target;
        const dynamic = ['area', 'tag', 'capsule'].includes(t.kind);
        const ids = L.affected(t, dynamic ? this.entities(r.levelId) : null, this.maps.items, event.objectId);
        if (!ids.length) this.note('miss', r.name + ' · 当前没有匹配的目标', { ruleId: r.id });
        for (const id of ids) {
          if (type === 'spawn') {
            this.generate(id, true);
            continue;
          }
          if (['open', 'close', 'lock'].includes(type)) {
            this.setDoor(id, { open: 'open', close: 'closed', lock: 'locked' }[type], t.kind === 'passage');
            continue;
          }
          if (type === 'remove') {
            if (q.removed.has(id)) continue;
            const o = this.object(id);
            q.removed.add(id);
            this.signal({ type: 'remove', objectId: id, capsuleId: o?.capsuleId, levelId: r.levelId });
          }
          if (type === 'show') q.hidden.delete(id);
          if (type === 'hide') q.hidden.add(id);
          if (type === 'enable' || type === 'disable') {
            const enable = type === 'enable';
            if (enable) q.disabled.delete(id);
            else q.disabled.add(id);
            const gen = q.generators.get(id);
            if (gen) {
              gen.enabled = enable;
              if (
                enable &&
                gen.next == null &&
                !gen.wave &&
                ['timer', 'start'].includes(this.maps.generators.get(id).trigger || 'start')
              )
                gen.next = q.t + (this.maps.generators.get(id).delay || 0);
            }
          }
          this.version++;
          const entity = this.maps[L.targetTypes[t.kind]]?.get(id);
          this.note('object', L.responses[type] + ' · ' + (entity?.name || this.name(id)), {
            objectId: id,
            value: type
          });
        }
      } else if (type === 'state' || type === 'resource') {
        const table = type === 'resource' ? q.resources : q.states;
        const old = table.get(a.key);
        let value = a.value;
        try {
          if (a.formula) value = L.arithmetic(a.formula, (k) => L.walkValue(q, k));
          if (a.mode === 'add') {
            value = Number(old ?? 0) + Number(value);
            if (!L.num(value)) throw Error('增量必须是数值');
          }
          if (a.mode === 'toggle') value = !old;
        } catch (err) {
          this.problem(r.name + ' · ' + err.message);
          return;
        }
        table.set(a.key, value);
        this.note(type, a.key + ' · ' + ({ true: '是', false: '否' }[String(value)] || String(value)), {
          key: a.key,
          value,
          before: old
        });
        if (old !== value)
          this.signal({ type: 'state', key: a.key, objectId: event.objectId, levelId: r.levelId });
      } else if (type === 'give' || type === 'take') {
        const before = q.items.get(a.itemId) || 0,
          delta = (type === 'give' ? 1 : -1) * (a.count ?? 1);
        if (before + delta < 0) {
          this.problem('物品不足 · ' + this.name(a.itemId));
          return;
        }
        q.items.set(a.itemId, before + delta);
        this.note('item', L.responses[type] + ' · ' + this.name(a.itemId) + ' × ' + Math.abs(delta), {
          itemId: a.itemId,
          before,
          value: before + delta
        });
        this.signal({
          type: delta > 0 ? 'gain' : 'lose',
          itemId: a.itemId,
          objectId: event.objectId,
          levelId: r.levelId
        });
      } else if (type === 'emit')
        this.signal({ type: 'custom', key: a.key, objectId: event.objectId, levelId: r.levelId });
      else if (type === 'goal') {
        q.goals.add(a.key);
        this.note('goal', '达成 · ' + a.key, { key: a.key });
      } else if (type === 'escape') {
        q.exited = true;
        q.finished = true;
        this.note('escape', '已撤离', { objectId: event.objectId });
      } else if (type === 'custom') {
        q.manual++;
        this.note('custom', '仅说明 · ' + a.text, { ruleId: r.id });
      }
    },
    drain() {
      const q = this.q;
      let budget = 512;
      while (!q.pending && !q.exited) {
        this.signalsDue();
        if (!q.queue.length || q.queue[0].at > q.t + eps) {
          if (!this.joint?.settle() || q.pending || q.block) break;
          if (!q.queue.length || q.queue[0].at > q.t + eps) break;
        }
        if (--budget < 0) {
          q.queue = q.queue.filter((a) => a.at > q.t + eps);
          this.problem('同一时刻触发过多，请检查循环响应');
          break;
        }
        const task = q.queue.shift(),
          r = this.maps.triggers.get(task.ruleId);
        if (task.type === 'fire') this.fire(task);
        if (task.type === 'timer' || task.type === 'stay') {
          if (!r || (task.type === 'stay' && q.entered.get(r.event.objectId) !== task.entered)) continue;
          if (r.event.interval && !r.once) this.schedule({ ...task }, r.event.interval);
          this.fire({ type: 'fire', event: r.event, ruleId: r.id });
        }
        if (task.type === 'continue' && r && !q.disabled.has(r.id)) this.resolve(r, task.event, task.index);
      }
    },
    answer(value) {
      const q = this.q,
        t = q.pending;
      if (!t) return false;
      const accept = value === true || value === 'yes';
      q.pending = null;
      if (t.kind === 'choice') {
        const index = this.journey.steps.findIndex((step) => step.id === t.options[value]?.next);
        if (index < 0) {
          q.pending = t;
          return false;
        }
        q.pc = index;
        q.step = null;
        this.note('choice', '选择 · ' + t.options[value].label, { stepId: t.id });
      } else {
        this.note('decision', (accept ? '确认 · ' : '跳过 · ') + t.text, { accepted: accept });
        if (t.kind === 'behavior') this.joint.sim.answer(accept);
        else if (t.kind === 'condition') {
          (t.task.answers ??= new Map()).set(t.path, accept);
          this.fire(t.task);
        } else if (t.kind === 'manual') {
          q.manual++;
          if (accept) this.resolve(this.maps.triggers.get(t.ruleId), t.event, t.index);
        } else if (t.kind === 'plan') {
          q.manual++;
          q.step = null;
          q.pc++;
          q.finished = q.pc >= this.journey.steps.length;
        } else if (t.kind === 'passage' || t.kind === 'portal') {
          if (accept) this.cross(t.kind, t.id, true, t.mode);
          else {
            q.step = null;
            this.problem('未确认通行条件 · ' + t.text);
          }
        }
      }
      this.drain();
      return true;
    }
  };
  Object.assign(L.Walk.prototype, methods);
});
