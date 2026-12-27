'use strict';
window.PG.module(function progressionWalkSession() {
  const P = window.PG,
    { check } = P;
  // Consider every eligible free route before choosing. Group capacity is shared by all candidates.
  function automatic(t) {
    const { a, q } = t;
    let choices = [];
    const autos = new Set(
      a.d.growthPaths.filter((p) => p.mode === 'auto' && p.purpose !== 'active').map((p) => p.itemId)
    );
    for (let iteration = 0; iteration <= 10000 && autos.size; iteration++) {
      const f = t.facts(),
        ready = [],
        groups = new Map();
      choices = [];
      for (const id of autos) {
        if (t.skip.has(id)) continue;
        const n = a.growthItems.get(id);
        let s;
        try {
          s = P.quote(a, q, n, f);
        } catch (err) {
          choices.push({ id, reason: err.message });
          continue;
        }
        if (s.blocked || s.reached || s.absent) continue;
        const paths = s.paths.filter((p) => p.path.mode === 'auto');
        const open = paths.filter((p) => p.state === true && p.automatic);
        const lock = P.walkToken(s.subject, id);
        if (!open.length) {
          if (!Number.isFinite(s.limit) && q.autoLocks.includes(lock))
            q.autoLocks = q.autoLocks.filter((v) => v !== lock);
          const paid = paths.find((p) => p.state === true && p.affordable);
          if (paid) choices.push({ id, pathId: paid.path.id, reason: '自动途径需要确认支付' });
          else if (
            paths.length &&
            paths.every((p) => p.state !== true) &&
            paths.some((p) => p.state === null)
          )
            choices.push({ id, reason: '自动取得等待判断' });
          continue;
        }
        const row = { id, n, s, pathId: open[0].path.id };
        ready.push(row);
        if (open.length > 1) row.reason = '多条自动途径同时满足，请选择';
        if (q.autoLocks.includes(lock) && !Number.isFinite(s.limit))
          row.reason = '可重复自动取得，已暂停以防循环';
        for (const limit of s.exclusive) {
          if (s.obtained) continue;
          if (!groups.has(limit.rule.id)) groups.set(limit.rule.id, { limit, rows: [] });
          groups.get(limit.rule.id).rows.push(row);
        }
      }
      for (const { limit, rows } of groups.values()) {
        const space = limit.rule.max - limit.chosen.length;
        if (rows.length > space)
          for (const r of rows)
            r.reason = limit.rule.name + '还可选 ' + space + ' 项，' + rows.length + ' 项同时满足';
      }
      for (const { id, pathId, reason } of ready) if (reason) choices.push({ id, pathId, reason });
      const next = ready.find((r) => !r.reason);
      if (!next) break;
      t.take(next.pathId, true);
    }
    t.choices = choices;
    for (const row of choices) t.emit('choice', a.caption('growthItems', row.id) + ' · ' + row.reason, row);
  }
  function execute(t, r) {
    const { a, q } = t;
    if (r.kind === 'sync') return;
    check(!r.pending, '目标待解析 · ' + r.pending?.name);
    P.checkAction(a, r);
    const ref = P.walkTarget('growthSteps', r);
    if (ref) check(a[ref[1]].has(r[ref[0]]), '找不到操作目标，请重新选择');
    switch (r.kind) {
      case 'take':
        return t.take(r.targetId);
      case 'gainXp':
      case 'advance': {
        const tr = a.growthTracks.get(r.targetId);
        check(tr.mode !== 'direct' || r.kind === 'advance', '直接升级体系不接收经验');
        return t.track(tr, r.amount, r.kind === 'advance', { retention: r.retention || tr.retention });
      }
      case 'switch': {
        const member = a.growthSubjects.get(r.targetId);
        check(P.participates(q, member.id), member.name + '未参加本局');
        q[member.kind + 'Id'] = member.id;
        return t.emit('switch', '切换至' + member.name, { id: member.id });
      }
      case 'start':
        return P.depart(t, r);
      case 'end':
        return P.settle(t, r.outcome);
      case 'respec':
      case 'swap':
      case 'reset':
        return P.respec(t, r);
      default:
        return P.walkChange(t, r);
    }
  }
  function explainChanges(t, before, after) {
    const { a } = t;
    const value = (v) => (v === true ? '已满足' : v === false ? '未满足' : '待确认');
    for (const n of a.d.growthItems) {
      if ((before.levels[n.id] || 0) !== (after.levels[n.id] || 0)) continue;
      const guard = a.activePath(n.id);
      const list = before.levels[n.id] && guard ? [guard] : [];
      const level = before.levels[n.id] || 0;
      const view = P.atLevel(a, n.id, level + 1, { design: true });
      if (level < P.ceiling(P.config(a, n))) list.push(...view.paths(n.id));
      for (const path of list) {
        if (!view.roots(path.id).length) continue;
        const old = P.evaluatePath(view, path, before).state,
          next = P.evaluatePath(view, path, after).state;
        if (old === next) continue;
        const label = path.purpose === 'active' ? '持续生效' : path.name;
        t.emit('condition', n.name + ' · ' + label + ' ' + value(old) + ' → ' + value(next), {
          id: n.id,
          pathId: path.id,
          from: old,
          to: next
        });
      }
    }
  }
  function propose(a, original, action, opt = {}) {
    a = a.root || a;
    const q = structuredClone(original),
      t = P.walkTransaction(a, q, opt);
    try {
      const before = opt.fast ? null : P.facts(a, original);
      execute(t, action);
      if (opt.auto !== false) automatic(t);
      const after = t.facts(),
        errors = after.stats.errors;
      if (errors.length) throw Error(errors.join('，'));
      if (before) {
        explainChanges(t, before, after);
        const keys = new Set([...Object.keys(before.attributes), ...Object.keys(after.attributes)]);
        for (const key of keys) {
          const from = before.attributes[key],
            to = after.attributes[key];
          if (from !== to)
            t.emit(
              'attribute',
              key + ' ' + (from ?? '—') + ' → ' + (to ?? '—') + (a.stats.get(key)?.unit || ''),
              { id: key, from, to }
            );
        }
      }
      const manual = t.events.some((v) => v.manual);
      if (manual) q.intervened = true;
      const confirmation =
        t.events.some((v) =>
          ['payment', 'fee', 'choice', 'settlement', 'reset', 'respec'].includes(v.type)
        ) || manual;
      const log = {
        action: structuredClone(action),
        title: action.kind === 'sync' ? '检查自动取得' : P.walkTitle(a, action),
        run: q.run,
        phase: q.phase,
        events: t.events,
        manual
      };
      return {
        ok: true,
        state: q,
        events: t.events,
        log,
        choices: t.choices,
        frames: t.frames,
        confirmation,
        manual
      };
    } catch (err) {
      return {
        ok: false,
        state: original,
        reason: err.message.replace(/^成长与解锁 · /, ''),
        events: t.events,
        frames: [],
        choices: t.choices
      };
    }
  }
  function newWalk(a, options = {}) {
    const plan = a.growthPlans.get(options.planId);
    const initial = options.state
      ? structuredClone(options.state)
      : P.walkInitial(a, options.profileId ?? plan?.profileId ?? '');
    const origin = {
      initial,
      states: [initial],
      log: [],
      steps: [0],
      marks: [],
      choices: [],
      planId: plan?.id || '',
      cursor: 0,
      position: 0,
      state: initial
    };
    if (!options.state && options.auto !== false) {
      const result = propose(a, initial, { kind: 'sync' });
      if (result.ok && result.events.length) commitWalk(origin, result);
      else if (!result.ok) origin.error = result.reason;
    }
    return origin;
  }
  function commitWalk(w, result, plan = false) {
    if (!result.ok) return result;
    w.states.length = w.steps.length = w.cursor + 1;
    w.log.length = w.cursor;
    w.states.push(result.state);
    w.log.push(result.log);
    w.steps.push(w.position + (plan ? 1 : 0));
    w.choices = result.choices;
    w.error = '';
    w.state = result.state;
    w.cursor++;
    w.position = w.steps[w.cursor];
    return result;
  }
  function applyWalk(a, w, action, opt = {}) {
    return commitWalk(w, propose(a, w.state, action, opt), opt.plan);
  }
  function walkTo(w, cursor) {
    if (!Number.isInteger(cursor) || cursor < 0 || cursor >= w.states.length) return false;
    w.cursor = cursor;
    w.state = w.states[cursor];
    w.position = w.steps[cursor];
    w.error = '';
    w.choices = w.log[cursor - 1]?.events.filter((v) => v.type === 'choice') || [];
    return true;
  }
  function markWalk(w, name) {
    check(P.valid(name), '请填写存档点名称');
    // States are immutable after committing. A mark keeps its own branch even if forward history is replaced.
    w.marks.push({
      name,
      cursor: w.cursor,
      states: w.states.slice(0, w.cursor + 1),
      steps: w.steps.slice(0, w.cursor + 1),
      log: w.log.slice(0, w.cursor)
    });
    return w.marks.length - 1;
  }
  function restoreWalk(w, index) {
    const mark = w.marks[index];
    if (!mark) return false;
    for (const k of ['states', 'steps', 'log']) w[k] = mark[k].slice();
    return walkTo(w, mark.cursor);
  }
  function restartWalk(a, w) {
    const start = newWalk(a, { planId: w.planId, state: w.initial });
    const first = w.log[0]?.action.kind === 'sync';
    if (first) applyWalk(a, start, { kind: 'sync' });
    Object.assign(w, start, { marks: w.marks });
    return w;
  }
  Object.assign(P, {
    walkAutomatic: automatic,
    propose,
    newWalk,
    commitWalk,
    applyWalk,
    walkTo,
    markWalk,
    restoreWalk,
    restartWalk
  });
});
