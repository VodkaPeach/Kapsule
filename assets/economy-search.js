'use strict';
(() => {
  const E = window.EC,
    { check, clean, axisKey, targetOf, identifier } = E;
  const tag = (a) => (a.definitionId ? 'def:' + a.definitionId : a.bindingId ? 'attr:' + a.bindingId : null);
  function axisContext(sc, c, row, pin) {
    const key = axisKey(row),
      field = row.field || 'value',
      ref = tag(row);
    const entity = sc.m[E.targets[key]].get(row[key]);
    let base;
    if (ref) base = c.resolve(ref).value;
    else if (key === 'cellId') base = c.grid().read(entity.rowId, entity.columnId).value;
    else if (key === 'stockId') {
      check(entity.modelId === sc.model?.id, '库存参数与推演模型不一致');
      base = c.number(entity[field], field === 'price' ? undefined : sc.stockUnit(entity));
    } else base = entity[field];
    const name = E.axisName(sc.m, row);
    check(Number.isFinite(base), '请先核对 ' + name + ' 的当前值');
    const locked = !!(pin?.locked || row.locked);
    const list = locked ? [base] : row.values != null ? E.valueList(row.values) : null;
    const size = list
      ? list.length
      : row.step
        ? Math.floor((row.upper - row.lower) / row.step + 1e-9) + 1
        : null;
    check(size == null || (Number.isSafeInteger(size) && size > 0), '参数范围过大，请缩小区间');
    const at = (index) => (list ? list[index] : clean(row.lower + row.step * index));
    const pick = (u) => (size ? at(Math.floor(size * u)) : clean(row.lower + u * (row.upper - row.lower)));
    let original = list ? list.indexOf(base) : row.step ? Math.round((base - row.lower) / row.step) : -1;
    if (original < 0 || original >= size || at(original) !== base) original = -1;
    return {
      row,
      key,
      ref,
      field,
      base,
      name,
      unit: ref ? sc.entry(ref).unit : '',
      locked,
      pin,
      size,
      original,
      at,
      pick
    };
  }
  function prepareStudy(s, id) {
    const m = E.byId(s),
      study = m.ecStudies.get(id);
    check(study, '请先选择参数实验');
    const batch = m.ecBatches.get(study.batchId),
      scenario = m.ecScenarios.get(batch?.scenarioId);
    const planId = study.planId ?? batch?.planId ?? scenario?.planId;
    const sc = E.scene(s, scenario?.targetModelId, planId, true),
      c = E.context(sc);
    const owned = (k) => s.economy[k].filter((r) => r.studyId === id);
    const pins = s.economy.ecPins.filter((a) => a.planId === planId);
    const axes = owned('ecAxes').map((r) =>
      axisContext(
        sc,
        c,
        r,
        pins.find((p) => identifier(p) === identifier(targetOf(r)))
      )
    );
    const goals = owned('ecGoals');
    check(axes.length, '请先添加要遍历的参数');
    check(goals.length, '请先选择调优目标');
    let space = 1;
    for (const a of axes) {
      if (a.size == null || !Number.isSafeInteger(space * a.size)) {
        space = null;
        break;
      }
      space *= a.size;
    }
    if (study.mode === 'single') space = 1 + axes.reduce((n, a) => n + a.size - Number(a.original >= 0), 0);
    const draws = study.mode === 'sample';
    const runs = draws ? study.limit : Math.min(study.limit ?? E.studyLimits.runs, space ?? Infinity);
    const experiments = batch?.runs ?? 0;
    const spec = {
      studyId: id,
      name: study.name,
      runs,
      budgetTime: study.budgetTime,
      budgetMB: study.budgetMB
    };
    const preview = {
      ...spec,
      space,
      draws,
      experiments: experiments * spec.runs,
      maxRounds: (batch?.rounds ?? scenario?.rounds ?? 1) * experiments * spec.runs
    };
    return { s, study, batch, scenario, planId, sc, axes, goals, spec, preview };
  }
  function combination(ctx, index) {
    const { study, axes, preview } = ctx;
    check(Number.isSafeInteger(index) && index >= 0 && index < preview.runs, '组合序号已超出搜索范围');
    if (study.mode === 'sample' || preview.space == null) {
      const rng = window.LD.random(JSON.stringify(['study', study.seed ?? '1', index + 1]));
      return axes.map((a) => a.pick(rng()));
    }
    if (study.mode === 'single') {
      const base = axes.map((a) => a.base);
      if (!index) return base;
      index--;
      for (const [i, a] of axes.entries()) {
        const n = a.size - Number(a.original >= 0);
        if (index < n) {
          base[i] = a.at(index + Number(a.original >= 0 && index >= a.original));
          break;
        }
        index -= n;
      }
      return base;
    }
    if (study.mode === 'solve' && preview.runs < preview.space)
      index =
        preview.runs === 1
          ? Math.floor(preview.space / 2)
          : Math.round((index / (preview.runs - 1)) * (preview.space - 1));
    const values = [];
    for (let i = ctx.axes.length - 1; i >= 0; i--) {
      const a = ctx.axes[i];
      values[i] = a.at(index % a.size);
      index = Math.floor(index / a.size);
    }
    return values;
  }
  function assignStudyValues(s, planId, ctx, values, next) {
    check(values.length === ctx.axes.length, '参数个数不匹配');
    for (const [i, a] of ctx.axes.entries()) {
      const value = values[i];
      check(Number.isFinite(value), '请填写有效数值');
      if (a.locked) {
        check(value === a.base, '请保留锁定参数的当前值');
        continue;
      }
      if (a.pin) E.tune(s, { ...a.pin, planId }, value, next);
      else E.adjust(s, planId, { ...targetOf(a.row), value }, next);
    }
  }
  function withValues(ctx, values) {
    // Share read-only rows. Plan writes replace individual adjustments, never the original definitions.
    const d = ctx.s.economy;
    const s = { ...ctx.s, economy: { ...d, ecPlans: [...d.ecPlans], ecAdjustments: [...d.ecAdjustments] } };
    let sequence = 0;
    const next = () => {
      let id;
      do {
        id = 'trial-' + ctx.study.id + '-' + sequence++;
      } while (ctx.sc.m.ecAdjustments.has(id) || ctx.sc.m.ecPlans.has(id));
      return id;
    };
    const planId = ctx.planId || next();
    if (!ctx.planId) s.economy.ecPlans.push({ id: planId, name: '本次试算' });
    assignStudyValues(s, planId, ctx, values, next);
    const sc = E.scene(s, ctx.sc.model?.id, planId, true),
      c = E.context(sc);
    for (const [i, a] of ctx.axes.entries())
      if (a.ref) {
        const x = c.resolve(a.ref).value;
        check(x === values[i], a.name + ' 在联动或取整后变为 ' + x + '，与候选值不符');
      }
    return { s, sc, c, planId, batch: ctx.batch && { ...ctx.batch, planId, store: 'summary' } };
  }
  function studyPreview(s, id) {
    return prepareStudy(s, id).preview;
  }
  Object.assign(E, { prepareStudy, studyPreview, combination, withValues, assignStudyValues });
})();
