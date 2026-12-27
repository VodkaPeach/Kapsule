'use strict';
(() => {
  const P = window.PG,
    { btn, heading, row, note, esc, select, pairs, bind, routeFunds } = P.ui;
  // Plot the frozen samples in step order. Missing attributes leave a gap.
  function curve(key, series, names) {
    const values = series.flat().filter(Number.isFinite);
    if (!values.length) return '';
    const lo = Math.min(...values),
      hi = Math.max(...values),
      n = Math.max(...series.map((x) => x.length), 2);
    const y = (v) => (lo === hi ? 52 : 90 - (76 * (v - lo)) / (hi - lo)),
      x = (i) => 68 + (318 * i) / (n - 1);
    const plot = series
      .map((list, idx) => {
        let path = '',
          dots = '';
        list.forEach((v, i) => {
          if (!Number.isFinite(v)) return;
          path += (Number.isFinite(list[i - 1]) ? 'L' : 'M') + x(i) + ',' + y(v);
          if (list.length < 120)
            dots +=
              '<circle cx="' +
              x(i) +
              '" cy="' +
              y(v) +
              '" r="3"><title>' +
              esc(names[idx] + ' · 第 ' + i + ' 步 · ' + v) +
              '</title></circle>';
        });
        return (
          '<g class="pg-series-' +
          idx +
          '"><path fill="none" stroke="currentColor" stroke-width="2.5" d="' +
          path +
          '"/>' +
          dots +
          '</g>'
        );
      })
      .join('');
    return (
      '<figure class="pg-compare-plot"><figcaption>' +
      esc(key) +
      '</figcaption><svg viewBox="0 0 400 116" role="img" aria-label="' +
      esc(key + '随走查步骤变化') +
      '">' +
      '<path d="M64 14H390 M64 90H390" stroke="var(--pg-line)"/><g fill="var(--ink-muted)" font-size="12">' +
      (lo === hi
        ? '<text x="58" y="56" text-anchor="end">' + esc(hi) + '</text>'
        : '<text x="58" y="19" text-anchor="end">' +
          esc(hi) +
          '</text><text x="58" y="94" text-anchor="end">' +
          esc(lo) +
          '</text>') +
      '<text x="66" y="110">起点</text><text x="388" y="110" text-anchor="end">第 ' +
      (n - 1) +
      ' 步</text></g>' +
      plot +
      '</svg>' +
      '<details><summary>逐步数值</summary>' +
      series.map((s, i) => note(names[i] + ' · ' + s.map((v) => v ?? '—').join(' → '))).join('') +
      '</details></figure>'
    );
  }
  P.ui.verifyPages.compare = (ctx) => {
    const { view, a, e } = ctx,
      runs = a.d.growthRuns;
    if (!runs.length) {
      view.innerHTML =
        heading('还没有保存的记录') +
        note('走查时点「保存记录」。这里会保留当时的能力、余额、取得顺序和属性变化。') +
        btn('walk', '开始走查', 'walk', '', 'pg-primary');
      bind(view, {
        walk: () => {
          ctx.d.close();
          e.actions.walk();
        }
      });
      return;
    }
    const ids = (ctx.compare ??= [runs.at(-2)?.id || runs[0].id, runs.at(-1).id]);
    function draw() {
      const list = ids
        .slice(0, Math.min(2, runs.length))
        .map((id) => P.runSummary(a, a.growthRuns.get(id) || runs[0]));
      const keys = new Set(list.flatMap((s) => s.attributes.map((r) => r.key)));
      const columns = list
        .map(
          (s, i) =>
            '<section class="pg-sim-fields pg-series-' +
            i +
            '">' +
            select('record', '记录 ' + (i + 1), pairs(runs), ids[i], i) +
            row(btn('read', '查看原记录', 'list', ids[i]), btn('capture', '生成用例', 'cases', ids[i])) +
            note(
              s.steps +
                ' 步 · ' +
                s.runs +
                ' 局 · ' +
                (s.manual.length ? '第 ' + s.manual.join('、') + ' 步有手动干预' : '没有手动干预')
            ) +
            heading(s.outcome || '结算与进度') +
            s.tracks
              .map((t) => note(t.name + ' · ' + t.level + ' 级' + (t.total ? ' · ' + t.total + ' 经验' : '')))
              .join('') +
            heading('最终能力') +
            note(s.abilities.join('、') || '未授予能力') +
            note(s.levels.map((r) => r.name + ' ' + r.level + ' 级').join('、') || '无成长进度') +
            heading('首次取得') +
            (s.timing
              .map((v) =>
                note(
                  (v.auto ? '自动 · ' : '') +
                    v.name +
                    ' · 第 ' +
                    v.step +
                    ' 步' +
                    (v.run ? ' / 第 ' + v.run + ' 局' : '')
                )
              )
              .join('') || note('未新增成长项')) +
            routeFunds(a, s, '收支与余额') +
            '<details class="pg-advanced"><summary>操作路线</summary>' +
            s.actions.map((r) => note((r.manual ? '手动 · ' : '') + r.title)).join('') +
            '</details></section>'
        )
        .join('');
      view.innerHTML =
        '<div class="pg-verify-columns">' +
        columns +
        '</div>' +
        (runs.length === 1 ? note('再保存一次走查，就可以对比两条路线。') : '') +
        (keys.size
          ? heading('属性变化') +
            '<div class="pg-verify-columns">' +
            [...keys]
              .map((key) =>
                curve(
                  key,
                  list.map((s) => s.attributes.find((r) => r.key === key)?.values || []),
                  list.map((s) => s.name)
                )
              )
              .join('') +
            '</div>'
          : '');
    }
    bind(
      view,
      { capture: (id) => P.ui.caseFromRecord(ctx, id), read: (id) => e.showWalkRecord(id) },
      {
        record: (id, i) => {
          ids[i] = id;
          draw();
        }
      }
    );
    draw();
  };
})();
