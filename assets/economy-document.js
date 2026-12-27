'use strict';
(() => {
  const E = window.EC,
    { reportValue: fmt } = E;
  const title = (r) => r.name + (r.unit ? ' (' + r.unit + ')' : '');
  const changes = (e) =>
    e.changes.map((x) => x.name + ' ' + fmt(x.before) + ' → ' + fmt(x.after, x.unit)).join('，');
  const success = { passed: '达标', failed: '未达标', unverified: '未验证', measured: '已测量' };
  function metrics(book, k, n) {
    if (!Number.isFinite(n)) return '—';
    const rate = book.rates.includes(k),
      number = rate ? E.clean(n * 100) : n;
    return number.toLocaleString('zh-CN', { maximumFractionDigits: 4 }) + (rate ? '%' : '');
  }
  function analysisSections(book, a) {
    const list = [],
      table = (name, columns, rows, notes = '') => list.push({ name, columns, rows, notes });
    const label = '历史记录 · ' + a.name;
    if (a.engine === 'studies') {
      const best = a.best;
      table(
        label,
        ['组合', '样本', '达标', '参数'],
        [...(best ? [best] : []), ...a.selected.filter((r) => r.sample !== best?.sample)].map((r) => [
          r.sample,
          r.verified,
          r.feasible ? '是' : '否',
          r.values.map((v, i) => a.fields[i].name + ' ' + fmt(v, a.fields[i].unit)).join('，')
        ]),
        '共 ' + a.done + ' 组，符合全部条件 ' + a.summary.passing + ' 组。以下按原记录展示候选。'
      );
      if (best)
        table(
          '首选组合 · ' + best.sample,
          ['目标', '目标值', '实测', '差距'],
          best.goals.map((g) => {
            const goal = a.goals.find((t) => t.id === g.id);
            return [goal?.name ?? '目标', goal?.target ?? E.goalDirections[goal?.direction], g.value, g.gap];
          })
        );
    } else if (a.engine === 'comparisons') {
      table(
        label,
        ['指标', '原方案', '候选方案', '差额'],
        Object.entries(a.diffs).map(([k, diff]) => [
          book.metrics[k] || k,
          metrics(book, k, a.before.metrics[k].mean),
          metrics(book, k, a.after.metrics[k].mean),
          metrics(book, k, diff)
        ]),
        (success[a.status] || '未验证') +
          (a.first ? '。首次差异在第 ' + a.first.round + ' 局第 ' + a.first.position + ' 步。' : '')
      );
    } else if (a.terms) {
      table(
        label,
        ['统计指标', '有效样本', '均值', '中位数', 'P90', '95% 置信区间'],
        Object.entries(a.metrics).map(([k, v]) => [
          book.metrics[k],
          v.count,
          metrics(book, k, v.mean),
          metrics(book, k, v.p50),
          metrics(book, k, v.p90),
          v.lower == null ? '—' : metrics(book, k, v.lower) + ' ～ ' + metrics(book, k, v.upper)
        ]),
        '种子 ' +
          a.terms.seed +
          ' · 已完成 ' +
          a.done +
          ' / ' +
          a.total +
          ' 次 · 每次最多 ' +
          a.terms.rounds +
          ' 局。' +
          a.basis
      );
      if (a.statement.lines.length)
        table(
          '累计收支',
          ['来源', '类型', '合计'],
          a.statement.lines.map((r) => [
            r.name,
            { income: '收入', expense: '支出', lost: '损失', internal: '内部转移', reset: '重置' }[r.kind] ||
              r.kind,
            fmt(r.amount, a.statement.unit)
          ])
        );
      if (a.verdicts.length)
        table(
          '验证目标',
          ['用例', '结论', '依据'],
          a.verdicts.map((r) => [r.name, success[r.status], r.reason])
        );
      if (a.incidents.length)
        table(
          '异常分布',
          ['异常', '出现次数', '样本编号'],
          a.incidents.map((r) => [r.name || r.code, r.count, r.sample])
        );
      if (a.checks?.length)
        table(
          '经济检查',
          ['判定', '检查结果'],
          a.checks.map((r) => [
            r.accepted ? '已接受' : r.certainty === 'proven' ? '已确认' : '待核查',
            r.message
          ])
        );
      if (a.samples?.length)
        table(
          '所选样本',
          ['样本编号', '局数', '净收益', '期末钱包', '结束原因'],
          a.samples.map((r) => [r.sample, r.rounds, r.profit, r.wallet, r.reason || r.stop])
        );
    } else if (a.stats) {
      table(
        label,
        ['存档位置', '期末钱包', '累计净收益', '停止条件'],
        [[a.index, a.stats.wallet, a.stats.profit, a.stop.reason]],
        '种子 ' + a.seed
      );
    }
    return list;
  }
  function reportSections(book) {
    const contents = [],
      table = (name, columns, rows, notes = '') => {
        if (rows.length || notes) contents.push({ name, columns, rows, notes });
      };
    const legs = (r, side) =>
      r.moves
        .filter((q) => q.side === side)
        .map((q) => q.name + (q.amount ? ' × ' + q.amount : ''))
        .join('，') || '—';
    if (book.models.length)
      table(
        '单局核算 · ' + book.plan,
        ['经济模型', '收入', '支出', '净收益', '期末钱包'],
        book.models.map((m) => [
          m.name,
          ...['income', 'expense', 'net', 'wallet'].map((k) =>
            m.issues.length ? '未验证' : m[k] == null ? '—' : fmt(m[k], m.unit)
          )
        ])
      );
    for (const a of book.analysis) contents.push(...analysisSections(book, a));
    for (const p of book.plans)
      if (p.id)
        table(
          '数值方案 · ' + p.name,
          ['调整对象', '基础值', '方案值', '核对'],
          p.changes.map((r) => [r.name, r.before, r.after, r.conflict ? '基础值已改' : '一致']),
          p.notes
        );
    for (const m of book.models) {
      table(
        '库存 · ' + m.name,
        ['库存', '资源', '初值', '上限', '期末'],
        m.stocks.map((r) => [
          r.name,
          r.resource,
          fmt(r.initial, r.unit),
          r.capacity || '—',
          fmt(r.final, r.unit)
        ]),
        [m.notes, ...m.issues].filter(Boolean).join('。')
      );
      table(
        '经济规则 · ' + m.name,
        ['操作', '类型', '投入', '产出', '条件'],
        m.rules.map((r) => [
          r.name,
          r.kind,
          legs(r, 'out'),
          legs(r, 'in'),
          r.enabled ? r.condition || '—' : '已停用'
        ])
      );
    }
    table(
      '数值定义与属性',
      ['名称', '用途', '读数', '计算依据'],
      book.definitions.map((a) => [
        a.name,
        a.role,
        a.error ? '未验证' : fmt(a.value, a.unit),
        a.error || a.formula || a.source
      ])
    );
    for (const a of book.tables)
      table(
        '数值表 · ' + a.name,
        ['行', ...a.columns.map(title)],
        a.rows.map((r) => [r.name, ...r.values]),
        a.notes
      );
    for (const c of book.curves) {
      const size = Math.max(1, Math.ceil(c.samples.length / 10));
      const selected = c.samples.filter((r, i) => i % size === 0 || i === c.samples.length - 1);
      table(
        '曲线 · ' + c.name,
        [
          '输入' + (c.inputUnit ? ' (' + c.inputUnit + ')' : ''),
          '输出' + (c.unit ? ' (' + c.unit + ')' : '')
        ],
        selected.map((r) => [r.x, r.error || r.y]),
        [
          c.formula,
          ...c.warnings,
          selected.length < c.samples.length
            ? '节选 ' + selected.length + ' / ' + c.samples.length + ' 个采样点。'
            : ''
        ]
          .filter(Boolean)
          .join(' ')
      );
    }
    for (const r of book.replays)
      table(
        '推演流水 · ' + r.name,
        ['局次', '步骤', '秒', '操作', '变动或说明'],
        r.events.map((e) => [e.round, e.step, e.at, e.name, changes(e) || e.reason || '—']),
        r.seed ? '种子 ' + r.seed : ''
      );
    return contents;
  }
  function deliverySheet(book, tableId) {
    if (tableId) {
      const a = book.tables.find((r) => r.id === tableId);
      E.check(a && a.columns.length, '所选数值表没有可供导出的列');
      return [a.columns.map(title), ...a.rows.map((r) => r.values.map(raw))];
    }
    const fields = ['分区', '名称', '读数', '单位', '条件或依据'],
      rows = [fields];
    for (const d of book.definitions)
      rows.push([d.role, d.name, raw(d.value), d.unit, d.error || d.formula || d.source]);
    for (const m of book.models) {
      for (const stock of m.stocks)
        rows.push([m.name, stock.name, stock.initial ?? '', stock.unit, '库存初值']);
      if (m.net !== undefined) rows.push([m.name, '单局净收益', m.net, m.unit, book.plan]);
    }
    for (const c of book.curves)
      for (const r of c.samples)
        rows.push(['曲线', c.name, r.y ?? '', c.unit, r.error || fmt(r.x, c.inputUnit)]);
    for (const a of book.tables)
      for (const r of a.rows)
        r.values.forEach((v, i) => rows.push([a.name, a.columns[i].name, raw(v), a.columns[i].unit, r.name]));
    for (const a of book.analysis)
      for (const section of analysisSections(book, a))
        for (const r of section.rows)
          for (let i = 1; i < r.length; i++)
            rows.push([section.name, r[0], raw(r[i]), '', section.columns[i]]);
    E.check(rows.length > 1, '没有可导出的配置或实验结果');
    return rows;
  }
  const raw = (v) =>
    v == null ? '' : Array.isArray(v) ? v.join('～') : typeof v === 'number' ? v : String(v);
  const md = (v) =>
    String(raw(v))
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\[/g, '&#91;')
      .replace(/\]/g, '&#93;')
      .replace(/[\\|*_`#]/g, '\\$&')
      .replace(/[\r\n]+/g, ' ');
  function deliveryMarkdown(book) {
    const out = ['# ' + md(book.name)];
    for (const { name, columns, rows, notes } of reportSections(book)) {
      out.push('## ' + md(name));
      if (notes) out.push(md(notes));
      if (rows.length)
        out.push(
          [columns, columns.map(() => '---'), ...rows]
            .map((row) => '| ' + row.map(md).join(' | ') + ' |')
            .join('\n')
        );
    }
    return out.join('\n\n') + '\n';
  }
  Object.assign(E, {
    analysisSections,
    reportSections,
    deliverySheet,
    deliveryMarkdown,
    metricDisplay: metrics
  });
})();
