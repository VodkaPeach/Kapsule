'use strict';
(() => {
  const L = window.LD,
    { esc, $ } = K;
  const { hook, btn, ib, note, field, primary, select, fmt, form } = L;
  const badge = (status, label) =>
    '<span class="ld-result-state" data-state="' + esc(status) + '">' + esc(label) + '</span>';
  const seedText = (seed) => (String(seed) === '' ? '沿用生成器' : String(seed));
  function installChecks(e) {
    const { ui, actions, changes } = e;
    const dock = e.docks.checks;
    dock.height = 285;
    const review = (a) => e.sc.d.reviews.find((r) => L.reviewId(r) === a.id);
    const state = (a) => {
      const r = review(a);
      if (!r) return 'new';
      return r.evidence === a.detail && r.name === a.message ? r.decision : 'changed';
    };
    const filter = () => (ui.issueFilter ??= { severity: '', category: '', state: 'active' });
    const options = () => (ui.checkOptions ??= {});
    const pick = (k, label, set, v) =>
      select(k, label, L.optional(Object.entries(set), label), v || '', '', true);
    e.checkReport = () => {
      const a = options();
      if (!e.players().some((p) => p.id === a.playerId)) delete a.playerId;
      return L.levelChecks(e.sc, a);
    };
    e.reportTitle = (a) => {
      const untested = a.issues.filter((x) => state(x) === 'new' || state(x) === 'changed').length;
      const space = a.issues.some((x) => x.category === 'space') ? '' : ' · 空间未发现问题';
      return (
        e.sc.level.name +
        ' · ' +
        e.sc.floors.length +
        ' 层' +
        (a.issues.length ? ' · ' + untested + ' 项待处理' + space : '')
      );
    };
    e.reportTools = (a) => {
      const f = filter(),
        o = options();
      return (
        btn('path', '寻路', 'search') +
        btn('cases', '验证用例', 'cases') +
        btn('reports', '走查报告', 'report') +
        (e.analysisTask?.(a) || '') +
        '</div><div class="ld-toolbar">' +
        pick('issueSeverity', '全部级别', L.severities, f.severity) +
        pick('issueCategory', '全部类别', L.checkCategories, f.category) +
        pick(
          'issueState',
          '全部状态',
          { active: '未忽略', new: '待处理', confirm: '已确认', ignore: '已忽略', changed: '依据已变' },
          f.state
        ) +
        btn('checkOptions', '检查条件', 'sliders') +
        note(
          (e.players().find((m) => m.id === o.playerId)?.name || '方案默认模型') +
            ' · ' +
            (o.seed != null ? '种子 ' + o.seed : '沿用生成器') +
            (o.cases === false ? ' · 未跑用例' : ' · 用例按各自配置')
        )
      );
    };
    e.filterIssues = (issues) => {
      const f = filter();
      if (ui.report.single) return issues;
      return issues.filter(
        (a) =>
          (!f.severity || f.severity === a.severity) &&
          (!f.category || f.category === a.category) &&
          (!f.state || (f.state === 'active' ? state(a) !== 'ignore' : state(a) === f.state))
      );
    };
    e.issueBadge = (a) =>
      badge(a.severity, L.severities[a.severity]) +
      '<span class="ld-check-detail">' +
      esc(L.checkCategories[a.category] + ' · ' + (L.checkBases[a.basis] || '已确认')) +
      '</span>';
    e.issueActions = (a, i) => {
      const r = review(a);
      const label = { confirm: '已确认', ignore: '已忽略', new: '处理', changed: '依据已变' }[state(a)];
      return (
        (a.triggerId ? btn('trigger', '编辑事件', 'sliders', a.triggerId) : '') +
        (a.caseId
          ? btn('openCase', '查看用例', 'cases', a.caseId)
          : a.journeyId
            ? btn('journey', '编辑方案', 'route', a.journeyId)
            : '') +
        (a.passageId ? btn('passage', '编辑通路', 'link', a.passageId) : '') +
        (a.parts ? btn('reviewIssue', label, 'check', i, '', r?.notes || '') : '')
      );
    };
    for (const [key, k] of [
      ['issueSeverity', 'severity'],
      ['issueCategory', 'category'],
      ['issueState', 'state']
    ])
      changes[key] = (v) => {
        filter()[k] = v;
        e.renderDock();
      };
    actions.checkOptions = () => {
      const o = options();
      form(
        '检查条件',
        select('model', '玩家模型', L.optional(L.pairs(e.players()), '沿用方案默认模型'), o.playerId || '') +
          field('seed', '方案和生成器种子（留空沿用原值）', o.seed ?? '') +
          L.check('cases', '同时执行本关的验证用例', o.cases !== false) +
          note('位置和通路按本关全部空间层检查。生成器最多试前三波。用例沿用各自的玩家模型、初始条件和种子。'),
        (r) => {
          ui.checkOptions = {
            playerId: r.model || undefined,
            seed: r.seed.trim() || undefined,
            cases: !!r.cases
          };
          actions.checkNow();
        },
        '重新检查'
      );
    };
    let reviewing = false;
    dock.stale = () => {
      if (reviewing) {
        ui.report.sc = e.sc;
        return false;
      }
      return ui.report?.sc !== e.sc;
    };
    actions.reviewIssue = (i) => {
      const a = ui.report.issues[i],
        r = review(a);
      const choices = [
        ['confirm', '确认问题'],
        ['ignore', '忽略此项']
      ];
      if (r) choices.push(['reset', '恢复待处理']);
      form(
        a.message,
        note(a.detail) +
          select('decision', '处理方式', choices, r?.decision || 'confirm') +
          field('reason', '处理说明', r?.notes || '') +
          note('只记录这项判断。重新检查时结论或依据改变，会再次提示。'),
        (values) => {
          reviewing = true;
          try {
            e.edit(
              (d) => {
                if (r) d.reviews = d.reviews.filter((a) => a.id !== r.id);
                if (values.decision !== 'reset')
                  d.reviews.push(L.reviewFor(a, values.decision, values.reason.trim(), r?.id));
              },
              values.decision === 'ignore' ? '已忽略，可在「全部状态」中查看' : '已记录处理结果',
              false
            );
          } finally {
            reviewing = false;
          }
        },
        '保存处理'
      );
    };
  }
  const resultText = (v) =>
    v == null
      ? '未配置'
      : typeof v === 'boolean'
        ? v
          ? '是'
          : '否'
        : typeof v === 'number'
          ? fmt(v, 2)
          : String(v);
  function assertionText(check, sc) {
    const { expect: a, value, wanted, cmp } = check;
    const unit = ['exposure', 'multi', 'time', 'safe'].includes(a.type)
      ? ' 秒'
      : a.type === 'distance'
        ? ' 米'
        : '';
    const k = L.expectationRefs[a.type],
      object = k && (k === 'items' ? sc.items.get(a.ref) : sc.d[k].find((r) => r.id === a.ref));
    const label =
      L.expectations[a.type] +
      (a.key ? ' · ' + a.key : object ? ' · ' + (object.title || object.name || sc.name(object)) : '');
    if (a.type === 'manual') return label;
    if (a.type === 'goal') return (value ? '已达成' : '未达成') + '「' + a.key + '」';
    if (a.type === 'exit') return value == null ? '未配置撤离' : value ? '已撤离' : '未撤离';
    if (a.type === 'complete') return value ? '已完成步骤' : '步骤未完成';
    const simple = a.type === 'resource' ? a.key : label;
    return (
      simple +
      ' ' +
      resultText(value) +
      (value != null ? unit : '') +
      '（' +
      L.comparisons[cmp] +
      ' ' +
      resultText(wanted) +
      unit +
      '）'
    );
  }
  function installCases(e) {
    const { ui, actions } = e;
    const active = () => ui.dock === 'cases';
    const list = () => e.sc.d.cases.filter((a) => a.levelId === ui.levelId);
    const find = (id) => list().find((a) => a.id === id);
    const results = () => (ui.caseResults ??= new Map());
    let job;
    function cancel() {
      if (!job) return;
      job.cancelled = true;
      job = null;
      if (active()) {
        ui.caseStatus = '执行已取消。只保留已完成的结果。';
        e.renderDock();
      }
    }
    async function execute(rows, seed) {
      const tests = rows.filter((a) => a.enabled !== false);
      if (!tests.length) return e.toast('没有可运行的用例');
      if (tests.length === 1) ui.caseId = tests[0].id;
      const current = (job = { source: e.sc });
      const alive = () => active() && job === current && current.source === e.sc && !current.cancelled;
      ui.caseStatus = '';
      for (const test of tests) results().delete(test.id);
      e.renderDock();
      $('#ld-bottom .ld-dock-content').scrollTop = 0;
      try {
        const output = await L.chunks(
          L.runCases(e.sc.s, tests, {
            seeds: seed === undefined ? null : [seed],
            onResult: (row) => {
              if (!results().has(row.caseId)) results().set(row.caseId, { sc: e.sc, rows: [] });
              results().get(row.caseId).rows.push(row);
            }
          }),
          (v) => {
            const el = $('#ld-bottom [role=status]');
            if (el) el.textContent = v.step + ' · ' + v.count + ' / ' + v.size;
          },
          alive
        );
        if (alive()) {
          const stats = Object.entries(L.caseStatuses)
            .map(([k, title]) => [title, output.filter((a) => a.status === k).length])
            .filter(([, n]) => n);
          ui.caseStatus = stats.map(([title, n]) => title + ' ' + n).join(' · ') + '。仅覆盖本次执行的配置。';
        }
      } catch (err) {
        if (alive()) ui.caseStatus = err.message;
      }
      if (job === current) {
        job = null;
        if (active()) e.renderDock();
      }
    }
    function result(a, r, index, stale) {
      const checks = r.checks.map((t) => assertionText(t, e.sc));
      const notes = [r.reason, ...checks].filter(Boolean).join('，');
      return (
        '<div class="ld-case-line">' +
        badge(stale ? 'stale' : r.status, (stale ? '上次' : '') + L.caseStatuses[r.status]) +
        '<span class="ld-numbers">种子 ' +
        esc(seedText(r.seed)) +
        '</span>' +
        note(notes) +
        (r.run ? btn('caseReport', '查看报告', 'report', index, '', '', 'data-case="' + esc(a.id) + '"') : '') +
        (a.seeds.length > 1 && a.enabled !== false && !stale && !job
          ? ib('caseSeed', 'reset', '只跑此种子', index, '', 'data-case="' + esc(a.id) + '"')
          : '') +
        '</div>'
      );
    }
    function html() {
      const tests = list(),
        ready = tests.filter((a) => a.enabled !== false).length;
      const head = job
        ? btn('cancelCases', '取消执行', 'close') + '<span role="status">正在执行…</span>'
        : (ready ? primary('runCases', '执行全部', 'play') : '') +
          btn('newCase', '新建用例', 'add') +
          btn('reports', '走查报告', 'report') +
          btn('trips', '路线与模型', 'list') +
          (e.caseTask?.() || '');
      const pending = '按当前设计重跑。文字条件、分支和人工步骤需要确认，未执行的种子不计为通过。';
      const selected = tests.find((a) => a.id === ui.caseId);
      const sorted = selected ? [selected, ...tests.filter((a) => a !== selected)] : tests;
      return (
        '<div class="ld-toolbar">' +
        head +
        '</div>' +
        note(ui.caseStatus || pending) +
        (!tests.length ? note('从走查报告转成用例，或选择一个玩家模型和路线方案新建。') : '') +
        sorted
          .map((a) => {
            const model = e.players().find((b) => b.id === a.playerId),
              plan = e.journeys().find((b) => b.id === a.journeyId),
              saved = results().get(a.id);
            return (
              '<section class="ld-case-block"><header><strong class="ld-validation-name">' +
              esc(a.name) +
              '</strong>' +
              (a.enabled === false
                ? note('已停用')
                : btn('runCase', saved ? '重新执行' : '执行', 'play', a.id, '', '', job ? 'disabled' : '')) +
              btn('editCase', '编辑', 'sliders', a.id) +
              ib('duplicateCase', 'copy', '复制用例', a.id) +
              ib('removeCase', 'remove', '移除用例', a.id, 'danger') +
              '</header>' +
              note(
                [
                  model?.name || '待指定模型',
                  a.commands?.length ? '录制操作 ' + a.commands.length + ' 次' : plan?.name || '待修复方案',
                  a.expects.length + ' 项预期',
                  '种子 ' + a.seeds.map(seedText).join('、'),
                  a.missing?.join('、')
                ]
                  .filter(Boolean)
                  .join(' · ')
              ) +
              (saved?.rows.map((r, i) => result(a, r, i, saved.sc !== e.sc)).join('') || '') +
              '</section>'
            );
          })
          .join('')
      );
    }
    e.docks.cases = {
      name: '用例',
      icon: 'cases',
      height: 315,
      html,
      leave: cancel,
      stale: () => !!job && job.source !== e.sc
    };
    e.quickActions.cases = { label: '验证用例', icon: 'cases' };
    const selected = (index, b) => results().get(b.dataset.case)?.rows[+index];
    Object.assign(actions, {
      cases: () => e.openDock('cases'),
      openCase: (id) => {
        ui.caseId = id;
        e.openDock('cases');
      },
      editBeats: (id) =>
        L.editBeats(
          e,
          e.journeys().find((a) => a.id === id)
        ),
      newCase: () => L.editCase(e),
      editCase: (id) => L.editCase(e, find(id)),
      duplicateCase: (id) => L.editCase(e, null, { ...find(id), id: L.id(), name: find(id).name + ' 副本' }),
      removeCase: (id) => {
        if (!confirm('移除用例「' + find(id).name + '」？已保存的走查记录会保留。')) return;
        results().delete(id);
        e.edit((d) => L.clean(d, { cases: new Set([id]) }), '已移除用例');
      },
      runCases: () => execute(list()),
      cancelCases: cancel,
      runCase: (id) => execute([find(id)]),
      caseSeed: (i, b) => execute([find(b.dataset.case)], selected(i, b).seed),
      caseReport: (i, b) => {
        const row = selected(i, b);
        for (const test of list())
          for (const r of results().get(test.id)?.rows || []) if (r.run) e.rememberRun(r.run);
        if (row?.run) e.openRun(row.run);
      }
    });
    hook(e, 'afterSync', () => {
      delete ui.caseStatus;
    });
  }
  L.modules.push(installChecks, installCases);
  Object.assign(L, { resultText, seedText, assertionText });
})();
