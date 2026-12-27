'use strict';
(() => {
  const B = window.SB,
    X = window.WorkspaceIO;
  const { check, token, fingerprint } = X;
  const fields = {
    text: ['name', 'description', 'text', ...B.textKeys],
    rules: [
      'trigger',
      'eventId',
      'condition',
      'inputId',
      'op',
      'compareId',
      'value',
      'seconds',
      'secondsId',
      'priority',
      'order',
      'draft',
      'final',
      'from',
      'to',
      'initialId',
      'kind',
      'capsuleId',
      ...B.logicKeys
    ],
    layout: ['x', 'y', 'curve', 'bends', ...B.layoutKeys]
  };
  for (const k of Object.keys(fields)) fields[k] = [...new Set(fields[k])];
  const editable = [
    'behaviorPlans',
    'machines',
    'states',
    'transitions',
    'behaviorSteps',
    'behaviorInputs',
    'behaviorMarks',
    ...B.copyKinds.filter((k) => !B.privateCollections.includes(k))
  ];
  const privacy = new Set([
    'notes',
    'reason',
    'stamp',
    'tags',
    'attrs',
    'summary',
    'appearance',
    'engineRefs',
    'mappingColor',
    'profiles',
    'objectSource'
  ]);
  const hidden = (k, opt) =>
    k === 'behaviorReviews' ||
    B.privateCollections.includes(k) ||
    (['behaviorOverrides', 'behaviorLinks'].includes(k) && !opt.includeLevel) ||
    (B.testKinds.includes(k) && opt.includeCases === false) ||
    (B.sceneKinds.includes(k) && opt.includeScenes === false) ||
    (['items', 'groups'].includes(k) && opt.includeCapsules === false);
  function context(s, opt) {
    // Remove optional sources before following references. A hidden scene must not pull in
    // a private participant's capsule or another plan through the dependency walk.
    const behavior = { ...s.behavior };
    for (const k of B.collections) if (hidden(k, opt)) behavior[k] = [];
    const data = X.exportData({ ...s, behavior }, 'behavior', { ...opt, omitHistory: true });
    const out = {};
    for (const k of X.allowed.behavior) {
      if (hidden(k, opt) || !data[k]?.length) continue;
      const publicFields = { items: ['id', 'title', 'groupId'], groups: ['id', 'name', 'fixedRole'] }[k];
      out[k] = data[k].map((r) =>
        Object.fromEntries(
          Object.entries(r).filter(([f]) => (publicFields ? publicFields.includes(f) : !privacy.has(f)))
        )
      );
    }
    return out;
  }
  // A field used as a reference in a case can identify the owner of a different record.
  function fixedOwner(k, f) {
    return (
      ['sceneId', 'caseId', 'planId', 'machineId'].includes(f) ||
      (k === 'behaviorExperiments' && f === 'profiles') ||
      (k === 'behaviorCells' && ['rowId', 'columnId'].includes(f)) ||
      (k === 'behaviorSteps' && ['stateId', 'transitionId'].includes(f)) ||
      (k === 'behaviorArgs' && ['stateId', 'nodeId', 'stepId', 'portId'].includes(f))
    );
  }
  function ownership(index, k, r) {
    const own = [index.plan(k, r), index.chart(k, r), r.stateId, r.transitionId];
    if (r.sceneId) own.push(r.sceneId);
    if (r.caseId) own.push(r.caseId);
    if (B.chartRows.includes(k)) own.push(r.nodeId, r.stepId, r.portId, r.rowId, r.columnId, r.parentId);
    return fingerprint(own);
  }
  function users(s, planId) {
    const d = s.behavior;
    const bound = d.behaviorBindings.filter((b) => b.planId === planId);
    const ids = new Set(bound.map((b) => b.capsuleId));
    const override = new Map(
      d.behaviorOverrides.filter((a) => !a.objectSource).map((a) => [a.objectId, a.planId])
    );
    return [
      ...bound.map((b) => [b.id, b.capsuleId, b.primary]),
      ...s.levelDesign.objects
        .filter((o) => ids.has(o.capsuleId))
        .map((o) => [o.id, o.capsuleId, override.get(o.id)])
    ];
  }
  const rules =
    B.generation.join('\n') +
    '\n' +
    'behaviorPlans 是行为方案，mainId 指向主图。machines 用 planId 指向方案，initialId 指向图内状态。states 写 machineId、name，x、y 为左上角。transitions 需 machineId、from、to。trigger 为 event、condition、delay、timeout 或 result。eventId 引用 behaviorInputs 中的 event。跨方案的公共事件仅按双方明确填写的 sharedKey 对应，接收对象由发送步骤指定。seconds 为非负秒数。secondsId 优先引用当前方案的时间参数，进状态或收到延迟事件时读取生效值。condition 为 always、manual、draft、compare、group 或 expression。group 通过 ruleId 引用命名条件，expression 通过 expression 写布尔公式。比较时用 inputId 指向参数，op 用 eq、ne、lt、lte、gt、gte，右值为 value 或 compareId。优先级 priority 大者优先，同级按 order 升序。behaviorSteps 用 stateId 和 enter、during、exit、interrupt，或用 transitionId 和 effect。kind 可选 ' +
    Object.keys(B.operations).join('、') +
    '。引用胶囊用 capsuleId，不得创建画布实例。';
  function task(s, options) {
    const {
      goal,
      source,
      planId,
      machineId,
      ids = [],
      edgeIds = [],
      kind = 'edit',
      scope = ['cases', 'extend'].includes(kind) ? 'behaviorPlans' : 'selection',
      categories = ['text', 'rules'],
      includeChecks = true,
      includeInputs = true,
      allowedFields
    } = options;
    check(goal?.trim(), '请输入任务目标');
    const fresh = kind === 'new',
      d = s.behavior,
      own = B.owners(d);
    check(fresh || B.find(d.behaviorPlans, planId), '请先选择方案');
    check(source, '请先确定工程来源');
    if (kind === 'edit' && scope === 'instance') return B.instanceTask(s, options);
    const addCases = kind === 'cases',
      extend = kind === 'extend';
    check(!(addCases || extend) || scope === 'behaviorPlans', '新增内容只能写入明确选定的当前方案');
    const visibility = {
      includeLevel: options.includeLevel,
      includeCapsules: options.includeCapsules,
      includeCases: addCases || options.includeCases !== false,
      includeScenes: addCases || options.includeCases !== false || options.includeScenes !== false
    };
    const additions = addCases
      ? ['behaviorCases', 'behaviorExpectations', ...B.sceneKinds]
      : extend
        ? editable.filter((k) => k !== 'behaviorPlans' && !hidden(k, visibility))
        : [];
    const rights = [],
      base = {},
      owners = {},
      keys = new Set(ids),
      edges = new Set(edgeIds);
    const allowed = new Set(allowedFields || categories.flatMap((k) => fields[k] || []));
    if (!fresh && kind !== 'analysis' && !addCases) {
      for (const t of d.transitions) if (keys.has(t.from) && keys.has(t.to)) edges.add(t.id);
      for (const k of editable)
        for (const r of d[k]) {
          if (own.plan(k, r) !== planId || hidden(k, visibility)) continue;
          const selected =
            scope === 'behaviorPlans' ||
            (scope === 'machines' && own.chart(k, r) === machineId) ||
            (scope === 'selection' &&
              ((B.selectedKinds.includes(k) && keys.has(r.id)) ||
                (k === 'behaviorCells' && keys.has(r.rowId)) ||
                (k === 'behaviorArgs' && keys.has(r.nodeId)) ||
                (k === 'transitions' && edges.has(r.id)) ||
                (k === 'behaviorSteps' && (keys.has(r.stateId) || edges.has(r.transitionId)))));
          if (!selected) continue;
          const writable = Object.keys(B.fields[k]).filter(
            (f) =>
              ((B.sceneKinds.includes(k) || B.testKinds.includes(k)) &&
              ['x', 'y', 'width', 'height', 'w', 'h'].includes(f)
                ? allowedFields
                  ? allowed.has(f)
                  : categories.includes('rules')
                : allowed.has(f)) &&
              !fixedOwner(k, f) &&
              !(k === 'machines' && f === 'kind') &&
              !(k === 'behaviorInputs' && f === 'kind') &&
              !(k === 'behaviorMarks' && f === 'kind')
          );
          if (writable.length) {
            rights.push({ k, id: r.id, fields: writable });
            owners[token(k, r.id)] = ownership(own, k, r);
            base[token(k, r.id)] = Object.fromEntries(writable.map((f) => [f, fingerprint(r[f])]));
          }
        }
    }
    check(
      fresh || kind === 'analysis' || additions.length || rights.length,
      '请先选中可修改的内容，或扩大任务范围'
    );
    const record = {
      id: B.id(),
      goal: goal.trim(),
      time: Date.now(),
      source,
      planId,
      kind,
      scope,
      status: 'open',
      rights,
      additions,
      base,
      owners,
      users: fingerprint(users(s, planId)),
      references: {},
      protected: []
    };
    const rows = fresh ? {} : context(s, { scope: 'behaviorPlans', ids: [planId], ...visibility });
    // Tell collaborators about indirect restrictions before they start. Recompute them on return
    // because new callers, derived plans or shared events might have appeared in the meantime.
    const guard = B.taskGuard(d, record),
      byKey = new Map(),
      readOnly = [];
    const scopes = rights
      .map((a) => {
        if (!byKey.has(a.k)) byKey.set(a.k, B.byId(d[a.k]));
        const message = guard.check(a.k, byKey.get(a.k).get(a.id));
        const permitted = a.fields.filter(
          (f) => (!message || X.behaviorPosition(a.k, f)) && !guard.inherited(a.k, a.id, f)
        );
        if (permitted.length !== a.fields.length)
          readOnly.push({ k: a.k, id: a.id, reason: message || '间接影响派生方案' });
        return { ...a, fields: permitted };
      })
      .filter((a) => a.fields.length);
    record.rights = scopes;
    if (readOnly.length)
      record.restrictions = Object.fromEntries(readOnly.map((a) => [token(a.k, a.id), a.reason]));
    const writable = new Set(scopes.map((a) => token(a.k, a.id)));
    for (const [k, list] of Object.entries(rows)) {
      record.references[k] = list.map((r) => r.id);
      for (const r of list) if (!writable.has(token(k, r.id))) record.protected.push(token(k, r.id));
    }
    if (!includeInputs) {
      for (const i of rows.behaviorInputs || []) delete i.value;
      for (const k of ['behaviorOverrides', 'behaviorObjects']) for (const r of rows[k] || []) delete r.values;
    } else {
      const values = (rows.behaviorInputs || [])
        .filter((i) => i.scope === 'attribute' && i.capsuleId && visibility.includeCapsules !== false)
        .map((i) => ({ inputId: i.id, ...B.attribute(s, i) }));
      if (values.length) rows.attributeValues = values;
    }
    const result = {
      ...X.defaults,
      workspace: 'behavior',
      mode: fresh ? 'full' : 'delta',
      taskId: record.id,
      source
    };
    const response = fresh ? { ...B.minimal(), ...result } : result;
    const sections = [
      record.goal,
      rules,
      kind === 'analysis'
        ? '只返回分析报告。指出原因、证据和待确认事项，不要提交修改。'
        : fresh
          ? '只新建一份独立行为方案。用全新的标识，不改现有内容，不附带胶囊或关卡。示例结构如下。'
          : (additions.length
              ? '仅可在方案 ' +
                planId +
                ' 中使用新标识添加 ' +
                additions.join('、') +
                '。不接受新继承、跨方案挂接或删除。'
              : '不得新增、删除或改写依赖。') +
            '已有对象只能提交以下可改字段，省略字段保留原值。返回时保留 taskId 与 source。\n' +
            JSON.stringify(scopes),
      ...(readOnly.length
        ? ['以下对象涉及其他使用方，除上方明确授权的字段外保持只读。\n' + JSON.stringify(readOnly)]
        : []),
      ...(kind === 'analysis' ? [] : ['返回格式\n' + JSON.stringify(response)]),
      ...(fresh ? [] : ['当前方案及只读依赖\n' + JSON.stringify(rows)]),
      ...(kind === 'analysis' && options.evidence
        ? [
            '以下为本机截取的推演证据。逐项区分已确认的事实、推断和待验证的假设。标出时间和依据，提出最小复现实验，不能直接提交修改。\n' +
              JSON.stringify(options.evidence)
          ]
        : []),
      ...(includeChecks && !fresh
        ? [
            '当前行为检查\n' +
              JSON.stringify(
                B.checks(s)
                  .filter(
                    (c) =>
                      c.planId === planId &&
                      (!c.focusKind || !hidden(c.focusKind, visibility)) &&
                      (!c.focusId || record.references[c.focusKind]?.includes(c.focusId))
                  )
                  .map(({ rule, message, stateId, transitionId }) => ({ rule, message, stateId, transitionId }))
              )
          ]
        : [])
    ];
    return { record, text: sections.join('\n\n') };
  }
  function restrict(s, d, opt) {
    const task = opt.behaviorTask;
    check(task?.status === 'open', '请在「AI 任务」中选择对应的未完成任务');
    check(task.kind !== 'analysis', '分析任务只接收报告。如需修改，请新建修改任务');
    check(
      d.workspace === 'behavior' &&
        d.source === task.source &&
        task.source === (s.exchange?.source || opt.source) &&
        d.taskId === task.id,
      '任务标识、来源或工作区不符'
    );
    check(
      (!opt.mode || opt.mode === 'merge') && !opt.copy && !Object.keys(opt.matches || {}).length,
      'AI 回传不能改为替换、另建副本或更换匹配'
    );
    check(!opt.origin && !opt.revisit, '请按原任务接收修改');
    const fresh = task.kind === 'new';
    check(
      fresh ? d.mode === 'full' && d.behaviorPlans.length === 1 : d.mode === 'delta',
      '本次任务的回传模式或方案数量不符'
    );
    if (!fresh && task.scope !== 'instance')
      check(fingerprint(users(s, task.planId)) === task.users, '方案使用方已变化，请复核共享范围并重新发起任务');
    const review = B.reviewTask(s, opt),
      { denied, pick } = review,
      rights = new Map(
        task.rights.map((r) => [token(r.k, r.id), new Set(r.fields.filter((f) => !fixedOwner(r.k, f)))])
      );
    const maps = Object.fromEntries(X.allowed.behavior.map((k) => [k, B.byId(s.behavior[k] || s[k])]));
    for (const [k, list] of Object.entries(d.delete || {}))
      for (const id of list) denied.push('删除 ' + X.labels[k] + ' · ' + id);
    delete d.delete;
    if (task.scope === 'instance') return B.limitInstance(s, d, task, review);
    const extra = new Map(),
      hasNew = (k, id) => extra.get(k)?.has(id),
      referenced = (k, id) => hasNew(k, id) || (!fresh && task.references[k]?.includes(id) && maps[k]?.has(id)),
      own = B.owners(s.behavior);
    for (const k of editable) {
      if (!fresh && !task.additions?.includes(k)) continue;
      const ids = new Set();
      extra.set(k, ids);
      for (const r of d[k]) {
        if (
          maps[k].has(r.id) ||
          task.references[k]?.includes(r.id) ||
          r.baseId ||
          r.ownFields ||
          r.unset ||
          B.hints(k).some(([hint]) => r[hint])
        )
          continue;
        if (
          !fresh &&
          B.inheritedKinds.includes(k) &&
          s.behavior.behaviorPlans.some((p) => p.baseId === task.planId)
        ) {
          denied.push(X.labels[k] + ' · 新增内容会间接改动受保护的派生方案');
          continue;
        }
        ids.add(r.id);
      }
    }
    for (const k of X.allowed.behavior) {
      const safe = [];
      for (const r of d[k]) {
        const t = token(k, r.id),
          title = X.labels[k] + ' · ' + (X.name(maps[k].get(r.id) || r) || r.id),
          original = maps[k].get(r.id);
        if (hasNew(k, r.id)) {
          const reason = review.guards.check(k, r);
          check(!reason, '新增内容会影响任务范围外的使用方 · ' + reason);
          B.translate(k, structuredClone(r), (target, key) => {
            check(
              referenced(target, key),
              (fresh ? '新方案不可修改或借用任务外的对象' : '新增内容缺少可用依赖') + ' · ' + key
            );
            return key;
          });
          safe.push(r);
          continue;
        }
        const allowed = rights.get(t);
        if (!allowed || !original) {
          const reason = task.restrictions?.[t];
          denied.push(title + (allowed ? ' · 本地已删除' : reason ? ' · ' + reason : ''));
          continue;
        }
        if (task.owners[t] !== ownership(own, k, original)) {
          denied.push(title + ' · 所属方案、图或步骤位置已变化');
          continue;
        }
        const next = { id: r.id };
        const choose = (f, v) => {
          const label = X.labels[k] + ' · ' + (X.name(original) || r.id);
          if (task.base[t]?.[f] === fingerprint(v) || X.canonical(original[f]) === X.canonical(v)) {
            review.unchanged = true;
            return false;
          }
          return pick(k, r.id, f, label, original[f], v);
        };
        for (const [f, v] of Object.entries(r))
          if (f !== 'id') {
            if (f === 'unset') {
              const names = v.filter((a) => allowed.has(a) && choose(a, undefined));
              for (const key of v) if (!allowed.has(key)) denied.push(title + ' · 清除 ' + key);
              if (names.length) next.unset = names;
              continue;
            }
            const ref = B.references[k]?.[f];
            const listKind = { plans: 'behaviorPlans', states: 'states', caseIds: 'behaviorCases' }[f];
            const nested = listKind
              ? v.some((id) => !referenced(listKind, id))
              : ((k === 'behaviorObjects' && f === 'values') ||
                  (k === 'behaviorExperiments' && f === 'dimensions')) &&
                Array.isArray(v) &&
                v.some((a) => !referenced('behaviorInputs', a.inputId));
            if (!allowed.has(f) || nested || (v && ref && !referenced(ref, v)))
              denied.push(title + ' · ' + (B.taskLabels?.[f] || f));
            else if (choose(f, v)) next[f] = v;
          }
        if (Object.keys(next).length > 1) safe.push(next);
      }
      d[k] = safe;
    }
    check(
      editable.some((k) => d[k].length) || review.picks.length || review.unchanged,
      '回传没有范围内的修改。' + denied.join('、')
    );
    d.baseline = task.base;
    return review;
  }
  function verify(s, c, review) {
    const { denied, picks, conflicts, problems } = review;
    c.conflicts.push(...conflicts);
    c.problems.push(...problems);
    c.counts['冲突'] = c.conflicts.length;
    c.taskChoices = picks;
    const task = c.opt.behaviorTask;
    const rights = new Map(task.rights.map((a) => [token(a.k, a.id), a.fields]));
    for (const change of c.changes)
      if (change.action !== '复用') {
        const { k, id, before, after } = change;
        if (task.scope === 'instance') {
          B.verifyInstance(task, change);
          continue;
        }
        if (task.kind === 'new') {
          check(!before && after && editable.includes(k) && c.included[k].has(id), '新增任务不能改动已有设计');
          continue;
        }
        if (!before && task.additions?.length) {
          B.checkAdded(c, task, change);
          continue;
        }
        const allowed = rights.get(token(k, id));
        if (before && after && B.diffKeys(before, after).some((f) => !X.behaviorPosition(k, f))) {
          const reason = review.guards.check(k, after);
          check(!reason, '回传会影响受保护的设计 · ' + reason);
        }
        check(before && after && allowed, '回传会间接改动受保护的' + X.labels[k] + ' · ' + id);
        for (const f of new Set([...Object.keys(before), ...Object.keys(after)]))
          if (X.canonical(before[f]) !== X.canonical(after[f]))
            check(
              (allowed.includes(f) && !fixedOwner(k, f)) ||
                (f === 'ownFields' &&
                  (before.baseId || before.baseRef) &&
                  (after.ownFields || []).every(
                    (field) => before.ownFields?.includes(field) || allowed.includes(field)
                  )),
              '越界字段 · ' + k + ' · ' + f
            );
      }
    c.denied = denied;
    c.taskChecks = B.checks(c.result).filter((a) =>
      task.kind === 'new' ? c.included.behaviorPlans.has(a.planId) : a.planId === task.planId
    );
  }
  const prefix = 'kapsule.behavior.task.';
  function records(project) {
    const list = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k?.startsWith(prefix)) continue;
        try {
          const a = JSON.parse(localStorage.getItem(k));
          if (a?.project === project && k === prefix + a.id) list.push(a);
        } catch {}
      }
    } catch {}
    return list.sort((a, b) => b.time - a.time);
  }
  function saveTask(project, record, status = record.status) {
    localStorage.setItem(prefix + record.id, JSON.stringify({ ...record, project, status }));
  }
  function deleteTask(id) {
    localStorage.removeItem(prefix + id);
  }
  Object.assign(B, { rules, task, context, restrict, verify, records, saveTask, deleteTask, taskFields: fields });
})();
