'use strict';
(() => {
  const E = window.EC,
    { check, clean, positive, truth, ratio, random, locate, leg, rounded, deal, failed, idle } = E;
  function roll(x, dropId, source) {
    const { sc, o, c } = x,
      items = [],
      draws = [],
      pity = new Map(o.pity);
    let budget = 10000;
    function table(id, path) {
      check(!path.includes(id) && path.length < 32, '掉落表存在循环或嵌套过深');
      const drop = sc.m.ecDrops.get(id);
      const rows = sc.d.ecRewards
        .filter((a) => a.dropId === id && truth(c, a.condition))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const key = 'loot:' + (sc.m.ecRules.get(source)?.streamKey || 'default');
      const next = () => random(o, key);
      function give(row, extra = {}) {
        check(--budget >= 0, '奖励明细超过 10,000 条');
        const result = { id: row.id, name: row.name, dropId: id, ...extra };
        draws.push(result);
        if (row.nestedId) table(row.nestedId, [...path, id]);
        if (!row.resourceId) return;
        const u = sc.m.ecResources.get(row.resourceId).unit;
        let amount = positive(c, row.amount ?? 1, u);
        if (row.maxQuantity !== undefined) {
          const max = positive(c, row.maxQuantity, u);
          check(
            Number.isSafeInteger(amount) && Number.isSafeInteger(max) && max >= amount,
            '随机奖励数量上下限须为有序整数'
          );
          amount += Math.floor(next() * (max - amount + 1));
        }
        result.amount = amount;
        if (amount) items.push({ resourceId: row.resourceId, amount, name: row.name, quality: row.quality });
      }
      const pool = [];
      for (const row of rows) {
        if (row.draw === 'fixed') give(row);
        else if (row.draw === 'chance') {
          const p = ratio(c, row.chance),
            v = next();
          if (v < p) give(row, { chance: p, roll: v });
          else draws.push({ id: row.id, name: row.name, chance: p, roll: v, miss: true });
        } else {
          const weight = positive(c, row.weight ?? 1);
          if (weight) pool.push({ row, weight });
        }
      }
      for (let i = 0; i < (drop.draws ?? 1) && pool.length; i++) {
        const misses = pity.get(id) || 0;
        const rare = drop.pity && misses + 1 >= drop.pity ? pool.filter((a) => a.row.rare) : [];
        const candidates = rare.length ? rare : pool;
        const total = candidates.reduce((n, a) => n + a.weight, 0);
        check(Number.isFinite(total), '掉落权重合计无效');
        const v = next();
        let ticket = v * total;
        const picked = candidates.find((a) => (ticket -= a.weight) < 0) || candidates.at(-1);
        give(picked.row, { roll: v, weight: picked.weight, total, pity: !!rare.length });
        pity.set(id, picked.row.rare ? 0 : misses + 1);
        if (drop.replacement === false) pool.splice(pool.indexOf(picked), 1);
      }
    }
    table(dropId, []);
    o.pity = pity;
    return { draws, items };
  }
  function reward(x) {
    const { sc, r, o } = x,
      key = r.sourceRuleId || r.id,
      step = r.rewardStep || 'grant';
    let record = o.rewards.get(key);
    if (step === 'place') {
      if (record && !record.received) return idle('原掉落仍在现场');
      check(r.dropId, '生成掉落需要指定掉落表');
      return {
        status: 'done',
        reason: '已生成可拾取物，尚未确定内容',
        changes: [],
        apply() {
          o.rewards.set(key, { dropId: r.dropId });
        }
      };
    }
    if (r.sourceRuleId && !record) return failed('找不到已生成的掉落');
    if (record?.received && (r.sourceRuleId || step !== 'grant')) return idle('同一次掉落已经入库');
    if (!record || record.received) record = { dropId: r.dropId };
    check(record.dropId, '没有可用的掉落表');
    if (step === 'roll' && record.items) return idle('已确定内容，沿用原抽取结果', { draws: record.draws });
    if (!record.items) {
      Object.assign(record, roll(x, record.dropId, key));
      // Determining a pickup is independent of accepting it. Failed receipts must never reroll.
      o.rewards.set(key, record);
    }
    if (step === 'roll')
      return {
        status: 'done',
        changes: [],
        reason: '已确定 ' + record.items.length + ' 项奖励，等待拾取',
        draws: record.draws
      };
    const items = record.items.map((q) => ({ ...q, stockId: locate(x, q.resourceId, 'give') }));
    const tx = deal(x, [], items, {
      reason: items.length ? '已拾取 ' + items.length + ' 项奖励' : '抽到空奖励'
    });
    return {
      ...tx,
      draws: record.draws,
      items,
      apply() {
        record.received = true;
      }
    };
  }
  function late(pending, to, raw, row, from) {
    const key = JSON.stringify([to, row.roundAt, row.rounding || 'none', row.digits || 0]);
    const existing = pending.get(key);
    const total = clean((existing?.raw ?? 0) + raw);
    check(Number.isFinite(total), '待结金额超出范围');
    pending.set(key, {
      stockId: to,
      raw: total,
      roundAt: row.roundAt,
      rounding: row.rounding,
      digits: row.digits,
      from: [...(existing?.from || []), from]
    });
  }
  function flush(x, final) {
    const pending = new Map(x.o.pending),
      outputs = [],
      lines = [];
    for (const [key, row] of pending) {
      if (row.roundAt === 'final' && !final) continue;
      const amount = rounded(row.raw, row);
      outputs.push(leg(row.stockId, amount));
      lines.push({ ...row, unit: x.sc.stockUnit(x.sc.m.ecStocks.get(row.stockId)), total: amount });
      pending.delete(key);
    }
    if (!lines.length) return idle('没有待结金额');
    return {
      ...deal(x, [], outputs, { reason: '合计后取整入账' }),
      lines,
      apply() {
        x.o.pending = pending;
      }
    };
  }
  function result(x) {
    const { sc, r, c, o, outcome, forced, balances } = x,
      ending = sc.m.ecEndings.get(r.endingId);
    if (o.settled) return idle('本局已完成结算，未重复收支');
    if ((forced || outcome === 'failure') && ending.state === 'success') return idle('未能成功撤离');
    if (outcome === 'success' && ending.state !== 'success') return idle('撤离结果不符');
    if (!truth(c, ending.condition)) return idle('未满足' + ending.name + '的条件');
    const rows = sc.d.ecDisposals.filter((a) => a.endingId === ending.id);
    const inputs = [],
      outputs = [],
      waiting = [],
      lines = [],
      moves = [],
      draws = [],
      pending = new Map(o.pending);
    for (const row of rows) {
      const s = sc.m.ecStocks.get(row.stockId);
      const held = balances.get(s.id);
      check(held !== undefined, s.name + ' 当前数量未验证');
      const n = Math.max(0, held);
      if (!n || row.method === 'keep') continue;
      let qty = n;
      const prop = o.props.get(s.id),
        integer = prop.integer || ['stack', 'count', 'individual'].includes(prop.storage);
      if (row.method === 'retain') {
        const kept = clean(n * ratio(c, row.fraction));
        qty = clean(
          n -
            (integer
              ? E.roundTo(kept, row.rounding && row.rounding !== 'none' ? row.rounding : 'floor', 0)
              : rounded(kept, row))
        );
      } else if (row.method === 'random') {
        const chance = ratio(c, row.fraction, 0.5);
        const key = 'disposal:' + row.id;
        const v = o.draws.get(key) ?? random(o, 'settlement:' + (r.streamKey || 'default'));
        o.draws.set(key, v);
        draws.push({ name: s.name, chance, roll: v, miss: v >= chance });
        if (v >= chance) continue;
      }
      if (!qty) continue;
      inputs.push(leg(s.id, qty));
      if (row.method === 'sell') {
        check(row.price !== undefined || s.price !== undefined, s.name + ' 尚未指定出售单价');
        const unit = sc.stockUnit(sc.m.ecStocks.get(row.targetId));
        const price = positive(c, row.price ?? s.price, unit + '/' + sc.stockUnit(s));
        const raw = clean(price * qty),
          total = rounded(raw, row, qty);
        const later = ['round', 'final'].includes(row.roundAt);
        if (later) late(pending, row.targetId, raw, row, r.id);
        else outputs.push(leg(row.targetId, total));
        lines.push({
          price,
          units: qty,
          raw,
          total,
          unit,
          roundAt: row.roundAt || 'deal',
          rounding: row.rounding || 'none',
          digits: row.digits ?? 0,
          later
        });
      } else if (row.method === 'move') {
        outputs.push(leg(row.targetId, qty));
        moves.push({ from: s.id, to: row.targetId });
      } else if (row.method === 'defer') {
        waiting.push({ ...leg(row.targetId, qty), from: s.id, lots: o.lots.get(s.id) });
      }
    }
    const tx = deal(x, inputs, outputs, {
      reason: ending.name + ' · 已完成结算' + (waiting.length ? '，待领取 ' + waiting.length + ' 项' : '')
    });
    return {
      ...tx,
      moves,
      lines,
      draws,
      settled: ending.id,
      nextOutcome: ending.state,
      apply() {
        o.settled = ending.id;
        o.pending = pending;
        if (waiting.length) o.deferred.set(r.id, [...(o.deferred.get(r.id) || []), ...waiting]);
      }
    };
  }
  function claim(x) {
    const { o, r } = x,
      items = o.deferred.get(r.sourceRuleId);
    if (!items?.length) return idle('没有待领取的物品');
    const tx = deal(x, [], items, { reason: '领取 ' + items.length + ' 项暂存物品' });
    const restore = items.flatMap((a) => (a.lots || []).map((q) => ({ ...q, stockId: a.stockId })));
    return {
      ...tx,
      restore,
      apply() {
        o.deferred.delete(r.sourceRuleId);
      }
    };
  }
  // Plain trades, dedicated storefronts and result processing use the same stock journal.
  function baseOperation(x) {
    const { sc, o, c, r, balances } = x;
    if (!r.roundAt || r.roundAt === 'deal')
      return E.fitReceipt(x, E.transaction(sc, r, c, balances, o.reserved, true));
    const pending = new Map(o.pending),
      lines = [],
      outputs = [];
    const pieces = r.roundAt === 'unit' ? countPieces() : 1;
    function countPieces() {
      if (r.pieceCount !== undefined) return E.count(c, r.pieceCount);
      const q = r.inputs?.[0];
      return q ? c.number(q.amount, sc.stockUnit(sc.m.ecStocks.get(q.stockId))) : 1;
    }
    for (const a of r.outputs || []) {
      const unit = sc.stockUnit(sc.m.ecStocks.get(a.stockId)),
        raw = positive(c, a.amount, unit);
      const total = rounded(raw, r, pieces),
        later = r.roundAt !== 'unit';
      if (later) late(pending, a.stockId, raw, r, r.id);
      else outputs.push(leg(a.stockId, total));
      lines.push({ unit, raw, total, units: pieces, roundAt: r.roundAt, later });
    }
    const tx = E.transaction(sc, { ...r, outputs, rounding: 'none' }, c, balances, o.reserved, true);
    return {
      ...tx,
      lines,
      apply() {
        o.pending = pending;
      }
    };
  }
  Object.assign(E, { reward, roll, flush, result, claim, baseOperation });
})();
