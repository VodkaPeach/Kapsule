'use strict';
(() => {
  const { $, esc } = K;
  const xyz = p => p && [p.x, p.y, p.z ?? p.zoom].every(Number.isFinite)
    ? { x: p.x, y: p.y, z: p.z ?? p.zoom } : null;
  // Bookmarks can be shared later. Never copy a whole editor scene, query, draft, or local panel setting.
  function choices({ id: area, scene: s }, get) {
    const ref = (kind, id, owner) => id && get({ area, kind, id, owner });
    const pose = id => new Map(s.poses).get(id);
    let object, root, camera;
    if (area === 'graph') {
      const id = s.selectedNodeIds.at(-1);
      object = ref('instances', id) || ref('items', id) || ref('edges', s.selectedEdgeId) || ref('systems', s.selectedSystemId);
      root = get({ area, kind: 'board', id: 'graph' });
      camera = s.viewport;
    } else if (area === 'level') {
      root = ref('floors', s.floorId);
      object = ref('objects', s.selected.at(-1)) || ref('levels', s.levelId);
      if (s.view === 'plane') camera = pose(s.floorId);
    } else if (area === 'behavior') {
      root = ref('machines', s.machineId);
      object = ref('states', s.ids.at(-1)) || ref('transitions', s.lines.at(-1)) ||
        ref('behaviorMarks', s.mark) || ref('behaviorPlans', s.planId);
      camera = pose(s.machineId);
    } else if (area === 'progression') {
      root = ref('growthGraphs', s.graphId);
      object = ref('growthItems', s.selected.at(-1)) || root;
      camera = pose(s.graphId);
    } else if (area === 'cycle') {
      root = ref('loops', s.loop);
      object = ref('phases', s.phase) || ref('flows', s.flow) || root;
      camera = s;
    } else if (area === 'mapping') {
      const r = s.settings;
      root = ref('plans', r.plan);
      object = ref('controls', r.key, r.plan) || ref('scenes', r.scene, r.plan) || root;
      camera = s.poses[s.view];
    } else if (area === 'writing') {
      object = ref('revisions', s.revision, s.id) || ref('usages', s.usage) || ref('entries', s.id);
    } else if (area === 'ui') {
      const sheet = ref('uiPlans', s.sheet);
      root = ref('uiPages', s.page) || sheet;
      const selected = s.selected.at(-1);
      const pageNode = s.page && root?.row.nodes?.find(n => window.UID.pageKey(s.page, n.id) === selected);
      const node = pageNode || (selected && sheet?.nodeAtView(s, selected));
      object = !node ? root : node.pageId ? ref('page', node.id, node.pageId) :
        node.hud ? ref('hud', node.id, s.sheet) : ref('control', node.id, s.plan);
      camera = { x: s.panX, y: s.panY, z: s.zoom };
    } else if (area === 'economy') {
      root = ref('ecModels', s.modelId);
      object = ref(s.sel?.k, s.sel?.id) || root;
      if (s.view === 'flow') camera = s.camera;
    }
    const options = {};
    if (object) options.object = { target: K.address(object), title: object.name };
    if (root && xyz(camera)) {
      const position = xyz(camera);
      if (area === 'mapping') position.view = s.view;
      if (area === 'ui') {
        for (const k of ['game','device','plan','rotated']) if (s[k]) position[k] = s[k];
      }
      options.position = { target: K.address(root), position, title: root.name + ' · 当前位置' };
    }
    return options;
  }
  K.createBookmarks = host => {
    const { body, panel, project, active, capture, name, getState, navigate, toast } = host;
    let marks = [];
    const key = () => 'kapsule.bookmarks.v1.' + project();
    function reset() {
      marks = [];
      try {
        const list = JSON.parse(localStorage.getItem(key()));
        if (Array.isArray(list)) marks = list.filter(m => m?.target && typeof m.name === 'string' && typeof m.id === 'string');
      } catch {}
    }
    function save() {
      try { localStorage.setItem(key(), JSON.stringify(marks)); }
      catch { toast('本机存储不可用，个人书签只在本次打开期间保留'); }
    }

    const shared = () => getState().workbench?.bookmarks || [];
    const combined = () => [...marks, ...shared().map(m => ({ ...m, shared: true }))];
    function publish(bookmarks, local) {
      const workbench = { version: 1, ...getState().workbench, bookmarks };
      try { window.KapsuleWorkbench.validate(workbench); }
      catch (error) { alert(error.message); return false; }
      return host.editProject({ workbench }, local);
    }
    function move(m) {
      const out = !m.shared;
      if (!confirm(out ? `共享「${m.name}」？名称、分组和目标会随完整工程传递。` :
        `将「${m.name}」改为个人书签？之后只保存在本机，已经导出的文件不受影响。`)) return;
      const rows = shared().slice();
      const copy = { ...m, id: K.uid() };
      delete copy.shared;
      const personal = out ? m : copy;
      const position = out ? marks.indexOf(m) : marks.length;
      if (out) rows.push(copy);
      else rows.splice(rows.findIndex(r => r.id === m.id), 1);
      // Subsequent personal edits are independent. An undo must not erase a renamed bookmark.
      function insert() {
        if (!marks.some(r => r.id === personal.id)) marks.splice(position, 0, personal);
        save();
      }
      function remove() {
        marks = marks.filter(r => r !== personal);
        save();
      }
      publish(rows, out ? { undo: insert, redo: remove } : { undo: remove, redo: insert });
      list();
    }
    function change(old, mutate) {
      const rows = old?.shared ? shared().slice() : marks;
      const index = old ? rows.findIndex(r => r.id === old.id) : rows.length;
      if (index === -1) return list();
      mutate(rows, index);
      if (old?.shared) publish(rows);
      else save();
      list();
    }
    function header(title) {
      $('#ia-heading').textContent = title;
      $('#ia-home').hidden = $('#ia-query').hidden = true;
      body.scrollTop = 0;
    }
    function targets(area) {
      const map = new Map();
      const native = [];
      const add = t => map.set(K.addressKey(t), t);
      add({ area: 'graph', kind: 'board', id: 'graph', name: '关系画布', label: '观察位置', path: '' });
      for (const t of K.eachTarget(getState(), area)) {
        add(t);
        if (t.bookmark) native.push({ name: t.name, group: t.label, target: K.address(t), native: true });
      }
      return { get: address => map.get(K.addressKey(address)), native };
    }
    function edit(old, relink = false) {
      header(relink ? '重新关联书签' : old ? '编辑书签' : '添加个人书签');
      const opts = choices(capture(active(), true), targets(active()).get);
      const options = Object.entries(opts);
      const choose = !old || relink;
      if (!options.length && choose) {
        body.innerHTML = '<p class="ia-scope">请先选中设计对象，或打开想要记录的画布。</p><button id="ia-mark-list">查看工程书签</button>';
        $('#ia-mark-list').onclick = list;
        return;
      }
      const groups = [...new Set(combined().map(m => m.group).filter(Boolean))];
      body.innerHTML = `<form id="ia-mark-form">
        ${choose ? `<label>书签目标<select id="ia-mark-type" class="field-input">${options.map(([k,v]) =>
          `<option value="${k}">${k === 'position' ? '记住视角' : '跟随对象'} · ${esc(v.title)}</option>`).join('')}</select></label>` : ''}
        <label>名称<input id="ia-mark-name" class="field-input" maxlength="160" required></label>
        <label>分组<input id="ia-mark-group" class="field-input" list="ia-mark-groups" placeholder="未分组" maxlength="80"></label>
        <datalist id="ia-mark-groups">${groups.map(g => `<option value="${esc(g)}"></option>`).join('')}</datalist>
        <div class="ia-row"><button type="submit" id="ia-mark-save">保存书签</button><button type="button" id="ia-mark-cancel">取消</button></div>
      </form>`;
      const title = $('#ia-mark-name'), group = $('#ia-mark-group'), type = $('#ia-mark-type');
      title.value = (old?.name || options[0][1].title).slice(0, 160);
      group.value = old?.group || '';
      if (type && !old) type.onchange = () => { title.value = opts[type.value].title.slice(0, 160); };
      title.focus();
      title.select();
      $('#ia-mark-cancel').onclick = list;
      $('#ia-mark-form').onsubmit = e => {
        e.preventDefault();
        if (!title.value.trim()) return title.focus();
        const { target, position } = choose ? opts[type.value] : old;
        const record = { id: old?.id || K.uid(), name: title.value.trim(), group: group.value.trim(), target, position };
        if (!position) delete record.position;
        change(old, (rows, i) => { rows[i] = record; });
      };
    }
    function jump(m, t) {
      if (!t) return list();
      panel.close();
      navigate({ ...t, position: m.position });
    }
    function list() {
      header('工程书签');
      const index = targets();
      const all = [...combined(), ...index.native];
      const ordinal = new Map(all.map((m,i)=>[m,i]));
      const groups = new Map();
      for (const m of all) {
        const k = JSON.stringify([!!m.native, m.group]);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(m);
      }
      function groupRows(rows) {
        return `<section><h3>${esc(rows[0].group || '未分组')}</h3>${rows.map((m, i) => {
          const t = index.get(m.target);
          const ctrl = (action, text, disabled = false) => `<button type="button" data-mark="${action}" ${disabled ? 'disabled' : ''}>${text}</button>`;
          return `<div class="ia-row ia-mark" data-bookmark="${ordinal.get(m)}">
            ${ctrl('open', `<span>${esc(m.name)}</span><small>${m.native?'':m.shared?'共享书签 · ':'个人书签 · '}${t ?
              `${name(t.area)} · ${esc(t.name)}${m.position ? ' · 观察位置' : ''}` : '目标已不存在'}</small>`, !t)}
            ${m.native ? '' : `<div class="ia-row">${ctrl('edit', '编辑')}${ctrl('up', '上移', !i || rows[i - 1].shared !== m.shared)}${ctrl('down','下移', i === rows.length - 1 || rows[i + 1].shared !== m.shared)}
              ${m.shared ? ctrl('personal', '改为个人') : ctrl('share', '改为共享')}${!t ? ctrl('link', '重新关联') : ''}${ctrl('remove','移除')}</div>`}
          </div>`;
        }).join('')}</section>`;
      }
      body.innerHTML = `<div class="ia-row"><p class="ia-scope">个人书签留在本机，完整工程包含共享书签。</p>
        <button id="ia-mark-create">添加书签</button></div>` +
        ([...groups.values()].map(groupRows).join('') || '<p class="ia-scope">还没有书签。</p>');
      $('#ia-mark-create').onclick = () => edit();
      for (const el of body.querySelectorAll('[data-bookmark]')) el.onclick = e => {
        const m = all[el.dataset.bookmark];
        const action = e.target.closest('button')?.dataset.mark;
        if (!action) return;
        if (action === 'open') return jump(m, index.get(m.target));
        if (action === 'edit' || action === 'link') return edit(m, action === 'link');

        if (action === 'share' || action === 'personal') return move(m);
        if (action === 'remove') {
          if (!confirm(`移除${m.shared ? '共享' : '个人'}书签「${m.name}」？`)) return;
          return change(m, (rows, i) => rows.splice(i, 1));
        }
        change(m, (rows, i) => {
          const group = rows.filter(r => r.group === m.group);
          const j = rows.indexOf(group[group.indexOf(rows[i]) + (action === 'up' ? -1 : 1)]);
          if (j >= 0) [rows[i], rows[j]] = [rows[j], rows[i]];
        });

      };
    }
    function browse() {
      return `<section id="ia-mark-links" class="ia-row">
        <button id="ia-bookmarks">工程书签</button>${combined().slice(0, 4).map((m,i) =>
          `<button data-quick-bookmark="${i}">${esc(m.name)}</button>`).join('')}
        <button id="ia-mark-new">添加书签</button></section>`;
    }
    panel.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b?.id === 'ia-bookmarks') list();
      else if (b?.id === 'ia-mark-new') edit();
      else if (b?.hasAttribute('data-quick-bookmark')) {
        const m = combined()[b.dataset.quickBookmark];
        if (m) jump(m, targets(m.target.area).get(m.target));
      }
    });
    return { reset, browse, list, all: combined };
  };
})();
