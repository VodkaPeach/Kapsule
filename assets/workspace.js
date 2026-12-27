(function () {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const names = { keyboard: '键鼠', gamepad: '手柄', touch: '触屏' };
  const layouts = { keyboard: '104 键 · 五键鼠标', gamepad: 'Xbox · 标准布局', touch: '横屏 · 19.5 ∶ 9' };

  window.createWorkspaces = function ({ getState, editProject, saves, useSnapshot, revision, escapeHtml, project, toast, graph, onSwitch, cycle, level, progression, economy, behavior, interfaceEditor, writingEditor }) {
    const narrow = matchMedia('(max-width: 960px)');
    const theme = $('#theme');
    const stage = $('#device-drawing');
    const viewport = $('#device-viewport');
    const focusButton = $('#focus-mode');
    const toggles = { left: $('#btn-toggle-pool'), right: $('#btn-toggle-inspector') };
    const areas = { writing: $('#writing-area'), ui: $('#ui-area'), behavior: $('#behavior-area'), progression: $('#progression-area'), economy: $('#economy-area'), level: $('#level-area'), cycle: $('#cycle-area'), graph: $('#graph-area'), mapping: $('#mapping-area') };
    const defaults = () => ({ left: 268, right: 308, hidden: new Set(), focus: false, drawer: null });
    const panes = { writing: { ...defaults(), left: 224, right: 298 }, ui: { ...defaults(), left: 246, right: 286 }, behavior: defaults(), progression: defaults(), economy: { ...defaults(), left: 246, right: 292 }, level: defaults(), cycle: defaults(), graph: defaults(), mapping: defaults() };
    let active = 'graph';
    let view = 'overview';
    let resource = 'capsules';
    let selected = null;
    let poses = {};

    const guide = K.createGuide(applyPanels);
    const layoutKey = 'kapsule.behavior.panes';
    const writingLayout = 'kapsule.writing.panes';
    try {
      const saved = JSON.parse(localStorage.getItem(writingLayout));
      if (saved && [saved.left, saved.right].every(v => v >= 200 && v <= 480))
        panes.writing = { ...defaults(), left: saved.left, right: saved.right, hidden: new Set(saved.hidden), focus: !!saved.focus };
    } catch {}
    try {
      const saved = JSON.parse(localStorage.getItem(layoutKey));
      if (saved && [saved.left, saved.right].every(v => v >= 245 && v <= 480))
        panes.behavior = { ...defaults(), left: saved.left, right: saved.right, hidden: new Set(saved.hidden), focus: !!saved.focus };
    } catch {}

    function applyPanels() {
      const config = panes[active];
      const area = areas[active];
      const label = active === 'writing' ? '文案目录' : active === 'ui' ? '界面资源' : active === 'behavior' ? '行为资源' : active === 'economy' ? '数值定义库' : active === 'cycle' ? '环路' : ['graph','level','progression'].includes(active) ? '胶囊库' : '映射资源';
      toggles.left.title = '折叠或展开' + label;
      toggles.left.setAttribute('aria-label', toggles.left.title);
      for (const side of ['left', 'right']) {
        const shown =
          !(guide.side && (guide.side === side || narrow.matches)) &&
          !config.focus &&
          (narrow.matches ? config.drawer === side : !config.hidden.has(side));
        area.querySelector('.sidebar-' + side).classList.toggle('is-collapsed', !shown);
        area.style.setProperty('--' + side + '-w', config[side] + 'px');
        toggles[side].setAttribute('aria-expanded', String(shown));
      }
      focusButton.setAttribute('aria-pressed', String(config.focus));
      focusButton.textContent = config.focus ? '退出专注' : '专注';
      if (active === 'behavior' || active === 'writing') {
        try { localStorage.setItem(active === 'writing' ? writingLayout : layoutKey, JSON.stringify({...config, hidden:[...config.hidden]})); } catch {}
      }
    }

    for (const [side, button] of Object.entries(toggles)) {
      button.onclick = () => {
        const config = panes[active];
        if (guide.side === side || (guide.side && narrow.matches)) {
          guide.close();
          config.focus = false;
          config.hidden.delete(side);
          if (narrow.matches) config.drawer = side;
          applyPanels();
          return;
        }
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
      guide.close();
      panes[active].focus = !panes[active].focus;
      applyPanels();
    };
    $('#reset-panels').onclick = () => {
      guide.close();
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
      guide.sync(areas[active], active !== 'mapping' ? active : view === 'touch' ? 'touch' : 'mapping');
      if (active === 'writing') return writingEditor.draw();
      if (active === 'ui') return interfaceEditor.draw();
      if (active === 'economy') return economy.draw();
      if (active === 'behavior') return behavior.draw();
      if (active === 'level') return level.draw();
      if (active === 'progression') return progression.draw();
      if (active === 'cycle') return cycle.draw();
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
            '<h3 class="group-heading"><span>' +
            escapeHtml(g.name) +
            ' <small>' +
            list.length +
            '</small></span>' +
            (list.length
              ? '<span class="platforms">' +
                Object.values(names)
                  .map((name) => '<span>' + name + '</span>')
                  .join('') +
                '</span>'
              : '') +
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
                  '"></span><span class="capsule-name"></span></button>'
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
              : '<p class="section-note">在上方新建动作或道具，也可以在关系画布中把已有胶囊移入这两个固定分组。</p>')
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
        ? '<h3 class="capsule-title">' +
          escapeHtml(chosen.title) +
          '</h3>' +
          (chosen.summary ? '<p>' + escapeHtml(chosen.summary) + '</p>' : '') +
          (chosen.tags.length
            ? '<p class="section-note">' + escapeHtml(chosen.tags.map((tag) => '#' + tag).join(' ')) + '</p>'
            : '')
        : view === 'overview'
          ? '<p class="section-note">点选胶囊可查看三端映射。点击矩阵中的输入位可编辑映射。</p>'
          : '';

      stage.classList.toggle('overview', view === 'overview');
      stage.innerHTML = (view === 'overview' ? Object.keys(names) : [view])
        .map(
          (id) =>
            '<button class="device" data-layout="' +
            id +
            '"><span class="device-heading"><strong>' +
            names[id] +
            '</strong><small></small></span><svg></svg></button>'
        )
        .join('');
      K.render({ state: getState(), view, selected, resource });
      for (const card of stage.querySelectorAll('.device')) {
        const id = card.dataset.layout;
        const meta = card.querySelector('small');
        if (!meta.textContent) {
          meta.textContent =
            id === 'keyboard'
              ? K.ui.layout || '104 键'
              : id === 'gamepad'
                ? K.ui.model
                : K.touch.screen(K.ctx).id;
        }
        card.setAttribute('aria-label', names[id] + ' ' + meta.textContent);
      }
      poses[view] ??= { x: 0, y: 0, zoom: 1 };
      applyPose();
    }

    function reveal(side) {
      panes[active].focus = false;
      panes[active].hidden.delete(side);
      if (narrow.matches) panes[active].drawer = side;
      applyPanels();
    }

    const mappingView = K.scene(K.ui, 'plan scene sheet game device rotated model layer key multi editScope deviceOverride', 'search filter');
    const mapping = {
      leave() {
        K.touch.cancelGesture?.();
        viewport.onpointermove = null;
      },
      capture: disk => ({ view, resource, selected, poses: structuredClone(poses), settings: mappingView.capture(disk) }),
      locate(t) {
        view = t.position?.view || t.device || 'overview';
        if (t.position) poses[view] = { x: t.position.x, y: t.position.y, zoom: t.position.z };
        resource = 'capsules';
        selected = t.refs[0] || null;
        Object.assign(K.ui, {
          plan: t.plan, scene: t.kind === 'scenes' ? t.id : '', game: '', sheet: '', key: t.key || '', multi: [], search: ''
        });
        draw();
      },
      restore(point) {
        ({ view, resource, selected, poses } = structuredClone(point));
        mappingView.restore(point.settings);
      }
    };
    const editors = { graph, cycle, mapping, writing: writingEditor, ui: interfaceEditor, level, behavior, economy, progression };
    const trail = K.createTrail({ active: () => active, switchTo, areas, panes, editors, toast, inspection: () => navigation.inspection() });
    function navigate(t, options = {}) {
      if (!t || !Object.hasOwn(editors, t.area)) return toast('目标已不存在');
      const from = active;
      const ok = switchTo(t.area, {
        temporary: true, ...options, after: () => editors[t.area].locate(t, from)
      });
      if (ok) navigation.remember(t);
      return ok;
    }
    const navigation = K.createNavigation({
      project, getState, editProject, saves, useSnapshot, revision, guide, toast, switchTo, navigate, capture: trail.capture, active: () => active, reveal
    });
    function switchTo(area, options = {}) {
      if (!Object.hasOwn(areas, area)) return false;
      if (active === 'economy' && (area !== active || options.after || options.entry) && !options.reset && !economy.leave()) return false;
      const entry = trail.begin(area, options);
      if (active !== 'economy' && (area !== active || options.after || options.entry)) editors[active].leave?.();
      if (!entry && !options.reset && !options.after && active === 'mapping' && area === 'ui') interfaceEditor.fromMapping(K.ctx);
      active = area;
      for (const [id, elem] of Object.entries(areas)) {
        elem.hidden = id !== active;
        $('#' + id + '-tools').hidden = elem.hidden;
        $('[data-area="' + id + '"]').setAttribute('aria-pressed', String(!elem.hidden));
      }
      const restored = trail.restore(entry, () => {
        options.visit?.();
        if (options.reveal) reveal(options.reveal);
        else applyPanels();
        navigation.sync();
        draw();
        onSwitch();
      });
      trail.finish(restored === false ? null : entry);
      if (options.entry) navigation.restoreInspection(options.entry.inspection);
      options.after?.();
      return true;
    }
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
      switchTo,
      backReference: trail.back,
      references: navigation.references,
      navigate,
      remember: trail.remember,
      checkpoint: trail.checkpoint,
      prepareReplace: () => active !== 'economy' || economy.leave(),
      isGraph: () => active === 'graph',
      reveal,
      dismiss() {
        if (narrow.matches && panes[active].drawer) {
          panes[active].drawer = null;
          applyPanels();
          return true;
        }
        return false;
      },
      graph() {
        switchTo('graph');
      },
      show(platform, id) {
        if (active === 'mapping') {
          resource = 'capsules';
          selected = id;
          view = platform;
          draw();
        } else switchTo('mapping', {
          temporary: true,
          visit() {
            resource = 'capsules';
            selected = id;
            view = platform;
          }
        });
      },
      reset(previous) {
        navigation.reset();
        const saved = trail.reset(project(), previous);
        interfaceEditor.reset();
        writingEditor.reset();
        economy.reset();
        behavior.reset();
        level.reset();
        progression.reset();
        cycle.reset();
        K.reset();
        selected = null;
        poses = {};
        resource = 'capsules';
        view = 'overview';
        switchTo(saved.id, { reset: true, saved });
      }
    };
  };
})();
