'use strict';
(() => {
  const P = window.PG,
    {
      esc,
      row,
      btn,
      bind,
      heading,
      note,
      select,
      input,
      pairs,
      dialog,
      walkChoices,
      showGrowthJob,
      verifyStatus
    } = P.ui;
  const tabs = { report: '设计检查', route: '可达性', walk: '单步走查', cases: '验证用例' };
  const line = (left, right) =>
    '<div class="pg-trial-line"><strong>' + esc(left) + '</strong><span>' + esc(right) + '</span></div>';
  const noteProblem = (err) => note(err.message, 'pg-warning');
  const title = (a, r) =>
    [a.caption('growthCases', r.caseId), a.caption('growthProfiles', r.profileId)]
      .filter(Boolean)
      .join(' · ');
  function checks(before, after, root, review) {
    const renderIssues = () => {
      const report = P.trialReport(before, after);
      const group = (label, list) =>
        '<details ' +
        (list.length && label !== '仍存在' ? 'open' : '') +
        '><summary>' +
        esc(label) +
        ' ' +
        list.length +
        ' 项</summary>' +
        list.map((r) => line(r.reason, r.basis || P.severities[r.severity])).join('') +
        '</details>';
      return group('新增', report.added) + group('已解决', report.resolved) + group('仍存在', report.kept);
    };
    const ids = new Map([...before.growthItems, ...after.growthItems]);
    const options = [...ids].map(([id, n]) => [id, n.name]);
    root.innerHTML =
      renderIssues() +
      (options.length
        ? heading('取得成本') +
          row(
            select('subject', '成长项', options, options[0][0]),
            input('level', '目标等级', 1, 'number', '', 'min="1" step="1"')
          ) +
          '<div data-prices></div>'
        : '');
    if (!options.length) return;
    const summary = (a, id, level) => {
      try {
        const costs = P.trialCosts(a, id, level);
        return (
          costs
            .map(([p, rows]) => line(p, rows.map(([k, v]) => k + ' × ' + v).join('、') || '无资源成本'))
            .join('') || note('无对应等级或途径')
        );
      } catch (err) {
        return noteProblem(err);
      }
    };
    function update() {
      const id = root.querySelector('[name=subject]').value,
        level = root.querySelector('[name=level]').valueAsNumber;
      const prices = root.querySelector('[data-prices]');
      prices.innerHTML =
        Number.isSafeInteger(level) && level > 0
          ? '<div class="pg-verify-columns"><section>' +
            heading('当前') +
            summary(before, id, level) +
            '</section><section>' +
            heading('候选') +
            summary(after, id, level) +
            '</section></div>'
          : note('请输入正整数等级。', 'pg-warning');
    }
    const price = review?.picked.find(
      (e) =>
        e.k === 'growthCosts' &&
        ids.has(e.itemId) &&
        e.conflict?.value !== 'local' &&
        e.shared?.value !== 'local'
    );
    if (price) {
      root.querySelector('[name=subject]').value = price.itemId;
      root.querySelector('[name=level]').value = price.level || 1;
    } else {
      const values = (a, id) => {
        try {
          return JSON.stringify(P.trialCosts(a, id, 1));
        } catch (err) {
          return err.message;
        }
      };
      const changed = options.find(([id]) => values(before, id) !== values(after, id));
      if (changed) root.querySelector('[name=subject]').value = changed[0];
    }
    root.onchange = update;
    update();
  }
  function results(old, after, r) {
    const token = (v) => JSON.stringify([v.caseId, v.profileId]);
    const map = (rows) => new Map(rows.map((v) => [token(v), v]));
    const prior = map(r.before.rows),
      now = map(r.after.rows);
    const report = (a, b) => a.passed + ' / ' + a.total + ' → ' + b.passed + ' / ' + b.total;
    return (
      heading('用例通过数 · ' + report(r.before, r.after)) +
      [...new Set([...now.keys(), ...prior.keys()])]
        .map((k) => {
          const x = prior.get(k),
            y = now.get(k);
          const label = y ? title(after, y) : title(old, x);
          return (
            '<details ' +
            (y?.status === 'fail' ? 'open' : '') +
            '><summary>' +
            esc(label + ' · ' + (x ? P.caseStates[x.status] : '新增') + ' → ') +
            (y ? verifyStatus(y.status, P.caseStates[y.status]) : '用例移除') +
            '</summary>' +
            [x, y]
              .map((v, i) =>
                !v
                  ? ''
                  : line(
                      (i ? '候选' : '当前') + (v.step != null ? ' · 第 ' + v.step + ' 步' : ''),
                      [v.reason, v.expected !== undefined ? '预期 ' + v.expected + '，实际 ' + v.actual : '']
                        .filter(Boolean)
                        .join(' · ')
                    )
              )
              .join('') +
            '</details>'
          );
        })
        .join('')
    );
  }
  function route(a, result, label) {
    return (
      '<section>' +
      heading(label, verifyStatus(result.status, P.conclusions[result.status])) +
      note(result.reason) +
      (result.log || []).map((v, i) => line('第 ' + (i + 1) + ' 步', v.title)).join('') +
      (result.ledger?.resources || [])
        .map((r) => line(a.caption('items', r.id), '消耗 ' + r.spent + ' · 最少备款 ' + r.start))
        .join('') +
      (result.gaps || []).map((r) => note(r.reason || r.name || '资源不足')).join('') +
      '</section>'
    );
  }
  function compare(before, after, root, kind) {
    let stop;
    const cases = kind === 'cases';
    root.innerHTML =
      '<fieldset class="pg-trial-fields">' +
      (cases
        ? note('按每份设计中保存的方案和预期逐步重跑，列出新增、移除和结果变化。')
        : row(
            select('profile', '起点', [['', '默认起点'], ...pairs(after.d.growthProfiles)], ''),
            select('target', '取得目标', walkChoices(after, 'growthItems'), '')
          )) +
      btn('run', cases ? '运行全部用例' : '比较可达性', 'inspect', '', 'pg-primary') +
      '</fieldset><div data-result></div>';
    const output = root.querySelector('[data-result]');
    bind(root, {
      run: () => {
        try {
          const opt = cases
            ? {}
            : {
                profileId: root.querySelector('[name=profile]').value,
                goals: [root.querySelector('[name=target]').value]
              };
          if (!cases && !opt.goals[0]) throw Error('请先选择成长项');
          const job = P.trialPair(before, after, kind, opt);
          stop = showGrowthJob(
            root,
            job,
            (r) => (cases ? '已检查 ' + r.completed + ' / ' + r.total : '已探索 ' + r.visited + ' 个状态'),
            (r) => {
              output.innerHTML =
                (r.cancelled ? note('已取消，未完成的部分标为未验证。', 'pg-warning') : '') +
                (cases
                  ? results(before, after, r)
                  : '<div class="pg-verify-columns">' +
                    route(before, r.before, '当前') +
                    route(after, r.after, '候选') +
                    '</div>');
            }
          );
        } catch (err) {
          output.innerHTML = noteProblem(err);
        }
      }
    });
    return () => stop?.();
  }
  function walk(a, root) {
    let w,
      planId = '',
      error = '';
    const plans = [['', '自由选择途径'], ...pairs(a.d.growthPlans)];
    function show() {
      const path = w.planId ? a.steps(w.planId)[w.position] : null;
      root.innerHTML =
        select('plan', '候选走查方案', plans, planId) +
        (planId
          ? note(path ? '下一步 · ' + P.walkTitle(a, path) : '已走完方案')
          : row(
              select(
                'profile',
                '起点',
                [['', '默认起点'], ...pairs(a.d.growthProfiles)],
                w.initial.profileId || ''
              ),
              select(
                'path',
                '取得途径',
                walkChoices(a, 'growthPaths').filter(([id]) => a.growthPaths.get(id).purpose !== 'active'),
                ''
              )
            )) +
        '<div class="pg-row pg-wrap">' +
        btn(
          'take',
          planId ? '执行下一步' : '尝试取得',
          'play',
          '',
          'pg-primary',
          '',
          planId && !path ? 'disabled' : ''
        ) +
        btn('back', '退一步', 'back', '', '', '', !w.cursor ? 'disabled' : '') +
        btn('again', '重走', 'reset') +
        '</div>' +
        (error || w.error ? note(error || w.error, 'pg-warning') : '') +
        heading('已执行 ' + w.cursor + ' 步 · 仅影响候选走查') +
        w.log
          .slice(0, w.cursor)
          .reverse()
          .map((l) => line(l.title, l.events.map((r) => r.text).join(' · ') || '无后续变化'))
          .join('');
    }
    function start(profileId) {
      try {
        w = P.newWalk(a, { planId, profileId });
        error = '';
        show();
      } catch (err) {
        root.innerHTML = noteProblem(err) + select('plan', '候选走查方案', plans, planId);
      }
    }
    bind(
      root,
      {
        take: () => {
          const task = planId
            ? a.steps(planId)[w.position]
            : { kind: 'take', targetId: root.querySelector('[name=path]').value };
          const out = P.applyWalk(a, w, task, { plan: !!planId });
          error = out.ok ? '' : out.reason;
          show();
        },
        back: () => {
          P.walkTo(w, w.cursor - 1);
          error = '';
          show();
        },
        again: () => start(w.initial.profileId)
      },
      {
        plan: (id) => {
          planId = id;
          start();
        },
        profile: start
      }
    );
    start();
  }
  function openTrial(before, after, candidate) {
    const d = dialog('写入前验证', '', 'pg-verify pg-trial-review');
    const root = d.querySelector('.pg-content'),
      nav = document.createElement('div');
    nav.className = 'pg-verify-tabs';
    root.before(nav);
    let stop;
    function show(tab) {
      stop?.();
      stop = null;
      nav.innerHTML = Object.entries(tabs)
        .map(([k, v]) => btn('trialTab', v, '', k, 'pg-flat', '', 'aria-pressed="' + (tab === k) + '"'))
        .join('');
      root.innerHTML = '<div class="pg-verify-page"></div>';
      const view = root.firstElementChild;
      try {
        if (tab === 'report') checks(before, after, view, candidate?.growthReview);
        else if (tab === 'walk') walk(after, view);
        else stop = compare(before, after, view, tab);
      } catch (err) {
        view.innerHTML = noteProblem(err);
      }
    }
    bind(nav, { trialTab: show });
    d.addEventListener('close', () => stop?.());
    show('report');
  }
  P.openTrial = openTrial;
})();
