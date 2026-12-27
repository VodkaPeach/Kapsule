'use strict';
window.PG.module(function progressionLedger() {
  const P = window.PG,
    { walkRound: round } = P;
  // Yield at a state or assertion boundary. Paused wall time never spends the search budget.
  function paced(result, generator, finish, budget = Infinity) {
    const iter = generator(result),
      now = () => performance.now();
    let then = null,
      elapsed = 0;
    const job = {
      result,
      done: false,
      paused: false,
      pause() {
        job.paused = true;
      },
      resume() {
        job.paused = false;
      },
      cancel() {
        end('已取消');
      },
      step(ms = 8, limit = Infinity) {
        if (job.done || job.paused) return result;
        then = now();
        let count = 0;
        try {
          do {
            if (elapsed + now() - then >= budget) {
              end('达到计算时间限制');
              break;
            }
            if (iter.next().done) end('');
          } while (!job.done && ++count < limit && now() - then < ms);
        } finally {
          elapsed += now() - then;
          result.elapsed = Math.round(elapsed);
          then = null;
        }
        return result;
      },
      run() {
        while (!job.done && !job.paused) job.step(Infinity);
        return result;
      }
    };
    function end(reason) {
      if (job.done) return;
      job.done = true;
      iter.return();
      finish(result, reason);
    }
    return job;
  }
  // For one currency at a time, keep all admissible price ranges. OR and NOT
  // may leave disjoint ranges; choosing the first true leaf would overstate the minimum.
  function walletGates(path, holdings) {
    const points = new Map(),
      quantum = 1e-10;
    const wallet = (c) =>
      c.kind === 'balance' || (c.kind === 'holding' && !Object.hasOwn(holdings, c.capsuleId));
    const visit = (node) => {
      if (node.children) {
        node.children.forEach(visit);
        return;
      }
      const c = node.rule;
      if (c.pending || !wallet(c)) return;
      const id = c.capsuleId;
      if (!points.has(id)) points.set(id, { actual: node.actual, values: new Set([0, node.actual]) });
      const { values, actual } = points.get(id);
      for (const value of [P.expected(c), c.high]) {
        if (!Number.isFinite(value) || value < 0 || value > actual) continue;
        values.add(value);
        const above = round(value + Math.max(quantum, Math.abs(value) * Number.EPSILON));
        if (above <= actual) values.add(above);
      }
    };
    path.children.forEach(visit);
    function evaluate(node, id, amount) {
      const c = node.rule;
      if (!node.children)
        return !c.pending && wallet(c) && c.capsuleId === id
          ? P.compare(P.comparator(c), amount, P.expected(c), c.high)
          : node.state;
      if (!node.children.length) return node.state;
      return P.combine(
        c?.operator || 'all',
        node.children.map((child) => ({ state: evaluate(child, id, amount), pending: [] })),
        c?.amount
      ).state;
    }
    const result = [];
    for (const [id, { actual, values }] of points) {
      const keys = [...values].sort((x, y) => x - y),
        ranges = [];
      for (const [i, n] of keys.entries()) {
        if (!evaluate(path, id, n)) continue;
        const next = keys[i + 1];
        const upper =
          next === undefined ? actual : round(next - Math.max(quantum, Math.abs(next) * Number.EPSILON));
        if (n <= upper) ranges.push([n, upper]);
      }
      if (ranges.length) result.push({ id, ranges });
    }
    return result;
  }
  // Book each payment before its rewards. Brought stock changes location, never cumulative income.
  function routeLedger(log, initial, final) {
    const resources = new Map(),
      timing = new Map(),
      manual = [];
    const start = initial.book.balances;
    function get(id) {
      if (!resources.has(id))
        resources.set(id, {
          id,
          initial: start[id] || 0,
          final: start[id] || 0,
          spent: 0,
          earned: 0,
          net: 0,
          start: 0,
          gap: 0,
          rows: []
        });
      return resources.get(id);
    }
    const bands = new Map();
    function restrict(r, ranges) {
      const before = bands.get(r.id) || [[0, Infinity]],
        next = [];
      for (const [x, y] of before)
        for (const [u, v] of ranges) {
          const lo = Math.max(x, u),
            hi = Math.min(y, v);
          if (lo <= hi) next.push([lo, hi]);
        }
      if (!next.length) return;
      bands.set(r.id, next);
      r.bands = next;
      r.start = next[0][0];
      r.gap = Math.max(0, round(r.start - r.initial));
    }
    let current,
      step = 0;
    function post(id, amount, source, type) {
      const r = get(id);
      if (!Number.isFinite(amount) || !amount) return;
      if (amount < 0) r.spent = round(r.spent - amount);
      else r.earned = round(r.earned + amount);
      r.net = round(r.spent - r.earned);
      restrict(r, [[r.net, Infinity]]);
      r.final = round(r.initial - r.net);
      r.rows.push({
        step,
        amount,
        balance: r.final,
        source: source || current.title,
        type,
        gap: r.gap,
        needed: r.start
      });
    }
    for (const id of Object.keys(start)) get(id);
    for (const l of log) {
      current = l;
      if (l.action.kind !== 'sync') step++;
      if (l.manual) manual.push(step);
      for (const e of l.events) {
        if (['auto', 'item'].includes(e.type) && e.to > 0 && !timing.has(e.id))
          timing.set(e.id, {
            id: e.id,
            step,
            run: l.run,
            auto: e.type === 'auto',
            pathId: e.pathId,
            manual: l.manual
          });
        if (e.type === 'eligible' && l.phase !== 'run')
          for (const gate of e.funds || []) {
            const r = get(gate.id);
            const old = r.start;
            restrict(
              r,
              gate.ranges.map(([x, y]) => [round(x + r.net), round(y + r.net)])
            );
            if (r.start > old)
              r.rows.push({
                step,
                amount: 0,
                balance: r.final,
                source: '余额前置 · ' + l.title,
                type: 'reserve',
                gap: r.gap,
                needed: r.start
              });
          }
        if (e.kind !== 'balance' || !e.id) continue;
        if (e.type === 'brought') {
          const r = get(e.id);
          restrict(r, [[round(r.net + e.amount), Infinity]]);
          r.rows.push({
            step,
            amount: 0,
            balance: r.final,
            source: e.text,
            type: e.type,
            gap: r.gap,
            needed: r.start
          });
        } else if (e.type === 'balance') {
          post(e.id, round(e.to - get(e.id).final), '结算 · ' + l.title, e.type);
        } else if (e.from !== undefined && e.to !== undefined && e.amount !== undefined) {
          post(e.id, e.amount, e.source, e.type);
        }
      }
    }
    if (final) {
      const b = final.book.balances;
      // At sea the wallet excludes the amount left in camp.
      for (const id of new Set([...Object.keys(b), ...resources.keys()])) {
        const reserve =
          final.phase === 'run' ? (final.camp.balances[id] || 0) - (final.carry.balances[id] || 0) : 0;
        if (final.phase === 'run' && initial.phase === 'run' && final.run === initial.run) continue;
        const diff = round((b[id] || 0) + reserve - get(id).final);
        if (diff && current) post(id, diff, '结算重算', 'settled');
      }
    }
    return {
      resources: [...resources.values()],
      timing: [...timing.values()],
      manual,
      steps: step,
      runs: final?.run ?? log.at(-1)?.run ?? 0
    };
  }
  function runSummary(a, r) {
    const labels = new Map(r.bindings.map((b) => [P.walkToken(b.kind, b.key), b]));
    const name = (kind, id) => labels.get(P.walkToken(kind, id))?.name || a.caption(kind, id) || id;
    const ledger = routeLedger(r.log, r.initial, r.state),
      end = r.snapshots.at(-1);
    const keys = new Set(r.snapshots.flatMap((s) => Object.keys(s.attributes)));
    return {
      name: r.name,
      created: r.created,
      steps: ledger.steps,
      runs: ledger.runs,
      manual: ledger.manual,
      outcome: r.state.lastOutcome
        ? P.outcomes[r.state.lastOutcome] || name('growthOutcomes', r.state.lastOutcome)
        : '',
      tracks: Object.entries(end.tracks).map(([id, t]) => ({
        name: name('growthTracks', id),
        level: t.level,
        total: t.total
      })),
      resources: ledger.resources.map((v) => ({ ...v, name: name('items', v.id) })),
      abilities: Object.keys(end.abilities)
        .filter((id) => end.abilities[id])
        .map((id) => name('items', id)),
      levels: Object.entries(end.levels).map(([id, level]) => ({ name: name('growthItems', id), level })),
      timing: ledger.timing.map((v) => ({ ...v, name: name('growthItems', v.id) })),
      actions: r.log.map((l) => ({ title: l.title, manual: l.manual, run: l.run, phase: l.phase })),
      attributes: [...keys].map((key) => ({ key, values: r.snapshots.map((s) => s.attributes[key] ?? null) }))
    };
  }
  Object.assign(P, { paced, walletGates, routeLedger, runSummary });
});
