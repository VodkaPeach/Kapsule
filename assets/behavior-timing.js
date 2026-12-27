'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const messageTypes = {
    message: '消息',
    self: '自身操作',
    wait: '等待',
    return: '返回',
    branch: '分支',
    else: '否则',
    loop: '循环',
    parallel: '并行',
    end: '结束区段',
    note: '注释',
    mark: '时间标记'
  };
  const actor = (d, machineId, name, capsuleId = '') =>
    B.create(d, 'behaviorActors', machineId, { name, capsuleId });
  const message = (d, machineId, name, kind = 'message', data = {}) =>
    B.create(d, 'behaviorMessages', machineId, { name, kind, ...data });
  const exchange = new Set(['message', 'return', 'self']);
  function timeline(d, machineId) {
    const actors = B.rows(d, 'behaviorActors', machineId),
      items = B.rows(d, 'behaviorMessages', machineId),
      stack = [],
      issues = [];
    let elapsed = 0;
    const rows = items.map((a, index) => {
      if (a.kind === 'end' || a.kind === 'else') {
        const group = stack.at(-1);
        if (!group || (a.kind === 'else' && !['parallel', 'branch'].includes(group.kind)))
          issues.push([a, '没有对应的区段起点']);
        else {
          group.end = Math.max(group.end, elapsed);
          if (a.kind === 'else') elapsed = group.start;
          else {
            stack.pop();
            elapsed = group.end;
            if (group.kind === 'loop') elapsed = group.start + (group.end - group.start) * (group.count || 1);
          }
        }
      }
      const start = elapsed + (a.delay || 0) + (a.reaction || 0),
        end = start + (a.duration || 0);
      elapsed = end;
      const row = { ...a, index, start, end, depth: stack.length };
      if (['branch', 'loop', 'parallel'].includes(a.kind)) stack.push(row);
      if (exchange.has(a.kind) && (!a.fromId || (!a.toId && a.kind !== 'self')))
        issues.push([a, '缺少发送或接收方']);
      return row;
    });
    for (const a of stack) issues.push([a, '区段尚未结束']);
    return { actors, rows, issues, duration: elapsed };
  }
  function traceOf(sc, run) {
    return run.log.flatMap((step) =>
      (step.events || []).map((id) => ({ eventId: id, name: sc.inputMap.get(id)?.name || id, time: step.time }))
    );
  }
  function compareTimeline(d, id, trace) {
    const exact = B.find(d.machines, id)?.timing === 'exact';
    const expected = timeline(d, id).rows.filter((r) => exchange.has(r.kind)),
      result = [];
    let cursor = 0;
    for (const r of expected) {
      const i = trace.findIndex(
        (a, j) =>
          j >= cursor &&
          (r.eventId ? a.eventId === r.eventId : r.name === a.name) &&
          (!a.fromId || !r.fromId || r.fromId === a.fromId) &&
          (!a.toId || !r.toId || r.toId === a.toId)
      );
      if (i === -1) {
        result.push({ expected: r, status: '遗漏' });
        continue;
      }
      for (; cursor < i; cursor++) result.push({ actual: trace[cursor], status: '额外' });
      const actual = trace[cursor++],
        diff = exact ? Math.round((actual.time - r.start) * 1e6) / 1e6 : 0;
      result.push({ expected: r, actual, diff, status: diff < 0 ? '提前' : diff > 0 ? '延迟' : '一致' });
    }
    for (; cursor < trace.length; cursor++) result.push({ actual: trace[cursor], status: '额外' });
    return result;
  }
  B.diagnostics.push((s, sc, add) => {
    if (B.chartType(sc.machine) !== 'sequence') return;
    const t = timeline(s.behavior, sc.machine.id);
    for (const [a, why] of t.issues)
      B.checkRow(add, '时序图', 'behaviorMessages', a, 'sequence', a.name + ' · ' + why);
  });
  Object.assign(B, { messageTypes, actor, message, timeline, traceOf, compareTimeline });
});
