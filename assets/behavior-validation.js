'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const string = (v) => typeof v === 'string',
    num = Number.isFinite;
  const validId = (v) => string(v) && v.trim() && !['constructor', '__proto__', 'prototype'].includes(v);
  const object = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const accepts = (i, v) => B.acceptsValue(i, v);
  const text = 'text',
    bool = 'boolean',
    number = 'number',
    value = 'value',
    required = 'id',
    ref = 'ref',
    name = 'name';
  // Keep the wire format and the editor's data vocabulary identical. Empty references can represent drafts.
  const fields = {
    behaviorPlans: { name, mainId: ref, notes: text, favorite: bool },
    machines: {
      planId: required,
      name,
      initialId: ref,
      order: number,
      folder: text,
      favorite: bool,
      notes: text
    },
    behaviorInputs: {
      planId: required,
      name,
      kind: ['event', 'flag', 'number'],
      value,
      capsuleId: ref,
      notes: text
    },
    states: {
      machineId: required,
      name,
      x: number,
      y: number,
      final: bool,
      draft: bool,
      notes: text,
      description: text,
      locked: bool,
      expanded: bool,
      linkId: ref,
      capsuleId: ref
    },
    transitions: {
      machineId: required,
      from: required,
      to: required,
      trigger: ['event', 'condition', 'timeout', 'delay'],
      condition: ['always', 'compare', 'manual', 'draft'],
      eventId: ref,
      inputId: ref,
      compareId: ref,
      capsuleId: ref,
      op: ['eq', 'ne', 'gt', 'gte', 'lt', 'lte'],
      value,
      seconds: 'seconds',
      secondsId: ref,
      priority: number,
      order: number,
      description: text,
      notes: text,
      draft: bool,
      bends: 'points',
      curve: number
    },
    behaviorSteps: {
      when: ['enter', 'during', 'exit', 'effect'],
      stateId: ref,
      transitionId: ref,
      kind: ['describe', 'emit', 'set'],
      text,
      capsuleId: ref,
      inputId: ref,
      value,
      order: number,
      draft: bool
    },
    behaviorBindings: { planId: required, capsuleId: ref, primary: bool },
    behaviorOverrides: {
      capsuleId: ref,
      objectSource: ref,
      objectId: required,
      planId: ref,
      initialId: ref,
      values: 'overrides'
    },
    behaviorMarks: {
      machineId: required,
      kind: ['note', 'zone', 'bookmark'],
      name,
      x: number,
      y: number,
      w: 'positive',
      h: 'positive',
      zoom: 'positive',
      notes: text,
      members: 'ids',
      collapsed: bool,
      color: 'color'
    },
    behaviorReviews: {
      machineId: required,
      stateId: ref,
      transitionId: ref,
      rule: name,
      stamp: name,
      status: ['confirm', 'ignore'],
      reason: text
    }
  };
  for (const k of B.collections) {
    if (B.references[k].capsuleId) fields[k].capsuleRef = 'external';
    if (B.chartFields[k]) fields[k].chartRef = 'external';
  }
  const needs = {
    behaviorPlans: ['name'],
    machines: ['name', 'planId'],
    behaviorInputs: ['name', 'planId', 'kind'],
    states: ['name', 'machineId', 'x', 'y'],
    transitions: ['machineId', 'from', 'to'],
    behaviorSteps: ['when'],
    behaviorBindings: ['planId', 'capsuleId'],
    behaviorOverrides: ['objectId', 'capsuleId'],
    behaviorMarks: ['machineId', 'kind', 'name', 'x', 'y'],
    behaviorReviews: ['machineId', 'rule', 'stamp', 'status']
  };
  const check = (ok, message) => {
    if (!ok) throw Error(message);
  };
  const types = {
    id: validId,
    ref: (v) => v === '' || validId(v),
    text: string,
    name: (v) => string(v) && v.trim(),
    number: num,
    seconds: (v) => num(v) && v >= 0,
    positive: (v) => num(v) && v > 0,
    boolean: (v) => typeof v === 'boolean',
    external: (v) =>
      object(v) &&
      Object.keys(v).length === 3 &&
      validId(v.source) &&
      validId(v.key) &&
      string(v.name) &&
      v.name.trim(),
    value: (v) => num(v) || typeof v === 'boolean',
    color: (v) => string(v) && /^#[0-9a-f]{6}$/i.test(v),
    points: (v) => Array.isArray(v) && v.every((a) => Array.isArray(a) && a.length === 2 && a.every(num)),
    ids: (v) => Array.isArray(v) && v.every(validId) && new Set(v).size === v.length,
    overrides: (v) =>
      Array.isArray(v) &&
      v.every((a) => object(a) && Object.keys(a).length === 2 && validId(a.inputId) && types.value(a.value)) &&
      new Set(v.map((a) => a.inputId)).size === v.length
  };
  function validateRow(k, r, partial = false) {
    const where = B.labels[k] + '[' + String(r?.id || '') + ']';
    check(object(r) && validId(r.id), where + ' 标识无效');
    for (const [key, v] of Object.entries(r)) {
      if (key === 'id') continue;
      const type = fields[k][key];
      check(
        Object.hasOwn(fields[k], key) && (Array.isArray(type) ? type.includes(v) : types[type](v)),
        where + '.' + key + ' 无效'
      );
    }
    check(
      B.hints(k).every(([hint, field]) => !(r[hint] && r[field])),
      where + ' 不可同时关联本地对象和外部引用'
    );
    if (partial) return;
    if (['behaviorBindings', 'behaviorOverrides'].includes(k))
      check(r.capsuleId || r.capsuleRef, where + ' 需要关联胶囊');
    for (const key of needs[k]) check(Object.hasOwn(r, key), where + ' 缺少 ' + key);
    if (k === 'behaviorInputs')
      check(r.kind === 'event' ? r.value === undefined : accepts(r, r.value), where + ' 默认值类型不符');
    if (k === 'behaviorSteps')
      check(
        r.when === 'effect' ? r.transitionId && !r.stateId : r.stateId && !r.transitionId,
        where + ' 所属状态或转换无效'
      );
  }
  function validate(s) {
    const d = s.behavior;
    check(
      object(d) && Object.keys(d).every((k) => B.collections.includes(k)),
      '行为设计数据无效或包含尚未支持的内容'
    );
    const maps = { items: B.byId(s.items), objects: B.byId(s.levelDesign.objects) };
    for (const k of B.collections) {
      if (!Object.hasOwn(d, k)) d[k] = [];
      check(Array.isArray(d[k]), B.labels[k] + ' 应为列表');
      for (const r of d[k]) validateRow(k, r);
      maps[k] = B.byId(d[k]);
      check(maps[k].size === d[k].length, B.labels[k] + ' 标识重复');
    }
    for (const k of B.collections)
      for (const r of d[k]) {
        for (const [key, kind] of Object.entries(B.references[k]))
          if (r[key] && !(key === 'objectId' && r.objectSource))
            check(
              maps[kind].has(r[key]),
              B.labels[k] + '[' + r.id + '].' + key + ' 找不到' + (B.labels[kind] || '引用对象') + ' ' + r[key]
            );
      }
    for (const p of d.behaviorPlans)
      if (p.mainId) check(maps.machines.get(p.mainId).planId === p.id, '行为方案主图不属于此方案');
    const sameState = (m, key) => maps.states.get(key)?.machineId === m;
    for (const m of d.machines) if (m.initialId) check(sameState(m.id, m.initialId), '初始状态不属于此图');
    for (const n of d.states)
      if (n.linkId)
        check(
          maps.machines.get(n.linkId).planId === maps.machines.get(n.machineId).planId,
          '状态所连图不属于此方案'
        );
    for (const m of d.behaviorMarks)
      check(
        (m.members || []).every((key) => sameState(m.machineId, key)),
        '行为分区成员不属于此图'
      );
    for (const r of d.behaviorReviews)
      check(
        (!r.stateId || sameState(r.machineId, r.stateId)) &&
          (!r.transitionId || maps.transitions.get(r.transitionId).machineId === r.machineId),
        '行为检查记录不属于此图'
      );
    const own = B.owners(d);
    for (const k of ['transitions', 'behaviorSteps'])
      for (const r of d[k]) {
        if (k === 'transitions')
          check(sameState(r.machineId, r.from) && sameState(r.machineId, r.to), '转换端点应属于同一张状态图');
        if (r.secondsId) {
          const i = maps.behaviorInputs.get(r.secondsId);
          check(
            i?.kind === 'time' &&
              i.planId === own.plan(k, r) &&
              B.adjustable(i) &&
              ['timeout', 'delay'].includes(r.trigger),
            '计时来源应为当前方案的时间参数'
          );
        }
        for (const key of ['eventId', 'inputId', 'compareId'])
          if (r[key]) {
            const i = maps.behaviorInputs.get(r[key]);
            const evt = key === 'eventId' || r.kind === 'emit';
            check(
              i.planId === own.plan(k, r) && evt === (i.kind === 'event'),
              B.labels[k] + ' 的事件或参数类型与方案不符'
            );
          }
        if (r.inputId && r.kind !== 'emit') {
          const i = maps.behaviorInputs.get(r.inputId);
          if (r.compareId) check(maps.behaviorInputs.get(r.compareId).kind === i.kind, '转换的两个参数类型不同');
          else if (r.value !== undefined) check(accepts(i, r.value), '参数与比较值类型不同');
          if (i.kind === 'flag' && r.op) check(['eq', 'ne'].includes(r.op), '布尔参数仅可比较是否相等');
        }
      }
    for (const validateExtension of B.integrity) validateExtension(s, maps, check);
    const bindings = new Set(),
      defaults = new Set(),
      used = new Set();
    for (const b of d.behaviorBindings) {
      const pair = JSON.stringify([B.subjectKey(b), b.planId]);
      check(!bindings.has(pair), '行为主体重复关联同一方案');
      bindings.add(pair);
      if (b.primary) {
        check(!defaults.has(B.subjectKey(b)), '行为主体不能有多个默认方案');
        defaults.add(B.subjectKey(b));
      }
    }
    for (const r of d.behaviorOverrides) {
      const o = maps.objects.get(r.objectId),
        planId = r.planId || B.defaultPlan(d, r.capsuleId, r.capsuleRef);
      const key = JSON.stringify([r.objectSource || '', r.objectId]);
      check(
        (r.objectSource || (o?.kind === 'instance' && o.capsuleId === r.capsuleId)) &&
          !used.has(key) &&
          bindings.has(JSON.stringify([B.subjectKey(r), planId])),
        '行为覆盖缺少关联方案或实例重复'
      );
      used.add(key);
      if (r.initialId)
        check(sameState(maps.behaviorPlans.get(planId).mainId, r.initialId), '初始状态覆盖不属于生效方案主图');
      for (const a of r.values || []) {
        const i = maps.behaviorInputs.get(a.inputId);
        check(
          i?.planId === planId && !['attribute', 'public', 'shared'].includes(i.scope) && accepts(i, a.value),
          '实例参数覆盖无效'
        );
      }
    }
  }
  Object.assign(B, { accepts, fields, needs, validateRow, validate, types, check, object });
});
