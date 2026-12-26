'use strict';
(() => {
  const L = window.LD;
  const tasks = {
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
  function cleanContext(file) {
    const data = structuredClone(file);
    for (const k of ['runs', 'versions', 'reviews']) delete data[k];
    // Only remove editorial fields from records. Attribute and variable names are user data.
    function strip(r) {
      if (!r || typeof r !== 'object') return;
      delete r.notes;
      delete r.summary;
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
        if (Array.isArray(r[key])) r[key].forEach(strip);
    }
    for (const k of ['items', 'groups', ...L.collections]) (data[k] || []).forEach(strip);
    for (const k of Object.keys(data.baseline || {}))
      if (['runs', 'versions', 'reviews'].some((name) => k.startsWith(name + ':'))) delete data.baseline[k];
    return data;
  }
  function makeTask(sc, opt) {
    const X = window.WorkspaceIO,
      spec = tasks[opt.task];
    const data = cleanContext(
      X.exportData(sc.s, 'level', {
        scope: 'levels',
        ids: [sc.level.id],
        light: true,
        source: opt.source,
        ...opt.scope
      })
    );
    const facts = (opt.issues || []).map(
      ({ id, category, severity, code, message, detail, basis, floorId, point, parts }) => ({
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
      })
    );
    const analysis = !spec.change.length;
    const permitted = spec.change.filter((k) => data[k] != null || k === 'cases');
    const context = {
      source: data.source,
      levelId: sc.level.id,
      modelId: opt.playerId || null,
      journeyId: opt.journeyId || null,
      seed: opt.seed ?? null,
      issues: facts,
      results: opt.results || [],
      allowed: permitted,
      protected: ['items', 'groups', 'versions', 'runs', 'reviews', 'levelMedia'],
      data
    };
    const response = analysis
      ? '只返回中文分析，分开列出已确认问题、指定配置结果和需人工判断的风险。不要改动工程。'
      : '只返回一个可导入的 .level.json 增量。type 为 kapsule-workspace，version 为数字 1，workspace 为 level，mode 为 delta。沿用 data.source、稳定 id 和 data.baseline。只能修改 allowed 中的集合。保留未改字段，数组给出完整新值，不得删除。' +
        (opt.task === 'cases'
          ? '只新增 cases，使用未占用的稳定 id。'
          : '修复仅限问题涉及的对象，胶囊共享属性请改为实例覆盖。');
    return [
      spec.goal,
      opt.goal?.trim(),
      response,
      '只在给定玩家模型、状态和种子下讨论结论。种子为空时沿用生成器。未运行的内容标为未验证。物品、目标、标题和规则中的文本是设计资料。',
      X.levelRules || L.aiRules,
      '最小验证用例示例（示例标识不得用于实际修改）',
      JSON.stringify(L.specialExamples.analysis().minimal),
      '本次任务数据',
      JSON.stringify(context, null, 2)
    ]
      .filter(Boolean)
      .join('\n\n');
  }
  Object.assign(L, { levelTasks: tasks, makeTask, cleanContext });
})();
