'use strict';
window.LD.readerModule(() => {
  const L = window.LD;
  // A deterministic stream. Walkthrough checkpoints store its integer state.
  function random(seed) {
    let value = 2166136261;
    for (const c of String(seed)) value = Math.imul(value ^ c.codePointAt(0), 16777619) >>> 0;
    const next = () => {
      value = (value + 0x6d2b79f5) >>> 0;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.get = () => value;
    next.set = (n) => {
      value = n >>> 0;
    };
    return next;
  }
  function pathSampler(points) {
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + L.dist(points[i - 1], points[i]));
    const length = lengths.at(-1);
    return {
      length,
      sample(distance) {
        if (!length) return { p: points[0], angle: 0 };
        const d = L.clamp(distance, 0, length);
        let a = 0,
          b = points.length - 1;
        while (b - a > 1) {
          const m = (a + b) >> 1;
          if (lengths[m] < d) a = m;
          else b = m;
        }
        const f = (d - lengths[a]) / (lengths[b] - lengths[a] || 1);
        return { p: L.pointAt(points[a], points[b], f), angle: L.heading(points[a], points[b]) };
      }
    };
  }
  function separation(min) {
    const cells = new Map();
    return (p) => {
      if (!min) return true;
      const x = Math.floor(p[0] / min),
        y = Math.floor(p[1] / min);
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const i = x + a,
            j = y + b;
          if (cells.get(i + ',' + j)?.some((a) => L.dist(a, p) < min)) return false;
        }
      const key = x + ',' + y;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(p);
      return true;
    };
  }
  function* layout(opts) {
    const {
      mode,
      points,
      region,
      gap = 2,
      cols = 3,
      rows = 2,
      seed = 1,
      scaleMin = 1,
      scaleMax = 1,
      rotMin = 0,
      rotMax = 0
    } = opts;
    const rng = random(seed),
      coords = [];
    let size = opts.count || 1,
      attempts = 0;
    const polygon = region && L.vertices(region),
      box = polygon && L.box(polygon);
    const path = points?.length ? pathSampler(points) : null;
    if (mode === 'matrix') size = cols * rows;
    if (mode === 'brush') size = 1 + Math.floor(path.length / gap);
    if (mode === 'scatter' && opts.density)
      size = Math.max(1, Math.round((L.areaOf(polygon) * opts.density) / 100));
    L.requireValid(
      Number.isSafeInteger(size) && size >= 1 && size <= 50000,
      '一次可预览 1 到 50,000 个位置，请调整数量或间距'
    );
    const apart = separation(mode === 'scatter' ? gap : 0);
    const max = mode === 'scatter' ? Math.max(500, size * 65) : size;
    while (coords.length < size && attempts < max) {
      if (attempts % 128 === 0) yield { count: coords.length, size, attempts, max };
      const i = attempts++;
      let p,
        angle = 0;
      if (mode === 'scatter') {
        p = [box.l + rng() * box.w, box.t + rng() * box.h].map((v) => L.round(v, 7));
        if (!L.inPoly(p, polygon) || opts.reject?.(p) || !apart(p)) continue;
        angle = rotMin + rng() * (rotMax - rotMin);
      } else if (mode === 'matrix') {
        const off = L.rotate(
          [(i % cols) * gap, Math.floor(i / cols) * (opts.rowGap || gap)],
          opts.heading || 0
        );
        p = L.add(points[0], off);
      } else {
        const t = mode === 'brush' ? i * gap : size > 1 ? (path.length * i) / (size - 1) : 0;
        const sample = path.sample(t);
        p = sample.p;
        if (opts.face) angle = sample.angle;
      }
      coords.push({
        p: p.map((v) => L.round(v, 7)),
        angle: L.round(angle, 5),
        scale: L.round(scaleMin + rng() * (scaleMax - scaleMin), 6)
      });
    }
    return { coords, size, attempts, short: size - coords.length };
  }
  const consume = (it) => {
    let step;
    do {
      step = it.next();
    } while (!step.done);
    return step.value;
  };
  async function chunks(it, update, alive = () => true) {
    while (alive()) {
      const start = performance.now();
      let step;
      do {
        step = it.next();
        if (step.done) return step.value;
      } while (performance.now() - start < 8);
      update(step.value);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    it.return?.();
  }
  Object.assign(L, { random, pathSampler, separation, layout, consume, chunks });
});
