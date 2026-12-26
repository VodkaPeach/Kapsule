'use strict';
window.LD.readerModule(() => {
  const L = window.LD,
    { xy, add, sub, rotate, rad, nearest, dist, box, pad, around, hit, vertices, open, inPoly, placed } = L;
  const tau = 2 * Math.PI,
    epsilon = 1e-8;
  const roles = {
    sight: 'blockSight',
    shot: 'blockShot',
    player: 'blockPlayer',
    direct: 'blockPlayer',
    enemy: 'blockEnemy'
  };
  const ignored = (ignore, id) => (typeof ignore === 'string' ? ignore === id : !!ignore?.has(id));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  function ellipse(x, y, n = 40) {
    return Array.from({ length: n }, (_, i) => [x * Math.cos((i * tau) / n), y * Math.sin((i * tau) / n)]);
  }
  function capsule(w, h, n = 12) {
    const r = Math.min(w, h) / 2,
      d = Math.max(w, h) / 2 - r,
      points = [];
    for (const sign of [1, -1])
      for (let i = 0; i <= n; i++) {
        const angle = (i * Math.PI) / n - Math.PI / 2;
        const a = sign * (d + r * Math.cos(angle)),
          b = sign * r * Math.sin(angle);
        points.push(w >= h ? [a, b] : [-b, a]);
      }
    return points;
  }
  function capsuleHit(p, w, h, tol = 0) {
    const r = Math.min(w, h) / 2,
      dx = w / 2 - r,
      dy = h / 2 - r;
    return Math.hypot(Math.max(0, Math.abs(p[0]) - dx), Math.max(0, Math.abs(p[1]) - dy)) <= r + tol;
  }
  const transform = (points, at, angle) => points.map((p) => add(at, rotate(p, angle)));
  const local = (p, o) => rotate(sub(p, xy(o)), -o.angle);
  function envelope(o) {
    if (o.kind === 'ellipse' || o.shape === 'ellipse')
      return transform(ellipse(o.w / 2, o.h / 2), xy(o), o.angle);
    if (o.shape === 'capsule') return transform(capsule(o.w, o.h), xy(o), o.angle);
    return vertices(o);
  }
  function edges(ps, closed) {
    const out = [];
    for (let j = closed ? 0 : 1; j < ps.length; j++) {
      const a = ps[(j + ps.length - 1) % ps.length],
        b = ps[j];
      if (a[0] !== b[0] || a[1] !== b[1]) out.push([a, b]);
    }
    return out;
  }
  const orient = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  function closeSegments(a, b, c, d, r = 0) {
    if (
      Math.max(a[0], b[0]) + r < Math.min(c[0], d[0]) ||
      Math.min(a[0], b[0]) - r > Math.max(c[0], d[0]) ||
      Math.max(a[1], b[1]) + r < Math.min(c[1], d[1]) ||
      Math.min(a[1], b[1]) - r > Math.max(c[1], d[1])
    )
      return false;
    if (
      orient(a, b, c) * orient(a, b, d) <= 0 &&
      orient(c, d, a) * orient(c, d, b) <= 0 &&
      Math.max(a[0], b[0]) >= Math.min(c[0], d[0]) &&
      Math.min(a[0], b[0]) <= Math.max(c[0], d[0]) &&
      Math.max(a[1], b[1]) >= Math.min(c[1], d[1]) &&
      Math.min(a[1], b[1]) <= Math.max(c[1], d[1])
    )
      return true;
    return (
      r > 0 &&
      (dist(a, nearest(a, c, d)) <= r ||
        dist(b, nearest(b, c, d)) <= r ||
        dist(c, nearest(c, a, b)) <= r ||
        dist(d, nearest(d, a, b)) <= r)
    );
  }
  // Use the actual footprint, including the cap of each thick wall segment, for line-of-sight decisions.
  function crosses(o, a, b, r = 0) {
    if (o.kind === 'ellipse' || o.shape === 'ellipse') {
      const unit = (p) => {
        const [x, y] = local(p, o);
        return [x / (o.w / 2 + r), y / (o.h / 2 + r)];
      };
      const v = nearest([0, 0], unit(a), unit(b));
      return dot(v, v) <= 1 + epsilon;
    }
    if (o.shape === 'capsule') {
      const h = Math.min(o.w, o.h) / 2;
      return closeSegments(
        local(a, o),
        local(b, o),
        [h - o.w / 2, h - o.h / 2],
        [o.w / 2 - h, o.h / 2 - h],
        h + r
      );
    }
    const ps = vertices(o),
      line = open(o);
    if (!line && (inPoly(a, ps) || inPoly(b, ps))) return true;
    return edges(ps, !line).some(([p, q]) => closeSegments(a, b, p, q, r + (o.thickness || 0) / 2));
  }
  function space(sc, opts = {}) {
    const rows = (opts.rows || sc.rows).filter(
      (o) =>
        placed(o) && (o.blockPlayer || o.blockEnemy || o.blockSight || o.blockShot) && !opts.omit?.has(o.id)
    );
    const index = new L.Index(rows, Math.max(sc.level?.grid || 1, 0.001) * 8);
    const cache = new WeakMap();
    function query(bounds, role, ignore) {
      if (role === 'none') return [];
      return [...index.query(bounds), ...(opts.moving?.(bounds) || [])].filter(
        (o) => o[roles[role] || role] && !ignored(ignore, o.id) && !opts.disabled?.(o)
      );
    }
    function outline(o) {
      if (cache.has(o)) return cache.get(o);
      const ps = envelope(o);
      let segments = edges(ps, !open(o));
      if (open(o) && o.thickness) {
        segments = segments.flatMap(([a, b]) => {
          const length = dist(a, b),
            m = L.pointAt(a, b, 0.5);
          return edges(transform(capsule(length + o.thickness, o.thickness, 5), m, L.heading(a, b)), true);
        });
      }
      cache.set(o, segments);
      return segments;
    }
    return { sc, rows, index, query, outline };
  }
  const blocked = (world, a, b, role = 'sight', ignore, r = 0) =>
    role === 'none'
      ? null
      : world.query(pad(box([a, b]), r), role, ignore).find((o) => crosses(o, a, b, r)) || null;
  function rangeGeometry(o, r) {
    const face = r.follow === false ? 0 : o.angle || 0;
    const center = add(xy(o), rotate([r.dx || 0, r.dy || 0], face));
    const angle = face + (r.angle || 0),
      shape = r.shape;
    let points, inner;
    if (shape === 'polygon') points = r.points;
    else if (shape === 'capsule') points = capsule(r.w, r.h);
    else if (shape === 'rect') points = L.corners.map(([x, y]) => [x * r.w, y * r.h]);
    else if (shape === 'sector' && r.arc < 360) {
      const n = Math.max(8, Math.ceil(r.arc / 4));
      points = [
        [0, 0],
        ...Array.from({ length: n + 1 }, (_, i) => rotate([r.radius, 0], r.arc * (i / n - 0.5)))
      ];
    } else {
      points = ellipse(r.radius, r.radius, 96);
      if (shape === 'ring' && r.inner) inner = ellipse(r.inner, r.inner, 96);
    }
    let radius = 0;
    for (const p of points) radius = Math.max(radius, Math.hypot(...p));
    return {
      o,
      r,
      center,
      angle,
      radius,
      points: transform(points, center, angle),
      inner: inner && transform(inner, center, angle)
    };
  }
  function inRange(world, o, r, p, skip = null, extra = 0) {
    const face = r.follow === false ? 0 : o.angle || 0;
    const center = add(xy(o), rotate([r.dx || 0, r.dy || 0], face)),
      v = rotate(sub(p, center), -face - (r.angle || 0));
    const d = Math.hypot(...v);
    if (r.disabled) return false;
    if (r.shape === 'rect') {
      if (Math.abs(v[0]) > r.w / 2 + extra || Math.abs(v[1]) > r.h / 2 + extra) return false;
    } else if (r.shape === 'capsule') {
      if (!capsuleHit(v, r.w, r.h, extra)) return false;
    } else if (r.shape === 'polygon') {
      if (!inPoly(v, r.points)) return false;
    } else {
      if (d > r.radius + extra || (r.shape === 'ring' && d + extra < r.inner)) return false;
      if (r.shape === 'sector' && d > epsilon && Math.abs(Math.atan2(v[1], v[0])) > rad(r.arc) / 2 + epsilon)
        return false;
    }
    return !world || !blocked(world, center, p, r.block || 'none', skip ? new Set([o.id, skip]) : o.id);
  }
  // Cover the range with a visibility polygon, casting additional rays on both sides of each silhouette.
  function visibility(world, center, radius, role, ignore, quality = 96) {
    if (!role || role === 'none') return null;
    const blockers = world.query(around(center, radius), role, ignore);
    if (!blockers.length) return null;
    const segments = [],
      angles = new Set(),
      [x, y] = center;
    for (const o of blockers) {
      if (crosses(o, center, center)) return [];
      for (const [a, b] of world.outline(o)) {
        if (dist(center, nearest(center, a, b)) > radius) continue;
        const ax = a[0] - x,
          ay = a[1] - y,
          dx = b[0] - a[0],
          dy = b[1] - a[1];
        segments.push([ax, ay, dx, dy, ax * dy - ay * dx]);
        for (const p of [a, b]) {
          const ang = Math.atan2(p[1] - y, p[0] - x);
          angles.add(ang - 0.00001);
          angles.add(ang + 0.00001);
        }
      }
    }
    if (!segments.length) return null;
    for (let i = 0; i < quality; i++) angles.add(-Math.PI + (tau * i) / quality);
    const extent = radius / Math.cos(Math.PI / quality) + epsilon;
    return [...angles]
      .sort((a, b) => a - b)
      .map((theta) => {
        const vx = Math.cos(theta),
          vy = Math.sin(theta);
        let end = extent;
        for (let i = 0; i < segments.length; i++) {
          const a = segments[i],
            den = vx * a[3] - vy * a[2];
          if (Math.abs(den) < epsilon) continue;
          const distance = a[4] / den;
          if (distance < 0 || distance >= end) continue;
          const u = (a[0] * vy - a[1] * vx) / den;
          if (u >= 0 && u <= 1) end = distance;
        }
        return [x + vx * end, y + vy * end];
      });
  }
  function overlaps(a, b, gap = 0) {
    if (!L.intersects(pad(L.bounds(a), gap), L.bounds(b))) return false;
    const ps = envelope(a);
    if (!open(a) && hit(a, xy(b)) && !open(b)) return true;
    return edges(ps, !open(a)).some(([p, q]) => crosses(b, p, q, gap + (a.thickness || 0) / 2));
  }
  Object.assign(L, {
    ellipse,
    capsule,
    capsuleHit,
    envelope,
    edges,
    closeSegments,
    crosses,
    space,
    blocked,
    rangeGeometry,
    inRange,
    visibility,
    overlaps
  });
});
