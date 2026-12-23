'use strict';
const K = (() => {
  const $ = s => document.querySelector(s);
  const uid = () => crypto.randomUUID();
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const button = (key, label, value = '', cls = '') =>
    `<button class="text-btn ${cls}" data-do="${key}" data-value="${esc(value)}">${esc(label)}</button>`;
  const options = (choices, value) => choices.map(choice => {
    const [id, text] = Array.isArray(choice) ? choice : [choice, choice];
    return `<option value="${esc(id)}" ${id === value ? 'selected' : ''}>${esc(text)}</option>`;
  }).join('');
  const select = (key, choices, value, label) =>
    `<label>${esc(label)}<select class="field-input" data-change="${key}">${options(choices, value)}</select></label>`;
  const platforms = {keyboard:'键鼠', gamepad:'手柄', touch:'触屏'};
  const plan = (name = '默认方案') => ({ id:uid(), name, scenes:[], bindings:[] });
  const initial = () => ({ plans:[plan()] });
  const ui = {};
  const api = { $, esc, uid, button, select, options, platforms, plan, initial, ui, actions:{}, changes:{} };
  let host;
  function reset() {
    for (const k in ui) delete ui[k];
    Object.assign(ui, {scene:'', model:'Xbox', layer:'scene', key:'', view:'overview', selected:null});
  }
  reset();
  function role(state, item) {
    return state.groups.find(g => g.id === item?.groupId)?.fixedRole;
  }
  function context(state, settings = ui) {
    const controls = state.controls || initial();
    const scheme = controls.plans.find(p => p.id === settings.plan) || controls.plans[0];
    const scene = scheme.scenes.find(s => s.id === settings.scene)?.id || '';
    const items = state.items.filter(i => role(state, i));
    const item = id => state.items.find(i => i.id === id);
    const title = id => {
      const it = item(id);
      if (!it) return '已缺失';
      const same = state.items.filter(i => i.title === it.title);
      return it.title + (same.length > 1 ? ' · ' + (same.indexOf(it) + 1) : '');
    };
    const ctx = { state, controls, scheme, scene, items, item, title, settings };
    ctx.rows = api.resolve(ctx);
    return ctx;
  }
  api.resolve = c => c.scheme.bindings.map(b => ({ ...b.base, id:b.id, platform:b.platform, source:'通用' }));
  api.label = (c, platform, key) => key;
  api.describe = (c, r) => r.targets.map(c.title).join('＋');
  api.position = (c, r) => r.keys.map(k => api.label(c, r.platform, k)).join(' + ');
  function update(fn) {
    host.commit(state => {
      state.controls ||= api.ctx.controls;
      fn(api.ctx);
    });
  }
  function show(view, id, key = '') {
    ui.key = key;
    host.show(view, id);
  }
  function bind(platform, key, id) {
    const c = api.ctx;
    if (!role(c.state,c.item(id)) || !key) return;
    if (c.rows.some(r => r.platform === platform && r.keys.includes(key))) return host.toast('该输入位已绑定');
    update(() => {
      c.scheme.bindings.push({id:uid(), platform, scene:c.scene, base:{keys:[key], targets:[id], trigger:'单击'}, changes:{}});
      ui.key = key;
    });
    show(platform,id,key);
  }
  function render({ state, view, selected, resource }) {
    Object.assign(ui, {view,selected,resource});
    const c = api.ctx = context(state);
    const list = $('#resource-list');
    const detail = $('#resource-detail');
    if (resource === 'capsules') {
      list.insertAdjacentHTML('afterbegin', '<div class="map-row">' + button('create','＋ 动作','action') + button('create','＋ 道具','item') + '</div>');
      list.querySelectorAll('[data-capsule]').forEach(b => {
        b.draggable = true;
        const it = c.item(b.dataset.capsule);
        b.lastChild.textContent = c.title(it.id);
        b.insertAdjacentHTML('beforeend','<small>' + (it.placed ? '画布' : '池内') + '</small>');
      });
    }
    const related = c.rows.filter(r => ui.key ? r.platform === view && r.keys.includes(ui.key) : r.targets.includes(selected));
    if (selected) detail.insertAdjacentHTML('beforeend', '<div class="map-row">' + button('locate','定位关系画布') + button('rename','改名') + '</div>');
    if (ui.key) {
      detail.insertAdjacentHTML('beforeend', '<section><h3>' + esc(api.label(c,view,ui.key)) + '</h3>' +
        select('target', [['','选择动作或道具…'],...c.items.map(i=>[i.id,c.title(i.id)])], selected, '绑定目标') +
        button('bind','绑定到此处','','primary-sm-btn') + button('clearKey','取消选择') + '</section>');
    }
    detail.insertAdjacentHTML('beforeend', related.map(r => api.card(c,r)).join(''));
    $('#map-bar').innerHTML = api.toolbar(c);
    for (const device of document.querySelectorAll('#device-drawing .device')) {
      const platform = device.dataset.layout;
      const svg = device.querySelector('svg');
      if (api.devices[platform]) svg.outerHTML = api.devices[platform](c);
      device.querySelectorAll('[data-key]').forEach(el => {
        const k = el.dataset.key;
        const rows = c.rows.filter(r => r.platform === platform && r.keys.includes(k));
        el.classList.toggle('bound', !!rows.length);
        el.classList.toggle('highlight', (ui.key === k && view === platform) || rows.some(r=>r.targets.includes(selected)));
        const tip = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        tip.textContent = [api.label(c,platform,k), ...rows.map(r => api.describe(c,r))].join('\n');
        el.append(tip);
      });
    }
    for (const fn of api.panels) fn(c);
  }
  api.devices = {};
  api.panels = [];
  api.toolbar = c => '<strong>' + esc(c.scheme.name) + '</strong> · 通用　' + esc(ui.model);
  api.card = (c,r) => `<section class="binding" data-row="${r.id}"><small>${platforms[r.platform]} · ${esc(r.source)}</small>
    <h3>${esc(api.position(c,r))}　${esc(api.describe(c,r))}</h3>
    ${button('jump','定位',r.id)} ${button('remove','解除',r.id,'danger')}</section>`;
  Object.assign(api.actions, {
    create(fixedRole) {
      const group = api.ctx.state.groups.find(g => g.fixedRole === fixedRole);
      const title = prompt('新建' + group.name)?.trim();
      if (!title) return;
      const id = uid();
      update(c => c.state.items.push({ id, title, groupId:group.id, placed:false, attrs:[], tags:[], x:0, y:0, summary:'', notes:'' }));
      show(ui.view,id,ui.key);
    },
    rename() {
      const it = api.ctx.item(ui.selected);
      const title = prompt('胶囊名称',it.title)?.trim();
      if (title && title !== it.title) update(() => { it.title = title; });
    },
    locate() { host.locate(ui.selected); },
    clearKey() { show(ui.view,ui.selected); },
    jump(id) {
      const r = api.ctx.rows.find(row => row.id === id);
      show(r.platform,r.targets[0],r.keys[0]);
    },
    bind() { api.bind(ui.view,ui.key,$('[data-change=target]').value); },
    remove(id) { update(c => { c.scheme.bindings = c.scheme.bindings.filter(r=>r.id!==id); }); }
  });
  function init(callbacks) {
    host = callbacks;
    const area = $('#mapping-area');
    area.addEventListener('click', e => {
      const btn = e.target.closest('[data-do]');
      const key = e.target.closest('[data-key]');
      if (btn) {
        e.stopPropagation();
        api.actions[btn.dataset.do](btn.dataset.value,btn,e);
      } else if (key) {
        e.stopPropagation();
        const view = key.closest('[data-layout]').dataset.layout;
        show(view,ui.selected,key.dataset.key);
        host.reveal('right');
      } else if (e.target.closest('[data-capsule],[data-layout]')) ui.key = '';
    },true);
    area.addEventListener('change',e => {
      const action = e.target.dataset.change;
      if (action && api.changes[action]) api.changes[action](e.target.value,e.target);
    });
    area.ondragstart = e => {
      const el = e.target.closest('[data-capsule]');
      if (el) e.dataTransfer.setData('application/x-kapsule',el.dataset.capsule);
    };
    area.ondragover = e => { if (e.target.closest('[data-layout]')) e.preventDefault(); };
    area.ondrop = e => {
      const el = e.target.closest('[data-key]');
      if (!el) return;
      e.preventDefault();
      api.bind(el.closest('[data-layout]').dataset.layout,el.dataset.key,e.dataTransfer.getData('application/x-kapsule'));
    };
  }
  return Object.assign(api, { init, reset, render, context, role, show, bind, update, redraw:()=>host.draw(), toast:m=>host.toast(m) });
})();
