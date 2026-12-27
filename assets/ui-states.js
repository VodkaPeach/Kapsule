'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  const runtime = () => ({ states: new Map(), numbers: new Map() });
  const flags = [
    '悬停',
    '按下',
    '聚焦',
    '禁用',
    '选中',
    '空槽',
    '有道具',
    '已满',
    '冷却',
    '锁定',
    '使用中',
    '加载中',
    '缺失',
    '失败'
  ];
  const comparisons = {
    lt: '小于',
    le: '小于或等于',
    gt: '大于',
    ge: '大于或等于',
    is: '等于',
    not: '不等于'
  };
  const conditions = {
    percent: '剩余比例 %',
    current: '当前值',
    max: '上限',
    time: '剩余时间',
    threshold: '阈值',
    elapsed: '经过秒数',
    flag: '组件状态',
    event: '事件',
    missing: '数据缺失'
  };
  const condition = (key, op, value) => ({ key, op, value });
  const percent = (op, value) => condition('percent', op, value);
  function oxygenStates() {
    const entry = (name, priority, color, when, until) => ({
      id: U.uid(),
      name,
      priority,
      values: { color },
      match: 'all',
      when,
      ...(until ? { until } : {})
    });
    return [
      entry('提醒', 10, '#ffcf55', [percent('ge', 15), percent('le', 30)]),
      entry(
        '危险',
        20,
        '#ff7067',
        [percent('lt', 15), percent('gt', 0)],
        [percent('ge', 20), percent('le', 0)]
      ),
      entry('紧急', 30, '#ff3944', [percent('le', 0)])
    ];
  }
  function test(test, values) {
    const { key, op } = test,
      v = values[key];
    const t = test.compare ? values[test.compare] : test.value;
    if (v == null || t == null) return false;
    if (key === 'flag') return v.includes(t) !== (op === 'not');
    switch (op) {
      case 'is':
        return String(v) === String(t);
      case 'not':
        return String(v) !== String(t);
      case 'le':
        return v <= t;
      case 'lt':
        return v < t;
      case 'ge':
        return v >= t;
      case 'gt':
        return v > t;
      default:
        return false;
    }
  }
  function evaluateState(rule, values, now, previous) {
    const prev = previous && previous.time <= now ? previous : {};
    const matches = rule.when[rule.match === 'any' ? 'some' : 'every']((t) => test(t, values));
    const held =
      prev.on &&
      rule.until?.length &&
      !rule.until.some((t) => test(t, values)) &&
      rule.when.every((t) => values[t.key] != null);
    const since = matches || held ? (prev.since ?? now) : null;
    const on = since != null && now - since >= (rule.hold || 0);
    const repeat = on && prev.on && rule.repeat > 0 && now - prev.last >= rule.repeat;
    const type = on ? (prev.on ? (repeat ? 'repeat' : 'stay') : 'enter') : prev.on ? 'leave' : null;
    return { since, on, type, last: type === 'enter' || repeat ? now : prev.last, time: now };
  }
  function animateValue(data, prior, now) {
    const { current, ratio, format: f } = data;
    if (!Number.isFinite(current)) return;
    let prev = prior;
    if (!prev || now < prev.start) prev = { from: current, target: current, shown: current, start: now };
    const next =
      prev.target !== current
        ? { from: prev.shown, start: now, target: current, delta: current - prev.target }
        : prev;
    const t = Math.max(0, now - next.start),
      delay = f.delay || 0;
    const blend = (dt) => (dt < 0 ? 0 : f.smooth ? Math.min(1, dt / f.smooth) : 1);
    next.shown = next.from + (current - next.from) * blend(t);
    if (f.showDelta && next.delta && t < (f.deltaTime || 1.5)) data.delta = next.delta;
    data.renderRatio =
      ratio == null ? null : (next.from + (current - next.from) * blend(t - delay)) / data.max;
    data.playing = t < delay + (f.smooth || 0) || data.delta != null;
    if ((f.channel || 'current') === 'current') data.renderText = U.formatValue(next.shown, f, data.max);
    return next;
  }
  function applyStates(c, r, display) {
    const { a } = r,
      d = a.display,
      p = U.preview(c),
      session = c.settings.runtime;
    const key = JSON.stringify([c.sheet.id, c.scheme?.id, r.id, display.id]);
    const now = p.elapsed ?? 0;
    const attrs = c.settings.components?.[r.id] || {};
    const union = [...(p.flags || []), ...(attrs.flags || [])];
    const input = {
      ...d.raw,
      percent: d.ratio == null ? null : d.ratio * 100,
      elapsed: now,
      flag: union,
      event: p.event || '',
      missing: d.errors.length ? '是' : '否'
    };
    if (d.errors.length) union.push('缺失');
    const next = animateValue(d, session?.numbers.get(key), now);
    if (session && next) session.numbers.set(key, next);
    if (d.renderText != null) a.sample = d.renderText;
    const active = [],
      fields = new Map(),
      conflicts = new Set(),
      output = {};
    const transitions = [];
    for (const rule of display.states || []) {
      const id = key + rule.id;
      const evald = evaluateState(rule, input, now, session?.states.get(id));
      if (session) session.states.set(id, evald);
      if (evald.type && evald.type !== 'stay')
        transitions.push({ type: evald.type, name: rule.name, stateId: rule.id, displayId: display.id });
      if (evald.on) active.push(rule);
      else if (evald.since != null) d.pending = true;
    }
    active.sort((a, b) => (b.priority || 0) - (a.priority || 0));
    for (const rule of active) {
      for (const [k, v] of Object.entries(rule.values || {})) {
        if (fields.has(k)) {
          if (fields.get(k) !== v) conflicts.add(k);
          continue;
        }
        fields.set(k, v);
        output[k] = v;
      }
    }
    Object.assign(a, output, {
      states: active.map((o) => o.name),
      activeIds: active.map((o) => o.id),
      transitions,
      conflicts: [...conflicts]
    });
    if (output.assetId) U.resourceView(c, a);
  }
  function validateCondition(t) {
    U.check(
      U.plain(t) &&
        Object.hasOwn(conditions, t.key) &&
        Object.hasOwn(comparisons, t.op) &&
        (t.compare
          ? Object.hasOwn(conditions, t.compare)
          : ['number', 'boolean', 'string'].includes(typeof t.value)),
      '状态条件无效'
    );
  }
  U.validators.push((s, hasMedia) => {
    for (const display of s.uiDesign.uiDisplays) {
      U.unique(display.states || [], '显示状态');
      for (const r of display.states || []) {
        U.check(
          typeof r.name === 'string' &&
            Array.isArray(r.when) &&
            r.when.length &&
            Array.isArray(r.until || []),
          '状态触发条件缺失'
        );
        for (const t of [...r.when, ...(r.until || [])]) validateCondition(t);
        U.check(
          Number.isFinite(r.priority ?? 0) &&
            [r.hold ?? 0, r.repeat ?? 0].every((t) => Number.isFinite(t) && t >= 0),
          '状态优先级或持续时间无效'
        );
        U.check(U.plain(r.values || {}), '状态样式无效');
        for (const [k, v] of Object.entries(r.values || {})) {
          U.check(
            [
              'sample',
              'color',
              'line',
              'tint',
              'shadow',
              'w',
              'h',
              'alpha',
              'font',
              'hidden',
              'assetId',
              'fontId',
              'imageMode',
              'radius',
              'stroke',
              'gradient',
              'family'
            ].includes(k),
            '状态覆盖属性无效'
          );
          U.validateValue(k, v, hasMedia);
        }
      }
    }
  });
  U.inspectors.push((c, rows, add) => {
    for (const r of rows)
      if (r.a.conflicts?.length)
        add(
          '状态',
          r,
          (r.a.label || r.a.type) +
            ' · 多个状态改变相同属性，优先使用「' +
            r.a.states[0] +
            '」等高优先级规则',
          '提示'
        );
  });
  Object.assign(U, {
    runtime,
    flags,
    comparisons,
    conditions,
    condition,
    oxygenStates,
    test,
    evaluateState,
    applyStates,
    validateCondition
  });
});
