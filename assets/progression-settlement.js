'use strict';
window.PG.module(function progressionSettlement() {
  const P = window.PG,
    { check, walkRound: round, walkOwn: own, walkToken: token, walkLayer: layer } = P;
  const stock = { balance: 'balances', holding: 'holdings' };
  function loadout(a, q, profileId = q.profileId) {
    const profile = a.growthProfiles.get(profileId),
      rows = a.seeds(profileId).filter((r) => r.scope === 'carry');
    const members = profile?.members?.length
      ? [...profile.members]
      : [...a.growthSubjects.keys(), '@actor', '@object'];
    for (const key of [q.actorId, q.objectId])
      if (key.startsWith('@') && !members.includes(key)) members.push(key);
    const carry = [];
    if (rows.length) {
      for (const r of rows) {
        check(!r.pending, '带入目标待解析 · ' + r.pending?.name);
        if (r.kind !== 'ability' || r.value)
          carry.push({ kind: r.kind, capsuleId: r.capsuleId, amount: r.amount });
      }
    } else {
      for (const [kind, field] of Object.entries(stock))
        for (const [capsuleId, amount] of Object.entries(q.book[field]))
          carry.push({ kind, capsuleId, amount });
      const skills = new Set(Object.values(q.book.abilities).flatMap((v) => Object.keys(v)));
      for (const capsuleId of skills) carry.push({ kind: 'ability', capsuleId, amount: 1 });
    }
    return { members, carry };
  }
  function depart(t, action, seed = false) {
    const { a, q } = t;
    check(q.phase === 'camp', '本局尚未结束');
    const profileId = action.profileId || q.profileId;
    const config = loadout(a, q, profileId),
      members = action.members || config.members,
      carry = action.carry || config.carry;
    const b = q.book,
      stash = structuredClone(b);
    q.camp = stash;
    q.phase = 'run';
    q.run++;
    q.flow = [];
    q.members = [...new Set(members)];
    for (const id of q.members)
      check(a.growthSubjects.has(id) || ['@actor', '@object'].includes(id), '出发成员已移除');
    for (const kind of ['actor', 'object'])
      if (!q.members.includes(q[kind + 'Id'])) {
        q[kind + 'Id'] = q.members.find((id) => a.growthSubjects.get(id)?.kind === kind) || '@' + kind;
      }
    b.holdings = {};
    b.balances = {};
    b.abilities = {};
    for (const row of carry) {
      const { kind, capsuleId: id, amount } = row;
      check(a.items.has(id), '出发资源或装备已移除');
      if (kind === 'ability') {
        for (const [key, list] of Object.entries(stash.abilities))
          if (list[id] && P.participates(q, key)) layer(b, 'abilities', key)[id] = true;
        continue;
      }
      const field = stock[kind];
      check(field && Number.isFinite(amount) && amount >= 0, '带入数量无效');
      const total = round(own(b[field], id) + amount);
      check(total <= own(stash[field], id), a.caption('items', id) + '带入数量超过库存');
      if (total) b[field][id] = total;
    }
    q.carry = structuredClone({ balances: b.balances, holdings: b.holdings, abilities: b.abilities });
    t.emit('start', '第 ' + q.run + ' 局 · ' + q.members.map(a.subjectName).join('、'), {
      members: q.members,
      carry: q.carry
    });
    for (const [kind, field] of Object.entries(stock))
      for (const [id, amount] of Object.entries(b[field]))
        t.emit('brought', '带入' + a.caption('items', id) + ' × ' + amount, { kind, id, amount });
    for (const r of a.seeds(profileId)) if (r.scope === 'run') P.walkChange(t, r, true);
  }
  function settlementRule(a, outcome, row, source) {
    const { kind, id } = row;
    const candidates = a.d.growthSettlements.filter(
      (r) => !r.pending && r.outcome === outcome && r.source === source
    );
    const exact = (type, key) =>
      candidates.find((r) => r.target === type && (r.targetId || r.capsuleId) === key);
    const effect = row.effectId && exact('effect', row.effectId);
    if (effect) return effect;
    const match = exact(kind, id);
    if (match) return match;
    const graphId = a.growthItems.get(kind === 'item' ? id : row.itemId)?.graphId;
    const graph = graphId && exact('graph', graphId);
    if (graph) return graph;
    const retain =
      row.retention ||
      a.d.growthRetentions.find((r) => r.kind === kind && r.capsuleId === id && !r.pending)?.retention;
    if (source === 'earned' && retain && retain !== 'outcome')
      return { mode: retain === 'run' ? 'drop' : 'keep' };
    return (
      candidates.find((r) => r.target === 'all') || {
        mode: source === 'brought' || (source === 'earned' && outcome === 'success') ? 'keep' : 'drop'
      }
    );
  }
  function resolver(t, outcome) {
    const { a } = t,
      bonuses = [],
      once = new Set(),
      caps = new Map(),
      remainder = new Map();
    function decide(row, source, amount, name, whole = false) {
      if (!amount) return 0;
      const rule = settlementRule(a, outcome, row, source);
      let kept = 0;
      if (rule.mode === 'keep') kept = amount;
      if (rule.mode === 'ratio') kept = round((amount * rule.amount) / 100);
      if (rule.mode === 'fixed') {
        const key = token(rule.id, row.kind, row.id, row.subject);
        kept = Math.min(amount, caps.get(key) ?? rule.amount);
        caps.set(key, round((caps.get(key) ?? rule.amount) - kept));
      }
      if (rule.mode === 'convert' || rule.mode === 'effect') {
        const stamp = token(rule.id, row.kind, row.id, row.subject);
        if (rule.mode === 'convert' || !once.has(stamp)) {
          bonuses.push({ rule, amount, subject: row.subject || '@global', name });
          once.add(stamp);
        }
      }
      if (whole) {
        const key = token(rule.id || rule.mode, row.kind, row.subject, row.id);
        const raw = round(kept + (remainder.get(key) || 0));
        kept = Math.floor(raw);
        remainder.set(key, round(raw - kept));
      }
      const detail = {
        id: row.id,
        kind: row.kind,
        subject: row.subject,
        source,
        amount,
        kept,
        mode: rule.mode,
        ruleId: rule.id
      };
      const action = source === 'spent' ? '返还' : '保留';
      const describe =
        rule.mode === 'ratio' || rule.mode === 'fixed'
          ? '（' + (rule.mode === 'ratio' ? rule.amount + '%' : '固定 ' + rule.amount) + '）'
          : '';
      if (row.kind !== 'claim')
        t.emit(
          'settlement',
          name +
            ' · ' +
            (source === 'brought' ? '带入剩余' : P.sources[source]) +
            ' ' +
            amount +
            '，' +
            action +
            ' ' +
            kept +
            describe,
          detail
        );
      return kept;
    }
    const pay = () => {
      for (const b of bonuses) {
        const r = a.growthEffects.get(b.rule.effectId);
        check(r && !r.pending, '结算奖励待解析');
        const resolved = P.resolved(a, r, r.at || 1, t.q.book.variables);
        if (b.rule.mode === 'convert') {
          const amount = round(b.amount * b.rule.amount);
          t.asset('balance', r.capsuleId, amount, b.name + '转换');
        } else t.effect(resolved, b.name + '结算', b.subject);
      }
    };
    return { decide, pay };
  }
  // Consume carried stock first. Earned lots retain their source effect and policy.
  function settleStock(t, field, kind, run, decide, recomputed) {
    const { a, q } = t,
      b = q.book;
    const entries = run.flow.filter((r) => r.kind === kind);
    const keys = new Set([...Object.keys(run.carry[field]), ...entries.map((r) => r.id)]);
    for (const id of keys) {
      const name = a.caption('items', id),
        brought = own(run.carry[field], id);
      const lots = [{ row: { kind, id }, amount: brought, source: 'brought' }],
        spent = [];
      let rewardUsed = 0,
        pointer = 0;
      for (const r of entries) {
        if (r.id !== id || !r.amount) continue;
        if (r.amount > 0) {
          lots.push({ row: r, amount: r.amount, source: 'earned' });
          continue;
        }
        let need = -r.amount;
        while (need > 0 && pointer < lots.length) {
          const lot = lots[pointer],
            used = Math.min(lot.amount, need);
          if (lot.row.reward) rewardUsed = round(rewardUsed + used);
          lot.amount = round(lot.amount - used);
          need = round(need - used);
          if (lot.amount === 0) pointer++;
        }
        check(!need, '消耗记录超过可用数量 · ' + name);
        spent.push(r);
      }
      let result = round(own(b[field], id) - brought);
      const grouped = new Map();
      for (const lot of lots)
        if (lot.amount && !lot.row.reward) {
          const key = token(lot.source, lot.row.retention, lot.row.effectId, lot.row.itemId);
          const entry = grouped.get(key) || { ...lot, amount: 0 };
          entry.amount = round(entry.amount + lot.amount);
          grouped.set(key, entry);
        }
      if (brought)
        t.emit('carried', name + ' · 共带入 ' + brought + '，剩余 ' + lots[0].amount, {
          kind,
          id,
          brought,
          remaining: lots[0].amount
        });
      for (const lot of grouped.values())
        result = round(result + decide(lot.row, lot.source, lot.amount, name));
      for (const row of spent) result = round(result + decide(row, 'spent', -row.amount, name));
      const newRewards = kind === 'balance' ? own(recomputed, id) : 0;
      result = round(result + Math.max(0, newRewards - rewardUsed));
      b[field][id] = result;
      t.emit('balance', name + ' · 局内 ' + own(run.book[field], id) + '，结算后 ' + result, {
        kind,
        id,
        from: own(run.book[field], id),
        to: result
      });
    }
    if (kind === 'balance')
      for (const [id, v] of Object.entries(recomputed))
        if (!keys.has(id)) b.balances[id] = round(own(b.balances, id) + v);
  }
  function settleTracks(t, run, decide) {
    const { q, a } = t,
      recomputed = {},
      groups = new Map();
    for (const row of run.flow)
      if (row.kind === 'track') {
        const key = token(row.subject, row.id),
          list = groups.get(key) || [];
        list.push(row);
        groups.set(key, list);
      }
    for (const entries of groups.values()) {
      const head = entries[0],
        id = head.id,
        key = head.subject,
        tr = a.growthTracks.get(id);
      check(tr, '等级体系已移除，无法结算');
      let state = P.trackOf(q, tr, key);
      const start = state;
      for (const r of entries) {
        if (r.reset) {
          state = { ...P.startTrack(tr), claim: [...state.claim] };
          continue;
        }
        const direct = r.direct;
        const name = a.subjectName(key) + ' · ' + tr.name + (direct ? '（等级）' : '（' + tr.xpName + '）');
        const amount = r.amount < 0 ? r.amount : decide(r, 'earned', r.amount, name, direct);
        if (r.set) {
          if (!amount) continue;
          const target = Math.max(0, (direct ? state.level - tr.start : state.total) + amount);
          state = P.advance(a, tr, { ...P.startTrack(tr), claim: state.claim }, target, {
            direct,
            variables: q.book.variables,
            force: true
          }).state;
          continue;
        }
        if (!amount) continue;
        const out = P.advance(a, tr, state, amount, { direct, variables: q.book.variables });
        state = out.state;
        for (const g of out.rewards) {
          recomputed[g.id] = round(own(recomputed, g.id) + g.amount);
          t.emit('reward', tr.name + ' ' + g.level + ' 级 · ' + a.caption('items', g.id) + ' +' + g.amount, {
            id: g.id,
            amount: g.amount,
            trackId: id,
            level: g.level
          });
        }
      }
      layer(q.book, 'tracks', key)[id] = state;
      const during = run.book.tracks[key][id];
      t.emit(
        'settledTrack',
        tr.name +
          ' · 局内 ' +
          during.level +
          ' 级 → 结算后 ' +
          state.level +
          ' 级' +
          (tr.mode === 'direct' ? '' : '，' + tr.xpName + ' ' + start.total + ' → ' + state.total),
        { id, subject: key, from: start.total, to: state.total, level: state.level, temporary: during.total }
      );
    }
    return recomputed;
  }

  function settleLevels(t, run, decide) {
    const { q, a } = t,
      b = q.book;
    const records = [];
    for (const [key, levels] of Object.entries(run.book.levels)) {
      if (key !== '@global' && !run.members.includes(key)) {
        records.push(...b.paid.filter((r) => r.subject === key));
        continue;
      }
      for (const [id, level] of Object.entries(levels)) {
        const n = a.growthItems.get(id);
        check(n, '成长项已移除，无法结算');
        const start = own(b.levels[key], id),
          before = run.flow.filter((r) => r.kind === 'item' && r.id === id && r.subject === key);
        const brought = Math.min(start, level, ...before.map((r) => r.to));
        const label = n.name + ' · ' + a.subjectName(key);
        let final = 0;
        const retain = (from, to, kept) => {
          const list = run.book.paid.filter(
            (p) => p.subject === key && p.itemId === id && p.level > from && p.level <= to
          );
          for (const r of list)
            if (r.level <= from + kept) records.push({ ...r, level: final + r.level - from });
          final += kept;
        };
        if (brought) {
          const row = { id, kind: 'item', subject: key };
          const kept =
            settlementRule(a, run.outcome, row, 'brought').mode === 'keep'
              ? brought
              : decide(row, 'brought', brought, label, true);
          retain(0, brought, kept);
        }
        if (level > brought) {
          // An increase followed by a refund only leaves the most recent surviving levels.
          const lots = [];
          for (const row of before) {
            if (row.amount < 0) {
              while (lots.length && lots.at(-1).from >= row.to) lots.pop();
              if (lots.at(-1)?.to > row.to) lots.at(-1).to = row.to;
              continue;
            }
            if (!row.amount) continue;
            if (lots.length && lots.at(-1).row.retention === row.retention) lots.at(-1).to = row.to;
            else lots.push({ row, from: row.from, to: row.to });
          }
          for (const { row, from, to } of lots)
            retain(from, to, decide(row, 'earned', to - from, label, true));
        }
        layer(b, 'levels', key)[id] = final;
      }
    }
    b.paid = records;
    b.resets = structuredClone(run.book.resets);
  }
  function settleGrants(t, run, decide) {
    const { a, q } = t,
      b = q.book;
    for (const [key, rows] of Object.entries(run.carry.abilities)) {
      for (const id of Object.keys(rows)) {
        const row = { kind: 'ability', subject: key, id };
        if (
          settlementRule(a, run.outcome, row, 'brought').mode !== 'keep' &&
          !decide(row, 'brought', 1, a.caption('items', id), true)
        )
          delete layer(b, 'abilities', key)[id];
      }
    }
    for (const r of run.flow) {
      if (r.kind === 'value') {
        if (decide(r, 'earned', 1, r.field === 'discounts' ? a.caption('growthItems', r.id) : r.id, true))
          (r.field ? b[r.field] : b)[r.id] = r.to;
      } else if (r.kind === 'claim') {
        if (decide(r, 'earned', 1, '', true) && !b.claimed.includes(r.id)) b.claimed.push(r.id);
      } else if (r.kind === 'mod') {
        if (decide(r, 'earned', 1, r.mod.key, true)) b.mods.push(r.mod);
      } else if (r.kind === 'ability' || r.kind === 'access') {
        const map = layer(b, r.kind === 'ability' ? 'abilities' : 'access', r.subject);
        if (r.amount < 0) delete map[r.id];
        else if (decide(r, 'earned', 1, r.name || a.caption('items', r.id), true)) map[r.id] = true;
      }
    }
  }
  function settle(t, outcome) {
    const { q, a } = t;
    check(q.phase === 'run' && q.camp, '本局已结算或尚未开始');
    check(a.outcome(outcome), '请指定有效的结局');
    check(!a.d.growthSettlements.some((r) => r.outcome === outcome && r.pending), '该结局有待解析的结算规则');
    const run = { ...q, outcome };
    q.phase = 'camp';
    q.book = q.camp;
    q.flow = [];
    q.members = [];
    delete q.camp;
    delete q.carry;
    t.emit('settlement', '第 ' + q.run + ' 局 · ' + a.outcome(outcome), { outcome, run: q.run });
    const { decide, pay } = resolver(t, outcome);
    settleLevels(t, run, decide);
    settleGrants(t, run, decide);
    const rewards = settleTracks(t, run, decide);
    for (const [kind, field] of Object.entries(stock)) settleStock(t, field, kind, run, decide, rewards);
    pay();
    q.lastOutcome = outcome;
    t.emit('end', '第 ' + q.run + ' 局结算完成', { outcome, run: q.run });
  }
  Object.assign(P, { loadout, depart, settle, settlementRule });
});
