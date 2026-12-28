'use strict';
(() => {
  const P = window.PG,
    { esc, options } = K,
    { icon } = window.LD;
  const narrow = () => matchMedia('(max-width: 960px)').matches;
  const btn = (cmd, label, ic = '', val = '', cls = '', title = '', extra = '') =>
    `<button type="button" data-pg="${esc(cmd)}" data-value="${esc(val)}" class="pg-btn ${cls}" ${title ? 'aria-label="' + esc(title) + '" title="' + esc(title) + '"' : ''} ${extra}>${icon(ic)}${esc(label)}</button>`;
  const ib = (cmd, title, ic, val = '', cls = '', extra = '') =>
    btn(cmd, '', ic, val, 'pg-icon ' + cls, title, extra);
  const row = (...html) => '<div class="pg-row">' + html.join('') + '</div>';
  const note = (text, cls = '') => '<p class="pg-note ' + cls + '">' + esc(text) + '</p>';
  const heading = (title, actions = '') =>
    `<div class="pg-heading"><strong>${esc(title)}</strong>${actions}</div>`;
  const attrs = (key, val) => `name="${esc(key)}" data-field="${esc(key)}" data-key="${esc(val)}"`;
  const input = (key, label, value, type = 'text', val = '', extra = '') =>
    `<label class="pg-field"><span>${esc(label)}</span><input ${attrs(key, val)} aria-label="${esc(label)}" type="${type}" value="${esc(value)}" ${extra}></label>`;
  const select = (key, label, pairs, value, val = '', extra = '') =>
    `<label class="pg-field"><span>${esc(label)}</span><select ${attrs(key, val)} aria-label="${esc(label)}" ${extra}>${options(pairs, value)}</select></label>`;
  const check = (key, label, on = false, val = '1') =>
    `<label class="pg-check"><input type="checkbox" ${attrs(key, val)} value="${esc(val)}" ${on ? 'checked' : ''}>${esc(label)}</label>`;
  const memo = (key, label, value, rows = 3, val = '') =>
    `<label class="pg-field"><span>${esc(label)}</span><textarea ${attrs(key, val)} aria-label="${esc(label)}" rows="${rows}">${esc(value)}</textarea></label>`;
  const pairs = (rows) => rows.map((r) => [r.id, r.name || r.title]);
  const form = (title, body, accept, label = '确定') => {
    const f = K.form(title, body, accept, typeof label === 'string' ? [['ok', label]] : label);
    f.closest('dialog').classList.add('pg-dialog');
    return f;
  };
  function dialog(title, html, cls = '') {
    const d = document.createElement('dialog');
    d.className = 'pg-dialog ' + cls;
    d.setAttribute('aria-label', title);
    d.innerHTML = `<header class="modal-header"><strong>${esc(title)}</strong>${ib('close', '关闭', 'close')}</header><div class="pg-content">${html}</div>`;
    d.querySelector('[data-pg=close]').onclick = () => d.close();
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.showModal();
    return d;
  }
  function bind(root, actions, fields = {}) {
    root.addEventListener('click', (ev) => {
      const el = ev.target.closest('[data-pg]');
      if (el && !el.disabled && !ev.defaultPrevented) actions[el.dataset.pg]?.(el.dataset.value, el, ev);
    });
    root.addEventListener('change', (ev) => {
      const el = ev.target,
        k = el.dataset.field;
      if (!k || !fields[k]) return;
      if (!el.checkValidity()) {
        el.reportValidity();
        return;
      }
      const v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? el.valueAsNumber : el.value;
      fields[k](v, el.dataset.key, el);
    });
  }
  function initial() {
    return {
      graphId: '',
      view: 'graph',
      tab: 'capsules',
      poses: new Map(),
      selected: new Set(),
      pathId: '',
      density: 'auto',
      tool: 'select',
      search: '',
      snap: true,
      placing: '',
      link: '',
      past: [],
      folded: new Set()
    };
  }
  function createEditor(host) {
    const { $ } = K,
      area = $('#progression-area'),
      bar = $('#progression-tools'),
      board = $('#pg-board');
    const ui = initial(),
      actions = {},
      fields = {};
    const e = {
      area,
      bar,
      board,
      ui,
      host,
      actions,
      fields,
      active: () => !area.hidden,
      toast: host.toast,
      views: { graph: '成长图' },
      view: {},
      tabContent: {},
      extras: [],
      tabs: { capsules: '胶囊库', items: '成长项' },
      left: $('#pg-left'),
      right: $('#pg-right'),
      other: $('#pg-other'),
      bottom: $('#pg-bottom'),
      main: $('#pg-main'),
      status: $('#pg-status'),
      toolbar: $('#pg-actions'),
      empty: $('#pg-empty'),
      hotkeys: [],
      resets: [],
      leaves: [],
      syncs: [],
      beforeChange: []
    };
    function pick() {
      const base = e.a.root || e.a;
      let a = base;
      ui.selected = new Set([...ui.selected].filter((key) => a.growthItems.get(key)?.graphId === ui.graphId));
      e.item = a.growthItems.get([...ui.selected].at(-1));
      e.a = a = e.selectionIndex?.(base, e.item) || base;
      e.path = a.paths(e.item?.id).find((p) => p.id === ui.pathId) || a.paths(e.item?.id)[0];
      ui.pathId = e.path?.id || '';
    }
    let walk, snapshot;
    function sync() {
      e.s = host.get();
      if (ui.walk !== walk) {
        walk = ui.walk;
        snapshot = walk && K.playback.capture(e.s, ({ progression, items, groups, levelDesign }) => ({
          progression: { ...progression, growthRuns: [] },
          items,
          groups,
          levelDesign: { ...levelDesign, runs: [] }
        }));
      }
      if (walk && (walk.changed = snapshot.changed(e.s))) {
        const progression = { ...snapshot.data.progression, growthRuns: e.s.progression.growthRuns };
        e.s = { ...e.s, ...snapshot.data, progression };
      }
      e.d = e.s.progression;
      e.a = P.index(e.s);
      e.graph = e.a.growthGraphs.get(ui.graphId) || e.d.growthGraphs[0];
      ui.graphId = e.graph?.id || '';
      e.nodes = e.a.nodes(ui.graphId);
      if (!e.a.items.has(ui.placing)) ui.placing = '';
      if (!e.a.growthItems.has(ui.link)) ui.link = '';
      pick();
      for (const fn of e.syncs) fn();
    }
    function edit(fn, touch = true) {
      if (!K.canEdit('progression')) return false;
      if (e.beforeChange.some((f) => f() === false)) return false;
      host.commit((s) => {
        fn(s.progression, s);
        if (touch && e.graph) e.graph.updated = Date.now();
      });
      draw();
      return true;
    }
    function focus(ids, center = false) {
      ui.selected = new Set(ids);
      pick();
      if (center && e.item) {
        ui.revealed = e.item.zoneId;
        e.center(e.item);
      }
      e.onSelection?.();
      e.refreshCards();
      render();
    }
    function open(id, selected = [], center = false) {
      if (ui.graphId !== id) {
        ui.placing = ui.link = ui.search = '';
        ui.tool = 'select';
      }
      if (ui.view === 'graph') board.hidden = false;
      ui.graphId = id;
      ui.selected = new Set(selected);
      host.dismiss();
      sync();
      if (center && e.item) {
        ui.revealed = e.item.zoneId;
        e.center(e.item);
      }
      render();
    }
    function jump(key) {
      const n = e.a.growthItems.get(key);
      if (!n) return;
      ui.past.push({ id: ui.graphId, selected: [...ui.selected], pose: { ...e.pose() }, view: ui.view });
      if (ui.past.length > 60) ui.past.shift();
      ui.view = 'graph';
      open(n.graphId, [key], true);
    }
    function hint(message = '') {
      $('#pg-hint').textContent = message;
      $('#pg-hint').hidden = !message;
    }
    let timer = 0,
      pressed = false;
    function render() {
      if (!e.active()) return;
      if (timer) clearTimeout(timer);
      // A blur may save an edit during pointerdown. Keep the original click target until pointerup.
      if (pressed) {
        timer = setTimeout(render, 65);
        e.invalidate();
        return;
      }
      const focused = document.activeElement,
        f = focused?.dataset.field;
      const controls = () => Array.from(area.querySelectorAll('[data-field]'));
      const idx = f ? controls().indexOf(focused) : -1;
      const scrolls = [e.left, e.right, e.bottom, e.other, bar].map((el) => [
        el,
        el.scrollLeft,
        el.scrollTop
      ]);
      e.captureSelection?.();
      e.chrome();
      e.library();
      e.inspector();
      const graph = ui.view === 'graph';
      board.hidden = !graph;
      e.other.hidden = graph;
      e.toolbar.hidden = !graph;
      if (graph) e.invalidate();
      else e.view?.[ui.view]?.();
      for (const fn of e.extras) fn();
      for (const [el, x, y] of scrolls) if (el.scrollLeft !== x || el.scrollTop !== y) el.scrollTo(x, y);
      if (idx >= 0 && !focused.isConnected) {
        const next = controls()[idx];
        if (next?.dataset.field === f && next.dataset.key === focused.dataset.key)
          next.focus({ preventScroll: true });
      }
    }
    function draw() {
      sync();
      render();
    }
    function leave() {
      clearTimeout(timer);
      pressed = false;
      e.cancel?.();
      hint();
      for (const fn of e.leaves) fn();
    }
    function reset() {
      leave();
      walk = snapshot = null;
      for (const k in ui) delete ui[k];
      Object.assign(ui, initial());
      for (const fn of e.resets) fn();
    }
    Object.assign(e, { draw, sync, render, edit, focus, pick, jump, open, hint, leave, reset });
    Object.assign(actions, {
      left: () => host.reveal('left'),
      right: () => host.reveal('right'),
      dismiss: host.dismiss,
      undo: host.undo,
      redo: host.redo,
      locate: host.locate,
      jump,
      back: () => {
        const old = ui.past.pop();
        if (!old || !e.a.growthGraphs.has(old.id)) return render();
        ui.poses.set(old.id, old.pose);
        ui.view = old.view;
        if (Object.hasOwn(old, 'filter')) {
          ui.filter = old.filter;
          ui.density = old.density;
        }
        open(old.id, old.selected);
      },
      view: (k) => {
        e.cancel();
        ui.view = k;
        render();
        if (k === 'graph' && e.item) {
          ui.revealed = e.item.zoneId;
          e.center(e.item);
        }
      },
      sample: () => window.WorkspaceIO.openData(P.ship()),
      json: () =>
        window.WorkspaceIO.openProgression(
          e.graph ? { scope: 'growthGraphs', ids: [ui.graphId] } : undefined
        ),
      import: () => window.WorkspaceIO.openImport(),
      ai: () => document.querySelector('[data-exchange=ai]').click()
    });
    for (const setup of P.modules) setup(e);
    for (const root of [area, bar]) {
      bind(root, actions, fields);
      root.addEventListener(
        'pointerdown',
        (ev) => {
          pressed = !!ev.target.closest('button,input,select,textarea');
        },
        true
      );
    }
    for (const ev of ['pointerup', 'pointercancel'])
      window.addEventListener(
        ev,
        () => {
          pressed = false;
        },
        true
      );
    window.addEventListener('blur', () => {
      pressed = false;
    });
    return {
      draw,
      leave,
      reset,
      afterImport(ctx) {
        if (ctx.d.workspace !== 'progression') return;
        const first = ctx.changes.find((r) => r.k === 'growthGraphs' && r.action === '新增');
        const node = ctx.changes.find((r) => r.k === 'growthItems' && r.action !== '复用');
        const key = first?.id || node?.after?.graphId || [...ctx.included.growthGraphs][0];
        if (key && e.a.growthGraphs.has(key)) open(key);
      },
      locate(t) {
        ui.view = 'graph';
        ui.search = '';
        ui.filter = null;
        if (t.kind === 'growthCurves') return actions.curveView(t.id);
        if (t.kind === 'growthBookmarks') {
          ui.poses.set(t.graphId, { ...t.row.pose });
          ui.filter = { ...t.row.filter, capsuleId: t.row.capsuleId || '' };
          ui.density = t.row.density;
        }
        if (t.position) ui.poses.set(t.graphId, { ...t.position });
        open(t.graphId || ui.graphId, t.itemId ? [t.itemId] : [], !!t.itemId);
        if (t.itemId) host.reveal('right');
      },
      ...K.scene(ui, 'graphId view tab selected poses pathId density snap folded curve curvePage', 'search filter revealed curveQuery overlay benefit income'),
      lost: point => point.selected?.some(id => !ui.selected.has(id)),
      useCapsule: e.useCapsule,
      current() {
        if (ui.selected.size > 1) return { name: `已选 ${ui.selected.size} 项` };
        if (e.item)
          return K.paneObject('growthItems', e.item, [e.item.capsuleId], {
            name: e.item.name || e.a.items.get(e.item.capsuleId)?.title
          });
        if (ui.placing && e.a?.items.has(ui.placing))
          return K.paneObject('items', e.a.items.get(ui.placing), [ui.placing]);
        return K.paneObject('growthGraphs', e.graph);
      },
      selection: () => ({ id: ui.graphId, ids: [...ui.selected] })
    };
  }
  P.ui = {
    esc,
    options,
    icon,
    narrow,
    btn,
    ib,
    row,
    note,
    heading,
    input,
    select,
    memo,
    check,
    pairs,
    form,
    dialog,
    bind
  };
  P.createEditor = createEditor;
})();
