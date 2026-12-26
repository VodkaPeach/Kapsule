'use strict';
window.PG.module(function progressionRules() {
  const P = window.PG;
  const graph = ['graphId', 'growthGraphs'];
  P.register('growthLimits', '互斥组', () => ({ max: 1, notes: '' }), graph);
  P.register('growthZones', '视觉分区', () => ({ color: '#3b82c4', collapsed: false, notes: '' }), graph);
  P.register(
    'growthBookmarks',
    '位置与筛选方案',
    () => ({ pose: { x: 0, y: 0, z: 1 }, filter: {}, density: 'auto' }),
    graph
  );
  const operators = { all: '全部', any: '任一', not: '取反', atLeast: '至少 N 项' };
  const comparisons = { gte: '≥', gt: '>', eq: '=', ne: '≠', lt: '<', lte: '≤', between: '区间（含两端）' };
  const keys = {
    attribute: '属性',
    counter: '累计次数',
    quest: '任务完成',
    exploration: '区域探索',
    flag: '布尔变量',
    enum: '枚举变量',
    number: '数值变量',
    manual: '文字判断'
  };
  const quantities = ['playerLevel', 'experience', 'attribute', 'counter', 'number'];
  const booleans = ['quest', 'exploration', 'flag', 'manual'];
  Object.assign(P.conditions, {
    balance: '资源余额',
    playerLevel: '玩家等级',
    experience: '累计经验',
    ...keys,
    group: '条件组'
  });
  Object.assign(P.effects, { raise: '提升成长项等级', stat: '修改属性', state: '设置状态' });
  P.otherTarget = (k, r) => {
    if (k === 'growthBookmarks' && (r.capsuleId || r.pending)) return ['capsuleId', 'items'];
    if (k === 'growthConditions' && r.kind === 'balance') return ['capsuleId', 'items'];
    if (k === 'growthEffects' && r.kind === 'raise') return ['targetId', 'growthItems'];
  };
  P.indexers.push((a) => {
    const d = a.d,
      groups = P.group(d.growthConditions, 'parentId');
    a.everyPath = a.paths;
    a.paths = P.group(
      d.growthPaths.filter((p) => p.purpose !== 'active'),
      'itemId'
    );
    a.activePath = (id) => a.everyPath(id).find((p) => p.purpose === 'active');
    a.roots = P.group(
      d.growthConditions.filter((c) => !c.parentId),
      'pathId'
    );
    a.children = (id) => groups(id);
    a.zones = P.group(d.growthZones, 'graphId');
    a.zoneNodes = P.group(d.growthItems, 'zoneId');
    a.limits = P.group(d.growthLimits, 'graphId');
    a.bookmarks = P.group(d.growthBookmarks, 'graphId');
    const byLimit = new Map();
    for (const n of d.growthItems)
      if (Array.isArray(n.limitIds))
        for (const id of n.limitIds) {
          if (!byLimit.has(id)) byLimit.set(id, []);
          byLimit.get(id).push(n);
        }
    a.members = (id) => byLimit.get(id) || [];
  });
  const { check, valid } = P;
  P.optionalFields = {
    growthItems: ['zoneId', 'limitIds', 'manual', 'favorite', 'retention', 'pending'],
    growthConditions: [
      'parentId',
      'pending',
      'targetId',
      'capsuleId',
      'value',
      'key',
      'compare',
      'high',
      'operator'
    ],
    growthCosts: ['pending'],
    growthEffects: ['pending', 'targetId', 'capsuleId', 'duration', 'value', 'key'],
    growthBookmarks: ['capsuleId', 'pending']
  };
  P.translateExtra = (k, r, ref) => {
    if (k === 'growthConditions' && r.parentId) r.parentId = ref('growthConditions', r.parentId);
    if (k === 'growthItems') {
      if (r.zoneId) r.zoneId = ref('growthZones', r.zoneId);
      if (r.limitIds) {
        check(Array.isArray(r.limitIds), '互斥组应为标识列表');
        r.limitIds = r.limitIds.map((id) => ref('growthLimits', id));
      }
    }
  };
  function sharedGroups(d, rows, graphId) {
    const limits = new Set(rows.growthItems.flatMap((n) => n.limitIds || []));
    const zones = new Set(rows.growthItems.map((n) => n.zoneId));
    rows.growthLimits = d.growthLimits.filter((r) => limits.has(r.id) || r.graphId === graphId);
    rows.growthZones = d.growthZones.filter((r) => zones.has(r.id) || r.graphId === graphId);
    if (graphId) rows.growthBookmarks = d.growthBookmarks.filter((b) => b.graphId === graphId);
  }
  P.exportExtra = (a, scope, ids, opt, s, out) => {
    if (scope === 'selection' || scope === 'growthItems') sharedGroups(a, out);
  };
  P.copyExtras = (d, rows, graphId) => {
    sharedGroups(d, rows, graphId);
    for (const k of ['growthLimits', 'growthZones', 'growthBookmarks']) rows[k] = structuredClone(rows[k]);
  };
  P.beforePaste = (s, source, graphId, opt) => {
    const copied = { ...source };
    if (!opt.fromGraph && !opt.copyGroups) {
      for (const k of ['growthLimits', 'growthZones'])
        copied[k] = source[k].filter(
          (r) => r.graphId !== graphId || !s.progression[k].some((g) => g.id === r.id)
        );
    }
    return copied;
  };
  const positive = (n) => Number.isSafeInteger(n) && n > 0;
  const compare = (op, v, value, high) => {
    if (v === undefined || v === null || typeof v !== typeof value) return null;
    switch (op) {
      case 'eq':
        return v === value;
      case 'ne':
        return v !== value;
      case 'gt':
        return v > value;
      case 'gte':
        return v >= value;
      case 'lt':
        return v < value;
      case 'lte':
        return v <= value;
      case 'between':
        return v >= value && v <= high;
      default:
        return null;
    }
  };
  const comparator = (c) => c.compare || (booleans.includes(c.kind) || c.kind === 'enum' ? 'eq' : 'gte');
  const expected = (c) =>
    ['holding', 'balance', 'item', 'rank'].includes(c.kind)
      ? c.amount
      : booleans.includes(c.kind)
        ? (c.value ?? true)
        : c.value;
  P.validators.push((s, a) => {
    const d = a.d;
    for (const k of ['growthLimits', 'growthZones', 'growthBookmarks'])
      for (const r of d[k]) check(valid(r.name), P.labels[k] + '名称不能为空');
    for (const r of d.growthLimits) check(positive(r.max), '互斥上限应为正整数');
    for (const r of d.growthZones)
      check(/^#[\da-f]{6}$/i.test(r.color) && typeof r.collapsed === 'boolean', '分区颜色或折叠状态无效');
    for (const r of d.growthBookmarks) {
      check(
        r.pose && [r.pose.x, r.pose.y, r.pose.z].every(Number.isFinite) && r.pose.z > 0 && r.pose.z <= 8,
        '书签位置无效'
      );
      check(
        r.filter &&
          Object.getPrototypeOf(r.filter) === Object.prototype &&
          Object.values(r.filter).every((v) => typeof v === 'string' || typeof v === 'boolean') &&
          ['auto', 'compact', 'standard', 'detail'].includes(r.density),
        '书签筛选或显示方案无效'
      );
    }
    for (const n of d.growthItems) {
      if (n.retention !== undefined)
        check(['', 'run', 'permanent', 'settle', 'outcome'].includes(n.retention), '无效的保留方式');
      if (n.zoneId) check(a.growthZones.get(n.zoneId)?.graphId === n.graphId, n.name + ' 的分区不属于本图');
      if (n.limitIds !== undefined)
        check(
          Array.isArray(n.limitIds) &&
            n.limitIds.every((id) => a.growthLimits.get(id)?.graphId === n.graphId) &&
            new Set(n.limitIds).size === n.limitIds.length,
          n.name + ' 的互斥组缺失、重复或不属于本图'
        );
      check(
        a.everyPath(n.id).filter((p) => p.purpose === 'active').length <= 1,
        n.name + ' 只能有一组持续生效条件'
      );
    }
    for (const p of d.growthPaths) {
      check(!p.purpose || ['active', 'unlock'].includes(p.purpose), '途径用途不正确');
      if (p.purpose === 'active') check(!a.costs(p.id).length, '持续生效条件不能收取费用');
    }
    for (const c of d.growthConditions) {
      let parent = c,
        depth = 0;
      while (parent.parentId) {
        parent = a.growthConditions.get(parent.parentId);
        check(parent?.kind === 'group' && parent.pathId === c.pathId, '条件组缺失或跨越了两条取得途径');
        check(++depth <= 64, '条件组相互包含或嵌套超过 64 层');
      }
      if (c.kind === 'group') {
        check(Object.hasOwn(operators, c.operator) && positive(c.amount), '条件组判断方式或数量无效');
        continue;
      }
      if (Object.hasOwn(keys, c.kind)) check(valid(c.key), P.conditions[c.kind] + '需要名称或判断内容');
      if (
        !['item', 'holding', 'balance', 'rank', 'playerLevel', 'experience', ...Object.keys(keys)].includes(
          c.kind
        )
      )
        continue;
      const op = comparator(c),
        value = expected(c);
      check(Object.hasOwn(comparisons, op), '比较方式无效');
      if (booleans.includes(c.kind) || c.kind === 'enum') {
        check(
          ['eq', 'ne'].includes(op) && (c.kind === 'enum' ? valid(value) : typeof value === 'boolean'),
          '布尔或枚举判断值无效'
        );
      } else {
        check(Number.isFinite(value), '请填写数值条件');
        if (op === 'between') check(Number.isFinite(c.high) && c.high >= value, '区间上限不得小于下限');
      }
    }
    for (const r of d.growthEffects) {
      if (r.duration) check(['once', 'while'].includes(r.duration), '生效时间无效');
      if (r.kind === 'raise') check(positive(r.amount), '提升的等级数应为正整数');
      if (r.kind === 'state')
        check(valid(r.key) && ['string', 'boolean', 'number'].includes(typeof r.value), '请填写状态名称和值');
      if (r.kind === 'stat') check(valid(r.key) && Number.isFinite(r.value), '请填写属性和修正值');
    }
  });
  const label = (c, size) =>
    c.operator === 'atLeast' ? '至少 ' + c.amount + '/' + size : operators[c.operator];
  const valueName = (v) => (v === true ? '是' : v === false ? '否' : String(v));
  function conditionText(a, c) {
    const kind = c.kind,
      t = P.target('growthConditions', c);
    if (kind === 'group') return label(c, a.children(c.id).length);
    if (c.pending) return '待解析 · ' + c.pending.name;
    const name = t ? a.caption(t[1], c[t[0]]) : c.key || P.conditions[kind];
    const op = comparator(c);
    if (kind === 'manual') return '待判断 · ' + name;
    if (kind === 'item' && op === 'gte' && c.amount === 1) return name;
    const suffix =
      op === 'between' ? expected(c) + ' 至 ' + c.high : comparisons[op] + ' ' + valueName(expected(c));
    return (
      (['holding', 'balance', 'counter', 'quest', 'exploration'].includes(kind)
        ? P.conditions[kind] + ' · '
        : '') +
      name +
      ' ' +
      suffix +
      (['item', 'rank'].includes(kind) ? ' 级' : '')
    );
  }
  function summary(a, pathId, parentId = '') {
    const rows = parentId ? a.children(parentId) : a.roots(pathId);
    const list = rows.map(
      (c) => conditionText(a, c) + (c.kind === 'group' ? '（' + summary(a, pathId, c.id) + '）' : '')
    );
    return list.join(parentId ? '、' : ' 且 ') || (parentId ? '未配置' : '无前置');
  }
  const own = (obj, key) => (Object.hasOwn(obj || {}, key) ? obj[key] : undefined);
  function read(c, f) {
    switch (c.kind) {
      case 'rank':
        return own(f.tracks, c.targetId)?.level ?? own(f.ranks, c.targetId);
      case 'item':
        return own(f.levels, c.targetId) ?? 0;
      case 'holding':
        return own(f.holdings, c.capsuleId) ?? own(f.balances, c.capsuleId) ?? 0;
      case 'balance':
        return own(f.balances, c.capsuleId) ?? 0;
      case 'playerLevel':
        return f.playerLevel;
      case 'experience':
        return f.experience;
      case 'attribute':
        return own(f.attributes, c.key);
      case 'counter':
        return own(f.counters, c.key);
      case 'quest':
        return own(f.quests, c.key);
      case 'exploration':
        return own(f.explorations, c.key);
      case 'manual':
        return own(f.manual, c.id) ?? own(f.manual, c.key);
      default:
        return own(f.variables, c.key);
    }
  }
  // Unknown leaves matter only if they could change this group's result.
  function combine(operator, children, count = 1) {
    const yes = children.filter((c) => c.state === true).length;
    const open = children.filter((c) => c.state === null);
    const needed = operator === 'atLeast' ? count : operator === 'any' ? 1 : children.length;
    let state = yes >= needed ? true : yes + open.length < needed ? false : null;
    if (operator === 'not' && state !== null) state = !state;
    return { state, pending: state === null ? open.flatMap((r) => r.pending) : [], children, yes, needed };
  }
  function inspect(a, c, f) {
    if (c.kind === 'group') {
      const kids = a.children(c.id);
      return {
        rule: c,
        ...(kids.length
          ? combine(
              c.operator,
              kids.map((r) => inspect(a, r, f)),
              c.amount
            )
          : { state: null, pending: [c], children: [] })
      };
    }
    const actual = read(c, f);
    const state = c.pending
      ? null
      : (P.evaluateExtra?.(a, c, f) ?? compare(comparator(c), actual, expected(c), c.high));
    return { rule: c, state, actual, pending: state === null ? [c] : [] };
  }
  function evaluatePath(a, path, f = {}) {
    const rules = combine(
      'all',
      a.roots(path.id).map((c) => inspect(a, c, f))
    );
    const totals = new Map();
    for (const r of a.costs(path.id)) {
      const key = r.capsuleId || r.id;
      if (!totals.has(key)) totals.set(key, { id: r.capsuleId, amount: 0, pending: r.pending });
      totals.get(key).amount += r.amount;
    }
    const costs = [...totals.values()].map((c) => {
      const available = own(f.balances, c.id) ?? 0;
      return { ...c, available, missing: c.pending ? null : Math.max(0, c.amount - available) };
    });
    return {
      path,
      ...rules,
      costs,
      affordable: costs.every((c) => c.missing === 0),
      automatic: path.mode === 'auto' && !costs.length
    };
  }
  function limits(a, n, f = {}) {
    return (n.limitIds || []).map((id) => {
      const rule = a.growthLimits.get(id);
      const chosen = a.members(id).filter((r) => own(f.levels, r.id) > 0);
      return { rule, chosen, blocked: !(own(f.levels, n.id) > 0) && chosen.length >= rule.max };
    });
  }
  function eligibility(a, n, f = {}) {
    const limit = P.ceiling?.(P.config(a, n)) ?? Infinity;
    const reached = (own(f.levels, n.id) ?? 0) >= limit;
    if (P.atLevel && a.subject !== n.id)
      a = P.atLevel(a, n.id, Math.min(limit, (own(f.levels, n.id) ?? 0) + 1), { variables: f.variables });
    const paths = a.paths(n.id).map((p) => evaluatePath(a, p, f));
    const exclusive = limits(a, n, f),
      blocked = exclusive.some((x) => x.blocked);
    const choice = combine('any', paths);
    const guard = a.activePath(n.id),
      active = guard ? evaluatePath(a, guard, f).state : true;
    const level = own(f.levels, n.id) ?? 0;
    return {
      level,
      obtained: level > 0,
      active: level > 0 ? active : false,
      paths,
      exclusive,
      blocked,
      state: blocked ? false : choice.state,
      pending: blocked ? [] : choice.pending,
      reached,
      limit,
      payable: !reached && !blocked && paths.some((p) => p.state === true && p.affordable)
    };
  }
  function trace(a, keys, down = false, pathId = '') {
    const ids = new Set(keys);
    for (const id of ids) {
      if (down) {
        for (const c of a.incoming(id))
          if (c.kind === 'item') {
            const p = a.growthPaths.get(c.pathId);
            if (p) ids.add(p.itemId);
          }
      } else
        for (const p of a.paths(id)) {
          if (pathId && keys.includes(id) && p.id !== pathId) continue;
          for (const c of a.conditions(p.id)) if (c.kind === 'item' && c.targetId) ids.add(c.targetId);
        }
    }
    return ids;
  }
  Object.assign(P, {
    operators,
    comparisons,
    keys,
    quantities,
    booleans,
    comparator,
    expected,
    compare,
    groupLabel: label,
    conditionText,
    summary,
    read,
    combine,
    inspect,
    evaluatePath,
    limits,
    eligibility,
    trace
  });
});
