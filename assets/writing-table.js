'use strict';
(() => {
  const G = window.GW;
  const {
    esc,
    btn,
    box,
    badge,
    actions,
    attrs,
    dialog,
    title,
    input,
    select,
    area,
    grid,
    values,
    stamp,
    status,
    tabs,
    empty,
    read,
    store
  } = G.ui;
  const columns = {
    title: '内部标题',
    formal: '正式稿',
    text: '候选稿与草稿',
    category: '分类',
    status: '审核进度',
    source: '创作来源',
    issues: '检查',
    usage: '使用位置',
    folder: '目录',
    tags: '标签',
    speaker: '角色'
  };
  const presets = {
    日常写作: ['title', 'formal', 'text', 'category', 'status', 'usage'],
    审核检查: ['title', 'formal', 'text', 'source', 'issues', 'usage'],
    精简录入: ['title', 'text', 'category']
  };
  const editables = ['title', 'text', 'category', 'tags', 'folder', 'speaker'];
  const size = 60,
    collator = new Intl.Collator('zh-CN', { numeric: true });
  const labels = {
    missing: '待撰写',
    pending: '待审核',
    ai: 'AI 待审核',
    returned: '需修改',
    gap: '交付缺口'
  };
  const metrics = new WeakMap();
  function counts(c) {
    if (!metrics.has(c.w)) {
      const m = { missing: 0, pending: 0, ai: 0, returned: 0, gap: G.gaps(c.p).length };
      for (const u of c.w.usages)
        if (!u.archived && (!u.entryId || !c.idx.newest(u.entryId)?.text.trim())) m.missing++;
      for (const r of c.w.revisions)
        if (!c.idx.entries.get(r.entryId).archived) {
          const s = c.idx.status(r);
          if (s === 'returned') m.returned++;
          if (s === 'pending') {
            m.pending++;
            if (c.idx.hasAI(r)) m.ai++;
          }
        }
      metrics.set(c.w, m);
    }
    return metrics.get(c.w);
  }
  function indicators(c) {
    const m = counts(c);
    return `<div class="gw-metrics">${Object.keys(labels)
      .map(
        (k) => `<button type="button" ${attrs('todo', k)}><span>${labels[k]}</span><b>${m[k]}</b></button>`
      )
      .join('')}${G.plugins.map((p) => p.metrics?.(c) || '').join('')}</div>`;
  }
  const contained = (folder, parent) => folder === parent || folder.startsWith(parent + '/');
  function folders(c) {
    const q = c.s.query,
      fold = new Set(c.s.fold),
      counts = new Map();
    for (const e of c.w.entries)
      if (!e.archived && e.folder) {
        let folder = e.folder;
        while (folder) {
          counts.set(folder, (counts.get(folder) || 0) + 1);
          folder = folder.includes('/') ? folder.slice(0, folder.lastIndexOf('/')) : '';
        }
      }
    return c.w.folders
      .slice()
      .sort((a, b) => collator.compare(a.path, b.path))
      .map((f) => {
        const path = f.path,
          parts = path.split('/');
        if ([...fold].some((parent) => path !== parent && contained(path, parent))) return '';
        return `<div class="gw-folder" draggable="true" data-folder="${esc(path)}" style="--level:${parts.length - 1}" data-active="${q.folder === path}">
        ${btn('fold', fold.has(path) ? '▸' : '▾', path, '', `aria-label="展开或收起 ${esc(path)}"`)}
        ${btn('folder', parts.at(-1), path, 'gw-fill', `title="${esc(path)}"`)}<small>${counts.get(path) || 0}</small>
        ${btn('move-folder', '…', path, '', `aria-label="整理 ${esc(path)}"`)}</div>`;
      })
      .join('');
  }
  function sidebar(c) {
    const { s, w } = c,
      q = s.query;
    const item = (act, name, k, n, active = false) =>
      `<button type="button" ${attrs(act, k)} class="gw-item" aria-pressed="${active}"><span>${esc(name)}</span><small>${n ?? ''}</small></button>`;
    const extra = G.plugins.map((p) => p.sidebar?.(c) || '').join('');
    return `<div class="gw-section"><h3>工程文案库</h3>${item('home', '全部文案', '', w.entries.filter((e) => !e.archived).length, s.view === 'library' && !Object.values(q).some(Boolean))}
      ${item('quick', '收藏', 'favorite', w.entries.filter((e) => e.favorite && !e.archived).length, q.favorite)}
      ${item('quick', '有 AI 参与', 'ai', '', q.ai)}
      ${item('quick', '已归档', 'archived', '', q.archived)}</div>
      <div class="gw-section"><h3>目录 ${btn('new-folder', '＋', '', '', 'aria-label="新建目录"')}</h3>
      ${folders(c) || '<p>按场景或章节整理文案。</p>'}</div>
      <div class="gw-section"><h3>常用筛选 ${btn('save-filter', '保存当前')}</h3>
      ${w.filters.map((f) => `<div class="gw-folder">${btn('saved-filter', f.name, f.id, 'gw-fill')}${btn('remove-filter', '×', f.id, '', 'aria-label="移除筛选"')}</div>`).join('') || '<p>按当前条件查找新到的稿件。</p>'}</div>
      ${extra}
      ${
        w.batches.length
          ? `<div class="gw-section"><h3>最近批次</h3>${w.batches
              .slice(-8)
              .reverse()
              .map((b) => item('batch', b.name, b.id, '', q.batch === b.id))
              .join('')}</div>`
          : ''
      }
      <div class="gw-section"><h3>协作</h3>${actions(btn('import', '导入改稿'), btn('export', '导出 JSON'))}</div>`;
  }
  function search(c, e, q) {
    if (
      !!q.archived !== e.archived ||
      e.deleted ||
      (q.favorite && !e.favorite) ||
      (q.category && q.category !== e.category) ||
      (q.tag && !e.tags.includes(q.tag)) ||
      (q.folder && !contained(e.folder, q.folder)) ||
      (q.ref && !e.refs.includes(q.ref))
    )
      return false;
    const list = c.idx.all(e.id);
    if (
      (q.ai && !list.some(c.idx.hasAI)) ||
      (q.batch && !list.some((r) => r.batchId === q.batch)) ||
      (q.status && !list.some((r) => c.idx.status(r) === q.status))
    )
      return false;
    if (q.text) {
      const needle = q.text.toLocaleLowerCase();
      if (
        ![
          e.title,
          e.id,
          e.context,
          e.category,
          e.speaker,
          e.purpose,
          ...e.tags,
          ...list.map((r) => r.text),
          ...c.idx.positions(e.id).map((u) => u.name)
        ].some((v) => v.toLocaleLowerCase().includes(needle))
      )
        return false;
    }
    return true;
  }
  function candidate(c, e) {
    const versions = c.idx.versions.get(G.slot(e.id, c.lang, c.s.variant));
    return versions?.findLast((r) => ['draft', 'pending', 'returned'].includes(c.idx.status(r)));
  }
  function value(c, e, k) {
    const r = candidate(c, e) || c.formal(e.id) || c.latest(e.id);
    switch (k) {
      case 'title':
        return title(e, c.idx);
      case 'formal':
        return c.formal(e.id)?.text || '';
      case 'text':
        return candidate(c, e)?.text || '';
      case 'tags':
        return e.tags.join('、');
      case 'status':
        return status(c.idx, r);
      case 'source':
        return G.sources[r?.source] || '';
      case 'usage':
        return c.idx
          .positions(e.id)
          .map((u) => u.name)
          .join('、');
      case 'issues':
        return r
          ? G.issues(c.p, r)
              .map((v) => v.message)
              .join('、')
          : '';
      default:
        return columns[k] && typeof e[k] === 'string' ? e[k] : G.columnValue?.(c, e, k) || '';
    }
  }
  function entries(c) {
    const { s, w } = c;
    const rows = w.entries.filter((e) => search(c, e, s.query));
    if (s.sort)
      rows.sort((a, b) => (s.desc ? -1 : 1) * collator.compare(value(c, a, s.sort), value(c, b, s.sort)));
    return rows;
  }
  function page(c, rows) {
    const s = c.s;
    s.page = Math.max(0, Math.min(s.page, Math.ceil(rows.length / size) - 1));
    return rows.slice(s.page * size, (s.page + 1) * size);
  }
  function pager(c, rows) {
    return rows.length > size
      ? actions(
          btn('page', '上一页', -1, '', c.s.page ? '' : 'disabled'),
          `<span>${c.s.page + 1} / ${Math.ceil(rows.length / size)}</span>`,
          btn('page', '下一页', 1, '', (c.s.page + 1) * size < rows.length ? '' : 'disabled')
        )
      : '';
  }
  const configs = () => ({ ...presets, ...read('columns', {}) });
  function activeColumns(c) {
    return configs()[c.s.columnSet] || presets['日常写作'];
  }
  function cell(c, e, k) {
    const candidateRow = candidate(c, e),
      r = candidateRow || c.formal(e.id) || c.latest(e.id);
    let text = value(c, e, k),
      content = esc(text);
    if (k === 'title')
      content =
        btn(
          'favorite',
          e.favorite ? '★' : '☆',
          e.id,
          'gw-star',
          `aria-label="收藏 ${esc(text)}" aria-pressed="${e.favorite}"`
        ) + `<strong>${content}</strong>`;
    if (k === 'usage') content = btn('positions', String(c.idx.positions(e.id).length) + ' 处', e.id);
    if (k === 'status') {
      const count = c.idx.all(e.id).filter((v) => c.idx.status(v) === 'pending').length;
      content = r
        ? btn(
            'review',
            (c.idx.hasAI(r) ? 'AI · ' : '') + text + (count > 1 ? ' × ' + count : ''),
            r.id,
            'gw-state gw-' + c.idx.status(r)
          )
        : badge(text);
    }
    if (k === 'formal' && text) content = `<span class="gw-copy">${content}</span>`;
    if (k === 'text' && text) content = `<span class="gw-copy">${content}</span>`;
    const editable = !e.archived && editables.includes(k);
    return `<td data-col="${esc(k)}" data-label="${esc(columns[k])}" title="${esc(text)}" ${editable ? 'tabindex="0" data-editable' : ''}>${content || '<span class="gw-muted">—</span>'}</td>`;
  }
  function row(c, e, keys) {
    return `<tr ${attrs('row', e.id)} draggable="true" aria-selected="${e.id === c.s.id}"><td>${box('select-entry', '', e.id, c.selected.has(e.id), `aria-label="选择 ${esc(title(e, c.idx))}"`)}</td>${keys.map((k) => cell(c, e, k)).join('')}<td>${btn('edit', '编辑', e.id, 'gw-edit', e.archived ? 'disabled' : '')}</td></tr>`;
  }
  function render(c) {
    const { s, selected } = c,
      q = s.query,
      rows = entries(c),
      list = page(c, rows),
      keys = activeColumns(c);
    c.visible = rows;
    c.shown = list;
    if (!c.e && list.length) c.choose(list[0].id);
    const all = list.length && list.every((e) => selected.has(e.id));
    const filters = Object.entries(q).filter(([k, v]) => k !== 'text' && v);
    const table = `<table class="gw-table"><thead><tr><th>${box('select-page', '', 1, !!all, 'aria-label="勾选本页"')}</th>${keys.map((k) => `<th data-col="${esc(k)}">${btn('sort', columns[k] + (s.sort === k ? (s.desc ? ' ↓' : ' ↑') : ''), k)}</th>`).join('')}<th></th></tr></thead><tbody>${list.map((e) => row(c, e, keys)).join('')}</tbody></table>`;
    const header = `<div class="gw-heading">${btn('aside', '目录', 'left', 'gw-mobile')}<h2>${esc(q.folder?.split('/').at(-1) || '文案表')} <small>${rows.length}</small></h2><span class="gw-spacer"></span>${btn('import', '导入改稿')}${btn('new', '＋ 新建文案', '', 'gw-primary')}</div>`;
    return {
      toolbar:
        header +
        indicators(c) +
        `<div class="gw-bar"><input name="search" type="search" aria-label="搜索文案" placeholder="搜索标题、正文或位置" value="${esc(q.text)}">${btn('filters', '筛选' + (filters.length ? ' · ' + filters.length : ''))}${Object.values(q).some(Boolean) ? btn('home', '清除条件') : ''}
       <select aria-label="显示列" name="column-set">${G.ui.options(Object.keys(configs()), s.columnSet)}</select>${btn('columns', '自定义列')}${G.tableActions?.(c) || ''}</div>` +
        (selected.size
          ? actions(
              `<strong>已选 ${selected.size} 条</strong>`,
              btn('clear-picked', '取消选择'),
              btn('export', '导出'),
              G.bulkActions?.(c) || ''
            )
          : ''),
      body:
        (list.length
          ? table
          : empty(
              c.w.entries.length ? '没有符合条件的文案' : '写下第一条玩家会看到的文字',
              c.w.entries.length
                ? '调整筛选条件或搜索其他关键词。'
                : '可以直接写正文，也可以先登记游戏里需要文字的位置。',
              c.w.entries.length
                ? btn('home', '查看全部')
                : actions(
                    btn('new', '新建文案', '', 'gw-primary'),
                    btn('new-usage', '登记位置'),
                    btn('sample', '导入沉船示例…')
                  )
            )) +
        (list.length ? `<div class="gw-end">${btn('new', '＋ 添加一行')}${pager(c, rows)}</div>` : ''),
      foot:
        rows.length +
        ' 条文案' +
        (list.length ? (c.narrow ? ' · 轻触条目查看详情' : ' · 双击或 F2 编辑单元格') : '')
    };
  }

  function move(c, from, to) {
    to = G.path(to);
    G.check(!to || !contained(to, from), '目录不能移进自身');
    const rows = c.w.folders.filter((v) => contained(v.path, from));
    G.check(rows.length, '目录已移除');
    G.check(!c.w.folders.some((v) => v.path === to), '目标目录已存在');
    c.change(
      (t) => {
        if (to.includes('/')) t.folder(to.slice(0, to.lastIndexOf('/')));
        for (const row of rows) t.write('folders', { ...row, path: to + row.path.slice(from.length) });
        for (const e of c.w.entries)
          if (contained(e.folder, from)) t.entry({ id: e.id, folder: to + e.folder.slice(from.length) });
      },
      '已整理目录',
      false
    );
    c.filter({ folder: to });
  }
  function filters(c) {
    const { w, s } = c,
      q = s.query;
    const unique = (rows) => [['', '不限'], ...G.strings(rows)];
    dialog({
      title: '筛选文案',
      content: grid(
        input('text', '关键词', q.text, 'type="search"'),
        select('category', '分类', unique(w.entries.map((e) => e.category)), q.category),
        select('tag', '标签', unique(w.entries.flatMap((e) => e.tags)), q.tag),
        select('folder', '主目录', unique(w.folders.map((v) => v.path)), q.folder),
        select('status', '版本状态', [['', '不限'], ...Object.entries(G.labels)], q.status),
        select('ref', '关联胶囊', [['', '不限'], ...c.p.items.map((o) => [o.id, o.title])], q.ref),
        select('batch', '批次', [['', '不限'], ...w.batches.map((b) => [b.id, b.name])], q.batch),
        actions(
          box('favorite', '仅收藏', '1', q.favorite),
          box('ai', '有 AI 参与', '1', q.ai),
          box('archived', '已归档', '1', q.archived)
        )
      ),
      submit: '应用筛选',
      save(data) {
        c.filter(data);
      }
    });
  }
  function columnsDialog(c) {
    const list = activeColumns(c);
    dialog({
      title: '自定义显示列',
      content:
        input(
          'name',
          '列配置名称',
          Object.hasOwn(presets, c.s.columnSet) ? '我的文案表' : c.s.columnSet,
          'required maxlength="60"'
        ) +
        grid(
          ...Object.entries(columns).map(([key, name]) =>
            box('columns', name, key, list.includes(key), key === 'title' ? 'disabled' : '')
          )
        ),
      save({ name }, form) {
        G.check(G.valid(name) && !Object.hasOwn(presets, name), '请填写独立的配置名称');
        store('columns', { ...read('columns', {}), [name]: ['title', ...values(form, 'columns')] });
        c.s.columnSet = name;
        c.draw();
      }
    });
  }
  function edit(c, td) {
    if (!td || td.querySelector('textarea') || !K.canEdit('writing')) return;
    const k = td.dataset.col,
      key = td.closest('tr').dataset.key,
      e = c.idx.entries.get(key);
    const r = candidate(c, e) || c.formal(e.id) || c.latest(e.id);
    const before = k === 'text' ? r?.text || '' : value(c, e, k);
    const field = document.createElement('textarea'),
      previous = td.innerHTML;
    const saved = 'cell.' + c.host.project();
    const memo = read(saved, null);
    field.value = memo?.id === key && memo.col === k && memo.base === before ? memo.value : before;
    field.setAttribute('aria-label', '编辑' + columns[k]);
    td.replaceChildren(field);
    td.closest('tr').draggable = false;
    field.focus();
    if (memo?.id === key && memo.col === k) field.setSelectionRange(memo.start, memo.end);
    else field.select();
    let done = false,
      composing = false;
    function keep() {
      if (done) return;
      if (
        !store(saved, {
          id: key,
          col: k,
          base: before,
          value: field.value,
          start: field.selectionStart,
          end: field.selectionEnd
        })
      )
        c.toast('临时输入未能保存，请完成本格并另存工程');
    }
    field.oninput = keep;
    field.onselect = keep;
    field.addEventListener('compositionstart', () => {
      composing = true;
    });
    field.addEventListener('compositionend', () => {
      composing = false;
      keep();
    });
    function finish(cancel = false, direction = '') {
      if (done) return;
      done = true;
      const after = field.value;
      c.endEdit = null;
      const positions = c.idx.positions(key);
      const update = !cancel && after !== before;
      td.innerHTML = previous;
      td.closest('tr').draggable = true;
      if (update && k === 'text' && positions.length > 1) {
        c.editEntry(key, { text: after, baseId: r?.id });
        store(saved, null);
        return;
      }
      try {
        if (update) {
          c.choose(key);
          c.change(
            (t) => {
              if (k === 'text')
                t.revise(key, after, { lang: c.lang, variant: c.s.variant, author: c.by, baseId: r?.id });
              else t.entry({ id: key, [k]: k === 'tags' ? after.split(/[\s、,，]+/) : after });
            },
            '',
            false
          );
        }
        store(saved, null);
      } catch (error) {
        c.toast(error.message);
        return;
      }
      const current = c.visible?.findIndex((o) => o.id === key) ?? -1;
      const order = activeColumns(c).filter((k) => editables.includes(k));
      let next = current,
        col = order.indexOf(k);
      if (direction === 'down') next++;
      else if (direction === 'right') col++;
      else if (direction === 'left') col--;
      if (col < 0) {
        col = order.length - 1;
        next--;
      }
      if (col >= order.length) {
        col = 0;
        next++;
      }
      const target = c.visible?.[next]?.id;
      if (direction && target) c.s.page = Math.floor(next / size);
      if (update || direction) c.draw();
      if (direction || cancel) {
        const cell = c.stage.querySelector(
          `tr[data-key="${CSS.escape(target || key)}"] td[data-col="${order[col]}"]`
        );
        if (cell) {
          cell.focus();
          if (direction && target) edit(c, cell);
        }
      }
    }
    c.endEdit = (cancel = false) => finish(cancel);
    field.onkeydown = (ev) => {
      ev.stopPropagation();
      if (ev.isComposing || composing || ev.keyCode === 229) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        finish(true);
      }
      if (ev.key === 'Tab' || (ev.key === 'Enter' && !ev.shiftKey)) {
        ev.preventDefault();
        finish(false, ev.key === 'Enter' ? 'down' : ev.shiftKey ? 'left' : 'right');
      }
    };
    field.onblur = () => finish();
  }
  function setup(c) {
    const { handlers: h, s, stage } = c;
    c.focusRow = (key) => {
      if (s.view === 'library') {
        const i = entries(c).findIndex((e) => e.id === key);
        if (i >= 0) {
          s.page = Math.floor(i / size);
          c.draw();
        }
      }
      stage.querySelector(`[data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'nearest' });
    };
    Object.assign(h, {
      filters: () => filters(c),
      columns: () => columnsDialog(c),
      quick: (k) => c.filter({ [k]: '1' }),
      folder: (k) => c.filter({ folder: k }),
      batch: (k) => c.filter({ batch: k }, 'review'),
      fold: (k) => {
        s.fold = s.fold.includes(k) ? s.fold.filter((v) => v !== k) : [...s.fold, k];
        c.draw();
      },
      'new-folder': () =>
        c.askName('新建目录', s.query.folder ? s.query.folder + '/' : '', (name) => {
          c.change((t) => t.folder(name), '', false);
          c.filter({ folder: G.path(name) });
        }),
      'move-folder': (k) => c.askName('移动或重命名目录', k, (to) => move(c, k, to)),
      'save-filter': () =>
        c.askName('保存当前筛选', '', (name) =>
          c.change((t) => t.write('filters', { id: G.id('filter'), name, query: { ...s.query } }))
        ),
      'saved-filter': (k) => c.filter(c.idx.filters.get(k).query),
      'remove-filter': (k) => c.change((t) => t.remove('filters', k)),
      row: (k, ev, el) => {
        if (ev.detail > 1) return;
        c.choose(k);
        for (const row of stage.querySelectorAll('tr[aria-selected]'))
          row.setAttribute('aria-selected', String(el === row));
        c.right.innerHTML = G.inspector(c);
        c.updatePreview?.();
        c.remember();
        if (c.narrow) c.host.reveal('right');
      },
      favorite: (k) => c.change((t) => t.entry({ id: k, favorite: !c.idx.entries.get(k).favorite })),
      'clear-picked': () => {
        c.selected.clear();
        c.draw();
      },
      sort: (k) => {
        s.desc = s.sort === k && !s.desc;
        s.sort = k;
        s.page = 0;
        c.draw();
      },
      page: (k) => {
        s.page += Number(k);
        stage.scrollTop = 0;
        c.draw();
      },
      todo: (k) => {
        if (['gap', 'missing'].includes(k)) c.filter({ todo: k }, 'usage');
        else
          c.filter(
            { status: k === 'returned' ? 'returned' : 'pending', ...(k === 'ai' ? { ai: '1' } : {}) },
            'review'
          );
      }
    });
    c.actions.addEventListener('input', (ev) => {
      const el = ev.target;
      if (el.name !== 'search' || ev.isComposing) return;
      const start = el.selectionStart;
      s.query.text = el.value;
      if (s.view === 'review') c.choose('');
      s.page = 0;
      stage.scrollTop = 0;
      c.draw();
      const next = c.actions.querySelector('[name=search]');
      next?.focus();
      next?.setSelectionRange(start, start);
    });
    c.actions.addEventListener('change', (ev) => {
      if (ev.target.name === 'column-set') {
        s.columnSet = ev.target.value;
        c.draw();
      }
    });
    stage.addEventListener('change', (ev) => {
      const el = ev.target;
      const keys =
        el.name === 'select-entry' ? [el.value] : el.name === 'select-page' ? c.shown.map((e) => e.id) : [];
      if (keys.length) {
        for (const k of keys) el.checked ? c.selected.add(k) : c.selected.delete(k);
        c.draw();
      }
    });
    stage.addEventListener('dblclick', (ev) => {
      if (!ev.target.closest('button')) edit(c, ev.target.closest('[data-editable]'));
    });
    stage.addEventListener('keydown', (ev) => {
      if (ev.key === 'F2' && !ev.isComposing) {
        ev.preventDefault();
        edit(c, ev.target.closest('[data-editable]'));
      }
    });
    c.area.addEventListener('dragstart', (ev) => {
      const el = ev.target.closest('tr[data-gw="row"],[data-folder]');
      if (el)
        ev.dataTransfer.setData(
          'application/x-kapsule-writing',
          JSON.stringify({ folder: el.dataset.folder, entry: el.dataset.key })
        );
    });
    c.left.addEventListener('dragover', (ev) => {
      if (ev.target.closest('[data-folder]')) ev.preventDefault();
    });
    c.left.addEventListener('drop', (ev) => {
      const target = ev.target.closest('[data-folder]'),
        raw = ev.dataTransfer.getData('application/x-kapsule-writing');
      if (!target || !raw) return;
      ev.preventDefault();
      try {
        const { folder, entry } = JSON.parse(raw),
          to = target.dataset.folder;
        if (folder) move(c, folder, to + '/' + folder.split('/').at(-1));
        else if (c.idx.entries.has(entry))
          c.change((t) => t.entry({ id: entry, folder: to }), '已移入 ' + to);
      } catch (e) {
        c.toast(e.message);
      }
    });
  }
  G.views.library = {
    render,
    bind(c) {
      const memo = read('cell.' + c.host.project(), null);
      if (memo && (!c.restoredCell || c.restoredCell !== memo.id)) {
        const td = c.stage.querySelector(
          `tr[data-key="${CSS.escape(memo.id)}"] td[data-col="${CSS.escape(memo.col)}"]`
        );
        if (td) {
          c.restoredCell = memo.id;
          edit(c, td);
        }
      }
    }
  };
  G.plugins.push({
    setup,
    reset(c) {
      c.restoredCell = '';
    }
  });
  Object.assign(G, {
    sidebar,
    indicators,
    entries,
    search,
    candidate,
    page,
    pager,
    columns,
    presets,
    activeColumns,
    tableValue: value
  });
})();
