'use strict';
(() => {
  const L = window.LD;
  const keys = {
    w: [0, -1],
    a: [-1, 0],
    s: [0, 1],
    d: [1, 0],
    arrowup: [0, -1],
    arrowdown: [0, 1],
    arrowleft: [-1, 0],
    arrowright: [1, 0]
  };
  // Quantize the live clock so screen refresh rate does not change the simulation or history.
  function controller(e, active, update) {
    let frame = 0,
      pointer;
    const down = new Set();
    function stop() {
      K.playback?.end(stop);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      down.clear();
      const p = active();
      if (!p) return;
      if (p.origin != null && p.origin < p.w.cursor) {
        const f = p.w.frames[p.w.cursor];
        f.operation = true;
        f.from = p.origin;
      }
      p.origin = null;
      p.dest = null;
      p.playing = false;
    }
    function pause() {
      stop();
      update();
    }
    function play(yes = true) {
      const p = active();
      if (!p) return;
      const w = p.w;
      if (!yes) return pause();
      if (p.playing) return;
      if (w.atEnd && (!w.ready || (p.mode === 'route' && !w.canAuto))) return;
      const replay = !w.atEnd && !down.size && !p.dest;
      if (!replay && p.mode !== 'route') p.origin = w.cursor;
      let last = performance.now(),
        rest = 0;
      K.playback?.start('level', stop, update);
      p.playing = true;
      update();
      function animate(now) {
        if (p !== active() || !p.playing) return;
        if (document.hidden || document.querySelector('dialog[open]') ||
            (down.size && K.hasWorkspaceFocus?.('level') === false)) return pause();
        rest += Math.max(0, Math.min(now - last, 200)) * 0.001 * p.rate;
        last = now;
        let changed = false;
        if (replay) {
          let i = w.cursor;
          while (i < w.frames.length - 1 && w.frames[i + 1].t - w.q.t <= rest + 1e-6) i++;
          if (i !== w.cursor) {
            rest -= w.frames[i].t - w.q.t;
            w.restore(i);
            changed = true;
          }
          if (w.atEnd) return pause();
        } else {
          const dir = [0, 0];
          for (const k of down) {
            dir[0] += keys[k][0];
            dir[1] += keys[k][1];
          }
          const input =
            p.mode === 'route' ? { auto: true } : p.dest ? { dest: p.dest } : Math.hypot(...dir) ? { dir } : {};
          while (rest >= 0.1 - 1e-6) {
            rest -= 0.1;
            const ok = w.advance(0.1, input);
            changed = true;
            if (
              !ok ||
              !w.ready ||
              (p.mode === 'route' && !w.canAuto) ||
              (p.dest && L.dist(w.q.pos, p.dest) < 1e-6)
            )
              return pause();
          }
        }
        if (changed) update();
        frame = requestAnimationFrame(animate);
      }
      frame = requestAnimationFrame(animate);
    }
    function seek(index) {
      stop();
      const p = active();
      if (!p) return;
      p.w.restore(index);
      update();
    }
    function perform(action) {
      const p = active();
      if (!p) return;
      stop();
      p.w.perform({ ...action, mode: p.mode });
      update();
    }
    function step(back, kind) {
      const p = active();
      if (!p) return;
      stop();
      const { w } = p;
      if (back) w.stepBack(kind);
      else if (!w.atEnd || p.mode === 'route') w.stepForward(kind);
      else if (kind === 'event') w.advance(30, {}, 'event');
      else w.perform({ type: 'wait', seconds: 1 });
      update();
    }
    L.hook(
      e,
      'specialKey',
      (ev, k, mod) => {
        const p = active();
        if (!p) return false;
        const { w } = p;
        if (mod) return ['d', 'g', 'v', 'a', 'c', 'z', 'y', 'k'].includes(k);
        if (k === 'escape') {
          if (!e.host.dismiss()) e.closeDock();
          return true;
        }
        if (k === ' ') {
          if (!ev.repeat) play(!p.playing);
          return true;
        }
        if (k === 'e') {
          const choice = w.options(p.mode).uses[0];
          if (choice && !ev.repeat) perform({ type: 'interact', id: choice.id });
          return true;
        }
        if (k === 'f') {
          e.actions.walkFit();
          return true;
        }
        if (p.mode === 'free' && keys[k]) {
          if (!w.ready || (ev.repeat && !down.has(k))) return true;
          if (!down.size) {
            stop();
            p.origin = w.cursor;
          }
          down.add(k);
          play();
          return true;
        }
        if (k === 'arrowleft' || k === 'arrowright') {
          step(k === 'arrowleft', ev.shiftKey ? 'event' : p.unit);
          return true;
        }
        return !['tab', 'shift', 'control', 'meta', 'alt', '?', 'enter'].includes(k);
      },
      'first'
    );
    window.addEventListener('keyup', (ev) => {
      const p = active(),
        k = ev.key.toLowerCase();
      if (!p || !down.delete(k) || down.size) return;
      if (p.origin === p.w.cursor && p.w.ready) p.w.advance(0.1, { dir: keys[k] });
      pause();
    });
    window.addEventListener('blur', () => {
      if (active()?.playing) pause();
    });
    L.hook(
      e,
      'pointerSpecial',
      (type, ev, point) => {
        const p = active();
        if (!p) return false;
        if (type === 'cancel') {
          pointer = null;
          return false;
        }
        if (type === 'down') {
          pointer =
            ev.isPrimary && ev.button === 0 && !e.area.querySelector('.sidebar.open')
              ? { point, id: ev.pointerId }
              : null;
        } else if (pointer && pointer.id === ev.pointerId) {
          if (L.dist(point, pointer.point) > 4) {
            pointer = null;
            p.follow = false;
          }
          if (type === 'up' && pointer) {
            pointer = null;
            if (p.view === 'dual' && p.inset) {
              const { x, y, width, height } = p.inset;
              if (point[0] >= x && point[0] <= x + width && point[1] >= y && point[1] <= y + height)
                return false;
            }
            if (p.mode === 'free' && p.w.ready) {
              stop();
              p.dest = e.camera().world(point);
              play();
            }
          }
        }
        return false;
      },
      'first'
    );
    return { stop, play, pause, seek, step, perform };
  }
  L.walkController = controller;
})();
