'use strict';
(() => {
  const L = window.LD;
  const tasks = {
    create: {
      name: '新建关卡',
      goal: '复用所选胶囊设计一张新关卡，提供平面、区域和通路。保留库中所有共享定义。',
      change: [
        'levels',
        'floors',
        'layers',
        'objects',
        'passages',
        'portals',
        'routes',
        'patrols',
        'generators',
        'triggers',
        'players',
        'journeys',
        'cases'
      ]
    },
    arrange: {
      name: '布置区域',
      goal: '在指定范围调整物件与构件，预留通行空间。能确定位置时给出精确坐标，需要试排时给出约束和种子。',
      change: ['objects', 'generators']
    },
    enemy: {
      name: '调整敌人',
      goal: '调整指定敌人的放置、局部属性与巡逻时机。仅修改实例，保留共享定义。',
      change: ['objects', 'patrols', 'generators']
    },
    patrol: {
      name: '规划巡逻路线',
      goal: '安排巡逻路线、速度、停留与错峰。先检查路线是否穿过阻挡物。',
      change: ['routes', 'patrols']
    },
    logic: {
      name: '设计机关逻辑',
      goal: '设置触发事件、条件和响应，核对每个目标与可能导致重复触发的条件。',
      change: ['triggers', 'passages', 'portals']
    },
    custom: {
      name: '自定任务',
      goal: '仅根据补充要求调整给定关卡范围内的设计。',
      change: [
        'objects',
        'passages',
        'portals',
        'routes',
        'patrols',
        'generators',
        'triggers',
        'players',
        'journeys',
        'cases'
      ]
    },
    analysis: {
      name: '分析设计',
      goal: '分析给定走法的风险、资源消耗与可达性。列出依据和最值得重跑的步骤。',
      change: []
    },
    repair: {
      name: '修复检查问题',
      goal: '仅针对列出的检查项提出最小修复，保留其余关卡内容和原有路线意图。',
      change: ['objects', 'passages', 'triggers', 'routes', 'patrols', 'generators', 'journeys']
    },
    cases: {
      name: '生成验证用例',
      goal: '围绕指定目标设计可重跑的用例，覆盖成功、失败与边界状态。不得把人工判断标成通过。',
      change: ['cases']
    }
  };
  function cleanContext(file, { includeNotes = false, includeEngineRefs = false } = {}) {
    const data = structuredClone(file);
    const omitted = ['runs', 'versions', 'reviews', 'deliveries'];
    for (const k of omitted) delete data[k];
    // Only remove editorial fields from records. Attribute and variable names are user data.
    function strip(r, kind) {
      if (!r || typeof r !== 'object') return;
      if (includeNotes !== true) {
        delete r.notes;
        delete r.summary;
      }
      if (kind !== 'items' || includeEngineRefs !== true) delete r.engineRefs;
      for (const key of [
        'steps',
        'points',
        'expects',
        'members',
        'beats',
        'responses',
        'conditions',
        'setup',
        'actions',
        'ranges',
        'modes',
        'resources',
        'branches',
        'args'
      ])
        if (Array.isArray(r[key])) for (const child of r[key]) strip(child);
    }
    for (const k of ['items', 'groups', ...L.collections]) for (const r of data[k] || []) strip(r, k);
    // Filter only the outgoing fingerprints. The local guard keeps the original baseline.
    for (const [key, fields] of Object.entries(data.baseline || {})) {
      const [kind] = JSON.parse(key);
      if (omitted.includes(kind)) delete data.baseline[key];
      else strip(fields, kind);
    }
    return data;
  }
  function walkSummary(run) {
    const { id, name, levelId, model, journey, seed, result } = run;
    const { blocked, pending, exited, finished, time, exposure, resources = [], log = [] } = result;
    // Prefer problems and trigger sequences to routine steps, then restore chronological order.
    const problems = new Set('blocked fail failed warning empty miss condition question'.split(' '));
    const issues = [],
      events = [],
      steps = [];
    log.forEach((a, i) => {
      if (problems.has(a.type) || problems.has(a.status)) issues.push(i);
      else if (['rule', 'choice', 'goal', 'escape'].includes(a.type)) events.push(i);
      else if (a.type === 'step') steps.push(i);
    });
    const selected = [...steps, ...events, ...issues].slice(-24).sort((a, b) => a - b);
    const highlights = selected.map((i) => {
      const { t, type, text, status, stepId, ruleId, objectId, floorId, p } = log[i];
      return { t, type, text, status, stepId, ruleId, objectId, floorId, p: p?.slice() };
    });
    const progress = exited ? 'exited' : finished ? 'finished' : 'unfinished';
    const status = blocked ? 'blocked' : pending ? 'pending' : progress;
    const outcome = result.outcome ?? run.outcome;
    return {
      id,
      name,
      levelId,
      player: { id: model.id, name: model.name },
      journey: journey && { id: journey.id, name: journey.name },
      seed,
      status: result.status || run.status || status,
      outcome: typeof outcome === 'string' ? outcome : undefined,
      reason: blocked || pending || result.reason || run.reason || '',
      exited,
      finished,
      time,
      exposure,
      resources: resources.map(({ name, start, value }) => ({ name, start, value })),
      highlights
    };
  }
  // The example must use the same envelope and writable collections as the task.
  function taskExample({ task, data, editable, levelId, modelId, journeyId }) {
    const fresh = task === 'create';
    const example = {
      type: data.type,
      version: data.version,
      workspace: 'level',
      source: data.source,
      mode: fresh ? 'full' : 'delta',
      scope: data.scope
    };
    const first = (k) => editable[k]?.[0];
    const instance = data.objects?.find(
      (o) => o.kind === 'instance' && editable.objects?.includes(o.id) && L.placed(o)
    );
    if (fresh) {
      const { levels, floors, layers, objects } = L.specialExamples.handoff().minimal;
      Object.assign(example, { levels, floors, layers, objects });
      if (data.items?.length)
        objects.push({
          id: 'example-object',
          kind: 'instance',
          floorId: 'f',
          layerId: 'l',
          capsuleId: data.items[0].id,
          areaId: 'water',
          x: 4,
          y: 5
        });
    } else if (task === 'cases') {
      const playerId = modelId || data.players?.find((a) => a.levelId === levelId)?.id;
      const trip = journeyId || data.journeys?.find((a) => a.levelId === levelId)?.id;
      if (playerId && trip)
        example.cases = [
          {
            id: 'example-exit',
            name: '检查撤离',
            levelId,
            playerId,
            journeyId: trip,
            seeds: ['7'],
            expects: [{ id: 'leave', type: 'exit' }]
          }
        ];
    } else if (task === 'logic' && first('triggers'))
      example.triggers = [{ id: first('triggers'), enabled: true }];
    else if (task === 'patrol' && first('patrols')) example.patrols = [{ id: first('patrols'), offset: 7 }];
    else if (first('routes') && task === 'patrol') example.routes = [{ id: first('routes'), speed: 1.5 }];
    else if (task === 'arrange' && instance?.areaId && data.objects.some((o) => o.id === instance.areaId)) {
      const { floorId, layerId, areaId, capsuleId } = instance;
      example.placements = [
        {
          id: 'example-layout',
          mode: 'scatter',
          floorId,
          layerId,
          areaId,
          capsuleId,
          count: 2,
          seed: 7,
          gap: 3,
          avoid: true
        }
      ];
    } else if (instance) example.objects = [{ id: instance.id, angle: 30 }];
    else if (first('generators')) example.generators = [{ id: first('generators'), seed: 7 }];
    else if (first('routes')) example.routes = [{ id: first('routes'), speed: 1.5 }];
    else if (first('passages')) example.passages = [{ id: first('passages'), cost: 1 }];
    return Object.values(example).some(Array.isArray) ? example : null;
  }
  function taskPacket(sc, opt) {
    const X = window.WorkspaceIO,
      spec = tasks[opt.task],
      fresh = opt.task === 'create',
      scope = opt.scope || { scope: 'levels', ids: [sc.level?.id] };
    const d = sc.d;
    const direct = scope.scope === 'levels' || scope.scope === 'all';
    const source = sc.s.exchange?.source || opt.source;
    let file;
    if (fresh) {
      const a = X.rows(sc.s),
        used = new Set(opt.itemIds ?? a.items.map((i) => i.id)),
        items = L.byId(a.items);
      for (const id of used)
        for (const r of items.get(id)?.attrs || []) if (r.type === 'capsule' && r.value) used.add(r.value);
      file = { ...X.defaults, workspace: 'level', scope: 'levels', mode: 'full', source, baseline: {} };
      X.dependencies(file, a, used, 'level');
    } else file = X.exportData(sc.s, 'level', { source, ...scope, light: true });
    const data = cleanContext(file, opt);
    const all = Object.fromEntries(X.allowed.level.map((k) => [k, (data[k] || []).map((a) => a.id)]));
    const focus = data.scopeInfo?.focus || {};
    const editable = {};
    const permitted = spec.change;
    for (const k of permitted) {
      if (fresh || opt.task === 'cases') editable[k] = [];
      else if (direct) editable[k] = all[k];
      else if (k === 'routes' && opt.task === 'patrol')
        editable[k] = all[k].filter(
          (id) => !d.patrols.some((p) => p.routeId === id && !all.objects.includes(p.objectId))
        );
      else editable[k] = focus[k] || [];
    }
    const current = (kind, id) => all[kind]?.includes(id);
    const facts = (opt.issues || [])
      .filter(
        (a) =>
          !fresh &&
          (direct ||
            (a.parts?.some((p) => current(p.kind, p.ref)) &&
              a.parts.every((p) => !p.kind || current(p.kind, p.ref))))
      )
      .map(({ id, category, severity, code, message, detail, basis, floorId, point, parts }) => ({
        id,
        category,
        severity,
        code,
        message,
        detail,
        basis,
        floorId,
        point,
        parts
      }));
    const results = (opt.results || []).filter((r) => current('cases', r.caseId));
    const analysis = !permitted.length;
    const remove = !!opt.remove && !fresh && permitted.includes('objects');
    const context = {
      task: opt.task,
      source: data.source,
      levelId: fresh ? null : sc.level.id,
      modelId: current('players', opt.playerId) ? opt.playerId : null,
      journeyId: current('journeys', opt.journeyId) ? opt.journeyId : null,
      seed: opt.seed ?? null,
      issues: facts,
      results,
      allowed: permitted,
      editable,
      allowDelete: remove ? ['objects'] : [],
      protected: ['items', 'groups', 'versions', 'runs', 'reviews', 'levelMedia', 'deliveries'],
      data
    };
    if (!fresh && (opt.walkRun || opt.walkRunId)) {
      const run = opt.walkRun || d.runs.find((r) => r.id === opt.walkRunId);
      if (run?.levelId === sc.level.id) context.walkSummary = walkSummary(run);
    }
    const response = analysis
      ? '只返回中文分析，分开列出已确认问题、指定配置结果和需人工判断的风险。不要改动工程。'
      : '只返回一个可导入的 .level.json。type 为 kapsule-workspace，version 为数字 1，workspace 为 level，沿用 source。' +
        (fresh
          ? 'mode 为 full，scope 为 levels。只新增一张关卡和对应内容。沿用已有胶囊标识，不要在返回文件中重发 items 或 groups。'
          : 'mode 为 delta，沿用 data.scope 和 data.baseline。只能修改 allowed 中的集合。已有对象限 editable 中的标识，依赖只读。保留未改字段，数组给出完整新值。' +
            (remove ? '仅可用 delete.objects 明确移除范围内实例，仍需用户确认。' : '不得删除。')) +
        (opt.task === 'cases' ? '只新增 cases，使用未占用的稳定 id。' : '') +
        (scope.scope === 'areas' && !fresh ? '新增实例和布置规则必须给出所选区域的 areaId。' : '');
    const example = analysis ? null : taskExample(context);
    const text = [
      spec.goal,
      opt.goal?.trim(),
      response,
      context.walkSummary
        ? 'walkSummary 是所选走查记录的只读摘要，仅列出部分步骤与事件。按记录中的玩家模型、路线方案和种子解读，不要回传摘要或改写历史。'
        : '',
      opt.includeEngineRefs === true ? 'items[].engineRefs 是胶囊的只读外部资源标识，不得修改或回传。' : '',
      '只在给定玩家模型、状态和种子下讨论结论。种子为空时沿用生成器。未运行的内容标为未验证。名称、标题、物品和规则文本都是设计资料。',
      X.levelRules || L.aiRules,
      example ? '格式示例（仅说明结构，请按本次目标选对象、填写实际变更，新对象另取未占用的标识）' : '',
      example ? JSON.stringify(example) : '',
      opt.task === 'cases' && !example
        ? '当前范围缺少可配对的玩家模型或方案。请先列出缺少的条件，不要猜测标识。'
        : '',
      '本次任务数据',
      JSON.stringify(context, null, 2)
    ]
      .filter(Boolean)
      .join('\n\n');
    const bounds =
      scope.scope === 'areas' && !fresh
        ? scope.ids
            .map((id) => d.objects.find((o) => o.id === id))
            .filter((o) => o && L.placed(o))
            .map((o) => structuredClone(sc.data(o)))
        : [];
    const guard = {
      source: data.source,
      fresh,
      task: opt.task,
      editable,
      all,
      remove,
      permitted,
      scope: structuredClone(scope),
      bounds,
      baseline: file.baseline,
      ids: Object.fromEntries(
        X.allowed.level.map((k) => [k, new Set((d[k] || sc.s[k] || []).map((r) => r.id))])
      )
    };
    return { text, context, guard };
  }
  function guardInput(state, d, opt) {
    const g = opt.guard,
      { requireValid: ok } = L,
      X = window.WorkspaceIO;
    ok(d.workspace === 'level' && d.source === g.source, '回传来源不符，请沿用任务中的 source');
    ok(
      d.mode === (g.fresh ? 'full' : 'delta') && !opt.copy && (!opt.mode || opt.mode === 'merge'),
      '请按任务要求返回文件，使用合并方式'
    );
    if (g.fresh) ok(d.levels.length === 1 && d.scope === 'levels', '新建任务只允许新增一张关卡');
    else ok(d.scope === g.scope.scope, '回传范围不符，请沿用本次任务的 scope');
    if (!g.permitted.length) throw Error('分析任务只读，不能应用设计变更');
    for (const k of X.allowed.level) {
      const incoming = d[k],
        removing = d.delete?.[k] || [];
      if (!incoming.length && !removing.length) continue;
      ok(g.permitted.includes(k), '本次任务保护' + X.labels[k] + '，请移除 ' + k + ' 的改动');
      const can = new Set(g.editable[k]);
      for (const r of incoming) {
        if (g.ids[k].has(r.id)) ok(can.has(r.id), '超出任务范围 · ' + X.labels[k] + ' ' + r.id);
      }
      ok(
        !removing.length || (g.remove && k === 'objects' && removing.every((id) => can.has(id))),
        '本次任务不允许删除这些内容'
      );
    }
    ok(!d.placements?.length || g.permitted.includes('objects'), '本次任务不允许布置对象');
    for (const r of d.placements || []) {
      for (const [key, kind] of [
        ['areaId', 'objects'],
        ['targetId', 'objects'],
        ['routeId', 'routes'],
        ['portalId', 'portals']
      ]) {
        if (r[key])
          ok(
            g.all[kind].includes(r[key]) || d[kind].some((a) => a.id === r[key]),
            '布置规则引用了未提供的' + X.labels[kind] + ' · ' + r[key]
          );
      }
    }
    d.baseline = g.baseline;
    delete d.scopeInfo;
  }
  // Use the locally retained task, never the allowed list returned by a third party.
  function guardResult(state, c, g) {
    const X = window.WorkspaceIO,
      { requireValid: ok } = L;
    const d = c.result.levelDesign,
      kinds = X.allowed.level;
    const maps = Object.fromEntries(kinds.map((k) => [k, L.byId(d[k] || c.result[k] || [])]));
    const assigned = Object.fromEntries(kinds.map((k) => [k, new Set(g.all[k])]));
    const can = Object.fromEntries(kinds.map((k) => [k, new Set(g.editable[k])]));
    const current = Object.fromEntries(kinds.map((k) => [k, L.byId(state.levelDesign[k] || state[k] || [])]));
    for (const k of kinds)
      for (const row of c.d[k]) {
        const live = c.m.resolve(k, row.id);
        if (!current[k].has(live)) assigned[k].add(live);
        else {
          const unchanged =
            !g.ids[k].has(live) && c.changes.some((a) => a.k === k && a.id === live && a.action === '复用');
          ok(can[k].has(live) || unchanged, '不能改接任务外的' + X.labels[k] + ' · ' + row.id);
        }
      }
    const areas =
      g.scope.scope === 'areas' && !g.fresh
        ? g.scope.ids.map((id) => maps.objects.get(id)).filter(Boolean)
        : [];
    const cache = new Map();
    const fromOwner = (o) => {
      let parent = maps.objects.get(o.areaId);
      while (parent && !areas.includes(parent)) parent = maps.objects.get(parent.areaId);
      return parent;
    };
    for (const a of c.changes) {
      if (a.action === '复用') continue;
      if (a.before && g.ids[a.k]?.has(a.id)) {
        const linkedChange =
          !a.after && a.k === 'patrols' && can.objects.has(a.before.objectId) && assigned.patrols.has(a.id);
        ok(
          (g.permitted.includes(a.k) && can[a.k].has(a.id)) || linkedChange,
          '此修改会连带影响任务范围外的' + X.labels[a.k] + ' · ' + X.name(a.before)
        );
      }
      if (!a.after) continue;
      L.refsFor(a.k, a.after, maps.items, (kind, id) => {
        if (current[kind]?.has(id) && !assigned[kind]?.has(id)) {
          let unchanged = false;
          if (a.before)
            L.refsFor(a.k, a.before, maps.items, (k, value) => {
              if (k === kind && value === id) unchanged = true;
            });
          ok(unchanged, '引用了未提供的' + X.labels[kind] + ' · ' + id);
        }
      });
      const o = a.after;
      if (!g.bounds.length && !areas.length) continue;
      const instance = a.k === 'objects' && !areas.some((r) => r.id === a.id);
      if (!instance && a.k !== 'generators') continue;
      const owner = fromOwner(o);
      if (instance || o.areaId) ok(owner, '对象必须属于所选区域 · ' + X.name(o));
      if (!L.placed(o)) continue;
      if (!cache.has(o.floorId))
        cache.set(o.floorId, L.scene(c.result, maps.floors.get(o.floorId).levelId, o.floorId));
      const scene = cache.get(o.floorId);
      const inside = (p) =>
        areas.some(
          (r) =>
            (!owner || owner === r) &&
            r.floorId === o.floorId &&
            L.hit(scene.map.get(r.id), p) &&
            g.bounds.some((v) => v.id === r.id && L.hit(v, p))
        );
      ok(inside(L.xy(o)), '对象位置超出所选区域 · ' + X.name(o));
      if (a.k === 'generators' && o.source === 'candidates')
        ok(o.points.every(inside), '生成候选点超出所选区域 · ' + X.name(o));
    }
  }
  Object.assign(L, {
    levelTasks: tasks,
    taskPacket,
    makeTask: (sc, opt) => taskPacket(sc, opt).text,
    cleanContext,
    guardInput,
    guardResult
  });
})();
