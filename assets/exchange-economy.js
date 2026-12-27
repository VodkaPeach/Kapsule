'use strict';
(() => {
  const X = window.WorkspaceIO,
    E = window.EC;
  const { check, token, copy, canonical } = X;
  const owned = E.collections.filter((k) => E.schema[k].refs?.modelId);
  X.selectEconomy = [...X.scopes.economy.slice(1), 'ecUnits'];
  X.economyOwners = (k, row, byId) => {
    const parent = E.parent(k, row);
    if (!parent) return [];
    if (parent[0] === 'ecOffers') return [parent[1], byId.ecOffers.get(parent[1])?.storeId].filter(Boolean);
    if (parent[0] === 'ecRows') return [byId.ecRows.get(parent[1])?.tableId].filter(Boolean);
    return [parent[1]];
  };
  E.exchangeRules = () =>
    [
      'scope 可用 ' +
        X.scopes.economy.join('、') +
        '。完整内容用 full。增量用 delta，只列变化。引用现有胶囊时，沿用当前工程的 source 和胶囊 id，可省略已有胶囊行。不要建立重复资源。禁止删除共享胶囊与分组。',
      '每行须有 id。完整行另需下列必填字段。可选字段在增量中用 unset 列表清除。库存、规则、容器、接口、区域、结算使用 modelId，配方、商店、掉落表可以跨模型复用。库存持有量与钱包收入由本地试算产生，禁止写回。',
      ...E.collections.map(
        (k) =>
          k +
          '（' +
          E.labels[k] +
          '）必填 ' +
          E.schema[k].required.join('、') +
          '。可选 ' +
          E.schema[k].optional.join('、')
      ),
      ...Object.entries(E.enums).map(
        ([field, values]) =>
          field +
          ' 可选 ' +
          Object.entries(values)
            .map(([key, v]) => key + '（' + v + '）')
            .join('、')
      ),
      '属性关联按 capsuleId 和已有的 attrs.key 取值。局部覆盖指定 definitionId 或 bindingId 二选一。字段 value 填原值，formula 只写表达式。百分比 85 表示 85%，概率 0.85 表示八成五。单位允许组合，例如 点/秒。自定义单位先声明，1 个新单位等于 factor 个 base。',
      '引用须使用稳定标识 [def:id]、[attr:id]、[stock:id]。允许四则运算、比较、条件及 min、max、floor、ceil、round，禁止脚本和循环依赖。加减须同量纲。每笔操作按 order 递增执行，先核对全部投入和容量。inputs、outputs 为 {stockId,amount} 数组。转移只允许同资源的两个库存，数量须相等。交易、转换需要投入与产出。event 用于防止重复执行。exit 失败时清空 lossIds 的正余额，成功出售填写 when 为 success。',
      'ecSubjects 用 name、bindingId 定义默认取值对象，公式用 [subject:id]。ecAssignments 的 modelId、subjectId、bindingId 改用同一定义的另一对象。suggestMin 和 suggestMax 是定义的建议范围，不作硬限制。',
      'ecTables 的 mode 为 config、attributes 或 parameters。ecColumns 使用 tableId，ecRows 使用 tableId 和业务顺序 order。仅 config 在 ecCells 保存 rowId、columnId 及 value、itemId 或 formula 之一。属性列用 definitionId，行用 capsuleId 和可选 objectId。参数行可指定 targetModelId 或 planId。ecTemplates 存 definitionIds 和持续关联的 capsuleIds。',
      '单元格公式可读 [col:id]、[prev:id]、[next:id]、[first]、[last]、[index] 和 at([col:id],[row:id])。lookup([query:id],输入) 调用 ecQueries。match 选 ' +
        Object.keys(E.matches).join('、') +
        '。区间使用 keyId 和 endId，默认左闭右开。pair、band 另填 key2Id 和第二个输入。',
      'sample([curve:id],输入) 读取 ecCurves。origin 选 points、table、formula 或只读 reference。table 绑定 tableId、xId、yId。formula 用 [x] 代表坐标。ecPoints 的 at 是输入，amount 是输出。ecAdjustments 只写相对基础的改变，用 planId、definitionId 和 field、value、beforeValue 表示参数调整。ecPins 关联滑块，不改变基础值。',
      ...E.operationGuide(),
      ...E.scenarioGuide(),
      ...E.batchGuide(),
      ...E.studyGuide(),
      'ecNodes 每行指定 stockId 或 ruleId 二选一并填写 x、y。图上展示不增加库存或执行次数。规则缺少必要配置时显式标为 draft: true，作为草稿保存。scaleLevelId 可关联当前工程的关卡比例。'
    ].join('\n');

  // The capsule chosen in the shared matcher determines the resource identity.
  const cellLookup = new WeakMap();
  X.matchEconomy = (local, k, r, mapped) => {
    if (k === 'ecCells' && r.rowId && r.columnId) {
      if (!cellLookup.has(local))
        cellLookup.set(local, new Map(local[k].map((a) => [token(a.rowId, a.columnId), a])));
      return cellLookup.get(local).get(token(mapped('ecRows', r.rowId), mapped('ecColumns', r.columnId)));
    }
    if (k === 'ecResources' && r.capsuleId)
      return local[k].find((a) => a.capsuleId === mapped('items', r.capsuleId));
    if (k === 'ecBindings' && r.capsuleId && r.key) {
      const objectId = r.objectId ? mapped('objects', r.objectId) : undefined;
      if (r.objectId && !objectId) return;
      return local[k].find(
        (a) => a.capsuleId === mapped('items', r.capsuleId) && a.key === r.key && a.objectId === objectId
      );
    }
    if (k === 'ecOverrides' && r.modelId)
      return local[k].find(
        (a) =>
          a.modelId === mapped('ecModels', r.modelId) &&
          (r.bindingId
            ? a.bindingId === mapped('ecBindings', r.bindingId)
            : r.definitionId && a.definitionId === mapped('ecDefinitions', r.definitionId))
      );
  };
  X.forkEconomy = (k, r, opt, d) =>
    d.mode === 'full' &&
    ((r.modelId && opt.matches?.[token('ecModels', r.modelId)] === '@new') ||
      (E.parent(k, r) && opt.matches?.[token(...E.parent(k, r))] === '@new') ||
      (k === 'ecPrices' &&
        opt.matches?.[token('ecStores', d.ecOffers.find((a) => a.id === r.offerId)?.storeId)] === '@new') ||
      (k === 'ecCells' &&
        opt.matches?.[token('ecTables', d.ecRows.find((a) => a.id === r.rowId)?.tableId)] === '@new') ||
      (r.capsuleId && opt.matches?.[token('items', r.capsuleId)] === '@new'));

  // Optional scene references travel as IDs only. A foreign ID alone cannot identify a local scene.
  X.translateEconomyContext = (r, ref) => {
    if (r.routeRunId) r.routeRunId = ref('runs', r.routeRunId);
    if (r.routeCaseId) r.routeCaseId = ref('cases', r.routeCaseId);
    if (r.behaviorPlanId) r.behaviorPlanId = ref('behaviorPlans', r.behaviorPlanId);
    if (r.scaleLevelId) r.scaleLevelId = ref('levels', r.scaleLevelId);
    if (r.objectId) r.objectId = ref('objects', r.objectId);
    if (r.edgeIds) r.edgeIds = r.edgeIds.map((id) => ref('edges', id));
  };
  for (const k of E.collections)
    X.adapters[k] = (c, r, prev) => {
      const full = { ...prev, ...r };
      const type = k === 'ecDefinitions' ? full.type : undefined;
      E.translate(k, r, c.ref, type);
      if (k === 'ecOverrides' && r.value && E.valueType(k, { ...prev, ...r }, c.out) === 'capsule')
        r.value = c.ref('items', r.value);
      X.translateEconomyContext(r, (kind, id) => {
        const local = c.ref.maybe(kind, id);
        if (local) return local;
        check(
          !c.m.original[kind].some((a) => a.id === id),
          '外部引用「' +
            id +
            '」与本工程已有对象标识相同，来源未匹配。请先导入关联工作区，或移除此引用后重新关联'
        );
        return id;
      });
      return r;
    };

  function exportEconomy(a, scope, ids) {
    const part = E.empty(),
      wanted = new Set(),
      all = scope === 'all',
      itemIds = new Set();
    const maps = E.byId({ items: a.items, economy: a });
    const include = (k, id) => wanted.add(token(k, id));
    if (all) for (const k of E.collections) for (const r of a[k]) include(k, r.id);
    else {
      for (const id of ids) include(scope, id);
      if (scope === 'ecModels') {
        const models = new Set(ids);
        for (const k of owned) for (const r of a[k]) if (models.has(r.modelId)) include(k, r.id);
      }
    }
    const kids = all ? null : E.contents(a);
    // A Set iterator also visits newly appended dependencies, including nested attributes.
    for (const t of wanted) {
      const [k, id] = JSON.parse(t),
        r = maps[k]?.get(id);
      if (!r) continue;
      if (!all && k !== 'ecModels') for (const [to, id] of kids.get(t) || []) include(to, id);
      if (!all && ['ecScenarios', 'ecStrategies'].includes(k))
        for (const kind of owned)
          for (const child of a[kind]) if (child.modelId === r.targetModelId) include(kind, child.id);
      if (!all && k === 'ecRules' && r.childId)
        for (const kind of owned)
          for (const child of a[kind]) if (child.modelId === r.childId) include(kind, child.id);
      if (!all && k === 'ecBins')
        for (const stock of a.ecStocks) if (stock.binId === id) include('ecStocks', stock.id);
      if (!all && k === 'ecTables' && r.mode === 'attributes') {
        const capsuleIds = new Set(a.ecRows.filter((row) => row.tableId === id).map((row) => row.capsuleId));
        const defs = new Set(a.ecColumns.filter((col) => col.tableId === id).map((col) => col.definitionId));
        for (const b of a.ecBindings)
          if (capsuleIds.has(b.capsuleId) && defs.has(b.definitionId)) include('ecBindings', b.id);
      }
      if (!all && k === 'ecTemplates' && r.capsuleIds?.length) {
        const linked = new Set(r.capsuleIds),
          defs = new Set(r.definitionIds);
        for (const b of a.ecBindings)
          if (!b.objectId && linked.has(b.capsuleId) && defs.has(b.definitionId)) include('ecBindings', b.id);
      }
      if (!all && k === 'ecRows' && r.targetModelId)
        for (const o of a.ecOverrides) if (o.modelId === r.targetModelId) include('ecOverrides', o.id);
      if (k === 'items') {
        itemIds.add(id);
        for (const attr of r.attrs || []) if (attr.type === 'capsule' && attr.value) include(k, attr.value);
      } else for (const [target, key] of E.refs(k, r, a)) include(target, key);
    }
    for (const k of E.collections) part[k] = a[k].filter((r) => wanted.has(token(k, r.id)));
    X.dependencies(part, a, itemIds, 'economy');
    return part;
  }
  X.exporters.economy = exportEconomy;

  function targetModels(c) {
    if (c.economyModels) return c.economyModels;
    const models = new Set(c.included.ecModels);
    for (const k of owned)
      for (const r of c.d[k]) {
        const id = r.modelId
          ? c.m.resolve('ecModels', r.modelId)
          : c.m.hits.get(token(k, r.id))?.local?.modelId;
        if (id) models.add(id);
      }
    return (c.economyModels = models);
  }
  // Value, formula and item are alternate representations of one cell. A conflict must
  // present one choice for the whole value, even when an update also clears the old field.
  X.economyPayload = (ctx, k, t, title, prev, incoming, unset, next, baseline, stamp, previous) => {
    if (k !== 'ecCells' && k !== 'ecAdjustments') return;
    const keys = ['value', 'formula', 'itemId'];
    if (k === 'ecCells') keys.push('original');
    const written = keys.filter((key) => Object.hasOwn(incoming, key));
    const edits = keys.filter((key) => written.includes(key) || unset.includes(key));
    if (!edits.length) return;
    if (k === 'ecAdjustments' && incoming.field !== undefined) keys.push('field');
    const fields = (r) =>
      Object.fromEntries(keys.filter((key) => Object.hasOwn(r, key)).map((key) => [key, r[key]]));
    const local = fields(prev),
      remote = fields(incoming);
    if (!written.length) {
      Object.assign(remote, local);
      for (const key of unset) delete remote[key];
    }
    if (k === 'ecAdjustments' && incoming.field !== undefined) edits.push('field');
    const missing = X.fingerprint(undefined);
    const same = canonical(local) === canonical(remote);
    const remoteChange = edits.some((key) => stamp[key] !== baseline[key]);
    if (!remoteChange) return keys;
    const localChange = keys.some((key) => (baseline[key] ?? missing) !== X.fingerprint(prev[key]));
    if (written.length) for (const key of keys) if (!Object.hasOwn(remote, key)) stamp[key] = missing;
    if (
      !same &&
      (!previous || localChange) &&
      !X.conflict(ctx, token(t, 'payload'), title + ' · 取值方式和内容', local, remote)
    )
      return keys;
    for (const key of keys) delete next[key];
    Object.assign(next, copy(remote));
    return keys;
  };
  X.economyImpact = (c, k, prev, next, users) => {
    if (
      ![
        'items',
        'ecDefinitions',
        'ecBindings',
        'ecResources',
        'ecUnits',
        'ecCurves',
        'ecColumns',
        'ecPoints',
        'ecCells',
        'ecQueries',
        'ecTables',
        'ecSubjects',
        'ecStrategies',
        'ecDecisions',
        'ecScenarios',
        'ecSteps',
        'ecInputs',
        'ecRoutes',
        'ecWatches',
        'ecBatches',
        'ecCases',
        'ecStudies',
        'ecAxes',
        'ecGoals',
        'ecRecipes',
        'ecParts',
        'ecStores',
        'ecOffers',
        'ecPrices',
        'ecDrops',
        'ecRewards',
        'ecPorts',
        'ecEndings',
        'ecDisposals'
      ].includes(k)
    )
      return;
    const data = c.m.original;
    c.ecReverse ??= E.valueUsers(data);
    const refs = E.dependents(data, k, prev.id, true, c.ecReverse);
    if (c.d.scope !== 'all' || c.d.workspace !== 'economy') {
      const outside = refs.filter(
        ([kind, r]) =>
          [
            'ecCurves',
            'ecPlans',
            'ecTables',
            'ecScenarios',
            'ecStrategies',
            'ecBatches',
            'ecCases',
            'ecStudies'
          ].includes(kind) && !c.included[kind].has(r.id)
      );
      const tableIds = new Set(
        refs
          .filter(([kind, r]) => kind === 'ecColumns' && !c.included.ecTables.has(r.tableId))
          .map(([, r]) => r.tableId)
      );
      for (const table of data.ecTables) if (tableIds.has(table.id)) outside.push(['ecTables', table]);
      for (const [kind, r] of outside) users.push(E.labels[kind] + ' · ' + r.name);
    }
    const changed = new Set(
      refs.map(([kind, a]) => (kind === 'ecModels' ? a.id : a.modelId)).filter(Boolean)
    );
    const names = data.ecModels
      .filter((a) => changed.has(a.id) && !targetModels(c).has(a.id))
      .map((a) => a.name);
    const singleTarget =
      c.d.workspace === 'economy' && !targetModels(c).size && changed.size === 1 && c.d.scope === 'all';
    if (names.length && !singleTarget) users.push('经济模型 · ' + names.join('、'));
    else if (c.d.workspace !== 'economy' && refs.length) users.push('数值定义库');
    if (k === 'items')
      for (const b of data.ecBindings) {
        if (
          b.capsuleId === prev.id &&
          (prev.attrs || []).some((a) => a.key === b.key) &&
          !(next.attrs || []).some((a) => a.key === b.key)
        )
          users.push('关联属性 · ' + b.key);
      }
  };
  X.economyConflict = (c, k, before, after) => {
    if (c.d.workspace !== 'economy' || !targetModels(c).size) return;
    const f = c.conflicts.at(-1),
      updates = [];
    if (
      k === 'ecDefinitions' &&
      [...new Set([...Object.keys(before), ...Object.keys(after)])].every(
        (key) => ['formula', 'value'].includes(key) || canonical(before[key]) === canonical(after[key])
      )
    ) {
      if (after.formula || after.value !== undefined)
        updates.push({
          definitionId: after.id,
          ...(after.formula ? { formula: after.formula } : { value: after.value })
        });
    }
    if (k === 'items') {
      for (const a of after.attrs || []) {
        const prev = before.attrs?.find((p) => p.key === a.key);
        if (!prev || prev.value === a.value) continue;
        const incoming = c.d.ecBindings.find(
          (b) => c.m.resolve('items', b.capsuleId) === after.id && b.key === a.key && !b.objectId
        );
        const bindingId = incoming
          ? c.m.resolve('ecBindings', incoming.id)
          : c.out.ecBindings.find((b) => b.capsuleId === after.id && b.key === a.key && !b.objectId)?.id;
        if (bindingId) updates.push({ bindingId, value: a.value });
      }
    }
    if (!updates.length) return;
    f.override = true;
    f.overrideLabel = '仅在导入模型覆盖数值';
    if (f.value === 'override') (c.ecLocal ??= []).push(...updates);
  };

  X.removeEconomyRows = (c, remove) => {
    if (c.d.workspace !== 'economy') return;
    const replace = c.opt.mode === 'replace' && c.d.scope === 'ecModels';
    for (const k of owned)
      for (const row of c.out[k]) {
        if (
          remove.ecModels.has(row.modelId) ||
          (replace && c.included.ecModels.has(row.modelId) && !c.included[k].has(row.id))
        )
          remove[k].add(row.id);
      }
    const scope = c.d.scope;
    E.cascade(
      c.out,
      remove,
      c.opt.mode === 'replace' && ['ecTables', 'ecCurves', 'ecPlans', 'ecScenarios'].includes(scope)
        ? { kind: scope, ids: c.included[scope], included: c.included }
        : null
    );
    for (const r of c.out.ecNodes)
      if (remove.ecStocks.has(r.stockId) || remove.ecRules.has(r.ruleId)) remove.ecNodes.add(r.id);
    for (const k of E.collections)
      for (const row of c.out[k]) {
        if (remove[k].has(row.id)) continue;
        for (const [to, id] of E.refs(k, row, c.out))
          check(
            !remove[to]?.has(id),
            E.labels[k] + '「' + (row.name || row.id) + '」仍引用待删除的' + E.labels[to] + ' · ' + id
          );
      }
  };
  X.finishEconomy = (c) => {
    const a = c.out;
    for (const item of c.m.original.items) {
      if (!c.skipped.items.has(item.id)) continue;
      check(
        !E.capsuleUsage(a, new Set([item.id])).length,
        '胶囊「' + item.title + '」仍用于数值推演，请先解除引用'
      );
    }
    for (const b of a.ecBindings) {
      const before = c.m.original.items.find((r) => r.id === b.capsuleId),
        after = a.items.find((r) => r.id === b.capsuleId);
      if (before?.attrs?.some((x) => x.key === b.key))
        check(
          after?.attrs?.some((x) => x.key === b.key),
          '数值推演仍使用属性「' + b.key + '」，请先解除关联'
        );
    }
    for (const patch of c.ecLocal || [])
      for (const modelId of targetModels(c)) {
        const existing = a.ecOverrides.find(
          (r) =>
            r.modelId === modelId && r.definitionId === patch.definitionId && r.bindingId === patch.bindingId
        );
        if (existing) {
          c.warnings.push('该模型已有局部覆盖，保留原值');
          continue;
        }
        const row = { id: X.uid(), modelId, ...copy(patch) };
        a.ecOverrides.push(row);
        c.changes.push({
          k: 'ecOverrides',
          id: row.id,
          title: '模型覆盖 · ' + a.ecModels.find((m) => m.id === modelId)?.name,
          action: '新增',
          after: row
        });
      }
  };

  // Keep recoverable calculation errors visible as drafts. Structural errors have already stopped normalization.
  X.checkEconomy = (c) => {
    const s = c.result,
      d = s.economy;
    const issues = new Set(),
      add = (msg) => issues.add(msg);
    c.economyRuns = [];
    const targets = targetModels(c);
    const models = targets.size ? d.ecModels.filter((r) => targets.has(r.id)) : d.ecModels;
    for (const model of models.length ? models : [null]) {
      const scene = E.scene(s, model?.id);
      for (const u of d.ecUnits)
        try {
          scene.unit(u.name);
        } catch (err) {
          add(err.message);
        }
      for (const [key, v] of E.inspect(scene)) {
        const { row, k } = scene.entries.get(key);
        if (
          v.error &&
          (c.included[k].has(row.id) || row.modelId === model?.id) &&
          !(k === 'ecDefinitions' && row.role === 'attribute' && row.value === undefined && !row.formula)
        )
          add(v.error);
      }
      if (!c.ecReview) {
        c.ecReview = E.auditTables(scene, 40);
        for (const issue of c.ecReview.issues) add(issue.message);
      }
      if (!model) continue;
      const run = E.simulate(scene);
      for (const issue of run.issues) add(model.name + ' · ' + issue.reason);
      c.economyRuns.push({ model, scene, run });
    }
    for (const r of d.ecModels)
      if (r.scaleLevelId && !s.levelDesign.levels.some((a) => a.id === r.scaleLevelId))
        add(r.name + ' · 未匹配关卡比例，格与米的换算需要重新关联');
    for (const r of d.ecRules)
      if (r.edgeIds?.some((id) => !s.edges.some((e) => e.id === id)))
        add(r.name + ' · 说明关系未匹配，推演不依赖这条连线');
    c.studies = [];
    const studyIds = new Set(c.included.ecStudies);
    for (const kind of ['ecAxes', 'ecGoals'])
      for (const r of d[kind]) if (c.included[kind].has(r.id)) studyIds.add(r.studyId);
    for (const q of d.ecStudies.filter((r) => studyIds.has(r.id)).slice(0, 5)) {
      try {
        c.studies.push({ q, preview: E.studyPreview(s, q.id) });
      } catch (e) {
        add(q.name + ' · ' + e.message);
      }
    }
    c.batches = [];
    const batchIds = new Set(c.included.ecBatches);
    for (const test of d.ecCases) if (c.included.ecCases.has(test.id)) batchIds.add(test.batchId);
    for (const b of d.ecBatches.filter((r) => batchIds.has(r.id)).slice(0, 5)) {
      try {
        const preview = E.batchPreview(s, b);
        for (const warning of preview.warnings) add(b.name + ' · ' + warning);
        c.batches.push({ b, preview, tests: d.ecCases.filter((a) => a.batchId === b.id).length });
      } catch (e) {
        add(b.name + ' · ' + e.message);
      }
    }
    c.trials = [];
    const requested = new Set(c.included.ecScenarios);
    for (const key of ['ecInputs', 'ecSteps', 'ecRoutes', 'ecWatches'])
      for (const row of d[key]) if (c.included[key].has(row.id)) requested.add(row.scenarioId);
    for (const q of d.ecScenarios
      .filter((a) => requested.has(a.id) || c.included.ecStrategies.has(a.strategyId))
      .slice(0, 5)) {
      try {
        const preview = E.campaign(s, q.id, {
          rounds: Math.min(q.rounds ?? 1, 30),
          limit: 2000,
          compact: true
        });
        if (E.pendingStop(preview.stop.kind)) add(q.name + ' · ' + preview.stop.reason);
        c.trials.push({ q, preview });
      } catch (e) {
        add(q.name + ' · ' + e.message);
      }
    }
    for (const message of issues) c.warnings.push('试算提示 · ' + message);
  };
  X.economyFigure = (c, esc) => {
    const out = c.economyRuns.map(({ model, scene, run }) => {
      const stockLines = scene.stocks
        .map(
          (s) =>
            '<tr><th scope="row">' +
            esc(s.name) +
            '</th><td>' +
            esc(run.initial.get(s.id) ?? '未验证') +
            '</td><td>' +
            esc(run.balances.get(s.id) ?? '未验证') +
            '</td><td>' +
            esc(scene.stockUnit(s)) +
            '</td></tr>'
        )
        .join('');
      const net = run.last.net;
      return (
        '<section class="ec-import"><h4>' +
        esc(model.name) +
        ' · 单局试算</h4>' +
        (stockLines
          ? '<table><thead><tr><th>库存</th><th>初值</th><th>结束时</th><th>单位</th></tr></thead><tbody>' +
            stockLines +
            '</tbody></table>'
          : '') +
        '<p>' +
        scene.rules.length +
        ' 条规则' +
        (net === undefined ? '' : ' · 净收益 ' + esc((net > 0 ? '+' : '') + net + ' ' + run.unit)) +
        (run.issues.length ? ' · 有 ' + run.issues.length + ' 条异常' : '') +
        '</p></section>'
      );
    });
    for (const { q, preview } of c.studies || [])
      out.push(
        '<section class="ec-import"><h4>' +
          esc(q.name) +
          ' · 参数实验</h4><p>' +
          preview.runs +
          ' 组 · 最多 ' +
          preview.experiments +
          ' 次独立实验。预览未执行搜索。</p></section>'
      );
    for (const { b, preview, tests } of c.batches || [])
      out.push(
        '<section class="ec-import"><h4>' +
          esc(b.name) +
          ' · 独立实验</h4><p>' +
          preview.runs +
          ' 次 · 最多 ' +
          preview.maxRounds +
          ' 局 · ' +
          tests +
          ' 个验证用例</p><p>合并后可手动运行，当前预览未执行批量计算。</p></section>'
      );
    for (const { q, preview: r } of c.trials || []) {
      const t = r.stats;
      out.push(
        '<section class="ec-import"><h4>' +
          esc(q.name) +
          ' · 推演预览</h4><p>' +
          r.rounds.length +
          ' 局 · 撤离成功 ' +
          t.successes +
          ' 次 · 失败 ' +
          t.failures +
          ' 次' +
          (t.wallet == null ? '' : ' · 期末余额 ' + esc(t.wallet + ' ' + t.unit)) +
          '</p><p>' +
          esc((q.rounds ?? 1) > r.planned ? '只预览前 30 局' : r.stop.reason) +
          '</p></section>'
      );
    }
    const changes = c.changes.filter(
      (r) => ['ecCells', 'ecPoints', 'ecAdjustments'].includes(r.k) && r.action !== '复用'
    );
    if (changes.length) {
      const m = E.byId(c.result);
      const text = (r) =>
        r
          ? 'at' in r
            ? r.at + ' → ' + r.amount
            : (r.formula ?? r.value ?? r.itemId ?? r.original ?? '继承')
          : '—';
      out.push(
        '<section class="ec-import"><h4>数值改动 · ' +
          changes.length +
          ' 项</h4><table><thead><tr><th>对象</th><th>原值</th><th>导入后</th></tr></thead><tbody>' +
          changes
            .slice(0, 25)
            .map(
              ({ k, before, after }) =>
                '<tr><td>' +
                esc(E.display(m, k, after || before)) +
                '</td><td>' +
                esc(text(before)) +
                '</td><td>' +
                esc(text(after)) +
                '</td></tr>'
            )
            .join('') +
          '</tbody></table>' +
          (changes.length > 25 ? '<p>显示前 25 项，完整内容见变更清单。</p>' : '') +
          '</section>'
      );
    }
    return out.join('');
  };
})();
