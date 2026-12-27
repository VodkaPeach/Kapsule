'use strict';
window.SB.readerModule(() => {
  const B = window.SB,
    L = window.LD;
  const senseKinds = { vision: '视觉', sound: '听觉', touch: '接触', distance: '距离', custom: '自定义' };
  const alarmPreset = {
    gradual: true,
    levelName: '警戒程度',
    gain: 30,
    decay: 15,
    delay: 1,
    low: 0,
    high: 100,
    enter: 70,
    leave: 30,
    thresholds: '30, 70, 100'
  };
  const matchTarget = (r, o) =>
    !!o &&
    o.active !== false &&
    (!r.tag || (Array.isArray(o.tags) ? o.tags : B.parseList(o.tags)).includes(r.tag)) &&
    (!r.targetCapsuleId || r.targetCapsuleId === o.capsuleId) &&
    (!r.targetState || [o.state, o.stateId].includes(r.targetState));
  function ranges(s, o, r = {}) {
    const related = B.find(s.items, r.capsuleId || o.capsuleId);
    return L.rangeList(o.capsuleId === related?.id ? { ...o, kind: 'instance' } : { kind: 'instance' }, related);
  }
  function senseHit(s, observer, r, target, world) {
    if (
      !target ||
      target.id === observer.id ||
      r.enabled === false ||
      !matchTarget(r, target) ||
      (r.stateId && r.stateId !== observer.stateId) ||
      (target.floorId && observer.floorId && target.floorId !== observer.floorId)
    )
      return false;
    const range = B.find(ranges(s, observer, r), r.rangeId);
    if (!range) return;
    return L.inRange(world, observer, range, [target.x, target.y], target.id);
  }
  const observedKeys = [
    'id',
    'name',
    'capsuleId',
    'state',
    'stateId',
    'tags',
    'faction',
    'x',
    'y',
    'angle',
    'direction',
    'floorId',
    'metrics',
    'threat',
    'health'
  ];
  const snapshot = (o) =>
    Object.fromEntries(observedKeys.filter((k) => o[k] != null).map((k) => [k, structuredClone(o[k])]));
  const levels = (r) =>
    B.parseList(r.thresholds)
      .map(Number)
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
  const bound = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
  function senseIssue(r) {
    if (r.confidence != null && (r.confidence < 0 || r.confidence > 1)) return '可信度应为 0 到 1';
    if (!r.gradual) return;
    const low = r.low ?? 0,
      high = r.high ?? 100,
      enter = r.enter ?? high,
      leave = r.leave ?? low;
    if (!(low < high && low <= leave && leave <= enter && enter <= high))
      return '请核对下限、退出阈值、进入阈值和上限的顺序';
    if (B.parseList(r.thresholds).some((a) => !(Number(a) >= low && Number(a) <= high)))
      return '分级阈值需在上下限内';
  }
  // Only a fresh observation can replace known data. A live target is never used to infer hidden facts.
  function perceive(r, previous, cmd) {
    const error = senseIssue(r);
    if (error) throw Error(error);
    const { time: now, target, source = r.name } = cmd;
    const start = previous?.time ?? cmd.start ?? 0,
      dt = now - start;
    if (!(dt >= 0 && Number.isFinite(dt))) throw Error('感知时间不能倒退');
    const seen = !!cmd.seen && r.enabled !== false && matchTarget(r, target);
    const old = previous || {},
      low = r.low ?? 0,
      high = r.high ?? 100,
      prior = old.level ?? low;
    const decaying = Math.max(0, now - Math.max(start, (old.lastSeen ?? 0) + (r.delay ?? 0)));
    const level = r.gradual
      ? bound(prior + (seen ? dt * (r.gain ?? 30) * (cmd.strength ?? 1) : -decaying * (r.decay ?? 15)), low, high)
      : seen
        ? high
        : low;
    const tracking = r.gradual
      ? old.tracking
        ? level > (r.leave ?? low) || (seen && level >= (r.enter ?? high))
        : seen && level >= (r.enter ?? high)
      : seen;
    const events = [];
    const lastSeen = seen ? now : old.lastSeen,
      lostAt = seen ? undefined : (old.lostAt ?? lastSeen),
      expires = lastSeen == null ? undefined : lastSeen + (r.ttl ?? 10);
    const valid = seen || (expires != null && now < expires);
    const known = seen ? snapshot(target) : valid ? old.known : undefined;
    const confidence = known ? bound((r.confidence ?? 1) - (now - lastSeen) * (r.loss ?? 0)) : 0;
    const report = (topic, data = {}) =>
      events.push({
        topic,
        source,
        time: now,
        senseId: r.id,
        eventId: r.eventId,
        targetId: known?.id || old.known?.id,
        level,
        confidence,
        ...data
      });
    if (tracking)
      report(!old.tracking ? (old.found ? 'again' : 'found') : seen && !old.seen ? 'again' : 'sensed');
    else if (old.tracking) report('lost');
    for (const limit of levels(r))
      if ((prior < limit && level >= limit) || (prior > limit && level <= limit))
        report('changed', { threshold: limit, rising: level > prior });
    if (!known && old.known) report('forgotten');
    const memory =
      known && r.omniscient && !seen && target?.id === known.id ? { ...known, ...snapshot(target) } : known;
    return {
      time: now,
      level,
      seen,
      tracking,
      found: !!old.found || tracking,
      known: memory,
      firstSeen: old.firstSeen ?? lastSeen,
      lastSeen,
      lostAt,
      lostFor: lostAt == null ? 0 : now - lostAt,
      expires,
      source: seen ? source : old.source,
      confidence,
      events
    };
  }
  function reportTeam(r, author, observation, extra = {}) {
    const report = {
      team: r.name,
      by: author.id,
      time: observation.time,
      expires: observation.time + (r.ttl ?? 10),
      confidence: bound((r.confidence ?? 0.7) * (observation.confidence ?? 1))
    };
    if (r.shareAlert) report.alert = observation.level;
    if (r.shareTasks && extra.task) report.task = structuredClone(extra.task);
    const o = observation.known;
    if (o) {
      if (r.shareTargets) report.target = { id: o.id, name: o.name, capsuleId: o.capsuleId };
      if (r.sharePosition)
        report.position = { x: o.x, y: o.y, angle: o.angle, floorId: o.floorId, at: observation.lastSeen };
      if (r.shareTargets || r.sharePosition)
        report.expires = Math.min(report.expires, observation.expires ?? Infinity);
    }
    return report;
  }
  function teamMemory(r, report, now) {
    if (r.name !== report.team || report.expires <= now || report.time > now) return;
    const entry = {
      source: report.by,
      confidence: report.confidence,
      expires: report.expires,
      time: report.time
    };
    if (r.sharePosition && report.position) entry.position = { ...report.position };
    if (r.shareTargets && report.target) entry.known = { ...report.target, ...entry.position };
    if (r.shareAlert && report.alert != null) entry.alert = report.alert;
    if (r.shareTasks && report.task) entry.task = structuredClone(report.task);
    return entry;
  }
  B.diagnostics.push((s, sc, add) => {
    if (sc.plan?.mainId !== sc.machine.id) return;
    const subject = s.behavior.behaviorBindings.find((b) => b.planId === sc.plan.id);
    for (const r of B.planRows(s.behavior, 'behaviorSenses', sc.plan.id)) {
      const warn = (code, msg, level) =>
        B.checkRow(add, '感知与目标', 'behaviorSenses', r, code, r.name + ' · ' + msg, level, [r]);
      const problem = senseIssue(r);
      if (problem) warn('sense', problem, '错误');
      if (r.rangeId && !B.find(ranges(s, subject || {}, r), r.rangeId))
        warn('range', '原有作用范围已移除，请重新指定。');
      if (r.omniscient) warn('omni', '全知追踪已开启，遮挡时仍使用实时位置。', '提示');
    }
  });
  Object.assign(B, {
    senseKinds,
    alarmPreset,
    matchTarget,
    ranges,
    senseHit,
    perceive,
    reportTeam,
    teamMemory,
    senseIssue
  });
});
