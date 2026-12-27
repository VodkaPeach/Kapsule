'use strict';
(() => {
  const E = window.EC,
    { check, clean, ratio, positive, count, truth, locate, sum } = E;
  function random(o, key) {
    if (!o.rng.has(key)) o.rng.set(key, window.LD.random(JSON.stringify([o.seed, key])));
    return o.rng.get(key)();
  }
  function deal(x, inputs, outputs, options = {}) {
    const { sc, c, balances, o } = x;
    const { held = o.reserved, reason = '', ...rule } = options;
    const tx = E.transaction(sc, { inputs, outputs, ...rule }, c, balances, held, true);
    if (tx.status !== 'failed') tx.reason = reason;
    return tx;
  }
  const failed = (reason, more = {}) => ({ status: 'failed', changes: [], reason, ...more });
  const idle = (reason, more = {}) => ({ status: 'skipped', changes: [], reason, ...more });
  const unit = (sc, id) => sc.m.ecResources.get(id).unit;
  const leg = (stockId, amount) => ({ stockId, amount: clean(amount) });
  function rounded(raw, config, pieces = 1) {
    const { rounding = 'none', digits = 0, roundAt } = config;
    if (roundAt === 'unit' && pieces) {
      check(Number.isSafeInteger(pieces) && pieces > 0, '逐件取整需要整数件数');
      return clean(E.roundTo(clean(raw / pieces), rounding, digits) * pieces);
    }
    return E.roundTo(clean(raw), rounding, digits);
  }
  function shortfalls(x, parts) {
    const { sc, c, o, balances } = x,
      errors = [];
    const inputs = [],
      outputs = [],
      tools = [],
      groups = new Map();
    const available = (a) => {
      const stock = sc.m.ecStocks.get(a.stockId);
      let amount = clean(
        balances.get(stock.id) - E.limits(sc, c, stock).min - (o.reserved.get(stock.id) || 0)
      );
      if (a.quality) {
        const lots = o.lots.get(a.stockId) || [];
        amount = Math.min(
          amount,
          lots.filter((q) => q.quality === a.quality).reduce((n, q) => n + q.quantity, 0)
        );
      }
      return amount;
    };
    const used = new Map();
    function select(row) {
      inputs.push(row);
      sum(used, row.stockId, row.amount);
      if (row.quality && available(row) < row.amount)
        errors.push(sc.m.ecStocks.get(row.stockId).name + ' 缺少' + row.quality + '材料');
    }
    for (const a of parts) {
      if (a.side === 'tool') {
        const missing = clean(a.amount - available(a));
        tools.push(a);
        if (missing > 0)
          errors.push(
            '缺少工具 · ' + sc.m.ecStocks.get(a.stockId).name + ' ' + missing + ' ' + unit(sc, a.resourceId)
          );
      } else if (a.side !== 'take') outputs.push(a);
      else if (a.alternative) {
        if (!groups.has(a.alternative)) groups.set(a.alternative, []);
        groups.get(a.alternative).push(a);
      } else select(a);
    }
    for (const [name, list] of groups) {
      const selected = list.find((a) => available(a) - (used.get(a.stockId) || 0) >= a.amount);
      if (selected) select(selected);
      else
        errors.push(
          name +
            ' 可选其一 · ' +
            list
              .map(
                (a) =>
                  sc.m.ecStocks.get(a.stockId).name +
                  ' 还差 ' +
                  clean(a.amount - available(a) + (used.get(a.stockId) || 0))
              )
              .join(' 或 ')
        );
    }
    return { inputs, outputs, tools, errors };
  }
  function craft(x) {
    const { r, sc, o, c, time } = x;
    const recipe = sc.m.ecRecipes.get(r.recipeId);
    const times = count(c, r.times ?? 1);
    const parts = sc.d.ecParts
      .filter((a) => a.recipeId === recipe.id)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    check(
      parts.some((a) => a.side === 'give') && parts.some((a) => a.side === 'take'),
      '配方须同时包含消耗与产出'
    );
    const rows = parts.map((a) => ({
      ...a,
      stockId: locate(x, a.resourceId, ['take', 'tool'].includes(a.side) ? 'take' : 'give'),
      amount: clean(positive(c, a.amount, unit(sc, a.resourceId), false) * (a.side === 'tool' ? 1 : times))
    }));
    const { inputs, outputs, tools, errors } = shortfalls(x, rows);
    if (!truth(c, recipe.requires)) errors.push('尚未满足' + recipe.name + '的生产条件');
    const test = deal(x, inputs, outputs);
    E.inventoryCheck(x, test);
    if (test.status === 'failed' || test.status === 'invalid' || errors.length) {
      const paused = test.status === 'failed' && test.paused;
      return {
        status: paused ? 'paused' : test.status === 'invalid' ? 'invalid' : 'failed',
        changes: [],
        requested: test.requested,
        tools,
        reason: [...errors, test.reason].filter(Boolean).join('，'),
        ...(paused
          ? {
              apply() {
                o.paused.add(r.id);
              }
            }
          : {})
      };
    }
    const queueName = recipe.queueName || recipe.id;
    const start = Math.max(time, ...o.jobs.filter((a) => a.queueName === queueName).map((a) => a.due));
    const duration = clean(positive(c, recipe.duration ?? 0, '秒') * times);
    const due = clean(start + duration);
    check(Number.isFinite(due), '生产时间超出范围');
    const fraction =
      recipe.payment === 'reserve' ? 0 : recipe.payment === 'staged' ? (recipe.deposit ?? 0.5) : 1;
    const paid = [],
      reserved = [],
      held = new Map(o.reserved);
    for (const a of inputs) {
      const prop = o.props.get(a.stockId);
      const n = clean(a.amount * fraction);
      const deposit =
        prop.integer || ['stack', 'individual', 'count'].includes(prop.storage) ? Math.floor(n) : n;
      if (deposit) paid.push({ ...a, amount: deposit });
      const rest = clean(a.amount - deposit);
      if (rest) {
        reserved.push({ ...a, amount: rest });
        sum(held, a.stockId, rest);
      }
    }
    const chance = ratio(c, recipe.chance);
    const job = {
      ruleId: r.id,
      recipeId: recipe.id,
      queueName,
      paid,
      reserved,
      outputs,
      tools,
      times,
      start,
      duration,
      due,
      chance
    };
    const tx = deal(x, paid, [], {
      reason:
        recipe.name +
        ' × ' +
        times +
        '，' +
        (start > time ? '排队至 ' + start + ' 秒，' : '') +
        due +
        ' 秒完成'
    });
    return {
      ...tx,
      tools,
      needs: paid,
      job,
      held,
      apply() {
        o.paused.delete(r.id);
        o.jobs.push(job);
        o.reserved = held;
      }
    };
  }
  function complete(x, cancel = false) {
    const { sc, r, o, time } = x;
    const job = x.job || o.jobs.find((a) => a.ruleId === r.sourceRuleId);
    if (!job && cancel && o.paused.has(r.sourceRuleId))
      return {
        reason: '取消等候材料的生产任务',
        apply() {
          o.paused.delete(r.sourceRuleId);
        }
      };
    if (!job) return idle('没有等待处理的生产任务');
    if (!cancel && job.heldAt != null) return failed('生产已暂停');
    if (!cancel && job.due > time) return failed('还需 ' + clean(job.due - time) + ' 秒');
    const recipe = sc.m.ecRecipes.get(job.recipeId),
      held = new Map(o.reserved);
    for (const a of job.reserved) sum(held, a.stockId, -a.amount);
    const toss = cancel
      ? null
      : (job.toss ??
        (job.chance === 1
          ? 0
          : random(o, 'production:' + (sc.m.ecRules.get(job.ruleId)?.streamKey || 'default'))));
    // A full receiving bin may postpone collection. The same job always keeps its original draw.
    if (!cancel) job.toss = toss;
    const ok = !cancel && toss < job.chance;
    const fraction = cancel ? (recipe.cancelRefund ?? 1) : (recipe.failureRefund ?? 0);
    const returned = (rows, factor) =>
      rows
        .map((a) => {
          const prop = o.props.get(a.stockId);
          const n = clean(a.amount * factor);
          return {
            ...a,
            amount:
              prop.integer || ['stack', 'individual', 'count'].includes(prop.storage) ? Math.floor(n) : n
          };
        })
        .filter((a) => a.amount);
    const inputs = cancel ? [] : ok ? job.reserved : returned(job.reserved, 1 - fraction);
    const outputs = ok ? job.outputs : returned(job.paid, fraction);
    const tx = deal(x, inputs, outputs, {
      held,
      reason:
        recipe.name +
        (ok ? ' 已完成' : (cancel ? ' 已取消' : ' 生产失败') + '，按 ' + clean(fraction * 100) + '% 退料')
    });
    if (tx.status === 'failed') return { ...tx, reason: '等待收取 · ' + tx.reason, waiting: true };
    return {
      ...tx,
      status: ok || cancel ? 'done' : 'lost',
      needs: inputs,
      items: outputs,
      held,
      production: {
        ruleId: job.ruleId,
        start: job.start,
        due: job.due,
        roll: toss,
        chance: job.chance,
        cancel
      },
      apply() {
        o.jobs.splice(o.jobs.indexOf(job), 1);
        o.reserved = held;
        if (cancel) {
          let start = time;
          for (const a of o.jobs.filter((q) => q.queueName === job.queueName)) {
            if (a.start >= job.start) {
              a.start = start;
              a.due = clean(start + a.duration);
            }
            start = a.due;
          }
        }
      }
    };
  }
  function restock(x) {
    const { o, sc, r } = x;
    const store = sc.m.ecStores.get(r.storeId);
    return {
      status: 'done',
      changes: [],
      reason: store.name + ' 已补货',
      apply() {
        for (const a of sc.d.ecOffers) if (a.storeId === store.id) o.sales.delete(a.id);
      }
    };
  }
  function shop(x) {
    const { r, o, sc, c } = x,
      offer = sc.m.ecOffers.get(r.offerId),
      store = sc.m.ecStores.get(offer.storeId);
    const requested = count(c, r.times ?? 1);
    if (!truth(c, offer.requires)) return failed('未满足交易条件 · ' + offer.name);
    const prices = sc.d.ecPrices.filter((a) => a.offerId === offer.id);
    check(prices.length, '请为商品指定交易对价');
    const selling = offer.direction === 'sell';
    const rate = clean(positive(c, store.discount ?? 1) * positive(c, offer.discount ?? 1));
    const fee = ratio(c, store.fee, 0);
    const amount = positive(c, offer.quantity ?? 1, unit(sc, offer.resourceId), false);
    const prior = o.sales.get(offer.id) || 0,
      left = Math.min(offer.supply ?? Infinity, offer.limit ?? Infinity) - prior;
    function quote(n) {
      const inputs = [],
        outputs = [],
        lines = [],
        moves = [],
        items = [];
      function send(resourceId, take, qty, paid) {
        const id = locate(x, resourceId, take ? 'take' : 'give');
        const peer = locate(x, resourceId, take ? 'merchantIn' : 'merchantOut', true);
        check(peer !== id, '商人与玩家不能使用同一处库存');
        (take ? inputs : outputs).push(leg(id, qty));
        if (peer) {
          (take ? outputs : inputs).push(leg(peer, qty));
          moves.push({ from: take ? id : peer, to: take ? peer : id });
        }
        if (!take) items.push({ ...leg(id, qty), paid, name: offer.name });
      }
      for (const p of prices) {
        const u = unit(sc, p.resourceId);
        const quantityUnit = unit(sc, offer.resourceId);
        const pricedByUnit =
          typeof p.price === 'string' &&
          !E.numericLiteral.test(p.price) &&
          E.same(c.formula(p.price).dims, sc.unit(u + '/' + quantityUnit).dims);
        const price = pricedByUnit
          ? clean(positive(c, p.price, u + '/' + quantityUnit) * amount)
          : positive(c, p.price, u);
        const base = clean(price * rate * n);
        const charge = clean(base * fee + positive(c, p.fixedFee ?? 0, u));
        const raw = clean(base + (selling ? -charge : charge));
        check(raw >= 0, '手续费超过商人应付金额');
        const total = rounded(raw, p, n);
        send(p.resourceId, !selling, total);
        lines.push({
          price,
          rate,
          units: n,
          fee: charge,
          raw,
          total,
          unit: u,
          roundAt: p.roundAt || 'deal',
          rounding: p.rounding || 'none',
          digits: p.digits ?? 0
        });
      }
      send(
        offer.resourceId,
        selling,
        clean(n * amount),
        lines.length === 1 ? clean(lines[0].total / (n * amount)) : undefined
      );
      const tx = deal(x, inputs, outputs);
      const e = { ...tx, items, moves, lines, quantity: n };
      E.inventoryCheck(x, e);
      delete e.applyStock;
      if (n > left)
        return E.reject(
          e,
          (offer.supply ?? Infinity) < (offer.limit ?? Infinity)
            ? '商店库存不足，还剩 ' + Math.max(0, left)
            : '超过限购，还可交易 ' + Math.max(0, left) + ' 份'
        );
      return e;
    }
    let e = quote(requested);
    if (e.status === 'failed' && offer.partial && left > 0) {
      let lo = 1,
        hi = Math.min(left, requested - 1);
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const trial = quote(mid);
        if (trial.status === 'done') {
          lo = mid + 1;
          e = trial;
        } else hi = mid - 1;
      }
    }
    if (e.status === 'done') {
      e.reason =
        offer.name +
        ' × ' +
        e.quantity +
        (e.quantity < requested ? '，部分成交，未成交 ' + (requested - e.quantity) + ' 份' : '');
      e.apply = () => o.sales.set(offer.id, prior + e.quantity);
    }
    return e;
  }
  Object.assign(E, { random, deal, failed, idle, leg, rounded, craft, complete, shop, restock });
})();
