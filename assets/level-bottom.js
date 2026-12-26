'use strict';
(() => {
  const L = window.LD,
    { esc, $ } = K;
  const { btn, ib, row, select, hook } = L;
  function install(e) {
    const root = $('#ld-bottom'),
      main = $('#ld-main'),
      { ui, actions } = e;
    const docks = (e.docks = {}),
      navigation = (e.quickActions = {});
    const entry = () => docks[ui.dock];
    const height = () => {
      const available =
        main.clientHeight -
        $('#ld-options').offsetHeight -
        $('#ld-status').offsetHeight -
        $('#ld-touch').offsetHeight;
      const max = Math.max(90, available * 0.68);
      const size = Math.round(Math.min(max, Math.max(115, ui.dockHeight || entry()?.height || 215)));
      root.style.height = size + 'px';
      root.querySelector('.ld-split')?.setAttribute('aria-valuenow', size);
    };
    function revealPanel() {
      const group = root.querySelector('[role=group]'),
        tab = group?.querySelector('.is-on');
      if (!tab) return;
      const menu = root.querySelector('.ld-all-panels');
      if (menu) {
        menu.hidden = true;
        menu.hidden = group.scrollWidth <= group.clientWidth + 1;
      }
      const x = tab.getBoundingClientRect(),
        b = group.getBoundingClientRect();
      if (x.left < b.left || x.right > b.right) group.scrollLeft += x.left - b.left - (b.width - x.width) / 2;
    }
    function render() {
      const active = entry();
      root.hidden = !active || !e.sc?.level;
      if (root.hidden) return;
      const old = root.querySelector('.ld-dock-content');
      const scroll = root.dataset.dock === ui.dock ? old?.scrollTop || 0 : 0;
      root.dataset.dock = ui.dock;
      const tabs = Object.entries(docks).filter(([k, d]) => d === active || !d.available || d.available());
      root.innerHTML =
        '<div class="ld-split" role="separator" tabindex="0" aria-label="调整底部面板高度" aria-orientation="horizontal"></div>' +
        '<header class="ld-dock-head"><div role="group" aria-label="底部面板">' +
        tabs.map(([key, a]) => btn('openDock', a.name, a.icon, key, L.on(key === ui.dock), a.name)).join('') +
        '</div>' +
        '<label class="ld-all-panels" title="切换面板" hidden>' +
        L.icon('down') +
        '<select name="allPanels" data-bind="allPanels" aria-label="切换底部面板">' +
        K.options(
          tabs.map(([key, a]) => [key, a.name]),
          ui.dock
        ) +
        '</select></label>' +
        '<span class="ld-fill"></span>' +
        (active.tools?.() || '') +
        ib('closeDock', 'close', active.closeLabel || '收起面板') +
        '</header>' +
        '<div class="ld-dock-content">' +
        active.html() +
        '</div>';
      const grip = root.querySelector('.ld-split');
      let drag;
      grip.onpointerdown = (ev) => {
        ev.preventDefault();
        grip.setPointerCapture(ev.pointerId);
        drag = { y: ev.clientY, h: root.offsetHeight };
      };
      grip.onpointermove = (ev) => {
        if (!drag) return;
        ui.dockHeight = drag.h + drag.y - ev.clientY;
        height();
      };
      grip.onpointerup = grip.onpointercancel = () => {
        drag = null;
        ui.dockHeight = root.offsetHeight;
      };
      grip.onkeydown = (ev) => {
        if (!['ArrowUp', 'ArrowDown'].includes(ev.key)) return;
        ev.preventDefault();
        ev.stopPropagation();
        ui.dockHeight = root.offsetHeight + (ev.key === 'ArrowDown' ? -20 : 20);
        height();
      };
      height();
      root.querySelector('.ld-dock-content').scrollTop = scroll;
      revealPanel();
      active.mount?.(root);
    }
    function close(renderNow = true) {
      const old = entry();
      delete ui.dock;
      root.hidden = true;
      old?.leave?.();
      e.host.pauseHistory(false);
      if (renderNow) e.render();
    }
    function open(key) {
      const def = docks[key];
      if (!def || !e.sc.level) return;
      if (key !== ui.dock) {
        if (!def.keepView && ui.view !== 'plane') e.switchView('plane');
        close(false);
        e.cancel(true);
        e.host.dismiss();
        ui.dock = key;
        if (def.enter?.() === false) {
          close();
          return;
        }
      }
      e.host.pauseHistory(!!e.readOnly?.());
      e.render();
    }
    Object.assign(e, { openDock: open, closeDock: close, renderDock: render });
    e.changes.allPanels = (key) => actions.openDock(key);
    Object.assign(actions, { openDock: open, closeDock: () => close() });
    const stop = () => {
      if (ui.dock) close(false);
    };
    hook(
      e,
      'navExtra',
      () =>
        row(
          ...Object.entries(navigation)
            .filter(([, spec]) => spec.show?.() ?? true)
            .map(([key, r]) => btn('quick', r.label, r.icon, key))
        ),
      'html'
    );
    hook(e, 'beforeGo', stop);
    hook(e, 'onViewChange', stop);
    hook(e, 'stop', stop);
    hook(e, 'resetExtra', stop);
    hook(e, 'afterSync', () => {
      if (!e.sc.level || entry()?.stale?.()) stop();
    });
    hook(e, 'renderExtra', render);
    hook(
      e,
      'specialKey',
      (ev, k) => {
        if (k === 'escape' && ui.dock && !e.host.dismiss() && ui.tool === 'select') {
          close();
          return true;
        }
        return false;
      },
      'first'
    );
    new ResizeObserver(() => {
      if (!root.hidden) {
        height();
        revealPanel();
        e.invalidate();
      }
    }).observe(main);
  }
  L.modules.push(install);
})();
