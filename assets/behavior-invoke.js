'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const statuses = { success: '成功', failure: '失败', running: '运行中', unknown: '无法判断' };
  const lookup = (vars, inputs) => {
    const values = new Map(vars);
    for (const input of inputs) if (values.has(input.id)) values.set(input.name, values.get(input.id));
    return values;
  };
  function tickTree(d, m, prev = {}, cmd = {}) {
    const tree = B.tree(d, m.id),
      now = cmd.time ?? (prev.time || 0) + (cmd.advance || 0);
    const mem = structuredClone(prev.memory || new Map()),
      log = [],
      events = cmd.events || [];
    const values = new Map(cmd.values || prev.values);
    const inputs = d.behaviorInputs.filter((i) => i.planId === m.planId && i.kind !== 'event');
    for (const i of inputs) if (!values.has(i.id)) values.set(i.id, i.value);

    const rand = cmd.random || B.random(String(cmd.seed ?? 1) + '/' + (prev.turn || 0));
    const protectedPath = new Set();
    for (const id of mem.keys()) {
      let n = tree.map.get(id);
      if (!n?.protected) continue;
      while (n && !protectedPath.has(n.id)) {
        protectedPath.add(n.id);
        n = tree.map.get(n.parentId);
      }
    }
    const emitted = [],
      draws = new Map(prev.draws);
    let custom, reason;
    function visit(n, depth = 0) {
      if (!n || depth > 128) {
        reason = '树结构不完整或嵌套过深';
        return 'unknown';
      }
      cmd.trace?.('nodeStart', m, { nodeId: n.id, name: n.name });
      const children = tree.below(n.id),
        state = mem.get(n.id) || { start: now, index: 0 };
      const next = (a) => visit(a, depth + 1),
        first = () => next(children[0]);
      const finish = (status, explain) => {
        if (status === 'running' || status === 'unknown' || n.nodeType === 'cooldown') mem.set(n.id, state);
        else mem.delete(n.id);
        const entry = {
          nodeId: n.id,
          name: n.name,
          status,
          index: state.index,
          ready: state.ready,
          reason: explain || reason
        };
        log.push(entry);
        cmd.trace?.('node', m, entry);
        return status;
      };
      const fail = (msg) => {
        reason = msg;
        return finish('unknown', msg);
      };
      if (n.draft || !B.palette[n.nodeType]) return fail('节点待完善');
      const limit = B.nodeLimit(n.nodeType);
      if ((!children.length && limit) || children.length > limit) return fail('请检查子节点数量');
      switch (n.nodeType) {
        case 'condition':
        case 'guard': {
          let v = n.ruleId
            ? B.evaluateCondition(d, n.ruleId, { ...cmd, events: cmd.inbox || events, values, time: now }).value
            : n.test
              ? B.formula(n.test, lookup(values, inputs)).value
              : B.compare(values.get(n.inputId), n.op, n.literal);
          if (typeof v !== 'boolean' && !cmd.answers?.has(n.id)) return fail('条件缺少参数或不能判断');
          if (typeof v !== 'boolean') v = cmd.answers.get(n.id);
          return finish(
            v ? (n.nodeType === 'guard' ? first() : 'success') : 'failure',
            v ? '条件成立' : '条件不成立'
          );
        }
        case 'selector':
        case 'sequence': {
          const mode = n.nodeType === 'selector' ? 'failure' : 'success';
          let i = n.mode === 'memory' || protectedPath.has(n.id) ? state.index : 0;
          for (; i < children.length; i++) {
            const status = next(children[i]);
            state.index = i;
            if (status !== mode) return finish(status);
          }
          return finish(mode);
        }
        case 'parallel': {
          const required = n.mode === 'any' ? 1 : n.mode === 'count' ? n.threshold || 1 : children.length;
          const done = (state.done ??= new Map());
          for (const a of children)
            if (!done.has(a.id)) {
              const status = next(a);
              if (status === 'unknown') return finish(status);
              if (status !== 'running') done.set(a.id, status);
            }
          const ok = [...done.values()].filter((a) => a === 'success').length;
          return finish(
            ok >= required ? 'success' : children.length - done.size + ok < required ? 'failure' : 'running'
          );
        }
        case 'random':
        case 'weighted': {
          let chosen = tree.map.get(state.chosen);
          if (!chosen && (n.randomId || children.some((a) => a.weightExpr || a.cooldown))) {
            const rule = B.find(d.behaviorRandoms, n.randomId) || {
              id: n.id,
              mode: n.nodeType === 'weighted' ? 'weighted' : 'uniform'
            };
            const roll = B.draw(
              rule,
              children,
              { ...cmd, time: now, nodeId: n.id, values: lookup(values, inputs) },
              draws.get(n.id)
            );
            if (roll.error) return fail(roll.error);
            chosen = tree.map.get(roll.id);
            draws.set(n.id, roll.state);
          }
          if (!chosen)
            chosen =
              n.nodeType === 'random'
                ? children[Math.floor(rand() * children.length)]
                : B.pickWeighted(children, rand);
          if (!chosen) return fail('没有可选分支');
          state.chosen = chosen.id;
          return finish(next(chosen), '抽取「' + chosen.name + '」');
        }
        case 'branch': {
          if (!state.result) {
            const status = first();
            if (['running', 'unknown'].includes(status)) return finish(status);
            state.result = custom || status;
            custom = undefined;
          }
          const branch = children
            .slice(1)
            .find((c) => c.name === state.result || c.name === statuses[state.result]);
          return branch
            ? finish(next(branch), '结果 · ' + state.result)
            : fail('没有匹配「' + state.result + '」的分支');
        }
        case 'action': {
          const result = cmd.answers?.get(n.id) ?? n.result;
          if (!result) return fail('需要给出动作结果 · ' + n.name);
          if (!Object.hasOwn(statuses, result)) custom = result;
          return finish(
            Object.hasOwn(statuses, result) ? result : 'success',
            '动作结果 · ' + (statuses[result] || result)
          );
        }
        case 'event':
          return finish(events.includes(n.eventId) ? 'success' : 'running');
        case 'wait':
          return finish(now - state.start >= (n.seconds ?? 1) ? 'success' : 'running');
        case 'call': {
          const returned = invoke(d, n, values, state.call, { ...cmd, time: now, stack: cmd.stack || [m.id] });
          state.call = returned;
          for (const [k, v] of returned.writes || []) values.set(k, v);
          emitted.push(...(returned.emitted || []));
          custom = returned.result;
          if (returned.status === 'unknown') reason = returned.reason;
          return finish(returned.status, returned.reason);
        }
        case 'timeout':
          if (now - state.start >= (n.seconds ?? 1)) return finish('failure', '执行超时');
          break;
        case 'cooldown':
          if (state.ready > now) return finish('failure', '冷却中');
          break;
      }
      const child = first();
      if (child === 'running' || child === 'unknown') return finish(child);
      state.index++;
      switch (n.nodeType) {
        case 'invert':
          return finish(child === 'success' ? 'failure' : 'success');
        case 'succeed':
          return finish('success');
        case 'fail':
          return finish('failure');
        case 'loop':
          return finish('running');
        case 'repeat':
          return finish(state.index >= (n.count ?? 2) ? child : 'running');
        case 'retry':
          return finish(child === 'success' || state.index >= (n.count ?? 2) ? child : 'running');
        case 'untilSuccess':
          return finish(child === 'success' ? 'success' : 'running');
        case 'untilFailure':
          return finish(child === 'failure' ? 'success' : 'running');
        case 'cooldown':
          state.ready = now + (n.seconds ?? 1);
          break;
      }
      return finish(child);
    }
    if (tree.roots.length !== 1) reason = '请先设置唯一的根节点';
    const status = reason ? 'unknown' : visit(tree.roots[0]);
    return {
      status,
      reason,
      result: custom || status,
      values,
      emitted,
      log,
      memory: mem,
      draws,
      time: now,
      turn: (prev.turn || 0) + 1
    };
  }
  function invoke(d, caller, outer, previous, cmd = {}) {
    const target = B.find(d.machines, caller.targetId || caller.linkId);
    const stop = (reason) => ({ status: 'unknown', reason, writes: new Map() });
    if (!target) return stop('缺少调用目标');
    if (cmd.stack?.includes(target.id) || (cmd.stack || []).length > 64)
      return stop(
        '循环调用 · ' +
          [...(cmd.stack || []), target.id].map((id) => B.find(d.machines, id)?.name || id).join(' → ')
      );
    const ports = B.rows(d, 'behaviorPorts', target.id),
      args = d.behaviorArgs.filter(
        (a) => a[caller.nodeType ? 'nodeId' : caller.linkId ? 'stateId' : 'stepId'] === caller.id
      );
    const prev = previous?.status === 'running' ? previous : null;
    const values = new Map(prev?.values);
    if (!prev) {
      for (const i of d.behaviorInputs)
        if (i.planId === target.planId && i.kind !== 'event') values.set(i.id, i.value);
      for (const p of ports.filter((p) => p.role === 'in')) {
        const a = args.find((a) => a.portId === p.id);
        const v = (a?.inputId ? outer.get(a.inputId) : a?.literal) ?? p.literal;
        if (v === undefined && p.required) return stop('缺少必填参数 · ' + p.name);
        if (v !== undefined) values.set(p.inputId, v);
      }
    }
    const stack = [...(cmd.stack || []), target.id];
    cmd.trace?.('call', target, { caller: caller.id, values: new Map(values) });
    let r;
    switch (B.chartType(target)) {
      case 'rules': {
        const decision = B.decide(d, target.id, values, cmd);
        cmd.trace?.('rules', target, { decision });
        if (decision.error) return stop(decision.error);
        for (const match of decision.results)
          for (const v of match.outputs) if (v.inputId && v.value !== undefined) values.set(v.inputId, v.value);
        r = {
          status: decision.results.length ? 'success' : 'failure',
          result: decision.results[0]?.result,
          decision,
          values
        };
        break;
      }
      case 'tree':
        r = tickTree(d, target, prev || {}, { ...cmd, values, stack });
        break;
      case 'state': {
        if (!target.initialId) return stop('子行为缺少初始状态');
        if (cmd.runState) {
          r = cmd.runState(target, values, prev, stack);
          break;
        }
        const sc = B.scene(d, target.id);
        let frame = prev?.frame || B.begin(sc, { values, stack });
        let state = sc.stateMap.get(frame.at);
        if (!state?.final && prev) {
          frame = B.tick(sc, frame, { ...cmd, values, stack });
          state = sc.stateMap.get(frame.at);
        }
        cmd.trace?.('nested', target, { entry: frame.log.at(-1), pending: frame.pending });
        r = {
          status: frame.pending ? 'unknown' : state?.final ? 'success' : 'running',
          reason: frame.pending?.question,
          result: state?.result || state?.name,
          frame,
          values: frame.values,
          emitted: frame.emitted
        };
        break;
      }
      default:
        return stop('设计时序不会执行');
    }
    const writes = new Map();
    if (r.status === 'success')
      for (const p of ports.filter((p) => p.role === 'out')) {
        const a = args.find((a) => a.portId === p.id);
        if (a?.inputId && r.values.has(p.inputId)) writes.set(a.inputId, r.values.get(p.inputId));
      }
    cmd.trace?.('return', target, {
      caller: caller.id,
      result: r.result || r.status,
      writes,
      values: new Map(r.values)
    });
    return { ...r, writes, result: r.result || r.status };
  }
  Object.assign(B, { invoke, tickTree, statuses });
});
