'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  const keyNames = {
    Escape: 'Esc',
    ArrowRight: '→',
    ArrowLeft: '←',
    ArrowUp: '↑',
    ArrowDown: '↓',
    Space: 'Space',
    Backspace: '⌫',
    ControlLeft: '左Ctrl',
    ControlRight: '右Ctrl',
    ShiftLeft: '左Shift',
    ShiftRight: '右Shift',
    AltLeft: '左Alt',
    AltRight: '右Alt',
    PageDown: 'Pg↓',
    PageUp: 'Pg↑',
    Delete: 'Del',
    CapsLock: 'Caps',
    NumpadEnter: '↵'
  };
  const keyNav = {
    Enter: 'confirm',
    Space: 'confirm',
    Escape: 'back',
    Backspace: 'back',
    ArrowRight: 'right',
    ArrowLeft: 'left',
    ArrowUp: 'up',
    ArrowDown: 'down',
    PageDown: 'next',
    PageUp: 'prev'
  };
  const padCodes = [
    'A',
    'B',
    'X',
    'Y',
    'LB',
    'RB',
    'LT',
    'RT',
    'View',
    'Menu',
    'LS·按下',
    'RS·按下',
    '十字键·上',
    '十字键·下',
    '十字键·左',
    '十字键·右',
    'Home'
  ];
  const padNav = { A: 'confirm', B: 'back', LB: 'prev', RB: 'next' };
  for (const [i, dir] of ['上', '下', '左', '右'].entries())
    for (const axis of ['十字键', 'LS']) padNav[axis + '·' + dir] = ['up', 'down', 'left', 'right'][i];
  // A held ordinary key is part of a chord, just like Shift. Record only accepted walk surfaces.
  const held = new Map();
  window.addEventListener?.('keyup', (e) => held.delete(e.code), true);
  window.addEventListener?.('blur', () => held.clear());
  function keyInput(e) {
    const key =
      keyNames[e.code] ||
      (/^(Key|Digit|Numpad)/.test(e.code) ? e.code.replace(/^(Key|Digit|Numpad)/, '') : e.code || e.key);
    if (e.type === 'keydown') held.set(e.code, key);
    const keys = e.type === 'keydown' ? [...held.values()] : [key];
    for (const [down, name] of [[e.ctrlKey, 'Ctrl'], [e.altKey, 'Alt'], [e.shiftKey, 'Shift']])
      if (down && !keys.some((k) => k.endsWith(name))) keys.unshift('左' + name);
    return { type: 'input', platform: 'keyboard', keys, nav: keys.length === 1 ? keyNav[e.code] : undefined };
  }
  function padInput(pad) {
    const keys = padCodes.filter((k, i) => pad.buttons[i]?.pressed);
    for (const [i, neg, pos] of [
      [0, '左', '右'],
      [1, '上', '下']
    ]) {
      const v = pad.axes[i];
      if (Math.abs(v) > 0.6) keys.push('LS·' + (v < 0 ? neg : pos));
    }
    return { type: 'input', platform: 'gamepad', keys, nav: keys.length === 1 ? padNav[keys[0]] : undefined };
  }
  function hitInput(c, rows, pt) {
    const routes = U.routes(c);
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i],
        { a, n } = r,
        pageId = n.pageId || '';
      if (!U.actionable(a) || (!n.hud && c.settings.input && c.settings.input !== 'touch')) continue;
      if (
        n.hud &&
        !a.interaction?.focus &&
        !a.interaction?.transparent &&
        !routes.some(
          (o) =>
            (o.anyPage || (o.fromPageId || '') === pageId) &&
            (!o.nodeId || o.nodeId === n.id) &&
            ['click', 'hold', 'swipe'].includes(o.trigger)
        )
      )
        continue;
      if (a.clipBox) {
        const b = a.clipBox;
        if (pt.x < b.x || pt.y < b.y || pt.x > b.x + b.w || pt.y > b.y + b.h) continue;
      }
      const t = (-(a.angle || 0) * Math.PI) / 180,
        cos = Math.cos(t),
        sin = Math.sin(t);
      const x = (pt.x - a.x) * cos - (pt.y - a.y) * sin - (n.hud ? 0 : a.dx || 0);
      const y = (pt.x - a.x) * sin + (pt.y - a.y) * cos - (n.hud ? 0 : a.dy || 0);
      const w = n.hud ? a.w : a.hitW || a.w,
        h = n.hud ? a.h : a.hitH || a.h;
      if (Math.abs(x) > w / 2 || Math.abs(y) > h / 2) continue;
      if (
        ['圆形', '圆形图案', '固定摇杆', '浮动摇杆'].includes(n.type) &&
        ((2 * x) / w) ** 2 + ((2 * y) / h) ** 2 > 1
      )
        continue;
      const command = { nodeId: n.id, pageId, control: !n.hud };
      if (!n.hud && U.controlKeys?.(n)?.length > 1) {
        const count = n.sectors || 6;
        if (n.type.endsWith('栏')) command.slot = Math.min(count, Math.floor((x / w + 0.5) * count) + 1);
        else if (Math.hypot(x / w, y / h) > 0.13) {
          const angle = Math.atan2(y / h, x / w) + (n.type === '扇形组' ? Math.PI : Math.PI / 2);
          const width = n.type === '扇形组' ? Math.PI : Math.PI * 2;
          if (angle > width) continue;
          command.slot = Math.floor((((angle + width) % width) / width) * count) + 1;
        }
      }
      return command;
    }
  }
  function gestureInput(cmd, x, y, time) {
    if (Math.hypot(x, y) >= 24)
      return {
        ...cmd,
        type: 'swipe',
        direction: Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up'
      };
    return { ...cmd, type: time > 500 ? 'hold' : 'click' };
  }
  function startPointer(c, rows, e, pt) {
    return {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      button: e.button,
      time: performance.now(),
      hit: e.button === 0 && hitInput(c, rows, pt)
    };
  }
  function finishPointer(c, w, finger, e, mapping) {
    const { x, y, button, time, hit } = finger;
    // Hit testing uses design coordinates. Gesture thresholds stay in CSS pixels at any zoom.
    if (hit) return gestureInput(hit, e.clientX - x, e.clientY - y, performance.now() - time);
    const keys = [['鼠标左键', '中键', '鼠标右键'][button]];
    if (U.acceptsInput(c, w, 'keyboard', keys, mapping))
      return { type: 'input', platform: 'keyboard', keys };
  }
  Object.assign(U, { keyInput, padInput, hitInput, gestureInput, startPointer, finishPointer });
});
