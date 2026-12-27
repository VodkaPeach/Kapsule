'use strict';
window.PG.module(function progressionWalkRecords() {
  const P = window.PG,
    { valid, check, walkToken: token } = P;
  const reserved = ['@global', '@actor', '@object'];
  const snapshotKinds = ['items', 'levels', 'objects', ...P.collections];
  const object = (v) => v && typeof v === 'object' && !Array.isArray(v);
  function translateAction(action, ref) {
    const r = structuredClone(action);
    const target = P.walkTarget('growthSteps', r);
    if (target && r[target[0]]) r[target[0]] = ref(target[1], r[target[0]]);
    for (const { field, kind, key } of P.walkRefs('growthSteps', action)) r[field] = ref(kind, key);
    if (r.members) r.members = r.members.map((k) => (reserved.includes(k) ? k : ref('growthSubjects', k)));
    for (const c of r.carry || []) c.capsuleId = ref('items', c.capsuleId);
    return r;
  }
  function translateState(state, ref) {
    const q = JSON.parse(JSON.stringify(state));
    const remap = (k, id) => (id ? ref(k, id) : id);
    const subject = (id) => (reserved.includes(id) ? id : remap('growthSubjects', id));
    const assets = (id) => ref('items', id),
      node = (id) => ref('growthItems', id);
    const fields = (values, map, fn = (v) => v) =>
      Object.fromEntries(Object.entries(values).map(([id, v]) => [map(id), fn(v)]));
    const access = (id) => {
      const parts = JSON.parse(id),
        kind = { area: 'objects', level: 'levels', access: 'items' }[parts[0]];
      if (parts.length === 2 && kind) parts[1] = ref(kind, parts[1]);
      return JSON.stringify(parts);
    };
    function claim(id) {
      const [key, n, e, level, run] = JSON.parse(id);
      return token(subject(key), node(n), ref('growthEffects', e), level, run);
    }
    function mod(r) {
      r.id = ref('growthEffects', r.id);
      r.subject = subject(r.subject);
      r.itemId = node(r.itemId);
      return r;
    }
    function receipt(r) {
      r.subject = subject(r.subject);
      r.actorId = subject(r.actorId);
      r.objectId = subject(r.objectId);
      r.itemId = node(r.itemId);
      r.pathId = remap('growthPaths', r.pathId);
      for (const cost of r.paid) cost.id = assets(cost.id);
      return r;
    }
    function stock(b) {
      b.balances = fields(b.balances, assets);
      b.holdings = fields(b.holdings, assets);
      b.abilities = fields(b.abilities, subject, (v) => fields(v, assets));
    }
    function book(b) {
      stock(b);
      b.levels = fields(b.levels, subject, (v) => fields(v, node));
      b.tracks = fields(b.tracks, subject, (v) =>
        fields(
          v,
          (id) => ref('growthTracks', id),
          (tr) => {
            tr.claim = tr.claim.map((key) => {
              const [id, l] = JSON.parse(key);
              return token(ref('growthRewards', id), l);
            });
            return tr;
          }
        )
      );
      b.access = fields(b.access, subject, (v) => fields(v, access));
      b.discounts = fields(b.discounts, node);
      b.resets = fields(b.resets, (id) => ref('growthResets', id));
      b.claimed = b.claimed.map(claim);
      b.paid = b.paid.map(receipt);
      b.mods = b.mods.map(mod);
    }
    q.actorId = subject(q.actorId);
    q.objectId = subject(q.objectId);
    q.members = q.members.map(subject);
    q.autoLocks = (q.autoLocks || []).map((v) => {
      const [key, id] = JSON.parse(v);
      return token(subject(key), node(id));
    });
    q.profileId = remap('growthProfiles', q.profileId);
    if (q.lastOutcome && !Object.hasOwn(P.outcomes, q.lastOutcome))
      q.lastOutcome = ref('growthOutcomes', q.lastOutcome);
    book(q.book);
    if (q.camp) book(q.camp);
    if (q.carry) stock(q.carry);
    for (const e of q.flow) {
      if (e.kind === 'item' || (e.kind === 'value' && e.field === 'discounts')) e.id = node(e.id);
      if (['balance', 'holding', 'ability'].includes(e.kind)) e.id = assets(e.id);
      if (e.kind === 'claim') e.id = claim(e.id);
      if (e.kind === 'access') e.id = access(e.id);
      if (e.kind === 'track') e.id = ref('growthTracks', e.id);
      if (e.kind === 'mod') {
        e.id = ref('growthEffects', e.id);
        mod(e.mod);
      }
      if (e.subject) e.subject = subject(e.subject);
      if (e.receipt) receipt(e.receipt);
      for (const [f, k] of Object.entries({
        effectId: 'growthEffects',
        pathId: 'growthPaths',
        itemId: 'growthItems',
        trackId: 'growthTracks'
      }))
        if (e[f]) e[f] = ref(k, e[f]);
    }
    return q;
  }
  function archiveWalk(a, w, name) {
    const seen = new Map();
    const register = (kind, id) => {
      const tag = token(kind, id);
      if (!seen.has(tag)) seen.set(tag, { kind, key: id, id, name: a.caption(kind, id) || id });
      return id;
    };
    const history = w.log.slice(0, w.cursor);
    translateState(w.initial, register);
    translateState(w.state, register);
    for (const l of history) {
      translateAction(l.action, register);
      for (const e of l.events) {
        if (e.effectId) register('growthEffects', e.effectId);
        if (e.pathId) register('growthPaths', e.pathId);
        if (e.kind === 'item') register('growthItems', e.id);
      }
    }
    const snapshot = (state) => {
      const f = P.facts(a, state);
      for (const [field, kind] of Object.entries({
        levels: 'growthItems',
        balances: 'items',
        abilities: 'items',
        tracks: 'growthTracks'
      }))
        for (const id of Object.keys(f[field])) register(kind, id);
      return {
        attributes: f.attributes,
        levels: f.levels,
        abilities: f.abilities,
        access: f.access,
        balances: f.balances,
        tracks: f.tracks
      };
    };
    const snapshots = w.states.slice(0, w.cursor + 1).map(snapshot);
    return P.create('growthRuns', {
      name,
      created: Date.now(),
      snapshotKeys: true,
      bindings: [...seen.values()],
      initial: structuredClone(w.initial),
      state: structuredClone(w.state),
      log: structuredClone(history),
      snapshots: structuredClone(snapshots)
    });
  }
  function historyRef(a, run) {
    const mapping = new Map(run.bindings.map((r) => [token(r.kind, r.key), r]));
    return (kind, key) => {
      const b = mapping.get(token(kind, key));
      check(
        b?.id && a[kind]?.has(b.id),
        '记录中的' + (P.labels[kind] || '引用') + '已不可用 · ' + (b?.name || key)
      );
      return b.id;
    };
  }
  function resumeWalk(a, run, field = 'state') {
    return translateState(run[field], historyRef(a, run));
  }
  function validateRun(r) {
    check(
      Array.isArray(r.bindings) &&
        Array.isArray(r.log) &&
        Array.isArray(r.snapshots) &&
        r.snapshots.length === r.log.length + 1 &&
        Number.isFinite(r.created),
      '走查记录的时间或历史不完整'
    );
    const ids = new Set();
    for (const b of r.bindings) {
      const key = token(b.kind, b.key);
      check(
        snapshotKinds.includes(b.kind) &&
          valid(b.key) &&
          typeof b.id === 'string' &&
          (!b.id || valid(b.id)) &&
          valid(b.name) &&
          !ids.has(key),
        '历史身份无效或重复'
      );
      ids.add(key);
    }
    function safe(o, depth = 0) {
      check(depth < 64, '走查记录嵌套过深');
      if (typeof o === 'number') check(Number.isFinite(o), '走查记录数值无效');
      if (!o || typeof o !== 'object') return;
      for (const [k, v] of Object.entries(o)) {
        check(valid(k), '走查记录字段无效');
        safe(v, depth + 1);
      }
    }
    safe(r);
    const ref = (kind, key) => {
      check(ids.has(token(kind, key)), '走查记录缺少历史身份');
      return key;
    };
    for (const l of r.log) {
      check(
        object(l.action) &&
          valid(l.title) &&
          Array.isArray(l.events) &&
          l.events.every((e) => valid(e.text) && valid(e.type)),
        '走查步骤不完整'
      );
      translateAction(l.action, ref);
      for (const e of l.events) {
        if (e.funds !== undefined)
          check(
            Array.isArray(e.funds) &&
              e.funds.every(
                (g) =>
                  valid(g.id) &&
                  Array.isArray(g.ranges) &&
                  g.ranges.every(
                    (b) =>
                      Array.isArray(b) &&
                      b.length === 2 &&
                      b.every(Number.isFinite) &&
                      b[0] >= 0 &&
                      b[1] >= b[0]
                  )
              ),
            '走查的余额条件无效'
          );
        if (r.snapshotKeys) {
          if (e.effectId) ref('growthEffects', e.effectId);
          if (e.pathId) ref('growthPaths', e.pathId);
          if (e.kind === 'item') ref('growthItems', e.id);
        }
      }
    }
    for (const s of r.snapshots) {
      check(
        ['attributes', 'levels', 'abilities', 'access', 'balances', 'tracks'].every((f) => object(s[f])),
        '走查结果不完整'
      );
      if (r.snapshotKeys)
        for (const [field, kind] of Object.entries({
          levels: 'growthItems',
          balances: 'items',
          abilities: 'items',
          tracks: 'growthTracks'
        }))
          for (const id of Object.keys(s[field])) ref(kind, id);
    }
    for (const q of [r.initial, r.state]) {
      check(
        ['camp', 'run'].includes(q.phase) &&
          Number.isSafeInteger(q.run) &&
          q.run >= 0 &&
          Array.isArray(q.members) &&
          Array.isArray(q.flow),
        '走查局数或阶段不正确'
      );
      check(
        q.phase === 'camp' ? !q.camp && !q.carry && !q.flow.length : object(q.camp) && object(q.carry),
        '缺少本局出发信息'
      );
      for (const b of [q.book, q.camp].filter(Boolean)) {
        for (const [k, value] of Object.entries(P.walkBook()))
          check(Array.isArray(value) ? Array.isArray(b[k]) : object(b[k]), '走查记录缺少 ' + k);
        for (const v of [...Object.values(b.balances), ...Object.values(b.holdings)])
          check(Number.isFinite(v) && v >= 0, '余额或数量无效');
        for (const levels of Object.values(b.levels))
          check(
            Object.values(levels).every((v) => Number.isSafeInteger(v) && v >= 0),
            '历史等级无效'
          );
        for (const p of b.paid)
          check(
            p.paid.every(
              (c) => Number.isFinite(c.amount) && c.amount >= 0 && Number.isFinite(c.base) && c.base >= 0
            ),
            '支付记录无效'
          );
      }
      translateState(q, ref);
    }
  }
  Object.assign(P, { archiveWalk, historyRef, resumeWalk, translateAction, translateState, validateRun });
});
