'use strict';
(() => {
  const L = window.LD,
    { placed, xy, clamp } = L;
  function clipSight(g, c, sight) {
    const clip = (points) => {
      g.beginPath();
      for (const p of points) g.lineTo(...c.screen(p));
      g.closePath();
      g.clip();
    };
    if (sight.w) {
      const [x, y] = c.screen(sight.center),
        w = sight.w * c.z,
        h = sight.h * c.z;
      g.beginPath();
      g.rect(x - w / 2, y - h / 2, w, h);
      g.clip();
    }
    clip(sight.shape);
    if (sight.outline) clip(sight.outline);
  }
  function trail(g, c, w, color) {
    g.save();
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = color;
    g.lineWidth = 2.6;
    g.beginPath();
    let start = true;
    for (let i = 0; i <= w.cursor; i++) {
      const { q } = w.frames[i];
      if (q.floorId !== w.q.floorId) {
        start = true;
        continue;
      }
      const p = c.screen(q.pos);
      if (start || (i && q.transit !== w.frames[i - 1].q.transit)) g.moveTo(...p);
      else g.lineTo(...p);
      start = false;
    }
    g.stroke();
    g.restore();
  }
  // The fog mask contains only the prefix being viewed. Previously observed doors and actors
  // never reveal objects through a wall or after a rewind.
  function memory(g, c, p, opt) {
    const { w } = p,
      { q } = w,
      m = (p.fog ??= {});
    const key = [q.floorId, c.w, c.h, c.x, c.y, c.z, g.canvas.width, g.canvas.height, opt.t.bg].join(':');
    if (key !== m.key || m.index > w.cursor || m.last !== w.frames[m.index]) {
      m.key = key;
      m.index = -1;
      m.canvas ??= document.createElement('canvas');
      m.canvas.width = g.canvas.width;
      m.canvas.height = g.canvas.height;
    }
    const ctx = m.canvas.getContext('2d');
    ctx.setTransform(g.getTransform());
    while (m.index < w.cursor) {
      const f = w.frames[++m.index];
      m.last = f;
      if (f.q.floorId !== q.floorId || !f.sight) continue;
      ctx.save();
      clipSight(ctx, c, f.sight);
      ctx.fillRect(0, 0, c.w, c.h);
      ctx.restore();
    }
    const landscape = (m.terrain ??= document.createElement('canvas'));
    if (m.drawn !== key) {
      landscape.width = m.canvas.width;
      landscape.height = m.canvas.height;
      const paint = landscape.getContext('2d');
      paint.setTransform(g.getTransform());
      L.paint(paint, w.sc, c, {
        ...opt,
        names: false,
        grid: false,
        backdrop: null,
        transform: (o) =>
          (o.kind === 'instance' && !o.blockPlayer && !o.blockSight) || o.ranges?.length ? null : o
      });
      if (!w.sc.media.size) m.drawn = key;
    }
    const layer = (m.layer ??= document.createElement('canvas'));
    if (layer.width !== m.canvas.width) layer.width = m.canvas.width;
    if (layer.height !== m.canvas.height) layer.height = m.canvas.height;
    const out = layer.getContext('2d');
    out.globalCompositeOperation = 'copy';
    out.drawImage(m.canvas, 0, 0);
    out.globalCompositeOperation = 'source-in';
    out.drawImage(landscape, 0, 0);
    g.save();
    g.resetTransform();
    g.globalAlpha = 0.53;
    g.drawImage(layer, 0, 0);
    g.restore();
  }
  function marker(g, c, w, t) {
    const q = w.q,
      [x, y] = c.screen(q.pos),
      r = Math.max(7, (Math.min(w.model.w, w.model.h) * c.z) / 2);
    const danger = w.observe().risks.length;
    g.save();
    g.translate(x, y);
    g.lineWidth = 1.6;
    g.strokeStyle = danger ? '#dc5437' : t.blue;
    g.fillStyle = g.strokeStyle;
    if (w.model.shape !== 'circle') {
      const a = w.model.w * c.z,
        b = w.model.h * c.z;
      g.beginPath();
      g.roundRect(-a / 2, -b / 2, a, b, w.model.shape === 'rect' ? 0 : Math.min(a, b) / 2);
      g.stroke();
    }
    g.beginPath();
    g.arc(0, 0, r + 4, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(0, 0, r + 1, 0, Math.PI * 2);
    g.fill();
    g.rotate((q.angle * Math.PI) / 180);
    g.fillStyle = t.paper;
    g.beginPath();
    g.moveTo(r * 0.8, 0);
    g.lineTo(-r * 0.57, -r * 0.64);
    g.lineTo(-r * 0.3, 0);
    g.lineTo(-r * 0.57, r * 0.64);
    g.closePath();
    g.fill();
    g.restore();
  }
  function gates(g, c, w, t, allow) {
    for (const id of w.geometry().doors) {
      const o = w.actors().get(id);
      if (!o || !allow(o) || !placed(o)) continue;
      const [x, y] = c.screen(xy(o)),
        closed = o.blockPlayer;
      g.save();
      g.translate(x, y);
      g.rotate(((o.angle || 0) * Math.PI) / 180);
      g.strokeStyle = closed ? '#cc4837' : t.focus;
      g.fillStyle = t.paper;
      g.lineWidth = 2.3;
      if (closed) {
        const h = Math.max((o.h * c.z) / 2, 9);
        g.beginPath();
        g.moveTo(0, -h);
        g.lineTo(0, h);
        g.stroke();
        g.fillRect(-6, -6, 12, 12);
        g.strokeRect(-6, -6, 12, 12);
        g.beginPath();
        g.moveTo(-3, -3);
        g.lineTo(3, 3);
        g.moveTo(-3, 3);
        g.lineTo(3, -3);
        g.stroke();
      }
      g.restore();
    }
  }
  function facing(g, c, w, t, sight) {
    g.save();
    clipSight(g, c, sight);
    g.globalAlpha = 0.09;
    g.fillStyle = t.blue;
    g.fillRect(0, 0, c.w, c.h);
    g.restore();
  }
  function focusTargets(g, c, p, t) {
    const { w } = p;
    const step = p.mode === 'route' && w.canAuto && w.journey.steps[w.q.pc];
    const dest =
      p.dest || (step && step.type === 'move' && (!step.floorId || step.floorId === w.q.floorId) && xy(step));
    if (!dest) return;
    const [x, y] = c.screen(dest);
    g.save();
    g.beginPath();
    g.arc(x, y, 6, 0, 2 * Math.PI);
    g.lineWidth = 2;
    g.strokeStyle = t.blue;
    g.stroke();
    g.setLineDash([4, 5]);
    g.lineWidth = 1.25;
    g.beginPath();
    g.moveTo(...c.screen(w.q.pos));
    g.lineTo(x, y);
    g.stroke();
    g.restore();
  }
  function behaviorPaths(g, c, w, visible, trail) {
    g.save();
    g.strokeStyle = '#d5712d';
    g.lineJoin = 'round';
    g.lineWidth = 2.25;
    for (const o of w.q.joint.actors) {
      if (!w.joint.controlled.has(o.id) || !o.active || o.floorId !== w.q.floorId || !visible(w.object(o.id)))
        continue;
      if (trail) {
        g.setLineDash([]);
        g.beginPath();
        for (const point of o.tracks) g.lineTo(...c.screen(point));
        g.stroke();
      }
      if (!o.motion?.path?.length) continue;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.moveTo(...c.screen(xy(o)));
      for (const point of o.motion.path) g.lineTo(...c.screen(point));
      g.stroke();
    }
    g.restore();
  }
  function paintWalk(g, c, p, opt, view = p.view) {
    const { w } = p,
      { q, model } = w,
      geo = w.geometry(),
      sc = geo.sc,
      observer = w.observe();
    const god = view === 'god' || view === 'dual',
      t = opt.t;
    const sight = w.frames[w.cursor].sight || L.visibleArea(geo.world, q, model);
    const visible = (o) =>
      !w.disabled(o) && !q.hidden.has(o.id) && !o.hidden && !sc.layerMap.get(o.layerId)?.hidden;
    const actor = (o) => visible(o) && (god || observer.visible.has(o.id));
    const config = {
      ...opt,
      grid: false,
      solo: '',
      selected: new Set(),
      readOnly: true,
      exclude: geo.dynamic,
      transform: (o) => (visible(o) ? o : null),
      names: god && opt.names
    };
    g.save();
    g.beginPath();
    g.rect(0, 0, c.w, c.h);
    g.clip();
    if (!god) {
      g.fillStyle = '#101c2a';
      g.fillRect(0, 0, c.w, c.h);
      if (view === 'fog' && model.remember !== false) memory(g, c, p, config);
    } else {
      const stamp = [q.eventCount, q.levelId, q.floorId, q.hidden.size, q.removed.size, q.disabled.size].join(
        ':'
      );
      if (stamp !== p.stamp || p.backIndex > w.cursor) {
        p.stamp = stamp;
        p.backdrop = {};
      }
      p.backIndex = w.cursor;
      config.backdrop = p.backdrop;
    }
    g.save();
    if (!god) clipSight(g, c, sight);
    L.paint(g, sc, c, config);
    const actors = [...w.actors().values()].filter(actor);
    if (god) {
      facing(g, c, w, t, sight);
      if (p.showRanges) L.paintRanges(g, c, geo.world, [...geo.sensors.filter(visible), ...actors]);
    }
    L.paintActors(g, c, sc, config, actors);
    gates(g, c, w, t, actor);
    g.restore();
    if (!god) {
      const known = new Map();
      const mark = (o) => {
        if (o && o.floorId === q.floorId && visible(o) && !observer.visible.has(o.id)) known.set(o.id, o);
      };
      if (model.showGoals !== false) for (const id of q.known) mark(w.object(id));
      if (model.showEnemies) {
        geo.sensors.forEach(mark);
        for (const o of w.actors().values()) if (o.ranges?.length) mark(o);
      }
      if (model.showItems)
        for (const t of w.rules('interact'))
          if (t.responses.some((a) => a.type === 'give' || a.type === 'resource')) {
            if (t.event.objectId) mark(w.object(t.event.objectId));
            if (t.event.capsuleId)
              for (const o of sc.rows) if (o.capsuleId === t.event.capsuleId) mark(w.object(o.id));
          }
      L.paintActors(g, c, sc, config, known.values(), 'generated');
    }
    if (god && w.joint) behaviorPaths(g, c, w, visible, p.trail);
    if (p.trail && god) trail(g, c, w, t.blue);
    if (god || p.mode === 'free') focusTargets(g, c, p, t);
    marker(g, c, w, t);
    if (view === 'dual') {
      const width = Math.min(340, c.w * 0.36),
        height = Math.min(200, c.h * 0.42),
        right = c.w - width - 9,
        y = 9;
      const [px, py] = c.screen(q.pos);
      if (py < y + height + 22) {
        if (px > right - 22) p.insetLeft = true;
        if (px < width + 31) p.insetLeft = false;
      }
      const x = p.insetLeft ? 9 : right;
      p.inset = { x, y, width, height };
      const inset = L.camera(
        { x: q.pos[0], y: q.pos[1], z: (Math.min(width, height) / model.sight) * 0.64 },
        width,
        height
      );
      g.save();
      g.translate(x, y);
      paintWalk(g, inset, p, opt, 'player');
      g.lineWidth = 1.8;
      g.strokeStyle = t.edge;
      g.strokeRect(0, 0, width, height);
      g.fillStyle = '#fff';
      g.font = '600 11px system-ui';
      g.fillText('玩家视野', 7, 16);
      g.restore();
    }
    g.restore();
  }
  Object.assign(L, { paintWalk, trail, clipSight });
})();
