'use strict';
const K = (() => {
  const $ = (s) => document.querySelector(s);
  const uid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  const esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const button = (key, label, value = '', cls = '') =>
    `<button class="text-btn ${cls}" data-do="${key}" data-value="${esc(value)}">${esc(label)}</button>`;
  const options = (choices, value) =>
    choices
      .map((choice) => {
        const [id, text] = Array.isArray(choice) ? choice : [choice, choice];
        return `<option value="${esc(id)}" ${id === value ? 'selected' : ''}>${esc(text)}</option>`;
      })
      .join('');
  const select = (key, choices, value, label) =>
    `<label>${esc(label)}<select class="field-input" data-change="${key}">${options(choices, value)}</select></label>`;
  const platforms = { keyboard: '键鼠', gamepad: '手柄', touch: '触屏' };
  const plan = (name = '默认方案') => ({ id: uid(), name, scenes: [], bindings: [] });
  const initial = () => ({ plans: [plan()] });
  const ui = {};
  const api = {
    $,
    esc,
    uid,
    button,
    select,
    options,
    platforms,
    plan,
    initial,
    ui,
    actions: {},
    changes: {}
  };
  let host;
  function reset() {
    for (const k in ui) delete ui[k];
    Object.assign(ui, {
      scene: '',
      model: 'Xbox',
      layer: 'scene',
      key: '',
      view: 'overview',
      selected: null
    });
  }
  reset();
  function role(state, item) {
    return state.groups.find((g) => g.id === item?.groupId)?.fixedRole;
  }
  function context(state, settings = ui) {
    const controls = state.controls || (settings.draft ??= initial());
    const scheme = controls.plans.find((p) => p.id === settings.plan) || controls.plans[0];
    const scene = scheme.scenes.find((s) => s.id === settings.scene)?.id || '';
    const items = state.items.filter((i) => role(state, i));
    const item = (id) => state.items.find((i) => i.id === id);
    const title = (id) => {
      const it = item(id);
      if (!it) return '已缺失';
      const same = state.items.filter((i) => i.title === it.title);
      return it.title + (same.length > 1 ? ' · ' + (same.indexOf(it) + 1) : '');
    };
    const ctx = { state, controls, scheme, scene, items, item, title, settings };
    ctx.layout = layoutContext(ctx);
    ctx.rows = api.resolve(ctx);
    return ctx;
  }

  function layoutContext(c) {
    const U = window.UID, { state, controls, scheme, scene, settings } = c;
    const game = U.forLocal(state, scheme.id, scene)?.id || (!scene && settings.game);
    const opts = { ...settings, plan: scheme.id, game };
    const layout = U.context(state.controls ? state : { ...state, controls }, opts);
    if (!layout.sheet && !layout.owner) layout.owner = scheme;
    return layout;
  }
  api.layoutContext = layoutContext;
  api.label = (c, platform, key) => key;
  api.describe = (c, r) => r.targets.map(c.title).join('＋');
  api.position = (c, r) => r.keys.map((k) => api.label(c, r.platform, k)).join(' + ');
  function update(fn) {
    host.commit((state) => {
      state.controls ||= api.ctx.controls;
      delete ui.draft;
      window.UID.attach(state);
      api.ctx.layout = layoutContext(api.ctx);
      fn(api.ctx);
      window.UID.attach(state);
    });
  }
  function show(view, id, key = '') {
    ui.key = key;
    host.show(view, id);
  }
  // Keep a pending form outside the document model until the user accepts it.
  function form(title, body, accept, choices = [['ok', '确定']]) {
    const d = document.createElement('dialog');
    d.className = 'map-dialog';
    d.innerHTML = `<form><header class="modal-header"><h2 class="panel-title">${esc(title)}</h2></header>
      <div class="modal-body">${body}</div><footer class="modal-footer"><span role="alert"></span>
      <button class="text-btn" type="button" data-cancel>取消</button>
      ${choices.map(([v, t]) => `<button type="submit" class="primary-sm-btn" value="${esc(v)}">${esc(t)}</button>`).join('')}</footer></form>`;
    document.body.append(d);
    const f = d.querySelector('form');
    d.querySelector('[data-cancel]').onclick = () => d.close();
    f.onsubmit = (e) => {
      e.preventDefault();
      const data = new FormData(f);
      const error = accept(Object.fromEntries(data), e.submitter?.value || choices[0][0], data);
      if (typeof error === 'string') d.querySelector('[role=alert]').textContent = error;
      else d.close();
    };
    d.onclose = () => d.remove();
    d.showModal();
    return f;
  }
  const variants = (b) => [b.base, ...Object.values(b.changes).filter(Boolean)];
  function beforeChange(state, ids, nextGroup, history, references = []) {
    const deleting = nextGroup === undefined;
    const next = state.groups.find((g) => g.id === nextGroup)?.fixedRole;
    const removed = new Set(ids);
    const changed = new Set(
      state.items
        .filter((i) => removed.has(i.id) && role(state, i) && role(state, i) !== next)
        .map((i) => i.id)
    );
    const target = [],
      conditions = [],
      combos = [],
      detach = new Set();
    const lost = new Set(
      state.items.filter((i) => removed.has(i.id) && (deleting || !next)).map((i) => i.id)
    );
    const affected = (group) => group.ids.some((id) => lost.has(id));
    for (const p of state.controls?.plans || []) {
      const c = context(state, { plan: p.id });
      for (const g of (p.combos || []).filter(affected)) combos.push(p.name + ' / ' + g.name);
      for (const b of p.bindings) {
        for (const [scope, v] of [['', b.base], ...Object.entries(b.changes)]) {
          if (!v) continue;
          const [scene, model] = scope.split('|');
          const name = p.scenes.find((s) => s.id === (scene || b.scene))?.name || '通用';
          const line = [
            p.name,
            name,
            model,
            platforms[b.platform],
            v.keys.join(' + '),
            v.targets.map(c.title).join('＋')
          ]
            .filter(Boolean)
            .join(' / ');
          if (v.targets.some((id) => changed.has(id))) {
            target.push(line);
            detach.add(b);
          }
          if (deleting && v.refs?.some((id) => removed.has(id))) {
            conditions.push(
              line +
                ' ← ' +
                v.refs
                  .filter((id) => removed.has(id))
                  .map(c.title)
                  .join('、')
            );
            detach.add(b);
          }
        }
      }
    }
    const impact = [];
    if (deleting) {
      const nodes = new Set(state.instances.filter((n) => removed.has(n.capsuleId)).map((n) => n.id));
      const edges = state.edges.filter((e) => nodes.has(e.from) || nodes.has(e.to));
      const systems = state.systems.filter((s) => s.nodeIds.some((id) => nodes.has(id)));
      impact.push(
        '彻底删除 ' +
          removed.size +
          ' 枚胶囊及全部 ' +
          nodes.size +
          ' 个实例、' +
          edges.length +
          ' 条关系、' +
          detach.size +
          ' 条映射？'
      );
      for (const item of state.items.filter((i) => removed.has(i.id))) {
        const count = state.instances.filter((n) => n.capsuleId === item.id).length;
        impact.push('「' + item.title + '」×' + count);
      }
      if (systems.length) impact.push('涉及系统：' + systems.map((s) => s.name).join('、'));
    }
    const settings = [];
    for (const id of lost) {
      const name = state.items.find((i) => i.id === id)?.title;
      if (state.controls?.colors?.[id]) settings.push(name + ' / 映射颜色');
      for (const p of state.controls?.plans || []) {
        const parts = [];
        if (p.requirements?.[id] != null) parts.push('映射要求');
        if (p.frequency?.[id] != null) parts.push('预期使用频率');
        if (p.order?.includes(id)) parts.push('排序');
        if (parts.length) settings.push(p.name + ' / ' + name + ' / ' + parts.join('、'));
      }
    }
    if (detach.size || combos.length || settings.length) {
      impact.push('将移除以下项目' + (detach.size ? '，映射会连同覆盖一起移除' : '') + '。');
      for (const [label, entries] of [
        ['映射目标', target],
        ['条件引用', conditions],
        ['操作组合', combos],
        ['相关配置', settings]
      ]) {
        if (entries.length) impact.push(label, ...entries);
      }
    }
    if (references.length) impact.push('解除以下引用', ...references);
    if (impact.length && !confirm(impact.join('\n') + '\n确认继续？')) return false;
    history();
    for (const p of state.controls?.plans || []) {
      p.bindings = p.bindings.filter((b) => !detach.has(b));
      for (const id of lost) {
        delete p.requirements?.[id];
        delete p.frequency?.[id];
        delete state.controls.colors?.[id];
      }
      if (p.order) p.order = p.order.filter((id) => !lost.has(id));
      if (p.combos) p.combos = p.combos.filter((g) => !affected(g));
    }
    return true;
  }
  function copyBindings(state, ids) {
    if (!$('#copy-bindings').checked) return;
    const swap = (id) => ids.get(id) || id;
    for (const p of state.controls?.plans || []) {
      for (const b of p.bindings.slice()) {
        if (!variants(b).some((v) => v.targets.some((id) => ids.has(id)))) continue;
        const copy = structuredClone(b);
        copy.id = uid();
        for (const v of variants(copy)) {
          v.targets = v.targets.map(swap);
          if (v.refs) v.refs = v.refs.map(swap);
        }
        p.bindings.push(copy);
      }
    }
  }
  api.erase = (c, rows) => {
    c.scheme.bindings = c.scheme.bindings.filter((b) => !rows.some((r) => r.id === b.id));
  };
  function bind(platform, key, id, second) {
    const c = api.ctx;
    const primary = role(c.state, c.item(id));
    if (!primary || !key) return host.toast('请先选择绑定目标');
    const targets = [id];
    if (second) {
      const other = role(c.state, c.item(second));
      if (!other || other === primary) return host.toast('搭配需要一枚动作和一枚道具');
      primary === 'action' ? targets.push(second) : targets.unshift(second);
    }
    const existing = c.rows.filter((r) => r.platform === platform && r.keys.includes(key));
    const commit = (_, mode) => {
      if (mode === 'replace' && !api.allowErase(c, existing)) return '已保留原记录';
      update(() => {
        if (mode === 'replace') api.erase(c, existing);
        const model = platform === 'gamepad' && ui.layer === 'model' ? ui.model : '';
        c.scheme.bindings.push({
          id: uid(),
          platform,
          scene: c.scene,
          model,
          base: { keys: [key], targets, trigger: '单击' },
          changes: {}
        });
        ui.key = key;
      });
      show(platform, id, key);
    };
    if (existing.length) {
      form(
        api.label(c, platform, key) + ' 已有映射',
        '<p>已绑定「' +
          esc(existing.map((r) => api.describe(c, r)).join('」「')) +
          '」。追加会保留原映射，替换会移除上述映射。</p><p>新增「' +
          esc(targets.map(c.title).join('＋')) +
          '」</p>',
        commit,
        [
          ['append', '追加'],
          ['replace', '替换全部']
        ]
      );
    } else commit();
  }
  Object.assign(api, { beforeChange, copyBindings, variants, form, allowErase: () => true });
  function render({ state, view, selected, resource }) {
    Object.assign(ui, { view, selected, resource, editing: true });
    const c = (api.ctx = context(state));
    ui.plan = c.scheme.id;
    ui.scene = c.scene;
    if (view === 'touch' && ui.key && !api.touch.owner(c, ui.key)) ui.key = '';
    if (view !== 'touch') ui.multi = [];
    const list = $('#resource-list');
    const detail = $('#resource-detail');
    if (resource === 'capsules') {
      list.insertAdjacentHTML(
        'afterbegin',
        '<div class="map-row">' +
          button('create', '＋ 动作', 'action') +
          button('create', '＋ 道具', 'item') +
          '</div>'
      );
      list.insertAdjacentHTML(
        'afterbegin',
        '<input id="mapping-search" class="field-input" type="search" placeholder="搜索名称或标签" aria-label="搜索映射胶囊">'
      );
      const search = $('#mapping-search');
      search.value = ui.search || '';
      const noMatches = document.createElement('p');
      noMatches.className = 'section-note';
      noMatches.textContent = '没有匹配的胶囊。试试其他名称或标签。';
      list.append(noMatches);
      const filter = () => {
        ui.search = search.value;
        for (const b of list.querySelectorAll('[data-capsule]')) {
          const item = c.item(b.dataset.capsule);
          b.hidden = !search.value
            .trim()
            .toLowerCase()
            .split(/\s+/)
            .every((word) =>
              [item.title, ...item.tags.map((tag) => '#' + tag)].join(' ').toLowerCase().includes(word)
            );
        }
        noMatches.hidden = !c.items.length || !!list.querySelector('[data-capsule]:not([hidden])');
      };
      search.oninput = filter;
      filter();
      const placed = new Set(c.state.instances.map((n) => n.capsuleId));
      list.querySelectorAll('[data-capsule]').forEach((b) => {
        b.draggable = true;
        const it = c.item(b.dataset.capsule);
        b.querySelector('.capsule-name').textContent = c.title(it.id);
        b.insertAdjacentHTML('beforeend', '<small>' + (placed.has(it.id) ? '画布' : '库中') + '</small>');
      });
    }
    const related = c.rows.filter((r) =>
      ui.key
        ? r.platform === view && r.keys.some((k) => k === ui.key || api.physical(view, k) === ui.key)
        : r.targets.includes(selected)
    );
    if (selected)
      detail.insertAdjacentHTML(
        'beforeend',
        '<div class="map-row">' +
          button(
            'locate',
            c.state.instances.some((n) => n.capsuleId === selected) ? '定位到画布' : '定位到胶囊库'
          ) +
          button('rename', '改名') +
          '</div>'
      );
    detail.insertAdjacentHTML('beforeend', related.map((r) => api.card(c, r)).join(''));
    if (ui.key && !api.touch.owner(c, ui.key)?.hud) {
      detail.insertAdjacentHTML(
        'beforeend',
        '<section><h3>' +
          '绑定到 ' +
          esc(api.label(c, view, ui.key)) +
          '</h3>' +
          select(
            'target',
            [['', '选择动作或道具…'], ...c.items.map((i) => [i.id, c.title(i.id)])],
            selected,
            '绑定目标'
          ) +
          select('partner', [['', '无'], ...c.items.map((i) => [i.id, c.title(i.id)])], '', '搭配（可选）') +
          button('bind', '绑定', '', 'primary-sm-btn') +
          button('clearKey', '取消选择') +
          '</section>'
      );
    }
    $('#map-bar').innerHTML = api.toolbar(c);
    for (const device of document.querySelectorAll('#device-drawing .device')) {
      const platform = device.dataset.layout;
      const svg = device.querySelector('svg');
      if (api.devices[platform]) svg.outerHTML = api.devices[platform](c);
      device.querySelectorAll('[data-key]').forEach((el) => {
        const k = el.dataset.key;
        const rows = c.rows.filter(
          (r) => r.platform === platform && r.keys.some((part) => api.physical(platform, part) === k)
        );
        el.classList.toggle('bound', !!rows.length);
        el.classList.toggle(
          'highlight',
          (api.physical(view, ui.key) === k && view === platform) ||
            rows.some((r) => r.targets.includes(selected))
        );
        const tip = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        tip.textContent = [api.label(c, platform, k), ...rows.map((r) => api.describe(c, r))].join('\n');
        el.append(tip);
      });
    }
    for (const fn of api.panels) fn(c);
  }
  api.devices = {};
  api.panels = [];
  Object.assign(api.actions, {
    create(fixedRole) {
      const group = api.ctx.state.groups.find((g) => g.fixedRole === fixedRole);
      const title = prompt('新建' + group.name)?.trim();
      if (!title) return;
      const id = uid();
      ui.search = '';
      update((c) =>
        c.state.items.push({
          id,
          title,
          groupId: group.id,
          attrs: [],
          tags: [],
          summary: '',
          notes: ''
        })
      );
      show(ui.view, id, ui.key);
    },
    rename() {
      const it = api.ctx.item(ui.selected);
      const title = prompt('胶囊名称', it.title)?.trim();
      if (title && title !== it.title)
        update(() => {
          it.title = title;
        });
    },
    locate() {
      host.locate(ui.selected);
    },
    clearKey() {
      show(ui.view, ui.selected);
    },
    jump(id) {
      const r = api.ctx.rows.find((row) => row.id === id);
      show(r.platform, r.targets[0], r.keys[0]);
    },
    bind() {
      api.bind(ui.view, ui.key, $('[data-change=target]').value, $('[data-change=partner]').value);
    },
    remove(id) {
      const rows = api.ctx.rows.filter((r) => r.id === id);
      if (api.allowErase(api.ctx, rows)) update((c) => api.erase(c, rows));
    }
  });
  function init(callbacks) {
    host = callbacks;
    api.reveal = host.reveal;
    const area = $('#mapping-area');
    area.addEventListener(
      'click',
      (e) => {
        if (e.target.closest('[data-screen]') && api.touchClick(e)) {
          e.stopPropagation();
          return;
        }
        const btn = e.target.closest('[data-do]');
        const key = e.target.closest('[data-key]');
        if (btn) {
          e.stopPropagation();
          api.actions[btn.dataset.do](btn.dataset.value, btn, e);
        } else if (key) {
          e.stopPropagation();
          const view = key.closest('[data-layout]').dataset.layout;
          const bound = api.ctx.rows.find(
            (r) => r.platform === view && r.keys.some((k) => api.physical(view, k) === key.dataset.key)
          );
          show(view, ui.selected || bound?.targets[0], key.dataset.key);
          host.reveal('right');
        } else if (e.target.closest('[data-capsule],[data-layout]')) ui.key = '';
      },
      true
    );
    area.addEventListener('change', (e) => {
      const action = e.target.dataset.change;
      if (action && api.changes[action]) api.changes[action](e.target.value, e.target);
    });
    area.ondragstart = (e) => {
      const el = e.target.closest('[data-capsule]');
      if (el) e.dataTransfer.setData('application/x-kapsule', el.dataset.capsule);
    };
    area.ondragover = (e) => {
      if (e.target.closest('[data-layout]')) e.preventDefault();
    };
    area.ondrop = (e) => {
      const el = e.target.closest('[data-key]');
      if (!el) return;
      e.preventDefault();
      api.bind(
        el.closest('[data-layout]').dataset.layout,
        el.dataset.key,
        e.dataTransfer.getData('application/x-kapsule')
      );
    };
  }
  return Object.assign(api, {
    init,
    reset,
    render,
    context,
    role,
    show,
    bind,
    update,
    redraw: () => host.draw(),
    toast: (m) => host.toast(m)
  });
})();
