'use strict';
(() => {
  const E = window.EC,
    { check, clean } = E;
  const owned = (sc, k) => sc.d[k].filter((a) => a.modelId === sc.model.id);
  const stockProps = (sc, s) => ({ ...sc.m.ecResources.get(s.resourceId), ...s });
  const change = (stockId, before, after) => ({
    stockId,
    before,
    after,
    out: Math.max(0, clean(before - after)),
    income: Math.max(0, clean(after - before))
  });
  function sum(map, key, value) {
    const n = clean((map.get(key) || 0) + value);
    check(Number.isFinite(n), '合计超出范围');
    if (n) map.set(key, n);
    else map.delete(key);
  }
  function truth(c, v, defaultValue = true) {
    return v === undefined || v === '' ? defaultValue : E.bool(c.formula(v));
  }
  function ratio(c, v, fallback = 1) {
    const n = c.number(v ?? fallback);
    check(n >= 0 && n <= 1, '比例须在 0 到 1 之间');
    return n;
  }
  function positive(c, v, u = '', zero = true) {
    const n = c.number(v, u);
    check(zero ? n >= 0 : n > 0, zero ? '数量不能为负' : '需要大于零的数值');
    return n;
  }
  function count(c, v, zero = false) {
    const n = positive(c, v, '', zero);
    check(Number.isSafeInteger(n) && n <= 1000000, '次数须为不超过 100 万的整数');
    return n;
  }
  function lotEntries(prop, row, n) {
    if (!n) return [];
    if (prop.storage !== 'individual') return [{ ...row, quantity: n }];
    check(Number.isSafeInteger(n) && n <= 10000, '单笔独立物品限 10,000 件，请分批入库');
    check(n === 1 || !row.insideId, '拥有内部库存的物品须逐件指定');
    return Array.from({ length: n }, (_, i) => ({
      ...row,
      id: n === 1 ? row.id : row.id + '-' + (i + 1),
      quantity: 1
    }));
  }
  function initialLots(sc, stock, n, prop) {
    const rows = sc.d.ecLots.filter((a) => a.stockId === stock.id);
    if (!rows.length && !['lot', 'individual'].includes(prop.storage)) return;
    const result = [];
    let left = Math.max(0, n);
    for (const a of rows) {
      E.checkCount(sc, stock, a.quantity);
      left = clean(left - a.quantity);
      check(left >= 0, '明细合计超过初值');
      result.push(...lotEntries(prop, a, a.quantity));
    }
    result.push(
      ...lotEntries(prop, { id: 'initial-' + stock.id, name: stock.name, originName: '出发前' }, left)
    );
    return result;
  }
  function locate(x, resourceId, stream, optional = false) {
    const { sc, o, r } = x;
    const key = JSON.stringify([r.id, stream, resourceId]);
    const id = o.channels.get(key);
    if (id || optional) return id;
    const stocks = o.byResource.get(resourceId) || [];
    const name = E.display(sc.m, 'ecResources', sc.m.ecResources.get(resourceId));
    check(stocks.length, name + ' 缺少库存');
    check(stocks.length === 1, name + ' 有多处库存，请指定' + E.slots[stream]);
    return stocks[0];
  }
  function inspectBins(sc, props, bins, next, c, changed = new Set()) {
    const errors = [],
      reads = [],
      effects = [],
      warnings = [];
    for (const { bin, stocks } of bins) {
      try {
        let slots = 0,
          weight = 0,
          volume = 0;
        for (const stock of stocks) {
          const n = Math.max(0, next.get(stock.id) ?? 0);
          if (!n) continue;
          const a = props.get(stock.id);
          if (bin.allowed?.length && !bin.allowed.includes(a.resourceId))
            errors.push(
              bin.name + ' 不允许存放' + E.display(sc.m, 'ecResources', sc.m.ecResources.get(a.resourceId))
            );
          if (a.geometry && changed.has(stock.id)) errors.push(stock.name + ' 的二维摆放未验证');
          const stacks =
            a.storage === 'stack'
              ? Math.ceil(n / (a.stackLimit || 1))
              : a.storage === 'continuous'
                ? 1
                : Math.ceil(n);
          slots += stacks * (a.spaces ?? 1);
          const u = sc.stockUnit(stock);
          weight = clean(weight + n * positive(c, a.weight ?? 0, '千克/' + u));
          volume = clean(volume + n * positive(c, a.volume ?? 0, '升/' + u));
        }
        const read = { id: bin.id, name: bin.name, slots, weight, volume };
        for (const [f, v, unit] of [
          ['slots', slots, '格'],
          ['maxWeight', weight, '千克'],
          ['maxVolume', volume, '升']
        ]) {
          if (bin[f] === undefined) continue;
          const cap = positive(c, bin[f], unit);
          read[f === 'slots' ? 'maxSlots' : f] = cap;
          if (v > cap) errors.push(bin.name + ' 超出 ' + clean(v - cap) + ' ' + unit);
        }
        if (!truth(c, bin.constraint)) errors.push(bin.name + ' 不满足存放条件');
        if (bin.softWeight !== undefined) {
          read.softWeight = positive(c, bin.softWeight, '千克');
          if (weight > read.softWeight) {
            const warning = bin.name + ' 超过建议负重 ' + clean(weight - read.softWeight) + ' 千克';
            warnings.push(warning);
            if (bin.slowId) effects.push({ id: bin.slowId, factor: positive(c, bin.softFactor ?? 1) });
          }
        }
        reads.push(read);
      } catch (err) {
        errors.push(bin.name + ' · ' + err.message);
      }
    }
    return { reads, errors, effects, warnings };
  }
  // Keep the unmodified value until the last overload disappears. Repeated deposits do not multiply the penalty.
  function burden(sc, result, base, vars, temporary, assigned) {
    if (!base.size && !result.effects.length) return { effects: [], base };
    const state = new Map(base),
      values = new Map(vars),
      effects = [];
    if (assigned) state.delete(assigned.id);
    const factors = new Map();
    for (const f of result.effects) factors.set(f.id, (factors.get(f.id) ?? 1) * f.factor);
    for (const [id, v] of state) values.set(id, v);
    const c = E.context(sc, new Map(), values, temporary);
    for (const id of new Set([...state.keys(), ...factors.keys()])) {
      const original = state.has(id) ? state.get(id) : c.resolve('def:' + id).value;
      const value = c.readTyped(sc.m.ecDefinitions.get(id), clean(original * (factors.get(id) ?? 1)));
      if (factors.has(id)) state.set(id, original);
      else state.delete(id);
      if (vars.get(id) !== value) effects.push({ id, value });
    }
    return { effects, base: state };
  }
  function operationState(sc, options, start, variables, temporary) {
    const at = options.carry || {};
    const o = {
      props: new Map(),
      byResource: new Map(),
      channels: new Map(),
      lots: new Map(),
      sequence: at.sequence || 0,
      bins: owned(sc, 'ecBins').map((bin) => ({ bin, stocks: sc.stocks.filter((a) => a.binId === bin.id) })),
      reserved: new Map(at.reserved),
      paused: new Set(at.paused),
      jobs: structuredClone(at.jobs || []),
      sales: new Map(at.sales),
      pity: new Map(at.pity),
      debts: new Map(at.debts),
      pending: structuredClone(new Map(at.pending)),
      deferred: structuredClone(new Map(at.deferred)),
      rewards: new Map(),
      draws: new Map(),
      settled: '',
      produced: [],
      signals: [],
      completed: new Set(),
      calls: new Map(),
      base: new Map(),
      initialLots: new Map(),
      measures: [],
      rng: new Map(),
      seed: String(options.seed ?? sc.model.seed ?? '1'),
      round: options.round ?? 1,
      phase: '',
      invalid: ''
    };
    for (const s of sc.stocks) {
      const prop = stockProps(sc, s);
      o.props.set(s.id, prop);
      if (!o.byResource.has(s.resourceId)) o.byResource.set(s.resourceId, []);
      o.byResource.get(s.resourceId).push(s.id);
      const n = start.balances.get(s.id);
      try {
        if (n === undefined) continue;
        const rows = at.lots?.has(s.id) ? structuredClone(at.lots.get(s.id)) : initialLots(sc, s, n, prop);
        if (rows) o.lots.set(s.id, rows);
        if (prop.geometry && n > 0) check(false, '初始二维摆放未验证');
      } catch (err) {
        start.issues.push({ kind: 'ecStocks', id: s.id, reason: s.name + ' · ' + err.message });
        o.invalid = err.message;
      }
    }
    o.initialLots = new Map(o.lots);
    for (const a of owned(sc, 'ecChannels'))
      o.channels.set(JSON.stringify([a.ruleId, a.stream, a.resourceId]), a.stockId);
    if (o.bins.length) {
      try {
        const info = inspectBins(
          sc,
          o.props,
          o.bins,
          start.balances,
          E.context(sc, start.balances, variables, temporary)
        );
        check(!info.errors.length, info.errors.join('，'));
        o.measures = info.reads;
        const { effects, base } = burden(sc, info, o.base, variables, temporary);
        for (const e of effects) variables.set(e.id, e.value);
        o.base = base;
      } catch (err) {
        start.issues.push({ kind: 'ecModels', id: sc.model.id, reason: err.message });
        o.invalid = err.message;
      }
    }
    return o;
  }
  function updateLots(x, e) {
    const { sc, r, o } = x,
      updates = new Map(),
      removed = new Map();
    let sequence = o.sequence;
    for (const a of e.changes) {
      const prior = o.lots.get(a.stockId);
      if (!prior || !a.out) continue;
      const lots = [],
        spent = [];
      let left = Math.min(a.out, Math.max(0, a.before));
      const quality = e.needs?.find((q) => q.stockId === a.stockId && q.quality)?.quality;
      for (const row of prior) {
        const take = quality && quality !== row.quality ? 0 : Math.min(left, row.quantity);
        if (take) spent.push({ ...row, quantity: take });
        if (row.quantity > take) lots.push({ ...row, quantity: clean(row.quantity - take) });
        left = clean(left - take);
      }
      check(!left, sc.m.ecStocks.get(a.stockId).name + ' 缺少' + (quality || '对应') + '明细 ' + left);
      updates.set(a.stockId, lots);
      removed.set(a.stockId, spent);
    }
    for (const a of e.changes) {
      const id = a.stockId,
        prop = o.props.get(id),
        n = clean(Math.max(0, a.after) - Math.max(0, a.before - a.out));
      if (!n) continue;
      const from =
        e.moves?.find((q) => q.to === id)?.from ?? (r.kind === 'transfer' ? r.inputs[0].stockId : null);
      const source = removed.get(from);
      if (!o.lots.has(id) && !source) continue;
      const prior = updates.get(id) || o.lots.get(id);
      const lots = prior
        ? prior.slice()
        : lotEntries(
            prop,
            { id: 'initial-' + id, name: prop.name, originName: '出发前' },
            Math.max(0, a.before - a.out)
          );
      let left = n;
      for (const q of source || []) {
        if (!left) break;
        const take = Math.min(left, q.quantity);
        if (take) lots.push({ ...q, stockId: id, quantity: take });
        q.quantity = clean(q.quantity - take);
        left = clean(left - take);
      }
      for (const q of e.restore || []) {
        if (q.stockId !== id || !left) continue;
        const take = Math.min(q.quantity, left);
        lots.push({ ...q, quantity: take });
        left = clean(left - take);
      }
      for (const q of e.items || []) {
        if (q.stockId !== id || !left) continue;
        const take = Math.min(q.amount, left);
        lots.push(
          ...lotEntries(
            prop,
            {
              id: o.round + '-' + ++sequence,
              stockId: id,
              originName: r.name,
              name: q.name || prop.name,
              quality: q.quality,
              paid: q.paid
            },
            take
          )
        );
        left = clean(left - take);
      }
      if (left)
        lots.push(
          ...lotEntries(
            prop,
            { id: o.round + '-' + ++sequence, name: prop.name, stockId: id, originName: r.name },
            left
          )
        );
      updates.set(id, lots);
    }
    return { updates, sequence };
  }
  function reject(e, reason, status = 'failed') {
    if (reason) e.reason = [e.reason, reason].filter(Boolean).join('，');
    e.status = status;
    e.changes = [];
    e.adjustments = [];
    for (const f of [
      'variable',
      'effects',
      'apply',
      'applyStock',
      'proposed',
      'settled',
      'nextOutcome',
      'signals'
    ])
      delete e[f];
    return e;
  }
  function shrink(x, e, next, vars) {
    const { sc, o, temporary } = x;
    const queue = sc.stocks.filter((s) => s.shrink && s.shrink !== 'reject');
    if (!queue.length) return;
    const adjust = (id, n) => {
      const before = next.get(id);
      const after = E.checkCount(sc, sc.m.ecStocks.get(id), clean(before + n));
      const a = e.changes.find((q) => q.stockId === id);
      if (a) {
        a.after = after;
        if (n > 0) a.income = clean(a.income + n);
        else a.out = clean(a.out - n);
      } else e.changes.push(change(id, before, after));
      next.set(id, after);
    };
    for (const s of queue) {
      const c = E.context(sc, next, vars, temporary);
      const n = clean(next.get(s.id) - E.limits(sc, c, s).max);
      if (!(n > 0)) continue;
      check(next.get(s.id) - n >= (o.reserved.get(s.id) || 0), s.name + ' 仍有预留材料');
      adjust(s.id, -n);
      if (s.shrink === 'redirect') {
        adjust(s.spareId, n);
        (e.moves ??= []).push({ from: s.id, to: s.spareId });
      }
      (e.adjustments ??= []).push({ kind: s.shrink, stockId: s.id, target: s.spareId, amount: n });
    }
  }
  function inventoryCheck(x, e) {
    const { sc, o, balances, variables, temporary } = x;
    const declined = e.status === 'failed';
    const next = new Map(balances),
      vars = new Map(variables),
      incoming = new Set();
    for (const a of e.proposed || e.changes) {
      next.set(a.stockId, a.after);
      if (a.income) incoming.add(a.stockId);
    }
    delete e.proposed;
    if (e.variable) vars.set(e.variable.id, e.variable.value);
    if (!declined) shrink(x, e, next, vars);
    const result = inspectBins(sc, o.props, o.bins, next, E.context(sc, next, vars, temporary), incoming);
    for (const id of incoming) {
      const prop = o.props.get(id);
      if (!prop.binId && prop.geometry) result.errors.push(prop.name + ' 的二维摆放未验证');
    }
    if (declined || result.errors.length) {
      const why = result.errors.join('，');
      return reject(e, why, why.includes('未验证') ? 'invalid' : 'failed');
    }
    const pressure = burden(sc, result, o.base, vars, temporary, e.variable);
    if (pressure.effects.length) e.effects = pressure.effects;
    if (result.warnings.length) e.warnings = result.warnings;
    if (result.reads.length) e.bins = result.reads;
    if (e.effects?.length || e.moves?.length || e.held) {
      for (const f of e.effects || []) vars.set(f.id, f.value);
      const future = E.context(sc, next, vars, temporary);
      for (const s of sc.stocks) {
        const v = next.get(s.id);
        if (v === undefined) continue;
        const { min, max } = E.limits(sc, future, s);
        check(v >= min && v <= max, s.name + ' 超出新容量或下限');
      }
    }
    for (const a of e.changes) {
      const prop = o.props.get(a.stockId);
      if (a.before > 0 && a.after <= 0 && prop.onEmpty) (e.signals ??= []).push(prop.onEmpty);
      if (a.out && a.after < (e.held || o.reserved).get(a.stockId))
        return reject(e, prop.name + ' 仍有预留材料');
    }
    const lots = updateLots(x, e);
    if (lots.updates.size) e.lotChanges = [...lots.updates];
    e.applyStock = () => {
      for (const [id, rows] of lots.updates) o.lots.set(id, rows);
      o.sequence = lots.sequence;
      o.measures = result.reads;
      o.base = pressure.base;
      for (const a of e.adjustments || []) if (a.kind === 'debt') sum(o.debts, a.stockId, a.amount);
    };
    return e;
  }
  // When receiving into a shared container the limiting constraint may be mass or a stack boundary.
  // Find the largest allowed receipt first, then preflight both sides including any redirected amount.
  function fitReceipt(x, tx) {
    const { r, sc, c, balances, o } = x;
    if (
      tx.status !== 'done' ||
      !['produce', 'transfer'].includes(r.kind) ||
      r.outputs?.length !== 1 ||
      !['partial', 'leave', 'loss', 'redirect'].includes(r.overflow)
    )
      return tx;
    const id = r.outputs[0].stockId,
      prop = o.props.get(id);
    if (!prop.binId || prop.geometry) return tx;
    const total = tx.requested.find((a) => a.side === '收入').amount;
    const upper = tx.changes.find((a) => a.stockId === id)?.income || 0;
    if (!upper) return tx;
    const preview = (n, redirect = false) => {
      const inputs = r.inputs?.length
        ? [E.leg(r.inputs[0].stockId, ['partial', 'leave'].includes(r.overflow) ? n : total)]
        : [];
      const outputs = [E.leg(id, n)];
      if (redirect) outputs.push(E.leg(r.overflowId, clean(total - n)));
      return E.deal(x, inputs, outputs);
    };
    function fits(n) {
      const e = preview(n);
      inventoryCheck(x, e);
      return e.status === 'done';
    }
    if (fits(upper) || !fits(0)) return tx;
    let lo = 0,
      hi = upper;
    const integer = prop.integer || ['stack', 'count', 'individual'].includes(prop.storage);
    for (let i = 0; i < 64 && hi > lo; i++) {
      let mid = clean((lo + hi) / 2);
      if (integer) mid = Math.floor(mid);
      if (mid === lo || mid === hi) break;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    const final = preview(lo, r.overflow === 'redirect');
    final.requested = tx.requested;
    if (final.status === 'done')
      final.adjustments = [
        { kind: r.overflow, amount: clean(total - lo), stockId: id, target: r.overflowId }
      ];
    return final;
  }
  Object.assign(E, {
    fitReceipt,
    owned,
    stockProps,
    change,
    sum,
    truth,
    ratio,
    positive,
    count,
    locate,
    inspectBins,
    operationState,
    inventoryCheck,
    reject
  });
})();
