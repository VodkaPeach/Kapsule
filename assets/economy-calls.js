'use strict';
(() => {
  const E = window.EC,
    { check, clean, deal, leg } = E;
  function call(x) {
    const { sc, o, options, c, balances, r } = x;
    const chain = [...(options.chain || []), sc.model.id];
    if (chain.includes(r.childId) && !r.depthLimit)
      throw Error(
        '子模型不能无限递归调用 · ' +
          [...chain, r.childId].map((id) => sc.m.ecModels.get(id).name).join(' → ')
      );
    if (r.depthLimit && chain.filter((id) => id === r.childId).length >= r.depthLimit)
      return E.idle('已达到指定的子模型调用层数');
    check(chain.length < 32, '模型调用超过 32 层');
    const child = E.scene(sc.s, r.childId);
    const ports = E.owned(child, 'ecPorts'),
      bindings = sc.d.ecLinks.filter((q) => q.ruleId === r.id);
    const temporary = new Map(x.temporary),
      initial = new Map(),
      inputs = [],
      outputs = [],
      shared = new Set();
    const pairs = [];
    for (const p of ports) {
      const link = bindings.find((a) => a.portId === p.id);
      if (!link) {
        check(p.optional, '请绑定子模型接口 · ' + p.name);
        continue;
      }
      if (p.pass === 'parameter') {
        const target = sc.m.ecDefinitions.get(p.definitionId);
        const value = link.definitionId ? '[def:' + link.definitionId + ']' : link.amount;
        temporary.set('def:' + target.id, c.readTyped(target, undefined, value));
        continue;
      }
      const stock = sc.m.ecStocks.get(link.stockId);
      check(!initial.has(p.stockId), '同一子库存不能重复绑定');
      if (p.pass === 'input') {
        const amount = E.positive(c, link.amount ?? balances.get(stock.id), sc.stockUnit(stock));
        inputs.push(leg(stock.id, amount));
        initial.set(p.stockId, amount);
      } else if (p.pass === 'output') {
        initial.set(p.stockId, 0);
      } else {
        check(!shared.has(stock.id), '同一共享库存只能绑定一次');
        shared.add(stock.id);
        initial.set(p.stockId, balances.get(stock.id));
      }
      pairs.push({ p, link });
    }
    const test = deal(x, inputs, []);
    if (test.status === 'failed') return test;
    const nested = E.simulate(child, {
      initial,
      temporary,
      chain,
      seed: JSON.stringify([o.seed, 'call', r.streamKey || 'default', o.calls.get(r.id) || 0]),
      round: o.round,
      operations: true
    });
    const bad = nested.issues.filter((a) => nested.events[a.index]?.status !== 'lost');
    if (bad.length || nested.state?.jobs.length || nested.state?.pending.size) {
      return E.failed(
        child.model.name + ' · ' + (bad.map((q) => q.reason).join('，') || '仍有未完成的生产或结算'),
        { nested: nested.events }
      );
    }
    for (const { p, link } of pairs) {
      const value = nested.balances.get(p.stockId);
      if (p.pass === 'output') {
        check(value >= 0, '不能通过输出接口传出负数');
        if (value) outputs.push(leg(link.stockId, value));
      }
      if (p.pass === 'shared') {
        const delta = clean(value - balances.get(link.stockId));
        if (delta) (delta > 0 ? outputs : inputs).push(leg(link.stockId, Math.abs(delta)));
      }
    }
    const tx = deal(x, inputs, outputs, {
      reason: child.model.name + ' · ' + (nested.events.length - 1) + ' 笔操作'
    });
    return {
      ...tx,
      nested: nested.events,
      childId: r.childId,
      elapsed: nested.last.time,
      apply() {
        E.sum(o.calls, r.id, 1);
      }
    };
  }
  function reset(x, ids) {
    const { balances, o, start, sc } = x,
      changes = [];
    for (const id of ids) {
      check(!o.reserved.has(id), sc.m.ecStocks.get(id).name + ' 已预留，无法重置');
      const before = balances.get(id),
        after = start.balances.get(id);
      if (before !== after) changes.push(E.change(id, before, after));
    }
    return {
      reason: '按库存生命周期重置',
      changes,
      reset: ids,
      apply() {
        for (const id of ids) {
          if (o.initialLots.has(id)) o.lots.set(id, o.initialLots.get(id));
          else o.lots.delete(id);
          o.debts.delete(id);
        }
      }
    };
  }
  function operation(x) {
    const { r, o } = x;
    if (x.job) return E.complete(x);
    if (x.reset) return reset(x, x.reset);
    if (x.flush) return E.flush(x, x.flush === 'final');
    switch (r.kind) {
      case 'craft':
        return E.craft(x);
      case 'collect':
        return E.complete(x);
      case 'cancel':
        return E.complete(x, true);
      case 'shop':
        return E.shop(x);
      case 'restock':
        return E.restock(x);
      case 'reward':
        return E.reward(x);
      case 'result':
        return E.result(x);
      case 'claim':
        return E.claim(x);
      case 'call':
        return call(x);
      case 'checkpoint':
        return {
          reason: r.stageName || r.name,
          apply() {
            if (r.stageName) o.phase = r.stageName;
          }
        };
      default:
        return E.baseOperation(x);
    }
  }
  Object.assign(E, { operation });
})();
