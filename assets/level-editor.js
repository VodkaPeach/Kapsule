'use strict';
(() => {
  const L = window.LD,
    { $, esc, options } = K;
  const btn = (cmd, label, icon = '', val = '', cls = '', title = '', extra = '') =>
    `<button type="button" class="ld-btn ${cls}" data-ld="${cmd}" data-val="${esc(val)}" ${title ? 'title="' + esc(title) + '" aria-label="' + esc(title) + '"' : ''} ${extra}>${L.icon(icon)}${esc(label)}</button>`;
  const ib = (cmd, icon, title, val = '', cls = '', extra = '') =>
    btn(cmd, '', icon, val, cls + ' ld-square', title, extra);
  const check = (key, label, on, val = '') =>
    `<label class="ld-check"><input data-bind="${key}" data-key="${esc(val)}" type="checkbox" ${on ? 'checked' : ''}>${esc(label)}</label>`;
  const field = (key, label, value, type = 'text', extra = '', val = '') =>
    `<label class="ld-field"><span>${esc(label)}</span><input aria-label="${esc(label)}" name="${key}" data-bind="${key}" data-key="${esc(val)}" type="${type}" value="${esc(value)}" ${type === 'number' ? 'step="any"' : ''} ${extra}></label>`;
  const select = (key, label, choices, v, val = '', compact = false) =>
    `<label class="ld-field ${compact ? 'ld-solo' : ''}">${compact ? '' : '<span>' + esc(label) + '</span>'}<select name="${key}" aria-label="${esc(label)}" data-bind="${key}" data-key="${esc(val)}">${options(choices, v)}</select></label>`;
  const row = (...html) => '<div class="ld-row">' + html.join('') + '</div>';
  const note = (s) => '<p class="ld-note">' + esc(s) + '</p>';
  const pairs = (rows) => rows.map((r) => [r.id, r.name || r.title]);
  const primary = (cmd, label, icon = '', v = '') => btn(cmd, label, icon, v, 'ld-primary');
  const section = (name, content, open = true, suffix = '') =>
    `<details class="ld-section" data-part="${esc(name)}" ${open ? 'open' : ''}><summary>${esc(name)}<small>${esc(suffix)}</small></summary>${content}</details>`;
  const divider = (name, actions = '') =>
    `<div class="ld-row ld-heading"><strong>${esc(name)}</strong>${actions}</div>`;
  const dismiss = () => ib('dismiss', 'close', '收起面板', '', 'ld-mobile');
  function form(title, body, accept, submit = '确定') {
    const f = K.form(title, body, accept, typeof submit === 'string' ? [['ok', submit]] : submit);
    f.closest('dialog').classList.add('ld-dialog');
    for (const el of f.querySelectorAll('[data-bind][type=checkbox]:not([name])')) el.name = el.dataset.bind;
    return f;
  }
  function request(title, label, value, callback, type = 'text', help = '') {
    const f = form(title, field('value', label, value, type, 'required') + note(help), ({ value }) => {
      const v = type === 'number' ? Number(value) : value.trim();
      if (type === 'number' ? !L.num(v) : !v) return '请填写' + label;
      return callback(v);
    });
    f.querySelector('input').select();
  }
  const bind = (root, actions, changes) => {
    root.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-ld]');
      if (b && !b.disabled) actions[b.dataset.ld]?.(b.dataset.val, b, ev);
    });
    root.addEventListener('change', (ev) => {
      const el = ev.target,
        key = el.dataset.bind;
      if (!key || !changes[key]) return;
      if (!el.checkValidity()) {
        el.reportValidity();
        return;
      }
      const v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? el.valueAsNumber : el.value;
      if (el.type === 'number' && !L.num(v)) return;
      changes[key](v, el.dataset.key, el);
    });
  };
  function dialog(title, html, cls = '') {
    const d = document.createElement('dialog');
    d.className = 'ld-dialog ' + cls;
    d.innerHTML = `<header class="modal-header"><strong>${esc(title)}</strong>${ib('close', 'close', '关闭')}</header><div class="ld-content">${html}</div>`;
    d.querySelector('[data-ld=close]').onclick = () => d.close();
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.showModal();
    return d;
  }
  const compact = () => matchMedia('(max-width:960px)').matches;
  function initial() {
    return {
      tool: 'select',
      tab: 'library',
      view: 'plane',
      grid: true,
      snap: true,
      snaps: { grid: true, center: true, edge: true, point: true, angle: true },
      names: false,
      footprints: false,
      selected: new Set(),
      poses: new Map(),
      layerId: '',
      cap: '',
      continuous: true,
      points: [],
      multi: false,
      search: '',
      filter: '',
      tiles: false,
      thickness: 0.5,
      drawUse: '普通',
      guides: [],
      subtools: {},
      pastViews: [],
      overlay: false,
      clip: false,
      solo: '',
      pan: false
    };
  }
  function createEditor(host) {
    const ui = initial(),
      area = $('#level-area'),
      bar = $('#level-tools'),
      board = $('#ld-board'),
      stage = $('#ld-stage');
    const e = {
      ui,
      area,
      bar,
      board,
      stage,
      host,
      actions: {},
      changes: {},
      hotkeys: [],
      toast: host.toast,
      active: () => !area.hidden
    };
    const { actions, changes } = e;
    let pending = 0,
      frame = 0,
      scene;
    const poseKey = () =>
      ui.view === 'plane' ? ui.floorId : JSON.stringify([ui.view, ui.view === 'world' ? '' : ui.levelId]);
    const pose = () => ui.poses.get(poseKey());
    function camera() {
      const w = stage.clientWidth,
        h = stage.clientHeight;
      if (!pose())
        ui.poses.set(
          poseKey(),
          e.defaultCamera?.(w, h) || L.fit(scene.visible, w, h, compact() ? 26 : 64, scene.level?.grid)
        );
      return L.camera(pose(), w, h);
    }
    function setPose(p) {
      ui.poses.set(poseKey(), p);
      invalidate();
    }
    function zoom(k, p) {
      const c = camera();
      const z = L.clamp(c.z * k, L.minScale, L.maxScale);
      const [x, y] = p || [c.w / 2, c.h / 2],
        a = c.world([x, y]);
      setPose({ x: a[0] - (x - c.w / 2) / z, y: a[1] - (y - c.h / 2) / z, z });
    }
    function select(ids, refresh = true) {
      ui.selected = new Set(ids);
      ui.vertex = null;
      if (refresh) render();
    }
    const picked = (raw = false) =>
      [...ui.selected].map((id) => (raw ? scene.raw : scene.map).get(id)).filter(Boolean);
    const editable = () => picked(true).filter((o) => !scene.locked(o));
    function fit(rows = picked()) {
      const c = camera();
      if (ui.view !== 'plane' && e.defaultCamera) return setPose(e.defaultCamera(c.w, c.h));
      const targets = rows.filter(L.placed);
      const next = L.fit(
        targets.length ? targets : scene.visible,
        c.w,
        c.h,
        compact() ? 26 : 64,
        scene.level?.grid
      );
      if (targets.length) next.z = Math.min(next.z, Math.max(28 / scene.level.grid, c.z));
      setPose(next);
    }
    // Saved reports are outputs. Recording a run must not mark its own inputs out of date.
    const runBasis = ({ levelDesign, behavior, groups, items }) => ({
      levelDesign: { ...levelDesign, runs: [] }, behavior, groups, items
    });
    const runChanged = snapshot => JSON.stringify(runBasis(snapshot)) !== JSON.stringify(runBasis(host.get()));
    function sync(snapshot) {
      const state = snapshot ? { ...host.get(), ...snapshot } : host.get();
      scene = e.sc = L.scene(state, ui.levelId, ui.floorId, ui.navigationPeek);
      ui.levelId = scene.level?.id;
      if (!scene.level) ui.view = 'plane';
      ui.floorId = scene.floor?.id;
      if (!scene.layerMap.has(ui.layerId)) ui.layerId = '';
      if (!scene.layerMap.has(ui.solo)) ui.solo = '';
      if (!scene.items.has(ui.cap)) ui.cap = '';
      ui.selected = new Set([...ui.selected].filter((id) => scene.map.has(id)));
      e.ghosts = ui.overlay
        ? scene.floors.filter((f) => f.id !== ui.floorId).map((f) => L.scene(scene.s, ui.levelId, f.id))
        : [];
      e.afterSync?.();
    }
    function edit(fn, message = '', touch = true) {
      if (!K.canEdit('level')) return false;
      host.commit((s) => {
        fn(s.levelDesign, s);
        L.reconcile?.(s);
        window.SB.reconcile(s);
        if (touch && scene.level) scene.level.updated = Date.now();
      });
      sync();
      render();
      if (message) host.toast(message);
    }
    function rememberPosition() {
      if (ui.levelId)
        ui.pastViews.push({
          levelId: ui.levelId,
          floorId: ui.floorId,
          ids: [...ui.selected],
          pose: pose(),
          view: ui.view,
          graphId: ui.graphId
        });
      if (ui.pastViews.length > 80) ui.pastViews.shift();
    }
    function go(levelId, floorId, ids = [], remember = false, peekId) {
      ui.navigationPeek = peekId;
      if (remember) rememberPosition();
      e.beforeGo?.(levelId, floorId);
      e.cancel?.(true);
      ui.levelId = levelId;
      ui.floorId = floorId;
      ui.view = 'plane';
      ui.tool = 'select';
      ui.solo = '';
      host.dismiss();
      sync();
      select(ids, false);
      if (ids.length) fit();
      render();
    }
    function locate(id) {
      const target = scene.d.objects.find((r) => r.id === id),
        f = scene.d.floors.find((r) => r.id === target?.floorId);
      if (!f) return;
      go(f.levelId, f.id, [id], true);
      if (!L.placed(target)) {
        ui.pendingId = id;
        e.tool('position');
        return;
      }
      if (target.hidden || scene.layerMap.get(target.layerId)?.hidden)
        host.toast('该对象已隐藏，可从层级或图层恢复显示');
    }
    function back() {
      const p = ui.pastViews.pop();
      if (!p) return;
      go(p.levelId, p.floorId, p.ids);
      ui.view = p.view;
      ui.graphId = p.graphId;
      if (p.pose) setPose(p.pose);
      render();
    }
    function paint() {
      if (!e.active() || !scene) return;
      const c = camera(),
        dpr = Math.min(window.devicePixelRatio || 1, 2),
        w = Math.round(c.w * dpr),
        h = Math.round(c.h * dpr);
      if (w !== board.width || h !== board.height) {
        board.width = w;
        board.height = h;
      }
      const g = board.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const opt = {
        t: L.palette(),
        grid: ui.grid,
        selected: ui.selected,
        clip: ui.clip,
        names: ui.names,
        footprints: ui.footprints,
        solo: ui.solo,
        invalidate
      };
      if (!e.paintView?.(g, c, opt)) {
        e.beforePaint?.(opt);
        L.paint(g, scene, c, opt);
        for (const sc of e.ghosts) {
          g.save();
          g.globalAlpha = 0.2;
          L.paint(g, sc, c, { ...opt, grid: false, overlay: { alpha: 0.2 }, solo: '' });
          g.restore();
        }
        e.paintExtra?.(g, c, opt);
        if (scene.level && !opt.readOnly) e.paintSelection(g, c, opt);
      }
      e.status?.(c);
    }
    function invalidate() {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          paint();
        });
    }
    function render() {
      if (!e.active()) return;
      if (pending) clearTimeout(pending);
      // Keep the button under the pointer alive when a number field loses focus.
      if (e.pressing) {
        pending = setTimeout(render, 55);
        invalidate();
        return;
      }
      const focused = document.activeElement;
      const controls = () => [...document.querySelectorAll('#level-area [data-bind],#level-tools [data-bind]')];
      const index = controls().indexOf(focused);
      e.chrome();
      e.left();
      e.right();
      e.renderExtra?.();
      if (index >= 0 && !focused.isConnected) {
        const next = controls()[index];
        if (next && next.dataset.bind === focused.dataset.bind && next.dataset.key === focused.dataset.key)
          next.focus({ preventScroll: true });
      }
      invalidate();
    }
    let parkedWalk;
    function draw() {
      const run = ui.walk || ui.preview;
      if (run) {
        const changed = runChanged(scene.s);
        if (!!run.changed !== changed) {
          run.changed = changed;
          e.renderDock();
        }
        invalidate();
        return;
      }
      sync();
      if (parkedWalk && scene.level) e.restoreWalk(parkedWalk);
      parkedWalk = null;
      render();
    }
    function leave() {
      const position = ui.walk && pose();
      parkedWalk = ui.walk;
      e.stop?.();
      if (position) ui.poses.set(poseKey(), position);
      e.cancel?.(true);
      ui.pan = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    }
    function reset() {
      leave();
      parkedWalk = null;
      for (const k in ui) delete ui[k];
      Object.assign(ui, initial());
      scene = e.sc = null;
      e.resetExtra?.();
    }
    Object.assign(e, {
      camera,
      rememberPosition,
      setPose,
      zoom,
      select,
      picked,
      runBasis,
      runChanged,
      editable,
      fit,
      sync,
      edit,
      go,
      locate,
      back,
      paint,
      invalidate,
      render,
      draw
    });
    Object.assign(actions, {
      dismiss: host.dismiss,
      undo: host.undo,
      redo: host.redo,
      back,
      fit: () => fit(),
      zoom: (k) => zoom(+k),
      locate,
      left: () => host.reveal('left'),
      right: () => host.reveal('right'),
      sample: () => host.importData(L.ship()),
      toggle: (key) => {
        ui[key] = !ui[key];
        if (key === 'overlay') sync();
        render();
      },
      export: (format) =>
        L.downloadImage(scene, format, { names: ui.names, clip: ui.clip, solo: ui.solo }).catch((err) =>
          host.toast(err.message)
        )
    });
    Object.assign(changes, {
      toggle: (v, k) => actions.toggle(k),
      level: (v) => go(v),
      floor: (v) => go(ui.levelId, v)
    });
    for (const install of L.modules) install(e);
    for (const root of [area, bar]) {
      bind(root, actions, changes);
      root.addEventListener(
        'pointerdown',
        (ev) => {
          e.pressing = !!ev.target.closest('[data-ld],summary,label,[data-bind]');
        },
        true
      );
    }
    const release = () => {
      e.pressing = false;
    };
    for (const event of ['pointerup', 'pointercancel']) window.addEventListener(event, release, true);
    window.addEventListener('blur', release);
    new ResizeObserver(() => {
      if (e.active()) invalidate();
    }).observe(stage);
    new MutationObserver(() => {
      if (e.active()) invalidate();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const view = K.scene(ui, 'levelId floorId layerId view tab selected poses grid snap snaps names footprints tiles overlay clip graphId dock dockHeight barId barHidden personal routeId generatorId caseId journeyId playerId', 'filter search solo kitSearch kitGroup revealed navigationPeek');
    return {
      draw,
      reset,
      leave,
      locate(t) {
        const o = scene.d.objects.find(row => row.id === t.objectId);
        const hidden = o && (o.hidden || scene.d.layers.find(l => l.id === o.layerId)?.hidden);
        const moved = t.floorId && t.floorId !== ui.floorId;
        const filtered = ui.search || ui.filter || ui.solo;
        ui.search = ui.filter = '';
        go(t.levelId || ui.levelId, t.floorId, o ? [o.id] : [], false, hidden ? o.id : '');
        if (t.kind === 'layers') {
          ui.layerId = t.id;
          ui.tab = 'layers';
          render();
          host.reveal('left');
        }
        if (t.kind === 'routes') actions.routeJump(t.id);
        if (t.kind === 'generators') actions.spawnJump(t.id);
        if (t.kind === 'triggers') actions.eventJump(t.id);
        if (t.kind === 'cases') actions.openCase(t.id);
        if (t.kind === 'players' || t.kind === 'journeys') {
          ui.playerId = t.kind === 'players' ? t.id : t.row.playerId;
          ui.journeyId = t.kind === 'journeys' ? t.id : '';
          e.openDock('trips');
        }
        if (t.kind === 'palettes') {
          ui.barId = t.id;
          ui.barHidden = false;
          render();
        }
        if (t.kind === 'kits') {
          ui.personal = false;
          ui.kitSearch = ui.kitGroup = '';
          ui.tab = 'kits';
          render();
          host.reveal('left');
          document.querySelector('#ld-left [data-kit="' + CSS.escape(t.id) + '"] button')?.focus();
        }
        if (t.position) setPose({ ...t.position });
        if (t.kind === 'bookmarks') setPose({ x: t.row.x, y: t.row.y, z: t.row.z });
        if (hidden || filtered || moved) host.toast([
          moved && '切换到' + scene.floor.name, filtered && '暂时取消筛选',
          hidden && '临时显示隐藏对象', o && scene.locked(o) && '仍然锁定'
        ].filter(Boolean).join(' · '));
      },
      capture(forDisk) {
        const point = view.capture(forDisk);
        if (point.dock === 'walk') delete point.dock;
        // Walk contains a live simulation, so keep its handle only in the open project's history.
        if (!forDisk) point.walk = ui.walk || parkedWalk;
        return point;
      },
      restore(point) {
        if (ui.walk) e.stop();
        view.restore(point);
        parkedWalk = point.walk;
      },
      lost: point => point.selected?.some(id => !ui.selected.has(id)) || (point.levelId && point.levelId !== ui.levelId),
      useCapsule: e.useCapsule,
      current() {
        if (ui.selected.size > 1) return { name: `已选 ${ui.selected.size} 个对象` };
        const o = picked(true)[0];
        if (o)
          return K.paneObject('objects', o, [o.capsuleId], {
            name: o.name || scene.items.get(o.capsuleId)?.title || L.kinds[o.kind],
            objectId: o.id
          });
        if (ui.cap && scene?.items.has(ui.cap))
          return K.paneObject('items', scene.items.get(ui.cap), [ui.cap]);
        return K.paneObject('floors', scene?.floor) || K.paneObject('levels', scene?.level);
      },
      selection: () => ({ ids: [...ui.selected], id: ui.levelId, floorId: ui.floorId })
    };
  }
  Object.assign(L, {
    modules: [],
    btn,
    ib,
    check,
    field,
    select,
    row,
    note,
    pairs,
    primary,
    section,
    divider,
    dismiss,
    form,
    request,
    bind,
    dialog,
    compact,
    createEditor
  });
})();
