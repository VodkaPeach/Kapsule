'use strict';
window.LD.readerModule(() => {
  const L = window.LD;
  const rad = (deg) => (deg * Math.PI) / 180;
  const round = (x, n = 4) => Number(x.toFixed(n));
  const fmt = (x, n = 2) => String(round(x, n));
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const xy = (o) => [o.x, o.y];
  const pointAt = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const rotate = ([x, y], angle) => {
    if (!angle) return [x, y];
    const s = Math.sin(rad(angle)),
      c = Math.cos(rad(angle));
    return [x * c - y * s, x * s + y * c];
  };
  const heading = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  const nearest = (p, a, b) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1];
    return pointAt(a, b, clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1));
  };
  const corners = [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5]
  ];
  const open = (o) =>
    ['wall', 'line', 'polyline', 'curve', 'pen', 'arrow', 'note', 'dimension', 'route'].includes(o.kind);
  const localPoints = (o) =>
    o.points ||
    (open(o)
      ? [
          [-0.5, 0],
          [0.5, 0]
        ]
      : o.shape === 'diamond'
        ? [
            [0, -0.5],
            [0.5, 0],
            [0, 0.5],
            [-0.5, 0]
          ]
        : corners);
  const localToWorld = (o, [x, y]) =>
    add(xy(o), rotate([x * o.w * (o.flipX ? -1 : 1), y * o.h * (o.flipY ? -1 : 1)], o.angle));
  const vertices = (o) => localPoints(o).map((p) => localToWorld(o, p));
  function box(points) {
    let l = Infinity,
      t = Infinity,
      r = -Infinity,
      b = -Infinity;
    for (const [x, y] of points) {
      l = Math.min(l, x);
      t = Math.min(t, y);
      r = Math.max(r, x);
      b = Math.max(b, y);
    }
    return { l, t, r, b, w: r - l, h: b - t, x: (l + r) / 2, y: (t + b) / 2 };
  }
  const rect = ({ l, t, r, b }) => [
    [l, t],
    [r, t],
    [r, b],
    [l, b]
  ];
  const pad = (b, n) => ({ l: b.l - n, t: b.t - n, r: b.r + n, b: b.b + n });
  const around = ([x, y], r) => ({ l: x - r, t: y - r, r: x + r, b: y + r });
  const intersects = (a, b) => a.l <= b.r && a.r >= b.l && a.t <= b.b && a.b >= b.t;
  function bounds(o) {
    const b = box((o.points || corners).map((p) => localToWorld(o, p)));
    return pad(b, (o.thickness || 0) / 2);
  }
  const boundAll = (rows) => box(rows.flatMap((o) => rect(bounds(o))));
  function fromPoints(points) {
    const b = box(points),
      w = Math.max(b.w, 0.001),
      h = Math.max(b.h, 0.001);
    return {
      x: b.x,
      y: b.y,
      w,
      h,
      angle: 0,
      flipX: false,
      flipY: false,
      points: points.map(([x, y]) => [(x - b.x) / w, (y - b.y) / h])
    };
  }
  function inPoly(p, poly) {
    let hit = false;
    const [x, y] = p;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [x1, y1] = poly[i],
        [x2, y2] = poly[j];
      if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) hit = !hit;
    }
    return hit;
  }
  const areaOf = (poly) =>
    Math.abs(
      poly.reduce((sum, [x, y], i) => {
        const q = poly[(i + 1) % poly.length];
        return sum + x * q[1] - y * q[0];
      }, 0)
    ) / 2;
  function hit(o, p, tolerance = 0, edgeOnly = false) {
    if (!L.placed(o)) return false;
    if (o.shape === 'ellipse' || o.kind === 'ellipse') {
      const [x, y] = rotate(sub(p, xy(o)), -o.angle);
      return Math.hypot(x / (o.w / 2 + tolerance), y / (o.h / 2 + tolerance)) <= 1;
    }
    const ps = vertices(o);
    if (!open(o) && !edgeOnly && inPoly(p, ps)) return true;
    const tol = tolerance + (o.thickness || 0) / 2;
    return ps.some(
      (a, i) => (i > 0 || !open(o)) && dist(p, nearest(p, a, ps[(i + ps.length - 1) % ps.length])) <= tol
    );
  }
  // World-space bins prune hit tests, snapping and rendering. Huge shapes occupy a separate list.
  class Index {
    constructor(rows, cell) {
      this.rows = [];
      this.cell = cell;
      this.bins = new Map();
      this.large = [];
      this.boxes = [];
      for (const row of rows) this.add(row);
    }
    add(row) {
      const b = bounds(row),
        i = this.rows.length;
      this.rows.push(row);
      this.boxes.push(b);
      const [l, t, r, bt] = this.range(b);
      if ((r - l + 1) * (bt - t + 1) > 128 || ![l, t, r, bt].every(Number.isSafeInteger)) {
        this.large.push(i);
        return;
      }
      for (let x = l; x <= r; x++)
        for (let y = t; y <= bt; y++) {
          const key = x + ',' + y;
          if (!this.bins.has(key)) this.bins.set(key, []);
          this.bins.get(key).push(i);
        }
    }
    range(b) {
      return [b.l, b.t, b.r, b.b].map((x) => Math.floor(x / this.cell));
    }
    query(b) {
      const [l, t, r, bt] = this.range(b);
      if (
        ![l, t, r, bt].every(Number.isSafeInteger) ||
        (r - l + 1) * (bt - t + 1) > Math.max(256, this.bins.size * 1.4)
      )
        return this.rows.filter((_, i) => intersects(b, this.boxes[i]));
      const ids = new Set(this.large);
      for (let x = l; x <= r; x++)
        for (let y = t; y <= bt; y++) {
          const bin = this.bins.get(x + ',' + y);
          if (bin) for (const i of bin) ids.add(i);
        }
      return [...ids]
        .sort((a, b) => a - b)
        .filter((i) => intersects(b, this.boxes[i]))
        .map((i) => this.rows[i]);
    }
  }
  function scene(s, levelId, floorId, peekId) {
    const d = s.levelDesign,
      level = d.levels.find((l) => l.id === levelId) || d.levels[0];
    const items = L.byId(s.items),
      groups = L.byId(s.groups),
      media = L.byId(d.levelMedia);
    const floors = d.floors.filter((f) => f.levelId === level?.id),
      floor = floors.find((f) => f.id === floorId) || floors[0];
    const layers = d.layers.filter((r) => r.floorId === floor?.id).sort((a, b) => a.order - b.order);
    const layerMap = L.byId(layers),
      layerIndex = new Map(layers.map((l, i) => [l.id, i]));
    const all = d.objects.filter((o) => o.floorId === floor?.id);
    const raw = L.byId(all),
      data = (o) => {
        const item = items.get(o.capsuleId);
        return L.effective(o, item, groups.get(item?.groupId)?.color);
      };
    const rows = all.map(data).sort((a, b) => layerIndex.get(b.layerId) - layerIndex.get(a.layerId));
    const visible = rows.filter((o) => L.placed(o) && (o.id === peekId || (!o.hidden && !layerMap.get(o.layerId)?.hidden)));
    const index = new Index(visible, Math.max(0.001, level?.grid || 1) * 12);
    return {
      s,
      d,
      level,
      items,
      groups,
      media,
      floors,
      floor,
      layers,
      layerMap,
      raw,
      all,
      rows,
      visible,
      index,
      data,
      map: L.byId(rows),
      name: (o) => L.title(o, items),
      locked: (o) => !!(o.locked || layerMap.get(o.layerId)?.locked)
    };
  }
  function regionAt(sc, p, except = new Set()) {
    const areas = sc.index
      .query(around(p, 0))
      .filter((o) => o.kind === 'area' && !except.has(o.id) && hit(o, p));
    return areas.sort((a, b) => areaOf(vertices(a)) - areaOf(vertices(b)))[0]?.id || '';
  }
  Object.assign(L, {
    rad,
    round,
    fmt,
    clamp,
    dist,
    add,
    sub,
    xy,
    pointAt,
    rotate,
    heading,
    nearest,
    corners,
    open,
    localPoints,
    localToWorld,
    vertices,
    box,
    rect,
    pad,
    around,
    intersects,
    bounds,
    boundAll,
    fromPoints,
    inPoly,
    areaOf,
    hit,
    Index,
    scene,
    regionAt
  });
});
