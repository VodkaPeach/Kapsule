'use strict';
window.LD.readerModule(() => {
  const L = window.LD,
    { placed, xy, dist, pointAt, sub, round, byId } = L;
  const eps = 1e-6;
  function active(w, r) {
    return !w.q.disabled.has(r.id) && !r.missing?.length && (!r.once || !w.q.fired.has(r.id));
  }
  const near = (o, w) => placed(o) && L.nearestWithin(o, w.q.pos) <= w.model.reach;
  function interactables(w, mode = 'free') {
    const q = w.q,
      top = mode === 'topology',
      sc = w.sc,
      world = w.geometry().world;
    const rows = [],
      seen = new Set();
    function offer(r, o) {
      if (!o || o.floorId !== q.floorId || q.hidden.has(o.id) || w.disabled(o) || seen.has(o.id)) return;
      const owner = o.areaId || (o.kind === 'area' && o.id) || (placed(o) && w.geometry().areaIds(xy(o))[0]);
      if (
        top
          ? owner !== q.areaId
          : !near(o, w) || L.blocked(world, q.pos, xy(o), 'direct', new Set([w.model.objectId, o.id]))
      )
        return;
      rows.push({
        id: o.id,
        label: r.event.label || r.name,
        objectName: sc.name(o),
        duration: r.event.duration || 0,
        ruleId: r.id,
        p: xy(o),
        distance: placed(o) ? dist(q.pos, xy(o)) : 0
      });
      seen.add(o.id);
    }
    for (const r of w.rules('interact'))
      if (active(w, r)) {
        if (r.event.objectId) offer(r, w.object(r.event.objectId));
        else for (const o of w.entities().values()) if (o.capsuleId === r.event.capsuleId) offer(r, o);
      }
    return rows.sort((a, b) => a.distance - b.distance);
  }
  function destinations(w, mode = 'topology') {
    const q = w.q,
      entries = [],
      d = w.d;
    const inReach = (o, p) =>
      mode === 'topology' || (o && near(o, w)) || (p && dist(q.pos, xy(p)) <= w.model.reach);
    const paths = d.passages.concat(q.groups.flatMap((g) => g.links || []));
    for (const a of paths) {
      if (a.levelId !== q.levelId) continue;
      const from = q.areaId === a.from,
        to = q.areaId === a.to;
      if (!from && (!to || a.oneWay)) continue;
      const area = w.object(from ? a.to : a.from);
      if (!area || w.disabled(area)) continue;
      const door = a.doorId && w.object(a.doorId);
      const state = q.paths.get(a.id) || a.initial || 'open';
      const enabled = !q.disabled.has(a.id) && (!door || !q.disabled.has(door.id));
      const close = enabled ? (state === 'open' ? '' : state === 'locked' ? '上锁' : '已关闭') : '已停用';
      const far = door && door.floorId === q.floorId && !inReach(door);
      entries.push({
        id: a.id,
        type: 'passage',
        from: from ? a.from : a.to,
        area: area.id,
        name: a.name,
        label: area.name,
        reason: close || (far ? '需要靠近' : ''),
        condition: a.condition || '',
        cost: a.cost ?? 1
      });
    }
    const entry = (p, dest, back = false) => {
      if (!dest || p.floorId !== q.floorId) return;
      if (p.areaId && mode === 'topology' && p.areaId !== q.areaId) return;
      const name = w.maps.levels.get(dest.levelId).name;
      const o = p.objectId && w.object(p.objectId);
      const reason =
        (!back && !p.enabled) || q.disabled.has(p.id) ? '已停用' : !inReach(o, p) ? '需要靠近' : '';
      entries.push({
        id: p.id,
        type: 'portal',
        target: dest.id,
        name: p.name,
        label: (back ? '返回 ' : '') + name + ' · ' + dest.name,
        reason,
        condition: back ? '' : p.condition || '',
        cost: 0,
        back
      });
    };
    if (q.portalBack) entry(w.maps.portals.get(q.portalBack.at), w.maps.portals.get(q.portalBack.from), true);
    for (const p of d.portals)
      if (p.levelId === q.levelId && p.targetId && p.id !== q.portalBack?.at)
        entry(p, w.maps.portals.get(p.targetId));
    return entries;
  }
  function arrivalPoint(w, area) {
    const g = w.geometry(area.floorId),
      world = g.world;
    if (!placed(area)) return w.q.pos;
    const center = xy(area);
    const clear = (p) => !L.travelBlock(world, p, p, w.model, w.model.objectId);
    if (clear(center)) return center;
    for (let k = 1; k <= 8; k++)
      for (let j = 0; j < 12; j++) {
        const p = L.add(center, L.rotate([(k * Math.min(area.w, area.h)) / 18, 0], j * 30));
        if (L.hit(area, p) && clear(p)) return p;
      }
    return center;
  }
  const methods = {
    options(mode = 'free') {
      return { uses: interactables(this, mode), ways: destinations(this, mode) };
    },
    use(id, mode = 'free') {
      const q = this.q,
        a = interactables(this, mode).find((o) => o.id === id);
      if (!a) return this.problem('此处无法交互 · ' + this.name(id) + '。请检查距离、遮挡和触发条件');
      return this.beginActivity({ type: 'interact', target: id, duration: a.duration, label: a.label, mode });
    },
    cross(type, id, confirmed = false, mode = 'topology') {
      const path = destinations(this, mode).find((p) => p.id === id && p.type === type);
      if (!path) return this.problem('当前位置没有这条可用通路');
      if (path.reason) return this.problem(path.name + ' · ' + path.reason);
      if (!confirmed && path.condition) {
        this.q.pending = { kind: type, id, mode, text: path.condition, title: path.name };
        this.note('question', '通行条件 · ' + path.condition);
        return;
      }
      return this.beginActivity({ ...path, duration: path.cost });
    },
    beginActivity(a) {
      this.q.activity = { ...a, remaining: a.duration };
      if (a.duration <= eps) this.completeActivity();
      return true;
    },
    completeActivity() {
      const q = this.q,
        a = q.activity;
      q.activity = null;
      if (a.type === 'interact') {
        const o = this.object(a.target);
        if (!o || this.disabled(o) || q.hidden.has(o.id)) return this.problem('交互对象已移除或不可用');
        this.note('interact', a.label + ' · ' + this.name(o.id), { objectId: o.id, duration: a.duration });
        this.signal({ type: 'interact', objectId: o.id, capsuleId: o.capsuleId });
      } else if (a.type === 'passage') {
        if (!destinations(this).some((p) => p.id === a.id && !p.reason))
          return this.problem('通行时状态已改变 · ' + a.name);
        const area = this.object(a.area);
        q.floorId = area.floorId;
        q.pos = arrivalPoint(this, area);
        this.version++;
        this.note('passage', a.name + ' → ' + area.name, { passageId: a.id, objectId: a.area });
        this.regions(a.area);
      } else if (a.type === 'portal') {
        const src = this.maps.portals.get(a.id),
          dest = this.maps.portals.get(a.target);
        q.levelId = dest.levelId;
        q.floorId = dest.floorId;
        q.pos = xy(dest);
        this.version++;
        q.portalBack = !a.back && src.returnable ? { at: dest.id, from: src.id } : null;
        this.note('portal', a.name + ' → ' + a.label, { portalId: a.id });
        this.startLevel();
        this.regions(dest.areaId);
      }
      this.drain();
    },
    routeSteps(route, reverse) {
      const rows = [];
      const points = route.points,
        order = points.map((_, i) => i);
      if (reverse) order.reverse();
      for (const [j, index] of order.entries()) {
        const last = order[j - 1],
          point = points[index];
        if (last !== undefined) {
          const ps = L.routePart(route, last, index);
          for (const p of ps.slice(1, -1)) rows.push({ p });
        }
        rows.push({
          p: xy(point),
          wait: point.wait || 0,
          angle: point.angle,
          pointId: point.id,
          routeId: route.id,
          event: point.event
        });
      }
      return rows;
    },
    startStep(step) {
      const q = this.q;
      if (!step) {
        q.finished = true;
        return;
      }
      const k = step.type;
      q.step = { id: step.id, type: k, index: 0, at: this.cursor };
      const task = q.step;
      if (k === 'move') {
        if (step.floorId && step.floorId !== q.floorId)
          return this.problem('移动目标在另一空间层，请先经过通路');
        task.moves = [{ p: xy(step) }];
      }
      if (k === 'route') {
        const r = this.maps.routes.get(step.routeId);
        if (!r || r.floorId !== q.floorId) return this.problem('路线不在当前层，请检查前面的通路');
        task.moves = this.routeSteps(r, step.reverse);
      }
      if (k === 'wait') task.wait = step.seconds;
      if (k === 'interact') this.use(step.objectId, 'route');
      if (k === 'passage' || k === 'portal')
        this.cross(k, step.passageId || step.portalId, false, k === 'portal' ? 'route' : 'topology');
      if (k === 'activate') {
        const v = this.model.modes.find((m) => m.id === step.mode || m.name === step.mode);
        if (v) q.mode = v.id;
        else return this.problem('当前模型未配置移动方式 · ' + step.mode);
      }
      if (k === 'choice')
        q.pending = {
          kind: 'choice',
          title: step.label || '选择下一段',
          text: step.notes || '',
          id: step.id,
          options: step.options
        };
      if (k === 'custom') q.pending = { kind: 'plan', title: step.label || '人工推进', text: step.text };
      if (k === 'choice' || k === 'custom') this.note('question', q.pending.title, { stepId: step.id });
    },
    finishStep() {
      const q = this.q,
        step = q.step;
      if (!step || q.pending || q.activity || q.block) return;
      const label = this.journey.steps[q.pc]?.label || L.steps[step.type];
      q.pc++;
      q.step = null;
      if (q.pc >= this.journey.steps.length) q.finished = true;
      this.note('step', label + ' · ' + q.pc + ' / ' + this.journey.steps.length, { stepId: step.id });
    },
    // Progress only as far as the next clock boundary. Delays may change a door between two moves.
    moveToward(dest, dt) {
      const q = this.q,
        g = this.geometry(),
        a = q.pos,
        length = dist(a, dest);
      if (length < eps) return 0;
      const speed = this.currentMode.speed * g.speedAt(a);
      const amount = Math.min(length, dt * speed);
      const b = pointAt(a, dest, amount / length);
      q.angle = L.heading(a, b);
      this.version++;
      const blocker = L.travelBlock(g.world, a, b, this.model, this.model.objectId);
      if (blocker) {
        const name = blocker.name || this.name(blocker.id);
        return (
          this.problem('前方受阻 · ' + name + '，位置 (' + a.map((v) => L.fmt(v, 1)).join(', ') + ')') || 0
        );
      }
      q.pos = b;
      q.distance += amount * this.level.meters;
      this.version++;
      this.time(amount / speed, 'moving');
      this.regions();
      this.drain();
      return amount / speed;
    },
    time(dt, kind = 'waiting') {
      if (dt <= 0) return;
      const q = this.q,
        from = q.t;
      q.t = round(q.t + dt, 8);
      q[kind] += dt;
      this.version++;
      for (const a of this.model.resources || []) {
        const old = q.resources.get(a.key),
          value = round(old - (a.rate || 0) * dt, 8);
        q.resources.set(a.key, value);
        if (old > 0 && value <= 0) this.note('empty', a.key + ' 已耗尽', { key: a.key, value });
      }
      this.patrolSignals(from, q.t);
      this.drain();
    },
    arrival(row) {
      const q = this.q;
      if (row.angle != null) {
        q.angle = row.angle;
        this.version++;
      }
      if (row.pointId) {
        const ev = {
          type: 'arrival',
          routeId: row.routeId,
          pointId: row.pointId,
          objectId: this.model.objectId
        };
        this.note('arrival', '到达路线点 · ' + (this.maps.routes.get(row.routeId)?.name || row.routeId), {
          routeId: row.routeId,
          pointId: row.pointId
        });
        this.signal(ev);
        if (row.event) this.signal({ ...ev, type: 'custom', key: row.event });
        this.drain();
      }
    },
    tick(dt, input) {
      const q = this.q;
      if (input.auto && !q.step && !q.activity) {
        this.startStep(this.journey?.steps[q.pc]);
        if (q.block) q.step = null;
      }
      if (q.exited && q.step && input.auto) {
        this.finishStep();
        return;
      }
      if (q.pending || q.block || q.exited || (q.finished && input.auto)) return;
      if (q.activity) {
        const a = q.activity,
          time = Math.min(dt, a.remaining);
        this.time(time, a.type === 'interact' ? 'interacting' : 'transit');
        a.remaining -= time;
        if (a.remaining < eps && !q.pending && !q.exited) this.completeActivity();
        if (input.auto) this.finishStep();
        return;
      }
      if (!input.auto) {
        if (input.dest) this.moveToward(input.dest, dt);
        else if (input.dir) {
          const n = Math.hypot(...input.dir) || 1;
          this.moveToward([q.pos[0] + (input.dir[0] * 1000) / n, q.pos[1] + (input.dir[1] * 1000) / n], dt);
        } else this.time(dt);
        return;
      }
      const task = q.step;
      if (!task) return;
      if (task.wait > eps) {
        const amount = Math.min(dt, task.wait);
        task.wait -= amount;
        this.time(amount);
        if (task.wait > eps || q.pending) return;
      } else if (task.moves && task.index < task.moves.length) {
        const row = task.moves[task.index];
        this.moveToward(row.p, dt);
        if (dist(q.pos, row.p) > eps || q.pending || q.block) return;
        task.index++;
        task.wait = row.wait || 0;
        this.arrival(row);
        if (task.wait > eps) return;
      }
      if (!task.moves || task.index >= task.moves.length) this.finishStep();
    }
  };
  Object.assign(L.Walk.prototype, methods);
  Object.assign(L, { interactables, destinations });
});
