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
          <button data-star="${id}" aria-pressed="${pinned}" aria-label="${label}" title="${label}">${pinned ? '★' : '☆'}</button>
        </div>`;
      };
      body.innerHTML = `<section><div class="ia-row"><h3>工作区收藏</h3>
        <button id="ia-defaults">设为新工程默认</button></div>
        <div id="ia-pins" class="ia-row">${pins.map(pin).join('') || '<p>点工作区旁的星标，在顶部优先显示。</p>'}</div>
      </section>
      <div class="ia-domains">${domains.map(([label, ids]) =>
        `<section><h3>${label}</h3>${ids.filter(id => entries.has(id)).map(row).join('')}</section>`
      ).join('')}${tools.links()}</div>
      ${bookmarks.browse()}
      <section id="ia-recent" class="ia-row"><h3>最近使用</h3>${recent.map(id =>
        `<button data-go="${id}" aria-label="最近使用 · ${name(id)}">${name(id)}</button>`).join('')}</section>`;
    }
    function menu() {
      $('#ia-heading').textContent = '工作区导航器';
      $('#ia-home').hidden = true;
      input.hidden = false;
      input.value = '';
      browse();
      panel.showModal();
      if (matchMedia('(pointer: fine)').matches) input.focus();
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

    function go(id) {
      panel.close();
      if (active() !== id) switchTo(id);
      entries.get(active()).button.focus({ preventScroll: true });
    }
    for (const [id, { button }] of entries)
      button.onclick = () => id === active() ? menu() : go(id);

    previous.onclick = () => go(recent[1]);
    $('#ia-search').onclick = menu;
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
        result.push({ title: item.textContent, scope: detail, action: item.dataset.action });
      }
      return result;
    }
    let cursor = 0;
    function query() {
      const words = input.value.trim().normalize('NFKC').toLowerCase().split(/\s+/);
      if (!words[0]) return browse();
      const match = text => words.every(w => text.normalize('NFKC').toLowerCase().includes(w));
      const areas = [...entries.keys()].filter(id => match(name(id))).map(id =>
        `<button data-go="${id}">${name(id)}<small>工作区</small></button>`);
      const actions = commands().filter(c => match(c.title + ' ' + c.scope)).map(c =>
        `<button data-run="${c.action}">${esc(c.title)}<small>${esc(c.scope)}</small></button>`);
      const rows = [...areas, ...actions];
      body.innerHTML = `<div class="ia-results">${rows.join('') || '<p role="status">未找到匹配项</p>'}</div>`;
      cursor = 0;
      highlight();
    }
    function highlight(direction = 0) {
      const rows = body.querySelectorAll('.ia-results button');
      if (!rows.length) return;
      cursor = (cursor + direction + rows.length) % rows.length;
      rows.forEach((row, i) => row.classList.toggle('ia-point', i === cursor));
      rows[cursor].scrollIntoView({ block: 'nearest' });
    }
    input.oninput = query;
    panel.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (input.hidden || !input.value) return panel.close();
        input.value = '';
        query();
        input.focus();
      } else if (e.target === input && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
        e.preventDefault();
        if (e.key === 'Enter') body.querySelector('.ia-point')?.click();
        else highlight(e.key === 'ArrowUp' ? -1 : 1);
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
      if (target) go(target);
      if (button.dataset.run) execute(button.dataset.run);
      if (star) changePins(star);
      if (move) changePins(button.closest('[data-pin]').dataset.pin, Number(move));
      if (button.id === 'ia-defaults' && save(defaults, pins)) button.textContent = '已保存默认收藏';

    };
    return { sync, reset, references: tools.references };
  };
})();
