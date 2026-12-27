'use strict';
(() => {
  const P = window.PG,
    { btn, dialog, bind, form, select, narrow, note } = P.ui;
  P.modules.push((e) => {
    const { ui, area, board, actions, host } = e,
      frame = board.querySelector('#pg-frame');
    let drag,
      pressTimer,
      space = false,
      pinch,
      dropEl,
      ghost;
    const touches = new Map();
    const pos = (ev) => {
      const r = board.getBoundingClientRect();
      return [ev.clientX - r.left, ev.clientY - r.top];
    };
    const hit = (x, y) => {
      const [a, b] = e.at(x, y);
      for (let i = e.nodes.length - 1; i >= 0; i--) {
        const n = e.nodes[i];
        if (a >= n.x && b >= n.y && a <= n.x + P.width && b <= n.y + P.height && !e.hidden?.(n)) return n;
      }
    };
    function clearDrop() {
      dropEl?.classList.remove('pg-hover');
      dropEl = null;
      ghost?.remove();
      ghost = null;
      area.classList.remove('pg-dropping');
    }
    function stop() {
      clearTimeout(pressTimer);
      drag = null;
      ui.target = '';
      ui.wire = null;
      ui.dragged = null;
      frame.hidden = true;
      clearDrop();
      e.invalidate();
    }
    function cancel() {
      stop();
      touches.clear();
      pinch = null;
      space = false;
      ui.placing = ui.link = '';
      ui.tool = 'select';
      e.hint();
    }
    function tool(key) {
      cancel();
      ui.tool = key;
      e.hint(
        key === 'link'
          ? '先点前置成长项，再点后续成长项。'
          : key === 'pan'
            ? '拖动画布平移。按 V 返回选择。'
            : ''
      );
      e.render();
    }
    function chooseCap(cap) {
      if (!e.graph) {
        actions.new();
        return;
      }
      const same = ui.placing === cap;
      cancel();
      ui.view = 'graph';
      ui.placing = same ? '' : cap;
      if (!same) e.hint('点空白处放置「' + e.a.items.get(cap).title + '」，点成长项选择用途。');
      host.dismiss();
      e.render();
    }
    function applyCap(cap, n, slot) {
      if (!n) return;
      e.focus([n.id]);
      const attach = (v) => {
        if (v === 'associate') e.fields.associate(cap, n.id);
        else if (v === 'active') e.rule('condition', null, cap, '', e.a.activePath(n.id).id);
        else e.rule(v, null, cap);
      };
      if (slot) attach(slot);
      else
        form(
          '使用「' + e.a.items.get(cap).title + '」',
          note(n.name) +
            select(
              'use',
              '用途',
              [
                ['associate', '关联到该成长项'],
                ['condition', '要求持有'],
                ['cost', '作为资源成本'],
                ['effect', '作为奖励']
              ],
              n.capsuleId ? 'cost' : 'associate'
            ),
          (v) => {
            attach(v.use);
          },
          '继续'
        );
    }
    e.useCapsule = (cap, point) => {
      if (!e.graph) return host.toast('请先新建或打开一张成长图');
      if (ui.walk || ui.view !== 'graph') return host.toast('请回到成长图编辑视图再放置胶囊');
      if (!point) return e.add(null, null, cap);
      if (!point.hit.closest('#pg-board,[data-drop]')) return host.toast('请拖到成长图或成长项的用途栏');
      dropCap(cap, ...pos(point), point.hit);
    };
    function dropCap(cap, x, y, el) {
      const dock = el?.closest('[data-drop]'),
        on = el?.closest('#pg-board');
      ui.placing = '';
      e.hint();
      if (dock && e.item) return applyCap(cap, e.item, dock.dataset.drop);
      if (!on || !e.graph) return;
      const n = hit(x, y);
      if (n) return applyCap(cap, n);
      const [a, b] = e.at(x, y);
      e.add(Math.round(a - P.width / 2), Math.round(b - P.height / 2), cap);
    }
    function menu(n) {
      if (!n || ui.walk) return;
      cancel();
      if (!ui.selected.has(n.id)) e.focus([n.id]);
      const d = dialog(
        n.name,
        [
          btn('right', '编辑成长项', 'sliders'),
          btn('startLink', '设为前置', 'link', n.id),
          btn('copyOptions', '复制成长项…', 'copy'),
          btn('copy', '复制到剪贴板', 'copy'),
          ui.clip ? btn('paste', '粘贴', 'add') : '',
          btn('lock', n.locked ? '解除位置锁定' : '锁定位置', 'pin', n.id),
          e.contextMenu?.(n) || '',
          btn('remove', '移除成长项', 'remove', '', 'pg-danger')
        ].join(''),
        'pg-context'
      );
      const root = d.querySelector('.pg-content');
      root.addEventListener('click', (ev) => {
        if (ev.target.closest('button')) d.close();
      });
      bind(root, actions);
    }
    function startLink(key) {
      ui.link = key;
      ui.tool = 'link';
      ui.placing = '';
      host.dismiss();
      e.hint('已选「' + e.a.caption('growthItems', key) + '」，请点后续成长项。');
      e.render();
    }
    function activate(n, multi = false, port = false) {
      if (!n) return;
      if (ui.walk) {
        e.focus([n.id]);
        e.right.scrollTop = 0;
        if (narrow()) host.reveal('right');
        return;
      }
      if (e.handleNode?.(n)) return;
      if (ui.placing) {
        const cap = ui.placing;
        cancel();
        applyCap(cap, n);
        return;
      }
      if (ui.link) {
        const from = ui.link;
        cancel();
        e.connect(from, n.id);
        e.render();
        return;
      }
      if (port || ui.tool === 'link') return startLink(n.id);
      const set = multi ? new Set(ui.selected) : new Set();
      if (set.has(n.id)) set.delete(n.id);
      else set.add(n.id);
      if (e.pose().z < 0.29) e.center(n);
      e.focus(set);
    }
    function pair() {
      const [[x, y], [u, v]] = [...touches.values()];
      return { x: (x + u) / 2, y: (y + v) / 2, d: Math.max(1, Math.hypot(x - u, y - v)) };
    }
    function down(ev) {
      if (!e.active() || ui.view !== 'graph' || ev.button > 1 || ev.target.closest('#pg-empty, [data-pg]'))
        return;
      const cap = ev.target.closest('[data-cap]')?.dataset.cap;
      if (!cap && !board.contains(ev.target)) return;
      if (!cap && !e.graph) return;
      if (!cap && narrow() && host.dismiss()) {
        ev.preventDefault();
        return;
      }
      const [x, y] = pos(ev);
      if (ev.pointerType === 'touch' && !cap) touches.set(ev.pointerId, [x, y]);
      if (touches.size === 2) {
        stop();
        const a = pair();
        pinch = { ...a, z: e.pose().z, anchor: e.at(a.x, a.y) };
        board.setPointerCapture(ev.pointerId);
        return;
      }
      if (drag || pinch) return;
      const n = cap ? null : e.a.growthItems.get(ev.target.closest('.pg-node')?.dataset.id) || hit(x, y),
        port = ev.target.classList.contains('pg-out');
      const mode = ui.walk
        ? 'pan'
        : cap
          ? 'capsule'
          : space || ev.button === 1 || ui.tool === 'pan'
            ? 'pan'
            : port || (ui.tool === 'link' && n && !ui.link)
              ? 'wire'
              : n
                ? 'move'
                : ev.pointerType === 'touch' && !ev.shiftKey
                  ? 'pan'
                  : 'marquee';
      const multi = ev.shiftKey || ev.metaKey || ev.ctrlKey;
      const ids =
        n && ui.selected.has(n.id)
          ? new Set(ui.selected)
          : multi
            ? new Set([...ui.selected, ...(n ? [n.id] : [])])
            : new Set(n ? [n.id] : []);
      drag = { id: ev.pointerId, x, y, mode, n, port, cap, multi, ids, pose: { ...e.pose() } };
      if (!cap) {
        board.focus({ preventScroll: true });
        board.setPointerCapture(ev.pointerId);
        if (ev.pointerType !== 'touch') ev.preventDefault();
      } else ev.target.closest('[data-cap]').setPointerCapture(ev.pointerId);
      if (n && ev.pointerType === 'touch') pressTimer = setTimeout(() => menu(n), 550);
    }
    function move(ev) {
      if (!e.active()) return;
      if (!drag && !pinch) return;
      const [x, y] = pos(ev);
      if (touches.has(ev.pointerId)) touches.set(ev.pointerId, [x, y]);
      if (pinch && touches.size >= 2) {
        const a = pair(),
          z = P.clamp((pinch.z * a.d) / pinch.d, 0.015, 2.5);
        e.setPose({ x: a.x - pinch.anchor[0] * z, y: a.y - pinch.anchor[1] * z, z });
        return;
      }
      if (drag?.id !== ev.pointerId) return;
      const d = drag,
        dx = x - d.x,
        dy = y - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 5) return;
      d.moved = true;
      clearTimeout(pressTimer);
      if (d.mode === 'capsule') {
        if (!ghost) {
          ghost = document.createElement('div');
          ghost.className = 'pg-ghost';
          ghost.textContent = e.a.items.get(d.cap).title;
          document.body.append(ghost);
          area.classList.add('pg-dropping');
          if (narrow()) host.dismiss();
        }
        ghost.style.transform = `translate(${ev.clientX + 12}px,${ev.clientY + 10}px)`;
        const el = document.elementFromPoint(ev.clientX, ev.clientY);
        const dock = el?.closest('[data-drop],.pg-node,#pg-board');
        if (dropEl !== dock) {
          dropEl?.classList.remove('pg-hover');
          dropEl = dock;
          dock?.classList.add('pg-hover');
          const msg = {
            condition: '要求持有',
            cost: '添加支付成本',
            effect: '授予资源',
            associate: '关联胶囊'
          };
          e.hint(dock ? msg[dock.dataset.drop] || (dock === board ? '新建关联成长项' : '选择胶囊用途') : '');
        }
      } else if (d.mode === 'pan') e.setPose({ ...d.pose, x: d.pose.x + dx, y: d.pose.y + dy });
      else if (d.mode === 'move' && !ui.link && !ui.placing) {
        const snap = (v) => (ui.snap && !ev.altKey ? Math.round(v / 12) * 12 : Math.round(v));
        const sx = snap(d.n.x + dx / d.pose.z) - d.n.x,
          sy = snap(d.n.y + dy / d.pose.z) - d.n.y;
        ui.dragged = new Map();
        for (const id of d.ids) {
          const n = e.a.growthItems.get(id);
          if (n && !n.locked) ui.dragged.set(id, { x: n.x + sx, y: n.y + sy });
        }
      } else if (d.mode === 'wire') {
        ui.wire = { from: d.n, x, y };
        ui.target = hit(x, y)?.id;
      } else if (d.mode === 'marquee') {
        frame.hidden = false;
        Object.assign(frame.style, {
          left: Math.min(d.x, x) + 'px',
          top: Math.min(d.y, y) + 'px',
          width: Math.abs(dx) + 'px',
          height: Math.abs(dy) + 'px'
        });
      }
      e.invalidate();
    }
    function up(ev) {
      touches.delete(ev.pointerId);
      if (pinch) {
        if (!touches.size) pinch = null;
        return;
      }
      if (drag?.id !== ev.pointerId) return;
      const d = drag,
        [x, y] = pos(ev),
        moved = ui.dragged;
      stop();
      if (ev.type === 'pointercancel') {
        e.hint();
        return;
      }
      if (d.moved && (d.cap || d.mode === 'move') &&
          K.crossPane('progression', d.cap || (d.ids.size === 1 && d.n?.capsuleId), ev)) {
        e.hint();
        e.invalidate();
        return;
      }
      if (d.cap) {
        if (!d.moved) return chooseCap(d.cap);
        dropCap(d.cap, x, y, document.elementFromPoint(ev.clientX, ev.clientY));
        return;
      }
      if (d.moved) {
        if (d.mode === 'move' && moved?.size) {
          e.edit(() => {
            for (const [id, p] of moved) Object.assign(e.a.growthItems.get(id), p, { manual: true });
            ui.selected = d.ids;
          });
        } else if (d.mode === 'wire') {
          const dest = hit(x, y);
          cancel();
          if (dest) e.connect(d.n.id, dest.id);
          else e.render();
        } else if (d.mode === 'marquee') {
          const [x1, y1] = e.at(Math.min(x, d.x), Math.min(y, d.y)),
            [x2, y2] = e.at(Math.max(x, d.x), Math.max(y, d.y));
          const ids = d.multi ? new Set(ui.selected) : new Set();
          for (const n of e.nodes)
            if (n.x + P.width >= x1 && n.x <= x2 && n.y + P.height >= y1 && n.y <= y2 && !e.hidden?.(n))
              ids.add(n.id);
          e.focus(ids);
        }
        return;
      }
      if (d.n) return activate(d.n, d.multi, d.port);
      if (ui.placing) return dropCap(ui.placing, x, y, board);
      const link = e.lineAt(x, y);
      if (link) {
        if (ui.walk) return activate(link.to);
        if (d.multi && e.selectEdge) return e.selectEdge(link);
        ui.pathId = link.path.id;
        e.focus([link.to.id]);
        e.rule('condition', link.c);
        return;
      }
      if (ui.link) cancel();
      if (!d.multi) e.focus([]);
    }
    area.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, up);
    window.addEventListener('blur', () => {
      if (e.active()) cancel();
    });
    board.oncontextmenu = (ev) => {
      ev.preventDefault();
      menu(hit(...pos(ev)));
    };
    board.ondblclick = (ev) => {
      if (ui.walk || ev.target.closest('#pg-empty')) return;
      const xy = pos(ev),
        n = hit(...xy);
      if (n) {
        host.reveal('right');
        e.right.querySelector('[data-field=name]')?.select();
        return;
      }
      if (e.graph && !e.lineAt(...xy)) {
        const [x, y] = e.at(...xy);
        e.add(Math.round(x - P.width / 2), Math.round(y - P.height / 2));
      }
    };
    board.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        if (ui.view === 'graph') e.zoom(Math.exp(-ev.deltaY * 0.0015), ...pos(ev));
      },
      { passive: false }
    );
    area.addEventListener('click', (ev) => {
      if (ev.detail) return;
      const n = ev.target.closest('.pg-node'),
        cap = ev.target.closest('[data-cap]');
      if (n) activate(e.a.growthItems.get(n.dataset.id), false, ev.target.classList.contains('pg-out'));
      if (cap) chooseCap(cap.dataset.cap);
    });
    document.addEventListener('keydown', (ev) => {
      if (!K.acceptsKey('progression', ev)) return;
      if (
        !e.active() ||
        document.querySelector('dialog[open]') ||
        ev.target.closest('input,select,textarea,[contenteditable]')
      )
        return;
      const k = ev.key.toLowerCase(),
        mod = ev.ctrlKey || ev.metaKey;
      if (ui.walk) {
        if (k === 'enter' && ev.target.matches('.pg-node'))
          activate(e.a.growthItems.get(ev.target.dataset.id));
        else if (k === 'f') e.fit(false);
        else if (k === 'escape') {
          e.walkPause();
          host.dismiss();
          e.render();
        } else if (!mod && k === ' ') actions.walkNext();
        else return;
        ev.preventDefault();
        return;
      }
      if (e.hotkeys.some((fn) => fn(ev, k, mod))) {
        ev.preventDefault();
        return;
      }
      let fn;
      if (k === 'escape')
        fn = () => {
          cancel();
          host.dismiss();
          e.render();
        };
      else if (ui.view !== 'graph') return;
      else if (mod)
        fn = {
          d: actions.duplicate,
          c: actions.copy,
          v: actions.paste,
          a: () => e.focus(e.nodes.map((n) => n.id))
        }[k];
      else if (k === 'enter' && ev.target.matches('.pg-node'))
        fn = () => activate(e.a.growthItems.get(ev.target.dataset.id), ev.shiftKey);
      else if (k === ' ' && !ev.target.closest('button'))
        fn = () => {
          space = true;
        };
      else if (k === 'f') fn = () => e.fit(true);
      else if (k === 'l' || k === 'v') fn = () => tool(k === 'l' ? 'link' : 'select');
      else if (k === 'delete' || k === 'backspace') fn = actions.remove;
      if (fn) {
        ev.preventDefault();
        fn();
      }
    });
    window.addEventListener('keyup', (ev) => {
      if (ev.key === ' ') space = false;
    });
    document.addEventListener(
      'keydown',
      (ev) => {
        if (
          !ui.walk ||
          !K.acceptsKey('progression', ev) ||
          !e.active() ||
          document.querySelector('dialog[open]') ||
          ev.target.closest('input,select,textarea,[contenteditable]') ||
          !(ev.ctrlKey || ev.metaKey)
        )
          return;
        const k = ev.key.toLowerCase();
        if (!['z', 'y'].includes(k)) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        if (k === 'z' && !ev.shiftKey) actions.walkBack();
        else actions.walkForward();
      },
      true
    );
    e.cancel = cancel;
    Object.assign(actions, { tool, startLink });
    e.hit = hit;
  });
})();
