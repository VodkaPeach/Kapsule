'use strict';
(() => {
  const B = window.SB,
    L = window.LD,
    { esc } = K;
  const pts = (a) => a.map((p) => p.map((v) => Number(v.toFixed(3))).join(',')).join(' ');
  const show = (v) => String(Number(v.toFixed(2)));
  function labMap(l) {
    const sim = l.sim,
      scene = l.draft.scene,
      width = scene.width || 32,
      height = scene.height || 18;
    const m = Math.max(width / 32, height / 18),
      unit = scene.grid || 1;
    const grid = Math.max(unit, width / 120, height / 120);
    const actor = sim.actor(l.actorId);
    const scale = Math.min(2.15, Math.max(1, 820 / Math.max(320, l.el('scene').clientWidth)));
    const html = [
      '<svg class="sb-space" tabindex="0" role="application" aria-label="测试场景，可用方向键或拖动玩家" viewBox="0 0 ' +
        width +
        ' ' +
        height +
        '">',
      '<defs><pattern id="sb-space-grid" width="' +
        grid +
        '" height="' +
        grid +
        '" patternUnits="userSpaceOnUse"><path d="M0 ' +
        grid +
        'V0H' +
        grid +
        '" class="sb-lab-grid"/></pattern></defs>',
      '<rect class="sb-water" width="100%" height="100%"/><rect width="100%" height="100%" fill="url(#sb-space-grid)"/>'
    ];
    const caption = (o, text, y, cls = '') => {
      const max = Math.max(2, Math.floor((width / m) * 0.75)),
        name = B.short(text, max);
      const length = (name.length * 0.29 + 0.4) * m * scale;
      return (
        '<text class="sb-map-text ' +
        cls +
        '" x="' +
        Math.max(length, Math.min(width - length, o.x)) +
        '" y="' +
        Math.max(0.7 * m, Math.min(height - 0.3 * m, y)) +
        '" font-size="' +
        0.53 * m * scale +
        '" stroke-width="' +
        0.17 * m * scale +
        '">' +
        esc(name) +
        '</text>'
      );
    };
    for (const a of l.draft.objects) {
      if (B.isActor(a)) continue;
      html.push('<g data-place="' + esc(a.id) + '"><title>' + esc(a.name) + '</title>');
      if (a.kind === 'route') {
        html.push('<polyline points="' + pts(a.points || []) + '" class="sb-travel"/>');
        for (const p of a.points || [])
          html.push('<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + m * 0.16 + '" fill="var(--ink-muted)"/>');
      } else {
        const w = a.w || 2,
          h = a.h || 2;
        html.push(
          '<rect transform="translate(' +
            a.x +
            ' ' +
            a.y +
            ') rotate(' +
            (a.angle || 0) +
            ')" x="' +
            -w / 2 +
            '" y="' +
            -h / 2 +
            '" width="' +
            w +
            '" height="' +
            h +
            '" rx="' +
            0.1 * m +
            '" class="sb-space-' +
            a.kind +
            '"/>'
        );
      }
      html.push(caption(a, a.name, a.y - (a.kind === 'route' ? 0.5 * m : (a.h || 2) / 2 + 0.35 * m)), '</g>');
    }
    if (actor && l.ranges) {
      let count = 0;
      const seen = new Set();
      const list = [...B.ranges(l.e.s, actor)];
      for (const run of actor.runs)
        for (const sense of sim.rows('behaviorSenses', run)) {
          const r = B.find(B.ranges(l.e.s, actor, sense), sense.rangeId);
          if (r) list.push(r);
        }
      for (const range of list) {
        if (seen.has(range.id) || range.disabled) continue;
        seen.add(range.id);
        const g = L.rangeGeometry(actor, range);
        const clip = L.visibility(sim.world, g.center, g.radius, range.block, actor.id);
        const key = 'sb-ray-' + count++;
        if (clip) html.push('<clipPath id="' + key + '"><polygon points="' + pts(clip) + '"/></clipPath>');
        const path = (ps) => 'M' + pts(ps).replaceAll(' ', 'L') + 'Z';
        html.push(
          '<path class="sb-lab-range ' +
            (range.block === 'sight' ? 'is-view' : '') +
            '" ' +
            (clip ? 'clip-path="url(#' + key + ')"' : '') +
            ' d="' +
            path(g.points) +
            (g.inner ? path(g.inner) : '') +
            '" fill-rule="evenodd"><title>' +
            esc(range.name) +
            '</title></path>'
        );
      }
    }
    for (const o of sim.q.actors) {
      if (l.tracks && o.tracks.length > 1)
        html.push('<polyline class="sb-space-track" points="' + pts(o.tracks) + '"/>');
      if (o === actor && l.ranges)
        for (const run of actor.runs)
          for (const memo of run.senses.values()) {
            const known = memo.known;
            if (!known || memo.seen) continue;
            html.push(
              '<circle class="sb-space-memory" cx="' +
                known.x +
                '" cy="' +
                known.y +
                '" r="' +
                0.53 * m * scale +
                '"/>',
              caption(known, '最后感知', known.y + 1.3 * m)
            );
          }
    }
    const sorted = sim.q.actors.slice().sort((a, b) => Number(a === actor) - Number(b === actor));
    for (const o of sorted) {
      const pick = o === actor;
      const def = l.drag?.id === o.id ? l.drag : o;
      html.push(
        '<g data-place="' +
          esc(o.id) +
          '" class="sb-map-unit ' +
          (pick ? 'is-current ' : '') +
          (o.kind === 'player' ? 'is-player' : '') +
          '"><title>' +
          esc(o.name) +
          ' · ' +
          show(def.x) +
          ', ' +
          show(def.y) +
          '</title>',
        '<g transform="translate(' +
          def.x +
          ' ' +
          def.y +
          ') scale(' +
          m * Math.sqrt(scale) +
          ') rotate(' +
          (o.angle || 0) +
          ')"><circle r="0.96" fill="transparent"/>',
        pick ? '<circle class="sb-pos-ring" r="0.68"/>' : '',
        '<path class="sb-pos" d="M.76 0 .36 -.2A.44 .44 0 1 0 .36 .2Z"/></g>',
        caption(def, o.name, def.y - (0.55 + 0.38 * scale) * m),
        '</g>'
      );
    }
    html.push('</svg>');
    return html.join('');
  }
  function labLogic(l, o, r) {
    if (!o || !r) return B.note('选择有行为方案的对象，或在“布置”中为对象指定方案。');
    const sim = l.sim,
      q = sim.q;
    const title = sim.map.behaviorPlans.get(r.id)?.name;
    const last = sim.log.findLast((a) => a.kind === 'transition' && a.actor === o.id && a.plan === r.id);
    const current =
      r.path.map((a) => sim.map.states.get(a.at)?.name).join(' › ') || B.statuses[r.tree.status] || '等待启动';
    const next = (r.path || [])
      .flatMap((layer) => (sim.chart(layer.machineId).outgoing.get(layer.at) || []).map((t) => ({ t, layer })))
      .sort((a, b) => (b.t.priority ?? 50) - (a.t.priority ?? 50) || B.byOrder(a.t, b.t));
    const links = next.map(({ t }) => {
      const chart = sim.chart(t.machineId);
      const label = B.trigger(chart, t),
        target = chart.stateMap.get(t.to)?.name;
      const timer = q.timers.find((a) => a.edge === t.id && a.actor === o.id);
      return (
        '<div class="sb-lab-next"><span>' +
        esc(label) +
        '</span><span aria-hidden="true">→</span><strong>' +
        esc(target) +
        '</strong><small>' +
        (timer ? '剩 ' + show(timer.due - q.time) + ' 秒' : '优先级 ' + (t.priority ?? 50)) +
        '</small></div>'
      );
    });
    const log = sim.log.filter((a) => a.actor === o.id && ['node', 'rules', 'return'].includes(a.kind)).slice(-6);
    return (
      '<div class="sb-logic"><div class="sb-logic-title"><span>' +
      esc(o.name) +
      ' · ' +
      esc(title) +
      '</span><strong>' +
      esc(current) +
      '</strong><span>' +
      esc(last ? last.why || last.text : r.blocked || '从初始设计开始') +
      '</span></div>' +
      (links.length
        ? '<div class="sb-logic-list">' + B.heading('可触发的转换') + links.join('') + '</div>'
        : log.length
          ? '<div class="sb-logic-list">' +
            B.heading('最近执行') +
            log.map((a) => B.note(a.text)).join('') +
            '</div>'
          : B.note('当前没有待判断的转换。')) +
      '</div>'
    );
  }
  function bindMap(l, root) {
    root.addEventListener('pointerdown', (ev) => {
      const unit = ev.target.closest('[data-place]');
      if (!unit || ev.button !== 0) return;
      const id = unit.dataset.place;
      const svg = unit.closest('svg');
      const o = l.sim.actor(id);
      if (!o) {
        if (l.tab === 'objects') B.labForms.objectForm(l, id);
        return;
      }
      ev.preventDefault();
      l.pause();
      const inv = svg.getScreenCTM().inverse();
      const start = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(inv);
      const origin = { x: o.x, y: o.y };
      l.actorId = id;
      l.planId = '';
      l.drag = { id, ...origin };
      root.setPointerCapture(ev.pointerId);
      root.focus({ preventScroll: true });
      root.onpointermove = (e) => {
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
        l.drag = { id, x: +(origin.x + p.x - start.x).toFixed(2), y: +(origin.y + p.y - start.y).toFixed(2) };
        l.renderScene();
      };
      root.onpointerup = root.onpointercancel = (e) => {
        const draft = l.drag;
        delete l.drag;
        root.onpointermove = root.onpointerup = root.onpointercancel = null;
        if (e.type !== 'pointercancel' && (origin.x !== draft.x || origin.y !== draft.y))
          l.move(id, draft.x, draft.y);
        else l.render();
      };
      l.renderScene();
    });
    root.addEventListener('keydown', (ev) => {
      const dir = {
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        w: [0, -1],
        s: [0, 1],
        a: [-1, 0],
        d: [1, 0]
      }[ev.key];
      if (!dir || ev.altKey || ev.metaKey || ev.ctrlKey || l.draft.scene.mode !== 'space') return;
      const o = l.sim.q.actors.find((a) => a.kind === 'player') || l.sim.actor(l.actorId);
      if (!o) return;
      ev.preventDefault();
      ev.stopPropagation();
      const step = (o.speed || 2) * (ev.shiftKey ? 0.5 : 0.15);
      const target = [o.x + dir[0] * step, o.y + dir[1] * step];
      const hit = L.blocked(l.sim.world, [o.x, o.y], target, 'player', o.id);
      if (hit) return l.notify('前方被「' + hit.name + '」挡住。');
      l.move(o.id, ...target, L.heading([o.x, o.y], target));
    });
  }
  Object.assign(B, { labMap, labLogic, bindMap, labNumber: show });
})();
