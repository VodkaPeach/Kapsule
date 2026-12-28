'use strict';
(() => {
  const X = window.WorkspaceIO,
    { esc, options } = K;
  const tabs = { import: '导入', export: '导出', ai: 'AI 规范', history: '导入记录' };
  const button = (id, title, primary = false) =>
    '<button type="button" class="' +
    (primary ? 'primary-sm-btn' : 'text-btn') +
    '" data-io="' +
    id +
    '">' +
    esc(title) +
    '</button>';
  const select = (key, label, pairs, value) =>
    '<label>' +
    esc(label) +
    '<select class="field-input" name="' +
    key +
    '">' +
    options(pairs, value) +
    '</select></label>';
  const box = (key, label, on = false, value = '1') =>
    '<label><input name="' +
    key +
    '" type="checkbox" value="' +
    esc(value) +
    '" ' +
    (on ? 'checked' : '') +
    '>' +
    esc(label) +
    '</label>';
  const bytes = (s) => {
    const n = new Blob([s]).size;
    return n < 1024 ? n + ' B' : n < 1048576 ? Math.ceil(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  };
  const blocks = (s) =>
    Array.from(s.matchAll(/^`{3,}(?:json)?[ \t]*\r?\n([\s\S]*?)^\s*`{3,}[ \t]*$/gim), (m) => m[1].trim());
  const ui = { button, select, box, bytes, history: X.historyView };
  X.ui = ui;
  X.init = (host) => {
    const dialog = document.createElement('dialog');
    dialog.id = 'exchange';
    dialog.setAttribute('aria-label', '工作区 JSON');
    document.body.append(dialog);
    const $ = (s) => dialog.querySelector(s);
    const at = (k) => $('[data-io="' + k + '"]');
    X.openData = (data, options) => {
      open('import', null, options);
      $('#io-input').value = JSON.stringify(data, null, 2);
      $('#io-input').oninput();
      at('check').click();
    };
    X.transferRange = w => X.localRange(host,w,X.rows(host.state()));
    X.openTransfer = (tab, transfer) => open(tab, null, {transfer});
    X.openEconomy = (economy) => open('export', null, {economy});
    X.openBehavior = (opt) => open('export', null, { behaviorExport: opt });
    X.openLevels = (ids) => open('export', ids);
    X.openProgression = (growth) => open('export', null, {growth});
    X.openWriting = () => open('export');
    X.openImport = (options) => open('import', null, options);
    X.currentSource = host.source;
    X.currentProject = host.project;
    X.rememberSource = host.rememberSource;
    function open(tab, levelIds, options = {}) {
      const active = document.querySelector('[data-area][aria-pressed=true]').dataset.area;
      options = { ...options, fromArea: options.fromArea || options.transfer?.area || active };
      const session = {
        // Read-only exports can use the current project ID without writing exchange metadata.
        host: host.importLock(options.fromArea, options) ? { ...host, rememberSource() {} } : host,
        levelIds,
        options,
        dialog,
        $,
        at,
        tab,
        w: options.transfer?.area || active
      };
      dialog.classList.remove('ld-wide-review', 'pg-wide-review');
      dialog.innerHTML =
        '<div class="modal-header"><strong>工作区 JSON</strong>' +
        button('close', '关闭') +
        '</div><nav>' +
        Object.entries(tabs)
          .map(([id, title]) => button(id, title))
          .join('') +
        '</nav><section></section><div class="io-report" role="alert"></div><footer class="modal-footer"></footer>';
      const body = $('section'),
        foot = $('footer'),
        notice = $('.io-report');
      at('close').onclick = () => dialog.close();
      for (const id in tabs) {
        at(id).onclick = () => open(id, null, options);
        at(id).setAttribute('aria-pressed', String(id === tab));
      }
      async function clipboard(field) {
        try {
          await navigator.clipboard.writeText(field.value);
          notice.textContent = '已复制';
        } catch {
          field.hidden = false;
          field.focus();
          field.select();
          notice.textContent = '已选中文本，请手动复制';
        }
      }
      function error(err) {
        const message = err.message || String(err);
        notice.innerHTML =
          '<span>' +
          esc(message) +
          '</span>' +
          button('report', '复制错误') +
          '<textarea hidden readonly aria-label="错误报告"></textarea>';
        notice.querySelector('textarea').value = message;
        at('report').onclick = () => clipboard(notice.querySelector('textarea'));
      }
      function page(content, actions) {
        body.onchange = null;
        body.onclick = null;
        foot.onclick = null;
        body.innerHTML = content;
        foot.innerHTML = actions;
        notice.textContent = '';
        body.scrollTop = 0;
      }
      Object.assign(session, { body, foot, page, notice, clipboard, error });
      if (!dialog.open) dialog.showModal();
      if (tab === 'import') input(session);
      else ui[tab](session);
    }
    document.querySelectorAll('[data-exchange]').forEach((b) => (b.onclick = () => open(b.dataset.exchange, null, b.id === 'btn-workspace' ? {local:true} : undefined)));
  };
  function input(s, src = '') {
    s.dialog.classList.remove('ld-wide-review', 'pg-wide-review');
    const { page, $, at, error, notice } = s;
    page(
      (s.options?.transfer ? '<p>导入' + X.names[s.w] + '。按文件中的范围预览，确认后写入。</p>' : '') +
      (s.options?.uiTask ? '<p>界面任务 · '+esc(s.options.uiTask.goal)+'。越界修改将单独列出，不会写入工程。</p>' : '') +
      (s.options?.growthTask ? '<p>审阅成长任务 · ' + esc(s.options.growthTask.request) + '。越界改动默认排除。</p>' : '') +
      (s.options?.behaviorTask ? '<p>按原任务核对回传 · ' + esc(s.options.behaviorTask.goal) + '。任务范围外的改动将单列排除。</p>' : '') +
      (s.options?.guard
        ? '<p>本次回传受「' +
          esc(window.LD.levelTasks[s.options.guard.task].name) +
          '」范围限制。共享胶囊只读，越界修改会停止导入。</p>'
        : '') +
        '<div class="io-row">' +
        button('file', '选择 JSON 文件…') +
        '<input hidden type="file" accept=".json,application/json"><span id="io-size"></span></div><label>或粘贴工作区 JSON<textarea id="io-input" spellcheck="false" placeholder="支持 Markdown 中的 JSON 代码块"></textarea></label><div id="io-blocks"></div>',
      button('check', '预览导入', true)
    );
    const field = $('#io-input'),
      picker = $('[type=file]');
    field.value = src;
    function changed() {
      $('#io-size').textContent = bytes(field.value);
      notice.textContent = '';
      $('#io-blocks').replaceChildren();
      at('check').disabled = !field.value.trim();
    }
    changed();
    field.oninput = changed;
    at('file').onclick = () => picker.click();
    picker.onchange = async () => {
      const file = picker.files[0];
      if (!file) return;
      try {
        field.value = await file.text();
        changed();
        $('#io-size').textContent = file.name + ' · ' + bytes(field.value);
      } catch (e) {
        error(e);
      } finally {
        picker.value = '';
      }
    };
    at('check').onclick = async () => {
      const choices = blocks(field.value);
      if (choices.length > 1) {
        $('#io-blocks').innerHTML = select(
          'block',
          '选择要导入的代码块',
          [['', '请选择'], ...choices.map((v, i) => [String(i), '第 ' + (i + 1) + ' 段 · ' + v.slice(0, 52)])],
          ''
        );
        $('[name=block]').onchange = (e) => {
          if (e.target.value !== '') {
            field.value = choices[e.target.value];
            changed();
            at('check').click();
          }
        };
        return;
      }
      if (choices.length) field.value = choices[0];
      try {
        const d = X.parse(field.value);
        X.checkDestination(d, s.options);
        if (d.uiTaskId && (!s.options?.uiTask || d.uiTaskId === s.options.uiTask.id)) {
          const raw = field.value, task = await window.UID.lookupTask(d.uiTaskId, s.host.source());
          if (!field.isConnected || !s.dialog.open || field.value !== raw) return;
          s.options = { ...s.options, uiTask: task };
        }
        if (d.growthTaskId && !s.options?.growthTask) {
          const raw = field.value, task = await window.PG.lookupTask(d.growthTaskId, s.host.source());
          if (!field.isConnected || !s.dialog.open || field.value !== raw) return;
          s.options = { ...s.options, growthTask: task };
        }
        ui.preview(s, field.value, d, () => input(s, field.value));
      } catch (e) {
        const pos = e.message.match(/position (\d+)/);
        if (pos) {
          const i = Number(pos[1]) + field.value.length - field.value.trimStart().length;
          field.focus();
          field.setSelectionRange(i, i + 1);
          const lines = field.value.slice(0, i).split('\n');
          const reason = /property name/i.test(e.message)
            ? '请检查多余的逗号或缺失的双引号'
            : '请检查这里的 JSON 格式';
          error(new Error('第 ' + lines.length + ' 行，第 ' + (lines.at(-1).length + 1) + ' 列 · ' + reason));
        } else error(e);
      }
    };
  }
})();
