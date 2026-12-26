'use strict';
window.LD.readerModule(() => {
  const L = window.LD,
    { dist, xy, random, byId, hit, round } = L;
  const integers = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
  function drawOne(pool, method, rng, i, bag) {
    if (method === 'bag') return bag.splice(Math.floor(rng() * bag.length), 1)[0];
    if (method === 'random') return pool[Math.floor(rng() * pool.length)];
    if (method === 'weighted') {
      let v = rng() * pool.reduce((n, a) => n + (a.weight ?? 1), 0);
      for (const a of pool) if ((v -= a.weight ?? 1) < 0) return a;
      return pool.at(-1);
    }
    return pool[i % pool.length];
  }
  const startState = (a, seed = a.seed ?? 0) => ({
    rng: random(seed).get(),
    wave: 0,
    serial: 0,
    next: ['start', 'timer'].includes(a.trigger || 'start') ? (a.delay ?? 0) : null,
    last: null,
    enabled: a.enabled !== false
  });
  function signal(gen, state, time, trigger, event) {
    if (
      !state.enabled ||
      gen.trigger !== trigger ||
      state.next != null ||
      (gen.trigger === 'event' && gen.event !== event) ||
      (gen.trigger === 'enter' && gen.regionId !== event)
    )
      return false;
    if (state.wave && (!gen.loop || state.last + (gen.cooldown || 0) > time)) return false;
    if (gen.waves && state.wave >= gen.waves) return false;
    state.next = time + (gen.delay || 0);
    return true;
  }
  function advance(gen, state, at) {
    state.wave++;
    state.last = at;
    state.next =
      gen.loop && (!gen.waves || state.wave < gen.waves) && !['enter', 'event'].includes(gen.trigger)
        ? at + Math.max(gen.cooldown || 0, gen.interval || 5)
        : null;
  }
  function emit(sc, slot, p, gen, serial, kits) {
    const order = slot.type === 'cap' && sc.items.get(slot.ref)?.groupId;
    const fallback =
      sc.layers.find((l) => l.name === (sc.groups.get(order)?.name === '敌人' ? '敌人与角色' : '道具与交互')) ||
      sc.layers[0];
    const make = (key) => '@spawn/' + encodeURIComponent(gen.id) + '/' + serial + '/' + key;
    const area = gen.areaId || L.regionAt(sc, p);
    if (slot.type === 'cap')
      return {
        rows: [
          {
            id: make('0'),
            kind: 'instance',
            capsuleId: slot.ref,
            x: p[0],
            y: p[1],
            floorId: sc.floor.id,
            layerId: gen.layerId || fallback.id,
            areaId: area
          }
        ],
        links: []
      };
    const kit = kits.get(slot.ref);
    const { rows, links } = L.placeKit(sc, kit, p, gen.layerId);
    const refs = new Map(rows.map((o, i) => [o.id, make(i)])),
      bundles = new Map();
    for (const o of rows) {
      o.id = refs.get(o.id);
      if (o.bundle) {
        if (!bundles.has(o.bundle)) bundles.set(o.bundle, make('g' + bundles.size));
        o.bundle = bundles.get(o.bundle);
      }
      o.areaId = refs.get(o.areaId) || o.areaId || area || '';
    }
    for (const [i, r] of links.entries()) {
      r.id = make('link' + i);
      r.from = refs.get(r.from);
      r.to = refs.get(r.to);
      r.doorId = refs.get(r.doorId) || '';
    }
    return { rows, links };
  }
  function* spawnWave(
    sc,
    gen,
    state,
    { time = 0, previous = [], world = L.space(sc), fixed = [], zones = null } = {}
  ) {
    const rng = random(0);
    rng.set(state.rng);
    const qty = integers(rng, gen.min ?? 1, gen.max ?? gen.min ?? 1),
      occupied = previous.filter((g) => g.generator === gen.id);
    const cap = gen.limit ? Math.max(0, gen.limit - occupied.length) : qty;
    const count = Math.min(qty, cap),
      region = sc.map.get(gen.areaId),
      bounds = region && L.placed(region) && L.bounds(region);
    const route = gen.routeId && sc.d.routes.find((a) => a.id === gen.routeId);
    const path = route && L.pathSampler(L.routePath(route));
    const avoids = (gen.skipAreas || []).map((key) => sc.map.get(key)).filter((o) => o && L.placed(o));
    const kits = byId(sc.d.kits),
      bag = gen.pool.slice();
    const gap = gen.gap || 0,
      apart = L.separation(gap),
      groups = [],
      reasons = new Set();
    const geometry = zones || {
      ...sc,
      layers: sc.layers.map((a) => ({ ...a, locked: false, hidden: false })),
      index: new L.Index(sc.rows.filter(L.placed), Math.max(0.001, sc.level.grid) * 12)
    };
    const taken = new L.Index(
      previous
        .flatMap((g) => g.rows)
        .concat(fixed)
        .map(sc.data)
        .filter((b) => b.blockEnemy),
      Math.max(0.001, sc.level.grid) * 6
    );
    for (const g of occupied) apart(g.p);
    let attempts = 0;
    if (cap < qty) reasons.add('已达存在上限');
    if (gen.source === 'area' && !bounds) reasons.add('生成区域待布置');
    for (let i = 0; i < count; i++) {
      if (i % 32 === 0) yield { count: i, size: qty };
      const slot = drawOne(gen.pool, gen.draw, rng, state.serial + i, bag);
      if (!slot) {
        reasons.add('无放回候选已用完');
        break;
      }
      let found = false;
      const candidates = gen.source === 'candidates' ? gen.points.slice() : null;
      const tries = candidates?.length ?? (gen.source === 'point' || !gen.source ? 1 : 80);
      if (gen.source === 'area' && !bounds) break;
      for (let retry = 0; retry < tries; retry++) {
        if (++attempts % 80 === 0) yield { count: i, size: qty };
        let p;
        if (candidates) p = candidates.splice(integers(rng, 0, candidates.length - 1), 1)[0];
        else if (gen.source === 'area')
          p = [bounds.l + rng() * (bounds.r - bounds.l), bounds.t + rng() * (bounds.b - bounds.t)];
        else if (path) p = path.sample(path.length * rng()).p;
        else p = xy(gen);
        p = p.map((v) => round(v, 7));
        if (region && !hit(region, p)) {
          reasons.add('超出生成区域');
          continue;
        }
        if (avoids.some((a) => hit(a, p))) {
          reasons.add('命中避让区域');
          continue;
        }
        const batch = emit(geometry, slot, p, gen, state.serial + groups.length, kits);
        const rows = batch.rows.map(sc.data);
        if (rows.some((o) => avoids.some((a) => L.overlaps(o, a)))) {
          reasons.add('命中避让区域');
          continue;
        }
        if (
          gen.avoid !== false &&
          rows.some(
            (o) =>
              world.query(L.bounds(o), 'enemy').some((b) => L.overlaps(o, b)) ||
              taken.query(L.bounds(o)).some((b) => L.overlaps(o, b))
          )
        ) {
          reasons.add('生成点受阻');
          continue;
        }
        if (gap && !apart(p)) {
          reasons.add('最小间距不足');
          continue;
        }
        for (const o of rows) if (o.blockEnemy) taken.add(o);
        groups.push({ ...batch, p, slot, generator: gen.id, wave: state.wave + 1, time });
        found = true;
        break;
      }
      if (!found && gen.source === 'point' && gen.pool.length === 1) break;
    }
    state.rng = rng.get();
    state.serial += groups.length;
    advance(gen, state, time);
    return {
      groups,
      attempts,
      count: qty,
      short: qty - groups.length,
      reasons: qty > groups.length ? [...reasons] : [],
      time,
      wave: state.wave
    };
  }
  function* spawnSequence(
    sc,
    gen,
    { duration = 60, seed, trigger = false, maxWaves = 500, maxMembers = 50000, world = L.space(sc) } = {}
  ) {
    const state = startState(gen, seed),
      waves = [],
      groups = [];
    let n = 0,
      limited = false;
    if (trigger && state.enabled) state.next = gen.delay || 0;
    while (state.enabled && state.next !== null && state.next <= duration) {
      if (waves.length >= maxWaves || n >= maxMembers) {
        limited = true;
        break;
      }
      const wave = yield* spawnWave(sc, gen, state, { world, previous: groups, time: state.next });
      n += wave.groups.reduce((sum, g) => sum + g.rows.length, 0);
      groups.push(...wave.groups);
      waves.push(wave);
      if (wave.reasons.includes('已达存在上限') || (gen.limit && groups.length >= gen.limit)) break;
      if (waves.length % 10 === 0) yield { count: groups.length, size: n, waves: waves.length };
    }
    return { groups, waves, state, limited };
  }
  function fixGroups(groups) {
    const ids = new Map(),
      rows = L.replicate(
        groups.flatMap((g) => g.rows),
        ids,
        true
      );
    const links = groups
      .flatMap((g) => g.links)
      .map((a) => ({
        ...structuredClone(a),
        id: L.id(),
        from: ids.get(a.from),
        to: ids.get(a.to),
        doorId: ids.get(a.doorId) || ''
      }));
    return { rows, links };
  }
  Object.assign(L, {
    drawOneSlot: drawOne,
    startGenerator: startState,
    signalGenerator: signal,
    spawnWave,
    spawnSequence,
    fixGroups
  });
});
