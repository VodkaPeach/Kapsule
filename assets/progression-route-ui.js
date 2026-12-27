'use strict';
(() => {
  const P = window.PG,
    {
      esc,
      row,
      btn,
      ib,
      note,
      heading,
      select,
      numeric,
      check,
      form,
      input,
      bind,
      pairs,
      walkChoices: choices,
      walkPaths,
      walkNone: none,
      walkLines,
      verifyStatus: verdict,
      verifyPlace: place
    } = P.ui;
  const list = (items, render) => items.map(render).join('');
  const scopeNames = { goals: '同时取得所选目标', graph: '逐项检查一张图', required: '同时取得必须可达项' };
  function funds(a, ledger, label = '路线收支') {
    const resources = ledger.resources.filter((r) => r.rows.length || r.spent || r.earned);
    if (!resources.length) return note('未发生资源收支。');
    return (
      heading(label) +
      list(resources, (r) => {
        const unit = P.resourceUnit(a.items.get(r.id));
        const name = r.name || a.caption('items', r.id) || r.id;
        return (
          '<details class="pg-ledger"><summary>' +
          esc(name) +
          ' · ' +
          esc(
            '先备 ' +
              r.start +
              unit +
              (r.net >= 0 ? '，净消耗 ' : '，净获得 ') +
              Math.abs(r.net) +
              unit +
              '，余额 ' +
              r.final +
              unit
          ) +
          '</summary>' +
          note(
            '起点 ' +
              r.initial +
              '，累计支出 ' +
              r.spent +
              '，累计获得 ' +
              r.earned +
              '，余额 ' +
              r.final +
              '，最大缺口 ' +
              r.gap
          ) +
          '<ol>' +
          list(
            r.rows,
            (part) =>
              '<li><span>' +
              esc('第 ' + part.step + ' 步 · ' + part.source) +
              '</span><b>' +
              esc((part.amount > 0 ? '+' : '') + part.amount + ' → 余额 ' + part.balance) +
              '</b></li>'
          ) +
          '</ol></details>'
        );
      })
    );
  }
  P.ui.routeFunds = funds;
  function routeSummary(a, r, key, opt) {
    let metric = '';
    if (opt.by === 'runs')
      metric =
        '按每局 ' +
        opt.income +
        ' ' +
        a.caption('items', opt.resourceId) +
        '，从零备齐需 ' +
        r.estimated +
        ' 局。';
    else if (opt.by === 'weighted')
      metric =
        '加权总消耗 ' +
        r.score +
        ' · ' +
        Object.entries(opt.weights)
          .map(([id, w]) => a.caption('items', id) + ' × ' + w)
          .join('、');
    else if (opt.by !== 'steps')
      metric = P.routeModes[opt.by] + ' · ' + a.caption('items', opt.resourceId) + ' ' + r.score;
    return (
      row(
        btn('guide', '按路线走查', 'walk', key, 'pg-primary'),
        btn('save', '存为走查方案', 'bookmark', key)
      ) +
      (metric ? note(metric) : '') +
      (r.switchReason ? note(r.switchReason, 'pg-warning') : '') +
      '<ol class="pg-replay">' +
      list(
        r.log,
        (l) =>
          '<li><details open><summary>' +
          esc(l.title) +
          '</summary>' +
          walkLines(l.events.filter((e) => !['eligible', 'condition'].includes(e.type))) +
          '</details></li>'
      ) +
      '</ol>' +
      funds(a, r.ledger)
    );
  }
  function itemResult(a, r, k, opt) {
    const title = verdict(r.status, P.conclusions[r.status]);
    return (
      heading((r.status === 'reachable' ? r.steps.length + ' 步 · ' : '') + r.reason, title) +
      (r.status === 'reachable'
        ? routeSummary(a, r, k, opt)
        : list(
            r.gaps.slice(0, 15),
            (g) =>
              '<div class="pg-evidence">' +
              btn('jump', a.caption('growthItems', g.itemId), '', g.itemId, 'pg-flat') +
              note(
                a.caption('growthPaths', g.pathId) +
                  ' · ' +
                  a.caption('items', g.id) +
                  ' ' +
                  g.available +
                  '/' +
                  g.amount +
                  '，还差 ' +
                  g.missing +
                  P.resourceUnit(a.items.get(g.id)),
                'pg-warning'
              ) +
              (g.condition ? note(g.condition) : '') +
              '</div>'
          ) +
          list(r.details.filter((v) => v !== r.reason).slice(0, 6), (v) => note(v)) +
          (r.details.length > 6
            ? '<details><summary>全部检查依据</summary>' + list(r.details, (v) => note(v)) + '</details>'
            : ''))
    );
  }
  function result(a, r) {
    const opt = r.options;
    const info =
      note(
        '已查 ' +
          r.visited +
          ' 个状态 · 最深 ' +
          r.depth +
          ' 步 · 用时 ' +
          r.elapsed +
          ' ms。上限为 ' +
          opt.maxSteps +
          ' 步、' +
          opt.maxLevel +
          ' 级、' +
          opt.maxRuns +
          ' 局、' +
          opt.maxStates +
          ' 个状态、' +
          opt.maxMillis +
          ' ms。'
      ) +
      note(
        '按所选起点和取得途径检查' +
          (opt.ruleId
            ? '，允许按「' + a.caption('growthRespecs', opt.ruleId) + '」退回和改选'
            : '，不含洗点和改选') +
          (opt.roundPlanId ? '，可重复指定的每局方案' : '，不假设额外收入') +
          '。区域只验证探索资格。'
      );
    if (!r.targets) return itemResult(a, r, '', opt) + info;
    return (
      heading(r.reason) +
      list(
        r.targets,
        (t, i) =>
          '<details class="pg-by-target"><summary>' +
          verdict(t.status, P.conclusions[t.status]) +
          ' ' +
          esc(a.caption('growthItems', t.id)) +
          '</summary>' +
          itemResult(a, t, String(i), opt) +
          '</details>'
      ) +
      info
    );
  }
  P.ui.verifyPages.routes = (ctx) => {
    const { e, view, a, defaults } = ctx,
      d = a.d;
    const initial =
      e.item?.id ||
      e.nodes.find((n) => a.paths(n.id).length > 1)?.id ||
      e.nodes[0]?.id ||
      d.growthItems[0]?.id;
    if (!initial) {
      view.innerHTML = note('先添加一个成长项，再选择要检查的目标。');
      return;
    }
    const opt = (ctx.options ??= {
      ...P.routeDefaults,
      scope: 'goals',
      graphId: e.ui.graphId,
      profileId: defaults.profileId ?? d.growthProfiles[0]?.id ?? '',
      goals: (e.ui.selected.size > 1 ? [...e.ui.selected] : [initial]).map((id) => ({ id, level: 1 })),
      income: 10,
      weights: {},
      ...defaults
    });
    const options = choices(a, 'growthItems');
    const resources = [
      ...new Set(
        [...d.growthCosts, ...d.growthRespecs.filter((r) => r.gate === 'fee')]
          .map((c) => c.capsuleId)
          .filter(Boolean)
      )
    ].map((id) => [id, a.caption('items', id)]);
    function targets() {
      if (opt.scope === 'graph') return select('graphId', '成长图', pairs(d.growthGraphs), opt.graphId);
      if (opt.scope === 'required') {
        const must = d.growthItems.filter((n) => n.required);
        return must.length
          ? note(must.map((n) => n.name).join('、'))
          : note('请先在成长项的详情中勾选「必须可达」。');
      }
      return (
        list(
          opt.goals,
          (g, i) =>
            '<div class="pg-goal">' +
            select('goal', '目标 ' + (i + 1), options, g.id, i) +
            numeric('goalLevel' + i, '至少几级', g.level, 1, '', true) +
            (opt.goals.length > 1 ? ib('drop', '移除目标', 'remove', i) : '') +
            '</div>'
        ) +
        (opt.goals.length < options.length
          ? btn('append', '添加同时取得的目标', 'add', '', 'pg-wide pg-flat')
          : '')
      );
    }
    function measure() {
      const resource = () => select('resourceId', '比较资源', resources, opt.resourceId || resources[0]?.[0]);
      if (opt.by === 'weighted')
        return (
          note('逐项填写权重，明确填 0 才会忽略该资源。') +
          list(resources, ([id, name], i) => numeric('weight' + i, name + '的权重', opt.weights[id] ?? '', 0))
        );
      if (opt.by === 'runs')
        return (
          row(resource(), numeric('income', '假定每局收入', opt.income, 0)) +
          note('按启动资金除以每局收入向上取整。仅比较备款局数，走查仍使用真实起点余额。')
        );
      return opt.by === 'steps' ? '' : resource();
    }
    function layout(keep = false) {
      view.innerHTML =
        '<form class="pg-verify-columns"><fieldset class="pg-sim-fields">' +
        row(
          select('profileId', '走查起点', [...pairs(d.growthProfiles), ['', '从零开始']], opt.profileId),
          ib('origins', '编辑起点', 'sliders')
        ) +
        select('scope', '检查方式', Object.entries(scopeNames), opt.scope) +
        '<div data-goals class="pg-sim-fields">' +
        targets() +
        '</div>' +
        select('by', '优先选择', Object.entries(P.routeModes), opt.by) +
        '<div data-measure class="pg-sim-fields">' +
        measure() +
        '</div>' +
        '<details class="pg-advanced" ' +
        (opt.advanced ? 'open' : '') +
        '><summary>途径、洗点与局数</summary>' +
        select('pathId', '必须经过的途径', none(walkPaths(a), '不限'), opt.pathId) +
        select('prefer', '优先经过', none(options), opt.prefer) +
        select('avoid', '尽量避开', none(options), opt.avoid) +
        select('ruleId', '洗点与改选', none(pairs(d.growthRespecs), '不允许'), opt.ruleId) +
        select('roundPlanId', '每局可重复的方案', none(pairs(d.growthPlans), '不额外开局'), opt.roundPlanId) +
        note('方案须包含开局与结算。中途可取得、切换、增加经验或升级。') +
        '</details>' +
        '<details class="pg-advanced" ' +
        (opt.budget ? 'open' : '') +
        '><summary>检查范围</summary>' +
        row(
          numeric('maxSteps', '最多步骤', opt.maxSteps, 0, '', true),
          numeric('maxLevel', '最高等级', opt.maxLevel, 1, '', true),
          numeric('maxRuns', '最多局数', opt.maxRuns, 0, '', true)
        ) +
        row(
          numeric('maxStates', '最多状态', opt.maxStates, 1, '', true),
          numeric('maxMillis', '最多毫秒', opt.maxMillis, 1, '', true)
        ) +
        check('first', '找到一条路线后停止', opt.first) +
        '</details>' +
        '<button type="submit" class="pg-btn pg-primary" data-pg="search">检查可达性</button></fieldset>' +
        '<section class="pg-sim-fields" data-result></section></form>';
      view.querySelector('form').onsubmit = (ev) => {
        ev.preventDefault();
        search();
      };
      if (!keep) ctx.found = null;
      describe();
    }
    function read() {
      const f = view.querySelector('form'),
        data = new FormData(f);
      const goals = data.getAll('goal').map((id, i) => ({ id, level: +data.get('goalLevel' + i) }));
      if (goals.length) opt.goals = goals;
      for (const k of [
        'by',
        'profileId',
        'graphId',
        'scope',
        'resourceId',
        'ruleId',
        'roundPlanId',
        'pathId',
        'prefer',
        'avoid'
      ])
        if (data.has(k)) opt[k] = data.get(k);
      for (const k of ['maxSteps', 'maxLevel', 'maxRuns', 'maxStates', 'maxMillis', 'income'])
        if (data.has(k)) opt[k] = +data.get(k);
      resources.forEach(([id], i) => {
        if (data.has('weight' + i))
          opt.weights[id] = data.get('weight' + i) === '' ? '' : +data.get('weight' + i);
      });
      opt.first = data.has('first');
      [opt.advanced, opt.budget] = [...f.querySelectorAll('.pg-advanced')].map((el) => el.open);
    }
    const panel = () => view.querySelector('[data-result]');
    function describe() {
      if (ctx.found) {
        panel().innerHTML = result(a, ctx.found);
        return;
      }
      const q = opt.profileId ? a.growthProfiles.get(opt.profileId) : null;
      let details = '';
      if (opt.scope === 'goals') {
        try {
          const w = P.newWalk(a, { profileId: opt.profileId }),
            f = P.facts(a, w.state);
          details = list(opt.goals, (g) => {
            const n = a.growthItems.get(g.id),
              c = P.quote(a, w.state, n, f);
            return (
              heading(
                n.name,
                verdict(c.payable || c.reached ? 'reachable' : 'info', P.walkStatus(a, n, c).text)
              ) +
              (c.reached
                ? note('起点已取得')
                : list(c.paths, (p) => note(p.path.name + ' · ' + (P.explain(a, c, p) || '当前可取得'))))
            );
          });
        } catch (err) {
          details = note(err.message, 'pg-warning');
        }
      }
      panel().innerHTML =
        heading('起点状态') +
        note(q?.name || '从零开始') +
        details +
        note(
          opt.scope === 'graph'
            ? '逐项寻找路线。不同项可以走不同分支。'
            : '检查最终能否同时取得目标。搜索不会手动授予成长项。'
        );
    }
    function search() {
      read();
      try {
        const goals =
          opt.scope === 'goals'
            ? opt.goals
            : opt.scope === 'required'
              ? d.growthItems.filter((n) => n.required).map((n) => n.id)
              : [];
        if (opt.scope === 'required' && !goals.length) throw Error('请先在成长项详情中勾选「必须可达」。');
        if (opt.scope === 'goals' && new Set(goals.map((g) => g.id)).size !== goals.length)
          throw Error('目标重复，请选择不同的成长项。');
        const job = P.routeSearch(a, structuredClone({ ...opt, goals }));
        ctx.stop = P.ui.showGrowthJob(
          view,
          job,
          (r) => '已查 ' + r.visited + ' 个状态 · 最深 ' + r.depth + ' 步',
          (r) => {
            ctx.found = r;
            panel().innerHTML = result(a, r);
            ctx.stop = null;
            if (matchMedia('(max-width:720px)').matches) panel().scrollIntoView({ block: 'start' });
          }
        );
        panel().scrollIntoView({ block: 'nearest' });
      } catch (err) {
        panel().innerHTML = note(err.message, 'pg-warning');
      }
    }
    const chosen = (k) => (k === '' ? ctx.found : ctx.found.targets[k]);
    const title = (r) =>
      r.goals.map((g) => a.caption('growthItems', g.id)).join('、') + ' · ' + r.steps.length + ' 步';
    bind(view, {
      append: () => {
        read();
        const pick = options.find(([id]) => !opt.goals.some((g) => g.id === id));
        if (pick) opt.goals.push({ id: pick[0], level: 1 });
        layout();
      },
      drop: (k) => {
        read();
        opt.goals.splice(+k, 1);
        layout();
      },
      origins: () =>
        e.manageWalk(
          'growthProfiles',
          () => {
            ctx.found = ctx.batch = null;
            if (!ctx.a.growthProfiles.has(opt.profileId)) opt.profileId = '';
            ctx.show('routes');
          },
          opt.profileId
        ),
      guide: (k) => {
        const r = chosen(k);
        ctx.d.close();
        e.enterWalk({ profileId: r.profileId, guide: { name: title(r), steps: r.steps } });
      },
      save: (k) => {
        const r = chosen(k);
        form(
          '存为走查方案',
          input('name', '方案名称', title(r), 'text', '', 'required') +
            note('保存起点和 ' + r.steps.length + ' 个操作。按方案走查时使用届时的设计规则。'),
          (v) => {
            const error = e.revise((d) => {
              const { plan, steps } = P.asPlan(a, r, v.name.trim());
              d.growthPlans.push(plan);
              d.growthSteps.push(...steps);
            }, false);
            if (error) return error;
            e.toast('已保存走查方案');
            ctx.show('routes', true);
          },
          '保存方案'
        );
      },
      jump: (id) => ctx.locate([id])
    });
    view.addEventListener('change', (ev) => {
      if (!ev.target.name) return;
      read();
      ctx.found = null;
      if (ev.target.name === 'by' || ev.target.name === 'scope') layout();
      else describe();
    });
    layout(true);
  };
})();
