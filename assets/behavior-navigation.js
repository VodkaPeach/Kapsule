'use strict';
window.SB.readerModule(() => {
  const B = window.SB,
    L = window.LD;
  const { xy, pointAt, dist, heading } = L;
  const eps = 1e-6;
  const labels = { success: '已到达', unreachable: '不可达', blocked: '受阻', timeout: '超时' };
  function home(track, actor, at, mode, spawn) {
    if (mode === 'spawn') return { point: xy(spawn) };
    if (!track) return;
    if (mode === 'leave') return { point: xy(track.at(at)), time: at };
    // Seek the requested visit in the original route, retaining offset, direction, waits and speed changes.
    const cycle = ['loop', 'pingpong'].includes(track.route.mode) ? track.duration : 0;
    const local = Math.max(0, at - track.delay) + track.offset;
    const candidates = track.visits.map((v) => {
      let t = v.time;
      if (cycle > 0) t += Math.max(0, Math.ceil((local + eps - t) / cycle)) * cycle;
      const point = xy(v.point);
      return { time: track.delay + t - track.offset, point, distance: dist(point, xy(actor)), id: v.point.id };
    });
    if (mode === 'next')
      return candidates.filter((v) => v.time > at + eps).sort((a, b) => a.time - b.time)[0] || candidates.at(-1);
    if (mode === 'start')
      return candidates.find((a) => a.id === track.route.points[0].id) || { point: xy(track.route.points[0]) };
    return candidates.sort((a, b) => a.distance - b.distance || a.time - b.time)[0];
  }
  function routeTime(track, time, dt, speed) {
    if (speed == null) return B.nowPlus(time, dt);
    let t = time;
    if (t < track.delay) {
      const delay = Math.min(dt, track.delay - t);
      t += delay;
      dt -= delay;
    }
    const loop = ['loop', 'pingpong'].includes(track.route.mode);
    for (let i = 0; dt > eps && i <= track.phases.length; i++) {
      const elapsed = t - track.delay + track.offset;
      const at = loop && track.duration ? elapsed % track.duration : elapsed;
      const part = track.phases.find((p) => p.to > at + eps);
      if (!part) break;
      const rate = part.line ? (speed * (part.to - part.from)) / part.line.length : 1;
      if (!rate) break;
      const step = Math.min(dt, (part.to - at) / rate);
      t += step * rate;
      dt -= step;
    }
    return B.seconds(t);
  }
  function turn(angle, target, rate, dt) {
    if (!rate) return target;
    const gap = ((((target - angle) % 360) + 540) % 360) - 180;
    return B.seconds(angle + Math.sign(gap) * Math.min(Math.abs(gap), rate * dt));
  }
  function searchPoints(origin, radius) {
    return [
      origin,
      ...[
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1]
      ].map(([x, y]) => [origin[0] + radius * x, origin[1] + radius * y])
    ];
  }
  // The level's own path query operates on the live world. Doors, enemy blockers and disabled objects
  // must be read again at every replan, never reconstructed from the initial placement.
  function routeTo(geo, start, end, body, ignore) {
    const { sc, world } = geo;
    const blocker = (a, b) => L.travelBlock(world, a, b, body, ignore, 'enemy');
    const wall = blocker(start, start) || blocker(end, end);
    if (wall) return { error: 'blocked', by: wall.name || sc.name(wall) || '关卡边界' };
    if (!blocker(start, end)) return { path: [end] };
    const environment = {
      model: body,
      mode: { name: '行为' },
      world,
      blocker,
      sensors: [],
      notes: [],
      rows: sc.rows.filter(L.placed),
      toll: () => 0,
      speedAt: () => 1
    };
    const step = sc.level.grid;
    const bounds = sc.level.boundary
      ? L.box(sc.level.boundary)
      : L.pad(L.box([start, end, ...environment.rows.flatMap((o) => L.rect(L.bounds(o)))]), 6 * step);
    const size = Math.max(bounds.r - bounds.l, bounds.b - bounds.t);
    try {
      const result = L.consume(
        L.findPath(sc, { start, end, bounds, environment, step: Math.max(step / 2, size / 360) })
      );
      if (result.unreachable || !result.points.length) return { error: 'unreachable' };
      const path = result.points.slice(1);
      return { path, detour: true };
    } catch (err) {
      return { error: 'blocked', by: err.message };
    }
  }
  class Navigation {
    constructor(joint) {
      this.joint = joint;
      this.walk = joint.w;
      this.sim = joint.sim;
    }
    record(o, m, text, extra = {}) {
      this.sim.record('travel', o.name + ' · ' + text, {
        actor: o.id,
        plan: m.plan,
        stepId: m.step,
        motion: m.mode,
        ...extra
      });
    }
    aim(o, r, a) {
      const binding = this.joint.links.get(o.id)?.find((b) => a.id === b.stepId && B.locationLink(b));
      if (!binding) {
        const known = this.sim.aim(o, r, a);
        if (
          known &&
          Number.isFinite(known.x) &&
          Number.isFinite(known.y) &&
          (!known.floorId || known.floorId === o.floorId)
        )
          return known;
        return;
      }
      if (binding.kind === 'point') return { x: binding.px, y: binding.py };
      const id = binding.kind === 'player' ? this.joint.playerId : binding.objectId;
      if (binding.objectSource) return;
      const target = this.sim.actor(id) || this.walk.object(id);
      if (!target || target.active === false || target.floorId !== o.floorId || !L.placed(target)) return;
      if (id !== this.joint.playerId && this.walk.disabled(target)) return;
      return target;
    }
    steer(o, r, a, serial) {
      if (a.travel === 'pause') {
        delete o.motion;
        return true;
      }
      if (a.kind === 'face') {
        const goal = this.aim(o, r, a);
        if (!goal) return false;
        const angle = heading(xy(o), xy(goal));
        if (a.turnSpeed) o.turn = { angle, rate: a.turnSpeed, serial, plan: r.id };
        else o.angle = angle;
        return true;
      }
      if (o.motion?.step === a.id && o.motion.serial === serial) return true;
      if (o.outcome?.step === a.id && o.outcome.serial === serial && a.when === 'during') return true;
      const mode = a.kind === 'route' ? 'route' : a.travel || 'move';
      const m = (o.motion = { mode, serial, plan: r.id, step: a.id, started: this.sim.q.time });
      delete o.outcome;
      if (mode === 'route') {
        const track = this.joint.tracks.get(o.id);
        if (track) {
          const dest = track.at(o.patrolTime);
          if (dist(xy(o), xy(dest)) > eps) m.connect = xy(dest);
          else if (!o.startedPatrol)
            for (const v of track.arrivals(-eps, 0)) this.walk.patrolArrival(track, v.point);
          o.startedPatrol = true;
        }
      }
      if (mode === 'return')
        m.home = home(
          this.joint.tracks.get(o.id),
          o,
          o.patrolTime,
          a.backTo || 'leave',
          this.walk.maps.objects.get(o.id)
        );
      if (mode === 'search') {
        const target = this.aim(o, r, a) || o.lastKnown;
        if (target)
          m.search = searchPoints(
            xy(target),
            (a.distance ?? 1) / (this.walk.geometry(o.floorId).sc.level.meters || 1)
          );
      }
      return true;
    }
    finish(o, m, result, by) {
      const sim = this.sim,
        r = sim.run(o, m.plan),
        a = sim.map.behaviorSteps.get(m.step);
      const text = labels[result] + (by ? ' · ' + by : '');
      if (!m.reported || m.reported !== result) this.record(o, m, text, { result });
      m.reported = result;
      const now = sim.q.time,
        waiter = r.waiting.find((w) => w.stepId === m.step && w.moving);
      const failed = result !== 'success';
      if (failed && a.onFailure === 'retry' && result !== 'timeout') {
        m.retry = B.nowPlus(now, a.replan ?? 0.5);
        delete m.path;
        return;
      }
      if (failed && a.onFailure === 'return' && m.mode !== 'return') {
        m.mode = 'return';
        m.started = now;
        m.home = home(
          this.joint.tracks.get(o.id),
          o,
          o.patrolTime,
          a.backTo || 'leave',
          this.walk.maps.objects.get(o.id)
        );
        delete m.path;
        delete m.retry;
        if (waiter) {
          if (waiter.clock) sim.q.timers = sim.q.timers.filter((t) => t.uid !== waiter.clock);
          delete waiter.clock;
          delete waiter.deadline;
        }
        return;
      }
      o.outcome = { text, result, step: a.id, serial: m.serial, time: now };
      delete o.motion;
      if (failed) {
        if (waiter) sim.completeWait(o, r, waiter, 'failure', text);
        else r.results.push('failure');
        r.results.push(result);
      } else if (!waiter) r.results.push('success');
      if (!waiter) sim.topic(o, r, 'done', { stepId: a.id, result });
    }
    advance(dt) {
      for (const o of this.sim.q.actors) {
        if (!o.active || !this.joint.controlled.has(o.id)) continue;
        if (o.motion) this.move(o, o.motion, dt);
        if (o.turn && this.sim.run(o, o.turn.plan)?.active) {
          o.angle = turn(o.angle, o.turn.angle, o.turn.rate, dt);
          if (Math.abs(o.angle - o.turn.angle) % 360 < eps) delete o.turn;
        }
      }
      this.walk.version++;
    }
    move(o, m, dt) {
      const sim = this.sim,
        r = sim.run(o, m.plan),
        now = sim.q.time;
      if (!r?.active) return;
      const a = sim.map.behaviorSteps.get(m.step);
      const waiter = r.waiting.find((w) => w.stepId === m.step && w.moving);
      const until = a.deadline != null ? B.nowPlus(m.started, a.deadline) : waiter?.deadline;
      if (until != null && now >= until) return this.finish(o, m, 'timeout');
      if (m.retry > now) return;
      const geo = this.walk.geometry(o.floorId),
        track = this.joint.tracks.get(o.id),
        raw = geo.sc.map.get(o.id);
      const meters = geo.sc.level.meters || 1,
        speed = a.speed == null ? undefined : a.speed / meters;
      const width = raw.footprint ? Math.min(raw.w, raw.h) : 0;
      const body = { objectId: o.id, shape: 'circle', w: width, h: width, name: o.name };
      let goal, target;
      if (m.mode === 'route') {
        if (!track) return this.finish(o, m, 'unreachable', '没有启用的巡逻路线');
        if (m.rejoin) {
          delete m.rejoin;
          const dest = xy(track.at(o.patrolTime));
          if (dist(xy(o), dest) > eps) m.connect = dest;
        }
        if (!m.connect) {
          const before = o.patrolTime,
            end = routeTime(track, before, dt, speed),
            pose = track.at(end);
          const obstacle = L.travelBlock(geo.world, xy(o), xy(pose), body, o.id, 'enemy');
          if (obstacle) {
            const next = home(track, o, before, 'next', raw);
            m.connect = next.point;
            m.after = next.time;
          } else {
            o.patrolTime = end;
            sim.place(o, { ...pose, angle: turn(o.angle, pose.angle, a.turnSpeed, dt) }, false);
            for (const v of track.arrivals(before, end, 128)) this.walk.patrolArrival(track, v.point);
            if (pose.ended) this.finish(o, m, 'success');
            return;
          }
        }
        goal = m.connect;
      } else if (m.mode === 'return') goal = m.home?.point;
      else if (m.mode === 'search') goal = m.search?.[0];
      else {
        target = this.aim(o, r, a);
        if (target) {
          goal = xy(target);
          o.lastKnown = { x: target.x, y: target.y, id: target.id, name: target.name };
          const separation = dist(xy(o), goal);
          const gap = (a.distance ?? (m.mode === 'flee' ? 4 : 0)) / meters;
          if (m.mode === 'flee' && separation >= gap) return this.finish(o, m, 'success');
          if ((gap && a.kind === 'distance') || m.mode === 'flee') {
            goal = separation > eps ? pointAt(goal, xy(o), gap / separation) : [o.x + gap, o.y];
          }
        }
      }
      if (!goal) return this.finish(o, m, 'unreachable', '没有可用的路线或已知位置');
      const tolerance = (a.tolerance ?? 0.05) / meters,
        start = xy(o);
      const reach = () => {
        if (m.mode === 'follow') return;
        if (m.mode === 'route') {
          if (m.after != null) o.patrolTime = m.after;
          delete m.connect;
          delete m.after;
          delete m.path;
          return;
        }
        if (m.mode === 'search') {
          m.search.shift();
          delete m.path;
          if (m.search.length) return;
        }
        if (m.mode === 'return' && m.home.time != null) o.patrolTime = m.home.time;
        this.finish(o, m, 'success');
      };
      if (dist(start, goal) <= tolerance) return reach();
      const ignore = target?.id ? new Set([o.id, target.id]) : o.id;
      const changed = !m.goal || dist(goal, m.goal) > Math.max(tolerance, eps);
      const stale = m.path?.length && L.travelBlock(geo.world, start, m.path[0], body, ignore, 'enemy');
      if (!m.path?.length || stale || (now >= m.next && changed)) {
        const path = routeTo(geo, start, goal, body, ignore);
        if (path.error) return this.finish(o, m, path.error, path.by);
        if (path.detour) this.record(o, m, '绕障 · ' + path.path.length + ' 段', { motion: 'path' });
        m.goal = goal;
        m.path = path.path;
        m.next = B.nowPlus(now, a.replan ?? 0.5);
        delete m.reported;
      }
      let budget = (speed ?? o.speed) * dt * geo.speedAt(start);
      while (m.path.length && budget > eps) {
        const from = xy(o),
          to = m.path[0],
          length = dist(from, to);
        const end = budget >= length ? to : pointAt(from, to, budget / length);
        const wall = L.travelBlock(geo.world, from, end, body, ignore, 'enemy');
        if (wall) return this.finish(o, m, 'blocked', wall.name || geo.sc.name(wall));
        if (length > eps)
          o.angle = turn(o.angle, heading(from, to), a.turnSpeed, dt * Math.min(1, length / budget));
        sim.place(o, { x: B.seconds(end[0]), y: B.seconds(end[1]) }, false);
        budget -= length;
        if (budget >= -eps) m.path.shift();
      }
      if (dist(xy(o), goal) <= tolerance + eps) return reach();
    }
  }
  Object.assign(B, { Navigation, routeTo, home });
});
