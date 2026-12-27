'use strict';
(() => {
  const P = window.PG;
  // Only describe the rules needed to read or evaluate this selection. Never serialize a
  // project, an exchange baseline, or an archived walk inside a public document.
  const growth = 'upgrade owner maxLevel retention stack',
    binding = 'curveId unit parameters overrides',
    precision = 'unit precision display round min max',
    fact = 'kind amount key value subjectId targetId capsuleId operation retention scope';
  const fields = {
    growthGraphs: 'name retention',
    growthItems: 'name graphId capsuleId zoneId limitIds ruleId required manual ' + growth,
    growthPaths: 'name itemId mode purpose at',
    growthConditions: 'pathId parentId kind amount targetId capsuleId operator compare value high key at',
    growthCosts: 'pathId capsuleId amount at ' + binding,
    growthEffects:
      'itemId kind capsuleId targetId key amount value duration statOp priority stack policy retention requirePathId at ' +
      binding,
    growthLimits: 'name graphId max',
    growthZones: 'name graphId',
    growthCurves:
      'name kind start count base step rate exponent params overrides interpolation formula values points segments ' +
      precision,
    growthTracks:
      'name owner start max mode xpName amount continuous overflow rate overflowId retention ' + binding,
    growthRewards: 'trackId capsuleId at amount ' + binding,
    growthShared: 'name ' + growth,
    growthTiers: 'itemId level breakpoint custom',
    growthStats: 'name base capsuleId attrKey order ' + precision,
    growthOutcomes: 'name',
    growthRetentions: 'capsuleId kind retention',
    growthSettlements: 'outcome source target targetId capsuleId mode amount effectId',
    growthRespecs: 'name gate depend refund amount fee capsuleId requirePathId',
    growthRefunds: 'respecId refund amount capsuleId',
    growthResets: 'name scope targetId keepIds amount requirePathId convertId effectId'
  };
  const play = {
    growthSubjects: 'name kind capsuleId',
    growthProfiles: 'name actorId objectId startRun members',
    growthSeeds: 'profileId ' + fact,
    growthPlans: 'name profileId',
    growthSteps: 'planId ruleId pathId profileId outcome ' + fact
  };
  const scalar = (v) => ['string', 'number', 'boolean'].includes(typeof v);
  const scalars = (r, keys) =>
    Object.fromEntries(
      keys
        .split(' ')
        .filter((k) => Object.hasOwn(r, k) && scalar(r[k]))
        .map((k) => [k, r[k]])
    );
  const numeric = (v) => Object.fromEntries(Object.entries(v).filter(([, n]) => Number.isFinite(n)));
  function record(r, keys, notes) {
    const out = scalars(r, 'id ' + keys + (notes ? ' notes description' : ''));
    for (const field of ['pending', 'pendingGate'])
      if (r[field]) out[field] = scalars(r[field], 'source name key');
    for (const k of keys.split(' ')) {
      const v = r[k];
      if (!v || typeof v !== 'object') continue;
      if (k === 'parameters') {
        out[k] = scalars(v, 'base step rate exponent');
        if (v.params) out[k].params = numeric(v.params);
      } else if (k === 'params' || k === 'overrides') out[k] = numeric(v);
      else if (k === 'segments')
        out[k] = v.map((row) => scalars(row, 'from to kind formula base step rate exponent'));
      else if (k === 'points') out[k] = v.map((row) => scalars(row, 'level value'));
      else if (Array.isArray(v)) out[k] = v.filter(scalar);
    }
    return out;
  }
  function attrs(item, keys) {
    // Resource labels take the first unit row. Only formulas and stat bindings
    // resolve attributes by name, with the same last-row lookup as baseAttributes.
    const byKey = new Map(item.attrs.map((v) => [v.key, v])),
      unit = P.unitAttribute(item),
      fields = 'key type value unit',
      isNumber = (v) => ['integer', 'decimal', 'quantity', 'formula'].includes(v?.type),
      list = [];
    if (unit) {
      const labelOnly = isNumber(unit) && byKey.get(unit.key) !== unit;
      list.push(scalars(unit, labelOnly ? 'key value' : fields));
    }
    for (const k of keys) {
      const attr = byKey.get(k);
      if (!isNumber(attr)) continue;
      if (attr !== unit) list.push(scalars(attr, fields));
      if (attr.type === 'formula') for (const dependency of P.attributeKeys(attr.value)) keys.add(dependency);
    }
    return list;
  }
  const complete = (k, r, allowed) => {
    const t = P.target(k, r);
    return (
      (!t || !r[t[0]] || allowed(t[1], r[t[0]])) &&
      P.walkRefs(k, r).every((ref) => allowed(ref.kind, ref.key))
    );
  };
  // In a partial package, a scenario either fits in full or stays out. Skipping an
  // incompatible step would silently change its costs or the result of a settlement.
  function scenarios(a, rows, walk, notices) {
    const ids = Object.fromEntries(
      [...P.collections, 'items'].map((k) => [k, new Set(rows[k].map((v) => v.id))])
    );
    const include = (k, r) => {
      if (!ids[k].has(r.id)) {
        rows[k].push(r);
        ids[k].add(r.id);
      }
    };
    const needed = (k, id) => ids[k]?.has(id);
    const subject = (k, id) => (k === 'growthSubjects' ? a[k].has(id) : needed(k, id));
    const fit = (k, r) => complete(k, r, (kind, id) => kind === 'growthOutcomes' || subject(kind, id));
    const omitted = new Set();
    for (const k of ['growthRetentions', 'growthSettlements', 'growthRespecs', 'growthResets']) {
      for (const r of a.d[k]) {
        if (!fit(k, r) || (k === 'growthRespecs' && a.refunds(r.id).some((v) => !fit('growthRefunds', v)))) {
          if (k === 'growthSettlements') {
            const t = P.target(k, r);
            if (!t || !r[t[0]] || subject(t[1], r[t[0]]))
              omitted.add(t ? a.caption(t[1], r[t[0]]) || r.pending?.name : '全部进度');
          }
          continue;
        }
        include(k, r);
        if (k === 'growthRespecs') for (const v of a.refunds(r.id)) include('growthRefunds', v);
        if (a.growthOutcomes.has(r.outcome)) include('growthOutcomes', a.growthOutcomes.get(r.outcome));
      }
    }
    for (const name of omitted)
      notices.push((name || '当前进度') + '的结算需要范围外的成长效果。请扩大交付范围后再走查。');
    for (const r of rows.growthResets)
      if (P.target('growthResets', r)?.[1] === 'growthSubjects' && a.growthSubjects.has(r.targetId))
        include('growthSubjects', a.growthSubjects.get(r.targetId));
    if (!walk) return !omitted.size;
    for (const r of a.d.growthProfiles) {
      const seeds = a.seeds(r.id);
      if (
        !complete('growthProfiles', r, subject) ||
        !seeds.every((row) => complete('growthSeeds', row, subject))
      )
        continue;
      include('growthProfiles', r);
      for (const row of seeds) include('growthSeeds', row);
    }
    for (const plan of a.d.growthPlans) {
      const steps = a.steps(plan.id);
      if (
        !complete('growthPlans', plan, needed) ||
        !steps.every((row) => complete('growthSteps', row, subject))
      )
        continue;
      include('growthPlans', plan);
      for (const step of steps) include('growthSteps', step);
    }
    for (const k of ['growthProfiles', 'growthSeeds', 'growthSteps', 'growthResets'])
      for (const r of rows[k]) {
        const need = (key) => {
          if (a.growthSubjects.has(key)) include('growthSubjects', a.growthSubjects.get(key));
        };
        if (P.target(k, r)?.[1] === 'growthSubjects') need(r.targetId);
        for (const ref of P.walkRefs(k, r)) if (ref.kind === 'growthSubjects') need(ref.key);
      }
    return !omitted.size;
  }
  function deliverySlice(s, raw = {}) {
    const opt = P.deliveryOptions(s, raw),
      engine = opt.format === 'engine',
      notes = !engine && opt.includeNotes,
      range = opt.scope === 'growthRange';
    const full = P.index(s),
      notices = [];
    const cases = opt.scope === 'all';
    const focus = cases ? null : P.focusFor(full, opt.scope, opt.ids, opt);
    const X = window.WorkspaceIO;
    const rows = cases
      ? { ...s.progression, items: s.items }
      : P.exportScope(X.rows(s), opt.scope, opt.ids, {
          rangeKind: opt.rangeKind,
          from: opt.from,
          to: opt.to
        });
    const showCosts = engine || opt.costs,
      showEffects = engine || opt.effects,
      canWalk = !engine && showCosts && showEffects && !range && opt.scope !== 'growthCurves';
    const plans = canWalk && (opt.checks || opt.report || opt.format === 'html');
    const completeScope =
      cases || range || opt.scope === 'growthCurves' || scenarios(full, rows, plans, notices);
    const allFields = { ...fields, ...(plans ? play : {}) };
    if (engine) {
      const targets = new Set(
        rows.growthResets
          .filter((r) => P.target('growthResets', r)?.[1] === 'growthSubjects')
          .map((r) => r.targetId)
      );
      rows.growthSubjects = rows.growthSubjects.filter((r) => targets.has(r.id));
      allFields.growthSubjects = play.growthSubjects;
    }
    if (!showCosts) delete allFields.growthCosts;
    if (!showEffects) {
      delete allFields.growthEffects;
      delete allFields.growthRewards;
    }
    const data = P.empty(),
      missing = [];
    for (const [k, keys] of Object.entries(allFields)) {
      data[k] = rows[k].map((r) => {
        const v = record(r, keys, notes);
        if (k === 'growthCurves' && r.markers && !engine) {
          v.markers = Object.fromEntries(
            Object.entries(r.markers).map(([level, name]) => [level, notes ? name : true])
          );
        }
        for (const ref of [v.pending, v.pendingGate])
          if (ref) missing.push(ref.name + ' · ' + ref.source + ' / ' + ref.key);
        return v;
      });
    }
    if (!showCosts || !showEffects) {
      const visible = new Set(P.bindings.flatMap((k) => data[k].map((r) => r.curveId)));
      const used = new Set(P.bindings.flatMap((k) => rows[k].map((r) => r.curveId)));
      data.growthCurves = data.growthCurves.filter(
        (r) => !used.has(r.id) || visible.has(r.id) || focus?.growthCurves?.includes(r.id)
      );
      for (const k of [
        'growthSettlements',
        'growthRespecs',
        'growthResets',
        'growthRefunds',
        'growthRetentions'
      ])
        data[k] = [];
      notices.push('部分成本或效果已隐藏，未提供走查、结算和验证结果。');
    } else if (range) notices.push('只交付所选等级。完整走查需要区间外的规则。');
    if (missing.length) notices.push(...[...new Set(missing)].map((v) => '待解析 · ' + v));
    const refs = new Map(),
      capsules = new Set();
    const attrKeys = P.group(data.growthStats, 'capsuleId');
    for (const k of Object.keys(allFields))
      for (const row of data[k]) {
        const t = P.target(k, row);
        if (!t || !row[t[0]]) continue;
        const key = row[t[0]],
          kind = t[1];
        if (kind === 'items') capsules.add(key);
        else if (kind === 'levels' || kind === 'objects')
          refs.set(kind + ':' + key, { kind, id: key, name: full.caption(kind, key) });
      }
    data.items = [...capsules].map((id) => {
      const item = full.items.get(id);
      P.check(item, '找不到交付引用的胶囊 ' + id);
      const keys = new Set(
        attrKeys(id)
          .map((r) => r.attrKey || r.name)
          .filter(Boolean)
      );
      const row = { id, title: item.title, attrs: attrs(item, keys) };
      if (engine && item.engineRefs?.length)
        row.engineRefs = item.engineRefs.map((x) => scalars(x, 'engine key'));
      return row;
    });
    data.levels = [...refs.values()].filter((r) => r.kind === 'levels');
    data.objects = [...refs.values()]
      .filter((r) => r.kind === 'objects')
      .map((r) => ({ ...r, kind: 'area' }));
    const a = P.index(data);
    if (!cases && data.growthLimits.some((r) => a.members(r.id).length !== full.members(r.id).length))
      notices.push('互斥组还有未选中的成员，只核对交付范围内的选择。');
    const ids = new Set(opt.ids);
    const limited = (k, id) => range && opt.rangeKind === k && ids.has(id);
    const summaries =
      opt.report && canWalk && cases ? s.progression.growthRuns.map((r) => P.runSummary(full, r)) : [];
    return {
      opt,
      focus,
      data,
      a,
      notices,
      limited,
      summaries,
      walk: plans && completeScope,
      checks: opt.checks && canWalk && completeScope
    };
  }
  // Infinity is a rule, never a number we should feed to a loop or a JSON encoder.
  function windowOf(pkg, k, r) {
    let first = 1,
      last = Infinity;
    if (k === 'growthItems') last = P.ceiling(P.config(pkg.a, r));
    else if (k === 'growthTracks') {
      first = r.start + 1;
      last = r.max || Infinity;
    } else if (k === 'growthCurves') {
      first = r.start;
      last = r.start + r.count - 1;
    }
    const partial = pkg.limited(k, r.id);
    if (partial) {
      first = Math.max(first, pkg.opt.from);
      last = Math.min(last, pkg.opt.to);
    } else if (!Number.isFinite(last)) last = pkg.opt.to;
    P.check(Number.isSafeInteger(first) && Number.isSafeInteger(last), '等级超过安全整数范围');
    if (partial) P.check(first <= last, r.name + ' 与所选等级没有交集，请调整区间');
    return { first, last };
  }
  function indexes(first, last) {
    P.check(last - first < 10000, '一次最多展开 10000 级，请缩小等级区间或保留公式');
    return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => first + i);
  }
  Object.assign(P, {
    deliverySlice,
    deliveryWindow: windowOf,
    deliveryIndices: indexes,
    engineKinds: Object.keys(fields)
  });
})();
