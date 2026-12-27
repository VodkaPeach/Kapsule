'use strict';
(() => {
  const B = window.SB,
    L = window.LD,
    { esc, $, options } = K;
  const btn = (cmd, text, icon = '', v = '', cls = '', title = '', extra = '') =>
    `<button type="button" data-sb="${esc(cmd)}" data-val="${esc(v)}" class="ld-btn ${cls}" ${title ? 'title="' + esc(title) + '" aria-label="' + esc(title) + '"' : ''} ${extra}>${L.icon(icon)}${esc(text)}</button>`;
  const ib = (cmd, icon, title, v = '', cls = '', extra = '') =>
    btn(cmd, '', icon, v, 'ld-square ' + cls, title, extra);
  const primary = (cmd, text, icon = '', v = '') => btn(cmd, text, icon, v, 'ld-primary');
  const on = (v) => (v ? 'is-on' : '');
  const data = (name, k) => ' name="' + esc(name) + '" data-bfield="' + esc(name) + '" data-key="' + esc(k) + '"';
  const field = (name, label, value = '', type = 'text', k = '', extra = '') =>
    `<label class="ld-field"><span>${esc(label)}</span><input${data(name, k)} aria-label="${esc(label)}" type="${type}" ${type === 'number' ? 'step="any"' : ''} value="${esc(value)}" ${extra}></label>`;
  const area = (name, label, value = '', k = '') =>
    `<label class="ld-field"><span>${esc(label)}</span><textarea${data(name, k)} aria-label="${esc(label)}" rows="2">${esc(value)}</textarea></label>`;
  const select = (name, label, choices, value, k = '', short = false) =>
    `<label class="ld-field ${short ? 'ld-solo' : ''}">${short ? '' : '<span>' + esc(label) + '</span>'}<select${data(name, k)} aria-label="${esc(label)}" title="${esc(label)}">${options(choices, value)}</select></label>`;
  const check = (name, label, checked, k = '') =>
    `<label class="ld-check"><input type="checkbox"${data(name, k)} ${checked ? 'checked' : ''}>${esc(label)}</label>`;
  const row = (...html) => '<div class="ld-row sb-row">' + html.join('') + '</div>';
  const note = (text) => '<p class="ld-note">' + esc(text) + '</p>';
  const fill = '<span class="ld-fill"></span>';
  const section = (label, html, open = true, key = label) =>
    `<details class="ld-section" data-sb-part="${esc(key)}" ${open ? 'open' : ''}><summary>${esc(label)}</summary>${html}</details>`;
  const pairs = (rows) => rows.map((a) => [a.id, a.title || a.name]);
  const form = (title, html, accept, submit = '确定') => {
    const f = K.form(title, html, accept, Array.isArray(submit) ? submit : [['ok', submit]]);
    f.closest('dialog').classList.add('ld-dialog', 'sb-dialog');
    const first = f.querySelector('input:not([type=checkbox]),textarea');
    first?.select();
    return f;
  };
  const ask = (title, label, value, fn, submit = '确定', help = '') =>
    form(
      title,
      field('value', label, value, 'text', '', 'required') + (help ? note(help) : ''),
      ({ value }) => {
        if (!value.trim()) return '请填写' + label;
        fn(value.trim());
      },
      submit
    );
  const dialog = (title, html, cls = '') => {
    const d = L.dialog(title, html, 'sb-dialog ' + cls);
    return d;
  };
  const mini = () => matchMedia('(max-width:960px)').matches;
  const heading = (name, actions = '') =>
    '<div class="sb-heading"><strong>' + esc(name) + '</strong>' + fill + actions + '</div>';
  const short = (text, n = 20) => (text.length > n ? text.slice(0, n - 1) + '…' : text);

  function initial() {
    return {
      planId: '',
      machineId: '',
      ids: new Set(),
      lines: new Set(),
      mark: '',
      tab: 'plans',
      detail: '',
      subject: '',
      instance: '',
      view: 'graph',
      tool: 'select',
      multi: false,
      continuous: false,
      snap: true,
      map: false,
      auto: true,
      grid: true,
      guides: true,
      density: 'normal',
      labels: 'event',
      showNotes: true,
      filter: '',
      query: '',
      group: '',
      used: false,
      tableQuery: '',
      bottom: '',
      height: 230,
      tabs: [],
      pins: [],
      chartViews: new Map(),
      split: null,
      closedTab: '',
      lastTrace: null,
      poses: new Map(),
      trail: [],
      recent: [],
      favorites: [],
      collapsed: new Set(),
      folds: new Map(),
      mode: '',
      space: false,
      origin: '',
      editing: false,
      clipboard: null,
      run: null,
      runValues: new Map(),
      runEvent: null,
      advance: 0,
      highlight: 'all'
    };
  }
  const savedKeys = [
    'planId',
    'machineId',
    'tab',
    'view',
    'snap',
    'map',
    'auto',
    'grid',
    'guides',
    'density',
    'labels',
    'showNotes',
    'height',
    'recent',
    'favorites',
    'tabs',
    'pins',
    'subject'
  ];
  function createEditor(host) {
    const ui = initial(),
      area = $('#behavior-area'),
      bar = $('#behavior-tools');
    const e = {
      host,
      ui,
      area,
      bar,
      actions: {},
      changes: {},
      stage: $('#sb-stage'),
      board: $('#sb-board'),
      active: () => !area.hidden,
      toast: host.toast
    };
    let initialized = false,
      queued = false,
      pressing = false,
      wait = 0,
      viewKey;
    // A project switch changes host.project() before this editor receives reset(). Keep the old view with its owner.
    function remember() {
      if (!initialized) return;
      const saved = Object.fromEntries(savedKeys.map((k) => [k, ui[k]]));
      try {
        localStorage.setItem(
          viewKey,
          JSON.stringify({
            ...saved,
            ids: [...ui.ids],
            lines: [...ui.lines],
            poses: [...ui.poses],
            collapsed: [...ui.collapsed]
          })
        );
      } catch {}
    }
    function restore() {
      if (initialized) return;
      initialized = true;
      viewKey = 'kapsule.behavior.view.' + host.project();
      try {
        const saved = JSON.parse(localStorage.getItem(viewKey));
        if (!saved) return;
        for (const k of savedKeys)
          if (Object.hasOwn(saved, k) && typeof saved[k] === typeof ui[k]) ui[k] = saved[k];
        ui.poses = new Map(saved.poses.filter(([, a]) => [a.x, a.y, a.z].every(Number.isFinite) && a.z > 0));
        for (const k of ['ids', 'lines', 'collapsed']) ui[k] = new Set(saved[k]);
      } catch {}
    }
    function sync() {
      restore();
      const s = (e.s = host.get()),
        d = (e.d = s.behavior);
      if (e.lastDesign !== d) {
        e.lastDesign = d;
        ui.run = null;
        ui.runValues = new Map();
        e.checkCache = new Map();
        e.resetCharts?.();
      }
      e.owners = B.owners(d);
      e.caps = B.byId(s.items);
      e.groups = B.byId(s.groups);
      if (!e.caps.has(ui.subject)) ui.subject = '';
      if (ui.origin === 'graph' && !e.caps.has(ui.originCapsule)) ui.origin = '';
      e.instance = s.levelDesign.objects.find((o) => o.id === ui.instance && o.capsuleId === ui.subject);
      if (!e.instance) ui.instance = '';
      const plan = (e.plan = B.find(d.behaviorPlans, ui.planId) || d.behaviorPlans[0]);
      ui.planId = plan?.id || '';
      e.machines = B.ordered(d.machines.filter((m) => m.planId === ui.planId));
      const m = (e.machine =
        B.find(e.machines, ui.machineId) || B.find(e.machines, plan?.mainId) || e.machines[0]);
      ui.machineId = m?.id || '';
      e.view = e.views?.[B.chartType(m)];
      const sc = (e.sc = B.scene(d, ui.machineId, ui.planId));
      sc.caps = e.caps;
      sc.charts = B.byId(e.machines);
      ui.ids = new Set([...ui.ids].filter((a) => sc.stateMap.has(a)));
      ui.lines = new Set([...ui.lines].filter((a) => sc.edgeMap.has(a)));
      if (!B.find(sc.marks, ui.mark)) ui.mark = '';
      if (ui.from && !sc.stateMap.has(ui.from)) ui.from = '';
      if (ui.runEvent && !sc.inputMap.has(ui.runEvent)) ui.runEvent = null;
      if (ui.runEvent === null)
        ui.runEvent =
          sc.transitions.find((t) => t.eventId)?.eventId || sc.inputs.find((i) => i.kind === 'event')?.id || '';
      e.nodes = [...ui.ids].map((a) => sc.stateMap.get(a));
      e.edges = [...ui.lines].map((a) => sc.edgeMap.get(a));
      e.chosen = e.nodes[0] || e.edges[0] || B.find(sc.marks, ui.mark);
      e.linked = d.behaviorBindings.filter((b) => b.planId === ui.planId);
      e.mark = B.find(sc.marks, ui.mark);
      e.syncChart();
      if (ui.planId)
        ui.recent = [
          ui.planId,
          ...ui.recent.filter((id) => id !== ui.planId && B.find(d.behaviorPlans, id))
        ].slice(0, 6);
    }
    function edit(fn, msg = '') {
      if (!K.canEdit('behavior')) return false;
      const current = host.get();
      const next = { ...current, behavior: structuredClone(current.behavior), items: current.items.slice() };
      try {
        fn(next.behavior, next);
        B.propagate(next.behavior, current.behavior);
        B.reconcile(next);
        B.validate(next);
      } catch (error) {
        host.toast(error.message);
        for (const root of area.querySelectorAll('[id]')) if (root._markup) root._markup = null;
        sync();
        render();
        return false;
      }
      const commit = () => {
        const interrupted = !!ui.run;
        host.commit(next);
        ui.run = null;
        ui.runValues = new Map();
        if (interrupted && ui.bottom === 'run') ui.bottom = '';
        sync();
        render();
        if (msg || interrupted)
          host.toast(msg + (msg && interrupted ? ' · ' : '') + (interrupted ? '设计已修改，请重新推演' : ''));
        document.querySelector('.sb-config[open]')?.refresh?.();
        return true;
      };
      if (e.approveChange?.(current, next, commit)) return true;
      return commit();
    }
    const identity = () =>
      [ui.machineId, ui.detail, ui.inputId, ...ui.ids, ...ui.lines, ui.mark, e.chartItem?.id].join('/');
    function replace(selector, html, scope = '') {
      const root = typeof selector === 'string' ? $(selector) : selector;
      if (root._markup === html && root._scope === scope) return;
      const active = document.activeElement,
        focused = root.contains(active) && active.dataset.bfield;
      const scrolls = [root, ...root.querySelectorAll('[data-scroll]')].map((n) => [n.scrollLeft, n.scrollTop]);
      const index = focused ? [...root.querySelectorAll('[data-bfield]')].indexOf(active) : -1;
      for (const el of root.querySelectorAll('[data-sb-part]'))
        ui.folds.set(root.id + '/' + root._scope + '/' + el.dataset.sbPart, el.open);
      if (root._scope !== scope && scope) scrolls.length = 0;
      root._markup = html;
      root._scope = scope;
      root.innerHTML = html;
      for (const el of root.querySelectorAll('[data-sb-part]')) {
        const key = root.id + '/' + scope + '/' + el.dataset.sbPart;
        if (ui.folds.has(key)) el.open = ui.folds.get(key);
      }
      if (index >= 0) {
        const inputs = [...root.querySelectorAll('[data-bfield]')];
        const same = (x) => x?.dataset.bfield === focused && x.dataset.key === active.dataset.key;
        const next = same(inputs[index]) ? inputs[index] : inputs.find(same);
        if (next) {
          next.focus({ preventScroll: true });
          if (active.selectionStart != null && next.setSelectionRange)
            next.setSelectionRange(active.selectionStart, active.selectionEnd);
        }
      }
      [root, ...root.querySelectorAll('[data-scroll]')].forEach((n, i) => {
        const [x, y] = scrolls[i] || [0, 0];
        n.scrollLeft = x;
        n.scrollTop = y;
      });
    }
    function render() {
      if (!e.active()) return;
      if (pressing) {
        queued = true;
        return;
      }
      queued = false;
      e.panes();
      e.toolbar();
      e.library();
      e.inspector();
      e.bottom();
      const table = !e.view && ui.view === 'list' && !!e.machine;
      e.stage.hidden = table || !!e.view;
      $('#sb-chart').hidden = !e.view;
      $('#sb-table').hidden = !table;
      if (e.view) e.drawChart();
      else if (table) e.table();
      else e.graph();
      e.status();
      remember();
    }
    function select(ids = [], lines = [], mark = '', reveal = false) {
      Object.assign(ui, { ids: new Set(ids), lines: new Set(lines), mark, detail: '', filter: '' });
      if (reveal) host.reveal('right');
      sync();
      render();
    }
    function goto(planId, machineId = '', keep = false) {
      if (keep) trail();
      e.rememberChart();
      Object.assign(ui, {
        planId,
        machineId,
        run: null,
        runEvent: null,
        runValues: new Map(),
        tool: 'select',
        from: '',
        view: 'graph',
        tableQuery: '',
        highlight: 'all',
        bottom: ui.bottom === 'run' ? '' : ui.bottom
      });
      select();
    }
    function trail() {
      ui.trail.push({
        subject: ui.subject,
        instance: ui.instance,
        origin: ui.origin,
        planId: ui.planId,
        machineId: ui.machineId,
        ids: [...ui.ids],
        lines: [...ui.lines],
        mark: ui.mark,
        view: ui.view,
        pose: structuredClone(ui.poses.get(ui.machineId))
      });
      if (ui.trail.length > 50) ui.trail.shift();
    }
    function back() {
      const v = ui.trail.pop();
      if (!v) return;
      if (v.pose) ui.poses.set(v.machineId, v.pose);
      ui.subject = v.subject;
      ui.instance = v.instance;
      ui.origin = v.origin;
      goto(v.planId, v.machineId);
      ui.view = v.view;
      select(v.ids, v.lines, v.mark);
    }
    function locate(m, key = '', kind = 'states') {
      const machine = B.find(e.d.machines, m);
      if (!machine) return;
      if (kind === 'behaviorSteps') {
        const step = B.find(e.d.behaviorSteps, key);
        if (step) {
          kind = step.stateId ? 'states' : 'transitions';
          key = step.stateId || step.transitionId;
        }
      }
      trail();
      goto(machine.planId, m);
      if (e.view) {
        e.pickChart(kind, key, false, true);
        host.dismiss();
        return;
      }
      const edge = kind === 'transitions' && e.sc.edgeMap.get(key);
      select(kind === 'states' ? [key] : [], edge ? [key] : [], kind === 'behaviorMarks' ? key : '');
      if (e.chosen) e.fit(edge ? [edge.from, edge.to] : [key]);
      host.dismiss();
    }
    function draw() {
      sync();
      render();
    }
    function leave() {
      e.cancel?.();
      e.closeMenu?.();
      ui.space = false;
      pressing = false;
      e.rememberChart();
      remember();
      // Rebuild indexes after other editors touched references, but keep the current simulation step.
      e.checkCache = new Map();
      e.resetCharts?.();
      e.resetGraphics?.();
    }
    function reset() {
      leave();
      initialized = false;
      for (const k of Object.keys(ui)) delete ui[k];
      Object.assign(ui, initial());
      e.lastDesign = null;
      e.resetGraphics?.();
    }
    function open(capsuleId, objectId = '') {
      restore();
      ui.origin = objectId ? 'level' : 'graph';
      ui.originCapsule = capsuleId;
      ui.instance = objectId;
      ui.subject = capsuleId;
      ui.bottom = '';
      ui.tab = 'plans';
      const s = host.get(),
        o = B.find(s.levelDesign.objects, objectId);
      const p = o ? B.effective(s, o).plan?.id : B.defaultPlan(s.behavior, capsuleId);
      ui.planId = p || ui.planId;
      ui.machineId = '';
      ui.ids.clear();
      ui.lines.clear();
      ui.mark = '';
      ui.detail = objectId ? 'instance' : 'subject';
      ui.view = 'graph';
      ui.run = null;
      ui.trail = [];

    }
    function imported(c) {
      restore();
      const d = host.get().behavior,
        own = B.owners(d);
      const changed = c.changes.find((a) => B.collections.includes(a.k) && a.after && a.action !== '复用');
      ui.planId =
        (changed && own.plan(changed.k, changed.after)) || [...c.included.behaviorPlans][0] || ui.planId;
      ui.machineId = (changed && own.chart(changed.k, changed.after)) || '';
      ui.ids.clear();
      ui.lines.clear();
      ui.view = 'graph';
      ui.bottom = '';
      ui.detail = '';
      ui.instance = '';
      ui.origin = '';
      const m = B.find(d.machines, ui.machineId || B.find(d.behaviorPlans, ui.planId)?.mainId);
      if (m?.initialId) ui.ids.add(m.initialId);
      ui.subject = d.behaviorBindings.find((a) => a.planId === ui.planId)?.capsuleId || '';
    }
    function bind(root) {
      root.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-sb]');
        if (b && !b.disabled && root.contains(b)) e.actions[b.dataset.sb]?.(b.dataset.val || '', b, ev);
      });
      root.addEventListener('change', (ev) => {
        const el = ev.target,
          action = e.changes[el.dataset.bfield];
        if (!action) return;
        if (!el.checkValidity()) {
          el.reportValidity();
          el.value = el.defaultValue;
          return;
        }
        const v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? el.valueAsNumber : el.value;
        if (el.type === 'number' && !Number.isFinite(v)) {
          el.value = el.defaultValue;
          return;
        }
        action(v, el.dataset.key, el);
      });
      root.addEventListener(
        'pointerdown',
        (ev) => {
          pressing = !!ev.target.closest('[data-sb],select,summary,label,input,textarea');
        },
        true
      );
    }
    Object.assign(e, {
      sync,
      edit,
      replace,
      render,
      select,
      goto,
      trail,
      back,
      locate,
      draw,
      identity,
      remember,
      bind
    });
    for (const install of B.modules) install(e);
    for (const root of [area, bar]) bind(root);
    const release = () => {
      pressing = false;
      if (queued) {
        clearTimeout(wait);
        wait = setTimeout(render, 0);
      }
    };
    for (const ev of ['pointercancel', 'pointerup', 'blur']) window.addEventListener(ev, release, true);
    new ResizeObserver(() => {
      if (e.active() && !e.stage.hidden) e.resize();
    }).observe(e.stage);
    new MutationObserver(() => {
      if (e.active()) e.theme();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    window.addEventListener('pagehide', remember);
    return {
      draw,
      leave,
      reset,
      open,
      locate(t, from) {
        ui.query = ui.tableQuery = '';
        ui.instance = '';
        ui.origin = '';
        if (t.kind === 'behaviorBindings' || t.kind === 'behaviorOverrides') {
          open(t.row.capsuleId, t.row.objectId);
          ui.origin = ['graph','level'].includes(from) ? from : '';
          if (t.planId) ui.planId = t.planId;
          return draw();
        }
        if (!t.machineId) return;
        if (['states', 'transitions', 'behaviorSteps', 'behaviorMarks'].includes(t.kind)) {
          locate(t.machineId, t.id, t.kind);
          if (t.bookmark) e.setPose({ x: t.row.x, y: t.row.y, z: t.row.zoom || 1 }, true);
          return;
        }
        goto(t.planId, t.machineId);
        if (t.position) e.setPose(t.position);
        if (t.kind === 'behaviorInputs') {
          ui.inputId = t.id;
          ui.detail = 'input';
          host.reveal('right');
          draw();
        }
      },
      imported,
      checkTask: e.checkTask,
      completeTask: e.completeTask,
      ...K.scene(() => { restore(); return ui; },
        [...savedKeys, 'ids', 'lines', 'mark', 'instance', 'poses', 'collapsed', 'detail', 'split', 'folds'].join(' '),
        'query filter group used tableQuery origin originCapsule bottom'),
      lost: point => (point.instance && !ui.instance) || point.ids?.some(id => !ui.ids.has(id)),
      useCapsule: e.useCapsule,
      current() {
        if (ui.ids.size + ui.lines.size > 1) return { name: `已选 ${ui.ids.size + ui.lines.size} 项` };
        const refs = e.linked?.map(b => b.capsuleId) || [];
        const context = { plan: ui.planId, objectId: e.instance?.id };
        if (e.chosen)
          return K.paneObject(
            ui.ids.size ? 'states' : ui.lines.size ? 'transitions' : 'behaviorMarks',
            e.chosen,
            refs,
            { ...context, fallback: e.machine?.name }
          );
        if (e.instance && ui.detail === 'instance')
          return K.paneObject('objects', e.instance, [ui.subject], {
            ...context,
            name: [e.instance.name, e.plan?.name].filter(Boolean).join(' · ')
          });
        return (
          K.paneObject('machines', e.machine, refs, {
            ...context,
            name: [...new Set([e.plan?.name, e.machine?.name])].filter(Boolean).join(' · ')
          }) || K.paneObject('behaviorPlans', e.plan, refs, context)
        );
      },
      selection: () => ({
        ids: [...(e.view ? e.v.ids : ui.ids)],
        behaviorPlans: ui.planId,
        machines: ui.machineId
      })
    };
  }
  Object.assign(B, {
    modules: [],
    btn,
    ib,
    primary,
    on,
    field,
    area,
    select,
    check,
    row,
    note,
    fill,
    section,
    pairs,
    form,
    ask,
    dialog,
    mini,
    heading,
    short,
    createEditor
  });
})();
