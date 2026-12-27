'use strict';
(() => {
  const { $, esc } = K;
  K.createDrafts = ({ toast }) => {
    const badge = $('#ia-drafts'), panel = $('#ia-panel'), body = $('#ia-body');
    const records = new Map(), providers = new Map(), changes = new Set();
    let key, timer, persisted = true;
    function status() {
      badge.hidden = !records.size;
      badge.textContent = (persisted ? '草稿 ' : '临时草稿 ') + records.size;
      badge.title = persisted ? '查看本地编辑草稿' : '无法写入本机存储。关闭前请复制或提交草稿';
    }
    function flush() {
      clearTimeout(timer);
      timer = null;
      if (!key || !changes.size) return;
      try {
        // Only apply this page's changes, so an idle tab cannot replace newer drafts.
        const saved = JSON.parse(localStorage.getItem(key)) || [];
        const next = new Map(saved.map(r => [r.key, r]));
        for (const id of changes) {
          if (records.has(id)) next.set(id, records.get(id));
          else next.delete(id);
        }
        if (next.size) localStorage.setItem(key, JSON.stringify([...next.values()]));
        else localStorage.removeItem(key);
        changes.clear();
        persisted = true;
      } catch {
        if (persisted && records.size) toast('本地编辑草稿未能写入本机，请在关闭页面前提交或复制');
        persisted = false;
      }
      status();
    }
    function open(project) {
      clearTimeout(timer);
      key = 'kapsule.drafts.v1.' + project;
      records.clear();
      changes.clear();
      try {
        const data = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(data)) for (const record of data) {
          if (record && providers.has(record.area) && typeof record.key === 'string' && record.pending)
            records.set(record.key, record);
        }
      } catch {}
      persisted = true;
      status();
      if (records.size) badge.textContent = '恢复草稿 ' + records.size;
    }
    function put(record) {
      changes.add(record.key);
      records.set(record.key, structuredClone(record));
      status();
      clearTimeout(timer);
      timer = setTimeout(flush, 200);
    }
    function remove(id) {
      if (!records.delete(id)) return;
      changes.add(id);
      flush();
    }
    function show() {
      $('#ia-home').hidden = $('#ia-query').hidden = true;
      $('#ia-heading').textContent = '本地编辑草稿';
      const all = [...records.values()];
      body.innerHTML = `<p class="ia-scope">草稿仅在本机保存，提交后才会用于推演、导出和 AI 任务。</p>` +
        all.map((r, i) => {
          const provider = providers.get(r.area);
          const conflict = provider.conflict(r);
          return `<section class="ia-draft" data-index="${i}"><h3>${esc(r.title)} · ${provider.name}</h3>
            ${conflict ? `<p role="alert">${esc(conflict)}。请先核对内容，再手动合并。</p>` : ''}
            <details ${conflict ? 'open' : ''}><summary>查看草稿内容</summary>
              <textarea class="field-input" rows="6" aria-label="草稿内容" readonly>${esc(JSON.stringify(r.pending, null, 2))}</textarea>
            </details>
            <div class="ia-row">${conflict ? '' : '<button data-draft="resume">继续编辑</button>'}
              <button data-draft="copy">复制草稿</button><button data-draft="discard">放弃草稿</button></div>
          </section>`;
        }).join('');
      for (const section of body.querySelectorAll('.ia-draft')) section.onclick = async e => {
        const action = e.target.closest('button')?.dataset.draft;
        const r = all[Number(section.dataset.index)];
        if (!action || records.get(r.key) !== r) return;
        const provider = providers.get(r.area);
        if (action === 'resume') {
          if (provider.conflict(r)) return show();
          panel.close();
          provider.resume(r);
        } else if (action === 'discard' && confirm(`放弃「${r.title}」的本地编辑草稿？`)) {
          provider.discard(r);
          remove(r.key);
          if (records.size) show();
          else panel.close();
        } else if (action === 'copy') {
          const field = section.querySelector('textarea');
          try {
            await navigator.clipboard.writeText(field.value);
            e.target.textContent = '已复制';
          } catch {
            section.querySelector('details').open = true;
            field.select();
            e.target.textContent = '请手动复制';
          }
        }
      };
      if (!panel.open) panel.showModal();
    }
    badge.onclick = show;
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', e => {
      flush();
      if (!persisted && records.size) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    return {
      open, put, remove, flush, show, get: id => records.get(id),
      register: (id, provider) => providers.set(id, provider)
    };
  };
})();
