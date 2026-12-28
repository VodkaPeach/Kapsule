'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    S = E.studyUI,
    U = E.experimentUI,
    P = E.plots,
    { esc } = K;
  const { button, header, line, note, select, submit, number, duo, details, field } = B;
  const { display, fmt, table, section, facts } = U;
  const priority = [
    'profit',
    'balance',
    'wallet',
    'exitRate',
    'interrupted',
    'risk',
    'income',
    'expense',
    'minimum',
    'assets',
    'rounds',
    'seconds'
  ];
  const perPage = 40;
  const outcome = {
    found: '符合全部约束',
    infeasible: '已遍历全部组合，无解',
    partial: '有限搜索尚未找到解',
    unverified: '有组合未验证，尚不能排除有解'
  };
  const status = (a) => (a.excluded ? '条件排除' : !a.valid ? '未验证' : a.feasible ? '达标' : '未达标');
  const metrics = (st) => [
    ...priority.filter((k) => st.summary.best?.metrics?.[k] != null).map((k) => [k, E.metrics[k]]),
    ...st.ctx.goals.map((g) => ['goal:' + g.id, g.name])
  ];
  function resultValue(st, value, metric = st.metric) {
    const { ctx } = st;
    if (!metric.startsWith('goal:')) return display(metric, value, S.metricUnit(ctx, metric));
    const g = ctx.goals.find((a) => a.id === metric.slice(5));
    if (g.metric) return display(g.metric, value, S.metricUnit(ctx, g.metric));
    return S.axisText(ctx.sc.entry('def:' + g.definitionId), value);
  }
  const summaryText = (ctx, r) =>
    ctx.axes.map((a, i) => a.name + ' ' + S.axisText(a, r.values[i])).join(' · ');
  const choose = (row, caption, cls = 'ec-link') => button('study-pick-row', caption, row.sample, cls);
  function controls(st) {
    const { ctx, archive, filters } = st;
    const vars = ctx.axes.map((a, i) => [String(i), a.name]);
    const fixes = ctx.axes
      .map((a, i) => {
        const list = [...new Set(archive.rows.map((r) => r.values[i]))].sort((a, b) => a - b);
        if (list.length < 2) return '';
        const label = '固定' + a.name;
        return list.length <= 120
          ? select(
              'studyFixed',
              label,
              [['', a.name + ' · 全部'], ...list.map((n) => [String(n), a.name + ' ' + S.axisText(a, n)])],
              String(filters.values[i] ?? ''),
              'data-axis="' + i + '"'
            )
          : B.input(
              'studyFixed',
              label,
              filters.values[i] ?? '',
              'type="number" step="any" data-axis="' + i + '"'
            );
      })
      .join('');
    return (
      line(
        select('studyMetric', '对照指标', metrics(st), st.metric) +
          select(
            'studyState',
            '约束筛选',
            { any: '全部组合', met: '仅达标', missed: '未达标', valid: '有效组合', invalid: '排除或未验证' },
            filters.state
          ) +
          button('study-clear', '清除筛选', '', 'ec-link')
      ) +
      (fixes ? line(fixes) : '') +
      details(
        '按指标范围筛选',
        submit(
          'studyBounds',
          duo(number('low', '最低', filters.low), number('high', '最高', filters.high)),
          '筛选',
          false
        ),
        filters.low != null || filters.high != null
      ) +
      (vars.length > 1
        ? line(
            '横轴' +
              select('studyX', '横轴参数', vars, String(st.x)) +
              '纵轴' +
              select('studyY', '热力图纵轴', vars, String(st.y))
          )
        : '')
    );
  }
  function matrix(st, rows) {
    const { x, y, metric, ctx } = st;
    if (ctx.axes.length < 2) return '';
    const { xs, ys, cells } = E.studyMatrix(ctx, rows, { x, y, metric });
    if (!cells.length) return '';
    const [lo, hi] = P.extent(cells, (a) => a.value);
    const byId = new Map(cells.map((a) => [E.token(a.x, a.y), a]));
    const label = (a, axis) =>
      a.low === a.high ? S.axisText(axis, a.low) : fmt(a.low, 4) + '–' + S.axisText(axis, a.high);
    const heading = ctx.axes[y].name + ' ↓ / ' + ctx.axes[x].name + ' →';
    const row = (ay, j) =>
      '<tr><th scope="row">' +
      esc(label(ay, ctx.axes[y])) +
      '</th>' +
      xs
        .map((ax, i) => {
          const a = byId.get(E.token(i, j));
          if (!a) return '<td>—</td>';
          const color = lo === hi ? 0.5 : (a.value - lo) / (hi - lo);
          const value = resultValue(st, a.value);
          const hint =
            label(ax, ctx.axes[x]) +
            ' × ' +
            label(ay, ctx.axes[y]) +
            ' · 均值 ' +
            value +
            ' · 达标 ' +
            a.passing +
            ' / ' +
            a.count +
            '，查看第 ' +
            a.sample +
            ' 组';
          return (
            '<td style="--ec-heat:' +
            Math.round(6 + color * 29) +
            '%">' +
            button(
              'study-pick-row',
              value,
              a.sample,
              '',
              'title="' + esc(hint) + '" aria-label="' + esc(hint) + '"'
            ) +
            '</td>'
          );
        })
        .join('') +
      '</tr>';
    return section(
      '热力图',
      '',
      '<div class="ec-batch-table ec-study-matrix"><table><thead><tr><th>' +
        esc(heading) +
        '</th>' +
        xs.map((a) => '<th scope="col">' + esc(label(a, ctx.axes[x])) + '</th>').join('') +
        '</tr></thead><tbody>' +
        ys.map(row).join('') +
        '</tbody></table></div>' +
        note('颜色越深，格内均值越高。选择格子查看首个组合，各参数可单独固定。')
    );
  }
  function sensitivity(st, rows) {
    const { ctx, x, metric } = st;
    const { points, pairs, slope, meanChange } = E.sensitivity(ctx, rows, { axis: x, metric });
    if (!points.length) return '';
    const a = ctx.axes[x],
      lo = points[0].x,
      hi = points.at(-1).x;
    const fx = P.scale(lo, hi, 101, 611);
    const goal = metric.startsWith('goal:')
      ? ctx.goals.find((g) => g.id === metric.slice(5))
      : ctx.goals.find((g) => g.metric === metric && (!g.measure || g.measure === 'mean'));
    const rate = E.rateMetrics.includes(goal?.metric || metric);
    const axis = P.axis(...P.extent(points, (p) => p.y), rate ? (v) => U.percent(v, 1) : undefined);
    const chosen = points.filter(
      (p, i) => i % Math.ceil(points.length / 350) === 0 || i === points.length - 1
    );
    let body = axis.html + P.path(chosen.map((p) => fx(p.x) + ',' + axis.y(p.y)));
    if (goal?.target != null && axis.y(goal.target) >= 20 && axis.y(goal.target) <= 220) {
      const y = axis.y(goal.target);
      body +=
        '<line x1="101" y1="' +
        y +
        '" x2="611" y2="' +
        y +
        '" stroke="var(--ec-c2)" stroke-dasharray="5 4"/>' +
        P.text(
          112,
          y - 5,
          '目标 ' + (rate ? U.percent(goal.target) : fmt(goal.target)),
          'start',
          'var(--ec-c2)'
        );
    }
    const interval = Math.max(1, Math.ceil(chosen.length / 9));
    let last = -Infinity;
    for (const [i, p] of chosen.entries()) {
      const tx = fx(p.x),
        ty = axis.y(p.y);
      if ((i % interval === 0 || i === chosen.length - 1) && tx - last > 55) {
        body += P.text(tx, 243, fmt(p.x, 4));
        last = tx;
      }
      const label = S.axisText(a, p.x) + ' · 均值 ' + resultValue(st, p.y) + ' · ' + p.count + ' 组';
      body +=
        '<g data-lab="study-pick-row" data-id="' +
        p.sample +
        '" role="button" tabindex="0" aria-label="' +
        esc(label) +
        '"><title>' +
        esc(label) +
        '</title><circle fill="var(--accent)" cx="' +
        tx +
        '" cy="' +
        ty +
        '" r="' +
        (chosen.length > 48 ? 2 : 4) +
        '"/></g>';
    }
    const delta = (value) => (rate ? fmt(value * 100, 4) + ' 个百分点' : resultValue(st, value));
    const title =
      a.name + (a.unit ? '（' + a.unit + '）' : '') + ' 与 ' + metrics(st).find((q) => q[0] === metric)?.[1];
    return section(
      '敏感性 · ' + title,
      '',
      '<div class="ec-batch-plot" data-plot="numeric">' +
        P.svg(title, body, 255) +
        '</div>' +
        (pairs
          ? note(
              '其他参数相同的 ' +
                fmt(pairs) +
                ' 组对照中，从最低档调到最高档，指标平均变化 ' +
                delta(meanChange) +
                '。每增加 1 单位平均变化 ' +
                delta(slope) +
                '。'
            )
          : note('缺少仅改变这一项的配对样本。')) +
        note(
          '曲线按各档的平均读数绘制，只说明关联。' +
            (points.length > chosen.length ? '已抽取 ' + chosen.length + ' 个点显示。' : '')
        ),
      'ec-study-sensitivity'
    );
  }
  function results(st) {
    const { ctx, archive, summary: r, metric } = st,
      best = r.best;
    const rows = E.studyRows(ctx, archive.rows, { ...st.filters, metric }).sort(E.rankCandidates);
    st.page = Math.max(0, Math.min(st.page, Math.ceil(rows.length / perPage) - 1));
    const page = rows.slice(st.page * perPage, (st.page + 1) * perPage);
    const missing = best?.goals
      .filter((a) => !a.met)
      .map((a) => {
        const g = ctx.goals.find((g) => g.id === a.id);
        return g.name + ' 还差 ' + resultValue(st, a.gap, 'goal:' + g.id);
      });
    const tableRows = page.map((a) => [
      a.valid ? choose(a, '第 ' + a.sample + ' 组') : '第 ' + a.sample + ' 组',
      ...a.values.map((n, i) => esc(S.axisText(ctx.axes[i], n))),
      esc(resultValue(st, E.studyValue(a, metric))),
      '<span data-status="' +
        (a.feasible ? 'passed' : a.valid ? 'failed' : 'unverified') +
        '">' +
        esc(a.reason || status(a)) +
        '</span>'
    ]);
    const label = metrics(st).find((a) => a[0] === metric)?.[1] || '读数';
    return (
      '<div class="ec-study-results">' +
      header(archive.meta.name, button('study-tab', '条件', 'setup', 'ec-link')) +
      (st.old ? note('当前设计已有变化，结果和回放仍使用启动时的条件。') : '') +
      facts([
        ['已检查', fmt(archive.rows.length) + ' / ' + fmt(ctx.preview.runs) + ' 组'],
        ['达标', fmt(r.passing) + ' 组'],
        ['排除 / 未验证', fmt(r.excluded) + ' / ' + fmt(r.invalid)],
        ['实际推演', fmt(r.experiments) + ' 次']
      ]) +
      '<div class="ec-study-proof">' +
      header(
        outcome[r.outcome],
        best ? choose(best, best.feasible ? '对照首选组合' : '查看最接近的组合', 'ec-primary') : ''
      ) +
      (best
        ? '<p>' +
          esc(summaryText(ctx, best)) +
          '</p>' +
          note(
            label +
              ' ' +
              resultValue(st, E.studyValue(best, metric)) +
              (missing.length ? ' · ' + missing.join('，') : '')
          )
        : '') +
      (!r.complete ? note('仅比较已试组合，未覆盖全部参数范围。') : '') +
      '</div>' +
      section('筛选与对照', '', controls(st)) +
      (rows.length
        ? matrix(st, rows) +
          sensitivity(st, rows) +
          section(
            '组合明细 · ' + fmt(rows.length),
            line(
              (st.page ? button('study-page', '上页', st.page - 1) : '') +
                ((st.page + 1) * perPage < rows.length ? button('study-page', '下页', st.page + 1) : '')
            ),
            table(['参数组', ...ctx.axes.map((a) => a.name), label, '约束'], tableRows),
            'ec-study-rows'
          )
        : note('没有符合筛选的组合。')) +
      '</div>'
    );
  }
  function resultPanel(st) {
    const { row, ctx, summary: r } = st;
    return {
      title: row ? '第 ' + row.sample + ' 组 · ' + status(row) : '筛选结果',
      html:
        (row
          ? line(
              choose(row, '对照当前组合') +
                (!st.old && !st.archive.jointWarning ? button('study-save-plan', '另存为方案') : '') +
                S.request()
            ) +
            ctx.axes
              .map(
                (a, i) => header(a.name) + note(S.axisText(a, a.base) + ' → ' + S.axisText(a, row.values[i]))
              )
              .join('') +
            header('约束与偏好') +
            row.goals
              .map((g, i) =>
                note(
                  ctx.goals[i].name +
                    ' · ' +
                    resultValue(st, g.value, 'goal:' + g.id) +
                    (g.met ? '' : '，差 ' + resultValue(st, g.gap, 'goal:' + g.id))
                )
              )
              .join('')
          : '') +
        note('先核对约束，再按优先级比较同级的加权偏差和偏好。相同时保留较早的组合。') +
        note(
          '有效 ' +
            fmt(r.valid) +
            ' 组 · 已排除 ' +
            fmt(r.excluded) +
            ' 组 · 未验证 ' +
            fmt(r.invalid) +
            ' 组'
        )
    };
  }
  function bindResults(L, { current, show }) {
    const { actions, fields, forms, center } = L;
    const update = () => {
      current().page = 0;
      center();
    };
    fields.studyMetric = (el) => {
      const st = current();
      st.metric = el.value;
      delete st.filters.low;
      delete st.filters.high;
      update();
    };
    fields.studyState = (el) => {
      current().filters.state = el.value;
      update();
    };
    fields.studyFixed = (el, e) => {
      if (e.type !== 'change') return;
      current().filters.values[el.dataset.axis] = el.value;
      update();
    };
    for (const [key, other] of [
      ['x', 'y'],
      ['y', 'x']
    ])
      fields['study' + key.toUpperCase()] = (el) => {
        const st = current(),
          n = Number(el.value);
        if (st[other] === n) st[other] = st[key];
        st[key] = n;
        update();
      };
    forms.studyBounds = (f) => {
      B.optional(current().filters, f, 'low high', true);
      update();
    };
    actions['study-page'] = (id) => {
      current().page = Number(id);
      center();
    };
    actions['study-clear'] = () => {
      current().filters = { values: {} };
      update();
    };
    actions['study-pick-row'] = (id) => {
      const st = current();
      S.chooseComparison(st, st.archive.rows[Number(id) - 1]);
      show('compare');
    };
  }
  Object.assign(S, { summaryText, resultValue, metrics, results, resultPanel, bindResults });
})();
