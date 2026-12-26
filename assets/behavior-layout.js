'use strict';
(() => {
  const B = window.SB;
  // The first visit from the initial state fixes a column. A return edge cannot move the entry point.
  function arrange(sc, ids, protect = true) {
    const queue = [],
      cols = new Map(),
      ranks = new Map();
    const add = (key, depth) => {
      if (!sc.stateMap.has(key) || ranks.has(key)) return;
      ranks.set(key, depth);
      queue.push(key);
      if (!cols.has(depth)) cols.set(depth, []);
      cols.get(depth).push(key);
    };
    add(sc.machine.initialId, 0);
    for (let i = 0; i < queue.length; i++) {
      const key = queue[i];
      for (const t of sc.outgoing.get(key) || []) add(t.to, ranks.get(key) + 1);
    }
    for (const a of sc.states) add(a.id, 0);
    const list = sc.states.filter((a) => ids.has(a.id) && (!protect || !a.locked));
    const startX = ids.size === sc.states.length ? 0 : Math.min(...list.map((a) => a.x));
    const startY = ids.size === sc.states.length ? 0 : Math.min(...list.map((a) => a.y));
    const untouched = sc.states.filter((a) => !ids.has(a.id) || (protect && a.locked));
    let col = 0;
    for (const entries of cols.values()) {
      const subset = entries
        .map((key) => sc.stateMap.get(key))
        .filter((a) => ids.has(a.id) && (!protect || !a.locked));
      if (!subset.length) continue;
      let y = startY;
      for (const a of subset) {
        a.x = startX + col * 328;
        while (untouched.some((b) => Math.abs(a.x - b.x) < 228 && Math.abs(y - b.y) < 164)) y += 196;
        a.y = y;
        y += 196;
      }
      col++;
    }
    for (const t of sc.transitions)
      if (ids.has(t.from) && ids.has(t.to)) {
        delete t.bends;
        delete t.curve;
      }
  }
  function align(list, axis, space = false) {
    const sorted = [...list].sort((a, b) => a[axis] - b[axis]);
    const start = sorted[0][axis],
      end = sorted.at(-1)[axis];
    sorted.forEach((a, i) => {
      if (!a.locked) a[axis] = Math.round(space ? start + ((end - start) * i) / (sorted.length - 1 || 1) : start);
    });
  }
  Object.assign(B, { arrange, align });
})();
