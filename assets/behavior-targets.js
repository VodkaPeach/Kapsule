'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const randomModes = { uniform: '等概率', weighted: '加权', bag: '无放回', range: '数值或时长区间' };
  const targetSources = {
    sensed: '当前感知',
    memory: '已有记忆',
    event: '事件来源',
    set: '指定集合',
    team: '同伴报告'
  };
  const targetStrategies = {
    nearest: '最近',
    farthest: '最远',
    first: '最先发现',
    last: '最后发现',
    threat: '威胁最高',
    health: '生命值最低',
    random: '随机',
    weighted: '按分数加权随机',
    score: '综合评分'
  };
  function draw(rule, choices, ctx = {}, previous = {}) {
    const state = { ...previous, ready: new Map(previous.ready), used: new Set(previous.used) };
    const key = [
      ctx.seed ?? 1,
      ctx.streamId ?? ctx.objectId ?? '',
      rule.id,
      ctx.nodeId || '',
      previous.turn || 0
    ];
    const next = B.random(JSON.stringify(key)),
      time = ctx.time ?? 0;
    const result = { state, key, time, ruleId: rule.id };
    const count = () => (state.turn = (previous.turn || 0) + 1);
    if (rule.mode === 'range') {
      let low = rule.low ?? 0,
        high = rule.high ?? 1;
      if (rule.integer) {
        low = Math.ceil(low);
        high = Math.floor(high);
      }
      if (!(Number.isFinite(low) && Number.isFinite(high) && low <= high))
        return { ...result, error: '区间内没有可取值' };
      const value = rule.integer ? low + Math.floor(next() * (high - low + 1)) : low + next() * (high - low);
      count();
      return { ...result, value };
    }
    let available = choices.filter((c) => c.enabled !== false);
    if (rule.mode === 'bag') {
      if (available.length && available.every((c) => state.used.has(c.id))) state.used.clear();
      available = available.filter((c) => !state.used.has(c.id));
    }
    available = available.filter((c) => (state.ready.get(c.id) ?? 0) <= time);
    if (rule.repeat === false && choices.length > 1) available = available.filter((c) => c.id !== state.last);
    const scores = [];
    for (const c of available) {
      let weight = rule.mode === 'weighted' ? (c.weight ?? 1) : 1;
      if (c.weightExpr || rule.expression) {
        const vars = new Map(ctx.values);
        vars.set('权重', c.weight ?? 1);
        vars.set('当前时间', time);
        for (const [key, v] of Object.entries(c.metrics || {})) vars.set(key, v);
        const value = B.formula(c.weightExpr || rule.expression, vars);
        if (value.error) return { ...result, error: c.name + ' · ' + value.error };
        weight = value.value;
      }
      if (!Number.isFinite(weight) || weight < 0) return { ...result, error: '权重必须是非负数' };
      scores.push({ id: c.id, weight, choice: c });
    }
    const picked = B.pickWeighted(scores, next),
      weights = scores.map(({ id, weight }) => ({ id, weight }));
    if (!picked)
      return { ...result, weights, error: available.length ? '没有正权重选项' : '选项尚在冷却或不能连续重复' };
    const c = picked.choice;
    count();
    state.last = c.id;
    state.ready.set(c.id, time + (c.cooldown ?? rule.cooldown ?? 0));
    if (rule.mode === 'bag') state.used.add(c.id);
    return { ...result, weights, id: c.id, value: c.value ?? c.id };
  }
  function targetPool(rule, ctx) {
    const byId = new Map(),
      time = ctx.time ?? 0;
    const include = (o, source, info = {}) => {
      if (!o || !o.id || o.id === ctx.self?.id || o.active === false || (info.expires <= time && !info.seen))
        return;
      const old = byId.get(o.id);
      const at = info.lastSeen ?? info.time ?? time,
        confidence = info.confidence ?? 1;
      if (old && (old.source === 'sensed' || old.at > at || (old.at === at && old.confidence >= confidence)))
        return;
      byId.set(o.id, { o, source, at, confidence, firstSeen: info.firstSeen ?? at, lostAt: info.lostAt });
    };
    for (const source of rule.sources || ['sensed', 'memory']) {
      if (source === 'sensed' || source === 'memory') {
        for (const f of ctx.memory || [])
          if (source === 'sensed' ? f.seen && f.tracking : !f.seen && f.found) include(f.known, source, f);
      } else if (source === 'event') {
        for (const e of ctx.events || [])
          include(e.known || { id: e.source || e.sender, ...e.position }, source, e);
      } else if (source === 'team') {
        for (const report of ctx.reports || []) include(report.known, source, report);
      } else if (source === 'set') {
        const ids = ctx.values?.get(rule.inputId) ?? ctx.set ?? [];
        for (const o of ctx.objects || [])
          if (Array.isArray(ids) ? ids.includes(o.id) : ids === o.id) include(o, source);
      }
    }
    return [...byId.values()];
  }
  function scoreTarget(r, info, ctx) {
    const { o, firstSeen, at, confidence } = info;
    const distance = Math.hypot(ctx.self?.x - o.x, ctx.self?.y - o.y);
    const metrics = {
      ...o.metrics,
      threat: o.threat ?? o.metrics?.threat ?? 0,
      health: o.health ?? o.metrics?.health,
      distance,
      confidence,
      firstSeen,
      at
    };
    Object.assign(metrics, { 距离: distance, 威胁: metrics.threat, 生命值: metrics.health, 可信度: confidence });
    let score = 0,
      why;
    if ((ctx.ignore?.get(o.id) ?? -Infinity) > (ctx.time ?? 0)) why = '暂时忽略';
    else if (
      !B.matchTarget({ ...r, targetCapsuleId: r.capsuleId, targetState: r.state }, o) ||
      (r.faction && o.faction !== r.faction)
    )
      why = '不符合筛选条件';
    else if (r.maxDistance != null && !(distance <= r.maxDistance)) why = '没有位置或超出范围';
    else if (info.lostAt != null && r.pursue != null && ctx.time - info.lostAt > r.pursue) why = '追踪已到期';
    switch (r.strategy) {
      case 'nearest':
        score = -distance;
        break;
      case 'farthest':
        score = distance;
        break;
      case 'first':
        score = -firstSeen;
        break;
      case 'last':
        score = at;
        break;
      case 'threat':
        score = metrics.threat;
        break;
      case 'health':
        score = -metrics.health;
        break;
      case 'weighted':
      case 'score':
        for (const [key, w] of Object.entries(r.weights || { threat: 1 })) {
          const value = Object.hasOwn(metrics, key) ? metrics[key] : undefined;
          if (!Number.isFinite(value)) {
            why ||= '缺少指标 · ' + key;
            break;
          }
          score += value * w;
        }
        break;
    }
    if (!Number.isFinite(score)) why ||= '缺少排序依据';
    return { ...info, id: o.id, score, metrics, why };
  }
  function chooseTargets(rule, ctx, previous = {}) {
    const time = ctx.time ?? 0;
    const scores = targetPool(rule, ctx).map((i) => scoreTarget(rule, i, ctx));
    const ranked = scores.filter((a) => !a.why).sort((a, b) => b.score - a.score || B.byOrder(a, b));
    const existing = ranked.find((a) => a.id === previous.id);
    const force =
      ctx.force || (rule.forceEventId && ctx.events?.some((e) => (e.id || e.eventId || e) === rule.forceEventId));
    let selected = ranked[0],
      why = '按' + targetStrategies[rule.strategy] + '选择',
      random = previous.random;
    if (['random', 'weighted'].includes(rule.strategy)) {
      const remaining = [...ranked];
      ranked.length = 0;
      while (remaining.length) {
        const rolled = draw(
          { id: rule.id, mode: rule.strategy === 'random' ? 'uniform' : 'weighted' },
          remaining.map((a) => ({ id: a.id, weight: Math.max(0, a.score) })),
          ctx,
          random
        );
        if (!rolled.id) break;
        random = rolled.state;
        ranked.push(
          remaining.splice(
            remaining.findIndex((a) => a.id === rolled.id),
            1
          )[0]
        );
        if (ranked.length >= (rule.limit || Infinity)) break;
      }
      selected = ranked[0];
    }
    if (existing && force && ranked.some((a) => a.id !== existing.id)) {
      selected = ranked.find((a) => a.id !== existing.id);
      why = '事件强制换目标';
    } else if (existing && !force && selected !== existing) {
      if (rule.untilInvalid) why = '目标仍有效';
      else if (time - previous.since < (rule.hold ?? 0)) why = '未达到最短保持时间';
      else if (selected && selected.score - existing.score < (rule.margin ?? 0)) why = '未达到换目标分差';
      else why = '';
      if (why) selected = existing;
    }
    const ids = selected
      ? [selected.id, ...ranked.filter((a) => a.id !== selected.id).map((a) => a.id)].slice(
          0,
          rule.limit === 0 ? undefined : (rule.limit ?? 1)
        )
      : [];
    return {
      id: selected?.id,
      known: selected?.o,
      ids,
      since: selected && previous.id === selected.id ? previous.since : time,
      why: selected ? why || '改选分数更高的目标' : '没有合适的目标',
      scores,
      random
    };
  }
  B.diagnostics.push((s, sc, add) => {
    if (sc.machine.id !== sc.plan?.mainId) return;
    for (const r of B.planRows(s.behavior, 'behaviorTargets', sc.plan.id)) {
      if ((!r.sources?.length && r.sources) || (r.sources?.includes('set') && !r.inputId))
        B.checkRow(
          add,
          '感知与目标',
          'behaviorTargets',
          r,
          'filter',
          r.name + ' · 请指定候选来源或对象集合',
          '错误'
        );
    }
    for (const r of B.planRows(s.behavior, 'behaviorRandoms', sc.plan.id)) {
      const error = r.mode === 'range' ? draw(r, []).error : r.expression && B.formulaSyntax(r.expression);
      if (error) B.checkRow(add, '随机选择', 'behaviorRandoms', r, 'draw', r.name + ' · ' + error, '错误');
    }
  });
  Object.assign(B, {
    randomModes,
    targetSources,
    targetStrategies,
    draw,
    targetPool,
    scoreTarget,
    chooseTargets
  });
});
