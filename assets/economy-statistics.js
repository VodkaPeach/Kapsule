'use strict';
(() => {
  const E = window.EC;
  const zValues = { 90: 1.644853626951, 95: 1.95996398454, 99: 2.575829303549 };
  const seriesFields = [
    'wallet',
    'profit',
    'balance',
    'seconds',
    'outcome',
    'income',
    'expense',
    'assets',
    'consumed',
    'loot',
    'net'
  ];
  const mean = (a) => (a.length ? a.reduce((n, v) => n + v, 0) / a.length : null);
  function proportion(hits, count, confidence = 95) {
    const z = zValues[confidence],
      mean = count ? hits / count : null;
    E.check(
      z && Number.isSafeInteger(count) && Number.isSafeInteger(hits) && hits >= 0 && hits <= count,
      '请核对样本数量、命中数和置信水平'
    );
    if (!count) return { mean, count, hits, lower: null, upper: null, error: null, confidence };
    // Wilson score bounds stay inside [0,1] even when no successes or failures were observed.
    const center = (hits + (z * z) / 2) / (count + z * z);
    const half = (z * Math.sqrt(count * mean * (1 - mean) + (z * z) / 4)) / (count + z * z);
    const lower = hits === 0 ? 0 : center - half,
      upper = hits === count ? 1 : center + half;
    return { mean, count, hits, lower, upper, error: Math.max(upper - mean, mean - lower), confidence };
  }
  function distribution(values, confidence = 95) {
    const items = values.filter(Number.isFinite).sort((a, b) => a - b),
      count = items.length;
    const q = (p) => {
      if (!count) return null;
      const pos = (count - 1) * p,
        i = Math.floor(pos),
        t = pos - i;
      return t ? Number((items[i] * (1 - t) + items[i + 1] * t).toPrecision(15)) : items[i];
    };
    const center = mean(items);
    const deviation =
      count > 1 ? Math.sqrt(items.reduce((sum, v) => sum + (v - center) ** 2, 0) / (count - 1)) : null;
    const error = deviation === null ? null : (zValues[confidence] * deviation) / Math.sqrt(count);
    return {
      count,
      mean: center,
      min: q(0),
      p10: q(0.1),
      p25: q(0.25),
      p50: q(0.5),
      p75: q(0.75),
      p90: q(0.9),
      p95: q(0.95),
      max: q(1),
      deviation,
      error,
      lower: error === null ? null : center - error,
      upper: error === null ? null : center + error,
      confidence
    };
  }
  function trend(rows, metric, rounds) {
    const field = seriesFields.indexOf(metric);
    E.check(field >= 0, '该指标没有逐局读数');
    E.check(Number.isInteger(rounds) && rounds >= 0 && rounds <= 100000, '请核对趋势图的局数范围');
    const active = rows.filter((r) => r.valid),
      total = active.length;
    return Array.from({ length: rounds }, (_, i) => {
      const values = [];
      let present = 0;
      // A stopped sample has no later rounds. Compact the active rows as the horizon advances.
      for (const row of active) {
        const data = row.series[i];
        if (!data) continue;
        active[present++] = row;
        if (Number.isFinite(data[field])) values.push(data[field]);
      }
      active.length = present;
      return { round: i + 1, ...distribution(values), retained: total ? present / total : null, present };
    });
  }
  function experimentSummary(rows) {
    let valid = 0,
      rounds = 0;
    const stops = {};
    for (const row of rows) {
      if (row.valid) valid++;
      rounds += row.rounds;
      stops[row.stop] = (stops[row.stop] || 0) + 1;
    }
    const completed = rows.filter((r) => r.valid);
    return {
      total: rows.length,
      valid,
      rounds,
      stops,
      incomplete: rows.length - valid,
      risk: proportion(stops.deadlock || 0, valid),
      exitRate: distribution(completed.map((a) => a.exitRate))
    };
  }
  Object.assign(E, { experimentSummary, seriesFields, trend, proportion, distribution });
})();
