'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  // The binding belongs to a concrete level instance. Event definitions stay on the plan.
  const directions = {
    event: '关卡发来事件',
    set: '关卡设置参数',
    start: '关卡启动行为',
    stop: '关卡停止行为',
    emit: '向关卡发出事件',
    enter: '进入状态时报告',
    exit: '离开状态时报告',
    point: '移向本层坐标',
    object: '指定本层对象',
    player: '实时跟踪玩家'
  };
  const backTo = {
    leave: '离开位置',
    nearest: '最近路线点',
    next: '下一个路线点',
    start: '路线起点',
    spawn: '实例出生位置'
  };
  const motions = {
    move: '移向目标',
    follow: '跟随目标',
    search: '搜索最后发现位置',
    flee: '逃离目标',
    return: '返回巡逻',
    pause: '暂停移动'
  };
  const failures = { stop: '停止并报告结果', retry: '定期重试', return: '尝试返回巡逻' };
  const locationLink = (a) => ['point', 'object', 'player'].includes(a.kind);
  const inputLink = (a) => ['event', 'set', 'start', 'stop'].includes(a.kind);
  const movable = (a) => a && ['move', 'route', 'distance', 'face'].includes(a.kind);
  const adjustable = (i) => i && i.kind !== 'event' && (!i.scope || i.scope === 'parameter');
  // Compare actors under the same scene. Freeze typed values, never a live link to a level or its coordinates.
  const profileInput = (i) =>
    i &&
    (adjustable(i) || i.scope === 'attribute') &&
    !['event', 'capsule', 'object', 'objects'].includes(i.kind);
  function levelProfiles(s, planId) {
    const d = s.behavior,
      result = [];
    const params = d.behaviorInputs.filter((i) => i.planId === planId && profileInput(i));
    for (const o of s.levelDesign.objects) {
      if (o.kind !== 'instance' || !o.capsuleId) continue;
      const config = B.effective(s, o);
      if (config.plan?.id !== planId) continue;
      const floor = B.find(s.levelDesign.floors, o.floorId);
      const level = B.find(s.levelDesign.levels, floor?.levelId);
      const title = o.name || B.find(s.items, o.capsuleId)?.title || o.id;
      const name = [level?.name, floor?.name, title].filter(Boolean).join(' · ');
      const values = [];
      for (const i of params) {
        const value = config.values.get(i.id);
        if (B.accepts(i, value)) values.push({ inputId: i.id, value: structuredClone(value) });
      }
      result.push({ name, ...(config.initialId ? { initialId: config.initialId } : {}), values });
    }
    return result;
  }
  B.extend('behaviorOverrides', { walk: 'boolean' });
  const travelFields = {
    travel: Object.keys(motions),
    backTo: Object.keys(backTo),
    turnSpeed: 'positive',
    tolerance: 'seconds',
    replan: 'positive',
    onFailure: Object.keys(failures)
  };
  B.extend('behaviorSteps', travelFields);
  B.logicKeys.push(...Object.keys(travelFields));
  B.register(
    'behaviorLinks',
    '关卡行为联动',
    {
      overrideId: 'id',
      planId: 'id',
      kind: Object.keys(directions),
      key: 'name',
      enabled: 'boolean',
      inputId: 'ref',
      value: 'value',
      payload: 'props',
      stateId: 'ref',
      stepId: 'ref',
      objectId: 'ref',
      objectSource: 'ref',
      px: 'number',
      py: 'number'
    },
    ['overrideId', 'planId', 'kind'],
    {
      overrideId: 'behaviorOverrides',
      planId: 'behaviorPlans',
      inputId: 'behaviorInputs',
      stateId: 'states',
      stepId: 'behaviorSteps',
      objectId: 'objects'
    },
    false
  );
  function linkProblem(d, r, index = B.owners(d)) {
    const owner = B.find(d.behaviorOverrides, r.overrideId);
    if (
      !owner ||
      !d.behaviorBindings.some((b) => B.subjectKey(b) === B.subjectKey(owner) && b.planId === r.planId)
    )
      return '联动需要实例已关联的行为方案';
    if (locationLink(r)) {
      const step = B.find(d.behaviorSteps, r.stepId);
      if (
        !movable(step) ||
        step.kind === 'route' ||
        ['pause', 'return'].includes(step.travel) ||
        index.plan('behaviorSteps', step) !== r.planId
      )
        return '请选择本方案的移动步骤';
      if (r.kind === 'point' && (!Number.isFinite(r.px) || !Number.isFinite(r.py))) return '请指定本层坐标';
      if (r.kind === 'object' && !r.objectId) return '请指定本层对象';
    } else if (!r.key?.trim()) return '请填写关卡自定义事件名';
    if (['enter', 'exit'].includes(r.kind)) {
      if (!r.stateId || index.plan('states', { stateId: r.stateId }) !== r.planId) return '请选择本方案的状态';
    }
    if (['event', 'emit', 'set'].includes(r.kind)) {
      const i = B.find(d.behaviorInputs, r.inputId);
      if (!i || i.planId !== r.planId) return '请选择本方案的事件或参数';
      if (r.kind === 'set') {
        if (!adjustable(i) || !B.accepts(i, r.value)) return '只能给允许调整的实例参数设置同类型的值';
      } else if (i.kind !== 'event') return '请选择行为事件';
      else if (r.kind === 'event') {
        try {
          B.payload(d, i.id, r.payload);
        } catch (err) {
          return err.message;
        }
      }
    }
    if ((r.objectId || r.objectSource) && r.kind !== 'object') return '仅指定对象可以引用关卡对象';
  }
  B.integrity.push(({ behavior: d }, maps, check) => {
    const index = B.owners(d),
      targets = new Set();
    for (const a of d.behaviorLinks) {
      const reason = linkProblem(d, a, index);
      check(!reason, '关卡行为联动 · ' + reason);
      if (locationLink(a) && a.enabled !== false) {
        const key = JSON.stringify([a.overrideId, a.stepId]);
        check(!targets.has(key), '同一实例的同一移动步骤只能启用一个目的地');
        targets.add(key);
      }
      if (a.objectId && !a.objectSource) {
        const from = maps.behaviorOverrides.get(a.overrideId);
        check(
          from.objectSource || maps.objects.get(a.objectId).floorId === maps.objects.get(from.objectId)?.floorId,
          '移动目标不在实例所在空间层'
        );
      }
    }
  });
  B.cleanups.push((d, removed, gone, drop) =>
    drop('behaviorLinks', (r) =>
      Object.entries(B.references.behaviorLinks).some(([key, k]) => k !== 'objects' && gone(k, r[key]))
    )
  );
  function repairLinks(s, keep) {
    const d = s.behavior,
      refs = B.byId(d.behaviorOverrides),
      objects = B.byId(s.levelDesign.objects);
    d.behaviorLinks = d.behaviorLinks.filter((a) => {
      if (keep?.has(a.id)) return true;
      const parent = refs.get(a.overrideId);
      if (
        !parent ||
        !d.behaviorBindings.some((b) => B.subjectKey(b) === B.subjectKey(parent) && b.planId === a.planId)
      )
        return false;
      if (a.objectId && !a.objectSource && !parent.objectSource) {
        const o = objects.get(a.objectId);
        return o && o.floorId === objects.get(parent.objectId)?.floorId;
      }
      const step = B.find(d.behaviorSteps, a.stepId);
      return !a.stepId || (movable(step) && step.kind !== 'route' && !['pause', 'return'].includes(step.travel));
    });
  }
  B.scopedRows.push(({ a, out, plans, wholePlan, all }, phase) => {
    if (phase !== 'end' || !wholePlan) return;
    const inside = new Set(out.behaviorOverrides.map((r) => r.id));
    out.behaviorLinks = a.behaviorLinks.filter((r) => inside.has(r.overrideId) && (all || plans.has(r.planId)));
  });
  B.diagnostics.push((s, sc, add) => {
    const d = s.behavior;
    if (!sc.machine || sc.plan?.mainId !== sc.machine?.id) return;
    const items = B.byId(s.items || []);
    for (const r of d.behaviorOverrides) {
      if ((r.planId || B.defaultPlan(d, r.capsuleId, r.capsuleRef)) !== sc.plan.id) continue;
      const o = B.find(s.levelDesign.objects, r.objectId);
      for (const v of B.overrideCapsules(r, sc.inputMap))
        if (!items.has(v.value))
          add('ref-override-' + r.id + '-' + v.inputId,
            (o?.name || r.objectId) + ' 的「' + sc.inputMap.get(v.inputId).name + '」引用的胶囊已失效，请重新选择。',
            null, null, '错误');
      if (!r.walk) continue;
      if (r.objectSource || !o) {
        add('level-' + r.id, '实例联动待解析 · ' + r.objectId);
        continue;
      }
      const title = o.name || r.objectId;
      if (!window.LD.placed(o)) add('level-' + r.id, title + ' 尚未布置，走查不会启动行为');
      const local = d.behaviorLinks.filter((a) => a.overrideId === r.id && a.enabled !== false);
      const owner = B.owners(d),
        route = s.levelDesign.patrols.some((p) => p.objectId === o.id && p.enabled !== false);
      for (const a of d.behaviorSteps) {
        if (!movable(a) || owner.plan('behaviorSteps', a) !== sc.plan.id) continue;
        if (!route && (a.kind === 'route' || (a.travel === 'return' && a.backTo !== 'spawn')))
          add('patrol-' + r.id + a.id, title + ' 缺少启用的巡逻路线', B.find(d.states, a.stateId));
      }
      const floor = B.find(s.levelDesign.floors, o.floorId);
      const triggers = s.levelDesign.triggers.filter((t) => t.levelId === floor?.levelId && t.enabled !== false);
      for (const a of local) {
        if (a.objectSource) add('target-' + a.id, title + ' 的移动目标待解析 · ' + a.objectId);
        else if (
          !locationLink(a) &&
          !inputLink(a) &&
          !triggers.some((t) => t.event.type === 'custom' && t.event.key === a.key)
        )
          add(
            'listener-' + a.id,
            title + ' 发出的「' + a.key + '」还没有关卡触发器接收',
            B.find(d.states, a.stateId),
            null,
            '提示'
          );
      }
    }
  });
  B.generation.push(
    '关卡实例通过 behaviorOverrides.walk 明确启用联合推演。behaviorLinks 的 overrideId 和 planId 绑定实例与方案，key 对应关卡自定义事件。event、set、start、stop 为关卡输入，emit、enter、exit 为输出，point、object、player 为步骤指定本地目标。仅同名不会联动。移动步骤用 travel、backTo、turnSpeed、tolerance、replan、onFailure 配置。'
  );
  Object.assign(B, {
    levelProfiles,
    profileInput,
    directions,
    backTo,
    motions,
    failures,
    locationLink,
    inputLink,
    movable,
    adjustable,
    linkProblem,
    repairLinks
  });
});
