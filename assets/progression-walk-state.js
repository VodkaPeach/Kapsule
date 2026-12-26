'use strict';
window.PG.module(function progressionWalkState() {
  const P = window.PG,
    { check } = P;
  const own = (obj, key, fallback = 0) => (Object.hasOwn(obj || {}, key) ? obj[key] : fallback);
  const round = (n) => P.precise(n, { precision: 10 });
  const token = (...v) => JSON.stringify(v);
  const active = (q, id) => id === '@global' || q.phase !== 'run' || q.members.includes(id);
  function subject(q, owner) {
    if (owner === 'global') return '@global';
    return q[owner + 'Id'] || '@' + owner;
  }
  function itemSubject(a, q, n) {
    return subject(q, P.config(a, n).owner);
  }
  const layer = (book, field, key) => (book[field][key] ??= {});
  function levelOf(a, q, n, key = itemSubject(a, q, n)) {
    return own(q.book.levels[key], n.id);
  }
  function trackOf(q, track, key = subject(q, track.owner)) {
    return own(q.book.tracks[key], track.id, null) || P.startTrack(track);
  }
  const mapFields = {
    quest: 'quests',
    manual: 'manual',
    attribute: 'attributes',
    counter: 'counters',
    exploration: 'explorations',
    flag: 'variables',
    enum: 'variables',
    number: 'variables',
    state: 'variables',
    discount: 'discounts'
  };
  function walkBook() {
    return {
      levels: {},
      tracks: {},
      balances: {},
      holdings: {},
      abilities: {},
      access: {},
      attributes: {},
      variables: {},
      quests: {},
      manual: {},
      counters: {},
      explorations: {},
      discounts: {},
      resets: {},
      paid: [],
      claimed: [],
      mods: []
    };
  }
  function visible(q, key) {
    return key === '@global' || (active(q, key) && [q.actorId, q.objectId].includes(key));
  }
  function facts(a, q) {
    const book = q.book,
      levels = {},
      tracks = {},
      abilities = {},
      access = {};
    for (const n of a.d.growthItems) {
      const key = itemSubject(a, q, n);
      const level = levelOf(a, q, n, key);
      if (level > 0 && active(q, key)) levels[n.id] = level;
    }
    for (const r of a.d.growthTracks) {
      const key = subject(q, r.owner);
      if (active(q, key)) tracks[r.id] = trackOf(q, r, key);
    }
    for (const key of Object.keys(book.abilities))
      if (visible(q, key)) Object.assign(abilities, book.abilities[key]);
    for (const key of Object.keys(book.access)) if (visible(q, key)) Object.assign(access, book.access[key]);
    const base = { ...book, levels, tracks, access, abilities };
    const primary = Object.values(tracks)[0];
    base.playerLevel ??= primary?.level;
    base.experience ??= primary?.total;
    const mods = book.mods.filter((m) => visible(q, m.subject));
    let prev = base,
      signature;
    // A sustained benefit can itself satisfy another guard. Always start from the original bases.
    for (let i = 0; i <= a.d.growthItems.length + 1; i++) {
      const stats = P.computeStats(a, { ...base, guardFacts: prev }, mods);
      const f = {
        ...base,
        stats,
        attributes: stats.attributes,
        abilities: { ...abilities },
        holdings: { ...book.holdings },
        access: { ...access },
        variables: { ...book.variables }
      };
      for (const r of stats.effects) {
        if (r.pending) {
          stats.errors.push('待解析 · ' + r.pending.name);
          continue;
        }
        if (r.kind === 'ability') f.abilities[r.capsuleId] = true;
        if (r.kind === 'state') f.variables[r.key] = r.value;
        if (r.kind === 'grant') f.holdings[r.capsuleId] = round(own(f.holdings, r.capsuleId) + r.amount);
        if (['area', 'level', 'access'].includes(r.kind))
          f.access[token(r.kind, r.targetId || r.capsuleId)] = true;
        if (['raise', 'experience', 'advance', 'resource'].includes(r.kind))
          stats.errors.push(P.effects[r.kind] + '需在取得时发放 · ' + r.source);
      }
      for (const [id, value] of Object.entries(f.abilities))
        if (value) f.holdings[id] = Math.max(1, own(f.holdings, id));
      const next = token(stats.effects.map((r) => [r.id, r.level]));
      if (signature === next || !a.d.growthPaths.some((p) => p.purpose === 'active' && levels[p.itemId]))
        return f;
      signature = next;
      prev = f;
    }
    prev.stats.errors.push('持续效果相互改变生效条件，请检查依赖');
    return prev;
  }
  function quote(a, q, n, f = facts(a, q)) {
    const result = P.eligibility(a, n, f);
    const rate = own(q.book.discounts, n.id, 100);
    result.subject = itemSubject(a, q, n);
    result.absent = !active(q, result.subject);
    for (const p of result.paths) {
      p.costs = p.costs.map((c) => {
        const amount = round((c.amount * rate) / 100);
        return {
          ...c,
          base: c.amount,
          rate,
          amount,
          missing: c.pending ? null : Math.max(0, round(amount - c.available))
        };
      });
      p.affordable = p.costs.every((c) => c.missing === 0);
      p.automatic = p.path.mode === 'auto' && p.costs.every((c) => !c.pending && c.amount === 0);
    }
    result.payable =
      !result.absent &&
      !result.reached &&
      !result.blocked &&
      result.paths.some((p) => p.state === true && p.affordable);
    return result;
  }
  function explain(a, state, p) {
    if (state.absent) return a.subjectName(state.subject) + '未参加本局';
    if (state.reached) return '已达上限';
    if (state.blocked)
      return state.exclusive
        .filter((x) => x.blocked)
        .map((x) => x.rule.name + '已选满 · ' + x.chosen.map((n) => n.name).join('、'))
        .join('，');
    if (!p) return '当前等级没有这条途径';
    if (p.state === null) return '待确认 · ' + p.pending.map((c) => P.conditionText(a, c)).join('、');
    if (!p.state)
      return (
        '前置未满足 · ' +
        p.children
          .filter((c) => c.state !== true)
          .map((c) => P.conditionText(a, c.rule))
          .join('、')
      );
    if (!p.affordable)
      return p.costs
        .filter((c) => c.missing !== 0)
        .map((c) =>
          c.pending
            ? '待解析 · ' + c.pending.name
            : a.caption('items', c.id) +
              ' ' +
              c.available +
              '/' +
              c.amount +
              '，还差 ' +
              c.missing +
              P.resourceUnit(a.items.get(c.id))
        )
        .join('、');
    return '';
  }
  function status(a, n, result) {
    const s = result,
      level = s.level ? ' · ' + s.level + ' 级' : '';
    if (s.absent) return { text: '本局未带入', style: 'muted' };
    if (s.blocked) return { text: '互斥锁定', style: 'warning' };
    if (s.obtained && s.active !== true)
      return { text: (s.active === null ? '生效待确认' : '暂时失效') + level, style: 'warning' };
    if (s.reached) return { text: s.limit === 1 ? '已取得' : '已达上限' + level, style: 'ready' };
    if (s.payable)
      return {
        text:
          (s.obtained
            ? '可升级'
            : s.paths.some((p) => p.state && p.affordable && p.path.mode === 'manual')
              ? '可取得'
              : s.paths.some((p) => p.state && p.affordable && p.path.mode === 'auto')
                ? '等待选择'
                : '可授予') + level,
        style: 'ready'
      };
    if (s.state === true)
      return {
        text:
          (s.paths.some((p) => p.state && p.costs.some((c) => c.pending)) ? '成本待解析' : '资源不足') +
          level,
        style: 'warning'
      };
    return {
      text: (s.state === null ? '待确认' : '前置未满足') + level,
      style: s.state === null ? 'warning' : 'muted'
    };
  }
  function walkInitial(a, profileId = '') {
    const r = profileId ? a.growthProfiles.get(profileId) : {};
    check(!!r, '走查起点已移除');
    const q = {
      phase: 'camp',
      run: 0,
      actorId: r.actorId || '@actor',
      objectId: r.objectId || '@object',
      profileId,
      book: walkBook(),
      members: [],
      flow: [],
      autoLocks: []
    };
    const t = P.walkTransaction(a, q, { initial: true });
    for (const seed of a.seeds(profileId)) if (seed.scope === 'base') P.walkChange(t, seed, true);
    if (r.startRun) P.depart(t, { profileId }, true);
    return q;
  }
  const keyName = (a, c) =>
    c.key ||
    a.caption('items', c.capsuleId) ||
    a.caption('growthItems', c.targetId) ||
    a.caption('growthTracks', c.targetId) ||
    P.operations[c.kind];
  function walkTitle(a, c) {
    if (!c) return '起点';
    if (c.pending) return '待解析 · ' + c.pending.name;
    if (c.kind === 'sync') return '检查自动取得';
    if (c.kind === 'take') {
      const path = a.growthPaths.get(c.targetId);
      return path ? a.caption('growthItems', path.itemId) + ' · ' + path.name : '途径已移除';
    }
    if (c.kind === 'end') return a.outcome(c.outcome) || '结局已移除';
    if (c.kind === 'start') return '开始新局';
    if (c.kind === 'switch') return '切换至' + a.subjectName(c.targetId);
    if (c.kind === 'reset') return a.caption('growthResets', c.targetId) || '重置规则已移除';
    if (c.kind === 'respec' || c.kind === 'swap')
      return (
        P.operations[c.kind] +
        ' · ' +
        (a.caption(P.walkTarget('growthSteps', c)?.[1], c.targetId) || P.scopes[c.scope])
      );
    if (c.kind === 'event') return c.key;
    if (c.kind === 'remove') return '移除' + keyName(a, c);
    const op =
      { add: ' +', sub: ' −' }[c.operation] || (['gainXp', 'advance'].includes(c.kind) ? ' +' : ' → ');
    const value = typeof c.value === 'boolean' ? (c.value ? '是' : '否') : (c.value ?? c.amount ?? '');
    return (
      keyName(a, c) +
      op +
      value +
      ({ discount: '%', gainXp: ' 经验', xp: ' 经验', rank: ' 级', advance: ' 级', grantItem: ' 级' }[
        c.kind
      ] || '')
    );
  }
  Object.assign(P, {
    walkOwn: own,
    walkRound: round,
    walkToken: token,
    participates: active,
    subject,
    itemSubject,
    walkLayer: layer,
    levelOf,
    trackOf,
    mapFields,
    walkBook,
    facts,
    quote,
    explain,
    walkStatus: status,
    walkInitial,
    walkTitle
  });
});
