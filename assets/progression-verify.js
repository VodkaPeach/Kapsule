'use strict';
(() => {
  const P = window.PG,
    { btn, ib, bind, dialog, row, heading, note, esc, check } = P.ui;
  const tabs = { routes: '找路线', issues: '设计检查', cases: '验证用例', compare: '记录对比' };
  const pages = (P.ui.verifyPages = {});
  function showJob(root, job, progress, finish) {
    let frame;
    const status = document.createElement('div');
    status.className = 'pg-job';
    status.innerHTML = '<div role="status"></div>' + btn('pause', '暂停', 'pause') + btn('cancel', '取消');
    root.querySelector('[data-result]').replaceChildren(status);
    const label = status.firstElementChild;
    const form = root.querySelector('fieldset');
    if (form) form.disabled = true;
    function tick() {
      if (!status.isConnected || !root.closest('dialog')?.open) return job.cancel();
      const r = job.step(7);
      if (job.done) {
        if (form) form.disabled = false;
        finish(r);
        return;
      }
      label.textContent = (job.paused ? '已暂停 · ' : '') + progress(r);
      if (!job.paused) frame = requestAnimationFrame(tick);
    }
    bind(status, {
      pause: (_, b) => {
        cancelAnimationFrame(frame);
        if (job.paused) job.resume();
        else job.pause();
        b.textContent = job.paused ? '继续' : '暂停';
        tick();
      },
      cancel: () => {
        cancelAnimationFrame(frame);
        job.cancel();
        tick();
      }
    });
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      job.cancel();
    };
  }
  P.ui.showGrowthJob = showJob;
  P.ui.verifyValue = (v) =>
    v === true ? '是' : v === false ? '否' : v === undefined || v === null ? '未设置' : String(v);
  P.ui.verifyPlace = (a, id) =>
    [a.caption('growthGraphs', a.growthItems.get(id)?.graphId), a.caption('growthItems', id)]
      .filter(Boolean)
      .join(' / ');
  P.ui.verifyStatus = (status, text) =>
    '<strong class="pg-verdict" data-outcome="' + esc(status) + '">' + esc(text) + '</strong>';
  P.modules.push((e) => {
    const { ui } = e;
    const open = (tab = 'routes', defaults = {}) => {
      if (ui.walk) return;
      const d = dialog('成长验证', '', 'pg-verify');
      const root = d.querySelector('.pg-content'),
        nav = document.createElement('div');
      nav.className = 'pg-verify-tabs';
      root.before(nav);
      const ctx = {
        e,
        d,
        get a() {
          return e.a.root || e.a;
        },
        defaults,
        show,
        locate(ids, id = ids[0]) {
          d.close();
          ui.tab = 'items';
          ui.search = '';
          ui.trace = ids.length > 1 ? new Set(ids) : null;
          if (id) e.jump(id);
          e.hint(ui.trace ? '已高亮 ' + ids.length + ' 项，点击目录中的成长项可跨图查看。' : '');
        }
      };
      function show(next = tab, keep = false) {
        const scroll = keep ? root.scrollTop : 0;
        ctx.stop?.();
        ctx.stop = null;
        tab = next;
        nav.innerHTML = Object.entries(tabs)
          .map(([id, text]) => btn('tab', text, '', id, 'pg-flat', '', 'aria-pressed="' + (id === tab) + '"'))
          .join('');
        const view = document.createElement('div');
        view.className = 'pg-verify-page';
        view.dataset.page = tab;
        ctx.view = view;
        root.replaceChildren(view);
        pages[tab](ctx);
        root.scrollTop = scroll;
      }
      d.addEventListener('close', () => ctx.stop?.());
      bind(nav, { tab: (id) => show(id) });
      show();
      return d;
    };
    e.openVerify = open;
    e.actions.verify = (id) => open(id || 'routes');
    e.top.splice(1, 0, () => btn('verify', '验证', 'inspect', '', 'pg-verify-launch', '成长验证'));
    e.tools.push(() => ib('verify', '成长验证', 'inspect', '', 'pg-verify-compact'));
    e.sections.push((n) =>
      row(check('must', '必须可达', n.required, n.id), btn('verify', '查找路线', 'route', 'routes'))
    );
    e.fields.must = (value, id) =>
      e.edit(() => {
        const n = e.a.growthItems.get(id);
        if (value) n.required = true;
        else delete n.required;
      });
    const old = e.highlightEdge;
    e.highlightEdge = (link) =>
      old?.(link) ||
      !!(ui.trace?.has(link.c.targetId) && ui.trace.has(e.a.growthPaths.get(link.c.pathId)?.itemId));
    let cache;
    e.syncs.push(() => {
      cache = null;
    });
    e.graphSummary = (g) => {
      if (!cache) {
        try {
          cache = new Map();
          const a = e.a.root || e.a;
          for (const row of P.auditGrowth(a).rows)
            if (row.status === 'open') {
              const graphIds = new Set(row.ids.map((id) => a.growthItems.get(id)?.graphId));
              for (const id of graphIds) {
                if (!cache.has(id)) cache.set(id, { error: 0, warning: 0, info: 0 });
                cache.get(id)[row.severity]++;
              }
            }
        } catch {
          return note('设计检查尚未完成');
        }
      }
      const m = cache.get(g.id);
      return note(
        m
          ? '待处理 · ' + m.error + ' 个错误，' + m.warning + ' 个警告，' + m.info + ' 个提示'
          : '设计检查 · 关联项无待处理问题',
        m?.error ? 'pg-warning' : ''
      );
    };
  });
})();
