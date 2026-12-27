'use strict';
(() => {
  const { $, esc } = K, W = window.KapsuleWorkbench;
  function preview(row) {
    return row.data ? `<img src="${esc(row.data)}" loading="lazy" alt="${esc(row.name)}">` : '<span class="ia-missing">缺图</span>';
  }
  async function load(file) {
    if (!['image/png','image/jpeg','image/webp'].includes(file.type)) throw Error('请选择 PNG、JPEG 或 WebP 图片。');
    const data = await new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    const image = new Image();
    image.src = data;
    try { await image.decode(); } catch { throw Error('无法读取图片，请检查文件。'); }
    return {name:file.name || '图片', data};
  }
  K.showImageLibrary = host => {
    const { body, getState, active, capture, revision, panel, name } = host;
    const content = document.createElement('section');
    content.id = 'ia-media';
    body.append(content);
    let query = '', category = '', offset = 0, last = '', rev;
    const source = () => capture(active(),true);
    function report(error) {
      if (!content.isConnected || !panel.open) return host.toast(error.message);
      const status = $('#ia-media-status');
      status.textContent = error.message;
      status.scrollIntoView({block:'nearest'});
    }
    function show(html) {
      rev = revision();
      content.innerHTML = html + '<p id="ia-media-status" role="alert"></p>';
      body.scrollTop = 0;
      content.querySelector('input,button')?.focus({preventScroll:true});
    }
    // The first mapping edit also saves its default plan. Merely opening the library must not create one.
    function attachPlan(s) {
      if (active() !== 'mapping' || s.controls || !K.ctx?.controls) return s;
      const next = {...s,controls:structuredClone(K.ctx.controls),uiDesign:structuredClone(s.uiDesign)};
      window.UID.attach(next);
      return next;
    }
    function edit(fn, useDefault = false) {
      try {
        if (rev !== revision()) throw Error('工程已变化，请重新打开素材库。');
        const current = getState();
        const {items,levelDesign,controls,uiDesign,workbench} = useDefault ? attachPlan(current) : current;
        const newPlan = useDefault && !current.controls && !!controls;
        const patch = structuredClone({items,levelDesign,controls,uiDesign,workbench});
        for (const k of Object.keys(patch)) if (patch[k] === undefined) delete patch[k];
        patch.workbench ??= {version:1};
        const id = fn(W.pictures({...current,...patch}));
        window.KapsuleProjects.normalize({...current,...patch,snapshots:[]});
        if (!host.editProject(patch)) return;
        if (newPlan) delete K.ui.draft;
        if (id) detail(id);
        else index();
      } catch (error) { report(error); }
    }
    function file(fn) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png,image/jpeg,image/webp';
      const place = content.firstElementChild;
      const owner = getState(), before = revision();
      input.onchange = async () => {
        if (!input.files[0]) return;
        try {
          const image = await load(input.files[0]);
          if (!place.isConnected || owner !== getState() || revision() !== before || !panel.open)
            return host.toast('已离开原位置，图片未修改。');
          edit(model => fn(model,image));
        } catch (error) { report(error); }
      };
      input.click();
    }
    const back = () => '<button id="ia-image-back">← 全部图片</button>';
    function index() {
      const { list } = W.pictures(getState());
      const groups = [...new Set(list.map(r=>r.category).filter(Boolean))];
      if (!groups.includes(category)) category = '';
      const candidates = list.filter(r=>!r.uses.length && !r.protectedBy.length);
      show(`<div class="ia-capsule-head">
        <input class="field-input" type="search" id="ia-image-query" aria-label="搜索图片" placeholder="名称、分类或位置">
        <select class="field-input" id="ia-image-group" aria-label="图片分类"><option value="">全部分类</option>
          ${groups.map(g=>`<option>${esc(g)}</option>`).join('')}</select>
        <button id="ia-image-upload">上传图片</button>
        <button id="ia-image-purge">清理未使用图片</button></div>
        <div class="ia-row"><label><input type="checkbox" id="ia-image-missing"> 只看缺图</label>
          <small id="ia-image-count" role="status"></small></div>
        <div class="ia-pictures"></div><button id="ia-image-more">更多图片</button>`);
      const input = $('#ia-image-query'), select = $('#ia-image-group'), missing = $('#ia-image-missing');
      const results = $('.ia-pictures'), more = $('#ia-image-more');
      input.value = query;
      select.value = category;
      function filter() {
        query = input.value;
        category = select.value;
        const terms = query.trim().toLowerCase().split(/\s+/);
        const rows = list.filter(r=>(!missing.checked || !r.data) && (!category || category === r.category) &&
          terms.every(t=>[r.name,r.category,...r.uses.map(a=>a.label)].join(' ').toLowerCase().includes(t)));
        $('#ia-image-count').textContent = '共 ' + rows.length + ' 张';
        let i = 0;
        function next() {
          const page = rows.slice(i,i+40);
          results.insertAdjacentHTML('beforeend',page.map(r=>`<button data-image="${esc(r.id)}">
            ${preview(r)}<span>${esc(r.name)}</span><small>${esc(r.category || '未分类')} · ${r.uses.length ? r.uses.length + ' 处使用' : '未使用'}${r.protectedBy.length ? ' · 已保留' : ''}</small>
          </button>`).join(''));
          i += page.length;
          more.hidden = i >= rows.length;
        }
        more.onclick = next;
        results.innerHTML = rows.length ? '' : `<p>${list.length ? '没有符合条件的图片。' : '还没有图片。可上传 PNG、JPEG 或 WebP，或在关卡和界面中添加。'}</p>`;
        do { next(); } while (i < rows.length && i < offset);
      }
      input.oninput = select.onchange = missing.onchange = () => { offset=0; filter(); };
      results.onclick = e => {
        const btn = e.target.closest('[data-image]');
        if (!btn) return;
        last = btn.dataset.image;
        offset = results.children.length;
        detail(last);
      };
      $('#ia-image-upload').onclick = () => file((model,image)=>model.add(image));
      $('#ia-image-purge').onclick = () => {
        const protectedCount = list.filter(r=>r.protectedBy.length).length;
        show(`${back()}<h3>可以清理的图片 · ${candidates.length} 张</h3>
          <p>使用中的图片不会清理。${protectedCount ? `模板或历史版本需要的 ${protectedCount} 张图片也会保留。` : ''}</p>
          <ul id="ia-clean-list">${candidates.map(r=>`<li>${esc(r.name)} · ${esc(r.category || '未分类')}</li>`).join('')}</ul>
          <button id="ia-clean-confirm" ${!candidates.length?'disabled':''}>确认清理 ${candidates.length} 张</button>`);
        $('#ia-image-back').onclick = index;
        $('#ia-clean-confirm').onclick = () => edit(model => model.clean(candidates.map(r=>r.id)));
      };
      filter();
      if (last) [...results.children].find(b=>b.dataset.image === last)?.focus();
    }
    function detail(id) {
      const model = W.pictures(getState()), row = model.get(id);
      const slots = W.destinations(attachPlan(getState()), source());
      const categories = new Set(model.list.map(r=>r.category).filter(Boolean));
      show(`${back()}<div class="ia-image-detail">
        <div class="ia-image-preview">${preview(row)}</div>
        <form id="ia-image-form">
          <label>图片名称<input class="field-input" required id="ia-image-name" maxlength="180"></label>
          <label>分类<input class="field-input" id="ia-image-category" list="ia-image-categories" maxlength="80" placeholder="未分类"></label>
          <datalist id="ia-image-categories">${[...categories].map(t=>`<option>${esc(t)}</option>`).join('')}</datalist>
          <button id="ia-image-save">保存名称和分类</button>
        </form></div>
        <div class="ia-row ia-image-actions">${row.data ? Object.entries(slots).map(([action,r])=>
          `<button data-attach="${action}" ${r.locked?'disabled':''}>${esc(r.title)}${r.locked?' · 已锁定':''}</button>`).join('') :
          '<button id="ia-image-fill">补齐缺图</button>'}</div>
        <section class="ia-picture-uses"><div class="ia-row"><h3>使用位置 · ${row.uses.length} 处</h3>
          ${row.uses.length>1 ? '<button data-pic-all>替换全部使用位置…</button>' : ''}</div>
          ${row.uses.map((r,i)=>`<div class="ia-row">
            <button data-pic-visit="${i}">${name(r.target.area)} · ${esc(r.label)}</button>
            <button data-pic-change="${i}" ${r.locked?'disabled':''}>${r.locked?'已锁定':'只换此处'}</button>
          </div>`).join('')}</section>
        ${row.protectedBy.length?`<h3>保留原图用于</h3><ul>${row.protectedBy.map(r=>`<li>${esc(r)}</li>`).join('')}</ul>`:''}`);
      $('#ia-image-back').onclick = index;
      $('#ia-image-name').value = row.name;
      $('#ia-image-category').value = row.category;
      $('#ia-image-form').onsubmit = e => {
        e.preventDefault();
        edit(model=>model.rename(id,$('#ia-image-name').value,$('#ia-image-category').value));
      };
      if (!row.data) $('#ia-image-fill').onclick = () => file((m,image)=>m.fill(id,image.data));
      for (const b of content.querySelectorAll('[data-attach]')) b.onclick = () => {
        const action = b.dataset.attach;
        if (slots[action].shared && !confirm('修改胶囊默认外观会影响所有沿用该外观的位置。继续使用这张图？')) return;
        edit(model=>model.use(id,source(),action),true);
      };
      $('.ia-picture-uses').onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        if ('picVisit' in b.dataset) {
          const address = row.uses[b.dataset.picVisit].target;
          const t = [...K.eachTarget(getState(),address.area)].find(t=>K.addressKey(t)===K.addressKey(address));
          if (!t) return report(Error('位置已不存在'));
          panel.close();
          return host.navigate(t);
        }
        const i = 'picAll' in b.dataset ? 'all' : +b.dataset.picChange;
        if (i === 'all' && row.uses.some(u=>u.locked)) return report(Error('有位置已锁定。请先解锁，或单独选择其他位置。'));
        if (i === 'all' && !confirm(`替换当前设计的 ${row.uses.length} 处图片？模板和历史快照保留原图。`)) return;
        file((m,image)=>m.replace(id,i,image));
      };
    }
    index();
  };
})();
