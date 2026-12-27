'use strict';
(() => {
  const P = window.PG;
  const join = (...s) => s.filter(Boolean).join(' · ');
  const retention = { permanent: '永久保留', run: '仅限本局', settle: '结算时判断', outcome: '按结局保留' };
  const describe = (a, k, r) => {
    if (r.pending) return '待解析 · ' + r.pending.name;
    const t = P.target(k, r);
    return t ? a.caption(t[1], r[t[0]]) : r.key || '';
  };
  function price(a, r, level) {
    try {
      const v = P.resolved(a, r, level);
      return (
        describe(a, 'growthCosts', v) +
        ' × ' +
        v.amount +
        (v.unit || P.resourceUnit(a.items.get(v.capsuleId)))
      );
    } catch (err) {
      return '待核对 · ' + err.message;
    }
  }
  function effect(a, r, level, detail) {
    try {
      const v = P.resolved(a, r, level);
      const prefix = P.effects[v.kind],
        name = describe(a, 'growthEffects', v);
      let value = '';
      if (v.kind === 'stat')
        value = P.statOps[v.statOp || 'add'] + ' ' + v.value + (v.statOp === 'percent' ? '%' : v.unit || '');
      else if (v.kind === 'state') value = String(v.value);
      else if (['advance', 'experience', 'raise', 'grant', 'resource'].includes(v.kind))
        value = '× ' + v.amount + (v.unit || P.resourceUnit(a.items.get(v.capsuleId)));
      const policy = v.duration === 'while' ? '持续生效' : P.policies[v.policy || 'first'];
      return join(prefix + ' ' + name, value, detail && policy, detail && retention[v.retention]);
    } catch (err) {
      return '待核对 · ' + err.message;
    }
  }
  const legend = '同一成长项的取得途径任选一条。前置决定资格，成本按选定途径支付。探索资格不代表关卡可通行。';
  function itemPage(pkg, n, structure) {
    const { a, opt } = pkg,
      cfg = P.config(a, n),
      detail = opt.density === 'detail';
    const graph = a.growthGraphs.get(n.graphId);
    const zone = a.growthZones.get(n.zoneId);
    const active = a.activePath(n.id);
    const exclusive = (n.limitIds || []).map((key) => {
      const g = a.growthLimits.get(key);
      return join(g.name + ' · 最多选 ' + g.max, g.notes);
    });
    const category = join(
      P.upgrades[cfg.upgrade],
      cfg.upgrade === 'finite' && cfg.maxLevel + ' 级',
      P.holders[cfg.owner],
      retention[cfg.retention || graph.retention],
      n.required && '必须可达'
    );
    const caption = join(
      n.pending ? '待解析 · ' + n.pending.name : a.caption('items', n.capsuleId),
      zone?.name,
      detail && a.caption('growthShared', n.ruleId)
    );
    const rule = join(...exclusive, active && '持续条件 · ' + P.summary(a, active.id));
    return {
      id: n.id,
      name: n.name,
      category,
      caption,
      rule,
      zone: zone?.id || '',
      note: n.notes || '',
      before: [...structure.back.get(n.id)],
      after: [...structure.out.get(n.id)],
      rows: []
    };
  }
  function itemLines(pkg, n, level) {
    const { a, opt } = pkg,
      v = P.atLevel(a, n.id, level, { design: true }),
      tier = v.override;
    const effects = v.effects(n.id);
    const results = effects.map((r) => effect(a, r, level, opt.density === 'detail')).join('，');
    return v.paths(n.id).map((path) => {
      const costs = v.costs(path.id);
      return {
        level,
        path: path.name,
        pathId: path.id,
        mode: P.modes[path.mode],
        rule: P.summary(v, path.id),
        price: costs.map((r) => price(a, r, level)).join('，'),
        result: results,
        note: join(
          tier?.notes,
          path.notes,
          ...v.conditions(path.id).map((r) => r.notes),
          ...costs.map((r) => r.notes),
          ...effects.map((r) => r.notes)
        ),
        mark: !!(
          tier?.breakpoint ||
          tier?.custom.length ||
          [...costs, ...effects].some((r) => Object.hasOwn(r.overrides || {}, level))
        )
      };
    });
  }
  function trackLine(a, r, level) {
    let value = '',
      unit = '',
      result = '',
      rule = '直接升级';
    try {
      if (r.mode === 'experience') {
        value = P.nextExperience(a, r, level);
        unit = r.xpName;
        rule = '升级所需' + unit;
      }
      result = a
        .rewards(r.id)
        .filter((v) => !v.at || v.at === level)
        .map((v) => {
          const name = describe(a, 'growthRewards', v);
          const point = P.point(a, v, level, {}, P.resourceUnit(a.items.get(v.capsuleId)));
          return name + ' × ' + point.value + point.unit;
        })
        .join('，');
    } catch (err) {
      rule = '待核对 · ' + err.message;
    }
    return {
      level,
      value,
      unit,
      rule,
      result,
      mark: Object.hasOwn(r.overrides || {}, level) || a.rewards(r.id).some((v) => v.at === level)
    };
  }
  function curveLine(r, level) {
    const mark = !!(
      r.markers?.[level] ||
      r.points?.some((v) => v.level === level) ||
      r.segments?.some((v) => v.from === level || v.to === level) ||
      Object.hasOwn(r.overrides, level)
    );
    try {
      const point = P.curvePoint(r, level);
      return {
        level,
        value: point.value,
        unit: r.unit,
        rule: point.source,
        mark,
        note: typeof r.markers?.[level] === 'string' ? r.markers[level] : ''
      };
    } catch (err) {
      return { level, rule: '待核对 · ' + err.message, mark: true };
    }
  }
  function visible(rows, choice) {
    if (choice === 'all' || !rows.length) return rows;
    const first = rows[0].level,
      last = rows.at(-1).level;
    return rows.filter((r) => r.level === first || (choice === 'marks' && (r.mark || r.level === last)));
  }
  function rules(pkg, add) {
    const { a, data: d, opt } = pkg;
    if (!opt.effects || !opt.costs) return;
    for (const r of d.growthSettlements) {
      const target = describe(a, 'growthSettlements', r);
      const amount = ['ratio', 'fixed', 'convert'].includes(r.mode)
        ? String(r.amount) + (r.mode === 'ratio' ? '%' : '')
        : '';
      const award = a.growthEffects.get(r.effectId);
      add(
        '结算',
        a.outcome(r.outcome),
        join(
          P.sources[r.source],
          P.settlementTargets[r.target],
          target,
          P.settlementModes[r.mode],
          amount,
          award && effect(a, award, 1, false)
        ),
        r
      );
    }
    for (const r of d.growthRetentions)
      add(
        '资源保留',
        describe(a, 'growthRetentions', r),
        join(P.openings[r.kind], retention[r.retention]),
        r
      );
    const refund = (v) =>
      join(
        P.refunds[v.refund],
        ['ratio', 'fixed'].includes(v.refund) && v.amount + (v.refund === 'ratio' ? '%' : '')
      );
    for (const r of d.growthRespecs) {
      const fee = r.gate === 'fee' ? describe(a, 'growthRespecs', r) + ' × ' + r.fee : '';
      add(
        '洗点',
        r.name,
        join(
          P.gates[r.gate],
          fee,
          r.requirePathId && P.summary(a, r.requirePathId),
          P.depend[r.depend],
          refund(r),
          ...a.refunds(r.id).map((v) => describe(a, 'growthRefunds', v) + ' ' + refund(v))
        ),
        r
      );
    }
    for (const r of d.growthResets) {
      const kept = r.keepIds.map((id) => a.caption('growthItems', id));
      add(
        '重置',
        r.name,
        join(
          P.scopes[r.scope],
          describe(a, 'growthResets', r),
          kept.length && '保留 ' + kept.join('、'),
          r.requirePathId && P.summary(a, r.requirePathId),
          r.convertId && '转换 ' + r.amount
        ),
        r
      );
    }
  }
  function* reports(pkg, add) {
    const { a, data, checks, opt } = pkg;
    if (checks) {
      const audit = P.auditGrowth(a);
      if (!audit.rows.length) add('检查', '默认起点', '当前范围未发现静态问题');
      for (const r of audit.rows) add('检查', P.severities[r.severity], join(r.reason, r.basis));
    }
    if (!opt.report || !pkg.walk) return;
    if (!data.growthPlans.length && !pkg.summaries.length)
      add('走查报告', '当前范围', '没有可完整执行的走查方案');
    for (const plan of data.growthPlans) {
      const steps = a.steps(plan.id);
      let w,
        failed = '';
      try {
        w = P.newWalk(a, { planId: plan.id });
        failed = w.error || '';
        for (const r of steps) {
          if (failed) break;
          const result = P.applyWalk(a, w, r, { plan: true });
          if (!result.ok) failed = result.reason;
          yield { step: '计算走查报告', count: w.position, size: steps.length };
        }
      } catch (err) {
        failed = err.message;
      }
      if (failed) add('走查报告', plan.name, '第 ' + ((w?.position || 0) + 1) + ' 步未通过 · ' + failed);
      else {
        const ledger = P.routeLedger(w.log, w.initial, w.state);
        add(
          '走查报告',
          plan.name,
          join(
            '完成 ' + steps.length + ' 步',
            ...ledger.resources.map((v) => a.caption('items', v.id) + ' ' + v.initial + ' → ' + v.final),
            w.state.lastOutcome && a.outcome(w.state.lastOutcome)
          ),
          plan
        );
      }
    }
    for (const v of pkg.summaries)
      add(
        '已存走查',
        v.name,
        join(
          v.steps + ' 步',
          v.outcome,
          ...v.resources.map((r) => r.name + ' ' + r.initial + ' → ' + r.final)
        )
      );
  }
  function* book(pkg) {
    const { a, data: d, opt, notices } = pkg;
    const structure = P.structure(a),
      zones = new Set(opt.foldedIds);
    const range = opt.scope === 'growthRange';
    const groups = d.growthGraphs
      .filter((g) => !range || a.nodes(g.id).some((n) => pkg.limited('growthItems', n.id)))
      .map((g) => ({
        id: g.id,
        name: g.name,
        note: join(g.description, g.notes),
        nodes: [],
        zones: a.zones(g.id).map((v) => ({
          id: v.id,
          name: v.name,
          note: v.notes || '',
          closed: opt.fold === 'closed' || (opt.fold === 'saved' && zones.has(v.id))
        }))
      }));
    const graphs = P.byId(groups);
    const pages = {
      title: opt.name,
      density: opt.density,
      levels: opt.levels,
      scope:
        P.deliveryScopes[opt.scope] +
        (opt.scope === 'growthRange' ? ' · ' + opt.from + '–' + opt.to + ' 级' : ''),
      groups,
      tracks: [],
      curves: [],
      extras: [],
      notices: [...notices],
      legend: opt.legend ? legend : '',
      costs: opt.costs,
      effects: opt.effects,
      notes: opt.includeNotes
    };
    const add = (section, name, rule, row) =>
      pages.extras.push({ section, name, rule, id: row?.id || '', note: row?.notes || '' });
    let count = 0;
    const expand = (k, r) => {
      const { first, last } =
        k === 'growthCurves' ? P.deliveryCurveWindow(pkg, r) : P.deliveryWindow(pkg, k, r);
      const ids = P.deliveryIndices(first, last);
      count += ids.length;
      P.check(count <= 150000, '要展开的等级超过 15 万行，请选择较小的范围');
      if (
        (k === 'growthTracks' && !r.max) ||
        (k === 'growthItems' && !Number.isFinite(P.ceiling(P.config(a, r))))
      ) {
        P.check(ids.length, r.name + ' · 请提高无限等级的展开上限');
        pages.notices.push(r.name + ' · 无限等级只展开到 ' + last + ' 级。');
      }
      return ids;
    };
    for (const [i, n] of d.growthItems.entries()) {
      if (range && !pkg.limited('growthItems', n.id)) continue;
      const node = itemPage(pkg, n, structure);
      for (const level of expand('growthItems', n)) {
        for (const line of itemLines(pkg, n, level)) node.rows.push(line);
        if (level % 64 === 0) yield { step: '展开 ' + n.name, count: i, size: d.growthItems.length };
      }
      graphs.get(n.graphId).nodes.push(node);
      yield { step: '整理取得途径', count: i + 1, size: d.growthItems.length };
    }
    for (const t of d.growthTracks) {
      if (range && !pkg.limited('growthTracks', t.id)) continue;
      const rows = [];
      for (const level of expand('growthTracks', t)) {
        rows.push(trackLine(a, t, level));
        if (level % 128 === 0) yield { step: '计算升级奖励', count: rows.length, size: t.max || opt.to };
      }
      const category = join(
        P.holders[t.owner],
        t.start + ' 级起',
        t.max ? '上限 ' + t.max + ' 级' : '无上限',
        t.continuous ? '可连续升级' : '逐级确认',
        P.overflows[t.overflow]
      );
      pages.tracks.push({ name: t.name, id: t.id, category, rows, note: t.notes || '' });
    }
    for (const c of d.growthCurves) {
      if (range && !pkg.limited('growthCurves', c.id)) continue;
      const rows = [];
      for (const level of expand('growthCurves', c)) {
        rows.push(curveLine(c, level));
        if (level % 128 === 0) yield { step: '计算成长曲线', count: rows.length, size: c.count };
      }
      const category = join(
        P.curveKinds[c.kind],
        c.unit,
        opt.density === 'detail' && c.kind === 'formula' && c.formula
      );
      pages.curves.push({ name: c.name, id: c.id, category, rows, note: c.notes || '' });
    }
    rules(pkg, add);
    yield* reports(pkg, add);
    if (
      opt.format === 'html' &&
      pkg.walk &&
      (d.growthItems.length || d.growthPlans.length || d.growthTracks.length)
    ) {
      const { items, levels, objects } = d;
      pages.walk = { items, levels, objects };
      for (const k of P.collections) if (d[k].length) pages.walk[k] = d[k];
    }
    return pages;
  }
  function table(b) {
    const full = b.density === 'detail',
      compact = b.density === 'compact';
    const columns = [
      ['section', '类别'],
      ['graph', '成长图'],
      ['name', '名称'],
      ['level', '等级'],
      ['path', '取得途径'],
      ...(!compact
        ? [
            ['mode', '取得方式'],
            ['category', '成长规则']
          ]
        : []),
      ['rule', '条件与说明'],
      ...(b.costs ? [['price', '成本']] : []),
      ...(b.effects ? [['result', '效果与奖励']] : []),
      ['value', '数值'],
      ['unit', '单位'],
      ...(b.notes ? [['note', '备注']] : []),
      ...(full
        ? [
            ['id', '对象标识'],
            ['pathId', '途径标识']
          ]
        : [])
    ];
    const rows = [columns.map((v) => v[1])];
    const add = (row) => rows.push(columns.map(([k]) => String(row[k] ?? '')));
    if (b.legend) add({ section: '图例', name: b.title, rule: b.legend });
    for (const g of b.groups) {
      const graph = g.name;
      if (g.note || !g.nodes.length) add({ section: '成长图', graph, name: graph, note: g.note, id: g.id });
      for (const z of g.zones)
        if (z.note || z.closed)
          add({
            section: '分区',
            graph,
            name: z.name,
            note: z.note,
            id: z.id,
            rule: z.closed ? '折叠显示' : ''
          });
      for (const n of g.nodes) {
        for (const r of visible(n.rows, b.levels))
          add({
            section: '成长项',
            graph,
            name: n.name,
            id: n.id,
            ...r,
            category: join(n.category, n.caption),
            rule: join(r.rule, n.rule),
            note: join(n.note, r.note)
          });
      }
    }
    for (const [section, list] of [
      ['等级体系', b.tracks],
      ['成长曲线', b.curves]
    ])
      for (const x of list) {
        const lines = visible(x.rows, b.levels);
        for (const r of lines.length ? lines : [{ rule: '无可升级的等级' }])
          add({ section, name: x.name, id: x.id, category: x.category, ...r, note: join(x.note, r.note) });
      }
    for (const r of b.extras) add(r);
    for (const v of b.notices) add({ section: '提示', rule: v });
    return rows;
  }
  function markdown(b) {
    const esc = (v) =>
      String(v)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/([\\|*_`\[\]#])/g, '\\$1')
        .replace(/[\r\n]+/g, '<br>');
    const [keys, ...rows] = table(b);
    const line = (list) => '| ' + list.map(esc).join(' | ') + ' |';
    const doc = ['# ' + esc(b.title), '', esc(b.scope), ''];
    let section;
    for (const r of rows) {
      if (section !== r[0]) {
        section = r[0];
        doc.push('', '## ' + esc(section), '', line(keys.slice(1)), line(keys.slice(1).map(() => '---')));
      }
      doc.push(line(r.slice(1)));
    }
    return doc.join('\n') + '\n';
  }
  Object.assign(P, {
    deliveryBook: book,
    visibleGrowthRows: visible,
    growthTable: table,
    growthMarkdown: markdown
  });
})();
