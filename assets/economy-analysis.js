'use strict';
(() => {
  const E = window.EC;
  const cohorts = {
    any: '全部有效实验',
    success: '末局成功撤离',
    remaining: '仍在经营',
    interrupted: '中止经营',
    abnormal: '命中检查',
    incomplete: '未完成'
  };
  function filterExperiments(
    rows,
    { cohort = 'any', round = 1, metric, low, high, stop, ruleId, from, to, incident } = {}
  ) {
    return rows.filter((a) => {
      if (cohort === 'incomplete' ? a.valid : !a.valid) return false;
      if (cohort === 'success' && !a.exitSuccess) return false;
      if (cohort === 'remaining' && a.rounds < round) return false;
      if (cohort === 'interrupted' && !a.interrupted) return false;
      if (cohort === 'abnormal' && !a.interrupted && !a.incidents.length) return false;
      if (
        ruleId &&
        !a.incidents.some((i) => i.ruleId === ruleId) &&
        !a.statement?.lines.some((q) => q.ruleId === ruleId)
      )
        return false;
      if (incident && !E.incidentsFor(a).some((i) => i.code === incident && (!ruleId || i.ruleId === ruleId)))
        return false;
      if ((from != null && a.sample < from) || (to != null && a.sample > to)) return false;
      if (stop && a.stop !== stop) return false;
      if (metric && (low != null || high != null)) {
        if (!Number.isFinite(a[metric]) || a[metric] < low || a[metric] > high) return false;
      }
      return true;
    });
  }
  function histogram(rows, metric, bins) {
    let min = Infinity,
      max = -Infinity,
      total = 0;
    for (const r of rows)
      if (Number.isFinite(r[metric])) {
        min = Math.min(min, r[metric]);
        max = Math.max(max, r[metric]);
        total++;
      }
    if (!total) return [];
    const n = min === max ? 1 : Math.max(1, Math.min(40, Math.floor(bins || Math.ceil(Math.sqrt(total))))),
      width = (max - min) / n;
    const data = Array.from({ length: n }, (_, i) => ({
      low: min + width * i,
      high: i === n - 1 ? max : min + width * (i + 1),
      count: 0
    }));
    for (const r of rows) {
      const v = r[metric];
      if (!Number.isFinite(v)) continue;
      const i = width ? Math.min(n - 1, Math.floor((v - min) / width)) : 0,
        bin = data[i];
      if (!bin.count || v < bin.first) {
        bin.sample = r.sample;
        bin.first = v;
      }
      bin.count++;
    }
    let sum = 0;
    for (const b of data) {
      sum += b.count;
      b.fraction = sum / total;
    }
    return data;
  }
  function combineStatements(rows, group = 'rule') {
    const lines = new Map(),
      t = { initial: 0, income: 0, expense: 0, internal: 0, lost: 0, reset: 0, final: 0, count: 0 };
    for (const r of rows) {
      if (!r.statement || !r.valid) continue;
      const a = r.statement;
      E.check(!t.count || t.resourceId === a.resourceId, '请分别统计不同资源');
      t.unit = a.unit;
      t.resourceId = a.resourceId;
      t.count++;
      for (const key of ['initial', 'income', 'expense', 'internal', 'lost', 'reset', 'final'])
        t[key] = E.clean(t[key] + a[key]);
      for (const l of a.lines) {
        const key = JSON.stringify([
          l.kind,
          group === 'phase' ? l.phase : group === 'stock' ? [l.from, l.to] : l.ruleId || l.name
        ]);
        if (!lines.has(key))
          lines.set(key, {
            ...l,
            name: group === 'phase' ? l.phase || '未分阶段' : l.name,
            sample: r.sample,
            amount: 0
          });
        const record = lines.get(key);
        record.amount = E.clean(record.amount + l.amount);
      }
    }
    t.lines = [...lines.values()];
    return t;
  }
  Object.assign(E, { cohorts, filterExperiments, histogram, combineStatements });
})();
