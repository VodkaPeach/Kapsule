'use strict';
(() => {
  const E = window.EC;
  // Try rectilinear routes in the gutters around the two endpoints. Score crossings with nodes
  // before distance, and keep a cost for reusing a long section of an existing wire.
  function routeWires(nodes, links) {
    if (nodes.length > 130 || links.length > 325) return;
    const W = 178,
      H = 102;
    const ports = (n) => [
      [n.x, n.y + H / 2, -1, 0],
      [n.x + W, n.y + H / 2, 1, 0],
      [n.x + W / 2, n.y, 0, -1],
      [n.x + W / 2, n.y + H, 0, 1]
    ];
    const segments = [];
    const parallel = new Map();
    const portsFor = new Map(nodes.map((n) => [n, ports(n)]));
    const delta = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
    function penalty(a, b, entry) {
      const vertical = a[0] === b[0],
        f = vertical ? 1 : 0;
      const v = a[1 - f],
        min = Math.min(a[f], b[f]),
        max = Math.max(a[f], b[f]);
      if (max === min) return 0;
      for (const n of nodes) {
        const x = vertical ? n.y : n.x,
          y = vertical ? n.x : n.y;
        if (v > y - 3 && v < y + (vertical ? W : H) + 3 && max > x + 1 && min < x + (vertical ? H : W) - 1)
          return 100000;
      }
      let cost = 0;
      for (const [ortho, p, lo, hi] of segments) {
        if (vertical === ortho && Math.abs(p - v) < 3) {
          const overlap = Math.max(0, Math.min(max, hi) - Math.max(min, lo));
          if (overlap > 0) cost += overlap;
        } else if (vertical !== ortho && p > min && p < max && v > lo && v < hi) cost += 9;
      }
      if (entry) segments.push([vertical, v, min, max]);
      return cost;
    }
    function evaluate(raw, best) {
      const path = [];
      for (const q of raw) {
        const p = path.at(-1),
          prev = path.at(-2);
        if (p && !delta(p, q)) continue;
        if (prev && ((prev[0] === p[0] && q[0] === p[0]) || (prev[1] === p[1] && q[1] === p[1]))) {
          if (delta(prev, q) < delta(prev, p) + delta(p, q)) return best;
          path.pop();
        }
        path.push(q);
      }
      if (path.length < 2) return best;
      let score = 24 * path.length;
      for (let i = 1; i < path.length; i++) {
        score += delta(path[i - 1], path[i]) + penalty(path[i - 1], path[i], false);
        if (score >= best.score) return best;
      }
      return { score, path };
    }
    for (const link of links) {
      const { a, b } = link;
      let best = { score: Infinity };
      if (!portsFor.has(a) || !portsFor.has(b)) continue;
      for (const start of portsFor.get(a))
        for (const end of portsFor.get(b)) {
          const n = parallel.get(start) || 0,
            m = parallel.get(end) || 0;
          const s = [start[0] + (18 + (n % 3) * 9) * start[2], start[1] + (18 + (n % 3) * 9) * start[3]];
          const t = [end[0] + (18 + (m % 3) * 9) * end[2], end[1] + (18 + (m % 3) * 9) * end[3]];
          const test = (...p) => {
            best = evaluate([start, s, ...p, t, end], best);
          };
          test([s[0], t[1]]);
          test([t[0], s[1]]);
          for (const x of [(s[0] + t[0]) / 2, a.x - 22, a.x + W + 22, b.x - 22, b.x + W + 22])
            test([x, s[1]], [x, t[1]]);
          for (const y of [(s[1] + t[1]) / 2, a.y - 22, a.y + H + 22, b.y - 22, b.y + H + 22])
            test([s[0], y], [t[0], y]);
        }
      const path = best.path;
      if (!path || best.score >= 100000) continue;
      const p = path[0],
        q = path.at(-1);
      parallel.set(p, (parallel.get(p) || 0) + 1);
      parallel.set(q, (parallel.get(q) || 0) + 1);
      let longest = -1,
        pos;
      for (let i = 1; i < path.length; i++) {
        const from = path[i - 1],
          to = path[i],
          vertical = from[0] === to[0];
        penalty(from, to, true);
        const length = delta(from, to);
        if (length > longest) {
          longest = length;
          pos = {
            vertical,
            x: (from[0] + to[0]) / 2 + (vertical ? 6 : 0),
            y: (from[1] + to[1]) / 2 + (vertical ? 4 : -7)
          };
        }
      }
      link.route = {
        ...pos,
        first: { x: p[0], y: p[1] },
        path: path
          .slice(1)
          .map((pt) => 'L' + pt[0] + ' ' + pt[1])
          .join(' ')
      };
    }
  }
  E.routeWires = routeWires;
})();
