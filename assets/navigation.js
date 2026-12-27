'use strict';
(() => {
  const { $, esc } = K;
  const domains = [
    ['系统设计', ['graph', 'cycle', 'behavior', 'progression', 'economy']],
    ['空间与交互', ['level', 'mapping', 'ui']],
    ['内容与叙事', ['writing']]
  ];

  K.createNavigation = host => {
    const { project, toast, active, switchTo } = host;
    const panel = $('#ia-panel');
    const body = $('#ia-body');
    const tabs = $('.ia-tabs');

    const previous = $('#ia-prev');
    const input = $('#ia-query');
    const shortcut = $('#ia-key');
    const shortcutKey = 'kapsule.navigation.shortcut';
    const stored = read(shortcutKey);
    if ([...shortcut.options].some(o => o.value === stored)) shortcut.value = stored;
    shortcut.onchange = () => {
      save(shortcutKey, shortcut.value);
      updateShortcut();
    };
    function updateShortcut() {
      previous.title = previous.getAttribute('aria-label') + (shortcut.value ? ` (${shortcut.value})` : '');
      previous.setAttribute('aria-keyshortcuts', shortcut.value);
    }

    const entries = new Map([...tabs.querySelectorAll('[data-area]')].map(button => [
      button.dataset.area, { button, name: button.textContent }
    ]));
    const name = id => entries.get(id).name;
    const bookmarks = K.createBookmarks({ ...host, name, panel, body });
    const tools = K.createProjectTools({ ...host, name, panel, body, commands, go });
    $('#ia-project').onclick = () => tools.open('project');

    const defaults = 'kapsule.navigation.defaults';
    const key = () => 'kapsule.navigation.' + project();
    const valid = ids => [...new Set(Array.isArray(ids) ? ids : [])].filter(id => entries.has(id));

    let recent = [], pins = [];
    // Keep whole shortcuts visible. The remaining entries are still reachable by scrolling or keyboard.
    function fitTabs() {
      const available = tabs.parentElement.clientWidth;
      let width = 0;
      for (const tab of tabs.children) {
        const next = width + (width ? 2 : 0) + tab.getBoundingClientRect().width;
        if (next > available) break;
        width = next;
      }
      tabs.style.width = Math.ceil(width || available) + 'px';
    }
    new ResizeObserver(fitTabs).observe(tabs.parentElement);

    function read(k) {
      try { return JSON.parse(localStorage.getItem(k)); } catch { return null; }
    }
    function save(k = key(), data = { pins, recent }) {
      try {
        localStorage.setItem(k, JSON.stringify(data));
        return true;
      } catch {
        toast('本机存储不可用，本次导航设置只在页面内生效');
        return false;
      }
    }
    function reset() {
      search.reset();
      bookmarks.reset();
      const record = read(key());
      pins = valid(record?.pins ?? read(defaults));
      recent = valid(record?.recent);
    }

    function sync() {
      const next = active();
      const button = entries.get(next).button;
      recent = [next, ...recent.filter(id => id !== next)].slice(0, 5);
      save();
      for (const id of new Set([...pins, ...entries.keys()])) {
        const item = entries.get(id).button;
        if (id === next) continue;
        item.removeAttribute('aria-haspopup');
        item.removeAttribute('aria-label');
        item.removeAttribute('aria-controls');
        item.removeAttribute('title');
        tabs.append(item);
      }
      tabs.parentElement.before(button);
      button.title = '工作区导航器 · ' + name(next);
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-controls', panel.id);
      previous.disabled = recent.length < 2;
      previous.title = '上一个工作区' + (previous.disabled ? '' : ' · ' + name(recent[1]));
      previous.setAttribute('aria-label', previous.title);
      updateShortcut();
      fitTabs();
      tabs.scrollLeft = 0;
    }

    function browse() {
      const pin = (id, i) => `<div data-pin="${id}" draggable="true">
        <button data-go="${id}" aria-label="打开收藏 · ${name(id)}">${name(id)}</button>
        <button data-move="-1" aria-label="向前移 · ${name(id)}" ${i === 0 ? 'disabled' : ''}>‹</button>
        <button data-move="1" aria-label="向后移 · ${name(id)}" ${i === pins.length - 1 ? 'disabled' : ''}>›</button>
      </div>`;
      const row = id => {
        const pinned = pins.includes(id);
        const label = (pinned ? '取消收藏' : '收藏') + ' · ' + name(id);
        return `<div class="ia-row">
          <button data-go="${id}" aria-current="${active() === id}">${name(id)}</button>
          ${id === active() ? '' : K.besideButton(id, '在另一侧打开' + name(id))}
          <button data-star="${id}" aria-pressed="${pinned}" aria-label="${label}" title="${label}">${pinned ? '★' : '☆'}</button>
        </div>`;
      };
      body.innerHTML = `<section><div class="ia-row"><h3>工作区收藏</h3>
        <button id="ia-defaults">设为新工程默认</button><button id="ia-layouts">并排布局…</button></div>
        <div id="ia-pins" class="ia-row">${pins.map(pin).join('') || '<p>点工作区旁的星标，在顶部优先显示。</p>'}</div>
      </section>
      <div class="ia-domains">${domains.map(([label, ids]) =>
        `<section><h3>${label}</h3>${ids.filter(id => entries.has(id)).map(row).join('')}</section>`
      ).join('')}${tools.links()}</div>
      ${bookmarks.browse()}
      <section id="ia-recent" class="ia-row"><h3>最近使用</h3>${recent.map(id =>
        `<button data-go="${id}" aria-label="最近使用 · ${name(id)}">${name(id)}</button>`).join('')}</section>`;
    }
    function menu(trigger) {
      search.clear();
      // Safari does not focus a clicked button. Set a return point for the native dialog.
      trigger?.focus({ preventScroll: true });
      $('#ia-heading').textContent = '工作区导航器';
      $('#ia-home').hidden = true;
      input.hidden = false;
      input.value = '';
      browse();
      panel.showModal();
      if (!trigger || matchMedia('(pointer: fine)').matches) input.focus();
      else $('#ia-close').focus();
    }
    function changePins(id, move) {
      const from = pins.indexOf(id);
      if (from < 0) pins.push(id);
      else {
        pins.splice(from, 1);
        if (move) pins.splice(from + move, 0, id);
      }
      sync();
      const top = body.scrollTop;
      browse();
      body.scrollTop = top;
      const focus = move ? `[data-pin="${id}"] [data-go]` : `[data-star="${id}"]`;
      body.querySelector(focus).focus({ preventScroll: true });
    }
    body.ondragstart = e => {
      const pin = e.target.closest('[data-pin]');
      if (pin) e.dataTransfer.setData('application/x-kapsule-pin', pin.dataset.pin);
    };
    body.ondragover = e => {
      if (e.target.closest('[data-pin]') && e.dataTransfer.types.includes('application/x-kapsule-pin'))
        e.preventDefault();
    };
    body.ondrop = e => {
      const id = e.dataTransfer.getData('application/x-kapsule-pin');
      const to = pins.indexOf(e.target.closest('[data-pin]')?.dataset.pin);
      const from = pins.indexOf(id);
      if (from !== -1 && to !== -1 && to !== from) {
        e.preventDefault();
        changePins(id, to - from);
      }
    };

    function go(id, { edit = false } = {}) {
      panel.close();
      // Opening a different desk in the same editor can also displace an unfinished form.
      if (edit && id === 'economy' && active() === id) {
        if (!switchTo(id, { temporary:true, after() {} })) return false;
      } else if (active() !== id && !switchTo(id)) return false;
      entries.get(active()).button.focus({ preventScroll: true });
      return active() === id;
    }
    for (const [id, { button }] of entries)
      button.onclick = () => id === active() ? menu(button) : go(id);

    previous.onclick = () => go(recent[1]);
    $('#ia-search').onclick = e => menu(e.currentTarget);
    function execute(action) {
      const button = [...document.querySelectorAll('#io-menu [data-action]')].find(b => b.dataset.action === action);
      if (button && !button.disabled) {
        panel.close();
        button.click();
      }
    }
    function commands() {
      let scope = '';
      const result = [];
      for (const item of $('#io-menu').children) {
        if (item.matches('.menu-heading')) scope = item.textContent;
        if (!item.dataset.action || item.disabled) continue;
        const detail = item.dataset.exchange ? `工作区数据 · ${name(active())}` :
          item.dataset.action === 'clear-board' ? '关系画布' : scope;
        const action = item.dataset.action;
        const area = item.dataset.exchange ? active() : action === 'cycle-svg' ? 'cycle' :
          ['origin-svg','export-svg','clear-board'].includes(action) ? 'graph' : '';
        const keys = action === 'export-json' ? (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl') + '+S' : '';
        const aliases = action === 'clear-board' ? '删除全部实例' : action === 'snapshots' ? '恢复历史版本' : '';
        result.push({ title: item.textContent, scope: detail, action, area, keys, aliases, local: !!item.dataset.exchange });
      }
      return result;
    }

    function toolsAndGuide() {
      const shortcuts = [];
      const add = (name, run, path = '工程', area = '', keys = '') =>
        shortcuts.push({ name, type: 'command', path, area, keys, run, local: !!area });
      for (const [id, label] of Object.entries(tools.titles))
        add(label, () => { search.clear(); tools.open(id); });
      for (const [label, id] of [['工程库', 'btn-projects'], ['工作台设置','btn-settings']])
        add(label, () => { panel.close(); $('#' + id).click(); });
      add('并排布局', () => { panel.close(); host.layouts.open(); }, '工作台', '', '双工作区 左右分屏 上下排列 另一侧');
      add('工程书签', () => { search.clear(); bookmarks.list(); });
      const local = {
        graph: [['按系统整理', '#layout-systems'], ['按分组整理','#btn-auto-layout']],
        cycle: [['按环路整理', '#cycle-tools [data-cmd=arrange]']],
        behavior: [['整理图表','#behavior-tools [data-sb=layout]']],
        progression: [['整理成长图','#progression-tools [data-pg=layout]']],
        economy: [['整理流向图','#economy-area [data-ec=arrange]']]
      };
      for (const [title, selector] of local[active()] || []) {
        const el = $(selector);
        if (el && !el.disabled && el.getClientRects().length)
          add(title, () => { panel.close(); el.click(); }, name(active()), active());
      }
      for (const topic of host.guide.guides) shortcuts.push({
        ...topic, run: () => { panel.close(); topic.run(); }
      });
      return shortcuts;
    }
    const search = K.createWorkspaceSearch({
      ...host, name, entries, panel, body, input, browse, commands, execute, go, bookmarks, toolsAndGuide
    });
    panel.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (input.hidden || !input.value) return panel.close();
        input.value = '';
        search.query();
        input.focus();
      } else if (e.target === input && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
        e.preventDefault();
        search.keyboard(e.key);
      }
    });
    document.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode === 229 || e.repeat || e.defaultPrevented ||
          e.altKey || e.ctrlKey || e.metaKey || $('#app').inert || !$('#batch-modal').hidden ||
          e.target.closest('input,textarea,select,[contenteditable],[role=grid],.ec-grid') ||
          document.querySelector('dialog[open], #device-viewport.transforming')) return;
      if (e.key === '/' && !e.shiftKey) {
        e.preventDefault();
        menu();
      } else if (shortcut.value && e.key === shortcut.value && !previous.disabled) {
        e.preventDefault();
        previous.click();
      }
    });

    $('#ia-close').onclick = () => panel.close();
    panel.onclick = event => {
      if (event.target === panel) {
        const r = panel.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)
          panel.close();
        return;
      }
      const button = event.target.closest('button');
      if (!button) return;
      const { go: target, star, move } = button.dataset;
      if (button.dataset.tool) return tools.open(button.dataset.tool);
      if (button.id === 'ia-layouts') {
        panel.close();
        return host.layouts.open();
      }
      if (button.dataset.beside) {
        panel.close();
        return switchTo(button.dataset.beside, {beside: true});
      }
      if (target) go(target);
      if (button.dataset.run) execute(button.dataset.run);
      if (star) changePins(star);
      if (move) changePins(button.closest('[data-pin]').dataset.pin, Number(move));
      if (button.id === 'ia-defaults' && save(defaults, pins)) button.textContent = '已保存默认收藏';

    };
    return { sync, reset, menu, references: tools.references, remember: search.remember,
      inspection: search.inspection, restoreInspection: search.restoreInspection };
  };
})();
