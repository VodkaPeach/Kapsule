'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const chartNames = { state: '状态图', tree: '行为树', rules: '条件规则表', sequence: '时序图' };
  const chartType = (m) => m?.kind || 'state';
  const chartRows = [
    'behaviorNodes',
    'behaviorColumns',
    'behaviorRows',
    'behaviorCells',
    'behaviorActors',
    'behaviorMessages',
    'behaviorPorts',
    'behaviorArgs'
  ];
  const textKeys = ['group', 'caption'];
  const logicKeys = [
    'nodeType',
    'parentId',
    'count',
    'threshold',
    'weight',
    'targetId',
    'literal',
    'low',
    'high',
    'mode',
    'reaction',
    'delay',
    'duration',
    'policy',
    'result',
    'entryId',
    'history',
    'child',
    'retain',
    'enabled',
    'fallback',
    'fromId',
    'toId',
    'actorId',
    'role',
    'required',
    'test',
    'boundary',
    'join',
    'formula',
    'choices',
    'timing',
    'amount',
    'itemType'
  ];
  const layoutKeys = ['width', 'hidden', 'direction', 'folded', 'pinned'];
  const generation = [
    '每个 machines 对象用 kind 指定 state（缺省）、tree、rules 或 sequence。图表内容写 machineId。behaviorNodes 用 nodeType、parentId、order 表示树。behaviorColumns、behaviorRows 和 behaviorCells 用 rowId、columnId、test 表示决策。behaviorActors、behaviorMessages 表示设计时序，fromId、toId 指向参与者，delay、reaction、duration 以秒计。behaviorPorts 与 behaviorArgs 描述输入输出及调用映射，targetId 指向被调图。order 属于执行顺序，不能以坐标替代。'
  ];
  const register = (k, label, fields, required, refs = {}, copy = true) => {
    if (B.fields[k]) throw Error('重复的行为集合 ' + k);
    B.collections.push(k);
    B.labels[k] = label;
    B.references[k] = refs;
    B.fields[k] = { ...fields };
    B.needs[k] = required;
    if (refs.capsuleId) B.fields[k].capsuleRef = 'external';
    if (copy) B.copyKinds.push(k);
  };
  const extend = (k, fields, refs = {}) => {
    Object.assign(B.fields[k], fields);
    Object.assign(B.references[k], refs);
  };
  const rows = (d, k, id) => B.ordered(d[k].filter((a) => a.machineId === id));
  const move = (d, k, id, to, before = true, subset) => {
    if (id === to) return;
    const ordered = B.ordered(subset || d[k].filter((a) => a.machineId === B.find(d[k], id).machineId));
    const r = B.find(ordered, id);
    if (!r) return;
    const list = ordered.filter((a) => a.id !== id),
      i = list.findIndex((a) => a.id === to);
    list.splice(i < 0 ? list.length : i + Number(!before), 0, r);
    list.forEach((a, j) => (a.order = j + 1));
  };
  const create = (d, k, machineId, fields = {}) => {
    const order = d[k].reduce((n, r) => (r.machineId === machineId ? Math.max(n, r.order || 0) : n), 0) + 1;
    return B.append(d[k], { machineId, order, ...fields });
  };
  const checkRow = (add, category, k, row, tag, message, level = '警告', evidence = []) => {
    const issue = add(tag + '-' + (row?.id || 'chart'), message, null, null, level, '已确认', evidence);
    Object.assign(issue, { category, focusKind: k, focusId: row?.id });
  };
  const calledBy = (d, id) => {
    const owner = B.owners(d),
      result = [];
    for (const k of ['states', 'behaviorSteps', 'behaviorCells', 'behaviorNodes'])
      for (const r of d[k])
        if ((k === 'states' ? r.linkId : r.targetId) === id) result.push({ k, r, chart: owner.chart(k, r) });
    return result;
  };
  const chartSet = (d, ids, links = true) => {
    const set = new Set(ids),
      byChart = new Map(),
      owner = B.owners(d);
    for (const k of ['states', 'behaviorSteps', 'behaviorCells', 'behaviorNodes']) {
      for (const r of d[k]) {
        const id = r.targetId || (links || r.child ? r.linkId : null);
        if (!id) continue;
        const key = owner.chart(k, r);
        if (!byChart.has(key)) byChart.set(key, []);
        byChart.get(key).push(id);
      }
    }
    for (const id of set) for (const target of byChart.get(id) || []) set.add(target);
    return set;
  };
  const cloneChart = (d, machineId, name) => {
    const owner = B.owners(d),
      selected = Object.fromEntries(
        ['machines', 'states', 'transitions', 'behaviorSteps', 'behaviorMarks', ...chartRows].map((k) => [
          k,
          d[k].filter((r) => owner.chart(k, r) === machineId)
        ])
      );
    const resolve = B.cloneRows(d, selected);
    const m = B.find(d.machines, resolve('machines', machineId));
    m.name = name;
    m.order = d.machines.length;
    return { m, resolve };
  };
  Object.assign(B, {
    chartNames,
    chartType,
    chartRows,
    textKeys,
    logicKeys,
    layoutKeys,
    generation,
    register,
    extend,
    rows,
    move,
    create,
    checkRow,
    calledBy,
    chartSet,
    cloneChart
  });
  B.types.literal = (v) => B.types.value(v) || typeof v === 'string';
  extend('machines', {
    kind: Object.keys(chartNames),
    direction: ['down', 'right'],
    policy: ['first', 'priority', 'all', 'unique', 'weighted'],
    timing: ['order', 'exact']
  });
  extend(
    'states',
    {
      child: 'boolean',
      entryId: 'ref',
      history: ['start', 'shallow', 'deep'],
      result: 'text',
      folded: 'boolean'
    },
    { entryId: 'states' }
  );
  extend('transitions', { retain: 'boolean', entryId: 'ref', result: 'text' }, { entryId: 'states' });
  B.fields.transitions.trigger.push('result');
  B.fields.behaviorSteps.kind.push('call');
  extend('behaviorSteps', { targetId: 'ref', result: 'text' }, { targetId: 'machines' });
  const base = { machineId: 'id', order: 'number', notes: 'text' };
  const ref = { machineId: 'machines' };
  function define(k, label, fields, needs = [], refs = {}) {
    register(k, label, { ...base, ...fields }, ['machineId', ...needs], { ...ref, ...refs });
  }
  define(
    'behaviorNodes',
    '树节点',
    {
      name: 'name',
      nodeType: [],
      parentId: 'ref',
      targetId: 'ref',
      capsuleId: 'ref',
      inputId: 'ref',
      eventId: 'ref',
      op: ['eq', 'ne', 'lt', 'lte', 'gt', 'gte'],
      literal: 'literal',
      count: 'positive',
      seconds: 'seconds',
      weight: 'seconds',
      threshold: 'positive',
      result: 'text',
      test: 'text',
      folded: 'boolean',
      x: 'number',
      y: 'number',
      draft: 'boolean',
      mode: ['all', 'any', 'count', 'memory', 'reactive']
    },
    ['name', 'nodeType'],
    {
      parentId: 'behaviorNodes',
      targetId: 'machines',
      capsuleId: 'items',
      inputId: 'behaviorInputs',
      eventId: 'behaviorInputs'
    }
  );
  define(
    'behaviorColumns',
    '规则列',
    {
      name: 'name',
      role: ['in', 'out'],
      itemType: ['flag', 'number', 'enum', 'text', 'capsule', 'behavior'],
      choices: 'text',
      inputId: 'ref',
      literal: 'literal',
      width: 'positive',
      hidden: 'boolean',
      pinned: 'boolean'
    },
    ['name', 'role', 'itemType'],
    { inputId: 'behaviorInputs' }
  );
  define(
    'behaviorRows',
    '规则行',
    {
      name: 'name',
      group: 'text',
      priority: 'number',
      weight: 'seconds',
      enabled: 'boolean',
      fallback: 'boolean',
      join: ['all', 'any'],
      result: 'text'
    },
    ['name']
  );
  define(
    'behaviorCells',
    '规则单元格',
    {
      rowId: 'id',
      columnId: 'id',
      test: ['any', 'eq', 'ne', 'lt', 'lte', 'gt', 'gte', 'range', 'formula', 'ref', 'behavior'],
      literal: 'literal',
      low: 'number',
      high: 'number',
      boundary: ['[]', '()', '[)', '(]'],
      formula: 'text',
      inputId: 'ref',
      targetId: 'ref',
      capsuleId: 'ref'
    },
    ['rowId', 'columnId'],
    {
      rowId: 'behaviorRows',
      columnId: 'behaviorColumns',
      inputId: 'behaviorInputs',
      targetId: 'machines',
      capsuleId: 'items'
    }
  );
  define('behaviorActors', '时序参与者', { name: 'name', capsuleId: 'ref' }, ['name'], { capsuleId: 'items' });
  define(
    'behaviorMessages',
    '时序内容',
    {
      name: 'name',
      kind: ['message', 'self', 'wait', 'return', 'branch', 'else', 'loop', 'parallel', 'end', 'note', 'mark'],
      fromId: 'ref',
      toId: 'ref',
      eventId: 'ref',
      delay: 'seconds',
      duration: 'seconds',
      reaction: 'seconds',
      count: 'positive',
      test: 'text'
    },
    ['name', 'kind'],
    { fromId: 'behaviorActors', toId: 'behaviorActors', eventId: 'behaviorInputs' }
  );
  define(
    'behaviorPorts',
    '子行为参数',
    { name: 'name', role: ['in', 'out'], inputId: 'id', required: 'boolean', literal: 'literal' },
    ['name', 'role', 'inputId'],
    { inputId: 'behaviorInputs' }
  );
  define(
    'behaviorArgs',
    '调用映射',
    { stateId: 'ref', stepId: 'ref', nodeId: 'ref', portId: 'id', inputId: 'ref', literal: 'literal' },
    ['portId'],
    {
      stateId: 'states',
      stepId: 'behaviorSteps',
      nodeId: 'behaviorNodes',
      portId: 'behaviorPorts',
      inputId: 'behaviorInputs'
    }
  );
  const typed = {
    behaviorNodes: 'tree',
    behaviorRows: 'rules',
    behaviorColumns: 'rules',
    behaviorCells: 'rules',
    behaviorActors: 'sequence',
    behaviorMessages: 'sequence',
    states: 'state',
    transitions: 'state'
  };
  function callOwner(r, maps) {
    return maps.states.get(r.stateId) || maps.behaviorNodes.get(r.nodeId) || maps.behaviorSteps.get(r.stepId);
  }
  B.integrity.push(({ behavior: d }, maps, check) => {
    const unique = new Set();
    for (const k of [...chartRows, 'states', 'transitions', 'behaviorSteps']) {
      for (const r of d[k]) {
        const m = maps.machines.get(
          r.machineId || maps.states.get(r.stateId)?.machineId || maps.transitions.get(r.transitionId)?.machineId
        );
        check(m && (!typed[k] || chartType(m) === typed[k]), B.labels[k] + ' 的所属图表不符');
        if (r.targetId) check(maps.machines.get(r.targetId).planId === m.planId, '调用目标应属于当前方案');
        if (r.entryId)
          check(
            maps.states.get(r.entryId).machineId === (k === 'states' ? r.linkId : maps.states.get(r.to)?.linkId),
            '子状态入口不属于目标图'
          );
        if (r.inputId || r.eventId) {
          for (const key of ['inputId', 'eventId'])
            if (r[key]) {
              const value = maps.behaviorInputs.get(r[key]);
              check(
                value.planId === m.planId &&
                  (key === 'eventId' || r.kind === 'emit') === (value.kind === 'event'),
                '图表所用参数或事件的类型、方案不符'
              );
            }
        }
        if (!chartRows.includes(k)) continue;
        for (const [key, target] of Object.entries(B.references[k]))
          if (r[key] && chartRows.includes(target) && key !== 'portId' && key !== 'baseId')
            check(maps[target].get(r[key]).machineId === m.id, '不能关联其他图中的' + B.labels[target]);
        for (const field of ['count', 'threshold'])
          if (r[field] != null) check(Number.isSafeInteger(r[field]), '次数和数量需要正整数');
        let token;
        if (k === 'behaviorCells') token = [k, r.columnId, r.rowId];
        if (k === 'behaviorPorts') {
          token = [k, r.machineId, r.role, r.inputId];
          if (r.literal !== undefined)
            check(B.accepts(maps.behaviorInputs.get(r.inputId), r.literal), '调用默认值类型不符');
        }
        if (k === 'behaviorArgs') {
          const call = callOwner(r, maps),
            port = maps.behaviorPorts.get(r.portId);
          const chart =
            call?.machineId ||
            maps.states.get(call?.stateId)?.machineId ||
            maps.transitions.get(call?.transitionId)?.machineId;
          if (r.portRef) {
            check(
              [r.stateId, r.nodeId, r.stepId].filter(Boolean).length === 1 &&
                chart === m.id &&
                (call.targetId || call.linkId || call.chartRef),
              '待解析的端口缺少对应调用'
            );
            continue;
          }
          check(
            port &&
              [r.stateId, r.nodeId, r.stepId].filter(Boolean).length === 1 &&
              chart === m.id &&
              (call.targetId || call.linkId) === port.machineId,
            '调用映射的来源或目标不符'
          );
          if (r.literal !== undefined)
            check(
              port.role === 'in' && !r.inputId && B.accepts(maps.behaviorInputs.get(port.inputId), r.literal),
              '调用映射常量无效'
            );
          if (r.inputId)
            check(
              maps.behaviorInputs.get(port.inputId).kind === maps.behaviorInputs.get(r.inputId).kind,
              '映射两端参数类型不同'
            );
          token = [k, r.stateId, r.nodeId, r.stepId, r.portId];
        }
        if (token) {
          const key = JSON.stringify(token);
          check(!unique.has(key), B.labels[k] + ' 重复');
          unique.add(key);
        }
      }
    }
    const seen = new Set();
    for (const row of d.behaviorNodes) {
      const path = new Set();
      for (let a = row; a && !seen.has(a.id); a = maps.behaviorNodes.get(a.parentId)) {
        check(!path.has(a.id), '不能把树节点移到自己的分支下');
        path.add(a.id);
      }
      for (const id of path) seen.add(id);
    }
  });
  B.cleanups.push((d, removed, gone, drop) => {
    const lost = new Set(removed.behaviorNodes);
    if (lost.size) {
      const children = new Map();
      for (const n of d.behaviorNodes) {
        if (!children.has(n.parentId)) children.set(n.parentId, []);
        children.get(n.parentId).push(n.id);
      }
      for (const id of lost) for (const child of children.get(id) || []) lost.add(child);
    }
    for (const k of chartRows) {
      drop(
        k,
        (r) =>
          gone('machines', r.machineId) ||
          (k === 'behaviorNodes' && lost.has(r.id)) ||
          (k === 'behaviorPorts' && gone('behaviorInputs', r.inputId)) ||
          (k === 'behaviorCells' && (gone('behaviorRows', r.rowId) || gone('behaviorColumns', r.columnId))) ||
          (k === 'behaviorArgs' &&
            ['stateId', 'nodeId', 'stepId', 'portId', 'inputId'].some((key) =>
              gone(B.references[k][key], r[key])
            ))
      );
      for (const r of d[k])
        for (const [f, target] of Object.entries(B.references[k]))
          if (f !== 'baseId' && gone(target, r[f])) delete r[f];
    }
    for (const r of [...d.states, ...d.transitions, ...d.behaviorSteps]) {
      if (gone('machines', r.targetId)) {
        delete r.targetId;
        r.draft = true;
      }
      if (gone('states', r.entryId) || (r.entryId && r.machineId && !r.linkId && !r.to)) delete r.entryId;
    }
  });
  const selectedKinds = [
    'states',
    'behaviorNodes',
    'behaviorRows',
    'behaviorColumns',
    'behaviorActors',
    'behaviorMessages'
  ];
  const selectionKeys = (a) => selectedKinds.flatMap((k) => (a[k] || []).map((r) => r.id));
  Object.assign(B, { selectedKinds, selectionKeys });
  B.scopedRows.push((ctx, phase) => {
    const { a, out, machines, scope, keys, wholePlan } = ctx;
    if (phase === 'before') {
      if (wholePlan) return;
      if (scope !== 'selection') {
        if (!ctx.opt.omitCalls) for (const id of chartSet(a, machines, false)) machines.add(id);
        return;
      }
      const local = new Set();
      for (const k of selectedKinds) for (const r of a[k]) if (keys.has(r.id)) local.add(r.machineId);
      ctx.local = local;
      const nodeSet = (ctx.nodeSet = new Set()),
        rowSet = (ctx.rowSet = new Set()),
        actors = (ctx.actors = new Set());
      for (const id of local) {
        machines.add(id);
        const m = B.find(a.machines, id);
        if (chartType(m) === 'tree') {
          const t = B.tree(a, id);
          for (const n of t.nodes) if (keys.has(n.id)) for (const item of t.branch(n.id)) nodeSet.add(item);
        }
        if (chartType(m) === 'rules') {
          const includeRows = a.behaviorColumns.some((c) => c.machineId === id && keys.has(c.id));
          for (const r of a.behaviorRows)
            if (r.machineId === id && (keys.has(r.id) || includeRows)) rowSet.add(r.id);
        }
      }
      const selectedEdges = new Set(
        a.transitions.filter((r) => keys.has(r.from) && keys.has(r.to)).map((r) => r.id)
      );
      const calls = [
        ...a.states.filter((r) => keys.has(r.id) && (r.child || r.entryId)),
        ...a.behaviorSteps.filter((r) => keys.has(r.stateId) || selectedEdges.has(r.transitionId)),
        ...a.behaviorNodes.filter((r) => nodeSet.has(r.id)),
        ...a.behaviorCells.filter((r) => rowSet.has(r.rowId))
      ];
      const deps = ctx.opt.omitCalls
        ? new Set()
        : chartSet(a, calls.map((r) => r.targetId || r.linkId).filter(Boolean), false);
      for (const id of deps) {
        machines.add(id);
        local.delete(id);
      }
      for (const n of a.states) if (deps.has(n.machineId)) keys.add(n.id);
      for (const r of a.behaviorMessages)
        if (keys.has(r.id)) {
          actors.add(r.fromId);
          actors.add(r.toId);
        }
      return;
    }
    if (phase !== 'select') return;
    const steps = new Set(out.behaviorSteps.map((r) => r.id));
    for (const k of chartRows)
      out[k] = a[k].filter((r) => {
        if (!machines.has(r.machineId)) return false;
        if (!ctx.local?.has(r.machineId)) return true;
        switch (k) {
          case 'behaviorNodes':
            return ctx.nodeSet.has(r.id);
          case 'behaviorArgs':
            return keys.has(r.stateId) || steps.has(r.stepId) || ctx.nodeSet.has(r.nodeId);
          case 'behaviorCells':
            return ctx.rowSet.has(r.rowId);
          case 'behaviorRows':
            return ctx.rowSet.has(r.id);
          case 'behaviorMessages':
            return keys.has(r.id);
          case 'behaviorActors':
            return keys.has(r.id) || ctx.actors.has(r.id);
          default:
            return true;
        }
      });
    if (ctx.local)
      for (const n of out.behaviorNodes)
        if (ctx.local.has(n.machineId) && !ctx.nodeSet.has(n.parentId)) n.parentId = '';
    const expressions = [
      ...out.behaviorNodes.map((r) => r.test),
      ...out.behaviorCells.map((r) => r.formula)
    ].filter(Boolean);
    if (expressions.length)
      for (const i of a.behaviorInputs)
        if (ctx.plans.has(i.planId) && expressions.some((text) => text.includes('[' + i.name + ']')))
          ctx.inputs.add(i.id);
  });
});
