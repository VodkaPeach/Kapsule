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
      input,
      numeric,
      form,
      check,
      bind,
      pairs,
      walkPaths,
      walkTarget,
      walkDynamic,
      walkNone: none,
      verifyStatus,
      verifyValue: print
    } = P.ui;
  const when = (step) => (step < 0 ? '最终' : step === 0 ? '起点' : '第 ' + step + ' 步');
  const comparison = (c) =>
    P.comparisons[c.compare || 'eq'] +
    ' ' +
    print(c.expected ?? c.value) +
    (c.compare === 'between' ? ' 到 ' + c.high : '');
  const line = (name, cmds) =>
    '<div class="pg-proof-row"><span>' + esc(name) + '</span>' + row(...cmds) + '</div>';
  function capture(ctx, id) {
    const { a, e } = ctx,
      r = a.growthRuns.get(id);
    if (!r) return;
    form(
      '从记录生成用例',
      input('name', '用例名称', r.name + ' · 回归', 'text', '', 'required') +
        input('category', '分类', '走查回归') +
        select('graphId', '归属图', none(pairs(a.d.growthGraphs), '不分图'), e.ui.graphId) +
        note('采用当时的起点，复制原操作，按各步的余额、等级、能力和属性变化生成预期。原记录会保留。'),
      (v) => {
        let draft;
        const error = e.revise((d) => {
          draft = P.caseFromRun(a, r, v);
          d.growthCases.push(draft.test);
          d.growthChecks.push(...draft.checks);
          d.growthPlans.push(draft.plan);
          d.growthSteps.push(...draft.steps);
        }, false);
        if (error) return error;
        ctx.caseId = draft.test.id;
        ctx.batch = null;
        ctx.show('cases');
      },
      '生成用例'
    );
  }
  P.ui.caseFromRecord = capture;
  function setupCase(ctx, t) {
    const { e, a } = ctx,
      d = a.d,
      r = t || P.create('growthCases', { graphId: e.ui.graphId });
    const f = form(
      t ? '编辑验证用例' : '新增验证用例',
      input('name', '用例名称', r.name || '', 'text', '', 'required autofocus') +
        row(
          select('graphId', '归属图', none(pairs(d.growthGraphs), '不分图'), r.graphId),
          input('category', '分类', r.category)
        ) +
        select('planId', '操作顺序', none(pairs(d.growthPlans), '只检查起点和路线'), r.planId) +
        select('runId', '从记录的起点重跑', none(pairs(d.growthRuns), '使用下面的起点'), r.runId) +
        '<div data-profiles class="pg-sim-fields">' +
        heading('分别验证这些起点') +
        (d.growthProfiles.length
          ? d.growthProfiles.map((p) => check('variant', p.name, r.profileIds.includes(p.id), p.id)).join('')
          : '') +
        note('不勾选时沿用方案起点。没有方案则从零开始。') +
        '</div>',
      (v, _, data) => {
        const next = {
          ...r,
          name: v.name.trim(),
          category: v.category.trim(),
          planId: v.planId,
          graphId: v.graphId,
          runId: v.runId,
          profileIds: v.runId ? [] : data.getAll('variant')
        };
        const error = e.saveDefinition('growthCases', next);
        if (error) return error;
        ctx.caseId = r.id;
        ctx.batch = null;
        ctx.show('cases', true);
      },
      '保存用例'
    );
    const change = () => {
      f.querySelector('[data-profiles]').hidden = !!f.elements.runId.value;
    };
    f.elements.runId.onchange = change;
    change();
  }
  function expectation(ctx, t, original) {
    const { a, e } = ctx,
      r = original || P.create('growthChecks', { kind: 'obtained', value: true }),
      steps = a.steps(t.planId);
    const points = [
      ['-1', '最终结果'],
      ['0', '起点（含自动取得）'],
      ...steps.map((s, i) => [String(i + 1), i + 1 + ' · ' + P.walkTitle(a, s)])
    ];
    if (r.step > steps.length) points.push([String(r.step), '第 ' + r.step + ' 步已移除']);
    const top =
      select('step', '何时检查', points, String(r.step)) +
      select('kind', '检查内容', Object.entries(P.expectations), r.kind);
    walkDynamic(
      original ? '编辑预期结果' : '新增预期结果',
      top,
      (v) => {
        const k = v.kind,
          prev = k === r.kind ? r : {},
          bool = P.booleanChecks.includes(k);
        const target = walkTarget(a, 'growthChecks', { ...prev, kind: k });
        if (k === 'outcome') return select('outcome', '预期结局', P.ui.walkOutcomes(a), prev.outcome);
        const extras =
          k === 'attribute'
            ? input('key', '属性名称', prev.key || '', 'text', '', 'required')
            : k === 'route'
              ? numeric('level', '目标等级', prev.level || 1, 1, '', true) +
                select('pathId', '必须经过的途径', none(walkPaths(a), '不限'), prev.pathId) +
                note('从这个步骤后的状态另查一条路线，不改动原来的步骤。手动干预后的状态不能用于证明。')
              : '';
        if (bool)
          return (
            target +
            extras +
            select(
              'truth',
              '预期',
              [
                ['yes', '是'],
                ['no', '否']
              ],
              prev.value === false ? 'no' : 'yes'
            )
          );
        return (
          target +
          extras +
          row(
            select('compare', '比较方式', Object.entries(P.comparisons), prev.compare || 'eq'),
            numeric('value', '预期值', prev.value ?? 1)
          ) +
          input('high', '区间上限（仅用于区间）', prev.high ?? '', 'number', '', 'step="any"')
        );
      },
      ['kind'],
      (v) => {
        const next = P.create('growthChecks', { id: r.id, caseId: t.id, ...v, step: +v.step });
        if ('level' in next) next.level = +next.level;
        if (!P.booleanChecks.includes(v.kind)) next.value = +next.value;
        if (next.compare === 'between') {
          if (next.high === '') return '请填写区间上限';
          next.high = +next.high;
        } else delete next.high;
        const error = e.saveDefinition('growthChecks', next);
        if (error) return error;
        ctx.batch = null;
        ctx.show('cases', true);
      }
    );
  }
  function failures(r) {
    if (r.status === 'pass') return note(r.reason + (r.manual ? ' · 含手动干预' : ''));
    return (r.diff || [r])
      .map((x) =>
        note(
          (x.step !== undefined ? when(x.step) + ' · ' : '') +
            x.reason +
            (x.expected !== undefined
              ? ' · 预期 ' + (x.compare ? comparison(x) : print(x.expected)) + '，实际 ' + print(x.actual)
              : ''),
          'pg-warning'
        )
      )
      .join('');
  }
  P.ui.verifyPages.cases = (ctx) => {
    const { view, a, e } = ctx,
      d = a.d;
    const t = a.growthCases.get(ctx.caseId) || d.growthCases[0];
    ctx.caseId = t?.id;
    const categories = [...new Set(d.growthCases.map((c) => c.category).filter(Boolean))];
    const filters = [
      ['all', '全部成长设计'],
      ...(t ? [['case', '当前用例']] : []),
      ...d.growthGraphs.map((g) => ['graph/' + g.id, '图 · ' + g.name]),
      ...categories.map((k) => ['category/' + k, '分类 · ' + k])
    ];
    const record = d.growthRuns.length
      ? row(
          select('record', '走查记录', pairs(d.growthRuns), d.growthRuns.at(-1).id),
          btn('capture', '生成用例', 'add')
        )
      : '';
    const panel = () => view.querySelector('[data-result]');
    const active = a.growthPlans.get(t?.planId),
      steps = a.steps(t?.planId);
    function editSection() {
      if (!t) return note('从记录生成用例，或新增用例后指定起点、操作和预期。');
      const profileNames = t.runId
        ? a.caption('growthRuns', t.runId) + '的原始起点'
        : (t.profileIds.length ? t.profileIds : [active?.profileId])
            .map((id) => a.caption('growthProfiles', id) || '从零开始')
            .join('、');
      return (
        row(
          select('caseId', '当前用例', pairs(d.growthCases), t.id),
          ib('edit', '编辑用例', 'sliders'),
          ib('copy', '复制用例', 'copy'),
          ib('remove', '删除用例', 'remove', '', 'pg-danger')
        ) +
        note(
          [t.category || '未分类', a.caption('growthGraphs', t.graphId) || '不分图', profileNames].join(' · ')
        ) +
        row(btn('profiles', '编辑起点', 'sliders'), btn('plan', '编辑操作', 'list')) +
        (active
          ? '<details class="pg-advanced"><summary>' +
            esc(active.name) +
            ' · ' +
            steps.length +
            ' 步</summary>' +
            steps.map((v, i) => note(i + 1 + ' · ' + P.walkTitle(a, v))).join('') +
            '</details>'
          : note('直接检查起点或目标路线。')) +
        heading('预期结果', btn('addCheck', '新增预期', 'add')) +
        (a
          .checks(t.id)
          .map((c) =>
            line(
              when(c.step) +
                ' · ' +
                P.expectName(a, c) +
                ' ' +
                (c.kind === 'outcome' ? a.outcome(c.outcome) : comparison(c)),
              [
                ib('editCheck', '编辑预期', 'sliders', c.id),
                ib('dropCheck', '移除预期', 'remove', c.id, 'pg-danger')
              ]
            )
          )
          .join('') || note('尚无预期，仅检查操作能否执行。'))
      );
    }
    function render(r) {
      ctx.batch = r;
      const failed = r.rows.filter((x) => x.status === 'fail');
      panel().innerHTML =
        heading(
          '通过 ' + r.passed + ' / ' + r.total,
          failed.length ? btn('retry', '重跑未通过项', 'reset') : ''
        ) +
        (r.total ? '' : note('所选范围内没有用例。')) +
        r.rows
          .map(
            (v, i) =>
              '<article class="pg-issue">' +
              row(
                verifyStatus(v.status, P.caseStates[v.status]),
                btn('open', a.caption('growthCases', v.caseId), '', v.caseId, 'pg-wide pg-flat'),
                ib('rerun', '单独重跑', 'reset', i)
              ) +
              note(
                a.caption('growthProfiles', v.profileId) ||
                  (a.growthCases.get(v.caseId)?.runId ? '记录的起点' : '从零开始')
              ) +
              failures(v) +
              '</article>'
          )
          .join('');
    }
    view.innerHTML =
      '<div class="pg-verify-columns"><fieldset class="pg-sim-fields">' +
      row(
        btn('new', '新增用例', 'add'),
        btn('one', '运行当前用例', 'play', '', '', '', t ? '' : 'disabled')
      ) +
      editSection() +
      record +
      '</fieldset>' +
      '<section class="pg-sim-fields">' +
      row(
        select('subset', '运行范围', filters, ctx.subset || 'all'),
        btn('batch', '开始验证', 'play', '', 'pg-primary')
      ) +
      '<section data-result class="pg-sim-fields">' +
      note('按当前规则检查原操作。失败时停在原步骤，保留预期和实际差异。') +
      '</section></section></div>';
    if (ctx.batch) render(ctx.batch);
    function run(opt) {
      ctx.stop?.();
      const job = P.batchCases(a, opt);
      view.querySelector('[data-pg=batch]').disabled = true;
      ctx.stop = P.ui.showGrowthJob(
        view,
        job,
        (r) => '已检查 ' + r.completed + ' / ' + r.total + ' · 通过 ' + r.passed,
        (r) => {
          view.querySelector('[data-pg=batch]').disabled = false;
          ctx.stop = null;
          render(r);
          if (matchMedia('(max-width:720px)').matches) panel().scrollIntoView({ block: 'start' });
        }
      );
      panel().scrollIntoView({ block: 'nearest' });
    }
    const refresh = () => {
      ctx.batch = ctx.found = null;
      ctx.show('cases', true);
    };
    const choose = (id) => {
      ctx.caseId = id;
      ctx.show('cases');
    };
    function remove(k, id) {
      const f = e.removeDefinition(k, a[k].get(id));
      f?.closest('dialog')?.addEventListener('close', refresh);
    }
    bind(
      view,
      {
        new: () => setupCase(ctx),
        edit: () => setupCase(ctx, t),
        copy: () => {
          const copy = { ...structuredClone(t), id: P.id(), name: t.name + ' 副本' };
          const error = e.revise((d) => {
            d.growthCases.push(copy);
            for (const check of a.checks(t.id))
              d.growthChecks.push({ ...structuredClone(check), id: P.id(), caseId: copy.id });
          }, false);
          if (error) return e.toast(error);
          ctx.caseId = copy.id;
          refresh();
        },
        remove: () => remove('growthCases', t.id),
        addCheck: () => expectation(ctx, t),
        editCheck: (id) => expectation(ctx, t, a.growthChecks.get(id)),
        dropCheck: (id) => remove('growthChecks', id),
        capture: () => capture(ctx, view.querySelector('[name=record]').value),
        profiles: () => e.manageWalk('growthProfiles', refresh, t.profileIds[0] || active?.profileId),
        plan: () => e.manageWalk('growthPlans', refresh, t.planId),
        one: () => run({ caseId: t.id }),
        batch: () => {
          const v = view.querySelector('[name=subset]').value;
          ctx.subset = v;
          run(
            v === 'case'
              ? { caseId: t.id }
              : v.startsWith('graph/')
                ? { graphId: v.slice(6) }
                : v.startsWith('category/')
                  ? { category: v.slice(9) }
                  : {}
          );
        },
        retry: () => run({ retry: ctx.batch.rows.filter((r) => r.status === 'fail') }),
        rerun: (i) => run({ retry: [ctx.batch.rows[+i]] }),
        open: choose
      },
      { caseId: choose }
    );
  };
})();
