'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    U = E.experimentUI,
    P = E.plots,
    { esc } = K;
  const { button, line, header, select, submit, note, details, nav } = B;
  const { fmt, percent, display, statuses, testText } = U;
  const short = (n) => fmt(n, 3);
  const replay = (sample, position, title = '回放') =>
    button('batch-replay', title, sample, 'ec-link', position == null ? '' : 'data-step="' + position + '"');
  function selected(st) {
    return E.filterExperiments(st.archive.rows, st.filter);
  }
  const unit = (st, k) => E.metricUnit(st.ctx, st.archive.payload.spec, k);
  const val = (st, k, n) => display(k, n, unit(st, k));
  const metricPairs = (st, keys = Object.keys(E.metrics)) => {
    const rows = st.archive.rows.filter((a) => a.valid);
    return keys.filter((k) => rows.some((a) => Number.isFinite(a[k]))).map((k) => [k, E.metrics[k]]);
  };
  const table = (head, values) =>
    '<div class="ec-batch-table"><table><thead><tr>' +
    head.map((h) => '<th>' + esc(h) + '</th>').join('') +
    '</tr></thead><tbody>' +
    values
      .map(
        (row) =>
          '<tr>' +
          row.map((html, i) => '<td data-label="' + esc(head[i]) + '">' + html + '</td>').join('') +
          '</tr>'
      )
      .join('') +
    '</tbody></table></div>';
  function intervals(st, rows, k) {
    const d = E.distribution(rows.map((a) => a[k])),
      p = E.estimate(rows, k);
    const value = (n) => val(st, k, n);
    const measures = [
      ['平均值', p.mean],
      ['中位数', d.p50],
      ['样本标准差', d.deviation],
      ['最低', d.min],
      ['P10', d.p10],
      ['P90', d.p90],
      ['P95', d.p95],
      ['最高', d.max]
    ];
    const bounds =
      p.lower == null
        ? '当前样本不足以计算区间。'
        : (E.binaryMetrics.includes(k) ? 'Wilson 95% 区间' : '平均值的近似 95% 区间') +
          '为 ' +
          value(p.lower) +
          ' 至 ' +
          value(p.upper) +
          '，最大估计偏差 ' +
          value(p.error) +
          '。';
    return (
      U.facts(measures.map(([a, b]) => [a, value(b)])) + note('有效读数 ' + fmt(d.count) + ' 个。' + bounds)
    );
  }
  function filters(st) {
    const q = st.filter;
    const labels = [];
    if (q.stop) labels.push(E.statusNames[q.stop] || q.stop);
    if (q.metric) labels.push(E.metrics[q.metric] + ' ' + (q.low ?? '不限') + ' 至 ' + (q.high ?? '不限'));
    if (q.incident) labels.push(E.checkNames[q.incident] || q.incident);
    if (q.from || q.to) labels.push('样本 ' + (q.from ?? 1) + ' 至 ' + (q.to ?? '最后'));
    if (q.ruleId) labels.push(st.ctx.sc.m.ecRules.get(q.ruleId)?.name);
    return (
      select('chartFilter', '样本范围', E.cohorts, q.cohort || 'any') +
      (q.cohort === 'remaining'
        ? B.input('chartRound', '经营到第几局', q.round ?? 1, 'type="number" min="1"')
        : '') +
      button('batch-filter', '筛选') +
      (labels.length || (q.cohort && q.cohort !== 'any')
        ? button('batch-reset', '重置', '', 'ec-link')
        : '') +
      (labels.length ? note(labels.filter(Boolean).join(' · ')) : '')
    );
  }
  function chart(st) {
    const { spec } = st.archive.payload,
      ctx = st.ctx,
      rows = selected(st);
    const type = st.chart,
      isFlow = ['waterfall', 'flow', 'stages'].includes(type),
      isTrend = type === 'trend',
      retention = type === 'retention';
    const rounds = spec.rounds ?? ctx.scenario.rounds ?? 1;
    const opts = metricPairs(
      st,
      isTrend ? E.seriesFields.filter((k) => k !== 'outcome' && k !== 'net') : undefined
    );
    if (!opts.some((a) => a[0] === st.metric)) st.metric = opts[0]?.[0] || 'seconds';
    const k = st.metric,
      metric = E.metrics[k],
      u = unit(st, k);
    const tools =
      select('chartType', '图表', P.types, type) +
      (isFlow || retention ? '' : select('chartMetric', '纵轴或统计指标', opts, k)) +
      (isTrend ? select('chartStat', '统计方法', P.stats, st.statistic) : '') +
      (isFlow && type !== 'stages'
        ? select('chartGroup', '收支分组', { rule: '按规则', phase: '按阶段', stock: '按库存' }, st.group)
        : '') +
      (type === 'scatter' ? select('chartX', '横轴', metricPairs(st), st.x) : '');
    let graph = '',
      caption = '',
      extra = '',
      title = '';
    const good = rows.filter((r) => r.valid);
    if (isFlow) {
      const group = type === 'stages' ? 'phase' : st.group,
        t = E.combineStatements(good, group);
      title = P.types[type] + (t.unit ? ' · ' + t.unit : '');
      graph = (type === 'waterfall' ? P.waterfall : P.flow)(t, ctx, title, group);
      caption = '流入和流出只计范围边界的变化。内部转移保持总量不变。';
      if (t.count)
        extra =
          U.facts([
            ['期初合计', fmt(t.initial)],
            ['流入', fmt(t.income)],
            ['流出', fmt(t.expense)],
            ['其中损失', fmt(t.lost)],
            ['内部转移', fmt(t.internal)],
            ['跨局重置', fmt(t.reset)],
            ['期末合计', fmt(t.final)]
          ]) +
          table(
            ['规则或阶段', '方向', '合计', '首个样本'],
            t.lines.map((a) => [
              esc(a.name),
              { income: '流入', expense: '流出', internal: '内部转移' }[a.kind],
              esc(fmt(a.amount) + ' ' + t.unit),
              replay(a.sample, a.position, '样本 ' + a.sample)
            ])
          );
    } else {
      title = retention
        ? '每局仍在经营的样本比例'
        : P.types[type] + ' · ' + metric + (u ? '（' + u + '）' : '');
      if (good.length) {
        if (isTrend || retention)
          graph = P.trend(good, retention ? 'seconds' : k, rounds, title, st.statistic, retention);
        if (type === 'histogram' || type === 'cdf') graph = P.histogram(good, k, title, type === 'cdf');
        if (type === 'box') graph = P.box(good, k, title);
        if (type === 'scatter') graph = P.scatter(good, st.x, k, title);
      }
      const rate = E.rateMetrics.includes(k) ? '指标轴上 1 代表 100%。' : '';
      caption =
        {
          trend:
            '横轴为局次，n 为实际到达该局的实验数。阴影覆盖 P10 至 P90，实线表示' +
            P.stats[st.statistic] +
            '。',
          retention: '横轴为局次，分母是所选有效实验总数。提前结束后不补零。',
          histogram: '横轴为取值，纵轴为次数。点柱形可回看该组中取值最低的样本。',
          cdf: '横轴为取值，纵轴为不高于该值的样本比例。',
          box: '箱体覆盖中间一半读数，两端标出全部样本的最低值和最高值。',
          scatter:
            '横轴为' + E.metrics[st.x] + '，纵轴为' + metric + '。点选样本回看。超过 600 个样本时等距选点。'
        }[type] + (retention ? '' : rate);
      if (!retention) extra = intervals(st, good, k);
    }
    return (
      '<section class="ec-batch-chart">' +
      line(tools) +
      line(filters(st)) +
      header(
        (isFlow || retention ? title : metric + (u ? '（' + u + '）' : '')) +
          ' · ' +
          fmt(rows.length) +
          ' 次',
        button('batch-filtered', '查看样本', '', 'ec-link')
      ) +
      (graph
        ? '<div class="ec-batch-plot" data-plot="' +
          (isFlow ? 'ledger' : 'numeric') +
          '">' +
          graph +
          '</div>' +
          note(caption)
        : note('当前范围没有对应读数。请更换指标、统计范围或实验。')) +
      extra +
      '</section>'
    );
  }
  function samples(st) {
    const rows = selected(st),
      n = rows.length,
      max = Math.max(0, Math.ceil(n / 25) - 1);
    const page = (st.page = Math.min(st.page, max));
    const subset = rows.slice(page * 25, page * 25 + 25);
    const item = (r) => [
      button('batch-inspect', '样本 ' + r.sample, r.sample, 'ec-link'),
      esc(fmt(r.rounds)),
      esc(r.valid ? val(st, 'wallet', r.wallet) : '—'),
      esc(r.valid ? val(st, 'profit', r.profit) : '—'),
      esc(E.statusNames[r.stop] || r.stop),
      replay(r.sample)
    ];
    return (
      '<div class="ec-batch-samples">' +
      U.hint(st) +
      line(filters(st)) +
      header('样本 · ' + fmt(n) + ' 次', button('batch-jump', '按序号查找')) +
      (subset.length
        ? table(['实验', '局数', '余额', '净收益', '停止原因', '流水'], subset.map(item))
        : note('没有符合筛选条件的样本。')) +
      (max
        ? line(
            (page ? button('batch-page', '上一页', page - 1) : '') +
              '<span>' +
              (page + 1) +
              ' / ' +
              (max + 1) +
              '</span>' +
              (page < max ? button('batch-page', '下一页', page + 1) : '')
          )
        : '') +
      '</div>'
    );
  }
  function inspector(st) {
    const { payload, meta, rows } = st.archive,
      { spec } = payload,
      ctx = st.ctx,
      sc = ctx.sc,
      q = ctx.scenario;
    const c = E.replay.caption;
    const summary =
      c('独立实验', fmt(meta.done) + ' / ' + fmt(meta.total)) +
      c('局数上限', fmt(spec.rounds ?? q.rounds ?? 1)) +
      c('随机种子', spec.seed ?? q.seed ?? sc.model.seed ?? '1') +
      c('推演方案', q.name) +
      c('玩家策略', sc.m.ecStrategies.get(spec.strategyId ?? q.strategyId)?.name || '沿用模型') +
      c('数值方案', sc.plan?.name || '启动时的基础值') +
      c('观察库存', sc.m.ecStocks.get(spec.stockId)?.name || '未指定');
    const valid = rows.filter((a) => a.valid && Number.isFinite(a.profit));
    let min, max, typical;
    const mid = E.distribution(valid.map((a) => a.profit)).p50;
    for (const a of valid) {
      if (!min || a.profit < min.profit) min = a;
      if (!max || a.profit > max.profit) max = a;
      if (!typical || Math.abs(a.profit - mid) < Math.abs(typical.profit - mid)) typical = a;
    }
    const items = [
      ['净收益最低', min],
      ['接近中位数', typical],
      ['净收益最高', max],
      ['首次中止', rows.find((r) => r.interrupted)],
      ['未完成', rows.find((r) => !r.valid)]
    ];
    const current = st.history?.find((a) => a.id === meta.id);
    return {
      title: '启动时的条件',
      html:
        (st.old ? note('当前设计与当时不同，回放采用原记录。') : '') +
        summary +
        (current?.done > meta.done
          ? line(button('batch-result', '更新至 ' + current.done + ' 次实验', meta.id, 'ec-primary'))
          : '') +
        header('代表样本') +
        items
          .filter((a) => a[1])
          .map(([label, r]) =>
            line(button('batch-inspect', label + ' · 样本 ' + r.sample, r.sample, 'ec-link'))
          )
          .join('') +
        line(button('batch-tab', '回到任务', 'queue'))
    };
  }
  Object.assign(U, { chart, replay, filters, selected, samples, inspector, table, val });
})();
