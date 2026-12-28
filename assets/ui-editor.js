'use strict';
(() => {
  const U = window.UID,
    { esc, $, touch: T } = K;
  function createEditor(host) {
    const stage = $('#ui-stage'),
      board = $('#ui-board'),
      frame = $('#ui-frame'),
      area = $('#ui-area');
    const s = {};
    let c, mapping, d, rows, draft, lastSheet, lastGame;
    const E = {
      s,
      host,
      stage,
      board,
      frame,
      area,
      draw,
      refresh,
      reset,
      commit,
      pick,
      row,
      selected,
      adapt,
      paint,
      sync,
      fit,
      source,
      setScope,
      scope,
      show,
      fitBoard,
      frameChange,
      main,
      redraw,
      logical
    };
    function reset() {
      E.cancel?.();
      E.stopPlayback?.();
      E.walkSource = null;
      Object.keys(s).forEach((k) => delete s[k]);
      draft = lastSheet = lastGame = undefined;
      Object.assign(s, {
        view: 'canvas',
        zoom: 1,
        panX: 0,
        panY: 0,
        scope: 'base',
        selected: [],
        tab: 'layers',
        image: 'game',
        input: 'touch',
        snap: true,
        search: '',
        mode: 'select',
        sections: new Set(),
        safe: false
      });
      stage.classList.remove('ui-player');
      area.classList.remove('ui-full');
      $('#ui-float').hidden = true;
    }
    reset();
    function source() {
      const live = host.get();
      if (live.controls && live.uiDesign.uiPlans.length) return live;
      if (!draft || draft.original !== live.uiDesign || draft.controls !== live.controls) {
        const controls = live.controls || (K.ui.draft ??= K.initial());
        const design = structuredClone(live.uiDesign);
        const temp = { ...live, controls, uiDesign: design };
        U.attach(temp);
        if (!live.controls && !live.uiDesign.uiPlans.length) design.uiPlans[0].name = '默认界面';
        draft = { original: live.uiDesign, controls: live.controls, temp };
      }
      return { ...live, controls: draft.temp.controls, uiDesign: draft.temp.uiDesign };
    }
    function adapt() {
      let state = source();
      if (!s.walk) E.walkSource = null;
      else if (!E.walkSource) {
        E.walkSource = K.playback.capture(state, ({ uiDesign, controls, groups, items, economy }) =>
          ({ uiDesign, controls, groups, items, economy }));
        E.walkSource.copy = E.captureWriting?.(state);
      }
      const copy = E.walkSource?.copy;
      E.walkChanged = !!(E.walkSource?.changed(state) || copy?.changed(state.writing));
      if (E.walkChanged) state = { ...state, ...E.walkSource.data, writing: copy?.book || state.writing };
      const live = host.get();
      if (
        !live.controls &&
        live.uiDesign.uiPlans.length &&
        !live.uiDesign.uiPlans.some((p) => p.id === s.sheet)
      )
        s.sheet = live.uiDesign.uiPlans[0].id;
      E.beforeContext?.(state);
      c = U.context(state, s);
      if (!c.sheet || !c.scheme) return;
      if (s.device && !c.device && !Object.hasOwn(U.presets, s.device)) s.device = '';
      if (!c.game && ['scene', 'combo'].includes(s.scope)) s.scope = 'base';
      Object.assign(s, { sheet: c.sheet.id, plan: c.scheme.id, game: c.game?.id || '' });
      d = U.screen(c);
      mapping = K.context(state, { ...s, scene: c.scene, model: K.ui.model || 'Xbox' });
      c.mapping = mapping;
      mapping.layout = c;
      c.trial = host.trial;
      rows = U.compose(c, d);
      const index = new Map(rows.map((r) => [r.id, r]));
      s.selected = s.selected
        .map((id) => (index.has(id) ? id : U.pageKey(s.page, id)))
        .filter((id) => index.has(id));
      Object.assign(E, { c, d, rows, index, mapping });
    }
    E.key = (n) => U.viewId(c, n);
    E.parentKey = (n) => n.parentId && U.viewId(c, { hud: true, id: n.parentId, pageId: n.pageId });
    function scope() {
      return s.scope;
    }
    function setScope(value) {
      s.scope = value;
      s.masked = '';
    }
    function sync() {
      if (!c?.scheme || K.isPaired?.('mapping', 'ui')) return;
      Object.assign(K.ui, {
        plan: s.plan,
        sheet: s.sheet,
        scene: c.scene,
        game: s.game,
        device: s.device,
        rotated: s.rotated,
        editScope: s.scope,
        deviceOverride: s.scope === 'device'
      });
    }
    function fromMapping(ctx) {
      if (!ctx?.layout || !host.get().controls) return;
      E.changeView('canvas');
      s.page = '';
      const a = ctx.layout;
      Object.assign(s, {
        plan: ctx.scheme.id,
        sheet: a.sheet?.id,
        game: a.game?.id || '',
        device: ctx.settings.device,
        rotated: ctx.settings.rotated,
        scope: T.scope(ctx)
      });
      const n = T.owner(ctx, K.ui.key);
      if (n) s.selected = [U.viewId(a, n)];
    }
    function leave() {
      E.cancel?.();
      E.stopPlayback?.();
      s.pending = null;
      s.player = false;
      area.classList.remove('ui-full');
      stage.classList.remove('ui-player');
      $('#ui-float').hidden = true;
      sync();
      board.replaceChildren();
    }
    function row(id = s.selected[0]) {
      return E.index?.get(id);
    }
    function selected() {
      return s.selected.map(row).filter(Boolean);
    }
    function main() {
      return row()?.n;
    }
    function pick(ids, more = false) {
      const group = new Set(ids.map((id) => row(id)?.n.group).filter(Boolean));
      if (group.size)
        ids = [...new Set([...ids, ...rows.filter((r) => group.has(r.n.group)).map((r) => r.id)])];
      const result = new Set(more ? s.selected : []);
      const remove = more && ids.every((id) => result.has(id));
      for (const id of ids) remove ? result.delete(id) : result.add(id);
      s.selected = [...result];
      s.masked = '';
    }
    function show(ids, more) {
      pick(ids, more);
      redraw();
    }
    function commit(action) {
      if (!K.canEdit('ui')) return false;
      if (E.walkChanged) {
        host.toast('这是原版本走查。用最新设计重跑后再保存');
        return false;
      }
      host.commit((live) => {
        if (live !== c.state) {
          live.controls = c.state.controls;
          live.uiDesign = c.design;
          delete K.ui.draft;
        }
        action(c, live);
      });
      draft = null;
      E.walkSource = null;
      s.masked = '';
      draw();
    }
    function fit() {
      s.zoom = 1;
      s.panX = s.panY = 0;
      fitBoard();
    }
    function logical(x, y) {
      const b = board.getBoundingClientRect();
      return { x: ((x - b.left) * d.w) / b.width, y: ((y - b.top) * d.h) / b.height };
    }
    function fitBoard() {
      if (area.hidden || !d || !stage.clientWidth) return;
      const w = stage.clientWidth,
        h = stage.clientHeight;
      const gap = s.player ? 0 : w < 510 ? 13 : w < 810 ? 26 : 38;
      const scale = Math.max(0.01, Math.min((w - gap * 2) / d.w, (h - (s.player ? 0 : 92)) / d.h)) * s.zoom;
      E.scale = scale;
      frame.style.width = d.w * scale + 'px';
      frame.style.height = d.h * scale + 'px';
      frame.style.transform = `translate(calc(-50% + ${s.panX}px), calc(-50% + ${s.panY}px))`;
      board.style.borderRadius = d.round * scale + 'px';
      const zoom = $('#ui-zoom [data-ui=fit]');
      if (zoom) zoom.textContent = Math.round(s.zoom * 100) + '%';
      frameChange();
    }
    function onScreen(a) {
      return !a.hidden && (a.hud || s.input === 'touch');
    }
    E.onScreen = onScreen;
    // Keep the rotation handle inside the screen even for HUD elements anchored to an edge.
    function rotationHandle(a, size) {
      const r = (a.angle * Math.PI) / 180,
        cos = Math.cos(r),
        sin = Math.sin(r);
      const sides = [
        [0, -1],
        [0, 1],
        [-1, 0],
        [1, 0]
      ];
      let fallback = '';
      for (const [sx, sy] of sides) {
        const px = (sx * a.w) / 2,
          py = (sy * a.h) / 2;
        const cx = px + sx * size * 2.4,
          cy = py + sy * size * 2.4;
        const x = a.x + cx * cos - cy * sin,
          y = a.y + cx * sin + cy * cos;
        if (x < size || y < size || x > d.w - size || y > d.h - size) continue;
        const mark = `<line class="ui-outline" x1="${px}" y1="${py}" x2="${cx}" y2="${cy}"/>
          <circle class="ui-handle" data-grip="rotate" cx="${cx}" cy="${cy}" r="${size * 0.59}"/>`;
        fallback ||= mark;
        const overlap = rows.some((r) => {
          if (r.a === a || !onScreen(r.a)) return false;
          const [l, t, right, b] = U.bounds(r.a);
          return x >= l - size && x <= right + size && y >= t - size && y <= b + size;
        });
        if (!overlap) return mark;
      }
      return fallback;
    }
    function frameChange() {
      const selection = $('#ui-outlines');
      if (!selection) return;
      const size = (matchMedia('(pointer:coarse)').matches ? 15 : 9) / (E.scale || 1);
      selection.innerHTML = s.player
        ? ''
        : selected()
            .filter((r) => onScreen(r.a))
            .map(({ n, a }) => {
              const handle = (x, y, corner) =>
                `<rect class="ui-handle" data-grip="${corner}" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}" />`;
              return `<g data-ring="${esc(E.key(n))}" transform="translate(${a.x} ${a.y}) rotate(${a.angle})">
          <rect x="${-a.w / 2}" y="${-a.h / 2}" width="${a.w}" height="${a.h}" class="ui-outline" ${a.locked ? 'stroke-dasharray="4 3"' : ''}/>
          ${
            s.view !== 'canvas' || a.world || a.locked || s.selected.length > 1
              ? ''
              : handle(-a.w / 2, -a.h / 2, '-1,-1') +
                handle(a.w / 2, -a.h / 2, '1,-1') +
                handle(-a.w / 2, a.h / 2, '-1,1') +
                handle(a.w / 2, a.h / 2, '1,1') +
                rotationHandle(a, size)
          }
        </g>`;
            })
            .join('');
    }
    function paint() {
      const b = U.background(c, true);
      board.setAttribute('viewBox', '0 0 ' + d.w + ' ' + d.h);
      board.dataset.back = s.image;
      board.innerHTML =
        U.sceneBody(c, rows, mapping, d, s, E.section('overlay')) +
        '<g id="ui-lines"></g><g id="ui-outlines"></g>';
      $('#ui-size').innerHTML =
        `<span>${U.icon('screen')}${esc(c.game?.name || '通用')} · ${esc(s.walk ? U.pageName(c, U.walkFrame(c, s.walk).pageId) : s.page ? U.pageName(c, s.page) : '场景 HUD')}</span><span>${d.w} × ${d.h}</span>`;
      const empty = $('#ui-empty');
      empty.hidden = !!rows.length || !!b || s.player || !!s.pending || !!s.page || s.view !== 'canvas';
      if (!empty.hidden) empty.innerHTML = E.empty();
      stage.classList.toggle('ui-pan', s.mode === 'pan');
      stage.classList.toggle('ui-place', !!s.pending);
      stage.classList.toggle('ui-player', !!s.player);
      fitBoard();
    }
    function redraw() {
      if (area.hidden) return;
      E.panels();
      frameChange();
    }
    function refresh() {
      if (area.hidden) return;
      E.panels();
      paint();
      E.afterPaint?.();
      sync();
    }
    function draw() {
      if (area.hidden) return;
      E.cancel?.();
      adapt();
      if (lastSheet !== c.sheet.id || lastGame !== c.game?.id) s.masked = '';
      lastSheet = c.sheet.id;
      lastGame = c.game?.id;
      refresh();
    }
    U.panels(E);
    U.commands(E);
    const fragments = new Map();
    E.extend = (part, fn) => fragments.set(part, [...(fragments.get(part) || []), fn]);
    E.section = (part, ...args) => (fragments.get(part) || []).map((fn) => fn(...args)).join('');
    for (const setup of U.editors) setup(E);
    U.gestures(E);
    new ResizeObserver(fitBoard).observe(stage);
    return {
      draw,
      reset,
      leave,
      fromMapping,
      locate(t) {
        if (t.kind === 'uiRoutes' || t.kind === 'uiLessons') {
          const lesson = t.kind === 'uiLessons';
          s.flowId = t.row.flowId || s.flowId;
          s.flowPick = t.row.fromPageId || '';
          s.page = s.flowPick;
          E.changeView('flow');
          draw();
          host.reveal(lesson ? 'left' : 'right');
          const action = lesson ? 'lessonSettings' : 'editRoute';
          const button = [...area.querySelectorAll('[data-ui="' + action + '"]')].find(b => b.dataset.id === t.id);
          button?.scrollIntoView({ block: 'nearest' });
          return;
        }
        if (t.kind === 'uiFeedback') {
          s.feedbackId = t.id;
          E.changeView('feedback');
          draw();
          return;
        }
        E.changeView('canvas');
        s.page = t.page || '';
        if (t.sheet) Object.assign(s, { sheet: t.sheet, plan: t.plan, game: '' });
        if (t.position) {
          const { x, y, z, game = '', device = '', plan = t.plan, rotated = false } = t.position;
          Object.assign(s, { panX: x, panY: y, zoom: z, game, device, plan, rotated });
        }
        if (t.game) s.game = t.game;
        if (t.device) s.device = t.device;
        s.search = '';
        s.selected = [];
        if (t.kind === 'hud' || t.kind === 'control' || t.kind === 'page') {
          const scope = t.layout || host
            .get()
            .uiDesign.uiLayouts.find(
              (r) =>
                r.kind === t.kind &&
                r.nodeId === t.id &&
                r.created &&
                (t.kind === 'page'
                  ? r.pageId === t.page
                  : t.kind === 'hud'
                    ? r.uiId === t.sheet
                    : r.planId === t.plan)
            );
          if (scope)
            Object.assign(s, {
              game: scope.gameId || '',
              device: scope.deviceId || '',
              plan: scope.planId || t.plan,
              rotated: !!scope.rotated,
              sheet: scope.uiId || t.sheet
            });
          if (t.layout) setScope(t.layout.scope);
          adapt();
          s.selected = [U.viewId(c, t.row)];
          host.reveal('right');
        }
        draw();
        if (!t.position) fit();
      },
      ...K.scene(
        s,
        'zoom panX panY scope selected tab image input snap sections safe plan sheet game device rotated page flowId',
        'search masked'
      ),
      useCapsule: E.useCapsule,
      current() {
        const page = c?.design.uiPages.find(p => p.id === s.page);
        if (s.view === 'flow')
          return K.paneObject(
            'uiFlows',
            c?.design.uiFlows.find(r => r.id === s.flowId)
          );
        if (s.view === 'feedback')
          return K.paneObject(
            'uiFeedback',
            c?.design.uiFeedback.find(r => r.id === s.feedbackId)
          );
        if (s.selected.length > 1) return { name: `已选 ${s.selected.length} 个元素` };
        const n = main();
        if (!n) return K.paneObject('uiPages', page) || K.paneObject('uiPlans', c?.sheet);
        const refs = [n.capsuleId, ...(n.slots || []).map(a => a.capsuleId || a)];
        if (!n.hud) {
          for (const r of mapping.rows) {
            if (r.platform === 'touch' && r.keys.some(k => T.owner(mapping, k)?.id === n.id))
              refs.push(...r.targets);
          }
        }
        return K.paneObject(n.pageId ? 'page' : n.hud ? 'hud' : 'control', n, refs, {
          plan: c.scheme.id,
          sheet: s.sheet,
          page: n.pageId,
          writing: E.writingSource?.(row()?.a?.copy),
          name: n.label || n.type
        });
      },
      selection: () => ({
        view: s.view,
        uiPlans: [s.sheet].filter(Boolean),
        uiPages: [s.page].filter(Boolean),
        uiFlows: [s.flowId].filter(Boolean),
        uiFeedback: [s.feedbackId].filter(Boolean),
        uiComponents: [main()?.componentId].filter(Boolean)
      })
    };
  }
  U.createEditor = createEditor;
})();
