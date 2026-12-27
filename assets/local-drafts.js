'use strict';
(() => {
  const { $, esc } = K;
  K.createDrafts = ({ toast }) => {
    const badge = $('#ia-drafts'), panel = $('#ia-panel'), body = $('#ia-body');

    const records = new Map(), providers = new Map(), listeners = new Set();
    // Keep failed writes, including deletions, separate for each local project.
    const writes = new Map();
    const storageKey = id => 'kapsule.drafts.v1.' + id;
    let key, timer, persisted = true;
    function status() {
      for (const fn of listeners) fn();
      badge.hidden = !records.size;
      badge.textContent = (persisted ? '草稿 ' : '临时草稿 ') + records.size;
      badge.title = persisted ? '查看本地编辑草稿' : '无法写入本机存储。关闭前请复制或提交草稿';
    }
    function queue(id, value) {
      if (!writes.has(key)) writes.set(key, new Map());
      writes.get(key).set(id, value);
    }
    function overlay(target, changes) {
      for (const [id, record] of changes || []) {
        if (record) target.set(id, record);
        else target.delete(id);
      }
    }
    function flush() {
      clearTimeout(timer);
      for (const [projectKey, changes] of writes) {
        try {
          // Re-read before merging. An idle tab must not replace unrelated drafts.
          const saved = JSON.parse(localStorage.getItem(projectKey)) || [];
          const next = new Map(saved.map(r => [r.key, r]));
          overlay(next, changes);
          if (next.size) localStorage.setItem(projectKey, JSON.stringify([...next.values()]));
          else localStorage.removeItem(projectKey);
          writes.delete(projectKey);
        } catch {
          if (projectKey === key && persisted && records.size)
            toast('本地编辑草稿未能写入本机，请在关闭页面前提交或复制');
        }
      }
      persisted = !writes.has(key);
      status();
    }
    function open(project) {
      clearTimeout(timer);
      key = storageKey(project);
      records.clear();
      try {
        const data = JSON.parse(localStorage.getItem(key));
        if (Array.isArray(data)) for (const record of data) {
          if (record && providers.has(record.area) && typeof record.key === 'string' && record.pending)
            records.set(record.key, record);
        }
      } catch {}
      overlay(records, writes.get(key));
      persisted = !writes.has(key);
      status();
      if (persisted && records.size) badge.textContent = '恢复草稿 ' + records.size;
    }
    function forget(project) {
      const old = storageKey(project);
      writes.delete(old);
      try { localStorage.removeItem(old); } catch {}
    }
    function put(record) {
      const copy = structuredClone(record);
      queue(record.key, copy);
      records.set(record.key, copy);
      status();
      clearTimeout(timer);
      timer = setTimeout(flush, 200);
    }
    function remove(id) {
      if (!records.delete(id)) return;
      queue(id, null);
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
      if (writes.size) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    return {
      open, put, remove, flush, show, forget, get: id => records.get(id),
      list: () => [...records.values()].map(r=>({workspace:providers.get(r.area).name,title:r.title})),
      forCapsule: id => [...records.values()].filter(r => r.k === 'items' && !r.edit && r.id === id),
      onChange: fn => listeners.add(fn),
      register: (id, provider) => providers.set(id, provider)
    };
  };
})();
