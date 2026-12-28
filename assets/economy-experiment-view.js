'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    R = E.records,
    T = E.tasks,
    U = E.experimentUI,
    V = E.replay,
    { esc } = K;
  const { button, line, header, select, submit, note, details, nav } = B;
  const { fmt, percent, display, statuses, testText } = U;
  const mainButton = (b) => button('batch-start', '运行 ' + fmt(b.runs) + ' 次', b.id, 'ec-primary');
  const sample = () => button('batch-example', '经营风险示例');
  const row = (action, r, chosen) =>
    button(action, r.name, r.id, 'ec-row' + (chosen ? ' ec-lab-current' : ''));
  const section = (title, tools, html, cls = '') =>
    '<section class="' + cls + '">' + header(title, tools) + html + '</section>';
  const facts = (list) =>
    '<div class="ec-batch-facts">' +
    list.map(([k, val, extra]) => V.metric(k, val, extra || '')).join('') +
    '</div>';
  const empty = () =>
    '<div class="ec-lab-empty"><h2>比较多次独立经营</h2>' +
    note('选择推演方案，重复经营并检查中途耗尽、亏损和撤离情况。') +
    line(sample() + button('batch-new', '新建独立实验')) +
    '</div>';
  const edit = (b) => button('batch-edit', '编辑', b.id, 'ec-link');
  const size = (n) => R.format(n || 0);
  const time = (n) => (n >= 60 ? fmt(n / 60, 1) + ' 分钟' : fmt(n, 1) + ' 秒');
  const caseRow = (test, verdict) =>
    '<div class="ec-batch-case"><div>' +
    button('batch-case', test.name, test.id, 'ec-link') +
    '<p>' +
    esc(E.caseKinds[test.kind] + ' · ' + testText(test)) +
    '</p></div>' +
    (verdict
      ? '<span class="ec-batch-verdict" data-status="' +
        verdict.status +
        '">' +
        statuses[verdict.status] +
        '</span>'
      : '') +
    button('batch-test', '验证', test.id) +
    '</div>';
  function setup(v, b, tests) {
    if (!b) return empty();
    const q = v.sc.m.ecScenarios.get(b.scenarioId),
      limit = b.rounds ?? q.rounds ?? 1,
      est = E.batchPreview(v.s, b);
    const strategy = v.sc.m.ecStrategies.get(b.strategyId ?? q.strategyId),
      plan = v.sc.m.ecPlans.get(b.planId ?? q.planId);
    const stock = v.sc.m.ecStocks.get(b.stockId),
      model = v.sc.m.ecModels.get(q.targetModelId);
    const scope = (b.accountIds?.length ? b.accountIds : [model.walletId])
      .map((id) => v.sc.m.ecStocks.get(id)?.name)
      .filter(Boolean)
      .join('、');
    const warnings = est.warnings.map((text) => '<p class="ec-warn">' + esc(text) + '</p>').join('');
    return (
      section(
        b.name,
        edit(b) + button('batch-copy', '复制', b.id, 'ec-link'),
        '<div class="ec-batch-math"><span>' +
          fmt(b.runs) +
          ' 次独立实验</span><span>×</span><span>每次最多 ' +
          fmt(limit) +
          ' 局</span><strong>最多 ' +
          fmt(est.maxRounds) +
          ' 局</strong></div>' +
          '<dl class="ec-batch-spec">' +
          [
            ['推演方案', nav('ecScenarios', q.id, q.name)],
            ['玩家策略', strategy ? nav('ecStrategies', strategy.id, strategy.name) : '沿用模型操作'],
            ['数值方案', plan ? nav('ecPlans', plan.id, plan.name) : '当前设计'],
            ['随机种子', esc(b.seed ?? q.seed ?? model.seed ?? '1')],
            ['观察库存', esc(stock?.name || '未指定')],
            ['收支范围', esc(scope || '未指定')],
            ['保留流水', E.recordModes[b.store || 'typical']],
            ['预估用量', '约 ' + time(est.millis / 1000) + ' · ' + size(est.bytes)]
          ]
            .map(([k, html]) => '<div><dt>' + k + '</dt><dd>' + html + '</dd></div>')
            .join('') +
          '</dl>' +
          warnings +
          (b.notes ? note(b.notes) : '') +
          line(mainButton(b) + button('batch-new', '新建独立实验')),
        'ec-batch-setup'
      ) +
      section(
        '验证用例 · ' + tests.length,
        button('batch-add-case', '添加用例', '', 'ec-link'),
        tests.map((t) => caseRow(t)).join('') || note('为余额、撤离或经营中止率设定目标。')
      ) +
      note(
        '每次独立实验都从相同的设计初值开始。执行中仍可编辑，当前任务沿用启动时的设计。估算按规则数量计算。'
      )
    );
  }
  const taskActions = (m, compact = false, scope = 'batch') => {
    const busy = ['running', 'queued'].includes(m.state);
    const continuing = ['paused', 'interrupted', 'budget', 'failed'].includes(m.state);
    const cmd = (k, title) => button(scope + '-command', title, m.id, '', 'data-command="' + k + '"');
    return line(
      (m.done && (m.engine !== 'comparisons' || m.done === m.total)
        ? button(scope + '-result', busy ? '查看已有结果' : '查看结果', m.id, 'ec-primary')
        : '') +
        (busy ? cmd('pause', '暂停') : '') +
        (continuing ? cmd('resume', m.state === 'budget' ? '增加一份预算并继续' : '继续') : '') +
        (busy || continuing ? cmd('cancel', '取消任务') : '') +
        (compact || busy
          ? ''
          : cmd('pin', m.pinned ? '取消保留' : '保留') +
            cmd('archive', '下载归档') +
            cmd('rerun', '按原条件重跑') +
            cmd('delete', '删除'))
    );
  };
  function task(m, current, scope = 'batch') {
    const unit = m.engine === 'studies' ? ' 组' : m.engine === 'comparisons' ? ' 对' : ' 次';
    const complete = m.state === 'done';
    return (
      '<article class="ec-batch-task' +
      (current ? ' ec-batch-selected' : '') +
      '" data-task="' +
      esc(m.id) +
      '" data-task-state="' +
      m.state +
      '">' +
      '<div class="ec-batch-line"><strong>' +
      esc(m.name) +
      (m.pinned ? ' · 已保留' : '') +
      '</strong><span>' +
      T.status[m.state] +
      '</span></div>' +
      (complete ? '' : '<progress max="' + m.total + '" value="' + m.done + '"></progress>') +
      '<div class="ec-batch-line"><span>' +
      fmt(m.done) +
      ' / ' +
      fmt(m.total) +
      unit +
      ' · ' +
      fmt(m.totals.rounds) +
      ' 局 · 有效 ' +
      fmt(m.totals.valid) +
      unit +
      '</span><span>' +
      time(m.ms / 1000) +
      ' · ' +
      size(m.bytes) +
      '</span></div>' +
      note(
        new Date(m.created).toLocaleString('zh-CN') +
          (m.method === 'worker' ? ' · 后台线程' : m.method ? ' · 分段计算' : '') +
          (m.kept ? ' · ' + m.kept + ' 份流水' : '') +
          (!['running', 'queued'].includes(m.state) ? ' · 预计归档 ' + size(m.bytes) : '')
      ) +
      (m.reason ? '<div class="ec-warn">' + esc(m.reason) + '</div>' : '') +
      taskActions(m, false, scope) +
      '</article>'
    );
  }
  function history(st) {
    const a = st.history;
    return (
      header('本机任务 · ' + (a?.length || 0), button('batch-refresh', '刷新', '', 'ec-link')) +
      (st.error
        ? note(st.error)
        : !a
          ? note('正在读取记录…')
          : !a.length
            ? note('还没有推演任务。') + line(button('batch-tab', '设置独立实验', 'setup'))
            : note(
                '本机共占用约 ' +
                  size(a.reduce((t, m) => t + m.bytes, 0)) +
                  '。关闭页面会中断计算，重开后可从已完成的实验继续。'
              ) + a.map((m) => task(m, m.id === st.current)).join(''))
    );
  }
  const hint = (st) =>
    '<p class="ec-batch-history">' +
    esc(st.archive.meta.name) +
    ' · ' +
    esc(new Date(st.archive.meta.created).toLocaleString('zh-CN')) +
    (st.old ? ' · 使用启动时的旧设计' : '') +
    (st.archive.jointWarning ? ' · ' + esc(st.archive.jointWarning) : '') +
    (st.archive.meta.done < st.archive.meta.total ? ' · 已保存的部分结果' : '') +
    '</p>';
  const overview = (a, summary) => {
    const interrupted = E.estimate(a.rows, 'interrupted'),
      stops = summary.stops;
    const incomplete = summary.incomplete;
    return (
      facts([
        ['有效实验', fmt(summary.valid) + ' / ' + fmt(summary.total)],
        ['实际局数', fmt(summary.rounds)],
        ['经营中止率', percent(interrupted.mean)],
        ['确认死局率', percent(summary.risk.mean)]
      ]) +
      note(
        '经营中止率按每次独立实验计。95% 置信区间 ' +
          percent(interrupted.lower) +
          ' 至 ' +
          percent(interrupted.upper) +
          '。' +
          (incomplete ? fmt(incomplete) + ' 次未完成按样本单列。' : '')
      ) +
      '<div class="ec-batch-stops">' +
      Object.entries(stops)
        .map(([kind, n]) => button('batch-stop', (E.statusNames[kind] || kind) + ' ' + n, kind, 'ec-link'))
        .join('') +
      '</div>'
    );
  };
  function report(st) {
    const a = st.archive,
      summary = E.experimentSummary(a.rows);
    return (
      '<div class="ec-batch-report">' + hint(st) + overview(a, summary) + (U.chart?.(st) || '') + '</div>'
    );
  }
  Object.assign(U, {
    section,
    empty,
    setup,
    mainButton,
    row,
    caseRow,
    facts,
    hint,
    history,
    task,
    sample,
    edit,
    report,
    taskActions
  });
})();
