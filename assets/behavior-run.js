'use strict';
(() => {
  const B = window.SB;
  const operators = { eq: '=', ne: '≠', gt: '>', gte: '≥', lt: '<', lte: '≤' };
  const predicates = {
    eq: (a, b) => a === b,
    ne: (a, b) => a !== b,
    gt: (a, b) => a > b,
    gte: (a, b) => a >= b,
    lt: (a, b) => a < b,
    lte: (a, b) => a <= b
  };
  const fmt = (v) => (typeof v === 'boolean' ? (v ? '是' : '否') : (v ?? '未设'));
  const seconds = (t) => Math.round(t * 1e6) / 1e6;
  function trigger(sc, t) {
    const event = sc.inputMap.get(t.eventId)?.name || '未设事件';
    if (t.trigger === 'condition') return '检查条件';
    if (t.trigger === 'timeout') return '超时 ' + (t.seconds || 0) + ' 秒';
    if (t.trigger === 'delay') return event + ' 后 ' + (t.seconds || 0) + ' 秒';
    return event;
  }
  function condition(sc, t) {
    if (t.draft || t.condition === 'draft') return '待完善';
    if (t.condition === 'manual') return t.description || '人工判断';
    if (t.condition !== 'compare') return '无附加条件';
    return (
      (sc.inputMap.get(t.inputId)?.name || '未设参数') +
      ' ' +
      operators[t.op || 'eq'] +
      ' ' +
      (sc.inputMap.get(t.compareId)?.name || fmt(t.value))
    );
  }
  function reason(sc, t, values, answer) {
    if (t.draft || t.condition === 'draft') return { why: '待完善，未执行', ok: false };
    if (t.condition === 'manual')
      return {
        ask: answer === undefined,
        ok: answer === true,
        why: '人工判断 · ' + condition(sc, t) + (answer === undefined ? '' : answer ? ' 成立' : ' 不成立')
      };
    if (t.condition !== 'compare') return { ok: true, why: '自动判断 · ' + condition(sc, t) };
    const left = values.get(t.inputId),
      right = t.compareId ? values.get(t.compareId) : t.value;
    if (left === undefined || right === undefined) return { ok: false, why: '缺少参数或比较值，未执行' };
    const ok = predicates[t.op || 'eq'](left, right);
    return {
      ok,
      why:
        '自动判断 · ' +
        sc.inputMap.get(t.inputId).name +
        ' ' +
        fmt(left) +
        ' ' +
        operators[t.op || 'eq'] +
        ' ' +
        fmt(right) +
        (ok ? ' 成立' : ' 不成立')
    };
  }
  const phases = { enter: '进入', during: '持续', exit: '离开', effect: '转换' };
  function execute(sc, r, id, when, notes) {
    for (const a of sc.actions(id, when)) {
      const input = sc.inputMap.get(a.inputId);
      const prefix = phases[when] + ' · ';
      if (a.draft) notes.push(prefix + '待完善，未执行');
      else if (a.kind === 'emit' && input) {
        r.emitted.push(input.id);
        notes.push(prefix + '下一步发出「' + input.name + '」');
      } else if (a.kind === 'set' && B.accepts(input, a.value)) {
        r.values.set(input.id, a.value);
        notes.push(prefix + input.name + ' ← ' + fmt(a.value));
      } else
        notes.push(
          prefix +
            ([sc.caps?.get(a.capsuleId)?.title || a.capsuleRef?.name, a.text].filter(Boolean).join(' · ') ||
              '待完善') +
            '（未执行）'
        );
    }
  }
  function begin(sc, { initialId = sc.machine.initialId, values = new Map() } = {}) {
    if (!sc.stateMap.has(initialId)) throw Error('请先选择初始状态');
    const r = {
      time: 0,
      at: initialId,
      entered: 0,
      values: new Map(),
      emitted: [],
      waiting: [],
      fired: [],
      log: []
    };
    for (const a of sc.inputs) if (a.kind !== 'event') r.values.set(a.id, values.get(a.id) ?? a.value);
    const notes = [];
    execute(sc, r, initialId, 'enter', notes);
    r.log.push({ time: 0, at: initialId, reason: '从初始状态开始', notes, events: [] });
    return r;
  }
  function timers(sc, r) {
    const due = (sc.outgoing.get(r.at) || [])
      .filter((t) => t.trigger === 'timeout' && !r.fired.includes(t.id))
      .map((t) => ({ id: t.id, at: seconds(r.entered + (t.seconds || 0)) }));
    return [...due, ...r.waiting].sort((a, b) => a.at - b.at);
  }
  // A decision reads one input snapshot. Even zero-time events emitted by a step wait until the next decision.
  function tick(sc, prev, cmd = {}) {
    const node = sc.stateMap.get(prev.at);
    if (!node || prev.pending) throw Error(prev.pending ? '请先完成人工判断' : '设计已变化，请重新推演');
    if (node.final) throw Error('已到结束状态，请重新开始');
    const events = [...new Set([...prev.emitted, ...(cmd.events || [])])];
    if (events.some((key) => sc.inputMap.get(key)?.kind !== 'event')) throw Error('行为事件不存在');
    const advance = cmd.advance ?? 0;
    if (!Number.isFinite(advance) || advance < 0) throw Error('请输入有效的推进秒数');
    const now = seconds(prev.time + advance);
    const r = {
      ...prev,
      time: now,
      values: new Map(prev.values),
      waiting: [],
      fired: [...prev.fired],
      emitted: []
    };
    for (const [key, v] of cmd.values || []) {
      if (!B.accepts(sc.inputMap.get(key), v)) throw Error('推演参数类型不匹配');
      r.values.set(key, v);
    }
    const due = new Set(),
      notes = [],
      candidates = [];
    for (const task of prev.waiting)
      if (task.at <= now) due.add(task.id);
      else r.waiting.push(task);
    for (const t of sc.outgoing.get(prev.at) || []) {
      if (t.trigger === 'delay') {
        if (events.includes(t.eventId)) {
          if (t.seconds > 0) {
            r.waiting.push({ id: t.id, at: seconds(now + t.seconds) });
            notes.push(trigger(sc, t) + '检查转换');
          } else due.add(t.id);
        }
        if (due.has(t.id)) candidates.push(t);
      } else if (t.trigger === 'timeout') {
        if (now >= seconds(r.entered + (t.seconds || 0)) && !r.fired.includes(t.id)) {
          r.fired.push(t.id);
          candidates.push(t);
        }
      } else if (t.trigger === 'condition' || events.includes(t.eventId)) candidates.push(t);
    }
    candidates.sort((a, b) => (b.priority ?? 50) - (a.priority ?? 50) || B.byOrder(a, b));
    let winner,
      why = '';
    for (const t of candidates) {
      const prefix = trigger(sc, t) + ' · 优先级 ' + (t.priority ?? 50);
      if (winner) {
        notes.push(prefix + '，已采用更优先的转换');
        continue;
      }
      const result = reason(sc, t, r.values, cmd.answers?.get(t.id));
      if (result.ask) return { ...prev, pending: { id: t.id, question: result.why, cmd } };
      const detail = prefix + ' · ' + result.why;
      if (result.ok) {
        winner = t;
        why = detail;
      } else notes.push(detail);
    }
    const decision =
      why || notes.shift() || (events.length ? '当前状态没有匹配的转换' : '未触发转换，保留当前状态');
    execute(sc, r, prev.at, 'during', notes);
    if (winner) {
      for (const t of timers(sc, r))
        notes.push('离开「' + node.name + '」，取消剩余 ' + seconds(t.at - now) + ' 秒的计时');
      execute(sc, r, prev.at, 'exit', notes);
      execute(sc, r, winner.id, 'effect', notes);
      r.at = winner.to;
      r.entered = now;
      r.waiting = [];
      r.fired = [];
      execute(sc, r, r.at, 'enter', notes);
    }
    r.log = [
      ...prev.log,
      { time: now, at: r.at, from: prev.at, edge: winner?.id, events, reason: decision, notes }
    ];
    return r;
  }
  function respond(sc, prev, answer) {
    const { pending, ...r } = prev;
    const answers = new Map(pending.cmd.answers);
    answers.set(pending.id, !!answer);
    return tick(sc, r, { ...pending.cmd, answers });
  }
  Object.assign(B, { operators, phases, fmt, seconds, trigger, condition, begin, timers, tick, respond });
})();
