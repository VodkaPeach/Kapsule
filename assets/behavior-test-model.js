'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const breakKinds = {
    enter: '进入状态',
    exit: '离开状态',
    transition: '选中转换',
    emit: '发出事件',
    event: '收到事件',
    nodeStart: '开始执行节点',
    success: '节点成功',
    failure: '节点失败',
    write: '变量变化',
    condition: '条件成立',
    target: '切换目标',
    interrupt: '中断前',
    time: '指定时间',
    conflict: '争用通道',
    stop: '异常暂停'
  };
  const expectKinds = {
    at: '指定时刻状态',
    order: '状态顺序',
    never: '禁止进入状态',
    forbid: '禁止执行步骤',
    response: '响应时限',
    duration: '状态持续时间',
    value: '变量或参数',
    event: '收到事件',
    emit: '发出事件',
    target: '目标',
    position: '空间位置',
    interrupt: '中断',
    parallel: '并行执行',
    resume: '恢复',
    node: '树节点结果',
    rule: '命中规则',
    manual: '人工验收'
  };
  const verdicts = { pass: '通过', fail: '未通过', pending: '待确认', unverified: '未验证' };
  const verifyKinds = ['behaviorCases', 'behaviorExpectations', 'behaviorExperiments', 'behaviorBreaks'];
  const archiveKinds = ['behaviorRecords', 'behaviorResults'];
  const testScopes = ['behaviorCases', 'behaviorExperiments', ...archiveKinds];
  const testKinds = [...verifyKinds, ...archiveKinds];
  const common = { planId: 'id', name: 'name', notes: 'text', order: 'number' };
  const refs = { planId: 'behaviorPlans' };
  const base = ['planId', 'name'];
  const links = {
    actorId: 'behaviorObjects',
    solutionId: 'behaviorPlans',
    stateId: 'states',
    eventId: 'behaviorInputs',
    nodeId: 'behaviorNodes',
    inputId: 'behaviorInputs'
  };
  const fields = Object.fromEntries(Object.keys(links).map((k) => [k, 'ref']));
  Object.assign(B.types, {
    path: (v) => Array.isArray(v) && v.every(B.types.id),
    literals: (v) => Array.isArray(v) && v.every(B.types.value),
    profiles: (v) =>
      Array.isArray(v) &&
      v.every(
        (a) =>
          B.object(a) &&
          Object.keys(a).every((k) => ['name', 'initialId', 'values'].includes(k)) &&
          B.types.name(a.name) &&
          (!Object.hasOwn(a, 'initialId') || B.types.id(a.initialId)) &&
          B.types.overrides(a.values)
      ),
    dimensions: (v) =>
      Array.isArray(v) &&
      v.every(
        (a) =>
          B.object(a) &&
          Object.keys(a).length === 2 &&
          B.types.id(a.inputId) &&
          B.types.literals(a.values) &&
          a.values.length
      ) &&
      new Set(v.map((a) => a.inputId)).size === v.length,
    identityMap: (v) =>
      Array.isArray(v) &&
      v.every(
        (a) =>
          B.object(a) &&
          Object.keys(a).length === 3 &&
          ['items', 'groups', ...B.blueprintKinds].includes(a.kind) &&
          B.types.id(a.key) &&
          B.types.id(a.id)
      ),
    trace: (v) =>
      B.object(v) &&
      B.types.id(v.scene) &&
      B.types.whole(v.op) &&
      B.types.seconds(v.time) &&
      Array.isArray(v.commands) &&
      v.commands.every(
        (a) =>
          B.object(a) &&
          ['answer', 'inject', 'timer', 'walk'].includes(a.kind) &&
          B.types.whole(a.op) &&
          B.types.seconds(a.time)
      ) &&
      Array.isArray(v.events) &&
      v.events.every(
        (a) =>
          B.object(a) &&
          B.types.whole(a.op) &&
          B.types.seconds(a.time) &&
          B.types.id(a.kind) &&
          B.types.text(a.text)
      ) &&
      typeof v.seed === 'string' &&
      (v.mode === undefined || Object.hasOwn(B.answerModes, v.mode)) &&
      (v.earlier === undefined ||
        (Array.isArray(v.earlier) &&
          v.earlier.every(
            (a) =>
              B.object(a) &&
              B.types.whole(a.op) &&
              B.types.seconds(a.time) &&
              B.types.whole(a.cmd) &&
              B.types.blueprint(a.design)
          ))),
    report: (v) =>
      B.object(v) &&
      B.object(v.config) &&
      B.types.id(v.config.planId) &&
      B.types.ids(v.config.caseIds) &&
      (!Object.hasOwn(v.config, 'profiles') || B.types.profiles(v.config.profiles)) &&
      (!v.config.dimensions || B.types.dimensions(v.config.dimensions)) &&
      (!v.config.values || B.types.literals(v.config.values)) &&
      Array.isArray(v.samples) &&
      v.samples.every(
        (a) =>
          B.object(a) &&
          typeof a.name === 'string' &&
          B.object(a.variation) &&
          (!Object.hasOwn(a.variation, 'profile') || B.types.profiles([a.variation.profile])) &&
          (!a.variation.params || B.types.overrides(a.variation.params)) &&
          (!a.covered || B.types.strings(a.covered)) &&
          (!a.first || (B.object(a.first) && B.types.seconds(a.first.time) && B.types.text(a.first.reason))) &&
          Object.hasOwn(verdicts, a.status) &&
          Array.isArray(a.results) &&
          a.results.every(
            (b) =>
              Object.hasOwn(verdicts, b?.status) &&
              B.types.text(b.reason) &&
              (b.time === undefined || B.types.seconds(b.time))
          )
      ) &&
      B.object(v.stats) &&
      ['discovery', 'response', 'tracking', 'returnRate'].every(
        (k) => v.stats[k] == null || B.types.seconds(v.stats[k])
      ) &&
      ['reasons', 'branches'].every(
        (k) =>
          !v.stats[k] ||
          (Array.isArray(v.stats[k]) &&
            v.stats[k].every(
              (pair) =>
                Array.isArray(pair) && pair.length === 2 && B.types.text(pair[0]) && B.types.whole(pair[1])
            ))
      )
  });
  B.register(
    'behaviorCases',
    '行为验证用例',
    {
      ...common,
      sceneId: 'id',
      duration: 'seconds',
      seed: 'text',
      sequenceId: 'ref',
      enabled: 'boolean',
      answers: Object.keys(B.answerModes)
    },
    [...base, 'sceneId', 'duration'],
    { ...refs, sceneId: 'behaviorScenes', sequenceId: 'machines' }
  );
  B.register(
    'behaviorExpectations',
    '行为预期',
    {
      ...common,
      ...fields,
      caseId: 'id',
      kind: Object.keys(expectKinds),
      start: 'seconds',
      end: 'seconds',
      time: 'seconds',
      tolerance: 'seconds',
      jitter: 'seconds',
      value: 'value',
      op: ['eq', 'ne', 'gt', 'gte', 'lt', 'lte'],
      states: 'path',
      plans: 'ids',
      stepId: 'ref',
      rowId: 'ref',
      targetId: 'ref',
      x: 'number',
      y: 'number',
      count: 'whole',
      enabled: 'boolean'
    },
    [...base, 'caseId', 'kind'],
    {
      ...refs,
      ...links,
      caseId: 'behaviorCases',
      stepId: 'behaviorSteps',
      rowId: 'behaviorRows',
      targetId: 'behaviorObjects'
    }
  );
  B.register(
    'behaviorBreaks',
    '行为断点',
    {
      ...common,
      ...fields,
      sceneId: 'ref',
      transitionId: 'ref',
      kind: Object.keys(breakKinds),
      time: 'seconds',
      expression: 'text',
      hits: 'whole',
      once: 'boolean',
      enabled: 'boolean'
    },
    [...base, 'kind'],
    { ...refs, ...links, sceneId: 'behaviorScenes', transitionId: 'transitions' }
  );
  B.register(
    'behaviorExperiments',
    '批量实验',
    {
      ...common,
      trackId: 'ref',
      profiles: 'profiles',
      dimensions: 'dimensions',
      caseIds: 'ids',
      seeds: 'strings',
      plans: 'ids',
      actorId: 'ref',
      inputId: 'ref',
      values: 'literals',
      repeats: 'whole'
    },
    [...base, 'caseIds'],
    { ...refs, actorId: 'behaviorObjects', inputId: 'behaviorInputs', trackId: 'states' }
  );
  // Archives are frozen evidence. Only their live owner links are translated when a project is copied.
  B.register(
    'behaviorRecords',
    '行为推演记录',
    {
      ...common,
      created: 'seconds',
      sceneId: 'ref',
      caseId: 'ref',
      data: 'blueprint',
      identities: 'identityMap',
      history: 'trace',
      parent: 'text'
    },
    [...base, 'created', 'data', 'history'],
    { ...refs, sceneId: 'behaviorScenes', caseId: 'behaviorCases' },
    false
  );
  B.register(
    'behaviorResults',
    '行为实验结果',
    {
      ...common,
      created: 'seconds',
      caseId: 'ref',
      experimentId: 'ref',
      data: 'blueprint',
      identities: 'identityMap',
      report: 'report'
    },
    [...base, 'created', 'data', 'report'],
    { ...refs, caseId: 'behaviorCases', experimentId: 'behaviorExperiments' },
    false
  );
  B.historyKinds.push(...verifyKinds);
  B.privateCollections.push(...archiveKinds, 'behaviorBreaks');
  B.logicKeys.push(
    'actorId',
    'sequenceId',
    'caseId',
    'states',
    'plans',
    'caseIds',
    'seeds',
    'repeats',
    'jitter',
    'tolerance',
    'start',
    'end',
    'rowId',
    'once',
    'hits',
    'transitionId',
    'trackId',
    'dimensions'
  );
  const casesFor = (d, id) =>
    B.ordered(d.behaviorExpectations.filter((a) => a.caseId === id && a.enabled !== false));
  const multiple = { states: 'states', plans: 'behaviorPlans', caseIds: 'behaviorCases' };
  B.translators.push((k, r, resolve) => {
    if (!verifyKinds.includes(k)) return;
    for (const a of r.profiles || []) {
      if (a.initialId) a.initialId = resolve('states', a.initialId, 'profiles');
      for (const p of a.values) p.inputId = resolve('behaviorInputs', p.inputId, 'profiles');
    }
    for (const a of r.dimensions || []) a.inputId = resolve('behaviorInputs', a.inputId, 'dimensions');
    for (const [f, t] of Object.entries(multiple)) if (r[f]) r[f] = r[f].map((id) => resolve(t, id, f));
  });
  B.integrity.push(({ behavior: d }, maps, check) => {
    for (const k of verifyKinds)
      for (const r of d[k]) {
        for (const [f, t] of Object.entries(multiple))
          for (const id of r[f] || []) check(maps[t].has(id), '找不到' + B.labels[t] + ' · ' + id);
        if (r.sceneId)
          check(r.planId === maps.behaviorScenes.get(r.sceneId)?.planId, '验证用例或断点引用的场景不属于该方案');
        if (r.caseId) {
          const test = maps.behaviorCases.get(r.caseId);
          check(test.planId === r.planId, '行为预期与用例所属方案不同');
          for (const id of [r.actorId, r.targetId])
            if (id) check(maps.behaviorObjects.get(id)?.sceneId === test.sceneId, '预期引用了其他场景的对象');
        }
        if (r.sequenceId)
          check(maps.machines.get(r.sequenceId)?.kind === 'sequence', '生成行为预期需要设计时序图');
        if (r.eventId)
          check(maps.behaviorInputs.get(r.eventId)?.kind === 'event', '预期或断点引用的事件类型不符');
        if (r.inputId) {
          const i = maps.behaviorInputs.get(r.inputId);
          check(i.kind !== 'event', '请选择变量或参数');
          if (r.value !== undefined) check(B.accepts(i, r.value), '预期值类型不符');
          if (r.values)
            check(
              r.values.every((v) => B.accepts(i, v)),
              '实验参数类型不符'
            );
        }
        for (const a of r.profiles || []) {
          if (a.initialId)
            check(
              maps.states.has(a.initialId) &&
                maps.states.get(a.initialId).machineId === maps.behaviorPlans.get(r.planId).mainId,
              '实例配置的初始状态不属于本方案主图'
            );
          for (const p of a.values) {
            const i = maps.behaviorInputs.get(p.inputId);
            check(
              i?.planId === r.planId && B.profileInput(i) && B.accepts(i, p.value),
              '实例配置的参数或属性无效'
            );
          }
        }
        if (r.dimensions)
          for (const a of r.dimensions)
            check(
              r.inputId !== a.inputId && a.values.every((v) => B.accepts(maps.behaviorInputs.get(a.inputId), v)),
              '实验参数重复或取值类型错误'
            );
        if (r.kind === 'time' && k === 'behaviorBreaks') check(r.time != null, '时间断点缺少暂停时刻');
        if (k === 'behaviorBreaks' && r.actorId && r.sceneId)
          check(maps.behaviorObjects.get(r.actorId).sceneId === r.sceneId, '断点对象不在当前场景');
        if (r.caseIds)
          check(
            r.caseIds.every((id) => maps.behaviorCases.get(id).planId === r.planId),
            '请使用同一方案下的验证用例'
          );
      }
    for (const r of d.behaviorRecords)
      check(
        r.data.behaviorScenes?.some((a) => a.id === r.history.scene),
        '推演记录缺少当时的场景'
      );
  });
  B.cleanups.push((d, removed, gone, drop) => {
    for (const k of testKinds) {
      drop(
        k,
        (r) =>
          gone('behaviorPlans', r.planId) ||
          (k === 'behaviorCases' && gone('behaviorScenes', r.sceneId)) ||
          (k === 'behaviorExpectations' && gone('behaviorCases', r.caseId)) ||
          (k === 'behaviorBreaks' && gone('behaviorScenes', r.sceneId))
      );
      for (const r of d[k]) {
        for (const a of r.profiles || []) {
          if (gone('states', a.initialId)) delete a.initialId;
          a.values = a.values.filter((v) => !gone('behaviorInputs', v.inputId));
        }
        if (r.dimensions) r.dimensions = r.dimensions.filter((a) => !gone('behaviorInputs', a.inputId));
        for (const [f, t] of Object.entries(B.references[k])) if (gone(t, r[f])) delete r[f];
        for (const [f, t] of Object.entries(multiple))
          if (r[f]?.some((id) => gone(t, id))) {
            if (f === 'caseIds') r[f] = r[f].filter((id) => !gone(t, id));
            else delete r[f];
          }
      }
    }
  });
  B.scopedRows.unshift(({ a, out, plans, wholePlan, scope, keys, all }, phase) => {
    const scoped = testScopes.includes(scope) || scope === 'behaviorScenes';
    if (phase === 'before' && testScopes.includes(scope))
      for (const row of a[scope]) if (keys.has(row.id)) plans.add(row.planId);
    if (phase !== 'select' || !wholePlan) return;
    const selected = (k) => (scope === k ? a[k].filter((r) => keys.has(r.id)) : []);
    const archives = archiveKinds.flatMap(selected);
    const experiments = new Set([
      ...selected('behaviorExperiments').map((r) => r.id),
      ...archives.map((a) => a.experimentId)
    ]);
    const cases = new Set([
      ...selected('behaviorCases').map((r) => r.id),
      ...a.behaviorExperiments.filter((a) => experiments.has(a.id)).flatMap((r) => r.caseIds),
      ...archives.map((a) => a.caseId)
    ]);
    const include = (k, r) =>
      !scoped ||
      (scope === k && keys.has(r.id)) ||
      (k === 'behaviorExperiments' && experiments.has(r.id)) ||
      (k === 'behaviorCases' && cases.has(r.id)) ||
      (k === 'behaviorExpectations' && cases.has(r.caseId));
    for (const k of testKinds) out[k] = a[k].filter((r) => (all || plans.has(r.planId)) && include(k, r));
  });
  B.scopedRows.push(({ out, scope }, phase) => {
    if (phase !== 'end' || !testScopes.includes(scope)) return;
    const scenes = new Set([...out.behaviorCases, ...out.behaviorRecords].map((a) => a.sceneId));
    for (const obj of out.behaviorObjects)
      if (out.behaviorExperiments.some((r) => r.actorId === obj.id)) scenes.add(obj.sceneId);
    for (const k of B.sceneKinds) out[k] = out[k].filter((a) => scenes.has(a.sceneId || a.id));
    out.behaviorVersions = [];
  });
  B.diagnostics.push((s, sc, add) => {
    if (sc.machine?.id !== sc.plan?.mainId) return;
    const d = s.behavior;
    const warn = (k, r, text) => B.checkRow(add, '验证用例', k, r, 'verify', r.name + ' · ' + text, '警告', [r]);
    for (const c of B.planRows(d, 'behaviorCases', sc.plan.id)) {
      const expected = casesFor(d, c.id);
      if (!expected.length) warn('behaviorCases', c, '没有启用的预期');
      for (const v of expected) {
        const issue = B.expectIssue(v, c, d);
        if (issue) warn('behaviorExpectations', v, issue);
      }
    }
    for (const b of B.planRows(d, 'behaviorBreaks', sc.plan.id))
      if (b.expression && B.formulaSyntax(b.expression)) warn('behaviorBreaks', b, '断点表达式无效');
    for (const a of B.planRows(d, 'behaviorExperiments', sc.plan.id))
      if (!a.caseIds.length) warn('behaviorExperiments', a, '请选择用例');
  });
  B.generation.push(
    'behaviorCases 用 planId、sceneId、duration 指定当前规则下的重跑范围。behaviorExpectations 用 caseId 与 actorId 关联预期，kind 可选 ' +
      Object.keys(expectKinds).join('、') +
      '。start 和 end 为检查窗口，time 为检查时刻或时限，jitter 和 tolerance 分别为时间和数值容差。behaviorExperiments 用 caseIds、seeds、plans、profiles、inputId 与 values 组合对照。profiles 保存关卡实例当时的 name、可选 initialId、values，不包含关卡引用。behaviorRecords 与 behaviorResults 为当时证据，默认不纳入任务，不能替写结果。'
  );
  Object.assign(B, {
    breakKinds,
    expectKinds,
    verdicts,
    verifyKinds,
    archiveKinds,
    testKinds,
    testScopes,
    casesFor
  });
});
