'use strict';
(() => {
  const B = window.SB;
  const match = (r, c) =>
    r.machineId === c.machineId &&
    r.stateId === c.stateId &&
    r.transitionId === c.transitionId &&
    r.rule === c.rule;
  function review(d, c, status, reason = '') {
    const previous = d.behaviorReviews.find((r) => match(r, c));
    d.behaviorReviews = d.behaviorReviews.filter((r) => !match(r, c));
    if (!status) return;
    const { machineId, rule, stamp } = c;
    const entry = { id: previous?.id || B.id(), machineId, rule, stamp, status, reason };
    if (c.stateId) entry.stateId = c.stateId;
    if (c.transitionId) entry.transitionId = c.transitionId;
    d.behaviorReviews.push(entry);
  }
  function category(rule) {
    if (rule.startsWith('late-timer-') || rule === 'preempted-time') return '感知与时间';
    if (rule.startsWith('ref-')) return '引用';
    if (rule.startsWith('step-')) return '执行步骤';
    if (['event', 'compare', 'impossible', 'manual'].includes(rule)) return '事件与条件';
    if (['tie', 'cycle', 'duplicate'].includes(rule)) return '状态转换';
    return '状态机结构';
  }
  // Review ownership uses the translated row IDs. Evidence must survive ID translation and moving a node.
  function evidenceFor(s, sc) {
    const omit = new Set([
      'id',
      'planId',
      'machineId',
      'stateId',
      'transitionId',
      'x',
      'y',
      'curve',
      'bends',
      'expanded',
      'locked',
      'notes'
    ]);
    const items = B.byId(s.items || []),
      charts = B.byId(s.behavior.machines);
    function caption(key, v) {
      if (['from', 'to'].includes(key)) return sc.stateMap.get(v)?.name;
      if (['eventId', 'inputId', 'compareId', 'secondsId'].includes(key)) return sc.inputMap.get(v)?.name;
      if (key === 'linkId') return charts.get(v)?.name;
      if (key === 'capsuleId') return items.get(v)?.title;
      return v;
    }
    return (r) =>
      r &&
      Object.fromEntries(
        Object.entries(r)
          .filter(([k]) => !omit.has(k))
          .map(([k, v]) => [k, caption(k, v)])
      );
  }
  // Identify a concrete two-way wait in parallel entry chains. Timed waits have an escape.
  function checkWaits(s, sc, add) {
    const d = s.behavior;
    const read = (chart) => {
      const actions = chart.actions(chart.machine.initialId, 'enter').filter((r) => !r.draft);
      const index = actions.findIndex((a) => a.kind === 'waitEvent');
      const wait = actions[index];
      if (!wait || wait.deadline != null || actions[index - 1]?.kind === 'timeout') return;
      const input = chart.inputMap.get(wait.waitEventId);
      if (!input?.sharedKey?.trim()) return;
      const sent = actions
        .slice(index + 1)
        .filter((a) => a.kind === 'emit' && (!a.receiver || ['self', 'all'].includes(a.receiver)))
        .map((a) => chart.inputMap.get(a.inputId)?.sharedKey?.trim())
        .filter(Boolean);
      return sent.length ? { key: input.sharedKey.trim(), name: input.name, sent } : null;
    };
    const a = read(sc);
    if (!a) return;
    const seen = new Set();
    for (const b of d.behaviorBindings) {
      if (b.planId !== sc.plan.id || !b.capsuleId) continue;
      const plans = B.activePlans(s, { capsuleId: b.capsuleId });
      if (!plans.some((p) => p.id === b.planId)) continue;
      for (const p of plans) {
        if (!p.mainId || p.id === b.planId || seen.has(p.id)) continue;
        seen.add(p.id);
        const other = B.scene(d, p.mainId);
        if (!other.machine?.initialId) continue;
        const v = read(other);
        if (!v || !a.sent.includes(v.key) || !v.sent.includes(a.key)) continue;
        const issue = add(
          'wait-pair-' + seen.size,
          '与「' +
            p.name +
            '」相互等待。双方都要先收到对方的事件才会发送，若没有外部输入将一直等待。可改成先发送，或为等待设置时限。',
          sc.stateMap.get(sc.machine.initialId),
          null,
          '警告',
          '指定配置',
          [a, v, p.name]
        );
        issue.category = '并行与中断';
      }
    }
  }
  function checks(s, machineId, scene) {
    const d = s.behavior,
      result = [];
    const graphs = machineId ? [B.find(d.machines, machineId)].filter(Boolean) : d.machines;
    for (const m of graphs) {
      const sc = scene || B.scene(d, m.id);
      const logic = evidenceFor(s, sc);
      const add = (rule, message, n, t, level = '警告', basis = '已确认', evidence = []) => {
        const stateId = n?.id,
          transitionId = t?.id,
          machineId = m.id;
        const inputs = t
          ? [t.eventId, t.inputId, t.compareId, t.secondsId].filter(Boolean).map((id) => sc.inputMap.get(id))
          : [];
        const stamp = window.WorkspaceIO.fingerprint([
          rule,
          message,
          logic(n),
          logic(t),
          sc.stateMap.get(m.initialId)?.name,
          ...inputs.map(logic),
          ...evidence
        ]);
        const c = {
          rule,
          category: category(rule),
          machineId,
          stateId,
          transitionId,
          stamp,
          message,
          level,
          basis,
          planId: m.planId
        };
        c.review = d.behaviorReviews.find((r) => match(r, c) && r.stamp === stamp);
        result.push(c);
        return c;
      };
      for (const fn of B.diagnostics) fn(s, sc, add, result);
      if (B.chartType(m) === 'state' && sc.plan.mainId === m.id && m.initialId) checkWaits(s, sc, add);
      if (B.chartType(m) === 'state' && !m.initialId)
        add('initial', '选择一个初始状态后即可推演。', null, null, '错误');
      function missing(r, n, t) {
        for (const k of ['chartRef', 'capsuleRef'])
          if (r[k]) {
            const ref = r[k];
            add(
              'ref-' + k + '-' + window.WorkspaceIO.fingerprint([ref, r.name, r.when, r.order]),
              '「' + ref.name + '」待解析，请在引用位置指定对应对象。',
              n,
              t,
              '警告',
              '已确认',
              [ref]
            );
          }
      }
      for (const k of B.chartRows)
        for (const r of d[k])
          if (r.machineId === m.id && r.capsuleRef)
            B.checkRow(
              add,
              '引用',
              k,
              r,
              'ref-capsule',
              '「' + r.capsuleRef.name + '」待解析，请在引用位置指定对应对象。'
            );
      missing(m);
      if (sc.plan.mainId === m.id || !sc.plan.mainId) {
        missing(sc.plan);
        for (const b of d.behaviorBindings) if (b.planId === m.planId) missing(b);
        for (const i of sc.inputs) missing(i);
      }
      if (B.chartType(m) !== 'state') continue;
      const reached = new Set(m.initialId ? [m.initialId] : []);
      for (const id of reached)
        if (!sc.stateMap.get(id)?.final) for (const t of sc.outgoing.get(id) || []) reached.add(t.to);
      const auto = new Map();
      for (const n of sc.states) {
        const edges = sc.outgoing.get(n.id) || [];
        missing(n, n);
        if (m.initialId && !reached.has(n.id)) add('unreachable', '从初始状态无法到达，请检查入口连线。', n);
        if (n.final && edges.length)
          add('final', '结束状态不会执行后续转换。', n, null, '警告', '已确认', edges.map(logic));
        if (n.draft) add('draft', '此状态的设计待完善。', n, null, '提示');
        if (
          !n.final &&
          !n.draft &&
          !n.linkId &&
          !edges.length &&
          sc.incoming.has(n.id) &&
          !sc.actions(n.id, 'during').length &&
          !sc.actions(n.id, 'enter').length
        )
          add(
            'end-check',
            '进入后没有后续步骤或转换。若这是结束状态，可标为结束。',
            n,
            null,
            '提示',
            '需人工判断'
          );
        const fixed = edges
          .filter(
            (t) =>
              t.trigger === 'timeout' &&
              !t.secondsId &&
              !t.draft &&
              !t.held &&
              !t.cooldown &&
              (t.chance ?? 1) === 1 &&
              (!t.condition || t.condition === 'always') &&
              t.to !== t.from
          )
          .sort((a, b) => (a.seconds || 0) - (b.seconds || 0))[0];
        const seen = new Map();
        for (const t of edges) {
          if (
            !n.final &&
            fixed &&
            !t.draft &&
            t.trigger === 'timeout' &&
            !t.secondsId &&
            (t.seconds || 0) > (fixed.seconds || 0)
          )
            add(
              'preempted-time',
              '第 ' +
                (fixed.seconds || 0) +
                ' 秒会先转到「' +
                sc.stateMap.get(fixed.to)?.name +
                '」，本次停留等不到第 ' +
                t.seconds +
                ' 秒。请核对等待时间或为较早的转换加条件。',
              n,
              t,
              '警告',
              '指定配置',
              [logic(fixed)]
            );
          missing(t, n, t);
          const warn = (key, msg, level = '警告') => add(key, msg, n, t, level);
          if (t.draft || t.condition === 'draft') warn('draft', '转换待完善，推演时跳过。', '提示');
          if (['event', 'delay'].includes(t.trigger || 'event') && !t.eventId)
            warn('event', '指定触发事件，或改用条件或计时。', '错误');
          if (t.condition === 'compare' && (!t.inputId || (!t.compareId && t.value === undefined)))
            warn('compare', '补齐条件两边的参数或比较值。', '错误');
          if (
            t.condition === 'compare' &&
            t.inputId &&
            t.inputId === t.compareId &&
            ['gt', 'lt', 'ne'].includes(t.op)
          )
            warn('impossible', '同一参数与自身这样比较永远不成立。请更换比较对象或运算符。');
          if (t.condition === 'manual') add('manual', '需要在推演时人工判断。', n, t, '提示', '需人工判断');
          if (t.trigger === 'condition' && (!t.condition || t.condition === 'always') && !t.draft && !n.final) {
            if (!auto.has(n.id)) auto.set(n.id, []);
            auto.get(n.id).push(t);
          }
          if (t.draft || t.condition === 'draft') continue;
          const key = JSON.stringify([
            t.trigger || 'event',
            t.eventId,
            t.secondsId || t.seconds || 0,
            t.priority ?? 50
          ]);
          if (seen.has(key)) {
            const other = seen.get(key);
            const effect = (a) => sc.actions(a.id, 'effect').map(logic);
            const same =
              ['to', 'condition', 'inputId', 'compareId', 'op', 'value', 'description'].every(
                (k) => other[k] === t[k]
              ) && JSON.stringify(effect(t)) === JSON.stringify(effect(other));
            add(
              same ? 'duplicate' : 'tie',
              same ? '同一转换重复，建议合并。' : '同一触发的优先级并列。若同时成立，将按转换顺序选择。',
              n,
              t,
              '警告',
              same ? '已确认' : '指定配置',
              [logic(other), effect(t), effect(other)]
            );
          }
          seen.set(key, t);
        }
      }
      for (const a of sc.steps) {
        const n = sc.stateMap.get(a.stateId),
          t = sc.edgeMap.get(a.transitionId);
        missing(a, n, t);
        const description = !a.kind || a.kind === 'describe';
        if (a.kind === 'timer' && (a.timerPolicy === 'keep' || (!a.timerPolicy && a.survive)))
          add(
            'late-timer-' + a.when + '-' + sc.actions(a.stateId || a.transitionId, a.when).indexOf(a),
            '离开状态后计时仍会继续，到期可能触发事件。若只在本状态有效，请改为离开时取消。',
            n,
            t,
            '警告',
            '指定配置',
            [logic(a)]
          );
        if (
          a.draft ||
          (description && !a.text && !a.capsuleId && !a.capsuleRef) ||
          (!a.inputId && ['emit', 'set'].includes(a.kind)) ||
          (a.kind === 'call' && !a.targetId) ||
          (a.kind === 'set' && a.value === undefined && !a.expression)
        )
          add(
            'step-' + a.when + '-' + sc.actions(a.stateId || a.transitionId, a.when).indexOf(a),
            '步骤待完善，推演时不会执行。',
            n,
            t,
            '提示',
            '已确认',
            [logic(a)]
          );
      }
      // Iterative depth-first search keeps a long acyclic chain safe on small mobile stacks.
      const open = new Set(),
        closed = new Set(),
        flagged = new Set();
      for (const root of auto.keys()) {
        if (closed.has(root)) continue;
        const stack = [{ key: root, index: 0 }];
        while (stack.length) {
          const top = stack.at(-1);
          open.add(top.key);
          const t = auto.get(top.key)?.[top.index++];
          if (!t) {
            closed.add(top.key);
            open.delete(top.key);
            stack.pop();
            continue;
          }
          if (open.has(t.to)) {
            const path = stack
              .slice(stack.findIndex((x) => x.key === t.to) + 1)
              .map((x) => x.edge)
              .concat(t);
            const evidence = window.WorkspaceIO.fingerprint(path.map(logic));
            for (const edge of path)
              if (!flagged.has(edge.id)) {
                flagged.add(edge.id);
                add(
                  'cycle',
                  '无条件转换可形成零时间循环，请增加事件或等待。',
                  sc.stateMap.get(edge.from),
                  edge,
                  '警告',
                  '指定配置',
                  [evidence]
                );
              }
          } else if (!closed.has(t.to)) stack.push({ key: t.to, index: 0, edge: t });
        }
      }
    }
    return result;
  }
  Object.assign(B, { checks, review });
})();
