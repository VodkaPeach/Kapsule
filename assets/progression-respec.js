'use strict';
window.PG.module(function progressionRespec() {
  const P = window.PG,
    { check, walkToken: token, walkRound: round, walkLayer: layer } = P;
  function entries(a, q) {
    const list = [];
    for (const [subject, levels] of Object.entries(q.book.levels))
      for (const [id, level] of Object.entries(levels)) {
        const n = a.growthItems.get(id);
        if (!n || !level) continue;
        list.push({ subject, n, level, key: token(subject, id) });
      }
    return list;
  }
  function context(q, row, receipt) {
    const v = { ...q, phase: 'camp' };
    if (receipt?.actorId) v.actorId = receipt.actorId;
    if (receipt?.objectId) v.objectId = receipt.objectId;
    if (row.subject !== '@global') v[row.owner + 'Id'] = row.subject;
    return v;
  }
  function scopeRows(a, q, r, rows) {
    const id = r.targetId,
      scope = r.scope || 'level',
      keep = new Set(r.keepIds || []);
    const branch = scope === 'branch' ? P.trace(a, [id], true) : null;
    function includes({ n, subject }) {
      if (keep.has(n.id) || !P.participates(q, subject)) return false;
      if (scope === 'all') return true;
      if (scope === 'actor' || scope === 'object') return subject === id;
      if (subject !== P.itemSubject(a, q, n)) return false;
      if (scope === 'graph') return n.graphId === id;
      if (scope === 'branch') return branch.has(n.id);
      return n.id === id;
    }
    return rows.filter(includes).map((row) => ({ ...row, to: scope === 'level' ? row.level - 1 : 0 }));
  }
  function unmetLevel(a, before, after, row, affected) {
    // Compare complete paths in the context in which this owner acquired the level.
    // Unrelated stale prerequisites do not turn into a new dependency.
    const { n, subject } = row;
    if (!affected.has(n.id)) return;
    const receipts = before.book.paid.filter((r) => r.subject === subject && r.itemId === n.id);
    const owner = P.config(a, n).owner;
    const upto = P.levelOf(a, after, n, subject);
    const tiers = new Set([1, ...a.tiers(n.id).map((r) => r.level), ...receipts.map((r) => r.level)]);
    let firstBase = 1;
    while (firstBase <= upto && a.tier(n.id, firstBase)) firstBase++;
    tiers.add(firstBase);
    for (const level of [...tiers].filter((v) => v <= upto).sort((x, y) => x - y)) {
      const receipt = receipts.find((r) => r.level === level);
      const view = { ...row, owner };
      const prev = P.facts(a, context(before, view, receipt)),
        next = P.facts(a, context(after, view, receipt));
      const tier = P.atLevel(a, n.id, level, { design: true });
      const paths = tier.paths(n.id);
      const has = (f) => paths.some((p) => P.evaluatePath(tier, p, f).state === true);
      if (!has(next) && has(prev)) return level;
    }
  }
  function dependencies(a, q, rows, targets, mode, keep = [], previous = q) {
    const affected = new Set(),
      changes = new Map(),
      draft = structuredClone(q);
    function include(row) {
      changes.set(row.key, row);
      layer(draft.book, 'levels', row.subject)[row.n.id] = row.to;
      for (const r of a.incoming(row.n.id)) {
        if (r.kind !== 'item') continue;
        const p = a.growthPaths.get(r.pathId);
        if (p && p.purpose !== 'active') affected.add(p.itemId);
      }
    }
    if (previous !== q)
      for (const c of a.d.growthConditions) {
        if (['rank', 'playerLevel', 'experience'].includes(c.kind))
          affected.add(a.growthPaths.get(c.pathId)?.itemId);
      }
    for (const row of targets) include(row);
    if (mode === 'keep') return [...changes.values()];
    const losses = [];
    for (let pass = 0; pass <= rows.length; pass++) {
      let changed = false;
      for (const row of rows) {
        if (keep.includes(row.n.id) || changes.get(row.key)?.to === 0) continue;
        const level = unmetLevel(a, previous, draft, row, affected);
        if (!level) continue;
        const named =
          a.caption('growthGraphs', row.n.graphId) +
          ' / ' +
          row.n.name +
          ' · ' +
          a.subjectName(row.subject) +
          ' ' +
          level +
          ' 级';
        if (mode === 'block' || !P.participates(q, row.subject)) {
          losses.push(named);
          continue;
        }
        include({ ...row, to: level - 1, dependent: true });
        changed = true;
      }
      if (!changed) break;
    }
    check(!losses.length, '后续仍依赖这项进度 · ' + [...new Set(losses)].join('、'));
    return [...changes.values()];
  }
  function refund(t, r, receipt) {
    const { a } = t;
    for (const cost of receipt.paid) {
      if (!cost.amount) continue;
      const rule = a.refunds(r.id).find((c) => c.capsuleId === cost.id) || r;
      const amount =
        rule.refund === 'none'
          ? 0
          : rule.refund === 'ratio'
            ? round((cost.amount * rule.amount) / 100)
            : rule.refund === 'fixed'
              ? Math.min(cost.amount, rule.amount)
              : cost.amount;
      const detail = {
        type: 'refund',
        basePaid: cost.amount,
        original: cost.base,
        itemId: receipt.itemId,
        level: receipt.level
      };
      t.asset(
        'balance',
        cost.id,
        amount,
        '退款 · 原价 ' + cost.base + '，实付 ' + cost.amount + '，退 ' + amount,
        detail
      );
    }
  }
  function release(t, r, row, reset) {
    const { a, q } = t,
      { subject, n, level, to } = row;
    const matches = (p) => p.subject === subject && p.itemId === n.id && p.level > to;
    const receipts = q.book.paid.filter(matches);
    q.book.paid = q.book.paid.filter((p) => !matches(p));
    layer(q.book, 'levels', subject)[n.id] = to;
    t.skip.add(n.id);
    const detail = {
      kind: 'item',
      id: n.id,
      subject,
      from: level,
      to,
      amount: to - level,
      dependent: !!row.dependent
    };
    t.flow(detail);
    t.emit(
      reset ? 'reset' : 'respec',
      (row.dependent ? '连带退回 · ' : '') +
        a.subjectName(subject) +
        ' · ' +
        n.name +
        ' ' +
        level +
        ' → ' +
        to +
        ' 级',
      detail
    );
    if (!to)
      for (const limit of n.limitIds || [])
        t.emit('release', a.caption('growthLimits', limit) + ' · 释放 1 个名额', { id: limit, itemId: n.id });
    if (!reset) for (const receipt of receipts) refund(t, r, receipt);
    return level - to;
  }
  function resetTracks(t, scope, id) {
    const { a, q } = t;
    if (!['all', 'actor', 'object'].includes(scope)) return 0;
    let total = 0;
    for (const [key, tracks] of Object.entries(q.book.tracks)) {
      if ((scope !== 'all' && key !== id) || !P.participates(q, key)) continue;
      for (const [trackId, prev] of Object.entries(tracks)) {
        const r = a.growthTracks.get(trackId);
        if (!r || (!prev.total && prev.level === r.start)) continue;
        total += prev.level - r.start;
        tracks[trackId] = { ...P.startTrack(r), claim: [...prev.claim] };
        t.flow({
          kind: 'track',
          id: trackId,
          subject: key,
          amount: r.start - prev.level,
          reset: true,
          set: true,
          direct: true
        });
        t.emit('reset', a.subjectName(key) + ' · ' + r.name + ' ' + prev.level + ' → ' + r.start + ' 级', {
          id: trackId,
          subject: key,
          from: prev.level,
          to: r.start
        });
      }
    }
    return total;
  }
  function respec(t, r) {
    const { a, q } = t,
      b = q.book,
      reset = r.kind === 'reset',
      swap = r.kind === 'swap';
    const rule = reset
      ? a.growthResets.get(r.targetId)
      : r.ruleId
        ? a.growthRespecs.get(r.ruleId)
        : P.defaults.growthRespecs();
    check(rule && !rule.pending, '规则已移除或引用待解析');
    check(rule.gate !== 'deny', '该规则禁止洗点');
    if (rule.requirePathId) {
      const state = P.walkCondition(a, rule.requirePathId, t.facts());
      check(state === true, state === null ? '触发条件待确认' : '触发条件未满足');
    }
    if (swap) {
      const old = a.growthItems.get(r.targetId),
        next = a.growthItems.get(a.growthPaths.get(r.pathId)?.itemId);
      check(
        next && old && old !== next && old.limitIds?.some((id) => next.limitIds?.includes(id)),
        '请选择同一互斥组的其他路线'
      );
      check(P.levelOf(a, q, next) === 0, '新路线已经取得');
    }
    const scope = reset ? rule : swap ? { scope: 'item', targetId: r.targetId } : r;
    const rows = entries(a, q),
      selected = scopeRows(a, q, scope, rows);
    const previous = !reset && ['all', 'actor', 'object'].includes(scope.scope) ? structuredClone(q) : q;
    let total = resetTracks(t, scope.scope, scope.targetId);
    const changes = dependencies(a, q, rows, selected, reset ? 'keep' : rule.depend, rule.keepIds, previous);
    check(changes.length || t.events.some((e) => e.type === 'reset') || reset, '所选范围没有可退回的进度');
    if (rule.gate === 'fee' && rule.fee > 0)
      t.asset('balance', rule.capsuleId, -rule.fee, '洗点费用', { type: 'fee' });
    for (const row of changes) total += release(t, rule, row, reset);
    if (swap) t.take(r.pathId);
    if (reset) {
      const count = (b.resets[rule.id] || 0) + 1;
      b.resets[rule.id] = count;
      t.emit('reset', rule.name + ' · 第 ' + count + ' 次，退回 ' + total + ' 级', {
        id: rule.id,
        count,
        amount: total
      });
      if (rule.convertId && total) {
        const effect = a.growthEffects.get(rule.convertId);
        check(effect?.capsuleId, '转换目标待解析');
        t.asset('balance', effect.capsuleId, round(total * rule.amount), rule.name + '进度转换');
      }
      if (rule.effectId) {
        const effect = a.growthEffects.get(rule.effectId);
        t.effect(P.resolved(a, effect, effect.at || 1, b.variables), rule.name);
      }
    }
  }
  Object.assign(P, { respec });
});
