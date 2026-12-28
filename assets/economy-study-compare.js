'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    S = E.studyUI,
    U = E.experimentUI,
    R = E.records,
    { esc } = K;
  const { button, line, header, note, field, submit, number, details, select } = B;
  const { fmt, section, table, facts } = U;
  const fmtDelta = (a, b, unit = '') =>
    Number.isFinite(a) && Number.isFinite(b)
      ? (b > a ? '+' : '') + B.qty(E.clean(b - a), unit === '%' ? '个百分点' : unit)
      : '—';
  function formulaTable(a, b, rows) {
    if (!rows?.length) return '';
    return section(
      '受影响的公式',
      '',
      rows
        .map((r) => {
          const before = a.readable(r.original),
            after = b.readable(r.next);
          return (
            '<div class="ec-study-formula">' +
            header(r.name) +
            '<div>' +
            esc(B.qty(r.before, r.unit) + ' → ' + B.qty(r.after, r.unit)) +
            '</div>' +
            (r.error ? note(r.error) : '') +
            (before !== after && before != null ? note('原式 ' + before) : '') +
            '<code>' +
            esc(after ?? '改为直接取值') +
            '</code></div>'
          );
        })
        .join('')
    );
  }
  function firstChange(c, action) {
    if (!c.first) return note('该样本的操作、增减和结算没有变化。');
    const { before, after, round, position } = c.first;
    const label = (a) =>
      a
        ? [
            a.name,
            a.status && B.status[a.status],
            a.income && '收入 ' + fmt(a.income),
            a.expense && '支出 ' + fmt(a.expense),
            a.wallet != null && '余额 ' + fmt(a.wallet)
          ]
            .filter(Boolean)
            .join(' · ')
        : '这一步没有发生';
    return section(
      '首次差异 · 第 ' + round + ' 局，第 ' + (position + 1) + ' 步',
      '',
      '<div class="ec-study-first">' +
        ['left', 'right']
          .map(
            (k, i) =>
              '<div>' +
              header(i ? '候选' : '对照') +
              note(label(i ? after : before)) +
              (action ? line(button(action, i ? '回放候选' : '回放对照', k, 'ec-link')) : '') +
              '</div>'
          )
          .join('') +
        '</div>'
    );
  }
  function chooseComparison(st, row) {
    E.check(row?.valid, '该组合没有有效读数');
    st.row = row;
    if (st.base?.sample === row.sample) st.base = null;
    st.comparison = E.studyComparison(st.archive.payload.design, st.ctx.study.id, row, st.base, st.sample);
  }
  const resultTable = (head, rows) =>
    table(
      ['项目', ...head, '变化'],
      rows.map(([name, a, b, unit]) => [
        esc(name),
        esc(B.qty(a, unit)),
        esc(B.qty(b, unit)),
        esc(fmtDelta(a, b, unit))
      ])
    );
  function compare(st) {
    const { ctx, comparison: c, row, base, archive } = st;
    const from = base ? '第 ' + base.sample + ' 组' : '起始值',
      to = '第 ' + row.sample + ' 组';
    const head = [from, to];
    const scores = row.goals.map((a, i) => {
      const g = ctx.goals[i],
        key = 'goal:' + g.id;
      return [
        esc(g.name),
        esc(S.resultValue(st, a.value, key)),
        esc(a.met ? '达标' : '差 ' + S.resultValue(st, a.gap, key))
      ];
    });
    const selectBase = submit(
      'studyCompare',
      B.duo(
        number(
          'base',
          '对照组号',
          base?.sample,
          'min="1" max="' + archive.rows.length + '" placeholder="留空用起始值"'
        ),
        ctx.batch
          ? number('sample', '相同样本序号', st.sample, 'min="1" required max="' + ctx.batch.runs + '"')
          : ''
      ),
      '更新对照',
      false
    );
    const reads = ctx.batch
      ? ['profit', 'wallet', 'income', 'expense', 'seconds', 'successes', 'failures', 'losses']
          .filter((k) => Number.isFinite(c.before[k]) || Number.isFinite(c.after[k]))
          .map((k) => [
            E.metrics[k] || { successes: '成功局数', failures: '失败局数' }[k] || k,
            c.before[k],
            c.after[k],
            ['successes', 'failures'].includes(k) ? '局' : S.metricUnit(ctx, k)
          ])
      : [];
    const save = st.old || st.archive.jointWarning ? '' : button('study-save-plan', '另存为方案', '', 'ec-primary');
    return (
      '<div class="ec-study-compare">' +
      header(from + ' → ' + to, button('study-tab', '返回结果', 'results', 'ec-link')) +
      (st.old ? note('当前设计已有变化。回放使用原设计，重新运行后可保存新方案。') : '') +
      line(save + S.request()) +
      selectBase +
      section(
        '参数差异',
        '',
        resultTable(
          head,
          c.parameters.map((a) => [a.name, a.before, a.after, a.unit])
        )
      ) +
      section('候选与目标', '', table(['目标', ctx.batch ? '总体读数' : '读数', '约束'], scores)) +
      (ctx.batch
        ? section('第 ' + st.sample + ' 个样本', '', resultTable(head, reads)) +
          firstChange(c, 'study-replay') +
          note('相同样本沿用同一组随机条件。单次差异不能替代全部样本的统计结果。')
        : '') +
      formulaTable(c.left.sc, c.right.sc, c.formulas) +
      '</div>'
    );
  }
  function bindComparison(L, { current, show }) {
    const { forms, actions, panels, v, commit, open } = L;
    forms.studyCompare = (f) => {
      const st = current(),
        n = Number(f.get('base')),
        s = Number(f.get('sample') || 1);
      const base = n ? st.archive.rows[n - 1] : null;
      E.check(!n || (base?.valid && base !== st.row), '请选择另一组有有效读数的组合');
      const c = E.studyComparison(st.archive.payload.design, st.ctx.study.id, st.row, base, s);
      Object.assign(st, { base, sample: s, comparison: c });
      show('compare');
    };
    actions['study-save-plan'] = () => open('study-plan');
    panels['study-plan'] = () => {
      const st = current();
      return {
        title: '保存第 ' + st.row.sample + ' 组',
        html: submit(
          'candidateSave',
          field('name', '新方案名称', st.ctx.study.name + ' · ' + st.row.sample, 'required autofocus') +
            note(S.summaryText(st.ctx, st.row)) +
            (st.ctx.batch ? B.check('asBatch', '同时新建独立实验，用相同条件对照', false) : ''),
          '保存为新方案'
        )
      };
    };
    forms.candidateSave = (f) => {
      const st = current();
      E.check(!st.archive.jointWarning, st.archive.jointWarning);
      E.check(!R.changed(v.s, st.archive.payload.design, st.ctx.batch?.scenarioId || ''), '设计已变化，请重新运行后保存');
      commit(
        (s) => E.saveCandidate(s, st.ctx.study.id, st.row, f.get('name').trim(), f.has('asBatch')),
        '已保存新方案，起始值保持不变'
      );
      show('compare', true);
    };
    actions['study-replay'] = (side) => {
      const st = current(),
        c = st.comparison,
        a = c[side];
      return L.replayExperiment(
        a.s,
        a.batch.scenarioId,
        E.experimentOptions(a.batch, st.sample),
        st.ctx.study.name + ' · ' + (side === 'left' ? '对照' : '候选') + ' · 样本 ' + st.sample,
        c.first?.position
      );
    };
  }
  Object.assign(S, { formulaTable, firstChange, fmtDelta, compare, chooseComparison, bindComparison });
})();
