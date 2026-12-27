'use strict';
(() => {
  const E = window.EC;
  const nodeKey = (n) => (n.stockId ? 's' + n.stockId : 'r' + n.ruleId);
  const pinned = (sc, node) => node.locked || sc.m.ecZones.get(node.zoneId)?.locked;
  function flows(sc, r) {
    const out = [],
      d = sc.d,
      m = sc.m;
    const push = (stockId, side, amount, dependency) => {
      if (stockId) out.push({ stockId, side, amount, dependency });
    };
    for (const a of r.inputs || []) push(a.stockId, 'out', a.amount);
    for (const a of r.outputs || []) push(a.stockId, 'in', a.amount);
    if (!E.jobs[r.kind]) return out;
    function stock(resourceId, stream) {
      const match = d.ecChannels.find(
        (a) => a.ruleId === r.id && a.resourceId === resourceId && a.stream === stream
      );
      if (match || stream.startsWith('merchant')) return match?.stockId;
      const candidates = sc.stocks.filter((a) => a.resourceId === resourceId);
      if (candidates.length === 1) return candidates[0].id;
    }
    if (r.recipeId)
      for (const a of d.ecParts.filter((q) => q.recipeId === r.recipeId)) {
        const input = a.side === 'take' || a.side === 'tool';
        push(
          stock(a.resourceId, input ? 'take' : 'give'),
          input ? 'out' : 'in',
          a.amount,
          a.side === 'tool' ? '工具' : ''
        );
      }
    if (r.offerId) {
      const offer = m.ecOffers.get(r.offerId);
      const sell = offer.direction === 'sell';
      function pay(id, take, amount) {
        push(stock(id, take ? 'take' : 'give'), take ? 'out' : 'in', amount);
        push(stock(id, take ? 'merchantIn' : 'merchantOut'), take ? 'in' : 'out', amount);
      }
      pay(offer.resourceId, sell, offer.quantity ?? 1);
      for (const p of d.ecPrices) if (p.offerId === offer.id) pay(p.resourceId, !sell, p.price);
    }
    if (r.kind === 'reward' && !['roll', 'place'].includes(r.rewardStep)) {
      const seen = new Set([r.dropId || m.ecRules.get(r.sourceRuleId)?.dropId]);
      for (const key of seen)
        for (const a of d.ecRewards)
          if (a.dropId === key) {
            if (a.nestedId) seen.add(a.nestedId);
            if (a.resourceId) push(stock(a.resourceId, 'give'), 'in', a.amount ?? 1);
          }
    }
    if (r.endingId)
      for (const row of d.ecDisposals)
        if (row.endingId === r.endingId && row.method !== 'keep') {
          push(row.stockId, 'out');
          if (row.targetId && row.method !== 'defer') push(row.targetId, 'in');
        }
    if (r.childId)
      for (const link of d.ecLinks.filter((a) => a.ruleId === r.id && a.stockId)) {
        const port = m.ecPorts.get(link.portId);
        push(
          link.stockId,
          port.pass === 'output' ? 'in' : 'out',
          link.amount,
          port.pass === 'shared' ? '共享' : ''
        );
      }
    return out;
  }
  function edges(sc) {
    const next = new Map(),
      previous = new Map(),
      resources = new Map(),
      legs = new Map();
    const add = (index, key, target) => {
      if (!index.has(key)) index.set(key, new Set());
      index.get(key).add(target);
    };
    for (const s of sc.stocks) add(resources, s.resourceId, 's' + s.id);
    for (const r of sc.rules) {
      const lines = flows(sc, r);
      legs.set(r.id, lines);
      for (const q of lines) {
        const resource = sc.m.ecStocks.get(q.stockId)?.resourceId;
        const from = 's' + q.stockId,
          to = 'r' + r.id;
        add(resources, resource, to);
        const [a, b] = q.side === 'in' ? [to, from] : [from, to];
        add(next, a, b);
        add(previous, b, a);
      }
    }
    return { next, previous, resources, legs };
  }
  function follow(map, start) {
    const seen = new Set(start ? [start] : []);
    for (const id of seen) for (const to of map.get(id) || []) seen.add(to);
    return seen;
  }
  function graphSelection(sc, view, all) {
    const { mode, from, to, resource, q, kind, zone } = view;
    const search = q?.trim().toLocaleLowerCase();
    const forward = mode === 'up' ? null : follow(all.next, from);
    const reverse = mode === 'down' ? null : follow(all.previous, mode === 'path' ? to : from);
    return sc.d.ecNodes.filter((n) => {
      if (n.modelId !== sc.model.id) return false;
      const key = nodeKey(n);
      const r = n.stockId ? sc.m.ecStocks.get(n.stockId) : sc.m.ecRules.get(n.ruleId);
      if (zone && n.zoneId !== zone) return false;
      if (kind === 'favorite' && !n.favorite && !r.favorite) return false;
      if ((kind === 'stocks' && !n.stockId) || (kind === 'rules' && !n.ruleId)) return false;
      if (resource && !all.resources.get(resource)?.has(key)) return false;
      if (
        search &&
        ![r.name, ...(n.tags || []), ...(r.tags || [])].some((x) => x.toLocaleLowerCase().includes(search))
      )
        return false;
      if (mode && from && (mode !== 'path' || to)) {
        if ((mode === 'up' && !reverse.has(key)) || (mode === 'down' && !forward.has(key))) return false;
        if (mode === 'path' && (!forward.has(key) || !reverse.has(key))) return false;
        if (mode === 'both' && !forward.has(key) && !reverse.has(key)) return false;
      }
      return true;
    });
  }
  function organize(d, sc, ids, mode = 'layout') {
    const nodes = d.ecNodes.filter((a) => a.modelId === sc.model.id);
    const targets = nodes.filter((n) => ids.has(n.id) && !pinned(sc, n));
    E.check(targets.length, '请先选择可移动的展示');
    const cols = Math.max(2, Math.ceil(Math.sqrt(targets.length * 1.3)));
    const left = Math.min(...targets.map((q) => q.x)),
      top = Math.min(...targets.map((q) => q.y));
    const ordered =
      mode === 'vertical'
        ? targets.slice().sort((a, b) => a.y - b.y)
        : mode === 'horizontal'
          ? targets.slice().sort((a, b) => a.x - b.x)
          : targets;
    const fixed = nodes.filter((q) => !ids.has(q.id) || pinned(sc, q));
    let i = 0;
    for (const n of ordered) {
      let x, y;
      do {
        x = left + (mode === 'vertical' ? 0 : mode === 'horizontal' ? i : i % cols) * 248;
        y = top + (mode === 'horizontal' ? 0 : mode === 'vertical' ? i : Math.floor(i / cols)) * 172;
        i++;
      } while (fixed.some((q) => Math.abs(q.x - x) < 200 && Math.abs(q.y - y) < 130));
      n.x = x;
      n.y = y;
    }
  }
  Object.assign(E, { nodeKey, pinned, flows, edges, graphSelection, organize });
})();
