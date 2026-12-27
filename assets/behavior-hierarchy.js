'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  function initialChild(sc, r, n, entry, stack) {
    if (!n?.child || !n.linkId) return;
    const target = B.find(sc.design.machines, n.linkId);
    if (
      !target ||
      !target.initialId ||
      B.chartType(target) !== 'state' ||
      stack.includes(target.id) ||
      stack.length > 64
    )
      return;
    const saved = n.history && n.history !== 'start' && r.memory?.get(n.id);
    const initialId = entry || saved?.at || n.entryId || target.initialId;
    if (!entry && n.history === 'deep' && saved) return structuredClone(saved);
    const sub = B.scene(sc.design, target.id);
    sub.caps = sc.caps;
    return B.begin(sub, { initialId, values: r.values, stack: [...stack, target.id] });
  }
  function enterChild(sc, r, node, entry, stack) {
    r.child = initialChild(sc, r, node, entry, stack);
    if (r.child) {
      // A nested state shares the instance parameters. Explicit calls instead copy only the mapped arguments.
      r.values = new Map(r.child.values);
      r.emitted.push(...r.child.emitted);
    }
  }
  function proposeChild(sc, prev, r, cmd, events, stack) {
    const n = sc.stateMap.get(prev.at);
    if (!n.child || !prev.child) return;
    const sub = B.scene(sc.design, n.linkId);
    sub.caps = sc.caps;
    const node = sub.stateMap.get(prev.child.at);
    if (node.final) return { result: node.result || node.name };
    const child = B.tick(sub, prev.child, { ...cmd, events, stack: [...stack, n.linkId], values: r.values });
    return { child, last: child.log.at(-1), name: sub.stateMap.get(child.at)?.name, scene: sub };
  }
  function stepCall(sc, r, a, when, notes, cmd = {}) {
    const state = r.calls?.get(a.id);
    const next = B.invoke(sc.design, a, r.values, state, {
      ...cmd,
      time: r.time,
      stack: cmd.stack || [sc.machine.id]
    });
    r.calls ??= new Map();
    r.calls.set(a.id, next);
    const name = B.find(sc.design.machines, a.targetId)?.name || '未指定';
    notes.push(B.phases[when] + ' · ' + name + ' · ' + (next.reason || B.statuses[next.result] || next.result));
    for (const [key, v] of next.writes) r.values.set(key, v);
    if (next.emitted) r.emitted.push(...next.emitted);
    if (next.status === 'success' || next.status === 'failure') r.callResult = next.result;
  }
  function childEvents(sc, r) {
    const list = [...(sc.outgoing.get(r.at) || [])];
    const node = sc.stateMap.get(r.at);
    if (node?.child && r.child) list.push(...childEvents(B.scene(sc.design, node.linkId), r.child));
    return list;
  }
  function pathOf(sc, r) {
    const node = sc.stateMap.get(r.at);
    const path = [node?.name || ''];
    if (node?.child && r.child) path.push(...pathOf(B.scene(sc.design, node.linkId), r.child));
    return path;
  }
  function diagnose(s, sc, add) {
    const m = sc.machine,
      d = s.behavior;
    if (!m) return;
    const refs = B.calledBy(d, m.id);
    for (const ref of refs)
      if (ref.r.child || ref.r.targetId) {
        if (B.chartType(m) === 'sequence')
          B.checkRow(add, '子行为', null, null, 'design-only', '设计时序不能作为执行目标', '错误');
        else if (B.chartSet(d, [m.id], false).has(ref.chart))
          B.checkRow(
            add,
            '子行为',
            null,
            null,
            'recursion',
            '存在循环调用 · ' + m.name + ' → ' + B.find(d.machines, ref.chart)?.name + ' → ' + m.name,
            '错误'
          );
      }
    for (const r of sc.states)
      if (r.child) {
        const target = B.find(d.machines, r.linkId);
        if (!target || B.chartType(target) !== 'state') add('child', '子状态需要关联一张状态图', r, null, '错误');
      }
    const ports = d.behaviorPorts.filter((a) => a.role === 'in' && a.required && a.literal === undefined);
    for (const r of [...sc.steps, ...B.rows(d, 'behaviorNodes', m.id)])
      if (r.targetId) {
        for (const p of ports)
          if (
            p.machineId === r.targetId &&
            !d.behaviorArgs.some(
              (a) =>
                a.portId === p.id &&
                (a.nodeId === r.id || a.stepId === r.id) &&
                (a.inputId || a.literal !== undefined)
            )
          ) {
            B.checkRow(
              add,
              '子行为',
              r.nodeType ? 'behaviorNodes' : 'behaviorSteps',
              r,
              'required-' + p.id,
              '调用缺少必填参数 · ' + p.name,
              '错误'
            );
          }
      }
  }
  B.diagnostics.push(diagnose);
  Object.assign(B, { enterChild, proposeChild, stepCall, childEvents, pathOf });
});
