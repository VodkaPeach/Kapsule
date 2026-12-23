(function () {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const names = { keyboard: '键鼠', gamepad: '手柄', touch: '触屏' };
  const layouts = { keyboard: '104 键 · 五键鼠标', gamepad: 'Xbox · 标准布局', touch: '横屏 · 19.5 ∶ 9' };

  window.createWorkspaces = function ({ getState, escapeHtml, onSwitch }) {
    const narrow = matchMedia('(max-width: 960px)');
    const theme = $('#theme');
    const stage = $('#device-drawing');
    const viewport = $('#device-viewport');
    const focusButton = $('#focus-mode');
    const toggles = { left: $('#btn-toggle-pool'), right: $('#btn-toggle-inspector') };
    const areas = { graph: $('#graph-area'), mapping: $('#mapping-area') };
    const defaults = () => ({ left: 268, right: 308, hidden: new Set(), focus: false, drawer: null });
    const panes = { graph: defaults(), mapping: defaults() };
    let active = 'graph';
    let view = 'overview';
    let resource = 'capsules';
    let selected = null;
    let poses = {};

    function applyPanels() {
      const config = panes[active];
      const area = areas[active];
      const label = active === 'graph' ? '待处理池' : '映射资源';
      toggles.left.title = '折叠或展开' + label;
      toggles.left.setAttribute('aria-label', toggles.left.title);
      for (const side of ['left', 'right']) {
        const shown = !config.focus && (narrow.matches ? config.drawer === side : !config.hidden.has(side));
        area.querySelector('.sidebar-' + side).classList.toggle('is-collapsed', !shown);
        area.style.setProperty('--' + side + '-w', config[side] + 'px');
        toggles[side].setAttribute('aria-expanded', String(shown));
      }
      focusButton.setAttribute('aria-pressed', String(config.focus));
      focusButton.textContent = config.focus ? '退出专注' : '专注';
    }

    for (const [side, button] of Object.entries(toggles)) {
      button.onclick = () => {
        const config = panes[active];
        config.focus = false;
        if (narrow.matches) config.drawer = config.drawer === side ? null : side;
        else if (config.hidden.has(side)) config.hidden.delete(side);
        else config.hidden.add(side);
        applyPanels();
      };
      for (const [name, area] of Object.entries(areas)) {
        const panel = area.querySelector('.sidebar-' + side);
        const grip = document.createElement('div');
        grip.className = 'resize-handle';
        grip.setAttribute('role', 'separator');
        grip.setAttribute('aria-orientation', 'vertical');
        grip.setAttribute('aria-label', side === 'left' ? '调整左栏宽度' : '调整右栏宽度');
        grip.tabIndex = 0;
        panel.append(grip);
        const resize = (width) => {
          const min = side === 'left' ? 245 : 285;
          panes[name][side] = Math.max(min, Math.min(480, width, innerWidth * 0.34));
          applyPanels();
        };
        const sign = side === 'left' ? 1 : -1;
        grip.onkeydown = (e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            resize(panel.offsetWidth + sign * (e.key === 'ArrowLeft' ? -12 : 12));
          }
        };
        grip.onpointerdown = (e) => {
          e.preventDefault();
          grip.setPointerCapture(e.pointerId);
          const width = panel.offsetWidth;
          grip.onpointermove = (move) => resize(width + sign * (move.clientX - e.clientX));
          grip.onlostpointercapture = () => {
            grip.onpointermove = null;
          };
        };
      }
    }
    narrow.onchange = applyPanels;
    focusButton.onclick = () => {
      panes[active].focus = !panes[active].focus;
      applyPanels();
    };
    $('#reset-panels').onclick = () => {
      panes[active] = defaults();
      applyPanels();
      $('#settings').close();
    };
    $('#btn-settings').onclick = () => $('#settings').showModal();
    try {
      theme.value = localStorage.getItem('kapsule.theme') === 'dark' ? 'dark' : 'light';
    } catch {}
    document.documentElement.dataset.theme = theme.value;
    theme.onchange = () => {
      document.documentElement.dataset.theme = theme.value;
      try {
        localStorage.setItem('kapsule.theme', theme.value);
      } catch {}
    };

    function applyPose() {
      const pose = poses[view];
      stage.style.transform = 'translate(' + pose.x + 'px,' + pose.y + 'px) scale(' + pose.zoom + ')';
      $('[data-scale="reset"]').textContent = Math.round(pose.zoom * 100) + '%';
    }

    function draw() {
      if (active !== 'mapping') return;
      const { groups, items } = getState();
      const fixed = groups.filter((g) => g.fixedRole);
      const available = items.filter((it) => fixed.some((g) => g.id === it.groupId));
      const chosen = available.find((it) => it.id === selected);
      if (!chosen) selected = null;
      for (const btn of document.querySelectorAll('[data-resource]')) {
        btn.classList.toggle('is-active', btn.dataset.resource === resource);
        btn.setAttribute('aria-pressed', String(btn.dataset.resource === resource));
      }
      for (const btn of document.querySelectorAll('[data-view]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.view === view));
      }
      const capsules = fixed
        .map((g) => {
          const list = available.filter((it) => it.groupId === g.id);
          return (
            '<h3>' +
            g.name +
            ' · ' +
            list.length +
            '</h3>' +
            list
              .map(
                (it) =>
                  '<button data-capsule="' +
                  escapeHtml(it.id) +
                  '" aria-pressed="' +
                  (selected === it.id) +
                  '"><span class="color-dot" style="background:' +
                  g.color +
                  '"></span>' +
                  escapeHtml(it.title) +
                  '</button>'
              )
              .join('')
          );
        })
        .join('');
      $('#resource-list').innerHTML =
        resource === 'capsules'
          ? capsules +
            (available.length
              ? ''
              : '<p class="section-note">在关系画布中将胶囊归入固定分组「动作」或「道具」，即可在此查看。</p>')
          : '<h3>设备布局模板</h3>' +
            Object.keys(names)
              .map(
                (id) =>
                  '<button data-layout="' +
                  id +
                  '" aria-pressed="' +
                  (view === id) +
                  '">' +
                  layouts[id] +
                  '</button>'
              )
              .join('');
      $('#resource-detail').innerHTML = chosen
        ? '<h3>' +
          escapeHtml(chosen.title) +
          '</h3><p>' +
          escapeHtml(chosen.summary || '暂无核心说明') +
          '</p><p>' +
          escapeHtml(chosen.tags.map((tag) => '#' + tag).join(' ')) +
          '</p>'
        : '<h3>' +
          (names[view] || '三端总览') +
          '</h3><p>' +
          (layouts[view] || '选择一种设备查看布局。') +
          '</p>';

      stage.classList.toggle('overview', view === 'overview');
      stage.innerHTML = (view === 'overview' ? Object.keys(names) : [view])
        .map(
          (id) =>
            '<button class="device" data-layout="' +
            id +
            '"><strong>' +
            names[id] +
            '</strong>' +
            '<svg></svg><small></small></button>'
        )
        .join('');
      K.render({ state: getState(), view, selected, resource });
      for (const card of stage.querySelectorAll('.device')) {
        const id = card.dataset.layout;
        const caption = K.output.caption(K.ctx, id);
        card.querySelector('small').textContent = caption;
        if (!chosen && view === id) $('#resource-detail > p').textContent = caption;
      }
      poses[view] ??= { x: 0, y: 0, zoom: 1 };
      applyPose();
    }

    function switchTo(area) {
      active = area;
      for (const [id, elem] of Object.entries(areas)) {
        elem.hidden = id !== active;
        $('#' + id + '-tools').hidden = elem.hidden;
        $('[data-area="' + id + '"]').setAttribute('aria-pressed', String(!elem.hidden));
      }
      applyPanels();
      draw();
      onSwitch();
    }
    document
      .querySelectorAll('[data-area]')
      .forEach((btn) => (btn.onclick = () => switchTo(btn.dataset.area)));
    $('#mapping-tools').onclick = (e) => {
      if (e.target.dataset.view) {
        K.ui.key = '';
        view = e.target.dataset.view;
        draw();
      }
    };
    areas.mapping.onclick = (e) => {
      const btn = e.target.closest('button');
      if (!btn || !btn.matches('[data-capsule],[data-resource],[data-layout],[data-scale]')) return;
      if (btn.dataset.capsule) selected = btn.dataset.capsule;
      if (btn.dataset.resource) resource = btn.dataset.resource;
      if (btn.dataset.layout) view = btn.dataset.layout;
      if (btn.dataset.scale) {
        const pose = poses[view];
        if (btn.dataset.scale === 'reset') poses[view] = { x: 0, y: 0, zoom: 1 };
        else pose.zoom = Math.max(0.4, Math.min(3, pose.zoom * (btn.dataset.scale === 'in' ? 1.2 : 1 / 1.2)));
        applyPose();
        return;
      }
      draw();
    };
    viewport.onpointerdown = (e) => {
      if (e.button !== 2 && e.button !== 1) return;
      e.preventDefault();
      viewport.setPointerCapture(e.pointerId);
      const pose = poses[view];
      const start = { ...pose };
      viewport.onpointermove = (move) => {
        pose.x = start.x + move.clientX - e.clientX;
        pose.y = start.y + move.clientY - e.clientY;
        applyPose();
      };
      viewport.onlostpointercapture = () => {
        viewport.onpointermove = null;
      };
    };
    viewport.oncontextmenu = (e) => e.preventDefault();
    viewport.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const pose = poses[view],
          before = pose.zoom;
        pose.zoom = Math.max(0.4, Math.min(3, pose.zoom * Math.exp(-e.deltaY * 0.001)));
        const rect = viewport.getBoundingClientRect();
        pose.x += (e.clientX - rect.left - rect.width / 2 - pose.x) * (1 - pose.zoom / before);
        pose.y += (e.clientY - rect.top - rect.height / 2 - pose.y) * (1 - pose.zoom / before);
        applyPose();
      },
      { passive: false }
    );

    return {
      draw,
      isGraph: () => active === 'graph',
      reveal(side) {
        panes[active].focus = false;
        panes[active].hidden.delete(side);
        if (narrow.matches) panes[active].drawer = side;
        applyPanels();
      },
      graph() {
        switchTo('graph');
      },
      show(platform, id) {
        resource = 'capsules';
        selected = id;
        view = platform;
        switchTo('mapping');
      },
      reset() {
        K.reset();
        selected = null;
        poses = {};
        resource = 'capsules';
        view = 'overview';
        switchTo('graph');
      }
    };
  };
})();
