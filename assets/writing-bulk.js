'use strict';
(() => {
  const G = window.GW;
  const { esc, btn, box, actions, dialog, title, input, select, area, grid, values, stamp, empty } = G.ui;
  const columns = ['title', 'text', 'category', 'folder', 'speaker', 'tags'];
  const selected = (c) =>
    c.selected.size
      ? [...c.selected].map((k) => c.idx.entries.get(k)).filter((e) => e && !e.archived)
      : G.entries(c).filter((e) => !e.archived);
  async function processRows(name, rows, fn, size = 120) {
    if (rows.length <= size) {
      rows.forEach(fn);
      return true;
    }
    return processSteps(name, rows.length, (j) => fn(rows[j], j), size);
  }
  async function processSteps(name, total, advance, size = 120) {
    let cancelled = false;
    const el = dialog({
      title: name,
      content: `<progress max="${total}" value="0" aria-label="处理进度"></progress><p></p>`,
      submit: '',
      cancel: '取消处理',
      close() {
        cancelled = true;
      }
    });
    const progress = el.querySelector('progress'),
      message = el.querySelector('p');
    try {
      for (let i = 0; i < total; i += size) {
        if (cancelled || !el.open) return false;
        const end = Math.min(total, i + size);
        for (let j = i; j < end; j++) advance(j);
        progress.value = end;
        message.textContent = end + ' / ' + total;
        await new Promise((done) => setTimeout(done, 0));
      }
      return !cancelled && el.open;
    } finally {
      if (el.open) el.close();
    }
  }
  const pretty = (fields) =>
    Object.entries(fields)
      .map(([k, v]) => (G.columns[k] || k) + '　' + (Array.isArray(v) ? v.join('、') : v))
      .join('\n');
  function preview(c, name, rows) {
    rows = rows.filter(Boolean);
    G.check(rows.length, '没有需要修改的内容');
    const owner = c.w;
    let page = 0;
    const content = () =>
      rows
        .slice(page * 50, (page + 1) * 50)
        .map((v) => {
          const e = c.idx.entries.get(v.entryId),
            r = c.idx.revisions.get(v.revisionId);
          return `<article class="gw-history"><h3>${e ? esc(title(e, c.idx)) : '新建文案'}　${stamp(r)}</h3>
        <div class="gw-change-pair"><p>${esc(pretty(v.before))}</p><p>${esc(pretty(v.after))}</p></div>
        <small>${v.positions.length ? '影响 ' + v.positions.length + ' 处 · ' + esc(v.positions.map((u) => u.name).join('、')) : '未登记使用位置'}</small></article>`;
        })
        .join('');
    const pages = Math.ceil(rows.length / 50);
    dialog({
      title: '预览' + name + ' · ' + rows.length + ' 条',
      wide: true,
      explicit: true,
      content: `<p>将生成 ${rows.filter((v) => v.after.text !== undefined).length} 份待审稿。原正式稿继续保留，整批可以撤销。</p><div data-differences>${content()}</div>`,
      other:
        pages > 1
          ? actions(
              btn('previous', '上一页'),
              '<small data-page>1 / ' + pages + '</small>',
              btn('next', '下一页')
            )
          : '',
      submit: '确认写入 ' + rows.length + ' 条',
      setup(form) {
        form.addEventListener('click', (ev) => {
          const act = ev.target.dataset.gw;
          if (!['next', 'previous'].includes(act)) return;
          page = Math.max(0, Math.min(pages - 1, page + (act === 'next' ? 1 : -1)));
          form.querySelector('[data-differences]').innerHTML = content();
          form.querySelector('[data-page]').textContent = page + 1 + ' / ' + pages;
          form.querySelector('section').scrollTop = 0;
        });
      },
      async save() {
        G.check(c.w === owner, '工程已变化，请重新预览');
        const plan = G.bulkPlan(c.p, rows, c.by, name);
        let first;
        const finished = await processRows(name, rows, (v) => {
          const entry = plan.append(v);
          first ??= entry;
        });
        if (!finished) return false;
        G.check(c.w === owner, '工程已变化，请重新预览');
        c.host.commit(plan.t.w);
        c.choose(first.id);
        c.selected.clear();
        c.draw();
        c.toast('写入 ' + rows.length + ' 条，可整批撤销');
      }
    });
  }
  function replace(c, entry) {
    const rows = entry ? [entry] : selected(c);
    dialog({
      title: '查找替换 · ' + rows.length + ' 条',
      content:
        grid(input('from', '查找', '', 'required'), input('to', '替换为'), box('regex', '正则表达式')) +
        '<p>每条文案只生成一个待审版本，所有使用位置会列在预览中。</p>',
      submit: '查看差异',
      async save(data) {
        const list = [];
        const ok = await processRows('查找正文', rows, (e) => {
          list.push(...G.replacements(c.p, [e], { ...data, lang: c.lang, variant: c.s.variant }));
        });
        if (!ok) return false;
        preview(c, '查找替换', list);
      }
    });
  }
  function arrange(c) {
    const rows = selected(c);
    dialog({
      title: '批量整理 · ' + rows.length + ' 条',
      content: grid(
        input('category', '改为分类'),
        input('folder', '移入目录'),
        input('tags', '增加标签'),
        input('remove', '移除标签'),
        select('how', '胶囊关联', ['保留', '增加', '替换', '解除']),
        select(
          'refs',
          '胶囊',
          c.p.items.map((o) => [o.id, o.title]),
          [],
          'multiple size="5"'
        )
      ),
      submit: '预览整理',
      save(data, form) {
        const add = values(form, 'refs'),
          remove = new Set(data.remove.split(/[\s、，,]+/));
        preview(
          c,
          '整理',
          rows.map((e) => {
            const patch = {};
            if (data.folder) patch.folder = G.path(data.folder);
            if (data.category) patch.category = data.category.trim();
            if (data.tags || data.remove)
              patch.tags = G.strings([...e.tags, ...data.tags.split(/[\s、，,]+/)]).filter(
                (v) => !remove.has(v)
              );
            if (data.how !== '保留')
              patch.refs =
                data.how === '增加'
                  ? G.strings([...e.refs, ...add])
                  : data.how === '替换'
                    ? add
                    : e.refs.filter((k) => !add.includes(k));
            return G.patch(c.p, e, patch, { lang: c.lang, variant: c.s.variant });
          })
        );
      }
    });
  }
  function paste(c, raw = '', start) {
    const list = G.entries(c);
    const at = start ? list.findIndex((e) => e.id === start.id) : -1;
    const targets = at >= 0 ? list.slice(at) : [];
    const fields = G.activeColumns(c).filter((k) => columns.includes(k));
    dialog({
      title: '粘贴表格或多段文字',
      wide: true,
      content:
        area('raw', '粘贴内容', raw, 'required rows="9" placeholder="从电子表格复制多行，或每行写一段正文"') +
        select('mode', '写入方式', [
          ...(at >= 0 ? [['cells', '从当前格开始，按显示列写入']] : []),
          ['lines', '每行新建一条正文'],
          ['paragraphs', '按空行拆段'],
          ['single', '整体作为一条正文'],
          ['sheet', '按标题、正文、分类、目录、角色、标签新建']
        ]),
      submit: '预览写入范围',
      save(data) {
        const cells = data.mode === 'cells' ? fields.slice(fields.indexOf(start.col)) : columns;
        const rows =
          data.mode === 'single'
            ? [[data.raw]]
            : data.mode === 'paragraphs'
              ? data.raw.split(/\r?\n\s*\r?\n/).map((v) => [v])
              : G.parseTable(data.raw);
        const plan = rows.map((row, i) => {
          const e = data.mode === 'cells' ? targets[i] : null;
          if (data.mode === 'cells' || data.mode === 'sheet')
            G.check(row.length <= cells.length, '第 ' + (i + 1) + ' 行超出可编辑列');
          const patch =
            data.mode === 'cells' || data.mode === 'sheet'
              ? Object.fromEntries(
                  row.map((value, j) => [
                    cells[j],
                    cells[j] === 'tags' ? G.strings(value.split(/[\s、，,]+/)) : value
                  ])
                )
              : { text: row.join('\t') };
          if (!e && !patch.text?.trim() && !patch.title?.trim()) return;
          if (!e && !patch.folder && c.s.query.folder) patch.folder = c.s.query.folder;
          return G.patch(c.p, e, patch, { source: 'external', lang: c.lang, variant: c.s.variant });
        });
        preview(c, '粘贴', plan);
      }
    });
  }

  function duplicates(c) {
    const list = G.duplicates(c.p, selected(c), c.lang, c.s.variant);
    dialog({
      title: '重复和相似文案 · ' + list.length,
      wide: true,
      cancel: '返回',
      submit: '',
      content:
        '<p>按规范化文字和近似字序提示。不同用途可以保留相同措辞，系统不会合并条目。</p>' +
        list
          .slice(0, 200)
          .map(
            ({ a, b, exact }) =>
              `<article class="gw-history"><h3>${exact ? '正文相同' : '措辞相似'}</h3><div class="gw-change-pair">${[a, b].map((r) => `<div>${btn('go-copy', title(c.idx.entries.get(r.entryId), c.idx), r.id)}<p>${esc(r.text)}</p></div>`).join('')}</div></article>`
          )
          .join('') +
        (list.length > 200 ? '<p>仅展示前 200 组，可缩小筛选范围再查。</p>' : ''),
      setup(form, el) {
        form.onclick = (ev) => {
          if (ev.target.dataset.gw === 'go-copy') {
            el.close();
            c.handlers.review(ev.target.dataset.key);
          }
        };
      }
    });
  }
  function copy(c) {
    const rows = selected(c);
    const data = G.tableText(
      rows.map((e) => [
        e.title,
        G.working(c.idx, e.id, c.lang, c.s.variant)?.text || '',
        e.category,
        e.folder,
        e.speaker,
        e.tags.join('、')
      ])
    );
    dialog({
      title: '复制 ' + rows.length + ' 行',
      content: area('data', '标题、正文、分类、目录、角色、标签', data, 'readonly rows="10"'),
      submit: '复制到剪贴板',
      async save(_, form) {
        try {
          await navigator.clipboard.writeText(data);
          c.toast('已复制 ' + rows.length + ' 行');
        } catch {
          form.elements.data.select();
          throw Error('已选中，请手动复制');
        }
      }
    });
  }
  function tools(c) {
    dialog({
      title: '文案表工具',
      content:
        actions(
          btn('paste', '粘贴多行'),
          btn('copy-rows', '复制表格'),
          btn('replace', '查找替换'),
          btn('duplicates', '查重'),
          btn('arrange', '批量整理'),
          btn('ai-task', 'AI 任务'),
          G.sheetButton?.(c) || ''
        ) +
        `<p>${c.selected.size ? '已选 ' + c.selected.size + ' 个条目' : '未勾选条目。整理、查重和替换将使用当前筛选范围。'}</p>`,
      submit: '',
      cancel: '返回',
      setup(form, el) {
        form.addEventListener('click', (ev) => {
          const op = ev.target.dataset.gw;
          if (!op || op === 'cancel') return;
          el.close();
          c.dispatch(op);
        });
      }
    });
  }
  function setup(c) {
    Object.assign(c.handlers, {
      'table-tools': () => tools(c),
      replace: () => replace(c),
      paste: () => paste(c),
      duplicates: () => duplicates(c),
      'copy-rows': () => copy(c),
      arrange: () => arrange(c)
    });
    c.stage.addEventListener('paste', (ev) => {
      const cell = ev.target.closest('td[data-editable]'),
        raw = ev.clipboardData?.getData('text/plain');
      if (c.s.view !== 'library' || !raw || !cell || !/[\n\r\t]/.test(raw)) return;
      ev.preventDefault();
      const start = { id: cell.closest('tr').dataset.key, col: cell.dataset.col };
      c.endEdit?.(true);
      paste(c, raw, start);
    });
  }
  G.plugins.push({ setup });
  Object.assign(G, {
    processRows,
    processSteps,
    previewBulk: preview,
    replaceText: replace,
    tableActions: () => btn('table-tools', '表格工具'),
    bulkActions: () => btn('arrange', '批量整理') + btn('replace', '替换') + btn('ai-task', 'AI 任务')
  });
})();
