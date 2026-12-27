'use strict';
(() => {
  const B = window.SB,
    X = window.WorkspaceIO;
  const { check, fingerprint, token, canonical } = X;
  const kind = 'behaviorOverrides';
  const instance = (s, id) => s.levelDesign.objects.find((o) => o.kind === 'instance' && o.id === id);
  function instanceTask(s, opt) {
    const { objectId, planId, goal, source, inputIds = [], allowInitial = false } = opt;
    const o = instance(s, objectId);
    check(o, '请先从关卡实例进入');
    const current = B.effective(s, o),
      local = current.local;
    check(current.plan?.id === planId, '当前方案与实例使用的方案不同，请重新进入');
    const inputs = s.behavior.behaviorInputs.filter(
      (r) => r.planId === planId && B.adjustable(r) && current.values.has(r.id) && inputIds.includes(r.id)
    );
    const states = s.behavior.states.filter((r) => r.machineId === current.machine?.id);
    check(inputs.length || (allowInitial && states.length), '请勾选允许修改的实例参数或初始状态');
    const id = local?.id || B.id();
    const target = { id, objectId, capsuleId: o.capsuleId };
    const fields = [];
    if (inputs.length) {
      fields.push('values');
      target.values = inputs.map((a) => ({ inputId: a.id, value: current.values.get(a.id) }));
    }
    if (allowInitial && states.length) {
      fields.push('initialId');
      target.initialId = current.initialId;
    }
    const rights = [{ k: kind, id, fields, inputIds: inputs.map((a) => a.id) }];
    const record = {
      id: B.id(),
      time: Date.now(),
      kind: 'edit',
      scope: 'instance',
      source,
      planId,
      status: 'open',
      goal: goal.trim(),
      rights,
      objectId,
      capsuleId: o.capsuleId,
      localId: local?.id,
      protected: ['共享方案和胶囊', '其他实例', '其余覆盖'],
      references: { states: states.map((r) => r.id) },
      base: {
        initialId: fingerprint(current.initialId),
        values: Object.fromEntries(inputs.map((a) => [a.id, fingerprint(current.values.get(a.id))]))
      }
    };
    const response = {
      ...X.defaults,
      workspace: 'behavior',
      mode: 'delta',
      source,
      taskId: record.id,
      [kind]: [target]
    };
    const text = [
      record.goal,
      '仅调整实例「' +
        (o.name || o.id) +
        '」的局部覆盖。方案「' +
        current.plan.name +
        '」、所有胶囊和其他实例只读。只返回一份 JSON，保留来源、任务及对象标识。不改的参数可以省略。',
      ...(local?.walk
        ? [
            '本实例已接入关卡走查。以下联动只读。\n' +
              JSON.stringify(
                s.behavior.behaviorLinks
                  .filter((a) => a.overrideId === local.id)
                  .map(({ id, kind, inputId, stateId, stepId, key }) => ({
                    id,
                    kind,
                    inputId,
                    stateId,
                    stepId,
                    key
                  }))
              )
          ]
        : []),
      '允许设置的参数及当前生效值\n' +
        JSON.stringify(
          inputs.map((i) => ({ id: i.id, name: i.name, kind: i.kind, value: current.values.get(i.id) }))
        ),
      ...(fields.includes('initialId')
        ? ['允许设置的初始状态\n' + JSON.stringify(states.map(({ id, name }) => ({ id, name })))]
        : []),
      '返回格式\n' + JSON.stringify(response)
    ].join('\n\n');
    return { record, text };
  }
  function limitInstance(s, d, task, review) {
    const { denied, pick } = review;
    const o = instance(s, task.objectId);
    check(o?.capsuleId === task.capsuleId, '实例或来源胶囊已变化，请重新发起任务');
    const effective = B.effective(s, o),
      local = effective.local;
    check(
      effective.plan?.id === task.planId && (!task.localId || local?.id === task.localId),
      '生效方案或实例覆盖已变化，请重新发起任务'
    );
    const rights = task.rights[0];
    let patch;
    for (const k of X.allowed.behavior) {
      for (const r of d[k]) {
        if (k !== kind || r.id !== rights.id) {
          denied.push(X.labels[k] + ' · ' + (X.name(B.find(s.behavior[k] || s[k] || [], r.id) || r) || r.id));
          continue;
        }
        check(
          (!r.objectId || r.objectId === o.id) && (!r.capsuleId || r.capsuleId === o.capsuleId),
          '任务对应的实例或胶囊不符'
        );
        patch = r;
      }
      d[k] = [];
    }
    check(patch, '没有本实例的覆盖修改');
    const next = { id: local?.id || rights.id, objectId: o.id, capsuleId: o.capsuleId };
    const base = local ? X.baseOf(local) : {};
    for (const key of Object.keys(patch))
      if (!['id', 'objectId', 'capsuleId', 'initialId', 'values'].includes(key))
        denied.push(
          '实例覆盖 · ' + ({ walk: '关卡走查开关', planId: '使用方案', plans: '方案组合' }[key] || key)
        );
    const accept = (key, label, current, value, original) => {
      if (original === fingerprint(value) || !pick(kind, rights.id, key, label, current, value)) return false;
      if (original === fingerprint(current)) return true;
      return X.conflict(review, JSON.stringify([kind, rights.id, key]), label + ' · 本地已更改', current, value);
    };
    if ('initialId' in patch) {
      if (!rights.fields.includes('initialId') || !task.references.states.includes(patch.initialId))
        denied.push('实例初始状态');
      else if (accept('initialId', '实例初始状态', effective.initialId, patch.initialId, task.base.initialId))
        next.initialId = patch.initialId;
    }
    const values = new Map((local?.values || []).map((a) => [a.inputId, a]));
    const seen = new Set();
    for (const a of patch.values || []) {
      if (!rights.inputIds.includes(a.inputId)) {
        denied.push('实例参数 · ' + (B.find(s.behavior.behaviorInputs, a.inputId)?.name || a.inputId));
        continue;
      }
      check(!seen.has(a.inputId), '实例参数不能重复提交');
      seen.add(a.inputId);
      const i = B.find(s.behavior.behaviorInputs, a.inputId);
      check(B.adjustable(i) && effective.values.has(a.inputId), '指定参数已移除或不再允许调整');
      if (
        !accept(
          'value:' + a.inputId,
          i.name + (i.kind === 'time' ? '（秒）' : ''),
          effective.values.get(a.inputId),
          a.value,
          task.base.values[a.inputId]
        )
      )
        continue;
      values.set(a.inputId, { inputId: a.inputId, value: a.value });
      next.values = [...values.values()];
    }
    check(
      seen.size ||
        ('initialId' in patch &&
          rights.fields.includes('initialId') &&
          task.references.states.includes(patch.initialId)),
      '回传没有范围内的实例修改。' + denied.join('、')
    );
    if (next.values || next.initialId) d[kind] = [next];
    d.baseline = local ? { [token(kind, local.id)]: base } : {};
    return review;
  }
  function verifyInstance(task, change) {
    const { before, after, k } = change,
      rights = task.rights[0];
    check(
      k === kind &&
        after &&
        !after.objectSource &&
        after.objectId === task.objectId &&
        after.capsuleId === task.capsuleId &&
        after.planId === before?.planId &&
        after.walk === before?.walk &&
        canonical(after.plans) === canonical(before?.plans),
      '回传会间接修改实例范围外的内容'
    );
    const others = (a) => (a?.values || []).filter((v) => !rights.inputIds.includes(v.inputId));
    check(
      canonical(others(before)) === canonical(others(after)) &&
        (rights.fields.includes('initialId') || before?.initialId === after.initialId),
      '回传会修改受保护的实例配置'
    );
  }
  Object.assign(B, { instanceTask, limitInstance, verifyInstance });
})();
