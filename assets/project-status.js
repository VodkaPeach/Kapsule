'use strict';
(() => {
  const { $, esc } = K;
  const key = (id) => 'kapsule.backup.v1.' + id;
  const stamp = (time) => (time ? new Date(time).toLocaleString('zh-CN', { hour12: false }) : '没有时间记录');
  function design(state) {
    const { viewport, meta, snapshots, exchange, ...data } = state;
    const { updatedAt, ...info } = meta;
    try {
      return window.WorkspaceIO.fingerprint({ ...data, meta: info });
    } catch {
      // A very large project may exceed the browser's single-string limit.
      return null;
    }
  }
  K.createSaveStatus = ({ current, getState, drafts, flush, canSave }) => {
    const local = new Map(),
      temporary = new Set();
    const button = $('#save-indicator');
    let issue = '';
    function read(id) {
      const memory = local.get(id);
      try {
        const entry = JSON.parse(localStorage.getItem(key(id)));
        if (entry && entry.time > (memory?.time || 0)) return entry;
      } catch {}
      return memory;
    }
    function forget(id) {
      local.delete(id);
      temporary.delete(id);
      try {
        localStorage.removeItem(key(id));
      } catch {}
    }
    // Capture the design before showing a picker. Later edits are not in that file.
    function begin(data, format) {
      const id = current().id,
        signature = design(data);
      return (name, requested) => {
        const record = { time: Date.now(), name, format, requested, signature };
        local.set(id, record);
        try {
          localStorage.setItem(key(id), JSON.stringify(record));
          temporary.delete(id);
        } catch {
          temporary.add(id);
        }
        if (id === current().id) update();
      };
    }
    function comparison(file) {
      const signature = design(getState());
      if (!signature || !file.signature) return '未能比较设计改动';
      return file.signature === signature ? '尚无设计改动' : '有新的设计改动';
    }
    function update(opening = false) {
      const detail = $('#ia-save-info');
      if (!detail || (!opening && !$('#ia-panel').open)) return;
      const owner = current(),
        file = read(owner.id);
      const rows = drafts.list();
      const fallback = !canSave();
      detail.innerHTML = `<h3>本机自动保存</h3>
        <p>${esc(button.textContent)}${issue ? ` · ${esc(issue)}` : ''}</p>
        <p>上次保存到本机　${stamp(owner.savedAt)}</p>
        ${button.classList.contains('save-error') && !fallback ? '<button id="ia-retry-save">重试本机保存</button>' : ''}
        <h3>完整工程文件</h3>
        ${
          file
            ? `<p>${file.requested ? '已请求下载' : '已写入'} ${esc(file.format)} · ${esc(file.name)}</p>
          <p>${stamp(file.time)}　${comparison(file)}</p>`
            : '<p>本机没有完整文件记录。</p>'
        }
        ${temporary.has(owner.id) ? '<p role="alert">文件记录仅保留至关闭页面。</p>' : ''}
        <h3>未提交的草稿 · ${rows.length}</h3>
        ${
          rows.length
            ? `<ul>${rows.map((r) => `<li>${esc(r.workspace)} · ${esc(r.title)}</li>`).join('')}</ul>
          <button id="ia-view-drafts">查看和恢复草稿</button>`
            : '<p>所有草稿都已处理。</p>'
        }`;
      const retry = $('#ia-retry-save');
      if (retry)
        retry.onclick = async () => {
          retry.disabled = true;
          await flush();
          update();
        };
      const view = $('#ia-view-drafts');
      if (view) view.onclick = drafts.show;
    }
    function mount(body, run) {
      body.insertAdjacentHTML(
        'beforeend',
        `<section id="ia-save-detail">
        <div id="ia-save-info"></div>
        <div class="ia-row">${run('archive-as', '另存为 .kapsule…')}${run('export-json-as', '另存为工程 JSON…')}</div>
      </section>`
      );
      update(true);
    }
    function report(message) {
      issue = message || '';
      button.title = '查看保存状态 · ' + button.textContent;
      button.setAttribute('aria-label', button.title);
      button.dataset.brief = button.classList.contains('save-error')
        ? '另存'
        : button.textContent === '已自动保存'
          ? '已存'
          : '保存中';
      update();
    }
    return { begin, forget, report, mount };
  };
})();
