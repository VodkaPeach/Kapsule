'use strict';
(() => {
  const E = window.EC,
    { check, token } = E;
  // Use the exchange selection for every format. Calculations see the same rows as the recipient.
  function deliveryContext(s, settings, design) {
    const opt = E.deliveryOptions(s, settings);
    const file = design || E.deliveryDesign(s, opt);
    check(!file.ecScope?.external.length, '选区缺少依赖。请随附计算所需的内容，或用工作区 JSON 保留外部引用');
    const economy = E.empty();
    for (const k of E.publicKinds) economy[k] = file[k];
    const ids = new Set(file.items.map((r) => r.id));
    const items = s.items.filter((r) => ids.has(r.id));
    const project = {
      items,
      economy,
      levelDesign: s.levelDesign,
      behavior: s.behavior,
      meta: { title: opt.name }
    };
    const m = E.validate(project);
    for (const [field, k] of Object.entries(E.deliveryFields))
      if (k !== 'ecBatches' && opt[field])
        check(m[k].has(opt[field]), E.labels[k] + '不在交付范围内，请重新选择');
    const sc = E.scene(project, opt.modelIdForReport, opt.planIdForReport, true);
    return { opt, file, project, d: economy, m, sc, context: E.context(sc) };
  }
  function publicDesign(row, notes = false) {
    const copy = structuredClone(row);
    if (!notes) for (const key of E.privateFields) delete copy[key];
    return copy;
  }
  function engineCapsules(ctx) {
    const { project, d, opt } = ctx,
      engine = opt.engine.trim(),
      attrs = new Set(d.ecBindings.map((b) => token(b.capsuleId, b.key)));
    return project.items.map((item) => ({
      id: item.id,
      name: item.title,
      ...(engine
        ? { resource: window.LD.engineKey(item, engine) || null }
        : { resources: structuredClone(item.engineRefs || []) }),
      attributes: (item.attrs || [])
        .filter((a) => attrs.has(token(item.id, a.key)))
        .map(({ key, type, value }) => ({ key, type, value })),
      ...(opt.includeNotes && item.notes ? { notes: item.notes } : {})
    }));
  }
  function runtimeValues(ctx) {
    const { sc } = ctx,
      d = sc.d,
      affected = new Map();
    const dynamic = new Map();
    const add = (k, r, why) => {
      const key = token(k, r.id);
      if (!dynamic.has(key))
        dynamic.set(key, { kind: k, id: r.id, name: E.display(sc.m, k, r), reason: why });
    };
    const read = (k, id, n, r) => {
      const key = token(k, id);
      if (!affected.has(key)) affected.set(key, []);
      affected.get(key).push([n, r]);
    };
    for (const k of [
      'ecDefinitions',
      'ecBindings',
      'ecSubjects',
      'ecCurves',
      'ecPoints',
      'ecColumns',
      'ecCells',
      'ecQueries',
      'ecOverrides'
    ]) {
      for (const r of d[k]) {
        if (r.role === 'variable') add(k, r, '运行中可能被赋值，仅保留初值');
        if (r.objectId) add(k, r, '依赖关卡实例');
        if (k === 'ecSubjects') add(k, r, '取值对象随情境改变');
        for (const [kind, id] of E.refs(k, r, d)) {
          if (kind === 'ecStocks') add(k, r, '依赖当前库存');
          else if (kind !== 'ecTables' && kind !== 'ecRows') read(kind, id, k, r);
        }
        if (k === 'ecCells') read(k, r.id, 'ecColumns', sc.m.ecColumns.get(r.columnId));
        if (k === 'ecPoints') read(k, r.id, 'ecCurves', sc.m.ecCurves.get(r.curveId));
      }
    }
    for (const b of d.ecBindings)
      if (b.objectId)
        for (const c of d.ecColumns)
          if (c.definitionId === b.definitionId) read('ecBindings', b.id, 'ecColumns', c);
    for (const [key] of dynamic) for (const [k, r] of affected.get(key) || []) add(k, r, '读取了运行时数据');
    const reasons = {
      ecStocks: '余额随收支变化，库存初值另列',
      ecRules: '按触发条件和执行顺序结算',
      ecDrops: '运行时抽取',
      ecRewards: '按抽取结果发放',
      ecRecipes: '开工时核对投入、产出和容量',
      ecOffers: '按实际数量与商店限制成交',
      ecEndings: '按实际撤离结果结算',
      ecDisposals: '按实际持有量处理',
      ecStrategies: '由运行状态决定选择',
      ecInputs: '按样本取值',
      ecRoutes: '依赖外部走查输入'
    };
    for (const [k, why] of Object.entries(reasons)) for (const r of d[k]) add(k, r, why);
    return dynamic;
  }
  function staticValues(ctx, dynamic, unverified) {
    const { sc, context: c, opt } = ctx,
      d = sc.d,
      grid = c.grid();
    const out = { definitions: [], bindings: [], tables: [], curves: [], stocks: [] };
    const skip = (k, r) => dynamic.has(token(k, r.id));
    const attempt = (k, r, fn) => {
      try {
        fn();
      } catch (e) {
        unverified.push({ kind: k, id: r.id, name: E.display(sc.m, k, r), reason: e.message });
      }
    };
    for (const [k, list] of [
      ['ecDefinitions', out.definitions],
      ['ecBindings', out.bindings]
    ])
      for (const r of d[k]) {
        if (skip(k, r)) continue;
        attempt(k, r, () => {
          const { name, value, unit } = c.resolve(E.keyOf(k, r.id));
          const def = k === 'ecDefinitions' ? r : sc.m.ecDefinitions.get(r.definitionId);
          list.push({ id: r.id, name, value, unit, type: def.type || 'number' });
        });
      }
    for (const r of d.ecCurves)
      if (!skip('ecCurves', r))
        attempt('ecCurves', r, () => {
          const data = c.curve().series(r.id, opt.segments);
          if (data.samples.some((p) => p.error)) throw Error(data.samples.find((p) => p.error).error);
          out.curves.push({
            id: r.id,
            name: r.name,
            inputUnit: r.inputUnit || '',
            unit: r.unit || '',
            ...data
          });
        });
    for (const t of d.ecTables) {
      const columns = grid.columns.get(t.id) || [],
        rows = [];
      for (const row of grid.rows.get(t.id) || []) {
        const values = columns.map((col) => {
          if (skip('ecColumns', col)) return null;
          const cell = grid.safe(row.id, col.id);
          if (cell.error) {
            unverified.push({
              kind: 'ecRows',
              id: row.id,
              columnId: col.id,
              name: t.name + ' · ' + (row.name || row.order) + ' · ' + col.name,
              reason: cell.error
            });
            return null;
          }
          return cell.value ?? null;
        });
        rows.push({ id: row.id, values });
      }
      out.tables.push({
        id: t.id,
        name: t.name,
        columns: columns.map((r) => ({
          id: r.id,
          name: r.name,
          unit: E.unitName(E.definition(sc.m, r)),
          dynamic: skip('ecColumns', r)
        })),
        rows
      });
    }
    for (const model of d.ecModels) {
      const scene = E.scene(sc.s, model.id),
        reader = E.context(scene);
      for (const r of scene.stocks)
        attempt('ecStocks', r, () => {
          if (E.refs('ecStocks', { initial: r.initial }, d).some(([k, id]) => dynamic.has(token(k, id))))
            return;
          const initial = E.checkCount(scene, r, reader.resolve('stock:' + r.id).value);
          out.stocks.push({ modelId: model.id, id: r.id, name: r.name, unit: scene.stockUnit(r), initial });
        });
    }
    return out;
  }
  function engineDelivery(s, settings = {}, design) {
    const ctx = deliveryContext(s, settings, design),
      { d, file, opt } = ctx;
    const engine = opt.engine.trim(),
      capsules = engineCapsules(ctx),
      config = {},
      unverified = [];
    for (const kind of E.publicKinds) {
      if (['ecNodes', 'ecZones'].includes(kind)) continue;
      config[kind] = d[kind].map((r) => publicDesign(r, opt.includeNotes));
    }
    const contexts = E.calculationInputs(ctx.sc.s, ctx.sc.d);
    for (const input of contexts) {
      const reason =
        input.blocked ||
        (input.missing
          ? '关卡实例已移除'
          : input.levelId && !(input.grid > 0 && input.meters > 0)
            ? '缺少关卡比例'
            : '');
      if (reason) unverified.push({ kind: input.k, id: input.id, name: input.name, reason });
    }
    const dynamic = runtimeValues(ctx);
    const output = {
      type: 'kapsule-economy-engine',
      version: 1,
      source: file.source,
      name: opt.name,
      engine,
      contexts,
      mode: opt.values,
      modelId: opt.modelIdForReport,
      planId: opt.planIdForReport,
      capsules,
      config,
      unmapped: capsules
        .filter((i) => (engine ? !i.resource : !i.resources.length))
        .map(({ id, name }) => ({ id, name })),
      dynamic: [...dynamic.values()],
      unverified
    };
    if (opt.values === 'sampled') output.static = staticValues(ctx, dynamic, unverified);
    if (opt.examples) output.verification = E.engineCases(ctx, output);
    return output;
  }
  Object.assign(E, {
    deliveryContext,
    publicDesign,
    engineCapsules,
    runtimeValues,
    staticValues,
    engineDelivery
  });
})();
