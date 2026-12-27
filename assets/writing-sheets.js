'use strict';
(() => {
  const G = window.GW;
  const { esc, btn, dialog, actions, input, select, options } = G.ui;
  const headers = [
    '条目标识',
    '内部标题',
    '语种',
    '表达版本',
    '依据版本',
    '正文',
    '原文参考',
    '正式稿参考',
    '审核进度',
    '语境',
    '原文版本'
  ];
  const safe = (v) => (/^(?:'|[\s\u0000]*[=+@-])/.test(v) ? "'" + v : v);
  const restore = (v) => (/^'(?:'|[\s\u0000]*[=+@-])/.test(v) ? v.slice(1) : v);
  function sheetRows(p, entries, lang = p.writing.language, variant = 'default') {
    const idx = G.index(p.writing);
    return [
      headers,
      ...entries.map((e) => {
        const r = G.working(idx, e.id, lang, variant),
          formal = idx.formal(e.id, lang, variant),
          src = idx.formal(e.id, p.writing.language, variant);
        return [
          e.id,
          e.title,
          lang,
          variant,
          r?.id || src?.id || '',
          r?.text || '',
          src?.text || '',
          formal?.text || '',
          r ? G.labels[idx.status(r)] : '待撰写',
          e.context,
          src?.id || ''
        ];
      })
    ];
  }
  function readTable(p, table, { name, scope }) {
    const idx = G.index(p.writing),
      csv = /\.csv$/i.test(name),
      X = window.WorkspaceIO;
    const [head, ...rows] = table;
    G.check(
      Array.isArray(head) && head.includes('正文') && new Set(head).size === head.length,
      '请保留正文列和唯一的列标题'
    );
    const entries = [],
      texts = [],
      ids = new Set(),
      known = new Set();
    rows.forEach((line, i) => {
      if (!line?.some((v) => v !== undefined && v !== '')) return;
      const read = (k) => {
        const value = line[head.indexOf(k)];
        G.check(value == null || typeof value !== 'object', '第 ' + (i + 2) + ' 行含公式，请先粘贴为文字');
        return csv ? restore(String(value ?? '')) : String(value ?? '');
      };
      const title = read('内部标题'),
        text = read('正文');
      const entryId = read('条目标识').trim() || 'entry-' + X.fingerprint([name, i, title, text]);
      const lang = read('语种').trim() || p.writing.language,
        variant = read('表达版本').trim() || 'default',
        baseId = read('依据版本').trim();
      const translationOf = lang !== p.writing.language ? read('原文版本').trim() : '';
      const key = G.slot(entryId, lang, variant);
      const e = idx.entries.get(entryId),
        base = idx.revisions.get(baseId);
      G.check(!known.has(key), '第 ' + (i + 2) + ' 行重复了同一条目、语言和表达');
      known.add(key);
      G.check(!scope?.size || scope.has(entryId), '第 ' + (i + 2) + ' 行超出表格选区');
      G.check(!base || base.entryId === entryId, '第 ' + (i + 2) + ' 行的改稿依据属于另一条目');
      if (!ids.has(entryId) && (!e || (title && e.title !== title))) entries.push({ id: entryId, title });
      ids.add(entryId);
      const reference =
        base?.lang === lang && base?.variant === variant ? base : G.working(idx, entryId, lang, variant);
      if (text.trim() && text !== reference?.text) {
        texts.push({
          id: 'sheet-' + X.fingerprint([entryId, lang, variant, text, baseId]),
          entryId,
          lang,
          variant,
          baseId,
          ...(translationOf ? { translationOf } : {}),
          source: 'external',
          text
        });
      }
    });
    G.check(ids.size, '工作表中没有可用的行');
    return {
      type: 'kapsule-workspace',
      version: 1,
      workspace: 'writing',
      name: '表格改稿',
      mode: 'delta',
      scope: 'selection',
      source: 'sheet-' + X.fingerprint(name),
      ids: [...ids],
      entries,
      texts
    };
  }
  function show(c) {
    const p = c.p,
      scope = new Set(c.selected),
      list = (scope.size ? [...scope].map((k) => c.idx.entries.get(k)) : G.entries(c)).filter(
        (e) => e && !e.archived
      );
    let sheets, name, pending;
    dialog({
      title: '表格交接',
      content:
        `<h3>导出 ${list.length} 条 · ${esc(c.lang)}</h3><p>${scope.size ? '只处理勾选的条目。' : '使用当前筛选范围。'}保留第一行列名和文案标识。编辑正文时，依据版本和正式稿参考供核对。</p>` +
        actions(btn('get-sheet', '下载 CSV', 'csv'), btn('get-sheet', '下载 XLSX', 'xlsx')) +
        '<hr>' +
        input('sheet-file', '导入改过的表格', '', 'type="file" accept=".xlsx,.csv,.tsv" required') +
        select('sheet-name', '工作表', []) +
        '<p>正文有变动时接收为待审稿。忽略表中填写的正式稿和审核状态。空正文不会删除旧稿。</p>',
      submit: '预览表格改动',
      setup(form, el, fail) {
        const field = form.querySelector('[name=sheet-name]');
        form.querySelector('[name=sheet-file]').onchange = (ev) => {
          const file = ev.target.files[0];
          sheets = null;
          field.innerHTML = '';
          if (!file) return;
          name = file.name;
          const task = (pending = window.EC.readSheets(file)
            .then((result) => {
              if (task !== pending) return;
              sheets = result;
              field.innerHTML = options(sheets.map((s, i) => [i, s.name]));
            })
            .catch(fail));
        };
        form.addEventListener('click', (ev) => {
          if (ev.target.dataset.gw !== 'get-sheet') return;
          const rows = sheetRows(p, list, c.lang, c.s.variant);
          const xlsx = ev.target.dataset.key === 'xlsx';
          try {
            if (xlsx)
              G.check(
                !rows.some((row) => row.some((v) => String(v).length > 32767)),
                '单元格超过 Excel 字数上限，请用 CSV'
              );
            const body = xlsx
              ? K.output.xlsx(rows, '文案校对')
              : '\uFEFF' +
                G.tableText(
                  rows.map((r) => r.map(safe)),
                  ','
                );
            c.host.download(
              '文案-' + c.lang + (xlsx ? '.xlsx' : '.csv'),
              body,
              xlsx
                ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                : 'text/csv;charset=utf-8'
            );
          } catch (e) {
            fail(e);
          }
        });
      },
      async save(data, form, el) {
        await pending;
        const field = form.querySelector('[name=sheet-name]');
        const sheet = sheets?.[Number(field.value)];
        G.check(sheet, '请选择可读取的工作表');
        const d = readTable(p, await sheet.read(), { name, scope });
        if (!el.open) return false;
        G.check(p.writing === c.w, '请重新打开表格交接，工程已变化');
        G.check(d.texts.length || d.entries.length, '表格中没有新改动');
        el.close('saved');
        window.WorkspaceIO.openData(d);
      }
    });
  }
  G.plugins.push({
    setup(c) {
      c.handlers.sheet = () => show(c);
    }
  });
  Object.assign(G, { sheetRows, readTable, safeCell: safe, sheetButton: () => btn('sheet', '表格交接') });
})();
