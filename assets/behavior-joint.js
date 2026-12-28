'use strict';
window.SB.readerModule(() => {
  const B = window.SB,
    L = window.LD;
  const visibleRecords = new Set([
    'transition',
    'event',
    'emit',
    'sense',
    'target',
    'random',
    'interrupt',
    'stop',
    'edit',
    'travel',
    'ask'
  ]);
  // Only the running queue is attached to a Walk frame. Compiled routes, charts and geometry stay outside q.
  class JointWalk {
    constructor(w, locals) {
      this.w = w;
      const s = w.s,
        d = s.behavior,
        objects = [],
        levels = new Set();
      this.controlled = new Set(locals.keys());
      this.links = new Map();
      this.tracks = new Map();
      this.playerId = w.model.objectId || '@walk-player';
      for (const [id, local] of locals) {
        const raw = w.maps.objects.get(id);
        levels.add(w.maps.floors.get(raw.floorId).levelId);
        this.links.set(
          id,
          d.behaviorLinks.filter((a) => a.overrideId === local.id && a.enabled !== false)
        );
      }
      for (const f of w.d.floors) {
        if (!levels.has(f.levelId)) continue;
        const sc = L.scene(s, f.levelId, f.id);
        for (const t of L.tracks(sc)) if (locals.has(t.actor.id)) this.tracks.set(t.actor.id, t);
        for (const raw of sc.rows) {
          if (raw.kind !== 'instance' || !L.placed(raw) || raw.id === this.playerId) continue;
          const local = locals.get(raw.id),
            effective = local && B.effective(s, raw);
          const track = this.tracks.get(raw.id),
            pose = track?.at(0) || raw;
          objects.push({
            id: raw.id,
            name: sc.name(raw),
            kind: 'actor',
            capsuleId: raw.capsuleId,
            levelId: f.levelId,
            floorId: f.id,
            x: pose.x,
            y: pose.y,
            angle: pose.angle || 0,
            speed: track?.normal || 1 / sc.level.meters,
            attrs: raw.attrs,
            ranges: w.maps.objects.get(raw.id).ranges,
            plans: local ? B.activePlans(s, raw).map((p) => p.id) : [],
            solutionId: effective?.plan?.id,
            initialId: effective?.initialId,
            patrolTime: 0
          });
        }
      }
      objects.push({
        id: this.playerId,
        kind: 'player',
        name: w.model.name,
        capsuleId: w.model.capsuleId,
        plans: [],
        levelId: w.q.levelId,
        floorId: w.q.floorId,
        x: w.q.pos[0],
        y: w.q.pos[1]
      });
      const sim = (this.sim = new B.Simulation(
        s,
        { scene: { mode: 'space', delta: 0.1 }, objects, signals: [] },
        { seed: w.seed, defer: true, logLimit: 128 }
      ));
      w.q.joint = sim.q;
      this.navigation = new B.Navigation(this);
      sim.worldFor = (o) => w.geometry(o.floorId).world;
      sim.steer = (...args) => this.navigation.steer(...args);
      sim.moveObjects = (dt) => this.navigation.advance(dt);
      sim.beforeRound = () => this.synchronize();
      sim.onRecord = (a) => this.handle(a);
    }
    restore() {
      this.sim.q = this.w.q.joint;
      this.sim.log.length = 0;
      this.sim.commands.length = 0;
    }
    synchronize() {
      const w = this.w,
        q = w.q;
      for (const o of this.sim.q.actors) {
        if (o.id === this.playerId) {
          Object.assign(o, { levelId: q.levelId, floorId: q.floorId, x: q.pos[0], y: q.pos[1], angle: q.angle });
          continue;
        }
        o.active = q.initialized.has(o.levelId) && !w.disabled(o);
        if (!o.active || this.controlled.has(o.id)) continue;
        const fixed = w.object(o.id);
        if (fixed) Object.assign(o, { x: fixed.x, y: fixed.y, angle: fixed.angle });
      }
    }
    receive(ev) {
      const w = this.w,
        sim = this.sim;
      for (const [id, links] of this.links) {
        const o = sim.actor(id);
        if (o.levelId !== ev.levelId || w.disabled(o)) continue;
        for (const a of links) {
          if (!B.inputLink(a) || a.key !== ev.key) continue;
          const r = sim.run(o, a.planId);
          if (!r) continue;
          const row = {
            id: a.id,
            name: ev.key,
            receiverId: id,
            sourceId: ev.objectId || this.playerId,
            solutionId: a.planId,
            time: Math.max(0, w.q.t - sim.q.time)
          };
          if (a.kind === 'event') Object.assign(row, { kind: 'event', eventId: a.inputId, payload: a.payload });
          else if (a.kind === 'set') Object.assign(row, { kind: 'value', inputId: a.inputId, value: a.value });
          else Object.assign(row, { kind: 'enable', value: a.kind === 'start' });
          sim.enqueue(row, 'level');
        }
      }
    }
    handle(entry) {
      const { actor, plan, kind, state, eventId } = entry,
        w = this.w;
      const o = this.sim.actor(actor);
      if (visibleRecords.has(kind)) {
        w.note('behavior', entry.text, {
          objectId: actor,
          planId: plan,
          behaviorKind: kind,
          behaviorTime: entry.time,
          stateId: state,
          stepId: entry.stepId,
          motion: entry.motion,
          result: entry.result,
          eventId
        });
      }
      if (!o || !['emit', 'enter', 'exit'].includes(kind)) return;
      for (const a of this.links.get(actor) || []) {
        if (
          a.planId !== plan ||
          a.kind !== kind ||
          (kind === 'emit' ? a.inputId !== eventId : a.stateId !== state)
        )
          continue;
        w.signal({ type: 'custom', key: a.key, levelId: o.levelId, objectId: o.id, capsuleId: o.capsuleId });
      }
    }
    settle() {
      const w = this.w,
        sim = this.sim,
        q = w.q,
        time = B.seconds(q.t);
      if (sim.q.stop) {
        w.problem(sim.q.stop.reason);
        return false;
      }
      if (sim.q.time >= time && sim.nextDue() > time) return false;
      sim.advance(Math.max(0, time - sim.q.time));
      w.version++;
      const p = sim.q.pending;
      if (p) q.pending = { kind: 'behavior', title: sim.actor(p.actor).name, text: p.question };
      if (sim.q.stop) w.problem(sim.q.stop.reason);
      return true;
    }
    status() {
      return [...this.controlled].map((id) => {
        const o = this.sim.actor(id);
        const rows = o.runs.map((r) => ({
          plan: this.sim.map.behaviorPlans.get(r.id).name,
          state: !r.enabled
            ? '已停止'
            : !r.active
              ? '已暂停'
              : r.path.map((a) => this.sim.map.states.get(a.at)?.name).join(' / ') || '运行中',
          target: r.target.known?.name || (o.motion?.mode === 'follow' ? o.lastKnown?.name : undefined),
          timers: this.sim.q.timers
            .filter((t) => t.actor === id && t.plan === r.id)
            .map((t) => ({ name: t.name, left: B.seconds(t.due - this.sim.q.time) }))
        }));
        const motion = o.motion;
        return {
          id,
          name: o.name,
          active: o.active,
          levelId: o.levelId,
          floorId: o.floorId,
          x: o.x,
          y: o.y,
          angle: o.angle,
          rows,
          mode: motion?.mode === 'route' ? '沿路线巡逻' : B.motions[motion?.mode],
          outcome: o.outcome?.text,
          path: motion?.path || []
        };
      });
    }
  }
  function walkLevels(d, starts, portals = B.byId(d.portals || [])) {
    const reachable = new Set(starts);
    for (const id of reachable)
      for (const a of d.portals || []) {
        if (a.levelId !== id || a.enabled === false || !a.targetId) continue;
        const level = portals.get(a.targetId)?.levelId;
        if (level) reachable.add(level);
      }
    return reachable;
  }
  function walkLocals(s, player, maps = {}) {
    const d = s.levelDesign,
      overrides = s.behavior?.behaviorOverrides,
      locals = new Map();
    if (!overrides?.some((a) => a.walk && !a.objectSource)) return locals;
    const reachable = walkLevels(d, [player.levelId], maps.portals),
      objects = maps.objects || B.byId(d.objects || []),
      floors = maps.floors || B.byId(d.floors || []);
    for (const a of overrides) {
      const o = objects.get(a.objectId);
      if (
        a.walk &&
        !a.objectSource &&
        o &&
        o.kind === 'instance' &&
        o.capsuleId === a.capsuleId &&
        o.id !== player.objectId &&
        reachable.has(floors.get(o.floorId)?.levelId) &&
        L.placed(o) &&
        B.activePlans(s, o).length
      )
        locals.set(o.id, a);
    }
    return locals;
  }
  function joinWalk(w) {
    const locals = walkLocals(w.s, w.model, w.maps);
    if (locals.size) return new JointWalk(w, locals);
  }
  Object.assign(B, { joinWalk, walkLevels, walkLocals });
});
