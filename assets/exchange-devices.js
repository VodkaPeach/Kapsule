'use strict';
(() => {
  const X = window.WorkspaceIO;
  const screen = { w: 975, h: 450, id: '19.5:9', left: 0, right: 0, top: 0, bottom: 0, round: 32, cut: '无' };
  const placement = ['x', 'y', 'w', 'h', 'angle', 'hitW', 'hitH', 'dx', 'dy', 'anchor', 'ref', 'overrides'];
  function place(plan, nodes, move, c) {
    const d = plan.screen || screen;
    const fixed = nodes.filter((n) => !move.has(n));
    const priority = (n) =>
      Math.max(
        0,
        ...(plan.bindings || [])
          .filter((b) => b.platform === 'touch' && b.base.keys.includes(n.id))
          .flatMap((b) => b.base.targets.map((t) => plan.frequency?.[t] || 0))
      );
    for (const n of [...move].sort((a, b) => priority(b) - priority(a))) {
      const left = /摇杆|方向/.test(n.type) || n.hud;
      const width = Math.max(n.w, n.hitW),
        height = Math.max(n.h, n.hitH);
      const startX = d.left + width / 2 + 8,
        endX = d.w - d.right - width / 2 - 8;
      const startY = d.top + height / 2 + 8,
        endY = d.h - d.bottom - height / 2 - 8;
      let found = false;
      for (let y = 0; y <= endY - startY && !found; y += 16)
        for (let x = 0; x <= endX - startX; x += 16) {
          const px = left ? startX + x : endX - x,
            py = n.hud ? startY + y : endY - y;
          if (
            fixed.some(
              (b) =>
                Math.abs(b.x - px) < (width + Math.max(b.w, b.hitW)) / 2 + 8 &&
                Math.abs(b.y - py) < (height + Math.max(b.h, b.hitH)) / 2 + 8
            )
          )
            continue;
          n.x = px;
          n.y = py;
          found = true;
          break;
        }
      if (!found) {
        n.x = d.w / 2;
        n.y = d.h / 2;
        c.warnings.push((n.label || n.type) + ' · 安全区空间不足，请调整位置');
      }
      n.ref = { ...d };
      fixed.push(n);
    }
  }
  X.prepareDevices = (c, r, p) => {
    const layout = c.d.workspace === 'ui' ? 'file' : c.opt.layout || 'keep';
    if (layout === 'keep' && p)
      for (const key of ['labels', 'screen', 'devices']) if (p[key]) r[key] = X.copy(p[key]);
    if (layout === 'reset') r.labels = {};
    if (r.screen) r.screen = { ...screen, ...r.screen };
    for (const b of Object.values(r.backgrounds || {})) {
      for (const [k, v] of Object.entries({
        x: 0,
        y: 0,
        alpha: 65,
        scale: 100,
        left: 0,
        right: 0,
        top: 0,
        bottom: 0
      }))
        b[k] ??= v;
    }
    if (!r.nodes) return;
    const move = new Set();
    for (const n of r.nodes) {
      const old = p?.nodes?.find((a) => a.id === n.id);
      if (old) {
        for (const [key, v] of Object.entries(old))
          if (c.d.workspace !== 'ui' && (!(key in n) || ((layout === 'keep' || old.locked) && placement.includes(key))))
            n[key] = X.copy(v);
      }
      const wide = ['矩形', '开关', '滑条'].includes(n.type);
      if (!old && c.d.workspace !== 'ui') {
        n.line ??= '#ffffff';
        n.label ??= '';
        n.group ??= '';
        n.points ??= '0,-40 40,0 0,40 -40,0';
      }
      n.type ??= '圆形';
      n.w ??= wide ? 150 : 80;
      n.h ??= wide ? 50 : 80;
      for (const [k, v] of Object.entries({
        angle: 0,
        alpha: 90,
        radius: 10,
        hitW: n.w,
        hitH: n.h,
        dx: 0,
        dy: 0,
        font: 16
      }))
        n[k] ??= v;
      if (!Number.isFinite(n.x) || !Number.isFinite(n.y) || (layout === 'reset' && !old?.locked && !n.locked))
        move.add(n);
    }
    place({ ...p, ...r }, r.nodes, move, c);
  };
})();
