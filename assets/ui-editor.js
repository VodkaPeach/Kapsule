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
      Object.keys(s).forEach((k) => delete s[k]);
      draft = lastSheet = lastGame = undefined;
      Object.assign(s, {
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
      if (!live.controls && live.uiDesign.uiPlans.length && !live.uiDesign.uiPlans.some(p => p.id === s.sheet))
        s.sheet = live.uiDesign.uiPlans[0].id;
      c = U.context(state, s);
      if (!c.sheet || !c.scheme) return;
      if (s.device && !c.device && !Object.hasOwn(U.presets, s.device)) s.device = '';
      if (!c.game && ['scene', 'combo'].includes(s.scope)) s.scope = 'base';
      Object.assign(s, { sheet: c.sheet.id, plan: c.scheme.id, game: c.game?.id || '' });
      d = U.screen(c);
      mapping = K.context(state, { ...s, scene: c.scene, model: K.ui.model || 'Xbox' });
      rows = U.visibleNodes(c)
        .map((n, i) => ({ n, i, id: U.viewId(c, n), a: U.project(c, n, d) }))
        .sort((a, b) => (a.a.z ?? a.i) - (b.a.z ?? b.i));
      const index = new Map(rows.map((r) => [r.id, r]));
      s.selected = s.selected.filter((id) => index.has(id));
      Object.assign(E, { c, d, rows, index, mapping });
    }
    E.key = (n) => U.viewId(c, n);
    E.parentKey = (n) => n.parentId && U.viewId(c, { hud: true, id: n.parentId });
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
            a.locked || s.selected.length > 1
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
      return `<g data-ui-node="${esc(E.key(n))}" data-kind="${esc(n.type)}" data-w="${a.w}" transform="translate(${a.x} ${a.y}) rotate(${a.angle})"
        aria-label="${esc(a.label || mapping.item(a.capsuleId)?.title || a.type)}" ${a.locked ? 'class="ui-locked"' : ''}>${U.graphic(a, mapping, i, s.wire && !s.player)}${hit}</g>`;
    }
    function paint() {
      const b = U.background(c, true);
      const liveImage = (s.player || s.image === 'game') && b && !b.hidden;
      const picture = liveImage ? T.background(mapping, d) : '';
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
        picture +
        shade +
        rows.map(renderNode).join('') +
        cut +
        safe +
        '<g id="ui-lines"></g><g id="ui-outlines"></g>';
      $('#ui-size').innerHTML =
        `<span>${U.icon('screen')}${esc(c.game?.name || '通用')} · 场景 HUD</span><span>${d.w} × ${d.h}</span>`;
      const empty = $('#ui-empty');
      empty.hidden = !!rows.length || !!b || s.player || !!s.pending;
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
    U.gestures(E);
    new ResizeObserver(fitBoard).observe(stage);
    return { draw, reset, leave, fromMapping,
      locate(t) {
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
          const scope = host.get().uiDesign.uiLayouts.find(r => r.kind === t.kind && r.nodeId === t.id && r.created &&
            (t.kind === 'hud' ? r.uiId === t.sheet : r.planId === t.plan));
          if (scope) Object.assign(s, {
            game: scope.gameId || '', device: scope.deviceId || '', plan: scope.planId || t.plan,
            rotated: !!scope.rotated, sheet: scope.uiId || t.sheet
          });
          adapt();
          s.selected = [U.viewId(c, t.row)];
          host.reveal('right');
        }
        draw();
        if (!t.position) fit();
      },
      ...K.scene(s, 'zoom panX panY scope selected tab image input snap sections safe plan sheet game device rotated', 'search masked'),
      useCapsule: E.useCapsule,
      current() {
        if(s.selected.length>1)return {name:`已选 ${s.selected.length} 个元素`};
        const n=main();
        if(!n)return K.paneObject('uiPlans',c?.sheet);
        const refs=[n.capsuleId,...(n.slots||[]).map(a=>a.capsuleId||a)];
        if(!n.hud)for(const r of mapping.rows)if(r.platform==='touch'&&r.keys.some(k=>T.owner(mapping,k)===n))refs.push(...r.targets);
        return K.paneObject(n.hud?'hud':'control',n,refs,{plan:c.scheme.id,sheet:s.sheet,name:n.label||n.type});
      },
      selection: () => ({ uiPlans: [s.sheet].filter(Boolean) }) };
  }
  U.createEditor = createEditor;
})();
