'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const sceneKinds = ['behaviorScenes', 'behaviorObjects', 'behaviorSignals'];
  const stageTypes = {
    actor: '行为主体',
    player: '可控玩家',
    wall: '墙体',
    obstacle: '障碍物',
    zone: '触发范围',
    route: '巡逻路线'
  };
  const signalTypes = {
    event: '发送事件',
    value: '改参数或变量',
    position: '移动或转向',
    state: '切换状态',
    enable: '启停行为',
    sense: '提供感知结果',
    target: '指定目标',
    forget: '清除记忆',
    timer: '调整计时器',
    answer: '指定判断或动作结果'
  };
  const sampling = {
    reactive: '条件变化时重新判断',
    event: '只在收到事件时',
    interval: '固定间隔',
    continuous: '持续判断'
  };
  const resumeModes = {
    decide: '根据当前环境重新判断',
    continue: '继续原来的进度',
    restart: '从头执行',
    follow: '启动后续行为'
  };
  const timerPolicies = {
    cancel: '离开时取消',
    keep: '跨状态保留',
    pause: '暂停，重入时继续',
    restart: '重入时重新计时',
    object: '跟随对象'
  };
  const answerModes = {
    interactive: '遇到未知时询问',
    preset: '优先采用预设答案',
    strict: '严格自动，缺少答案时停止'
  };
  const common = { name: 'name', planId: 'id', order: 'number', notes: 'text' };
  B.register(
    'behaviorScenes',
    '测试场景',
    {
      ...common,
      mode: ['logic', 'space'],
      width: 'positive',
      height: 'positive',
      grid: 'positive',
      unit: 'text',
      delta: 'positive',
      seed: 'text',
      answers: Object.keys(answerModes)
    },
    ['name', 'planId', 'mode'],
    { planId: 'behaviorPlans' }
  );
  B.register(
    'behaviorObjects',
    '模拟对象',
    {
      ...common,
      sceneId: 'id',
      kind: Object.keys(stageTypes),
      streamId: 'id',
      capsuleId: 'ref',
      solutionId: 'ref',
      plans: 'ids',
      initialId: 'ref',
      values: 'overrides',
      routeId: 'ref',
      eventId: 'ref',
      receiverId: 'ref',
      x: 'number',
      y: 'number',
      w: 'positive',
      h: 'positive',
      angle: 'number',
      speed: 'seconds',
      points: 'points',
      blockSight: 'boolean',
      blockMove: 'boolean',
      loop: 'boolean',
      tags: 'strings',
      faction: 'text',
      threat: 'number',
      health: 'number',
      metrics: 'props',
      enabled: 'boolean'
    },
    ['name', 'planId', 'sceneId', 'kind', 'x', 'y'],
    {
      planId: 'behaviorPlans',
      sceneId: 'behaviorScenes',
      capsuleId: 'items',
      solutionId: 'behaviorPlans',
      initialId: 'states',
      routeId: 'behaviorObjects',
      receiverId: 'behaviorObjects',
      eventId: 'behaviorInputs'
    }
  );
  B.register(
    'behaviorSignals',
    '推演输入',
    {
      ...common,
      sceneId: 'id',
      kind: Object.keys(signalTypes),
      time: 'seconds',
      interval: 'positive',
      count: 'whole',
      preset: 'boolean',
      receiverId: 'ref',
      sourceId: 'ref',
      subjectId: 'ref',
      solutionId: 'ref',
      eventId: 'ref',
      inputId: 'ref',
      stateId: 'ref',
      stepId: 'ref',
      transitionId: 'ref',
      nodeId: 'ref',
      senseId: 'ref',
      value: 'value',
      payload: 'props',
      x: 'number',
      y: 'number',
      speed: 'seconds',
      angle: 'number'
    },
    ['name', 'planId', 'sceneId', 'kind', 'time'],
    {
      planId: 'behaviorPlans',
      sceneId: 'behaviorScenes',
      receiverId: 'behaviorObjects',
      sourceId: 'behaviorObjects',
      subjectId: 'behaviorObjects',
      solutionId: 'behaviorPlans',
      eventId: 'behaviorInputs',
      inputId: 'behaviorInputs',
      stateId: 'states',
      stepId: 'behaviorSteps',
      transitionId: 'transitions',
      nodeId: 'behaviorNodes',
      senseId: 'behaviorSenses'
    }
  );
  B.extend(
    'behaviorPlans',
    {
      resume: Object.keys(resumeModes),
      followId: 'ref',
      interruptPlanId: 'ref',
      interruptEventId: 'ref',
      resumeRuleId: 'ref'
    },
    {
      followId: 'behaviorPlans',
      interruptPlanId: 'behaviorPlans',
      interruptEventId: 'behaviorInputs',
      resumeRuleId: 'behaviorConditions'
    }
  );
  B.extend('machines', { sampling: Object.keys(sampling), interval: 'positive' });
  B.extend('behaviorNodes', { protected: 'boolean' });
  B.extend('transitions', { held: 'seconds', interval: 'positive' });
  B.extend('behaviorSteps', {
    timerPolicy: Object.keys(timerPolicies),
    interval: 'positive',
    count: 'whole',
    protected: 'boolean'
  });
  B.fields.behaviorSteps.when.push('interrupt');
  const inScene = (d, k, id) => B.ordered(d[k].filter((a) => a.sceneId === id));
  const isActor = (a) => ['actor', 'player'].includes(a?.kind);
  function settings(planId, name = '临时场景', mode = 'logic') {
    return {
      id: B.id(),
      planId,
      name,
      mode,
      width: 32,
      height: 18,
      unit: '米',
      grid: 1,
      delta: 0.1,
      seed: '1',
      answers: 'interactive'
    };
  }
  function setupScene(s, planId, mode = 'logic') {
    const d = s.behavior,
      p = B.find(d.behaviorPlans, planId),
      cap = B.find(s.items, d.behaviorBindings.find((a) => a.planId === planId)?.capsuleId);
    if (!p) throw Error('请先选择方案');
    const scene = settings(p.id, p.name + ' · ' + (mode === 'logic' ? '纯逻辑' : '空间测试'), mode);
    return {
      scene,
      objects: [
        {
          id: B.id(),
          name: cap?.title || p.name,
          kind: 'actor',
          x: 8,
          y: 9,
          sceneId: scene.id,
          planId,
          solutionId: p.id,
          ...(cap ? { capsuleId: cap.id } : {})
        }
      ],
      signals: []
    };
  }
  function readScene(d, id) {
    const scene = B.find(d.behaviorScenes, id);
    if (!scene) throw Error('测试场景已移除');
    return structuredClone({
      scene,
      objects: inScene(d, 'behaviorObjects', id),
      signals: inScene(d, 'behaviorSignals', id)
    });
  }
  function saveScene(d, draft, copy = false) {
    const { scene, objects, signals } = structuredClone(draft);
    const rows = { behaviorScenes: [scene], behaviorObjects: objects, behaviorSignals: signals };
    if (copy) {
      scene.order = d.behaviorScenes.reduce((n, r) => Math.max(n, r.order || 0), 0) + 1;
      const resolve = B.cloneRows(d, rows);
      return resolve('behaviorScenes', scene.id);
    }
    const removed = {};
    for (const k of sceneKinds) {
      const next = B.byId(rows[k]);
      removed[k] = new Set(
        inScene(d, k, scene.id)
          .filter((a) => !next.has(a.id))
          .map((a) => a.id)
      );
      const known = B.byId(d[k]);
      d[k] = d[k].map((r) => next.get(r.id) || r).concat(rows[k].filter((r) => !known.has(r.id)));
    }
    B.remove(d, removed);
    return scene.id;
  }
  const actorPlans = (s, o) => o.plans ?? (o.solutionId ? [o.solutionId] : B.activePlans(s, o).map((p) => p.id));
  function signalIssue(d, a, objects) {
    const actor = objects.get(a.receiverId);
    if (!isActor(actor)) return '请指定接收对象';
    if ((a.count ?? 1) < 1 || (a.count > 1 && !a.interval)) return '重复发送需要正数间隔和次数';
    if (a.kind === 'event') {
      if (B.find(d.behaviorInputs, a.eventId)?.kind !== 'event') return '请选择事件';
      try {
        B.payload(d, a.eventId, a.payload);
      } catch (err) {
        return err.message;
      }
    } else if (a.kind === 'value' && !B.accepts(B.find(d.behaviorInputs, a.inputId), a.value))
      return '请核对输入类型与值';
    else if (a.kind === 'sense' && (!a.subjectId || !a.senseId || typeof a.value !== 'boolean'))
      return '请指定感知方式、目标和是否感知';
    else if (a.kind === 'timer' && (!(a.stepId || a.transitionId) || !B.types.seconds(a.value)))
      return '请选择计时来源并填写剩余秒数';
    else if (a.kind === 'state' && !a.stateId) return '请选择状态';
    else if (a.kind === 'enable' && (!a.solutionId || typeof a.value !== 'boolean')) return '请选择要启停的行为';
    else if (a.kind === 'answer' && (!(a.stepId || a.transitionId || a.nodeId) || a.value === undefined))
      return '请选择要回答的判断或动作';
  }
  B.integrity.push(({ behavior: d }, m, check) => {
    for (const k of sceneKinds.slice(1))
      for (const a of d[k]) {
        check(m.behaviorScenes.get(a.sceneId)?.planId === a.planId, '模拟对象和输入必须属于指定测试场景的方案');
        for (const [f, t] of Object.entries(B.references[k]))
          if (t === 'behaviorObjects' && a[f])
            check(m[t].get(a[f]).sceneId === a.sceneId, '不能引用其他测试场景的对象');
        if (a.routeId) check(m.behaviorObjects.get(a.routeId)?.kind === 'route', '模拟对象的路线无效');
        for (const id of a.plans || []) check(m.behaviorPlans.has(id), '模拟对象的方案不存在');
        if (a.eventId) check(m.behaviorInputs.get(a.eventId)?.kind === 'event', '推演输入引用的事件类型不符');
        if (a.initialId && a.solutionId)
          check(
            m.states.get(a.initialId)?.machineId === m.behaviorPlans.get(a.solutionId).mainId,
            '初始状态不属于模拟对象的主图'
          );
        for (const v of a.values || [])
          check(B.accepts(m.behaviorInputs.get(v.inputId), v.value), '模拟对象的参数值类型不符');
        if (k === 'behaviorSignals' && a.kind === 'value' && a.inputId && a.value !== undefined)
          check(B.accepts(m.behaviorInputs.get(a.inputId), a.value), '推演输入的变量类型不符');
      }
    for (const p of d.behaviorPlans) {
      if (p.interruptEventId)
        check(
          m.behaviorInputs.get(p.interruptEventId)?.kind === 'event' &&
            m.behaviorInputs.get(p.interruptEventId).planId === p.id,
          '抢占事件不属于此方案'
        );
      if (p.resumeRuleId)
        check(m.behaviorConditions.get(p.resumeRuleId)?.planId === p.id, '恢复条件不属于此方案');
    }
  });
  B.translators.push((k, r, resolve) => {
    if (k === 'behaviorObjects') {
      if (r.plans) r.plans = r.plans.map((id) => resolve('behaviorPlans', id, 'plans'));
      for (const v of r.values || []) v.inputId = resolve('behaviorInputs', v.inputId, 'inputId');
    }
  });
  B.cleanups.push((d, removed, gone, drop) => {
    for (const k of sceneKinds)
      drop(k, (r) => gone('behaviorPlans', r.planId) || gone('behaviorScenes', r.sceneId));
    for (const k of ['behaviorPlans', ...sceneKinds])
      for (const r of d[k]) {
        for (const [f, kind] of Object.entries(B.references[k])) if (gone(kind, r[f])) delete r[f];
        if (r.values) r.values = r.values.filter((v) => !gone('behaviorInputs', v.inputId));
        if (r.plans) r.plans = r.plans.filter((id) => !gone('behaviorPlans', id));
      }
  });
  function relatedPlans(d, part, include = () => true) {
    const own = B.owners(d),
      ids = new Set();
    for (const k of ['behaviorPlans', 'behaviorSteps', ...sceneKinds.slice(1), ...B.verifyKinds])
      for (const a of part[k] || []) {
        if (!include(k, a)) continue;
        for (const [f, t] of Object.entries(B.references[k]))
          if (a[f] && f !== 'baseId' && t !== 'items') {
            const row = B.find(d[t] || [], a[f]);
            if (row) ids.add(own.plan(t, row));
          }
        for (const id of a.plans || []) ids.add(id);
        for (const v of a.dimensions || []) ids.add(B.find(d.behaviorInputs, v.inputId)?.planId);
        if (k === 'behaviorObjects')
          for (const v of a.values || []) ids.add(B.find(d.behaviorInputs, v.inputId)?.planId);
        if (k === 'behaviorObjects' && a.capsuleId && !a.solutionId && !a.plans)
          for (const b of d.behaviorBindings) if (b.capsuleId === a.capsuleId) ids.add(b.planId);
      }
    ids.delete(undefined);
    return ids;
  }
  B.scopedRows.unshift(({ a, out, plans, scope, keys, wholePlan, all, opt }, phase) => {
    if (all) {
      if (phase === 'select') for (const k of sceneKinds) out[k] = a[k].slice();
      return;
    }
    const include = (k, r) =>
      scope !== 'behaviorScenes' || !sceneKinds.includes(k) || keys.has(r.sceneId || r.id);
    if (phase === 'before' && wholePlan) {
      if (scope === 'behaviorScenes') for (const r of a.behaviorScenes) if (keys.has(r.id)) plans.add(r.planId);
      for (const id of plans) {
        if (!opt.independent && !opt.omitParents) for (const p of B.parents(a, id)) plans.add(p.id);
        for (const key of relatedPlans(a, B.family(a, id, B.historyKinds), include)) plans.add(key);
      }
    }
    if (phase === 'select' && wholePlan)
      for (const k of sceneKinds) out[k] = a[k].filter((r) => plans.has(r.planId) && include(k, r));
    if (phase === 'end' && !wholePlan)
      for (const p of out.behaviorPlans)
        for (const f of ['followId', 'interruptPlanId', 'interruptEventId', 'resumeRuleId']) {
          if (p[f] && !B.find(out[B.references.behaviorPlans[f]], p[f])) delete p[f];
        }
  });
  B.diagnostics.push((s, sc, add) => {
    if (sc.plan?.mainId !== sc.machine?.id) return;
    const d = s.behavior;
    for (const scene of B.planRows(d, 'behaviorScenes', sc.plan.id)) {
      const { objects, signals } = readScene(d, scene.id),
        map = B.byId(objects);
      const warn = (r, text, k = 'behaviorScenes') =>
        B.checkRow(add, '独立推演', k, r, 'lab', scene.name + ' · ' + text, '错误', [r]);
      if (!objects.some(isActor)) warn(scene, '请添加行为主体或玩家');
      for (const o of objects)
        if (o.kind === 'route' && !(o.points?.length >= 2)) warn(o, '路线需要至少两个点', 'behaviorObjects');
      for (const a of signals) {
        const issue = signalIssue(d, a, map);
        if (issue) warn(a, a.name + ' · ' + issue, 'behaviorSignals');
      }
    }
  });
  Object.assign(B, {
    sceneKinds,
    stageTypes,
    signalTypes,
    sampling,
    resumeModes,
    timerPolicies,
    answerModes,
    settings,
    inScene,
    isActor,
    setupScene,
    readScene,
    saveScene,
    actorPlans,
    signalIssue,
    relatedPlans,
    historyKinds: [...B.inheritedKinds, ...sceneKinds]
  });
  B.logicKeys.push(
    'resume',
    'followId',
    'interruptPlanId',
    'interruptEventId',
    'resumeRuleId',
    'sampling',
    'interval',
    'held',
    'timerPolicy',
    'protected',
    'grid',
    'delta',
    'seed',
    'answers',
    'solutionId',
    'routeId',
    'receiverId',
    'subjectId',
    'sourceId',
    'sceneId',
    'time',
    'preset',
    'plans',
    'values',
    'angle',
    'points',
    'blockSight',
    'blockMove',
    'loop',
    'metrics',
    'health',
    'threat'
  );
  B.generation.push(
    '独立推演使用 behaviorScenes（planId、name、mode 为 logic 或 space）、behaviorObjects（同一 planId、sceneId、kind、name、x、y，solutionId 指向运行方案）和 behaviorSignals（同一 planId、sceneId、name、kind、time、receiverId）。time、interval 以秒计，count 包含首次。preset 为 true 时手动点选才发送。条件须连续成立的秒数写 held。步骤 timerPolicy 可选 cancel、keep、pause、restart、object。模拟对象位置属于场景初值。推演现场与日志不随方案回传。'
  );
});
