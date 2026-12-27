'use strict';
(() => {
  const G = window.GW;
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const attrs = (action, value = '') => `data-gw="${esc(action)}" data-key="${esc(value)}"`;
  const btn = (action, label, value = '', kind = '', extra = '') =>
    `<button type="button" ${attrs(action, value)} class="${esc(kind)}" ${extra}>${esc(label)}</button>`;
  const label = (text, field, cls = '') =>
    `<label class="gw-field ${esc(cls)}"><span>${esc(text)}</span>${field}</label>`;
  const input = (name, title, value = '', extra = '', cls = '') =>
    label(title, `<input name="${esc(name)}" value="${esc(value)}" ${extra}>`, cls);
  const area = (name, title, value = '', extra = '', cls = 'gw-wide') =>
    label(title, `<textarea name="${esc(name)}" ${extra}>${esc(value)}</textarea>`, cls);
  const options = (rows, current) =>
    rows
      .map((row) => {
        const [id, title] = Array.isArray(row) ? row : [row, row];
        return `<option value="${esc(id)}"${(Array.isArray(current) ? current.includes(id) : current === id) ? ' selected' : ''}>${esc(title)}</option>`;
      })
      .join('');
  const select = (name, title, rows, current = '', extra = '', cls = '') =>
    label(title, `<select name="${esc(name)}" ${extra}>${options(rows, current)}</select>`, cls);
  const box = (name, title, value = '1', checked = false, extra = '') =>
    `<label class="gw-check"><input type="checkbox" name="${esc(name)}" value="${esc(value)}" ${checked ? 'checked' : ''} ${extra}><span>${esc(title)}</span></label>`;
  const actions = (...html) => `<div class="gw-actions">${html.join('')}</div>`;
  const grid = (...html) => `<div class="gw-grid">${html.join('')}</div>`;
  const empty = (name, help = '', buttons = '') =>
    `<div class="gw-empty"><h3>${esc(name)}</h3>${help ? `<p>${esc(help)}</p>` : ''}${buttons}</div>`;
  const stamp = (r) => (r ? 'V' + r.number : '');
  const status = (idx, r) => (r ? G.labels[idx.status(r)] : '待撰写');
  const badge = (s, kind = '') => `<span class="gw-badge ${esc(kind)}">${esc(s)}</span>`;
  const title = (e, idx) => e?.title || idx?.newest(e?.id)?.text.split('\n')[0].slice(0, 34) || '未命名条目';
  const revName = (idx, r) =>
    r ? stamp(r) + ' · ' + (idx.official.get(G.track(r)) === r ? '当前正式稿' : status(idx, r)) : '无版本';
  const when = (s) => new Date(s).toLocaleString('zh-CN', { hour12: false });
  const read = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem('kapsule.writing.' + key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const store = (key, data) => {
    try {
      if (data == null) localStorage.removeItem('kapsule.writing.' + key);
      else localStorage.setItem('kapsule.writing.' + key, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  };
  const fieldData = (form) => Object.fromEntries(new FormData(form));
  const values = (form, key) => new FormData(form).getAll(key);
  const tabs = (action, entries, selected) =>
    Object.entries(entries)
      .map(([k, n]) => btn(action, n, k, 'gw-tab', `aria-pressed="${k === selected}"`))
      .join('');
  function dialog({
    title,
    content,
    submit = '保存',
    cancel = '取消',
    other = '',
    setup,
    save,
    close,
    wide = false,
    explicit = false,
    focus
  }) {
    const el = document.createElement('dialog');
    el.className = 'gw-dialog' + (wide ? ' gw-large' : '');
    el.setAttribute('aria-label', title);
    el.innerHTML = `<form><header><h2>${esc(title)}</h2><button type="button" aria-label="关闭" data-gw="cancel">×</button></header><section>${content}</section><div class="gw-error" role="alert" hidden></div><footer>${other}<span></span>${btn('cancel', cancel)}${submit ? `<button class="gw-primary" type="${explicit ? 'button' : 'submit'}" data-gw="submit">${esc(submit)}</button>` : ''}</footer></form>`;
    document.body.append(el);
    const form = el.querySelector('form'),
      error = el.querySelector('.gw-error');
    function fail(e) {
      error.hidden = false;
      error.textContent = e.message || String(e);
    }
    el.addEventListener(
      'close',
      () => {
        close?.(el.returnValue, form);
        el.remove();
      },
      { once: true }
    );
    form.addEventListener('input', () => {
      error.hidden = true;
      error.textContent = '';
    });
    let busy = false;
    async function commit() {
      if (busy || !submit || !form.reportValidity()) return;
      busy = true;
      try {
        const result = await save?.(fieldData(form), form, el);
        if (result !== false && el.open) el.close('saved');
      } catch (e) {
        fail(e);
      } finally {
        busy = false;
      }
    }
    form.onsubmit = (ev) => {
      ev.preventDefault();
      if (!explicit) commit();
    };
    form.addEventListener('click', (ev) => {
      const key = ev.target.closest('button')?.dataset.gw;
      if (key === 'cancel') el.close();
      if (key === 'submit' && explicit) commit();
    });
    form.addEventListener('keydown', (ev) => {
      if (ev.isComposing || ev.keyCode === 229) ev.stopPropagation();
    });
    el.showModal();
    setup?.(form, el, fail);
    if (focus) form.querySelector(focus)?.focus();
    return el;
  }
  // A form buffer survives interruptions on this device. Only explicit saves create revisions.
  function buffer(key, host, meta) {
    const name = 'writing.' + key;
    const saved = host.drafts.get(name)?.pending;
    function capture(form) {
      const fields = [...new FormData(form)].filter(([, v]) => typeof v === 'string');
      const active = document.activeElement;
      const cursor =
        active && form.contains(active)
          ? [active.name, active.selectionStart, active.selectionEnd, active.scrollTop]
          : null;
      host.drafts.put({ area: 'writing', key: name, ...meta, pending: { fields, cursor, at: Date.now() } });
    }
    function restore(form) {
      if (!saved) return;
      for (const el of form.elements) {
        if (!el.name) continue;
        const list = saved.fields.filter(([k]) => k === el.name).map(([, v]) => v);
        if (['checkbox', 'radio'].includes(el.type)) el.checked = list.includes(el.value);
        else if (el.multiple) for (const opt of el.options) opt.selected = list.includes(opt.value);
        else if (list.length) el.value = list[0];
      }
      if (saved.cursor) {
        const [key, start, end, scroll] = saved.cursor,
          el = form.elements.namedItem(key);
        if (el?.focus) {
          el.focus();
          if (start != null) el.setSelectionRange(start, end);
          el.scrollTop = scroll;
        }
      }
    }
    return { saved, capture, restore, clear: () => host.drafts.remove(name) };
  }
  Object.assign(G, {
    ui: {
      esc,
      attrs,
      btn,
      label,
      input,
      area,
      options,
      select,
      box,
      actions,
      grid,
      empty,
      stamp,
      status,
      badge,
      title,
      revName,
      when,
      read,
      store,
      fieldData,
      values,
      tabs,
      dialog,
      buffer
    },
    views: {},
    plugins: []
  });
})();
