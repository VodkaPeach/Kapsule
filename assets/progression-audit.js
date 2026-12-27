'use strict';
window.PG.module(function progressionAudit() {
  const P = window.PG;
  const categories = {
    structure: '结构与引用',
    logic: '前置与逻辑',
    conflict: '互斥与路线',
    numbers: '等级与数值',
    costs: '成本与奖励',
    settle: '结算与继承',
    automatic: '自动触发'
  };
  const severities = { error: '错误', warning: '警告', info: '提示' };
  const reviewStates = { open: '待处理', confirmed: '已确认', ignored: '已忽略' };
  P.validators.push((s, a) => {
    for (const n of a.d.growthItems)
      P.check(n.required === undefined || typeof n.required === 'boolean', '必须可达标记无效');
    const marks = new Set();
    for (const m of a.d.growthReviews) {
      P.check(
        P.valid(m.stamp) && !marks.has(m.stamp) && ['confirmed', 'ignored'].includes(m.status),
        '检查处理依据重复或状态无效'
      );
      marks.add(m.stamp);
    }
  });
  function markReview(d, row, status, notes = '') {
    P.check(Object.hasOwn(reviewStates, status), '检查处理无效');
    const old = d.growthReviews.find((r) => r.stamp === row.stamp);
    if (status === 'open') d.growthReviews = d.growthReviews.filter((r) => r !== old);
    else if (old) Object.assign(old, { status, notes });
    else d.growthReviews.push(P.create('growthReviews', { stamp: row.stamp, status, notes }));
  }
  function incompatible(rows) {
    const pairs = new Map();
    for (const c of rows) {
      const key = P.walkToken(c.kind, c.targetId || c.capsuleId || c.key),
        value = P.expected(c),
        op = P.comparator(c);
      let r = pairs.get(key);
      if (!r) {
        r = { lo: -Infinity, hi: Infinity, except: new Set(), rules: [] };
        pairs.set(key, r);
      }
      r.rules.push(c);
      if (op === 'ne') r.except.add(value);
      if (op === 'eq') {
        if (r.exact !== undefined && r.exact !== value) return r.rules;
        r.exact = value;
      }
      if (['gt', 'gte', 'between'].includes(op)) {
        if (value > r.lo) {
          r.lo = value;
          r.left = false;
        }
        if (value === r.lo && op === 'gt') r.left = true;
      }
      if (['lt', 'lte', 'between'].includes(op)) {
        const v = op === 'between' ? c.high : value;
        if (v < r.hi) {
          r.hi = v;
          r.right = false;
        }
        if (v === r.hi && op === 'lt') r.right = true;
      }
      if (r.lo > r.hi || (r.lo === r.hi && (r.left || r.right || r.except.has(r.lo)))) return r.rules;
      if (
        r.exact !== undefined &&
        r.rules.some((v) => P.compare(P.comparator(v), r.exact, P.expected(v), v.high) === false)
      )
        return r.rules;
    }
  }
  function required(a, rules, add) {
    const out = [];
    for (const c of rules) {
      if (c.pending) continue;
      if (c.kind !== 'group') {
        out.push(c);
        continue;
      }
      const kids = a.children(c.id);
      if (!kids.length) add('empty', '条件组还没有内容');
      if (c.operator === 'atLeast' && kids.length < c.amount)
        add('count', '需要 ' + c.amount + ' 项，目前只有 ' + kids.length + ' 项');
      if (
        c.operator === 'all' ||
        (kids.length === 1 && c.operator === 'any') ||
        (c.operator === 'atLeast' && kids.length === c.amount)
      )
        out.push(...required(a, kids, add));
      else for (const kid of kids) if (kid.kind === 'group') required(a, [kid], add);
    }
    return out;
  }
  function auditGrowth(a, opt = {}) {
    a = a.root || a;
    const q = opt.state || P.walkInitial(a, opt.profileId),
      f = P.facts(a, q);
    const structure = P.structure(a, f),
      rows = [],
      marks = new Map(a.d.growthReviews.map((v) => [v.stamp, v]));
    const name = (id) =>
      a.caption('growthGraphs', a.growthItems.get(id)?.graphId) + ' / ' + a.caption('growthItems', id);
    const summary = (id) => {
      const n = a.growthItems.get(id);
      return [
        name(id),
        n.required || false,
        (n.limitIds || []).map((k) => [a.growthLimits.get(k).name, a.growthLimits.get(k).max]),
        f.levels[id] || 0,
        a.everyPath(id).map((p) => [p.name, p.mode, p.at || 0, P.summary(a, p.id)])
      ];
    };
    const seen = new Set();
    function add(severity, category, code, ids, reason, basis = '', target = null) {
      ids = [...new Set(ids.filter(Boolean))];
      const stamp = JSON.stringify([code, reason, basis, ids.map(summary)]);
      if (seen.has(stamp)) return;
      seen.add(stamp);
      const row = marks.get(stamp);
      rows.push({
        severity,
        category,
        code,
        ids,
        reason,
        basis,
        target,
        stamp,
        status: row?.status || 'open',
        notes: row?.notes || ''
      });
    }
    for (const kind of P.collections)
      for (const r of a.d[kind]) {
        const lost = r.pending || r.pendingGate || r.pendingPath;
        if (!lost) continue;
        const item = a.owner(kind, r);
        add(
          'warning',
          'structure',
          'missing',
          [item?.id],
          P.labels[kind] + '有待解析引用',
          lost.name + ' · ' + lost.source + ' / ' + lost.key,
          { kind, id: r.id }
        );
      }
    for (const id of structure.isolated)
      add('info', 'structure', 'isolated', [id], '没有相连的成长项', name(id));
    const circular = new Set();
    for (const cycle of structure.cycles) {
      const { path, ids, dead } = cycle;
      for (const id of ids) circular.add(id);
      add(
        dead ? 'error' : 'info',
        'logic',
        dead ? 'deadlock' : 'cycle',
        path,
        dead ? '成长死锁 · 当前起点没有有效入口' : '存在循环 · 入口还需按实际条件核对',
        path.map(name).join(' → ')
      );
    }
    for (const cycle of structure.automatic)
      add(
        'warning',
        'automatic',
        'automatic-cycle',
        cycle.path,
        '自动取得或等级奖励可能相互触发',
        cycle.path.map(name).join(' → ')
      );
    const readyAuto = new Map(),
      setters = new Map();
    for (const n of a.d.growthItems) {
      const id = n.id,
        cfg = P.config(a, n),
        cap = P.ceiling(cfg);
      if (!structure.open.has(id) && !circular.has(id))
        add('error', 'structure', 'no-entry', [id], '当前起点没有可用入口', name(id));
      for (const p of a.everyPath(id)) {
        const levels = new Set([p.at || 1, ...a.rawConditions(p.id).map((c) => c.at || 1)]);
        for (const level of levels) {
          const v = P.atLevel(a, id, level, { design: true });
          if (p.purpose !== 'active' && !v.paths(id).includes(p)) continue;
          const basis = p.name + ' · ' + level + ' 级 · ' + P.summary(v, p.id);
          const needs = required(v, v.roots(p.id), (code, msg) =>
            add('warning', 'logic', code, [id], msg, basis)
          );
          if (incompatible(needs))
            add('error', 'logic', 'contradiction', [id], '同一途径中的条件相互矛盾', basis);
          const mandatory = needs.filter(
            (c) => c.kind === 'item' && !P.compare(P.comparator(c), 0, c.amount, c.high)
          );
          for (const c of mandatory) {
            const max = P.ceiling(P.config(a, a.growthItems.get(c.targetId)));
            if (c.amount > max || (c.amount === max && c.compare === 'gt'))
              add(
                'error',
                'logic',
                'impossible-level',
                [id, c.targetId],
                '前置要求超过成长上限 ' + max + ' 级',
                basis
              );
          }
          for (const l of P.conflicting(
            a,
            mandatory.map((c) => c.targetId)
          ))
            add('error', 'conflict', 'exclusive', [id, ...l.items], l.reason, basis);
        }
      }
      try {
        const quote = P.quote(a, q, n, f);
        if (!quote.reached && !quote.blocked && !quote.absent) {
          for (const p of quote.paths.filter((p) => p.state === true)) {
            for (const c of p.costs.filter((c) => c.missing > 0))
              add(
                'info',
                'costs',
                'funds',
                [id],
                p.path.name +
                  '还差 ' +
                  c.missing +
                  P.resourceUnit(a.items.get(c.id)) +
                  a.caption('items', c.id),
                '起点余额 ' + c.available + '，本次实付 ' + c.amount + '，原价 ' + c.base
              );
            if (p.automatic) {
              if (!Number.isFinite(cap))
                add(
                  'warning',
                  'automatic',
                  'repeat',
                  [id],
                  '自动取得没有等级上限',
                  p.path.name + ' · 每次取得后会暂停'
                );
              for (const g of quote.exclusive) {
                if (!readyAuto.has(g.rule.id)) readyAuto.set(g.rule.id, new Set());
                readyAuto.get(g.rule.id).add(id);
              }
            }
          }
          if (quote.paths.filter((r) => r.automatic && r.state === true).length > 1)
            add('warning', 'automatic', 'choice', [id], '多条自动途径需要选择', name(id));
        }
        if (n.required && !quote.obtained && !quote.blocked)
          for (const limit of quote.exclusive) {
            const group = limit.rule,
              others = a.members(group.id).filter((m) => m !== n);
            if (others.length >= group.max)
              add(
                'warning',
                'conflict',
                'last-slot',
                [id, ...others.map((m) => m.id)],
                '选满其他分支后，必须目标将失去名额',
                group.name + ' · 可选 ' + group.max + ' 项。请预留名额，或验证改选路线。'
              );
          }
        if (n.required && quote.blocked)
          add(
            'warning',
            'conflict',
            'locked',
            [id, ...quote.exclusive.flatMap((l) => l.chosen.map((m) => m.id))],
            '已选分支占用必须目标的名额',
            P.explain(a, quote) + '。请核对洗点或改选规则'
          );
      } catch (err) {
        add('error', 'numbers', 'number', [id], '当前等级无法计算', err.message);
      }
      const tested = new Set([1, ...a.tiers(id).map((r) => r.level)]);
      for (const r of [...a.rawEffects(id), ...a.everyPath(id).flatMap((p) => a.rawCosts(p.id))]) {
        if (r.curveId || r.overrides) {
          for (let l = 1; l <= Math.min(opt.levels || 100, cap); l++) tested.add(l);
          for (const l of Object.keys(r.overrides || {})) if (+l <= cap) tested.add(+l);
        }
        if (r.kind === 'stat' && r.statOp === 'set') {
          const k = P.walkToken(r.key, r.priority || 0);
          if (!setters.has(k)) setters.set(k, []);
          setters.get(k).push(r);
        }
        if (
          r.kind === 'resource' &&
          r.policy === 'each' &&
          r.duration !== 'while' &&
          a.d.growthRespecs.some((x) => x.gate !== 'deny' && x.refund === 'full')
        )
          add(
            'warning',
            'costs',
            'repeat-gift',
            [id],
            '每次取得都发奖，退回后可能重复领取',
            a.caption('items', r.capsuleId) + ' × ' + r.amount + ' · 存在全额退款规则'
          );
        if (r.kind === 'resource' && r.policy === 'run' && r.retention === 'permanent')
          add(
            'info',
            'settle',
            'carry-reward',
            [id],
            '每局可领的奖励会跨局保留',
            a.caption('items', r.capsuleId) + ' × ' + r.amount
          );
      }
      for (const level of tested) {
        try {
          const v = P.atLevel(a, id, level, { variables: f.variables });
          for (const p of v.paths(id)) v.costs(p.id);
          for (const r of v.effects(id))
            if (r.kind === 'stat')
              P.unitCheck(
                r.unit,
                { percent: '%', multiply: '倍' }[r.statOp] || a.stats.get(r.key)?.unit,
                r.key
              );
        } catch (err) {
          add('error', 'numbers', 'tier', [id], level + ' 级的数值无法计算', err.message);
          break;
        }
      }
    }
    for (const list of setters.values())
      if (
        new Set(list.map((r) => r.itemId)).size > 1 &&
        !P.conflicting(
          a,
          list.map((r) => r.itemId)
        ).length
      )
        add(
          'warning',
          'automatic',
          'overwrite',
          list.map((r) => r.itemId),
          '相同优先级的属性设值可能互相覆盖',
          list[0].key + ' · ' + list.map((r) => r.value).join(' / ')
        );
    for (const [k, items] of readyAuto)
      if (items.size > a.growthLimits.get(k).max)
        add(
          'warning',
          'automatic',
          'auto-limit',
          [...items],
          '同时满足的自动取得超过组内名额',
          a.caption('growthLimits', k) + ' · ' + items.size + ' 项'
        );
    const must = a.d.growthItems.filter((n) => n.required).map((n) => n.id);
    for (const l of P.conflicting(a, must))
      add('error', 'conflict', 'required', l.items, '必须可达的目标不能同时持有', l.reason);
    for (const tr of a.d.growthTracks)
      if (tr.mode === 'experience') {
        let prev = 0;
        for (
          let level = tr.start + 1;
          level <= Math.min(tr.max || Infinity, tr.start + (opt.levels || 100));
          level++
        )
          try {
            const value = P.nextExperience(a, tr, level, f.variables);
            if (prev && (value < prev || value > 3 * prev))
              add(
                'warning',
                'numbers',
                'jump',
                [],
                tr.name + '在 ' + level + ' 级出现跳变',
                prev + ' → ' + value + ' ' + tr.xpName,
                { kind: 'growthTracks', id: tr.id }
              );
            prev = value;
          } catch (err) {
            add('error', 'numbers', 'xp', [], tr.name + '的经验需求异常', err.message, {
              kind: 'growthTracks',
              id: tr.id
            });
            break;
          }
      }
    for (const curve of a.d.growthCurves) {
      const issue = P.series(curve, {
        count: Math.min(curve.count, opt.levels || 100),
        variables: f.variables
      }).find((r) => r.error);
      if (issue)
        add('error', 'numbers', 'curve', [], '曲线缺少有效值', issue.error, {
          kind: 'growthCurves',
          id: curve.id
        });
    }
    for (const r of [...a.d.growthRespecs, ...a.d.growthRefunds])
      if (r.refund === 'fixed' && r.amount > 0)
        add(
          'info',
          'costs',
          'refund',
          [],
          '固定退款按原实付封顶',
          (r.name || a.caption('growthRespecs', r.respecId)) + ' · ' + r.amount,
          { kind: 'growthRespecs', id: r.respecId || r.id }
        );
    for (const r of a.d.growthSettlements)
      if (r.mode === 'drop' || (r.mode === 'ratio' && r.amount < 100))
        add(
          'info',
          'settle',
          'loss',
          [r.target === 'item' && r.targetId],
          a.outcome(r.outcome) + '后有进度或资产不保留',
          P.sources[r.source] +
            ' · ' +
            P.settlementTargets[r.target] +
            ' · ' +
            (r.mode === 'drop' ? '全部清除' : '保留 ' + r.amount + '%'),
          { kind: 'growthSettlements', id: r.id }
        );
    for (const plan of a.d.growthPlans) {
      let run = a.growthProfiles.get(plan.profileId)?.startRun || false;
      for (const step of a.steps(plan.id)) {
        if ((step.kind === 'end' && !run) || (step.kind === 'start' && run))
          add(
            'error',
            'settle',
            'phase',
            [],
            run ? '未结算又开局' : '没有在进行的局，无法结算',
            plan.name + ' · 第 ' + (a.steps(plan.id).indexOf(step) + 1) + ' 步',
            { kind: 'growthPlans', id: plan.id }
          );
        if (step.kind === 'end' || step.kind === 'start') run = step.kind === 'start';
      }
    }
    for (const err of f.stats.errors) add('error', 'numbers', 'stats', [], '当前属性无法计算', err);
    const rank = Object.keys(severities);
    rows.sort((x, y) => rank.indexOf(x.severity) - rank.indexOf(y.severity));
    return { ...structure, rows, must, levels: opt.levels || 100 };
  }
  Object.assign(P, { auditGrowth, markReview, auditCategories: categories, severities, reviewStates });
});
