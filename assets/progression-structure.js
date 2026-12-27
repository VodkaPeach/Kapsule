'use strict';
window.PG.module(function progressionStructure() {
  const P = window.PG;
  // Traverse both directions iteratively so a long chain cannot exhaust the JS call stack.
  function circles(edges, reverse) {
    const seen = new Set(),
      end = [],
      found = [];
    for (const id of edges.keys()) {
      if (seen.has(id)) continue;
      const todo = [[id, 0]];
      seen.add(id);
      while (todo.length) {
        const row = todo.at(-1),
          next = edges.get(row[0]);
        if (row[1] === next.length) {
          end.push(row[0]);
          todo.pop();
          continue;
        }
        const child = next[row[1]++];
        if (!seen.has(child)) {
          seen.add(child);
          todo.push([child, 0]);
        }
      }
    }
    seen.clear();
    for (const root of end.reverse()) {
      if (seen.has(root)) continue;
      const members = new Set([root]),
        back = new Map();
      seen.add(root);
      for (const id of members)
        for (const parent of reverse.get(id)) {
          if (!seen.has(parent)) {
            seen.add(parent);
            members.add(parent);
            back.set(parent, id);
          }
        }
      if (members.size === 1 && !edges.get(root).includes(root)) continue;
      let next = edges.get(root).find((id) => id !== root && members.has(id)) || root;
      const path = [root, next];
      while (next !== root) {
        next = back.get(next);
        path.push(next);
      }
      found.push({ ids: [...members], path });
    }
    return found;
  }
  // A leaf other than an item might be true. This over-approximation can rule out
  // an entrance, but never serves as evidence that an actual route works.
  function possible(a, c, open) {
    if (c.pending) return true;
    if (c.kind === 'group') {
      const kids = a.children(c.id);
      if (c.operator === 'not' || !kids.length) return true;
      const needed = c.operator === 'any' ? 1 : c.operator === 'atLeast' ? c.amount : kids.length;
      return kids.filter((v) => possible(a, v, open)).length >= needed;
    }
    if (c.kind !== 'item') return true;
    const n = a.growthItems.get(c.targetId);
    if (!n) return true;
    const cmp = P.comparator(c);
    if (P.compare(cmp, 0, c.amount, c.high)) return true;
    const minimum = cmp === 'gt' ? c.amount + 1 : c.amount;
    return open.has(n.id) && minimum <= P.ceiling(P.config(a, n));
  }
  function structure(a, f = {}) {
    const rows = a.d.growthItems,
      ids = rows.map((r) => r.id);
    const map = () => new Map(ids.map((id) => [id, new Set()]));
    const out = map(),
      back = map(),
      grants = map(),
      auto = map(),
      autoRev = map();
    function link(u, v, automatic = false) {
      if (!out.has(u) || !out.has(v)) return;
      out.get(u).add(v);
      back.get(v).add(u);
      if (automatic) {
        auto.get(u).add(v);
        autoRev.get(v).add(u);
      }
    }
    for (const c of a.d.growthConditions) {
      if (c.kind !== 'item' || c.pending) continue;
      const p = a.growthPaths.get(c.pathId);
      if (!p || p.purpose === 'active') continue;
      if (
        c.targetId === p.itemId &&
        ((c.at || p.at || 1) > c.amount || P.compare(P.comparator(c), 0, c.amount, c.high))
      )
        continue;
      link(c.targetId, p.itemId, p.mode === 'auto');
    }
    for (const r of a.d.growthEffects)
      if (r.kind === 'raise' && !r.pending) {
        link(r.itemId, r.targetId, true);
        grants.get(r.itemId).add(r.targetId);
      }
    const open = new Set(Object.keys(f.levels || {}).filter((id) => f.levels[id] > 0 && out.has(id)));
    const entry = [],
      forks = [],
      joins = [],
      isolated = [];
    function ready(id) {
      const v = P.atLevel(a, id, 1, { design: true });
      return v.paths(id).some((p) => v.roots(p.id).every((c) => possible(v, c, open)));
    }
    for (const id of ids) {
      if (!back.get(id).size && !out.get(id).size) isolated.push(id);
      if (out.get(id).size > 1) forks.push(id);
      if (back.get(id).size > 1) joins.push(id);
      if (ready(id)) entry.push(id);
    }
    for (const id of entry) open.add(id);
    for (const id of open)
      for (const next of out.get(id))
        if (!open.has(next) && (grants.get(id).has(next) || ready(next))) open.add(next);
    const array = (m) => new Map([...m].map(([k, v]) => [k, [...v]]));
    const cycles = circles(array(out), array(back)),
      automatic = circles(array(auto), array(autoRev));
    for (const row of cycles) row.dead = row.ids.every((id) => !open.has(id));
    return { open, entry, forks, joins, isolated, cycles, automatic, out, back };
  }
  function conflicting(a, ids) {
    const groups = new Map();
    for (const key of new Set(ids))
      for (const group of a.growthItems.get(key)?.limitIds || []) {
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push(key);
      }
    const list = [];
    for (const [id, items] of groups) {
      const rule = a.growthLimits.get(id);
      if (rule && items.length > rule.max)
        list.push({
          rule,
          items,
          reason: rule.name + '最多选 ' + rule.max + ' 项，目标同时需要 ' + items.length + ' 项'
        });
    }
    return list;
  }
  Object.assign(P, { structure, conflicting });
});
