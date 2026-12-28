'use strict';
(() => {
  const { $, esc, search: S } = K;
  const batch = 50;
  const aliases = {
    graph: '系统 关系图 画布 胶囊库 graph canvas', cycle: '环路 玩法循环 core loop',
    level: '地图 场景 空间 level map', mapping: '按键 手柄 键鼠 触屏 controls mapping',
    behavior: '行为树 状态机 AI behavior FSM', progression: '升级 技能树 进度 progression',
    economy: '资源经济与数值推演 经济模型 库存 公式 economy', ui: '游戏界面 HUD UI 布局'
  };
  const category = { workspace: '工作区', command: '操作', guide: 'Guide' };

  K.createWorkspaceSearch = host => {
    const { active, name, panel, body, entries, commands, input, browse, go, execute, navigate, toast } = host;
    const catalog = K.createCatalog(host);
    const trail = $('#ia-checks');
    let sequence = 0, view, session, checking = 0;
    const area = id => entries.has(id) ? name(id) : '工程';
    const option = (id, label) => `<option value="${esc(id)}">${esc(label)}</option>`;
    const field = id => $('#ia-' + id);

    function choices() {
      const choices = [];
      for (const id of entries.keys()) choices.push({
        type: 'workspace', area: id, name: name(id), aliases: aliases[id], path: '工作区', run: () => go(id)
      });
      for (const cmd of commands()) choices.push({
        type: 'command', area: cmd.area, name: cmd.title, aliases: cmd.aliases, local: cmd.local,
        path: cmd.scope, summary: cmd.keys, keys: cmd.keys, run: () => execute(cmd.action)
      });
      return choices.concat(host.toolsAndGuide?.() || []).map(t => S.document(t));
    }
    function shortcuts(words, options) {
      return view.choices.flatMap((doc, order) => {
        const t = doc.target;
        if ((options.area && t.area !== options.area) || (options.type && options.type !== '@' + t.type)) return [];
        const result = S.match(doc, words);
        return result ? [{ ...result, target: t, order, recent: 0 }] : [];
      }).sort(S.compare(active()));
    }
    function filters() {
      const v = view;
      input.setAttribute('aria-controls', 'ia-results');
      body.innerHTML = `<div id="ia-filters">
        <select class="field-input" id="ia-scope" aria-label="工作区范围">${option('', '全部工作区') +
          [...entries.keys()].map(id => option(id, name(id))).join('')}</select>
        <select class="field-input" id="ia-type" aria-label="结果类型">${option('', '全部类型') +
          option('@object', '设计对象') + option('@bookmark', '书签') +
          Object.entries(category).map(([k, l]) => option('@' + k, l)).join('')}</select>
        <select class="field-input" id="ia-sort" aria-label="排列方式">${option('', '按相关度') + option('group', '按工作区')}</select>
        <label><input id="ia-full" type="checkbox">搜索全部内容</label>
        <div class="ia-count-line"><span id="ia-count" role="status"></span>
        <span class="ia-hint">空格组合 · #标签 · “完整名称”</span></div></div>
        <div class="ia-results" id="ia-results"></div>`;
      field('scope').value = v.options.area;
      field('sort').value = v.options.grouped ? 'group' : '';
      field('full').checked = v.options.full;
      if (v.catalog) types(v.catalog);
      field('type').value = v.options.type;
      field('filters').onchange = e => {
        const type = field('type').value, scope = field('scope').value;
        v.options = {
          type: e.target === field('scope') && scope && type && !type.startsWith('@') && !type.startsWith(scope + '/') ? '' : type,
          area: scope, grouped: !!field('sort').value, full: field('full').checked
        };
        if (e.target === field('scope') && v.catalog) types(v.catalog);
        query();
      };
      field('results').onclick = pick;
    }
    function types(c) {
      const list = field('type');
      for (const g of [...list.querySelectorAll('optgroup')]) g.remove();
      const groups = new Map();
      for (const [id, t] of c.kinds) {
        if (view.options.area && t.area !== view.options.area) continue;
        if (!groups.has(t.area)) {
          const group = document.createElement('optgroup');
          group.label = area(t.area);
          groups.set(t.area, group);
          list.append(group);
        }
        groups.get(t.area).append(new Option(t.label, id));
      }
      list.value = view.options.type;
    }
    function refsFor(v, t) {
      return t.kind === 'items' && !t.mark ? v.catalog.references.get(t.id) : null;
    }
    function row(v, r, i) {
      const t = r.target, refs = refsFor(v, t);
      const path = t.type ? t.path : [area(t.area), t.path].filter(Boolean).join(' · ');
      const details = r.excerpt ? `<span class="ia-excerpt">${esc(r.excerpt)}</span>` : '';
      const button = refs?.length ? `<button data-expand-hit="${i}" aria-expanded="${v.expanded.has(i)}">${refs.length} 处引用</button>` : '';
      return `<div class="ia-hit"><button data-hit="${i}" data-kind="${esc(t.kind || t.type)}" id="ia-hit-${i}">
        <span class="ia-hit-copy"><strong>${esc(t.name)}</strong><small>${esc(path)}</small>${details}</span>
        ${t.keys ? `<kbd>${esc(t.keys)}</kbd>` : ''}<span class="ia-hit-label">${esc(category[t.type] || t.label)}</span>
      </button>${button}${(!t.type || t.type === 'workspace') && t.area !== active() ?
        K.besideButton(i, '在另一侧查看' + t.name, 'hit-beside') : ''}</div>`;
    }
    function render() {
      const v = view, rows = v.rows;
      const count = field('count');
      count.dataset.complete = String(v.complete);
      if (v.catalog) count.dataset.indexTime = String(v.catalog.duration);
      count.dataset.total = String(rows.length);
      count.textContent = v.failed ? '未能查找工程对象' : !v.complete ? '正在查找…' : rows.length ? `找到 ${rows.length} 项` : '未找到匹配项';
      let previous = null, html = '';
      if (v.failed) html = '<button id="ia-query-retry">重新查找</button>';
      else if (!rows.length && v.complete) {
        const hint = v.options.area || v.options.type ? '可放宽工作区或类型筛选。' :
          !v.options.full ? '要查找备注、属性值或公式，请勾选「搜索全部内容」。' : '可换用对象名、标签或路径中的关键词。';
        html = '<p class="ia-scope">' + hint + '</p>';
      }
      for (let i = 0; i < Math.min(v.limit, rows.length); i++) {
        const r = rows[i];
        if (v.options.grouped && r.target.area !== previous) {
          previous = r.target.area;
          html += `<h3>${esc(area(previous))}</h3>`;
        }
        html += row(v, r, i);
      }
      if (rows.length > v.limit) html += `<button id="ia-more">继续显示 ${Math.min(batch, rows.length - v.limit)} 项</button>`;
      field('results').innerHTML = html;
      for (const [i, open] of v.expanded) expand(i, open);
      highlight(false);
    }
    function highlight(scroll) {
      const before = body.querySelector('.ia-point');
      if (before) {
        before.classList.remove('ia-point');
        before.removeAttribute('aria-current');
      }
      const hit = field('hit-' + view.cursor);
      if (hit) {
        hit.classList.add('ia-point');
        hit.setAttribute('aria-current','true');
        input.setAttribute('aria-activedescendant', hit.id);
        if (scroll) hit.scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    }
    function enable() {
      view = { choices: choices(), options: { type: '', area: '', grouped: false, full: false } };
      filters();
    }
    function clear() {
      sequence++;
      view = null;
      input.removeAttribute('aria-controls');
      input.removeAttribute('aria-activedescendant');
    }
    async function query() {
      checking++;
      const stamp = ++sequence;
      const words = S.terms(input.value);
      if (!words.length) {
        clear();
        return browse();
      }
      if (!view) enable();
      const v = view, locked = () => stamp !== sequence || v !== view || input.hidden || !panel.open;
      const actions = shortcuts(words, v.options);
      const complete = ['@workspace','@command','@guide'].includes(v.options.type);
      Object.assign(v, { query: input.value, series: 0, rows: actions, cursor: 0, limit: batch, complete, failed: false, expanded: new Map(), enter: false });
      body.scrollTop = 0;
      render();
      if (complete) return;
      let found;
      try {
        found = await catalog.find(words, v.options, locked);
      } catch (error) {
        if (locked()) return;
        console.error(error);
        v.failed = v.complete = true;
        return render();
      }
      if (!found || locked()) return;
      if (v.catalog !== found.catalog) types(found.catalog);
      v.catalog = found.catalog;
      v.complete = true;
      const priority = t => t.type === 'guide' ? 2 : t.type ? 1 : 0;
      v.rows = [...found.list, ...actions];
      if (actions.length) v.rows.sort((a, b) => a.rank - b.rank || a.sum - b.sum ||
        priority(a.target) - priority(b.target));
      if (v.options.grouped) {
        const order = new Map([...entries.keys()].map((id, i) => [id, i+1]));
        v.rows.sort((a, b) => (order.get(a.target.area) || 0) - (order.get(b.target.area) || 0));
      }
      const accepted = v.enter;
      render();
      if (accepted && v.rows.length) open(v.cursor);
    }
    function keyboard(key) {
      if (!view) return;
      const v = view, size = v.rows.length;
      if (key === 'Enter') {
        if (!v.complete && !['workspace', 'command'].includes(v.rows[v.cursor]?.target.type)) v.enter = true;
        else if (size) open(v.cursor);
      } else if (size) {
        v.cursor = key === 'ArrowUp' && v.cursor === 0 ? Math.min(v.limit, size) - 1 :
          (v.cursor + (key === 'ArrowUp' ? -1 : 1) + size) % size;
        if (v.cursor >= v.limit) {
          v.limit = v.cursor + batch;
          render();
        }
        highlight(true);
      }
    }

    function pick(e) {
      const el = e.target.closest('button');
      if (!el) return;
      const data = el.dataset;
      if (el.id === 'ia-query-retry') return query();
      if ('hitBeside' in data) open(+data.hitBeside, null, 0, true);
      else if ('hit' in data) open(+data.hit);
      else if ('expandHit' in data) {
        const i = +data.expandHit;
        if (view.expanded.delete(i)) {
          el.setAttribute('aria-expanded', 'false');
          field('refs-' + i)?.remove();
        } else {
          const state = { areas: new Map() };
          for (const t of refsFor(view, view.rows[i].target)) {
            if (!state.areas.has(t.area)) state.areas.set(t.area, { rows: [], limit: batch });
            state.areas.get(t.area).rows.push(t);
          }
          view.expanded.set(i, state);
          expand(i, state);
        }
      } else if (el.id === 'ia-more') {
        view.limit += batch;
        const top = body.scrollTop;
        render();
        body.scrollTop = top;
        field('hit-' + (view.limit - batch))?.focus({ preventScroll: true });
      }
    }
    function expand(i, state) {
      const toggle = body.querySelector(`[data-expand-hit="${i}"]`);
      if (!toggle) return;
      toggle.setAttribute('aria-expanded', 'true');
      const section = document.createElement('div');
      section.id = 'ia-refs-' + i;
      section.className = 'ia-hit-refs';
      toggle.parentElement.after(section);
      for (const [id, group] of state.areas) {
        const details = document.createElement('details');
        details.dataset.hitsArea = id;
        const draw = () => {
          const all = group.rows;
          details.innerHTML = `<summary>${area(id)} · ${all.length} 处</summary>` +
            all.slice(0, group.limit).map((t, j) =>
              `<div class="ia-reference-row"><button data-hit-ref="${j}"><span>${esc(t.name)}</span><small>${esc(t.path)}</small></button>${t.area === active() ? '' : K.besideButton(j, '在另一侧查看'+t.name, 'ref-beside')}</div>`).join('') +
            (all.length > group.limit ? '<button data-show-refs>显示更多位置</button>' : '');
        };
        details.onclick = e => {
          const button = e.target.closest('button');
          if (!button) return;
          if ('showRefs' in button.dataset) {
            group.limit += batch;
            draw();
          } else {
            group.open = true;
            open(i, group.rows, Number(button.dataset.hitRef ?? button.dataset.refBeside), 'refBeside' in button.dataset);
          }
        };
        details.ontoggle = () => { if (details.isConnected) group.open = details.open; };
        draw();
        details.open = !!group.open;
        section.append(details);
      }
    }
    function showCheck() {
      trail.hidden = !session;
      if (!session) return;
      const { items, at } = session;
      field('number').textContent = `${at+1} / ${items.length}`;
      field('check-name').textContent = items[at].target.name;
      field('prev-hit').disabled = !at;
      field('next-hit').disabled = at + 1 === items.length;
    }
    let series = 0;

    async function visit(s, at, step = 0, beside = false) {
      const ticket = ++checking;
      let item = s.items[at];
      if (!item) return;
      let t = item.target, skipped = 0;
      if (!catalog.valid(s.source)) {
        let fresh;
        try {
          fresh = await catalog.prepare();
        } catch (error) {
          console.error(error);
          if (ticket === checking) toast('未能更新引用位置，请重新查找');
          return;
        }
        if (ticket !== checking || !fresh || !catalog.valid(fresh)) return;
        let found = fresh.positions.get(K.addressKey(t));
        while (!found && step && s.items[at + step]) {
          at += step;
          skipped++;
          item = s.items[at];
          t = item.target;
          found = fresh.positions.get(K.addressKey(t));
        }
        if (!found) {
          const message = '目标已不存在，请重新搜索';
          if (panel.open) field('count').textContent = message;
          else toast(message);
          return;
        }
        t = { ...K.referenceTarget(found, t.referenceId), position: t.position };
        if (item.target.mark) t.name = item.target.name;
        else item.target = t;
      }
      if (panel.open) panel.close();
      if (!navigate(t, { beside })) return;
      session = s;
      s.at = at;
      s.view.cursor = item.index;
      s.view.limit = Math.max(s.view.limit, Math.ceil((item.index+1) / batch) * batch);
      showCheck();
      if (skipped) toast(`已跳过 ${skipped} 个已删除的目标`);
    }

    function open(i, group, pos, beside = false) {
      const v = view;
      const t = v.rows[i].target;
      if (t.local && t.area !== active()) {
        field('count').textContent = '工作区已切换，请重新搜索当前可用的操作';
        return;
      }
      if (beside && t.type === 'workspace') {
        panel.close();
        return host.switchTo(t.area, { beside });
      }
      if (t.type) return t.run();
      const items = [];
      if (group) for (const target of group) items.push({ target, index: i });
      else for (let index = 0; index < v.rows.length; index++) {
        const target = v.rows[index].target;
        if (!target.type) items.push({ target, index });
      }
      const s = {
        id: v.series || ++series, source: v.catalog, items, scroll: body.scrollTop,
        view: { ...v, choices: null }, group
      };
      visit(s, group ? pos : items.findIndex(r => r.index === i), 0, beside);
    }
    function inspection() {
      return session && { id: session.id, at: session.at };
    }
    function restoreInspection(point) {
      if (point && session?.id === point.id && session.items[point.at]) {
        session.at = point.at;
        session.view.cursor = session.items[point.at].index;
        showCheck();
      }
    }
    function resume() {
      if (!session) return;
      clear();
      const s = session;
      view = { ...s.view, series: s.id, choices: choices() };
      input.hidden = false;
      input.value = view.query;
      $('#ia-heading').textContent = '搜索结果';
      $('#ia-home').hidden = true;
      filters();
      render();
      panel.showModal();
      body.scrollTop = s.scroll;
      const cur = field('hit-' + view.cursor);
      const ref = s.group && field('refs-' + view.cursor)?.querySelector(
        `[data-hits-area="${s.items[s.at].target.area}"] [data-hit-ref="${s.at}"]`);
      const selected = ref || cur;
      if (selected) {
        const rect = selected.getBoundingClientRect();
        if (rect.top < field('filters').getBoundingClientRect().bottom || rect.bottom > body.getBoundingClientRect().bottom)
          selected.scrollIntoView({ block: 'center' });
      }
      if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
      else field('close').focus({ preventScroll: true });
    }
    function stop() {
      checking++;
      session = null;
      showCheck();
    }
    field('return-hits').onclick = resume;
    field('prev-hit').onclick = () => visit(session, session.at - 1, -1);
    field('next-hit').onclick = () => visit(session, session.at + 1, 1);
    field('stop-check').onclick = stop;

    input.oninput = e => { if (!e.isComposing) query(); };
    input.oncompositionend = query;
    panel.addEventListener('close', () => { if (!panel.open) clear(); });
    function reset() {
      clear();
      catalog.reset();
      stop();
    }
    return { clear, query, keyboard, reset, inspection, restoreInspection, remember: catalog.remember };
  };
})();
