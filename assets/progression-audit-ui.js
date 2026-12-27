'use strict';
(() => {
  const P = window.PG,
    {
      esc,
      btn,
      ib,
      row,
      note,
      heading,
      select,
      form,
      pairs,
      bind,
      memo,
      verifyStatus: verdict,
      verifyPlace: place
    } = P.ui;
  const empty = (pairs, text) => [['', text], ...pairs];
  const range = (key, name, rows, v) => select(key, name, empty(Object.entries(rows), '全部'), v);
  P.ui.verifyPages.issues = (ctx) => {
    const { e, a, view } = ctx,
      d = a.d;
    const filter = (ctx.auditFilter ??= {
      profileId: ctx.options?.profileId || '',
      category: '',
      severity: '',
      status: 'open',
      graphId: ''
    });
    const report = P.auditGrowth(a, { profileId: filter.profileId });
    const count = (kind) => report.rows.filter((r) => r.severity === kind && r.status === 'open').length;
    function nav(label, ids) {
      return (
        '<details class="pg-audit-list"><summary>' +
        esc(label) +
        ' ' +
        ids.length +
        '</summary>' +
        ids.map((id) => btn('locate', place(a, id), '', id, 'pg-wide pg-flat')).join('') +
        '</details>'
      );
    }
    const scope = () =>
      row(
        select('profileId', '走查起点', empty(pairs(d.growthProfiles), '从零开始'), filter.profileId),
        select('graphId', '成长图', empty(pairs(d.growthGraphs), '全部成长图'), filter.graphId)
      ) +
      row(
        range('category', '类别', P.auditCategories, filter.category),
        range('severity', '等级', P.severities, filter.severity),
        range('status', '处理状态', P.reviewStates, filter.status)
      );
    function issue(r, i) {
      const id = String(i);
      const actions =
        (r.ids.length
          ? btn('show', r.ids.length > 1 ? '高亮相关项' : '定位', 'focus', id)
          : r.target
            ? btn('edit', '打开设计', 'sliders', id)
            : '') +
        (r.status === 'open'
          ? btn('confirm', '确认', 'check', id) + btn('ignore', '忽略', '', id)
          : btn('restore', '恢复待处理', 'reset', id));
      return (
        '<article class="pg-issue">' +
        row(verdict(r.severity, P.severities[r.severity]), '<strong>' + esc(r.reason) + '</strong>') +
        note([P.auditCategories[r.category], r.basis, r.notes].filter(Boolean).join(' · ')) +
        (r.ids.length
          ? '<div class="pg-issue-refs">' +
            r.ids.map((id) => btn('locate', place(a, id), '', id, 'pg-quiet')).join('') +
            '</div>'
          : '') +
        '<div class="pg-row pg-wrap">' +
        actions +
        (r.status !== 'open' ? note(P.reviewStates[r.status]) : '') +
        '</div></article>'
      );
    }
    function draw() {
      const rows = report.rows
        .map((r, i) => [r, i])
        .filter(
          ([r]) =>
            ['severity', 'category', 'status'].every((k) => !filter[k] || filter[k] === r[k]) &&
            (!filter.graphId || r.ids.some((id) => a.growthItems.get(id)?.graphId === filter.graphId))
        );
      view.innerHTML =
        '<div class="pg-verify-columns"><section class="pg-sim-fields">' +
        scope() +
        heading('结构概览') +
        '<div class="pg-structure">' +
        nav('入口', report.entry) +
        nav('分支', report.forks) +
        nav('汇合', report.joins) +
        nav('孤立项', report.isolated) +
        '</div>' +
        note('结构检查包含跨图引用。常规数值检查覆盖前 ' + report.levels + ' 级，另查独立等级。') +
        btn('required', '检查必须可达项（' + report.must.length + '）', 'route', '', 'pg-wide') +
        '</section>' +
        '<section class="pg-sim-fields">' +
        heading(
          '待处理 · ' +
            count('error') +
            ' 个错误，' +
            count('warning') +
            ' 个警告，' +
            count('info') +
            ' 个提示'
        ) +
        (rows.map(([r, i]) => issue(r, i)).join('') || note('没有符合当前筛选的问题。')) +
        '</section></div>';
    }
    function mark(i, status) {
      const r = report.rows[i];
      const commit = (notes) => {
        const err = e.revise((d) => P.markReview(d, r, status, notes), false);
        if (err) return err;
        ctx.show('issues', true);
      };
      if (status === 'open') return commit('');
      form(
        (status === 'confirmed' ? '确认' : '忽略') + '这项检查',
        note(r.reason) +
          note(r.basis) +
          memo('notes', '处理说明（可选）', r.notes, 2) +
          note('检查依据变化时会再次提示。'),
        (v) => commit(v.notes.trim()),
        status === 'confirmed' ? '确认' : '忽略'
      );
    }
    bind(
      view,
      {
        locate: (id) => ctx.locate([id]),
        show: (i) => ctx.locate(report.rows[i].ids),
        confirm: (i) => mark(i, 'confirmed'),
        ignore: (i) => mark(i, 'ignored'),
        restore: (i) => mark(i, 'open'),
        required: () => {
          if (!report.must.length) return e.toast('在成长项详情中勾选「必须可达」');
          if (ctx.options) Object.assign(ctx.options, { scope: 'required', profileId: filter.profileId });
          else Object.assign(ctx.defaults, { scope: 'required', profileId: filter.profileId });
          ctx.found = null;
          ctx.show('routes');
        },
        edit: (i) => {
          const t = report.rows[i].target;
          if (t.kind === 'growthCurves' || t.kind === 'growthTracks') {
            ctx.d.close();
            e.actions[t.kind === 'growthTracks' ? 'track' : 'curveView'](t.id);
            return;
          }
          const parent = P.owners[t.kind];
          const id = parent ? a[t.kind].get(t.id)?.[parent[0]] : t.id;
          if (t.kind === 'growthChecks') {
            ctx.caseId = id;
            ctx.show('cases');
            return;
          }
          e.manageWalk(
            parent?.[1] || t.kind,
            () => {
              ctx.found = null;
              ctx.show('issues', true);
            },
            id
          );
        }
      },
      Object.fromEntries(
        Object.keys(filter).map((k) => [
          k,
          (value) => {
            filter[k] = value;
            if (k === 'profileId') ctx.show('issues');
            else draw();
          }
        ])
      )
    );
    draw();
  };
})();
