'use strict';
window.PG.module(function progressionWalk() {
  const P = window.PG,
    { check, walkRound: round, walkOwn: own, walkLayer: layer, walkToken: token } = P;
  const copy = structuredClone;
  const print = (v) => (typeof v === 'boolean' ? (v ? '是' : '否') : (v ?? '未设置'));
  const fmt = (a, id, v) => v + P.resourceUnit(a.items.get(id));
  const resource = (a, id) => a.caption('items', id);
  const complete = (r) =>
    check(r && !r.pending, r?.pending ? '目标待解析 · ' + r.pending.name : '引用已失效');
  function walkTransaction(a, q, opt = {}) {
    const t = {
      a,
      q,
      opt,
      events: [],
      frames: [],
      choices: [],
      stack: new Set(),
      skip: new Set(),
      changes: 0
    };
    t.emit = (type, text, data = {}) => {
      if (opt.initial) return;
      check(t.events.length < 20000, '单次变化超过 20000 项，请缩小范围');
      const event = { type, text, ...data };
      t.events.push(event);
      if (opt.frames) t.frames.push({ event, ...(opt.captureStates ? { state: copy(q) } : {}) });
    };
    t.flow = (entry) => {
      if (q.phase === 'run') q.flow.push(entry);
    };
    t.facts = () => P.facts(a, q);
    t.asset = (...args) => asset(t, ...args);
    t.effect = (...args) => effect(t, ...args);
    t.acquire = (...args) => acquire(t, ...args);
    t.track = (...args) => track(t, ...args);
    t.take = (...args) => take(t, ...args);
    return t;
  }
  function asset(t, kind, id, amount, source = '', extra = {}) {
    const { a, q } = t;
    check(a.items.has(id), '资源或装备已移除');
    const field = kind === 'holding' ? 'holdings' : 'balances',
      old = own(q.book[field], id),
      next = round(old + amount);
    check(Number.isFinite(amount) && next >= 0, resource(a, id) + '不足，还差 ' + fmt(a, id, -next));
    q.book[field][id] = next;
    const row = { kind, id, amount: round(next - old), from: old, to: next, source, ...extra };
    t.flow(row);
    const cost =
      extra.base !== undefined && extra.base !== -amount
        ? '（原价 ' + extra.base + '，实付 ' + -amount + '）'
        : '';
    t.emit(
      extra.type || (amount < 0 ? 'spent' : 'gain'),
      source + ' · ' + resource(a, id) + ' ' + old + ' → ' + fmt(a, id, next) + cost,
      row
    );
  }
  function track(t, r, value, direct, extra = {}, key = P.subject(t.q, r.owner)) {
    const { a, q } = t;
    check(P.participates(q, key), a.subjectName(key) + '未参加本局');
    const prev = P.trackOf(q, r, key);
    const out = P.advance(a, r, prev, value, { direct, variables: q.book.variables });
    layer(q.book, 'tracks', key)[r.id] = out.state;
    const detail = {
      kind: 'track',
      id: r.id,
      subject: key,
      amount: value,
      direct: !!direct || r.mode === 'direct',
      from: prev.total,
      to: out.state.total,
      level: out.state.level,
      retention: r.retention,
      ...extra
    };
    t.flow(detail);
    const title = a.subjectName(key) + ' · ' + r.name;
    t.emit(
      'track',
      title +
        ' ' +
        prev.level +
        ' → ' +
        out.state.level +
        ' 级' +
        (r.mode === 'direct' ? '' : '，' + r.xpName + ' ' + prev.total + ' → ' + out.state.total),
      detail
    );
    for (const gift of out.rewards)
      t.asset(
        'balance',
        gift.id,
        gift.amount,
        r.name + ' ' + gift.level + ' 级' + (gift.kind === 'overflow' ? '溢出转换' : '奖励'),
        { reward: true, trackId: r.id, level: gift.level }
      );
  }
  function grant(t, field, id, subject, value, source, extra = {}) {
    const { a, q } = t;
    const map = layer(q.book, field, subject);
    const old = !!own(map, id);
    if (value) map[id] = true;
    else delete map[id];
    const row = {
      kind: field === 'access' ? 'access' : 'ability',
      id,
      subject,
      amount: Number(value) - Number(old),
      ...extra
    };
    if (old !== value) t.flow(row);
    const label =
      field === 'access'
        ? '开放探索资格 · ' + extra.name + '（通行须在关卡中验证）'
        : (value ? '获得' : '移除') + '能力 · ' + resource(a, id);
    t.emit('grant', source + ' · ' + label, row);
  }
  function setValue(t, field, key, value, source, extra = {}) {
    const b = t.q.book;
    const obj = field ? b[field] : b;
    const old = own(obj, key, null);
    obj[key] = value;
    const row = { kind: 'value', field, id: key, from: old, to: value, amount: 1, ...extra };
    t.flow(row);
    t.emit(
      'value',
      source +
        ' · ' +
        (field === 'discounts' ? t.a.caption('growthItems', key) + '实付比例' : key) +
        ' ' +
        print(old) +
        ' → ' +
        print(value) +
        (field === 'discounts' ? '%' : ''),
      row
    );
  }
  function effect(t, r, source, key = '@global', extra = {}) {
    const { a, q } = t;
    const meta = { ...extra, effectId: r.id };
    if (r.retention) meta.retention = r.retention;
    const id = r.targetId || r.capsuleId;
    if (r.pending && ['area', 'level', 'access'].includes(r.kind)) {
      const name = r.pending.name;
      return grant(t, 'access', token(r.kind, r.pending.source, r.pending.key), key, true, source, {
        ...meta,
        name: name + ' · 目标待解析'
      });
    }
    complete(r);
    switch (r.kind) {
      case 'resource':
      case 'grant':
        return t.asset(r.kind === 'resource' ? 'balance' : 'holding', id, r.amount, source, meta);
      case 'ability':
        return grant(t, 'abilities', id, key, true, source, meta);
      case 'area':
      case 'level':
      case 'access':
        return grant(t, 'access', token(r.kind, id), key, true, source, {
          ...meta,
          name: a.caption(P.target('growthEffects', r)[1], id)
        });
      case 'raise': {
        const n = a.growthItems.get(id);
        complete(n);
        check(r.amount <= 10000, '单次提升超过 10000 级');
        for (let j = 0; j < r.amount; j++) {
          if (P.levelOf(a, q, n) >= P.ceiling(P.config(a, n))) break;
          t.acquire(n, '', { source, granted: true, retention: r.retention });
        }
        return;
      }
      case 'experience':
      case 'advance': {
        const tr = a.growthTracks.get(id);
        check(tr, '等级体系已移除');
        return t.track(tr, r.amount, r.kind === 'advance', {
          effectId: r.id,
          retention: r.retention || tr.retention
        });
      }
      case 'state':
        return setValue(t, 'variables', r.key, r.value, source, meta);
      case 'stat': {
        const mod = { ...copy(r), subject: key, source };
        q.book.mods.push(mod);
        t.flow({ kind: 'mod', mod, id: r.id, amount: 1, subject: key, ...meta });
        t.emit('modifier', source + ' · ' + r.key + ' ' + P.statOps[r.statOp || 'add'] + ' ' + r.value, {
          effectId: r.id,
          subject: key
        });
        return;
      }
      default:
        throw Error('未识别的成长效果');
    }
  }
  function condition(a, pathId, f) {
    const p = a.growthPaths.get(pathId);
    check(p, '条件途径已移除');
    return P.evaluatePath(a, p, f).state;
  }
  function acquire(t, n, pathId = '', opt = {}) {
    const { a, q } = t,
      b = q.book,
      key = P.itemSubject(a, q, n),
      cfg = P.config(a, n);
    const from = P.levelOf(a, q, n, key),
      level = from + 1;
    check(P.participates(q, key), a.subjectName(key) + '未参加本局');
    check(level <= P.ceiling(cfg), n.name + '已达上限');
    check(!t.stack.has(n.id) && t.stack.size < 128, '成长效果循环或连续授予过深 · ' + n.name);
    check(++t.changes <= 10000, '一次走查超过 10000 次取得，已撤回本次操作');
    if (opt.granted) check(!P.limits(a, n, t.facts()).some((l) => l.blocked), n.name + '与已选项互斥');
    t.stack.add(n.id);
    const source = opt.source || a.caption('growthPaths', pathId);
    const receipt = {
      subject: key,
      actorId: q.actorId,
      objectId: q.objectId,
      itemId: n.id,
      pathId,
      level,
      paid: opt.paid || [],
      source
    };
    layer(b, 'levels', key)[n.id] = level;
    b.paid.push(receipt);
    const retention = opt.retention || cfg.retention || a.growthGraphs.get(n.graphId)?.retention || '';
    const record = {
      kind: 'item',
      id: n.id,
      subject: key,
      amount: 1,
      from,
      to: level,
      level,
      pathId,
      receipt,
      retention,
      auto: !!opt.auto
    };
    t.flow(record);
    t.emit(
      opt.auto ? 'auto' : 'item',
      (opt.auto ? '自动取得 · ' : '') + n.name + ' ' + from + ' → ' + level + ' 级 · ' + source,
      record
    );
    const rewards = P.rewardsAt(a, n, level, b.claimed, {
      subject: key,
      run: q.run,
      variables: b.variables,
      eligible: (r) => {
        if (r.pendingGate) throw Error('再次领取前置待解析 · ' + r.pendingGate.name);
        const state = condition(a, r.requirePathId, t.facts());
        if (state === null)
          t.emit('choice', n.name + ' · 再次领取条件待确认', { id: n.id, pathId: r.requirePathId });
        return state === true;
      }
    });
    for (const k of rewards.keys) {
      b.claimed.push(k);
      const r = a.growthEffects.get(JSON.parse(k)[2]);
      t.flow({
        kind: 'claim',
        id: k,
        itemId: n.id,
        effectId: r.id,
        subject: key,
        retention: r.retention || retention,
        amount: 1
      });
    }
    for (const r of rewards.awards) t.effect(r, n.name, key, { itemId: n.id, retention });
    t.stack.delete(n.id);
    return receipt;
  }
  function take(t, id, auto = false) {
    const { a, q } = t,
      path = a.growthPaths.get(id);
    check(path && path.purpose !== 'active', '取得途径已移除或仅用于持续生效');
    const n = a.growthItems.get(path.itemId),
      state = P.quote(a, q, n),
      p = state.paths.find((r) => r.path.id === id);
    const reason = P.explain(a, state, p);
    check(!reason, reason);
    if (auto) check(p.automatic, '自动取得不能扣款');
    if (p.automatic && !Number.isFinite(state.limit)) {
      const k = token(state.subject, n.id);
      if (!q.autoLocks.includes(k)) q.autoLocks.push(k);
    }
    const funds = P.walletGates(p, q.book.holdings);
    t.emit('eligible', n.name + ' · ' + path.name + '，前置已满足', {
      id: n.id,
      pathId: id,
      auto,
      ...(funds.length ? { funds } : {})
    });
    const paid = p.costs.map(({ id, amount, base, rate }) => ({ id, amount, base, rate }));
    for (const c of paid)
      t.asset('balance', c.id, -c.amount, path.name, {
        type: 'payment',
        base: c.base,
        rate: c.rate,
        pathId: id,
        itemId: n.id
      });
    return t.acquire(n, id, {
      auto,
      paid,
      source: (path.mode === 'external' ? '外部授予 · ' : '') + path.name
    });
  }
  function walkChange(t, r, seed = false) {
    const { a, q } = t,
      b = q.book;
    complete(r);
    P.checkAction(a, r, seed);
    const why = seed ? '起点' : '手动干预',
      id = r.targetId || r.capsuleId;
    const adjust = (old) =>
      r.operation === 'sub'
        ? round(old - r.amount)
        : r.operation === 'add'
          ? round(old + r.amount)
          : r.amount;
    const extra = { retention: r.retention || '', manual: !seed };
    if (!seed) t.emit('manual', why + ' · ' + P.walkTitle(a, r), { manual: true });
    if (r.kind === 'event') {
      check(q.phase === 'run', '请先开始新局');
      return setValue(t, 'counters', r.key, own(b.counters, r.key) + 1, why, extra);
    }
    if (r.kind === 'balance' || r.kind === 'holding') {
      const old = own(r.kind === 'balance' ? b.balances : b.holdings, id);
      return t.asset(r.kind, id, round(adjust(old) - old), why, extra);
    }
    if (r.kind === 'ability') return grant(t, 'abilities', id, '@global', r.value, why, extra);
    if (r.kind === 'grantItem' || r.kind === 'remove') {
      const n = a.growthItems.get(id);
      check(n, '请选择成长项');
      const key = r.subjectId || P.itemSubject(a, q, n),
        prev = P.levelOf(a, q, n, key);
      check(P.participates(q, key), a.subjectName(key) + '未参加本局');
      const next = r.kind === 'remove' ? 0 : adjust(prev),
        cfg = P.config(a, n);
      check(Number.isSafeInteger(next) && next >= 0 && next <= P.ceiling(cfg), '请核对成长项等级与上限');
      check(Math.abs(next - prev) <= 10000, '单次干预最多调整 10000 级');
      if (!seed && next > prev) {
        for (let j = prev; j < next; j++) t.acquire(n, '', { source: why, retention: r.retention });
        return;
      }
      layer(b, 'levels', key)[id] = next;
      b.paid = b.paid.filter((c) => c.subject !== key || c.itemId !== id || c.level <= next);
      if (seed && next > prev)
        for (let level = prev + 1; level <= next; level++) {
          const rewards = P.rewardsAt(a, n, level, b.claimed, {
            subject: key,
            run: q.run,
            variables: b.variables
          });
          b.claimed.push(...rewards.keys);
        }
      if (next < prev) t.skip.add(n.id);
      const row = {
        kind: 'item',
        id,
        subject: key,
        amount: next - prev,
        from: prev,
        to: next,
        retention: r.retention || cfg.retention || a.growthGraphs.get(n.graphId)?.retention || ''
      };
      t.flow(row);
      t.emit('item', n.name + ' ' + prev + ' → ' + next + ' 级', row);
      return;
    }
    if (r.kind === 'xp' || r.kind === 'rank') {
      const tr = a.growthTracks.get(id);
      check(tr, '请选择等级体系');
      const key = r.subjectId || P.subject(q, tr.owner),
        prev = P.trackOf(q, tr, key),
        direct = r.kind === 'rank';
      check(P.participates(q, key), a.subjectName(key) + '未参加本局');
      check(direct || tr.mode !== 'direct', '直接升级体系不能设置经验');
      const value = adjust(direct ? prev.level : prev.total);
      check(!direct || (value >= tr.start && (!tr.max || value <= tr.max)), '等级超出体系范围');
      const out = P.advance(
        a,
        tr,
        { ...P.startTrack(tr), claim: prev.claim },
        direct ? value - tr.start : value,
        { direct, force: true, variables: b.variables }
      );
      layer(b, 'tracks', key)[id] = out.state;
      const detail = {
        kind: 'track',
        id,
        subject: key,
        amount: value - (direct ? prev.level : prev.total),
        set: true,
        direct,
        from: prev.total,
        to: out.state.total,
        level: out.state.level,
        retention: r.retention || tr.retention
      };
      t.flow(detail);
      t.emit(
        'track',
        tr.name +
          ' ' +
          prev.level +
          ' → ' +
          out.state.level +
          ' 级，' +
          tr.xpName +
          ' ' +
          prev.total +
          ' → ' +
          out.state.total,
        detail
      );
      return;
    }
    const field = P.mapFields[r.kind],
      key = field ? r.key || id : r.kind;
    check(field || ['playerLevel', 'experience'].includes(key), '不支持该干预类型');
    const value = r.value ?? adjust(own(field ? b[field] : b, key));
    if (['counter', 'experience', 'playerLevel'].includes(r.kind)) check(value >= 0, '进度不能为负数');
    return setValue(t, field, key, value, why, extra);
  }
  Object.assign(P, { walkTransaction, walkChange, walkCondition: condition });
});
