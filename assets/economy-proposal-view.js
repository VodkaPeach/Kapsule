'use strict';
(() => {
  const E = window.EC,
    S = E.studyUI,
    B = E.labUI,
    U = E.experimentUI,
    P = E.plots,
    { esc } = K;
  const { button, select, line, header, note, details, nav } = B;
  const { fmt, section, table, display } = U;
  const shown = (n) => (n === undefined ? '移除字段' : typeof n === 'object' ? JSON.stringify(n) : B.fmt(n));
  const change = { write: '修改', add: '新增', remove: '删除' };
  const same = (a, b) => window.WorkspaceIO.canonical(a) === window.WorkspaceIO.canonical(b);
  const external = (p) =>
    '<div class="ec-request-external">' +
    header('外部说明 · ' + p.source) +
    note(p.analysis || '未附分析。') +
    note('只作参考，以工作台本地试算为准。') +
    '</div>';
  function operation(v, p, op, i, selected) {
    const { k, id, action, field } = op;
    const on = selected.has(op.key),
      proposed = on ? selected.get(op.key).value : op.value;
    const name = action === 'add' ? op.value.name || id : S.objectName(v.sc.m, k, id);
    const title = change[action] + ' · ' + name + (field ? ' · ' + S.fieldName(field) : '');
    const from = op.current;
    const rate =
      Number.isFinite(from) && Number.isFinite(proposed) && from !== 0
        ? '（' + (proposed > from ? '+' : '') + U.percent((proposed - from) / Math.abs(from)) + '）'
        : '';
    const info =
      action === 'write'
        ? (from === undefined ? '未设置' : shown(from)) + ' → ' + shown(proposed) + rate
        : action === 'add'
          ? shown(proposed)
          : '删除后将检查依赖';
    const blocked = !op.permitted && on;
    const edit =
      action === 'write' && on && !blocked
        ? '<div class="ec-request-change"><input data-value aria-label="' +
          esc('调整 ' + title) +
          '" value="' +
          esc(typeof proposed === 'string' ? proposed : (JSON.stringify(proposed) ?? '')) +
          '">' +
          button('request-value', '修改', i, 'ec-link') +
          '</div>'
        : '';
    return (
      '<div class="ec-request-op' +
      (blocked ? ' ec-request-blocked' : '') +
      (on ? '' : ' ec-request-muted') +
      '">' +
      '<div class="ec-batch-line"><strong>' +
      esc(title) +
      '</strong>' +
      button('request-toggle', on ? '拒绝' : '选入', i, 'ec-link', 'aria-pressed="' + on + '"') +
      '</div>' +
      '<div class="ec-request-values">' +
      esc(info) +
      '</div>' +
      (blocked
        ? '<p class="ec-warn">' +
          esc(op.reason) +
          '</p>' +
          (!op.protected ? button('request-allow', '扩大权限并重查', i) : '')
        : edit) +
      '</div>'
    );
  }
  function diffCurve(left, right, id) {
    const a = left.m.ecCurves.get(id),
      b = right.m.ecCurves.get(id);
    if (!a || !b) return '';
    try {
      const prev = E.context(left).curve().series(id, 96).samples,
        after = E.context(right).curve().series(id, 96).samples;
      if (same(prev, after)) return '';
      if (a.unit !== b.unit || a.inputUnit !== b.inputUnit)
        return note(a.name + ' 的单位变化，请分别检查曲线。');
      const all = [...prev, ...after].filter((p) => Number.isFinite(p.y));
      if (!all.length) return note(a.name + ' 尚无可绘制的读数。');
      const [lo, hi] = P.extent(all, (p) => p.x),
        x = P.scale(lo, hi, 101, 610),
        axis = P.axis(...P.extent(all, (p) => p.y));
      const path = (arr, color) => {
        let out = '',
          points = [];
        const flush = () => {
          if (points.length) out += P.path(points, 'none', color);
          points = [];
        };
        for (const p of arr) {
          if (Number.isFinite(p.y)) points.push([x(p.x), axis.y(p.y)]);
          else flush();
        }
        flush();
        return out;
      };
      const body =
        axis.html +
        path(prev, 'var(--ink-secondary)') +
        path(after, 'var(--accent)') +
        P.text(101, 242, fmt(lo)) +
        P.text(610, 242, fmt(hi));
      return section(
        a.name + ' · 曲线对照',
        '',
        note('灰色为当前值，蓝色为候选值。' + (a.unit ? '单位 ' + a.unit : '')) +
          '<div class="ec-batch-plot">' +
          P.svg(a.name, body, 255) +
          '</div>'
      );
    } catch (e) {
      return note(a.name + ' · ' + e.message);
    }
  }
  function proposalDifferences(v, p) {
    if (!p.allowed) return '';
    const q = p.task;
    const sc = (s) => {
      const m = E.byId(s),
        study = m.ecStudies.get(q.studyId),
        batch = m.ecBatches.get(q.batchId),
        scenario = m.ecScenarios.get(batch?.scenarioId);
      return E.scene(s, scenario?.targetModelId, study?.planId ?? batch?.planId ?? scenario?.planId, true);
    };
    const before = sc(v.s),
      after = sc(p.candidate);
    const curves = (p.task.design.ecCurves || []).map((r) => diffCurve(before, after, r.id)).join('');
    return S.formulaTable(before, after, E.formulaDiff(before, after)) + curves;
  }
  const notices = (p, proof) => [
    ...(p.issues || []),
    ...(p.blocked || []).filter((a) => !p.operations?.some((op) => op.key === a.key)).map((a) => a.reason),
    ...(proof?.after.errors || []).map((a) => a.message)
  ];
  function report(st) {
    const { problem, proposal: p, proof } = st;
    if (!problem && !p) return '';
    const issue = problem ? [problem.message] : notices(p, proof);
    if (!issue.length && !p?.blocked.length && !p?.conflicts.some((a) => !a.value)) return '';
    return section(
      '需要处理 · ' + (issue.length + (p?.blocked.length || 0)),
      button('request-copy-errors', '复制错误报告', '', 'ec-link'),
      issue.slice(0, 16).map(note).join('') +
        (issue.length > 16 ? note('其余问题见错误报告。') : '') +
        (st.report ? S.textarea('errorReport', '结构化错误报告', st.report, 6, 'readonly') : ''),
      'ec-request-errors'
    );
  }
  const toggles = (scope, k = '') =>
    line(
      ['select', 'reject']
        .map((a) =>
          button(
            'request-group',
            (a === 'select' ? '选入' : '拒绝') + scope,
            k,
            'ec-link',
            'data-mode="' + a + '"'
          )
        )
        .join('')
    );
  function preview(v, st) {
    const { proposal: p } = st;
    if (!p) return report(st);
    const selected = new Map(p.chosen.map((a) => [a.key, a]));
    const groups = new Map(),
      page = st.page || 0,
      limit = 60;
    const visible = p.operations.slice(page * limit, (page + 1) * limit);
    for (const [j, op] of visible.entries()) {
      if (!groups.has(op.k)) groups.set(op.k, []);
      groups.get(op.k).push(operation(v, p, op, page * limit + j, selected));
    }
    const count = fmt(p.chosen.length) + ' / ' + fmt(p.operations.length);
    const blocked = p.blocked.length
      ? '<div class="ec-warn">' +
        fmt(p.blocked.length) +
        ' 项越界，试算前请核对权限。</div>' +
        line(button('request-reject-blocked', '拒绝所有越界项'))
      : '';
    const conflicts = p.conflicts
      .map(
        (a, i) =>
          '<div class="ec-request-rule">' +
          esc(a.label) +
          select(
            'requestDecision',
            '冲突处理',
            [
              ['', '请确认'],
              ['local', a.options[0]],
              ['remote', a.options[1]]
            ],
            a.value,
            'data-conflict="' + i + '"'
          ) +
          '</div>'
      )
      .join('');
    const go = p.allowed
      ? line(button('request-trial', st.proof ? '重新试算' : '本地试算', '', 'ec-primary'))
      : '';
    const pages = line(
      (page ? button('request-page', '上页', page - 1) : '') +
        (p.operations.length > (page + 1) * limit ? button('request-page', '下页', page + 1) : '')
    );
    return (
      '<div class="ec-request-preview">' +
      external(p) +
      header('选入变更 · ' + count, toggles('全部')) +
      blocked +
      (!p.operations.length ? note('没有相对任务原稿的改动。') : '') +
      [...groups]
        .map(([k, html]) => section(E.labels[k], toggles('本类', k), html.join(''), 'ec-request-category'))
        .join('') +
      pages +
      conflicts +
      report(st) +
      p.warnings.map(note).join('') +
      (!p.allowed && p.chosen.length && !p.issues.length && !p.blocked.length
        ? note('当前选择没有可应用的变化。')
        : '') +
      (st.proof && !st.needsTrial ? '' : proposalDifferences(v, p)) +
      go +
      '</div>'
    );
  }
  function verdict(st) {
    const { proof: p } = st;
    if (!p) return '';
    const { after: b, before: a } = p;
    const status = { ...U.statuses, measured: '已计算，未设置验证目标' }[p.status];
    const checks = [...b.goals, ...b.cases].map((g) => [
      esc(g.name),
      esc(g.value == null ? fmt(g.proof?.mean) : fmt(g.value, 6)),
      '<span data-status="' +
        g.status +
        '">' +
        esc(U.statuses[g.status] + (g.gap ? ' · 差 ' + fmt(g.gap, 6) : '')) +
        '</span>'
    ]);
    const readings = Object.keys({ ...a.metrics, ...b.metrics }).filter(
      (k) =>
        !same(a.metrics[k], b.metrics[k]) ||
        ['profit', 'balance', 'wallet', 'interrupted', 'minimum', 'risk'].includes(k)
    );
    const transitions = readings.map((k) => [
      esc(E.metrics[k]),
      display(k, a.metrics[k]?.mean),
      display(k, b.metrics[k]?.mean),
      E.rateMetrics.includes(k) && p.diffs[k] != null
        ? fmt(p.diffs[k] * 100, 4) + ' 个百分点'
        : display(k, p.diffs[k])
    ]);
    const distribution = readings
      .filter((k) => b.metrics[k]?.count)
      .map((k) => {
        const r = b.metrics[k];
        return [
          esc(E.metrics[k]),
          fmt(r.count),
          display(k, r.p10),
          display(k, r.p50),
          display(k, r.p90),
          r.lower == null ? '—' : display(k, r.lower) + ' ~ ' + display(k, r.upper)
        ];
      });
    const stale = st.needsTrial || !st.proposal?.allowed;
    const held = ['unverified', 'failed'].includes(p.status);
    const apply = st.applied
      ? note('已采纳。可在工程中撤销本次修改。')
      : stale
        ? ''
        : line(
            (held ? B.check('acknowledge', '已核对未通过项，仅保留可编辑草稿', false) : '') +
              button('request-apply', held ? '保留草稿' : '采纳选中项', '', 'ec-primary')
          );
    return (
      '<section class="ec-request-verdict" data-status="' +
      p.status +
      '">' +
      header('本地试算 · ' + status, button('request-next', '发起下一轮', '', 'ec-link')) +
      note(
        new Date(p.at).toLocaleString('zh-CN') +
          ' · ' +
          p.source +
          ' · 样本 ' +
          b.summary.valid +
          ' / ' +
          b.summary.total +
          ' · ' +
          b.summary.rounds +
          ' 局'
      ) +
      (transitions.length ? table(['指标', '当前均值', '候选均值', '差额'], transitions) : '') +
      (checks.length ? table(['验证目标', '候选读数', '结果'], checks) : '') +
      b.errors
        .slice(0, 12)
        .map((a) => note(a.message))
        .join('') +
      (distribution.length
        ? details('候选分布和区间', table(['指标', '有效', 'P10', 'P50', 'P90', '95% 区间'], distribution))
        : '') +
      (p.first ? S.firstChange(p, 'request-replay') : '') +
      (p.formulas.length ? S.formulaTable(st.sceneBefore, st.sceneAfter, p.formulas) : '') +
      (p.inputs.length ? note('这次已按本地新值重算 · ' + p.inputs.map((x) => x.name).join('、')) : '') +
      apply +
      line(button('request-copy-proof', '复制试算摘要') + button('request-results', '下载试算摘要')) +
      '</section>'
    );
  }
  Object.assign(S, { proposalView: preview, verdict });
})();
