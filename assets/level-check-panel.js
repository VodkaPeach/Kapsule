'use strict';
(() => {
  const L = window.LD,
    { esc, $ } = K;
  const { hook, btn, primary, note, xy, placed } = L;
  const fmtPoint = (p) => (p ? '(' + p.map((v) => L.fmt(v, 2)).join(', ') + ')' : '');
  function install(e) {
    const { ui, actions } = e;
    const active = () => ui.dock === 'checks';
    let run = 0;
    async function check() {
      const id = ++run;
      const a = (ui.report = { sc: e.sc, issues: [], running: true });
      const alive = () => active() && run === id;
      e.renderDock();
      try {
        const it = e.checkReport?.() || L.spatialChecks(e.sc);
        const issues = await L.chunks(
          it,
          (progress) => {
            const el = $('#ld-bottom [role=status]');
            if (el)
              el.textContent =
                (progress.step || '检查生成条件') + ' · ' + progress.count + ' / ' + progress.size;
          },
          alive
        );
        if (alive()) a.issues = issues;
      } catch (err) {
        a.error = err.message;
      }
      if (!alive()) return;
      a.running = false;
      e.renderDock();
      e.invalidate();
    }
    function cancel() {
      run++;
      ui.report.running = false;
      ui.report.error = '已取消检查';
      e.renderDock();
    }
    function jump(issue) {
      if (!issue) return;
      const id = issue.objectId,
        selected = id ? [id] : [];
      const report = ui.report;
      if (issue.floorId !== ui.floorId || ui.view !== 'plane') {
        e.go(issue.levelId, issue.floorId, selected, true);
        if (report) {
          ui.report = { ...report, sc: e.sc };
          ui.dock = 'checks';
        }
      } else {
        e.rememberPosition();
        e.select(selected, false);
        e.host.dismiss();
      }
      ui.problem = issue;
      const r = e.routes().find((r) => r.id === issue.routeId);
      if (r) ui.routeId = r.id;
      const o = e.sc.map.get(id),
        p = issue.point || (placed(o || {}) && xy(o));
      if (p)
        e.setPose({ x: p[0], y: p[1], z: Math.min(L.maxScale, Math.max(18 / e.sc.level.grid, e.camera().z)) });
      if (!active()) {
        ui.report = { sc: e.sc, issues: [issue], single: true };
        e.openDock('checks');
      } else e.render();
    }
    e.jumpIssue = jump;
    e.docks.checks = {
      name: '检查',
      icon: 'check',
      height: 205,
      enter: () => {
        if (!ui.report?.single) check();
      },
      leave: () => {
        run++;
        delete ui.report;
        delete ui.problem;
      },
      stale: () => ui.report?.sc !== e.sc,
      html: () => {
        const a = ui.report;
        if (!a || a.running)
          return (
            '<div class="ld-toolbar"><span role="status">检查中…</span>' +
            btn('abortChecks', '取消', 'close') +
            '</div>'
          );
        const title = e.reportTitle?.(a) || e.sc.floor.name + ' · 位置、路线与首波生成';
        const status =
          a.error ||
          (a.single
            ? '定位到问题点'
            : title +
              (a.issues.length ? (e.reportTitle ? '' : ' · ' + a.issues.length + ' 项') : ' · 未发现问题'));
        const rows = e.filterIssues?.(a.issues) || a.issues;
        const indices = new Map(a.issues.map((v, i) => [v, i]));
        return (
          '<div class="ld-toolbar">' +
          primary('checkNow', a.single ? '检查全部' : '重新检查', 'reset') +
          note(status) +
          (e.reportTools?.(a) || '') +
          '</div>' +
          (rows.length || !a.issues.length ? '' : note('当前筛选没有匹配项。')) +
          rows
            .map((issue) => {
              const i = indices.get(issue);
              return (
                '<div class="ld-dock-row ld-issue ' +
                (ui.problem === issue ? 'ld-active' : '') +
                '">' +
                (e.issueBadge?.(issue) || '') +
                btn('issue', issue.message, 'pin', i, issue.severity === 'error' ? 'danger' : '') +
                note(issue.detail + ' ' + fmtPoint(issue.point)) +
                (issue.routeId ? btn('routePoints', '编辑路线', 'route', issue.routeId) : '') +
                (issue.generatorId ? btn('generator', '调整生成', 'tiles', issue.generatorId) : '') +
                (e.issueActions?.(issue, i) || '') +
                '</div>'
              );
            })
            .join('')
        );
      }
    };
    Object.assign(actions, {
      checks: () => (active() ? e.closeDock() : e.openDock('checks')),
      checkNow: () => {
        delete ui.problem;
        check();
      },
      abortChecks: cancel,
      issue: (i) => jump(ui.report.issues[i])
    });
    e.quickActions.checks = { label: '检查', icon: 'check' };
    hook(
      e,
      'modes',
      () => btn('checks', '检查', 'check', '', 'ld-launch ' + L.on(active()), '检查关卡'),
      'html'
    );
    hook(e, 'paintExtra', (g, c, opt) => {
      const issue = ui.problem;
      if (!active() || opt.readOnly || !issue) return;
      if (issue.routeId) {
        const r = e.routes().find((r) => r.id === issue.routeId);
        if (r) L.drawRoute(g, c, opt.t, r, { highlight: true });
      }
      if (!issue.point) return;
      const [x, y] = c.screen(issue.point);
      g.save();
      g.beginPath();
      g.arc(x, y, 12, 0, Math.PI * 2);
      g.lineWidth = 5;
      g.strokeStyle = opt.t.paper;
      g.stroke();
      g.strokeStyle = '#d74734';
      g.lineWidth = 2.5;
      g.stroke();
      g.fillStyle = g.strokeStyle;
      g.beginPath();
      g.arc(x, y, 2, 0, Math.PI * 2);
      g.fill();
      g.restore();
    });
  }
  hook(
    L,
    'previewExtra',
    (c) => {
      const d = c.result.levelDesign,
        objects = L.byId(d.objects),
        routes = L.byId(d.routes),
        items = L.byId(c.result.items),
        rows = [];
      for (const a of items.values())
        if (c.included.items.has(a.id) && a.appearance?.ranges?.length)
          rows.push(a.title + ' · 共享范围 ' + a.appearance.ranges.map((v) => v.name).join('、'));
      for (const o of d.objects)
        if (c.included.objects.has(o.id) && o.ranges?.length)
          rows.push(
            L.title(o, items) +
              ' · 局部范围 ' +
              o.ranges.map((v) => (v.disabled ? '停用 ' + v.id : v.name)).join('、')
          );
      for (const r of d.routes)
        if (c.included.routes.has(r.id))
          rows.push(
            '路线 · ' +
              r.name +
              ' · ' +
              L.routeModes[r.mode || 'once'] +
              ' · ' +
              r.points.length +
              ' 点 · 默认速度 ' +
              (r.speed || 1)
          );
      for (const p of d.patrols)
        if (c.included.patrols.has(p.id))
          rows.push(
            '巡逻 · ' +
              L.title(objects.get(p.objectId), items) +
              ' → ' +
              routes.get(p.routeId).name +
              ' · 快进 ' +
              (p.offset ?? routes.get(p.routeId).offset ?? 0) +
              ' 秒'
          );
      for (const a of d.generators)
        if (c.included.generators.has(a.id))
          rows.push(
            '生成器 · ' +
              a.name +
              ' · ' +
              L.spawnSources[a.source || 'point'] +
              ' · ' +
              L.spawnTriggers[a.trigger || 'start'] +
              ' · 种子 ' +
              (a.seed ?? 0)
          );
      return rows.length
        ? '<details class="ld-plan-preview" open><summary>感知、巡逻与生成 · ' +
            rows.length +
            '</summary><ul>' +
            rows.map((t) => '<li>' + esc(t) + '</li>').join('') +
            '</ul></details>'
        : '';
    },
    'html'
  );
  L.modules.push(install);
})();
