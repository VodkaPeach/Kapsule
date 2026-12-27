'use strict';
window.PG.module(function progressionRoutes() {
  const P = window.PG,
    { check, walkRound: round } = P;
  const routeModes = {
    steps: '最少操作步骤',
    spent: '最少指定资源消耗',
    start: '最低启动资金',
    runs: '最少预计局数',
    weighted: '按指定权重折算'
  };
  const conclusions = {
    reachable: '已确认可达',
    unreachable: '已确认不可达',
    pending: '待确认',
    unknown: '未验证'
  };
  const routeDefaults = {
    by: 'steps',
    maxSteps: 30,
    maxLevel: 100,
    maxRuns: 30,
    maxMillis: 3000,
    maxStates: 10000
  };
  function goalsOf(a, opt) {
    const list = opt.goals?.length ? opt.goals : a.nodes(opt.graphId).map((n) => n.id);
    const items = new Map();
    for (const g of list) {
      const id = typeof g === 'string' ? g : g.id,
        level = g.level ?? 1;
      check(
        a.growthItems.has(id) && Number.isSafeInteger(level) && level > 0,
        '请指定有效的成长项和目标等级'
      );
      items.set(id, Math.max(level, items.get(id) || 0));
    }
    return [...items].map(([id, level]) => ({ id, level }));
  }
  // Follow effects as well as visible prerequisite edges. In particular a resource
  // reward, a raise or a state change can replace the apparent upstream route.
  function relevant(a, opt, goals) {
    const ids = new Set(goals.map((v) => v.id)),
      stock = new Map(),
      stats = new Map(),
      variables = new Map(),
      tracks = new Map(),
      raise = new Map();
    const add = (map, key, id) => {
      if (!map.has(key)) map.set(key, new Set());
      map.get(key).add(id);
    };
    const include = (map, key) => {
      for (const id of map.get(key) || []) ids.add(id);
    };
    if (opt.prefer) ids.add(opt.prefer);
    if (opt.pathId) ids.add(a.growthPaths.get(opt.pathId)?.itemId);
    for (const r of a.d.growthEffects) {
      if (r.pending) continue;
      if (['resource', 'grant', 'ability'].includes(r.kind)) add(stock, r.capsuleId, r.itemId);
      if (r.kind === 'raise') add(raise, r.targetId, r.itemId);
      if (r.kind === 'state') add(variables, r.key, r.itemId);
      if (r.kind === 'stat') add(stats, r.key, r.itemId);
      if (r.kind === 'advance' || r.kind === 'experience') add(tracks, r.targetId, r.itemId);
    }
    for (const r of a.d.growthRewards)
      for (const id of tracks.get(r.trackId) || []) add(stock, r.capsuleId, id);
    for (const tr of a.d.growthTracks)
      if (tr.overflowId) for (const id of tracks.get(tr.id) || []) add(stock, tr.overflowId, id);
    if (
      opt.ruleId ||
      opt.roundPlanId ||
      a.d.growthPaths.some(
        (p) => p.mode === 'auto' && p.purpose !== 'active' && a.growthItems.get(p.itemId)?.limitIds?.length
      ) ||
      a.d.growthConditions.some(
        (c) => ['holding', 'balance'].includes(c.kind) && !['gt', 'gte'].includes(P.comparator(c))
      )
    )
      for (const n of a.d.growthItems) ids.add(n.id);
    for (const id of ids) {
      include(raise, id);
      for (const p of a.everyPath(id)) {
        for (const c of a.rawConditions(p.id)) {
          if (c.kind === 'item' && c.targetId) ids.add(c.targetId);
          if (c.capsuleId) include(stock, c.capsuleId);
          if (c.kind === 'attribute') include(stats, c.key);
          if (c.key) include(variables, c.key);
          if (c.kind === 'rank') include(tracks, c.targetId);
          if (['experience', 'playerLevel'].includes(c.kind))
            for (const t of tracks.keys()) include(tracks, t);
        }
        for (const cost of a.rawCosts(p.id)) {
          include(stock, cost.capsuleId);
          if (cost.curveId) for (const key of variables.keys()) include(variables, key);
        }
      }
      for (const e of a.rawEffects(id)) {
        if (e.curveId) for (const key of variables.keys()) include(variables, key);
        if (e.requirePathId) ids.add(a.growthPaths.get(e.requirePathId)?.itemId);
      }
    }
    return [...ids].map((id) => a.growthItems.get(id)).filter(Boolean);
  }
  function measures(ledger, opt) {
    const r = ledger.resources.find((v) => v.id === opt.resourceId);
    const estimated = opt.income > 0 ? Math.ceil((r?.start || 0) / opt.income) : 0;
    const score = {
      steps: ledger.steps,
      spent: r?.spent || 0,
      start: r?.start || 0,
      runs: estimated,
      weighted: round(ledger.resources.reduce((sum, x) => sum + x.spent * (opt.weights?.[x.id] || 0), 0))
    }[opt.by];
    return { estimated, score };
  }
  function validate(a, opt) {
    check(Object.hasOwn(routeModes, opt.by), '请选择路线比较方式');
    for (const f of ['maxSteps', 'maxLevel', 'maxRuns', 'maxMillis', 'maxStates'])
      check(Number.isSafeInteger(opt[f]) && opt[f] >= 0, '检查范围应为非负整数');
    if (['spent', 'start', 'runs'].includes(opt.by)) check(a.items.has(opt.resourceId), '请指定要比较的资源');
    if (opt.by === 'runs') check(Number.isFinite(opt.income) && opt.income > 0, '请提供每局预计收入');
    for (const id of [opt.prefer, opt.avoid])
      if (id) check(a.growthItems.has(id), '经过或避开的成长项已移除');
    if (opt.pathId) check(a.growthPaths.has(opt.pathId), '检查途径已移除');
    if (opt.ruleId) check(a.growthRespecs.has(opt.ruleId), '请指定洗点规则');
    if (opt.roundPlanId) {
      const actions = a.steps(opt.roundPlanId);
      check(
        actions[0]?.kind === 'start' &&
          actions.at(-1)?.kind === 'end' &&
          actions.slice(1, -1).every((v) => ['gainXp', 'advance', 'take', 'switch'].includes(v.kind)),
        '每局方案需从开局到结算，中间只可取得、切换、增加经验或升级'
      );
    }
    if (opt.by === 'weighted') {
      const ids = new Set(a.d.growthCosts.map((c) => c.capsuleId).filter(Boolean));
      const fee = a.growthRespecs.get(opt.ruleId);
      if (fee?.gate === 'fee') ids.add(fee.capsuleId);
      for (const id of ids)
        check(
          Number.isFinite(opt.weights?.[id]) && opt.weights[id] >= 0,
          '请明确指定每种消耗资源的权重 · ' + a.caption('items', id)
        );
      check(
        [...ids].some((id) => opt.weights[id] > 0),
        '至少需要一种正权重'
      );
    }
  }
  function stateKey(v, opt) {
    const { book, ...q } = v.state;
    // Receipts, taken in different orders, matter to a refund or settlement. Without
    // these actions the order cannot affect future conditions or rewards.
    const snapshot =
      opt.ruleId || opt.roundPlanId
        ? v.state
        : {
            ...q,
            flow: [],
            book: {
              ...book,
              paid: [],
              claimed: [...book.claimed].sort(),
              levels: Object.fromEntries(
                Object.entries(book.levels).map(([k, ls]) => [
                  k,
                  Object.keys(ls)
                    .sort()
                    .map((id) => [id, ls[id]])
                ])
              )
            }
          };
    return JSON.stringify([
      snapshot,
      v.via,
      v.avoided,
      v.visitedPreferred,
      opt.by === 'steps' ? null : v.ledger.resources.map((r) => [r.id, r.start, r.spent, r.bands])
    ]);
  }
  const messages = {
    maxSteps: '达到操作步数限制',
    maxRuns: '达到局数限制',
    maxLevel: '达到等级限制',
    maxStates: '达到检查状态数限制'
  };
  function* explore(a, opt, r, goals) {
    const initial = opt.state || P.walkInitial(a, opt.profileId);
    {
      const conflict = P.conflicting(
        a,
        goals.map((v) => v.id)
      )[0];
      if (conflict) {
        r.status = 'unreachable';
        r.reason = conflict.reason;
        return;
      }
    }
    if (opt.manual || initial.intervened) {
      r.reason = '走查含手动干预，请从原始起点验证';
      return;
    }
    if (!goals.length) {
      r.reason = '当前图没有成长项';
      return;
    }
    if (goals.some((g) => g.level > opt.maxLevel)) {
      r.reason = messages.maxLevel;
      return;
    }
    const sync = P.propose(a, initial, { kind: 'sync' }, { fast: true });
    if (!sync.ok) {
      r.reason = sync.reason;
      return;
    }
    if (sync.events.some((e) => ['auto', 'item', 'track'].includes(e.type) && e.level > opt.maxLevel)) {
      r.reason = messages.maxLevel;
      return;
    }
    const candidates = relevant(a, opt, goals),
      open = [],
      seen = new Set(),
      missing = new Set(),
      undecided = new Set(),
      limits = new Set(),
      blocks = new Set(),
      gaps = new Map();
    const goalIds = new Set(goals.map((g) => g.id));
    const bySteps = opt.by === 'steps' && !opt.prefer && !opt.avoid;
    const structure = P.structure(a, P.facts(a, initial));
    const dead = structure.cycles.find((c) => c.dead && c.ids.some((id) => goalIds.has(id)));
    if (dead && !opt.roundPlanId) {
      r.status = 'unreachable';
      r.reason = '无入口的循环 · ' + dead.path.map((id) => a.caption('growthItems', id)).join(' → ');
      return;
    }
    r.initial = initial;
    r.profileId = initial.profileId;
    r.fromState = !!opt.state;
    r.scope = candidates.map((n) => n.id);
    function add(state, log, steps, prior) {
      const ledger = P.routeLedger(log, initial, state),
        metrics = measures(ledger, opt);
      if (state.run - initial.run > opt.maxRuns || (opt.by === 'runs' && metrics.estimated > opt.maxRuns)) {
        limits.add(messages.maxRuns);
        return;
      }
      const events = log.slice(prior?.log.length || 0).flatMap((l) => l.events);
      const passed = (id) =>
        !!id &&
        (events.some((e) => ['item', 'auto'].includes(e.type) && e.id === id) ||
          P.levelOf(a, state, a.growthItems.get(id)) > 0);
      const v = {
        state,
        log,
        steps,
        ledger,
        ...metrics,
        via:
          !opt.pathId ||
          !!prior?.via ||
          events.some((e) => ['item', 'auto'].includes(e.type) && e.pathId === opt.pathId),
        avoided: !!prior?.avoided || passed(opt.avoid),
        visitedPreferred: !!prior?.visitedPreferred || passed(opt.prefer)
      };
      v.penalty = Number(!!opt.prefer && !v.visitedPreferred) + Number(v.avoided);
      const key = stateKey(v, opt);
      if (seen.has(key)) return;
      if (seen.size >= opt.maxStates) {
        limits.add(messages.maxStates);
        return;
      }
      seen.add(key);
      open.push(v);
    }
    add(sync.state, sync.events.length ? [sync.log] : [], [], null);
    function consider(target, v) {
      if (
        target.status === 'reachable' &&
        (v.penalty > target.penalty ||
          (v.penalty === target.penalty &&
            (v.score > target.score || (v.score === target.score && v.steps.length >= target.steps.length))))
      )
        return;
      Object.assign(target, v, {
        status: 'reachable',
        reason: '已按当前条件逐步验证',
        profileId: r.profileId,
        fromState: r.fromState
      });
    }
    function pending(message) {
      if (message) undecided.add(message);
    }
    function error(reason) {
      if (/待确认|等待判断/.test(reason)) pending(reason);
      else if (/不足|互斥|未满足|禁止洗点|后续仍依赖|无法支付|未参加|没有可退回/.test(reason))
        blocks.add(reason);
      else missing.add(reason);
    }
    function* extend(v, actions) {
      if (v.steps.length + actions.length > opt.maxSteps) {
        limits.add(messages.maxSteps);
        return;
      }
      let state = v.state;
      const log = [];
      if (actions[0]?.kind === 'swap' || actions[0]?.kind === 'respec') yield;
      for (const action of actions) {
        const next = P.propose(a, state, action, { fast: true });
        if (!next.ok) {
          error(next.reason);
          return;
        }
        if (next.manual) {
          missing.add('手动操作不能证明可达');
          return;
        }
        if (next.events.some((e) => ['auto', 'item', 'track'].includes(e.type) && e.level > opt.maxLevel)) {
          limits.add(messages.maxLevel);
          return;
        }
        state = next.state;
        log.push(next.log);
        if (actions.length > 1) yield;
      }
      add(state, [...v.log, ...log], [...v.steps, ...actions], v);
    }
    let exhausted = true,
      probed = 0;
    for (let cursor = 0; cursor < open.length; cursor++) {
      const v = open[cursor];
      open[cursor] = null;
      const f = P.facts(a, v.state);
      r.visited++;
      r.depth = Math.max(r.depth, v.steps.length);
      r.remaining = open.length - cursor - 1;
      if (v.via) {
        const got = (g) => (f.levels[g.id] || 0) >= g.level;
        if (goals.every(got)) consider(r, v);
      }
      const found = r.status === 'reachable';
      if (found && (opt.first || (bySteps && !opt.roundPlanId))) {
        exhausted = false;
        break;
      }
      if (r.status === 'reachable' && !v.penalty && r.penalty === 0 && v.score >= r.score && !opt.prefer)
        continue;
      yield;
      for (const n of candidates) {
        if (++probed % 32 === 0) yield;
        let q;
        try {
          q = P.quote(a, v.state, n, f);
        } catch (err) {
          missing.add(err.message);
          continue;
        }
        if (q.absent) continue;
        if (q.obtained && opt.ruleId) {
          const rule = a.growthRespecs.get(opt.ruleId);
          if (rule.gate !== 'deny') {
            for (const scope of q.level > 1 ? ['level', 'item'] : ['item'])
              yield* extend(v, [{ kind: 'respec', scope, targetId: n.id, ruleId: opt.ruleId }]);
          }
        }
        if (q.reached) continue;
        if (q.blocked) {
          blocks.add(P.explain(a, q));
          if (opt.ruleId)
            for (const g of q.exclusive.filter((v) => v.blocked))
              for (const prev of g.chosen)
                for (const p of q.paths)
                  yield* extend(v, [
                    { kind: 'swap', ruleId: opt.ruleId, targetId: prev.id, pathId: p.path.id }
                  ]);
          continue;
        }
        for (const p of q.paths) {
          if (p.state === false) {
            blocks.add(p.path.name + ' · ' + P.explain(a, q, p));
            continue;
          }
          if (p.costs.some((c) => c.pending)) {
            missing.add(P.explain(a, q, p) || '成本待解析');
            continue;
          }
          if (!p.affordable) {
            for (const c of p.costs)
              if (c.missing > 0) {
                const key = P.walkToken(p.path.id, c.id);
                if (!gaps.has(key) || gaps.get(key).missing > c.missing)
                  gaps.set(key, {
                    ...c,
                    itemId: n.id,
                    pathId: p.path.id,
                    step: v.steps.length + 1,
                    condition: p.state === null ? P.explain(a, q, p) : ''
                  });
              }
            continue;
          }
          if (p.state === null) {
            const reason = n.name + ' · ' + p.path.name + ' · ' + P.explain(a, q, p);
            if (p.pending.some((c) => c.pending || c.kind === 'group')) missing.add(reason);
            else pending(reason);
            continue;
          }
          if (q.level >= opt.maxLevel) {
            limits.add(messages.maxLevel);
            continue;
          }
          yield* extend(v, [{ kind: 'take', targetId: p.path.id }]);
          yield;
        }
      }
      if (opt.roundPlanId && v.state.phase === 'camp') yield* extend(v, a.steps(opt.roundPlanId));
      r.remaining = open.length - cursor - 1;
    }
    const reason = [...limits, ...missing, ...undecided, ...blocks];
    r.gaps = [...gaps.values()];
    r.details = reason;
    r.limits = [...limits];
    r.pending = [...undecided];
    r.missing = [...missing];
    if (r.status === 'reachable') {
      r.optimal = !opt.first && !limits.size && !missing.size && !undecided.size && (exhausted || bySteps);
      r.reason = r.optimal ? '已证明所选范围内最优' : '已找到路线，未证明最优';
    } else {
      r.status = limits.size || missing.size ? 'unknown' : undecided.size ? 'pending' : 'unreachable';
      r.reason = limits.size
        ? [...limits][0]
        : missing.size
          ? '先补全缺失的规则或引用'
          : undecided.size
            ? '有途径需要确认条件'
            : '给定范围内没有满足目标的路线';
    }
  }
  function routeSearch(a, options = {}) {
    a = a.root || a;
    const opt = { ...routeDefaults, ...options },
      goals = goalsOf(a, opt);
    validate(a, opt);
    const empty = (goals) => ({
      status: 'unknown',
      reason: '',
      visited: 0,
      remaining: 0,
      depth: 0,
      optimal: false,
      steps: [],
      log: [],
      gaps: [],
      details: [],
      goals,
      options: opt
    });
    function* verify(settings, result) {
      yield* explore(a, settings, result, result.goals);
      if (!settings.ruleId || !result.steps.some((t) => ['swap', 'respec'].includes(t.kind))) return;
      const other = empty(result.goals);
      const checked = result.visited;
      const compare = {
        ...settings,
        ruleId: '',
        prefer: '',
        avoid: '',
        maxStates: Math.max(0, settings.maxStates - checked),
        first: true
      };
      for (const _ of explore(a, compare, other, result.goals)) {
        result.visited = checked + other.visited;
        yield;
      }
      result.visited = checked + other.visited;
      result.withoutRespec = other.status;
      result.switchReason =
        other.status === 'unreachable'
          ? '当前范围内必须洗点或改选才能到达'
          : other.status === 'reachable'
            ? '还存在不需要洗点的路线'
            : '本路线包含洗点或改选，能否省略尚未确认';
    }
    const r = empty(goals);
    if (!opt.goals?.length && goals.length) r.targets = goals.map((g) => ({ ...empty([g]), ...g }));
    return P.paced(
      r,
      function* () {
        try {
          if (!r.targets) {
            yield* verify(opt, r);
            return;
          }
          for (const t of r.targets) {
            if (r.visited >= opt.maxStates) {
              t.reason = messages.maxStates;
              continue;
            }
            const before = r.visited;
            for (const _ of verify({ ...opt, maxStates: opt.maxStates - before }, t)) {
              r.visited = before + t.visited;
              r.remaining = t.remaining;
              yield;
            }
            r.visited = before + t.visited;
            r.depth = Math.max(r.depth, t.depth);
            r.remaining = 0;
            r.gaps.push(...t.gaps);
            yield;
          }
          const done = r.targets.filter((t) => t.status === 'reachable').length;
          r.status =
            done === r.targets.length
              ? 'reachable'
              : r.targets.some((t) => t.status === 'unknown')
                ? 'unknown'
                : r.targets.some((t) => t.status === 'pending')
                  ? 'pending'
                  : 'unreachable';
          r.reason = done + ' / ' + r.targets.length + ' 项分别可达';
          r.optimal = r.targets.every((t) => t.optimal);
        } catch (err) {
          r.reason = err.message;
          r.optimal = false;
        }
      },
      (r, reason) => {
        if (reason) {
          for (const t of [r, ...(r.targets || [])]) {
            if (t !== r && t.reason) continue;
            t.optimal = false;
            t.reason = t.status === 'reachable' ? '已找到路线，未证明最优 · ' + reason : reason;
          }
        }
      },
      opt.maxMillis
    );
  }
  function asPlan(a, r, name) {
    check(r.status === 'reachable' && r.steps && !r.targets, '请先选择已验证的具体路线');
    check(!r.fromState, '自定义状态与方案起点可能不同，请用原始起点重新搜索');
    check(P.valid(name), '请填写方案名称');
    const plan = P.create('growthPlans', { name, profileId: r.profileId || '' });
    return {
      plan,
      steps: r.steps.map((action) => P.create('growthSteps', { ...action, id: P.id(), planId: plan.id }))
    };
  }
  const findRoute = (a, opt) => routeSearch(a, opt).run();
  const routeFromWalk = (a, w, opt) =>
    findRoute(a, { ...opt, state: w.state, manual: w.log.slice(0, w.cursor).some((l) => l.manual) });
  Object.assign(P, { routeModes, routeDefaults, conclusions, routeSearch, findRoute, routeFromWalk, asPlan });
});
