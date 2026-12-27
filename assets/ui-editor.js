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
      const state = source();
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
      if (!c?.scheme) return;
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
      host.commit((live) => {
        if (live !== c.state) {
          live.controls = c.state.controls;
          live.uiDesign = c.design;
          delete K.ui.draft;
        }
        action(c, live);
      });
      draft = null;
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
    function renderNode({ n, a, i }) {
      if (!onScreen(a)) return '';
      const hit =
        !a.hud && s.hits && !s.player
          ? `<g transform="translate(${a.dx} ${a.dy})" fill="#1cf59522" stroke="#22db99" stroke-dasharray="6 3">${T.shape(a, true)}</g>`
          : '';
      const opacity = a.transparent ? (s.view === 'canvas' && !s.player ? 0.28 : 0) : a.dimmed ? 0.52 : 1;
      const ring = a.focused
        ? `<rect x="${-a.w / 2 - 2}" y="${-a.h / 2 - 2}" width="${a.w + 4}" height="${a.h + 4}" rx="${(a.radius || 0) + 2}" fill="#83f7ff18" stroke="#80f6ff" stroke-width="3"/>`
        : '';
      return U.clipSVG(
        a,
        'ui-clip-' + i,
        `<g data-ui-node="${esc(E.key(n))}" data-kind="${esc(n.type)}" data-w="${a.w}" transform="translate(${a.x} ${a.y}) rotate(${a.angle})"
        aria-label="${esc(a.label || mapping.item(a.capsuleId)?.title || a.type)}" ${a.locked ? 'class="ui-locked"' : ''} opacity="${opacity}" ${a.blurred ? 'filter="url(#ui-blur)"' : ''} ${a.focused ? 'data-focused="true"' : ''}>${U.masked(a, i, U.graphic(a, mapping, i, s.wire && !s.player))}${hit}${ring}</g>`
      );
    }
    function paint() {
      const b = U.background(c, true);
      const liveImage = (s.player || s.image === 'game') && b && !b.hidden;
      const pages = U.openPages(c);
      const picture =
        liveImage && !pages.some((p) => p.under === 'hide') ? U.backdrop(c, d, T.background(mapping, d)) : '';
      const shade = liveImage && picture ? `<rect width="100%" height="100%" fill="url(#shade)"/>` : '';
      const safe =
        s.safe && !s.player
          ? `<rect x="${d.left + 0.5}" y="${d.top + 0.5}" width="${d.w - d.left - d.right - 1}" height="${d.h - d.top - d.bottom - 1}" class="ui-safe"/>
        <path class="ui-axis" d="M${d.w / 2} 0v${d.h} M0 ${d.h / 2}h${d.w}"/>`
          : '';
      const cut = d.cut === '无' ? '' : T.guides({ settings: {} }, d);
      board.setAttribute('viewBox', `0 0 ${d.w} ${d.h}`);
      board.dataset.back = s.image;
      board.innerHTML =
        U.art.defs() +
        '<defs><filter id="ui-blur"><feGaussianBlur stdDeviation="4"/></filter></defs>' +
        U.accessibleScene(
          c,
          (pages.some((p) => p.under === 'blur')
            ? '<g filter="url(#ui-blur)">' + picture + '</g>'
            : picture) +
            (pages.some((p) => p.under === 'dim')
              ? '<rect width="100%" height="100%" fill="#0213218c"/>'
              : '') +
            shade +
            rows
              .map(
                (r) =>
                  renderNode(r) +
                  (r.a.copies || [])
                    .map((copy, i) => renderNode({ ...r, a: { ...r.a, ...copy }, i: r.i + '-' + i }))
                    .join('')
              )
              .join('') +
            U.visualFeedback(c, d, rows) +
            E.section('overlay')
        ) +
        cut +
        safe +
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
        E.changeView('canvas');
        s.page = '';
        if (t.sheet) Object.assign(s, { sheet: t.sheet, plan: t.plan, game: '' });
        if (t.position) {
          const { x, y, z, game = '', device = '', plan = t.plan, rotated = false } = t.position;
          Object.assign(s, { panX: x, panY: y, zoom: z, game, device, plan, rotated });
        }
        if (t.game) s.game = t.game;
        if (t.device) s.device = t.device;
        s.search = '';
        s.selected = [];
        if (t.kind === 'hud' || t.kind === 'control') {
          const scope = host
            .get()
            .uiDesign.uiLayouts.find(
              (r) =>
                r.kind === t.kind &&
                r.nodeId === t.id &&
                r.created &&
                (t.kind === 'hud' ? r.uiId === t.sheet : r.planId === t.plan)
            );
          if (scope)
            Object.assign(s, {
              game: scope.gameId || '',
              device: scope.deviceId || '',
              plan: scope.planId || t.plan,
              rotated: !!scope.rotated,
              sheet: scope.uiId || t.sheet
            });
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
      selection: () => ({ uiPlans: [s.sheet].filter(Boolean) })
    };
  }
  U.createEditor = createEditor;
})();
