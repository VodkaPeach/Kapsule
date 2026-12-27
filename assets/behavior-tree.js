'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  // The order field is the only order read by the runner. A diagram may be moved freely.
  const palette = {
    selector: ['选择', '组合', '从前往后尝试，成功即停。', '先避开玩家，再调查异响。'],
    sequence: ['顺序', '组合', '依次执行，失败即停。', '抵达声源后搜索。'],
    parallel: ['并行', '组合', '同时推进，按成功数量判断。', '照明时继续游动。'],
    random: ['随机选择', '组合', '等概率选择一个分支。', '随机向左或向右巡逻。'],
    weighted: ['加权选择', '组合', '按各子节点的权重选择。', '3 份调查，1 份等待。'],
    branch: ['结果分支', '组合', '按第一项返回值选择同名分支。', '调查返回危险时撤离。'],
    condition: ['判断', '判断', '比较参数或计算条件表达式。', '声源距离 ≤ 听觉范围。'],
    guard: ['条件守卫', '修饰', '条件成立时执行子节点。', '有电时才开门。'],
    invert: ['取反', '修饰', '成功与失败互换。', '没有看见玩家。'],
    repeat: ['重复', '修饰', '执行指定次数。', '绕船搜索三次。'],
    retry: ['有限重试', '修饰', '失败后再试，达到上限停止。', '靠近声源最多三次。'],
    loop: ['循环', '修饰', '每轮结束后重新执行。', '沿外圈往返。'],
    untilSuccess: ['直到成功', '修饰', '失败时继续，成功后结束。', '直到抵达目标。'],
    untilFailure: ['直到失败', '修饰', '成功时继续，失败后结束。', '直到失去视野。'],
    cooldown: ['冷却', '修饰', '完成后等待指定时间才能再执行。', '十秒内只报告一次。'],
    timeout: ['超时', '修饰', '超过时限后以失败结束。', '五秒未找到则返回。'],
    succeed: ['强制成功', '修饰', '完成后统一返回成功。', '未获得战利品也可离开。'],
    fail: ['强制失败', '修饰', '完成后统一返回失败。', '发出警报后尝试下一个分支。'],
    wait: ['等待', '执行', '到达时限后成功。', '停留两秒。'],
    event: ['等待事件', '执行', '接收指定事件后成功。', '等候机械门解锁。'],
    action: ['执行动作', '执行', '引用胶囊或返回指定结果。', '搜索附近。'],
    call: ['调用子行为', '执行', '传递参数，使用子行为的结果。', '调用搜索子树。']
  };
  B.fields.behaviorNodes.nodeType.push(...Object.keys(palette));
  const nodeLimit = (type) => (palette[type]?.[1] === '修饰' ? 1 : palette[type]?.[1] === '组合' ? Infinity : 0);
  const node = (d, machineId, name, nodeType = 'action', parentId = '', extra = {}) =>
    B.create(d, 'behaviorNodes', machineId, { name, nodeType, parentId, ...extra });
  function tree(d, id) {
    const nodes = B.rows(d, 'behaviorNodes', id),
      map = B.byId(nodes),
      children = new Map();
    for (const n of nodes) {
      const k = n.parentId || '';
      if (!children.has(k)) children.set(k, []);
      children.get(k).push(n);
    }
    const below = (id) => children.get(id || '') || [];
    const branch = (id) => {
      const set = new Set([id]);
      for (const k of set) for (const row of below(k)) set.add(row.id);
      return set;
    };
    return { nodes, map, below, roots: below(''), branch };
  }
  function graft(d, id, parentId = '', to = '', before = true) {
    const r = B.find(d.behaviorNodes, id),
      t = tree(d, r.machineId),
      owner = t.map.get(parentId);
    if (parentId && (!owner || t.branch(id).has(parentId))) throw Error('不能把节点移入自己的分支或其他图');
    if (owner && t.below(parentId).filter((n) => n.id !== id).length >= nodeLimit(owner.nodeType))
      throw Error('目标不能再添加子节点');
    r.parentId = parentId;
    B.move(d, 'behaviorNodes', id, to, before, tree(d, r.machineId).below(parentId));
  }
  function wrap(d, ids, type, name = palette[type][0]) {
    const rows = B.ordered(d.behaviorNodes.filter((n) => ids.has(n.id))),
      h = rows[0];
    if (!h || rows.some((r) => r.parentId !== h.parentId || r.machineId !== h.machineId))
      throw Error('请选择同一父节点下的分支');
    const siblings = tree(d, h.machineId).below(h.parentId);
    if (siblings.indexOf(rows.at(-1)) - siblings.indexOf(h) !== rows.length - 1) throw Error('请选择相邻的分支');
    const outer = node(d, h.machineId, name, type, h.parentId, { order: h.order });
    const group =
      rows.length > 1 && nodeLimit(type) === 1 ? node(d, h.machineId, '依次执行', 'sequence', outer.id) : outer;
    if (!nodeLimit(type)) throw Error('插入父节点需要组合或修饰节点');
    for (const r of rows) r.parentId = group.id;
    return outer;
  }
  function extractTree(d, id, name, copy = false) {
    const root = B.find(d.behaviorNodes, id),
      t = tree(d, root.machineId),
      keys = t.branch(id);
    const current = B.find(d.machines, root.machineId),
      target = B.machine(d, B.find(d.behaviorPlans, current.planId), name, 'tree');
    const nodes = t.nodes.filter((n) => keys.has(n.id)),
      args = d.behaviorArgs.filter((a) => keys.has(a.nodeId));
    if (copy) {
      const resolve = B.cloneRows(
        d,
        { behaviorNodes: nodes, behaviorArgs: args },
        (k, r) => (r.machineId = target.id)
      );
      B.find(d.behaviorNodes, resolve('behaviorNodes', id)).parentId = '';
    } else {
      node(d, root.machineId, name, 'call', root.parentId, { order: root.order, targetId: target.id });
      root.parentId = '';
      for (const r of [...nodes, ...args]) r.machineId = target.id;
    }
    return target;
  }
  function treeLayout(d, m, reset = false) {
    const t = tree(d, m.id),
      horizontal = m.direction === 'right',
      ordered = [],
      positions = new Map();
    let next = 0;
    const stack = t.roots
      .slice()
      .reverse()
      .map((n) => ({ n, depth: 0 }));
    while (stack.length) {
      const { n, depth, done } = stack.pop(),
        children = n.folded ? [] : t.below(n.id);
      if (!done) {
        ordered.push({ n, depth });
        stack.push({ n, depth, done: true });
        for (const child of children.slice().reverse()) stack.push({ n: child, depth: depth + 1 });
        continue;
      }
      const spot = children.length
        ? (positions.get(children[0].id).spot + positions.get(children.at(-1).id).spot) / 2
        : next++;
      const x = 24 + (horizontal ? depth * 238 : spot * 196),
        y = 28 + (horizontal ? spot * 96 : depth * 124);
      if (reset) {
        delete n.x;
        delete n.y;
      }
      positions.set(n.id, { x: n.x ?? x, y: n.y ?? y, spot });
    }
    return { ordered, positions, t };
  }
  B.diagnostics.push((s, sc, add) => {
    const m = sc.machine;
    if (B.chartType(m) !== 'tree') return;
    const t = tree(s.behavior, m.id);
    const warn = (r, code, desc) =>
      B.checkRow(add, '行为树', 'behaviorNodes', r, code, (r ? r.name + ' · ' : '') + desc, '错误', [
        r?.nodeType,
        t.below(r?.id).map((n) => n.name)
      ]);
    if (t.roots.length !== 1) warn(null, 'root', '需要一个根节点，当前有 ' + t.roots.length + ' 个');
    for (const n of t.nodes) {
      const count = t.below(n.id).length,
        max = nodeLimit(n.nodeType);
      if (count > max || (max && !count))
        warn(
          n,
          'children',
          max === 1 ? '修饰节点需要一个子节点' : max ? '请添加子节点' : '执行和判断节点不能包含分支'
        );
      if (n.nodeType === 'call' && !n.targetId) warn(n, 'target', '请选择子行为');
      if (n.nodeType === 'event' && !n.eventId) warn(n, 'event', '请选择等候的事件');
      if (['guard', 'condition'].includes(n.nodeType) && !n.inputId && !n.test && !n.ruleId)
        warn(n, 'test', '请填写条件');
      if (['selector', 'sequence', 'weighted'].includes(n.nodeType) && count) {
        let blocked;
        for (const child of t.below(n.id)) {
          if (n.nodeType === 'weighted' && child.weight === 0 && !child.weightExpr && !n.randomId)
            warn(child, 'zero-weight', '权重为零，不会被选中。若要启用，请设置正权重。');
          if (blocked)
            warn(
              child,
              'shadowed-branch',
              '前面的「' + blocked.name + '」会结束本次判断，此分支不会执行。请核对顺序。'
            );
          if (
            !child.draft &&
            t.below(child.id).length === 1 &&
            ((n.nodeType === 'selector' && child.nodeType === 'succeed') ||
              (n.nodeType === 'sequence' && child.nodeType === 'fail'))
          )
            blocked = child;
        }
      }
      if (
        n.nodeType === 'weighted' &&
        count &&
        !n.randomId &&
        t.below(n.id).every((r) => r.weight === 0 && !r.weightExpr)
      )
        warn(n, 'weight', '没有可选权重');
      if (n.nodeType === 'parallel' && n.mode === 'count' && n.threshold > count)
        warn(n, 'threshold', '要求的成功数量超过分支数');
    }
  });
  Object.assign(B, { palette, nodeLimit, node, tree, graft, wrap, extractTree, treeLayout });
});
