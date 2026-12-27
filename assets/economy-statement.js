'use strict';
(() => {
  const E = window.EC,
    { check, clean } = E;
  function accountScope(sc, ids) {
    const selected = new Set(ids);
    const stocks = Array.from(selected, (id) => sc.m.ecStocks.get(id));
    check(stocks.length && stocks.every((s) => s?.modelId === sc.model.id), '请选择该模型内的库存');
    const resourceId = stocks[0].resourceId;
    check(
      stocks.every((a) => a.resourceId === resourceId),
      '同一份数量收支表只能统计同一种资源'
    );
    return { selected, resourceId, unit: sc.stockUnit(stocks[0]) };
  }
  function ledger(sc, ids) {
    const { selected, unit, resourceId } = accountScope(sc, ids);
    const total = (map) => {
      let sum = 0;
      for (const id of selected) {
        const n = map.get(id);
        check(Number.isFinite(n), '统计范围内有库存未验证');
        sum += n;
      }
      return clean(sum);
    };
    const table = { unit, resourceId, income: 0, expense: 0, internal: 0, lost: 0, reset: 0, lines: [] };
    const keys = new Map();
    function log(e, kind, from, to, amount) {
      if (!(amount > 0)) return;
      table[kind] = clean(table[kind] + amount);
      if (kind === 'expense' && e.status === 'lost') table.lost = clean(table.lost + amount);
      const key = JSON.stringify([e.id, e.name, e.phase, kind, from, to]);
      let line = keys.get(key);
      if (!line) {
        line = {
          ruleId: e.id,
          name: e.name,
          operation: e.kind,
          phase: e.phase,
          kind,
          from,
          to,
          amount: 0,
          position: e.position ?? e.index,
          round: e.round
        };
        keys.set(key, line);
        table.lines.push(line);
      }
      line.amount = clean(line.amount + amount);
    }
    function add(run) {
      const before = total(run.initial);
      if (table.initial == null) table.initial = before;
      else table.reset = clean(table.reset + before - table.final);
      table.final = total(run.balances);
      for (const e of run.events) {
        if (!e.changes.some((c) => selected.has(c.stockId))) continue;
        const legs = new Map();
        for (const c of e.changes)
          if (selected.has(c.stockId)) legs.set(c.stockId, { income: c.income, out: c.out });
        function move(from, to) {
          const a = legs.get(from),
            b = legs.get(to);
          if (!a || !b) return;
          const n = Math.min(a.out, b.income);
          log(e, 'internal', from, to, n);
          a.out = clean(a.out - n);
          b.income = clean(b.income - n);
        }
        if (e.kind === 'transfer') {
          const src = e.changes.find((c) => c.out);
          if (src) for (const c of e.changes) if (c.income) move(src.stockId, c.stockId);
        }
        for (const m of e.moves || []) move(m.from, m.to);
        for (const [id, a] of legs) {
          log(e, 'income', undefined, id, a.income);
          log(e, 'expense', id, undefined, a.out);
        }
      }
      return table;
    }
    return { add, table };
  }
  const statement = (sc, run, ids) => ledger(sc, ids).add(run);
  Object.assign(E, { statement, ledger, accountScope });
})();
