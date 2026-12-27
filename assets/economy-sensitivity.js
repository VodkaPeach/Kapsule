'use strict';
(() => {
  const E = window.EC,
    { check, clean } = E;
  const stat = (row, k) =>
    k.startsWith('goal:') ? row.goals?.find((a) => a.id === k.slice(5))?.value : row.metrics?.[k];
  const mean = (v) => (v.length ? clean(v.reduce((sum, n) => sum + n, 0) / v.length) : null);
  function studyRows(ctx, rows, { state, values = {}, low, high, metric } = {}) {
    const filters = Object.entries(values).filter(
      ([key, value]) => ctx.axes[key] && value != null && value !== ''
    );
    return rows.filter((a) => {
      if (
        (state === 'met' && !a.feasible) ||
        (state === 'missed' && (!a.valid || a.feasible)) ||
        (state === 'invalid' && a.valid) ||
        (state === 'valid' && !a.valid)
      )
        return false;
      if (metric && (low != null || high != null)) {
        const v = stat(a, metric);
        if (!Number.isFinite(v) || (low != null && v < low) || (high != null && v > high)) return false;
      }
      return filters.every(([key, value]) => a.values[key] === Number(value));
    });
  }
  function studyMatrix(ctx, rows, { x, y, metric }) {
    check(x !== y && ctx.axes[x] && ctx.axes[y], '请选择两个不同的参数');
    const usable = rows.filter((a) => a.valid && Number.isFinite(stat(a, metric)));
    // Keep a finite number of labeled bins even for continuous or very large search domains.
    const buckets = (i) => {
      const xs = [...new Set(usable.map((a) => a.values[i]))].sort((a, b) => a - b);
      const step = Math.max(1, Math.ceil(xs.length / 24)),
        labels = [],
        map = new Map();
      for (let j = 0; j < xs.length; j += step) {
        const index = labels.length;
        labels.push({ low: xs[j], high: xs[Math.min(j + step, xs.length) - 1] });
        for (const x of xs.slice(j, j + step)) map.set(x, index);
      }
      return { labels, map };
    };
    const a = buckets(x),
      b = buckets(y),
      cells = new Map();
    for (const row of usable) {
      const col = a.map.get(row.values[x]),
        r = b.map.get(row.values[y]),
        token = E.token(r, col);
      let item = cells.get(token);
      if (!item) {
        item = { x: col, y: r, sum: 0, count: 0, sample: row.sample, passing: 0 };
        cells.set(token, item);
      }
      item.count++;
      item.sum += stat(row, metric);
      if (row.feasible) item.passing++;
    }
    return {
      xs: a.labels,
      ys: b.labels,
      cells: [...cells.values()].map((a) => ({ ...a, value: clean(a.sum / a.count) }))
    };
  }
  function sensitivity(ctx, rows, { axis, metric }) {
    check(ctx.axes[axis], '请先选择横轴参数');
    const points = new Map(),
      sets = new Map();
    for (const row of rows) {
      const y = stat(row, metric);
      if (!row.valid || !Number.isFinite(y)) continue;
      const x = row.values[axis],
        key = JSON.stringify(row.values.filter((_, i) => i !== axis));
      if (!points.has(x)) points.set(x, { x, count: 0, sum: 0, sample: row.sample });
      const point = points.get(x);
      point.count++;
      point.sum += y;
      let pair = sets.get(key);
      if (!pair) sets.set(key, (pair = { low: x, high: x, first: y, last: y }));
      if (x < pair.low) {
        pair.low = x;
        pair.first = y;
      }
      if (x > pair.high) {
        pair.high = x;
        pair.last = y;
      }
    }
    const paired = [...sets.values()].filter((a) => a.high > a.low);
    const data = [...points.values()]
      .sort((a, b) => a.x - b.x)
      .map((a) => ({ ...a, y: clean(a.sum / a.count) }));
    return {
      points: data,
      pairs: paired.length,
      meanChange: mean(paired.map((a) => a.last - a.first)),
      slope: mean(paired.map((a) => (a.last - a.first) / (a.high - a.low)))
    };
  }
  Object.assign(E, { studyValue: stat, studyRows, studyMatrix, sensitivity });
})();
