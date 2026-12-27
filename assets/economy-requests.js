'use strict';
(() => {
  const E = window.EC,
    { check, token } = E;
  const taskKinds = {
    tune: '求解或调整参数',
    model: '创建经济模型',
    table: '生成或修改数值表',
    formula: '设计公式与曲线',
    recipe: '生成配方或掉落',
    strategy: '设计玩家策略',
    review: '分析经济问题',
    repair: '修复异常或引用',
    tests: '生成数值验证用例',
    explain: '解读推演结果',
    custom: '自定义要求'
  };
  const privateFields = new Set([
    'notes',
    'description',
    'note',
    'memo',
    'comment',
    'summary',
    'media',
    'appearance',
    'engineRefs'
  ]);
  const listOf = (a, k) => a.filter((x) => x.k === k).map((a) => a.id);
  function taskContext(s, options) {
    const X = window.WorkspaceIO,
      m = E.byId(s),
      d = s.economy;
    const study = m.ecStudies.get(options.studyId);
    const batchId = options.batchId ?? study?.batchId;
    const roots = [...(options.read || [])];
    if (options.studyId) roots.push({ k: 'ecStudies', id: options.studyId });
    if (batchId) {
      roots.push({ k: 'ecBatches', id: batchId });
      for (const t of d.ecCases) if (t.batchId === batchId) roots.push({ k: 'ecCases', id: t.id });
    }
    const wanted = new Set();
    for (const { k, id } of roots)
      check(
        E.collections.includes(k) && m[k].has(id),
        '选定的任务资料已不存在 · ' + (E.labels[k] || k) + ' ' + id
      );
    for (const k of new Set(roots.map((a) => a.k))) {
      const part = X.exportData(s, 'economy', { scope: k, ids: listOf(roots, k) });
      for (const kind of E.collections) for (const r of part[kind]) wanted.add(token(kind, r.id));
    }
    const source = s.exchange?.source;
    check(source, '请先保存工程来源');
    const design = { type: 'kapsule-workspace', workspace: 'economy', version: 1, mode: 'full', source };
    const baseline = {},
      items = new Map();
    for (const k of E.collections) {
      const group = [];
      for (const r of d[k]) {
        const key = token(k, r.id);
        if (!wanted.has(key)) continue;
        const copy = structuredClone(r);
        for (const field of privateFields) delete copy[field];
        baseline[key] = X.baseOf(r, k);
        group.push(copy);
        for (const [to, id] of E.refs(k, r, d))
          if (to === 'items') {
            if (!items.has(id)) items.set(id, new Set());
            if (k === 'ecBindings' && r.capsuleId === id) items.get(id).add(r.key);
          }
      }
      if (group.length) design[k] = group;
    }
    if (items.size)
      design.items = [...items].map(([id, keys]) => {
        const a = m.items.get(id);
        check(a, '任务引用的胶囊不存在');
        const attrs = (a.attrs || [])
          .filter((x) => keys.has(x.key))
          .map(({ key, type, value }) => ({ key, type, value }));
        return { id, title: a.title, ...(attrs.length ? { attrs } : {}) };
      });
    return { design, baseline, batchId, inputs: calculationInputs(s, design) };
  }
  // AI requests and engine handoffs need the same numbers without the rest of the level.
  function calculationInputs(s, design) {
    const inputs = [];
    for (const q of design.ecScenarios || [])
      if (q.routeRunId || q.routeCaseId) {
        const ctx = E.prepareExperiment(s, q.id);
        const values = ctx.route?.rules?.flatMap((r) =>
          (r.levelInput || []).map((a) => ({
            ruleId: r.id,
            metric: a.metric,
            key: a.key,
            stockId: a.stockId,
            value: a.value
          }))
        );
        inputs.push({
          k: 'ecScenarios',
          id: q.id,
          name: q.name,
          seed: ctx.route?.source?.seed,
          values,
          blocked: ctx.blocked
        });
      }
    for (const model of design.ecModels || [])
      if (model.scaleLevelId) {
        const level = s.levelDesign?.levels?.find((a) => a.id === model.scaleLevelId);
        inputs.push({
          k: 'ecModels',
          id: model.id,
          name: model.name + ' · 关卡比例',
          levelId: model.scaleLevelId,
          grid: level?.grid,
          meters: level?.meters
        });
      }
    const objectsByCapsule = new Map();
    for (const r of design.ecRows || [])
      if (r.objectId) {
        if (!objectsByCapsule.has(r.capsuleId)) objectsByCapsule.set(r.capsuleId, new Set());
        objectsByCapsule.get(r.capsuleId).add(r.objectId);
      }
    for (const binding of design.ecBindings || []) {
      const objectIds = new Set(objectsByCapsule.get(binding.capsuleId));
      if (binding.objectId) objectIds.add(binding.objectId);
      for (const objectId of objectIds) {
        const o = s.levelDesign?.objects?.find((o) => o.id === objectId && o.capsuleId === binding.capsuleId);
        inputs.push({
          k: 'ecBindings',
          id: binding.id,
          name: binding.key,
          objectId,
          missing: !o,
          override: o?.attrs?.[binding.key]
        });
      }
    }
    return inputs;
  }
  function validatePolicy(design, policy) {
    const visible = new Set();
    for (const k of E.collections) for (const r of design[k] || []) visible.add(token(k, r.id));
    for (const key of ['write', 'remove', 'protect'])
      for (const { k, id, field } of policy[key]) {
        check(visible.has(token(k, id)), '修改或保护的对象应在本次资料范围内');
        if (field != null)
          check(E.schema[k].fields.includes(field) && !privateFields.has(field), '任务字段不可用 · ' + field);
      }
    for (const k of policy.add) check(E.collections.includes(k), '新增对象类型无效');
  }
  function createAITask(s, config) {
    const { kind = 'custom', brief, name, read = [], studyId, batchId } = config;
    check(Object.hasOwn(taskKinds, kind) && name?.trim() && brief?.trim(), '请填写任务名称和要求');
    const origin = {
      kind,
      name: name.trim(),
      brief: brief.trim(),
      studyId,
      batchId,
      read: structuredClone(read)
    };
    const { design, baseline, batchId: target, inputs } = taskContext(s, origin);
    const policy = structuredClone({
      write: config.write || [],
      protect: config.protect || [],
      add: config.add || [],
      remove: config.remove || []
    });
    validatePolicy(design, policy);
    const id = window.WorkspaceIO.uid();
    return {
      id,
      source: design.source,
      created: Date.now(),
      origin,
      batchId: target,
      studyId,
      design,
      inputs,
      baseline,
      policy,
      revision: 1,
      attachments: []
    };
  }
  function taskSchema(policy) {
    const info = {};
    for (const k of new Set([...policy.add, ...policy.write.map((a) => a.k)])) {
      const d = E.schema[k];
      const fields = {};
      for (const field of d.fields) {
        if (privateFields.has(field)) continue;
        fields[field] =
          d.spec?.[field] ||
          (d.refs?.[field]
            ? '@' + d.refs[field]
            : d.many?.[field]
              ? '*' + d.many[field]
              : E.enums[field]
                ? Object.keys(E.enums[field])
                : field === 'inputs' || field === 'outputs'
                  ? '[{stockId, amount}]'
                  : field === 'formula'
                    ? 'expr'
                    : field === 'value'
                      ? 'value'
                      : '');
      }
      info[k] = { name: E.labels[k], required: ['id', ...d.required], fields };
    }
    return info;
  }
  function taskMaterial(task) {
    const { origin: o, id, design, policy, revision, attachments } = task;
    const mutable = policy.add.length + policy.write.length + policy.remove.length > 0;
    const instructions = [
      '单位和标识以所给资料为准，比例指标写小数，百分比参数沿用其定义。外部试算只作说明。未提供的私有资料不应补写。',
      mutable
        ? '仅在 permissions 列出的范围内返回数值工作区增量。每行必须有 id，改动只写变化字段。默认只读。请保留 source，勿发送 baseline、权限、脚本或工程快照。'
        : '仅分析所给内容，直接返回文字。'
    ];
    if (mutable)
      instructions.push(
        '也可包装为 kapsule-economy-reply，version 为 1，taskId 与本任务 id 一致，patch 放增量，source 和 analysis 可附来源与说明。只允许结构化规则。'
      );
    if (mutable)
      instructions.push(
        'schema 的 required 是新增行必填字段。更新行只写 id 和授权字段。@ 为所指类别的 id，* 为 id 数组，expr 是数字或公式。引用用 [def:标识]、[attr:标识] 或 [stock:标识]。用 unset 数组清除可选字段，用 delete 按类别列出待删 id。'
      );
    if (mutable && o.kind === 'table')
      instructions.push(
        '外层 generate 为规则数组，每项需 kind、tableId。rows 填 prefix、count、first（默认 1），生成 prefix-序号。其余填 columnId，可选 rowIds 或 offset（从 0 开始）、count。values 附 values 数组。fill 填 formula。series 第 i 项（从 0 开始）为 (start+step*i)*growth^i*multiplier^floor(i/every)，可选 digits。每批最多 50,000 项。'
      );
    const response = mutable
      ? { type: 'kapsule-workspace', version: 1, workspace: 'economy', mode: 'delta', source: task.source }
      : undefined;
    return structuredClone({
      type: 'kapsule-economy-task',
      version: 1,
      id,
      revision,
      name: o.name,
      kind: o.kind,
      brief: o.brief,
      instructions,
      permissions: policy,
      schema: mutable ? taskSchema(policy) : undefined,
      design,
      inputs: task.inputs,
      attachments,
      response
    });
  }
  const taskSize = (task) => new Blob([JSON.stringify(taskMaterial(task), null, 2)]).size;
  const taskBasis = ({ design, inputs }) => window.WorkspaceIO.canonical([design, inputs]);
  function changedInputs(s, task, context = taskContext(s, task.origin)) {
    check(task.source === s.exchange?.source, '任务属于其他工程');
    const actual = context.design;
    const changes = [];
    for (const k of [...E.collections, 'items']) {
      const old = new Map((task.design[k] || []).map((a) => [a.id, a])),
        now = new Map((actual[k] || []).map((a) => [a.id, a]));
      for (const id of new Set([...old.keys(), ...now.keys()])) {
        const a = old.get(id),
          b = now.get(id);
        if (window.WorkspaceIO.canonical(a) !== window.WorkspaceIO.canonical(b))
          changes.push({ k, id, name: b?.name || a?.name || b?.title || a?.title || id });
      }
    }
    const prev = new Map((task.inputs || []).map((a) => [token(a.k, token(a.id, a.objectId)), a]));
    for (const r of context.inputs) {
      const key = token(r.k, token(r.id, r.objectId));
      if (window.WorkspaceIO.canonical(prev.get(key)) !== window.WorkspaceIO.canonical(r))
        changes.push({ k: r.k, id: r.id, name: r.name });
      prev.delete(key);
    }
    for (const { k, id, name } of prev.values()) changes.push({ k, id, name });
    return changes;
  }
  Object.assign(E, {
    taskKinds,
    taskBasis,
    calculationInputs,
    privateFields,
    taskContext,
    createAITask,
    taskMaterial,
    taskSize,
    changedInputs,
    validatePolicy
  });
})();
