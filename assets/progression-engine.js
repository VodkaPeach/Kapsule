'use strict';
(() => {
  const P = window.PG;
  function bindingOwner(a, k, r) {
    if (k === 'growthTracks' || k === 'growthRewards')
      return ['growthTracks', k === 'growthTracks' ? r : a.growthTracks.get(r.trackId)];
    return ['growthItems', a.owner(k, r)];
  }
  function curveWindow(pkg, curve) {
    const range = P.deliveryWindow(pkg, 'growthCurves', curve);
    if (pkg.opt.scope !== 'growthRange' || pkg.opt.rangeKind === 'growthCurves') return range;
    // count limits the library preview. A formula may be used well beyond it.
    // For a level handoff, use the actual intersection with each selected owner.
    let first = Infinity,
      last = -Infinity;
    for (const { k, r } of pkg.a.curveUsers(curve.id)) {
      const [kind, owner] = bindingOwner(pkg.a, k, r);
      if (!pkg.limited(kind, owner.id)) return range;
      const span = P.deliveryWindow(pkg, kind, owner);
      if (r.at && (r.at < span.first || r.at > span.last)) continue;
      first = Math.min(first, r.at || span.first);
      last = Math.max(last, r.at || span.last);
    }
    return first <= last ? { first, last } : range;
  }
  // Bindings can override coefficients, individual levels, or even an entire path.
  // Compute their own resulting values independently of the library curve.
  function present(a, k, r, n, level) {
    if (r.at && r.at !== level) return false;
    if (k === 'growthTracks' || k === 'growthRewards') return true;
    const view = P.atLevel(a, n.id, level, { design: true });
    if (k === 'growthEffects') return view.effects(n.id).includes(r);
    return view.paths(n.id).some((p) => p.id === r.pathId) && view.costs(r.pathId).includes(r);
  }
  function growthEngine(s, raw = {}) {
    const pkg = P.deliverySlice(s, { ...raw, format: 'engine' }),
      { data, a, opt, focus, notices } = pkg;
    const expand = opt.values === 'levels',
      range = opt.scope === 'growthRange';
    const result = {
      type: 'kapsule-progression-engine',
      version: 1,
      name: opt.name,
      values: opt.values,
      scope: {
        kind: opt.scope,
        ...(focus ? { focus } : {}),
        ...(range ? { from: opt.from, to: opt.to } : {})
      },
      items: data.items,
      areaRefs: data.objects,
      levelRefs: data.levels,
      warnings: [...notices]
    };
    let count = 0;
    const levels = ({ first, last }) => {
      count += Math.max(last - first + 1, 0);
      P.check(count <= 500000, '本次展开超过 50 万个数值，请缩小范围或保留公式');
      return P.deliveryIndices(first, last);
    };
    for (const k of [...P.engineKinds, 'growthSubjects']) {
      if (k === 'growthZones') continue;
      result[k] = data[k].map((r) => {
        if (k === 'growthItems') {
          const { zoneId, ...rule } = r;
          if (pkg.limited(k, r.id)) P.deliveryWindow(pkg, k, r);
          return rule;
        }
        if (k === 'growthCurves') {
          const span = curveWindow(pkg, r);
          if (!expand) return r;
          const values = levels(span).map((level) => P.curvePoint(r, level).value);
          return {
            id: r.id,
            name: r.name,
            unit: r.unit,
            kind: 'table',
            start: span.first,
            count: values.length,
            values
          };
        }
        if (k === 'growthTracks' && pkg.limited(k, r.id)) P.deliveryWindow(pkg, k, r);
        if (!expand || !P.bindings.includes(k) || (!r.curveId && !r.overrides)) return r;
        const [kind, owner] = bindingOwner(a, k, r);
        const span = P.deliveryWindow(pkg, kind, owner);
        const unbounded =
          kind === 'growthTracks' ? !owner.max : !Number.isFinite(P.ceiling(P.config(a, owner)));
        if (unbounded && !pkg.limited(kind, owner.id)) {
          P.check(span.last >= span.first, owner.name + ' · 请提高无限等级的展开上限');
          result.warnings.push(owner.name + ' · 无限等级只展开到 ' + span.last + ' 级。');
        }
        const { overrides, parameters, ...row } = r;
        row.levelValues = {};
        for (const level of levels(span)) {
          if (!present(a, k, r, owner, level)) continue;
          if (k === 'growthTracks') row.levelValues[level] = P.nextExperience(a, r, level);
          else {
            const current = P.resolved(a, r, level);
            row.levelValues[level] = current.kind === 'stat' ? current.value : current.amount;
          }
        }
        return row;
      });
    }
    result.warnings = [...new Set(result.warnings)];
    return result;
  }
  Object.assign(P, { growthEngine, deliveryCurveWindow: curveWindow });
})();
