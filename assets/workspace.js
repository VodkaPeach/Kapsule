(function () {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const names = { keyboard: '键鼠', gamepad: '手柄', touch: '触屏' };
  const layouts = { keyboard: '104 键 · 五键鼠标', gamepad: 'Xbox · 标准布局', touch: '横屏 · 19.5 ∶ 9' };

  // Device silhouettes are layout previews. They don't introduce bindings into the project.
  function keyboard() {
    const rows = [
      'Esc:1.8 F1 F2 F3 F4:1.4 F5 F6 F7 F8:1.4 F9 F10 F11 F12:1.4',
      '~ 1 2 3 4 5 6 7 8 9 0 - = ⌫:2',
      'Tab:1.5 Q W E R T Y U I O P [ ] ∖:1.5',
      'Caps:1.8 A S D F G H J K L ; ’ Enter:2.2',
      'Shift:2.3 Z X C V B N M , . / Shift:2.7',
      'Ctrl:1.25 ◇:1.25 Alt:1.25 Space:6.25 Alt:1.25 ◇:1.25 ☰:1.25 Ctrl:1.25'
    ];
    const navigation = ['Prt Scr Pau', 'Ins Hm Pg↑', 'Del End Pg↓', '', '_ ↑', '← ↓ →'];
    const numpad = ['', 'Num / × −', '7 8 9 +:1:2', '4 5 6', '1 2 3 ↵:1:2', '0:2 .'];
    function bank(lines, start) {
      return lines.map((line, row) => {
        let x = start;
        const y = row * 39 + 16;
        return line.split(' ').map(token => {
          const [name, units = 1, height = 1] = token.split(':');
          const w = units * 36;
          x += w;
          if (!name || name === '_') return '';
          return '<rect x="' + (x - w) + '" y="' + y + '" width="' + (w - 4) + '" height="' + (height * 39 - 5) +
            '" rx="5"/><text x="' + (x - w / 2 - 2) + '" y="' + (y + 17) + '">' + name + '</text>';
        }).join('');
      }).join('');
    }
    return '<svg viewBox="0 0 846 424"><rect class="shell" x="2" y="2" width="842" height="260" rx="16"/>' +
      bank(rows, 16) + bank(navigation, 567) + bank(numpad, 688) +
      '<rect x="377" y="284" width="92" height="136" rx="44"/><path d="M423 284v62m-46 0h92"/>' +
      '<rect class="shell" x="416" y="298" width="14" height="32" rx="6"/><rect x="373" y="340" width="7" height="20" rx="3"/><rect x="373" y="365" width="7" height="20" rx="3"/></svg>';
  }

  function gamepad() {
    const shoulders = [115, 335].map((x, i) => '<rect x="'+x+'" y="6" width="70" height="28" rx="9"/><text x="'+(x+35)+'" y="20">'+(i?'RT':'LT')+'</text><rect x="'+x+'" y="40" width="70" height="22" rx="8"/><text x="'+(x+35)+'" y="51">'+(i?'RB':'LB')+'</text>').join('');
    return '<svg viewBox="0 0 520 378">' + shoulders +
      '<path class="shell" d="M145 68Q73 54 49 187L24 312Q22 369 63 366Q86 364 151 266Q260 276 369 266Q434 364 457 366Q498 369 496 312L471 187Q447 54 375 68Q260 82 145 68Z"/>' +
      '<circle cx="135" cy="145" r="43"/><circle class="shell" cx="135" cy="145" r="32"/><text x="135" y="145">L</text>' +
      '<circle cx="321" cy="226" r="41"/><circle class="shell" cx="321" cy="226" r="30"/><text x="321" y="226">R</text>' +
      '<path d="M185 190h25v23h23v25h-23v23h-25v-23h-23v-25h23Z"/><circle cx="260" cy="116" r="18"/>' +
      '<rect x="203" y="157" width="23" height="11" rx="5"/><rect x="294" y="157" width="23" height="11" rx="5"/>' +
      [[386,104,'Y'], [428,146,'B'], [386,188,'A'], [344,146,'X']].map(([x,y,k]) =>
        '<g data-key="'+k+'"><circle cx="'+x+'" cy="'+y+'" r="19"/><text x="'+x+'" y="'+y+'">'+k+'</text></g>').join('') + '</svg>';
  }

  function touch() {
    return '<svg viewBox="0 0 670 330"><rect class="shell" x="2" y="2" width="666" height="326" rx="46"/>' +
      '<rect x="10" y="15" width="650" height="300" rx="38"/><rect x="42" y="34" width="586" height="259" rx="12" stroke-dasharray="5 5"/>' +
      '<rect class="shell" x="14" y="138" width="9" height="54" rx="5"/><path d="M284 305h102" stroke-width="4"/>' +
      '<circle class="shell" cx="130" cy="204" r="57"/><circle cx="130" cy="204" r="29"/>' +
      '<circle class="shell" cx="550" cy="215" r="37"/><circle cx="461" cy="239" r="24"/><circle cx="482" cy="170" r="24"/><circle cx="563" cy="135" r="22"/></svg>';
  }

  const drawings = { keyboard: keyboard(), gamepad: gamepad(), touch: touch() };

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
        const resize = width => {
          const min = side === 'left' ? 245 : 285;
          panes[name][side] = Math.max(min, Math.min(480, width, innerWidth * .34));
          applyPanels();
        };
        const sign = side === 'left' ? 1 : -1;
        grip.onkeydown = e => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            resize(panel.offsetWidth + sign * (e.key === 'ArrowLeft' ? -12 : 12));
          }
        };
        grip.onpointerdown = e => {
          e.preventDefault();
          grip.setPointerCapture(e.pointerId);
          const width = panel.offsetWidth;
          grip.onpointermove = move => resize(width + sign * (move.clientX - e.clientX));
          grip.onlostpointercapture = () => { grip.onpointermove = null; };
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
    try { theme.value = localStorage.getItem('kapsule.theme') === 'dark' ? 'dark' : 'light'; } catch {}
    document.documentElement.dataset.theme = theme.value;
    theme.onchange = () => {
      document.documentElement.dataset.theme = theme.value;
      try { localStorage.setItem('kapsule.theme', theme.value); } catch {}
    };

    function applyPose() {
      const pose = poses[view];
      stage.style.transform = 'translate(' + pose.x + 'px,' + pose.y + 'px) scale(' + pose.zoom + ')';
      $('[data-scale="reset"]').textContent = Math.round(pose.zoom * 100) + '%';
    }

    function draw() {
      if (active !== 'mapping') return;
      const { groups, items } = getState();
      const fixed = groups.filter(g => g.fixedRole);
      const available = items.filter(it => fixed.some(g => g.id === it.groupId));
      const chosen = available.find(it => it.id === selected);
      if (!chosen) selected = null;
      for (const btn of document.querySelectorAll('[data-resource]')) {
        btn.classList.toggle('is-active', btn.dataset.resource === resource);
        btn.setAttribute('aria-pressed', String(btn.dataset.resource === resource));
      }
      for (const btn of document.querySelectorAll('[data-view]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.view === view));
      }
      const capsules = fixed.map(g => {
        const list = available.filter(it => it.groupId === g.id);
        return '<h3>' + g.name + ' · ' + list.length + '</h3>' +
          list.map(it => '<button data-capsule="' + escapeHtml(it.id) + '" aria-pressed="' + (selected === it.id) +
            '"><span class="color-dot" style="background:' + g.color + '"></span>' + escapeHtml(it.title) + '</button>').join('');
      }).join('');
      $('#resource-list').innerHTML = resource === 'capsules'
        ? capsules + (available.length ? '' : '<p class="section-note">在关系画布中将胶囊归入固定分组「动作」或「道具」，即可在此查看。</p>')
        : '<h3>设备布局模板</h3>' + Object.keys(names).map(id =>
          '<button data-layout="' + id + '" aria-pressed="' + (view === id) + '">' + layouts[id] + '</button>').join('');
      $('#resource-detail').innerHTML = chosen
        ? '<h3>' + escapeHtml(chosen.title) + '</h3><p>' + escapeHtml(chosen.summary || '暂无核心说明') + '</p><p>' +
          escapeHtml(chosen.tags.map(tag => '#' + tag).join(' ')) + '</p>'
        : '<h3>' + (names[view] || '三端总览') + '</h3><p>' + (layouts[view] || '选择一种设备查看布局。') + '</p>';

      stage.classList.toggle('overview', view === 'overview');
      stage.innerHTML = (view === 'overview' ? Object.keys(names) : [view]).map(id =>
        '<button class="device" data-layout="' + id + '"><strong>' + names[id] + '</strong>' +
        drawings[id] + '<small>' + layouts[id] + '</small></button>').join('');
      K.render({state:getState(),view,selected,resource});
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
    document.querySelectorAll('[data-area]').forEach(btn => btn.onclick = () => switchTo(btn.dataset.area));
    $('#mapping-tools').onclick = e => {
      if (e.target.dataset.view) { K.ui.key = ''; view = e.target.dataset.view; draw(); }
    };
    areas.mapping.onclick = e => {
      const btn = e.target.closest('button');
      if (!btn || !btn.matches('[data-capsule],[data-resource],[data-layout],[data-scale]')) return;
      if (btn.dataset.capsule) selected = btn.dataset.capsule;
      if (btn.dataset.resource) resource = btn.dataset.resource;
      if (btn.dataset.layout) view = btn.dataset.layout;
      if (btn.dataset.scale) {
        const pose = poses[view];
        if (btn.dataset.scale === 'reset') poses[view] = { x: 0, y: 0, zoom: 1 };
        else pose.zoom = Math.max(.4, Math.min(3, pose.zoom * (btn.dataset.scale === 'in' ? 1.2 : 1 / 1.2)));
        applyPose();
        return;
      }
      draw();
    };
    viewport.onpointerdown = e => {
      if (e.button !== 2 && e.button !== 1) return;
      e.preventDefault();
      viewport.setPointerCapture(e.pointerId);
      const pose = poses[view];
      const start = { ...pose };
      viewport.onpointermove = move => {
        pose.x = start.x + move.clientX - e.clientX;
        pose.y = start.y + move.clientY - e.clientY;
        applyPose();
      };
      viewport.onlostpointercapture = () => { viewport.onpointermove = null; };
    };
    viewport.oncontextmenu = e => e.preventDefault();

    return {
      draw,
      isGraph: () => active === 'graph',
      reveal(side) {
        panes[active].focus = false;
        panes[active].hidden.delete(side);
        if (narrow.matches) panes[active].drawer = side;
        applyPanels();
      },
      graph() { switchTo('graph'); },
      show(platform,id) {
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
