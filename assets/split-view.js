'use strict';
(() => {
  const { $, esc } = K;
  const splitIcon = `<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2" y="3" width="16" height="14" rx="2"/><path d="M10 3v14M13 10h3m-1.5-1.5v3"/></svg>`;
  K.besideButton = (id, label, attribute = 'beside') =>
    `<button class="icon-btn ia-beside" data-${attribute}="${esc(id)}" title="${esc(label)}" aria-label="${esc(label)}">${splitIcon}</button>`;
  K.createSplitView = (host) => {
    const { areas, active, focus, switchTo, applyPanels, toast, project } = host;
    const names = Object.fromEntries(
      Object.keys(areas).map((id) => [id, $(`[data-area="${id}"]`).textContent])
    );
    const common = $('#app > .subbar');
    const bar = document.createElement('nav');
    bar.id = 'ia-splitbar';
    bar.setAttribute('aria-label', '并排布局');
    bar.innerHTML = `<strong>${splitIcon}<span>双工作区</span></strong>
   <button id="ia-orient">上下排列</button><button id="ia-swap">交换</button>
   <button id="ia-flip" hidden></button>
   <button id="ia-follow" aria-pressed="false">单向联动</button>
   <button id="ia-follow-choose" hidden></button>
   <span class="ia-split-space" id="ia-undo-label"></span>
   <button id="ia-max">最大化当前侧</button>
   <button id="ia-layout">布局</button>
   <button id="ia-close-split">退出并排</button>`;
    const root = document.createElement('div');
    root.id = 'ia-split';
    const handle = document.createElement('div');
    handle.id = 'ia-divider';
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-label', '调整两侧比例');
    handle.tabIndex = 0;
    bar.hidden = root.hidden = true;
    common.after(bar, root);
    const slots = new Map();
    const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
    let layout = null;
    const includes = (id) => !!layout?.ids.includes(id);
    const other = (id = active()) => layout?.ids.find((item) => item !== id);
    const locked = (id) => !!layout?.locked.includes(id);
    function valid(pair, id) {
      return (
        Array.isArray(pair?.ids) &&
        pair.ids.length === 2 &&
        pair.ids[0] !== pair.ids[1] &&
        pair.ids.every((w) => Object.hasOwn(areas, w)) &&
        pair.ids.includes(id) &&
        (!pair.follow || pair.ids.includes(pair.follow)) &&
        Number.isFinite(pair.ratio) &&
        pair.ratio >= 0.3 &&
        pair.ratio <= 0.7 &&
        Array.isArray(pair.locked) &&
        pair.locked.every((w) => pair.ids.includes(w))
      );
    }
    function plan(id, options) {
      if (options.entry || options.reset || options.layout || options.single) {
        const pair = options.entry?.pair || options.saved?.pair || options.layout;
        return valid(pair, id) ? structuredClone(pair) : null;
      }
      if (options.beside && !layout)
        return {
          ids: options.first ? [id, active()] : [active(), id],
          vertical: !!options.vertical,
          ratio: 0.5,
          locked: []
        };
      if (!layout) return null;
      const pair = structuredClone(layout);
      if (!includes(id)) {
        const replace = options.beside ? other() : active();
        pair.ids[pair.ids.indexOf(replace)] = id;
        pair.locked = pair.locked.filter((w) => w !== replace);
        if (pair.follow) delete pair.follow;
      }
      if (options.beside) pair.max = false;
      return pair;
    }
    function mount(id) {
      const area = areas[id],
        tools = $('#' + id + '-tools');
      const pane = document.createElement('section');
      pane.className = 'ia-pane';
      pane.dataset.pane = id;
      pane.tabIndex = -1;
      pane.setAttribute('aria-label', names[id]);
      pane.innerHTML = `<header class="ia-pane-title">
    <button data-panel="select" class="ia-pane-name" aria-label="选择工作区 · ${names[id]}">${names[id]}</button>
    <span class="ia-object"><span></span></span>
    <button data-panel="use" draggable="true" aria-label="在另一侧使用" title="在另一侧使用，或拖到目标位置" hidden><span aria-hidden="true">↗</span><span>在另一侧使用</span></button>
    <button data-panel="pin" title="固定当前位置，停止跟随另一侧" hidden>固定</button>
    <button data-panel="stay" hidden>留在此处</button>
    <button data-panel="lock" aria-pressed="false">只读</button>
  </header><div class="subbar"></div>`;
      const row = pane.querySelector('.subbar');
      const copy = (selector, action) => {
        const original = $(selector),
          b = original.cloneNode(true);
        b.removeAttribute('id');
        b.removeAttribute('data-exchange');
        b.dataset.panel = action;
        row.append(b);
      };
      const anchors = [tools, area].map((el) => {
        const anchor = document.createComment(id);
        el.before(anchor);
        return () => anchor.replaceWith(el);
      });
      copy('#btn-toggle-pool', 'left');
      row.append(tools);
      copy('#focus-mode', 'focus');
      copy('#btn-workspace', 'json');
      copy('#btn-toggle-inspector', 'right');
      pane.append(area);
      slots.set(id, {
        pane,
        restore() {
          anchors.forEach((fn) => fn());
          pane.remove();
        }
      });
      return pane;
    }
    function unlock(area) {
      for (const field of area.querySelectorAll('[data-ia-readonly]')) {
        field.readOnly = false;
        delete field.dataset.iaReadonly;
      }
    }
    function structure(pair) {
      layout = pair;
      for (const [id, slot] of slots) if (!locked(id)) unlock(slot.pane);
      for (const [id, slot] of slots)
        if (!includes(id)) {
          if (id !== active()) K.playback.hide(id);
          slot.restore();
          slots.delete(id);
        }
      common.hidden = !!pair;
      root.hidden = bar.hidden = !pair;
      if (!pair) return;
      const [left, right] = pair.ids.map((id) => slots.get(id)?.pane || mount(id));
      if (root.firstElementChild !== left || root.lastElementChild !== right) {
        root.prepend(left);
        root.append(handle, right);
      }
      size();
    }
    function limits() {
      const len = Math.max(1, (layout.vertical ? root.clientHeight : root.clientWidth) - 7);
      const min = Math.min(0.5, Math.max(0.3, (layout.vertical ? 235 : 336) / len));
      return { len, min };
    }
    function size() {
      if (!layout) return;
      const collapsed = root.clientWidth < 860 || (layout.vertical && innerHeight < 670);
      const one = collapsed || layout.max;
      const { min } = limits();
      const ratio = clamp(layout.ratio, min, 1 - min);
      root.classList.toggle('ia-stacked', !!layout.vertical);
      root.style.setProperty('--ia-first', `${ratio * 100}%`);
      handle.hidden = !!one;
      handle.setAttribute('aria-orientation', layout.vertical ? 'horizontal' : 'vertical');
      handle.setAttribute('aria-valuemin', Math.round(min * 100));
      handle.setAttribute('aria-valuemax', Math.round((1 - min) * 100));
      handle.setAttribute('aria-valuenow', Math.round(ratio * 100));
      const flip = $('#ia-flip');
      flip.hidden = !one;
      const nextLabel = '切到' + names[other()];
      if (flip.textContent !== nextLabel) flip.textContent = nextLabel;
      $('#ia-max').hidden = collapsed;
      const zoom = layout.max ? '恢复并排' : '最大化当前侧';
      const direction = layout.vertical ? '左右排列' : '上下排列';
      if ($('#ia-max').textContent !== zoom) $('#ia-max').textContent = zoom;
      if ($('#ia-orient').textContent !== direction) $('#ia-orient').textContent = direction;
      $('#ia-swap').hidden = !!one;
      $('#ia-orient').hidden = !!layout.max || root.clientWidth < 860;
      bar.querySelector('strong').hidden = !!one;
      for (const [id, { pane }] of slots) {
        pane.hidden = !!one && id !== active();
        if (pane.hidden) K.playback.hide(id);
        pane.classList.toggle('ia-focused', id === active());
        pane.querySelector('[data-panel=stay]').hidden = !host.temporary(id);
        const lock = button(id, 'lock');
        lock.setAttribute('aria-pressed', String(locked(id)));
        lock.title = (locked(id) ? '解除只读' : '设为只读参考') + ' · ' + names[id];
        lock.setAttribute('aria-label', lock.title);
        const label = locked(id) ? '解除只读' : '只读';
        if (lock.textContent !== label) lock.textContent = label;
        pane.classList.toggle('ia-readonly', locked(id));
      }
      for (const [id, { pane }] of slots) {
        if (pane.hidden) continue;
        pane.classList.toggle('ia-drawer', pane.clientWidth <= 960);
        applyPanels(id);
      }
    }
    function button(id, cmd) {
      return slots.get(id)?.pane.querySelector(`[data-panel="${cmd}"]`);
    }
    function changed() {
      size();
      host.remember();
    }
    function close() {
      if (layout) switchTo(active(), { single: true });
    }
    $('#ia-close-split').onclick = close;
    $('#ia-flip').onclick = () => focus(other());
    $('#ia-orient').onclick = () => {
      layout.vertical = !layout.vertical;
      changed();
    };
    $('#ia-swap').onclick = () => {
      layout.ids.reverse();
      structure(layout);
      changed();
    };
    $('#ia-max').onclick = () => {
      layout.max = !layout.max;
      changed();
    };
    function resize(value) {
      const { min } = limits();
      layout.ratio = clamp(value, min, 1 - min);
      changed();
    }
    handle.ondblclick = () => resize(0.5);
    handle.onkeydown = (e) => {
      const step = layout.vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
      if (!step.includes(e.key) && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      e.stopPropagation();
      resize(e.key === 'Home' ? 0 : e.key === 'End' ? 1 : layout.ratio + (e.key === step[0] ? -0.03 : 0.03));
    };
    handle.onpointerdown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      const { x, y } = root.getBoundingClientRect();
      handle.onpointermove = (m) => {
        if (layout) resize(((layout.vertical ? m.clientY - y : m.clientX - x) - 3.5) / limits().len);
      };
      handle.onlostpointercapture = () => {
        handle.onpointermove = null;
      };
    };
    const enter = (e) => {
      const id = e.target.closest('.ia-pane[data-pane]')?.dataset.pane;
      if (id && id !== active()) focus(id);
    };
    for (const type of ['pointerdown', 'focusin', 'click']) root.addEventListener(type, enter, true);
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-panel]');
      if (!btn) return;
      const key = btn.dataset.panel;
      if (key === 'select') return host.menu(btn);
      if (key === 'lock') {
        const id = active();
        if (locked(id)) {
          layout.locked = layout.locked.filter((w) => w !== id);
          unlock(slots.get(id).pane);
        } else layout.locked.push(id);
        changed();
        host.onLock(id);
        return;
      }
      if (key === 'stay') return $('#ia-stay').click();
      if (key === 'json') return $('#btn-workspace').click();
      if (key === 'focus') return $('#focus-mode').click();
      if (key === 'left' || key === 'right')
        $(key === 'left' ? '#btn-toggle-pool' : '#btn-toggle-inspector').click();
    });
    const snapshot = () => layout && structuredClone(layout);
    K.installSplitEdges({ active, names, switchTo, snapshot, toast });
    const layouts = K.createSplitLayouts({ project, active, switchTo, names, valid, snapshot });
    $('#ia-layout').onclick = layouts.open;
    // Collapsing a pane also changes the toolbar height and hence the observed content box.
    let sizing;
    new ResizeObserver(() => {
      if (layout && !sizing)
        sizing = requestAnimationFrame(() => {
          sizing = null;
          size();
        });
    }).observe(root);
    return {
      includes,
      other,
      plan,
      structure,
      size,
      button,
      valid,
      close,
      locked,
      snapshot,
      layouts,
      names,
      source: () => layout?.follow,
      follow(id) {
        if (layout) {
          layout.follow = id;
          changed();
        }
      },
      visible: (id) => includes(id) && !slots.get(id).pane.hidden,
      drawer: (id) => slots.get(id)?.pane.classList.contains('ia-drawer')
    };
  };
})();
