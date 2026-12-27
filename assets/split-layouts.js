'use strict';
(() => {
  const { $, esc } = K;
  const key = (id) => 'kapsule.layouts.v1.' + id;
  K.createSplitLayouts = ({ project, active, switchTo, names, valid, snapshot }) => {
    const dialog = document.createElement('dialog');
    dialog.id = 'ia-layout-dialog';
    dialog.setAttribute('aria-labelledby', 'ia-layout-title');
    document.body.append(dialog);
    const memory = new Map();
    let current;
    function read() {
      const id = project();
      if (memory.has(id)) return memory.get(id);
      try {
        const list = JSON.parse(localStorage.getItem(key(id)));
        if (Array.isArray(list)) return list.filter((r) => typeof r?.name === 'string' && valid(r, r.ids?.[0]));
      } catch {}
      return [];
    }
    function forget(id) {
      memory.delete(id);
      try {
        localStorage.removeItem(key(id));
      } catch {}
    }
    function save(message) {
      try {
        localStorage.setItem(key(project()), JSON.stringify(current));
        memory.delete(project());
      } catch {
        memory.set(project(), current);
        message = '本机存储不可用，这次调整只在当前页面生效。';
      }
      render();
      $('#ia-layout-status').textContent = message;
    }
    const describe = (layout) =>
      layout.ids
        .map((id) => names[id] + (layout.locked.includes(id) ? '（只读）' : ''))
        .join(layout.vertical ? ' / ' : ' ｜ ') +
      ' · ' +
      (layout.vertical ? '上下' : '左右') +
      ' ' +
      Math.round(layout.ratio * 100) +
      ' ∶ ' +
      (100 - Math.round(layout.ratio * 100));
    function render() {
      const pair = snapshot(),
        other = pair?.ids.find((id) => id !== active());
      dialog.innerHTML = `<header class="modal-header"><h2 id="ia-layout-title">并排布局</h2>
    <button class="icon-btn" id="ia-layout-close" aria-label="关闭并排布局">×</button></header>
    <div class="modal-body">
     <h3>${pair ? '替换另一侧的' + names[other] : '与' + names[active()] + '并排打开'}</h3>
     <div class="ia-layout-options">${Object.keys(names)
       .filter((id) => !pair?.ids.includes(id) && id !== active())
       .map((id) => `<button class="text-btn" data-partner="${id}">${names[id]}</button>`)
       .join('')}</div>
     ${
       pair
         ? `<form><h3>保存当前布局</h3><p>${esc(describe(pair))}</p><div class="ia-row">
       <input required class="field-input" maxlength="60" id="ia-layout-name" aria-label="布局名称" placeholder="布局名称">
       <button type="submit" id="ia-save-layout" class="primary-sm-btn">保存布局</button>
     </div></form>`
         : ''
     }
     <h3>本机常用布局</h3>
     <div id="ia-saved-layouts">${
       current
         .map(
           (item, i) => `<div class="ia-row">
       <button class="text-btn" data-use-layout="${i}"><strong>${esc(item.name)}</strong><small>${esc(describe(item))}</small></button>
       <button class="text-btn" data-remove-layout="${i}" aria-label="删除布局 · ${esc(item.name)}">删除</button>
     </div>`
         )
         .join('') || '<p>此工程还没有保存的布局。</p>'
     }</div>
     <div id="ia-layout-status" role="status"></div>
    </div>`;
      const form = dialog.querySelector('form');
      if (form)
        form.onsubmit = (event) => {
          event.preventDefault();
          const name = $('#ia-layout-name').value.trim();
          if (!name) return $('#ia-layout-name').focus();
          if (current.some((row) => row.name === name) && !confirm('替换本机布局「' + name + '」？')) return;
          const { ids, vertical, ratio, locked } = pair;
          current = [{ name, ids, vertical, ratio, locked }, ...current.filter((r) => r.name !== name)];
          save('已在本机保存「' + name + '」');
          dialog.querySelector('[data-use-layout]').focus();
        };
    }
    function open() {
      current = read();
      render();
      dialog.showModal();
    }
    dialog.onclick = (event) => {
      const b = event.target.closest('button');
      if (!b) return;
      const { partner, useLayout, removeLayout } = b.dataset;
      if (b.id === 'ia-layout-close') return dialog.close();
      if (partner) {
        dialog.close();
        switchTo(partner, { beside: true });
      } else if (useLayout != null) {
        const { ids, vertical, ratio, locked } = current[useLayout];
        dialog.close();
        switchTo(ids.includes(active()) ? active() : ids[0], { layout: { ids, vertical, ratio, locked } });
      } else if (removeLayout != null) {
        if (!confirm('从本机删除布局「' + current[removeLayout].name + '」？')) return;
        current.splice(Number(removeLayout), 1);
        save('已删除布局');
        $('#ia-layout-close').focus();
      }
    };
    return { open, forget };
  };
})();
