'use strict';
(() => {
  const { ui, esc, uid, button, choice, update, redraw, touch: T } = K;
  const samples = [
    ['第三人称动作', '移动 闪避 攻击 跳跃', 'W 左Shift 鼠标左键 Space', 'LS B X A'],
    ['第一人称射击', '移动 射击 瞄准 换弹', 'W 鼠标左键 鼠标右键 R', 'LS RT LT X'],
    ['俯视角动作', '移动 施法 翻滚 拾取', '鼠标右键 Q Space E', 'LS X B A'],
    ['横版平台跳跃', '左移 右移 跳跃 冲刺', 'A D Space 左Shift', '十字键·左 十字键·右 A RT'],
    ['双摇杆射击', '移动 瞄准 射击', 'W 自由移动 鼠标左键', 'LS RS RT'],
    ['即时战略', '选择 下令 编队 缩放', '鼠标左键 鼠标右键 1 滚轮上', 'A B LB RT'],
    ['移动端技能战斗', '移动 普攻 技能一 技能二 爆发', 'W J Q E R', 'LS X LB RB Y'],
    ['移动端单手', '滑动移动 交互 释放技能', '自由移动 E Q', 'LS A B']
  ];
  function builtin([name, titles, keyboard, gamepad], i) {
    const p = K.plan(name),
      items = [];
    p.nodes = [];
    if (i === 7) p.screen = { ...T.base, w: 450, h: 975 };
    titles.split(' ').forEach((title, j) => {
      const id = uid();
      items.push({ id, title, role: 'action', tags: [], attrs: [], summary: '', notes: '' });
      const stick = (j === 0 && ![3, 5].includes(i)) || (i === 4 && j === 1);
      const n = T.create(
        stick ? '固定摇杆' : i === 6 && j === 4 ? '技能轮盘' : '圆形',
        i === 7 ? 225 + (j - 1) * 105 : j ? 880 - ((j - 1) % 3) * 106 : 130,
        i === 7 ? 820 : j >= 4 ? 210 : 330
      );
      n.ref = p.screen || T.base;
      n.label = title;
      p.nodes.push(n);
      const keys = [keyboard.split(' ')[j], gamepad.split(' ')[j], n.id];
      K.ports.forEach((platform, index) =>
        p.bindings.push({
          platform,
          id: uid(),
          scene: '',
          changes: {},
          base: { targets: [id], keys: [keys[index]], trigger: '单击' }
        })
      );
    });
    return { id: 'builtin' + i, name, items, scheme: p, media: {}, version: 1, kind: '控制方案' };
  }
  const builtinList = samples.map(builtin);
  let local = [],
    db;
  async function library(action, item, quiet = false) {
    if (!db)
      db = await new Promise((resolve, reject) => {
        const open = indexedDB.open('KapsuleTemplates', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('templates', { keyPath: 'id' });
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
    local = await new Promise((resolve, reject) => {
      const tx = db.transaction('templates', action ? 'readwrite' : 'readonly');
      const store = tx.objectStore('templates');
      if (action) store[action](item);
      const all = store.getAll();
      tx.oncomplete = () => resolve(all.result);
      tx.onabort = () => reject(tx.error);
    });
    if (!quiet && ui.resource === 'templates') redraw();
    return local;
  }
  const save = (item) => library('put', item).catch(() => K.toast('模板未能写入本地库'));
  const types = ['控制方案', '键鼠', '手柄', '触屏布局', '控件组合', '胶囊组', '操作组合'];
  function template(name, kind, layout, group, combo) {
    const c = K.ctx,
      p = structuredClone(c.scheme);
    const idx = types.indexOf(kind);
    const refs = new Set();
    if (idx > 0) {
      const platform = K.ports[idx - 1] || 'touch';
      if (idx !== 6) delete p.combos;
      else {
        p.combos = (p.combos || []).filter((v) => v.id === combo);
        if (!p.combos.length) throw Error('请先保存操作组合');
      }
      if (idx === 5) for (const n of c.items.filter((n) => n.groupId === group)) refs.add(n.id);
      if (idx === 4) {
        const selected = T.selected(c);
        if (!selected.length) throw Error('请先在触屏视图选择控件');
        p.nodes = selected.map((n) => structuredClone(n));
        delete p.backgrounds;
      } else if (idx !== 3) {
        delete p.nodes;
        delete p.screen;
        delete p.backgrounds;
      }
      const allowed = (p.nodes || []).flatMap(T.keys);
      p.bindings = p.bindings.filter(
        (b) =>
          idx < 5 &&
          b.platform === platform &&
          (idx !== 4 || K.variants(b).every((v) => v.keys.every((k) => allowed.includes(k))))
      );
      for (const k of ['requirements', 'frequency', 'order']) delete p[k];
      if (idx > 4) {
        delete p.labels;
        delete p.extras;
        delete p.fingers;
      }
    }
    if (layout) {
      p.bindings = [];
      p.combos = [];
      delete p.frequency;
      delete p.requirements;
      delete p.order;
      refs.clear();
    }
    const contents = new Set((p.nodes || []).map(n=>n.id));
    for (const n of p.nodes || []) {
      window.UID.portableNode(n);
      if (layout) delete n.capsuleId;
      else if (n.capsuleId) refs.add(n.capsuleId);
      if (n.parentId && !contents.has(n.parentId)) {
        delete n.parentId;
        delete n.parentRef;
        n.relative = 'safe';
      }
    }
    for (const b of p.bindings)
      for (const v of K.variants(b)) for (const id of [...v.targets, ...(v.refs || [])]) refs.add(id);
    for (const g of p.combos || []) for (const id of g.ids) refs.add(id);
    if (!layout && idx === 0) for (const n of c.items) refs.add(n.id);
    const items = c.state.items
      .filter((n) => refs.has(n.id))
      .map((n) => ({ ...structuredClone(n), role: K.role(c.state, n) || 'mechanism', placed: false }));
    const media = {};
    for (const id of [
      ...(p.nodes || []).map((n) => n.icon),
      ...Object.values(p.backgrounds || {}).map((b) => b.id)
    ].filter(Boolean))
      media[id] = c.controls.media[id];
    return {
      id: uid(),
      version: 1,
      name,
      kind,
      items,
      scheme: p,
      media,
      colors: Object.fromEntries(
        items.filter((n) => c.controls.colors?.[n.id]).map((n) => [n.id, c.controls.colors[n.id]])
      )
    };
  }
  function validate(template) {
    const { version, scheme, items, media } = template;
    if (version !== 1 || !Array.isArray(items) || !types.includes(template.kind)) throw Error('模板格式无效');
    const ids = new Set(items.map((n) => n.id));
    const mock = {
      version: 3,
      meta: { title: template.name },
      viewport: { x: 0, y: 0, zoom: 1 },
      groups: [],
      edges: [],
      systems: [],
      items: items.map((n) => ({ ...n, placed: false, groupId: null })),
      relationTypes: [{ id: 'r', name: '关系', color: '#2563eb' }],
      controls: { plans: [scheme], media, colors: template.colors }
    };
    window.KapsuleProjects.normalize(mock);
    for (const b of scheme.bindings)
      for (const v of K.variants(b)) {
        if ([...v.targets, ...(v.refs || [])].some((id) => !ids.has(id))) throw Error('模板缺失胶囊');
      }
    return template;
  }
  const find = (id) => [...builtinList, ...local].find((t) => t.id === id);
  function applyTemplate(template) {
    const c = K.ctx;
    const { items, kind } = template;
    const matches = (n) => c.state.items.filter((it) => (K.role(c.state, it) || 'mechanism') === n.role);
    const rows = items.map((n, i) => {
      const candidates = matches(n),
        same = candidates.filter((v) => v.title === n.title);
      return choice(
        'match' + i,
        n.title + ' · ' + (i + 1) + '（同名 ' + same.length + '）',
        [['', '新建胶囊'], ...candidates.map((v) => [v.id, '复用 ' + c.title(v.id)])],
        same.length === 1 ? same[0].id : ''
      );
    });
    K.form(
      '应用 · ' + template.name,
      '<p>' +
        esc(kind) +
        ' · ' +
        items.length +
        ' 枚胶囊 · ' +
        template.scheme.bindings.length +
        ' 条映射。将创建独立方案，复用项保留原内容。</p>' +
        choice('mode', '内容', ['带内容', '仅布局']) +
        rows.join(''),
      (d) => {
        const layout = d.mode === '仅布局',
          map = new Map(),
          p = structuredClone(template.scheme);
        if (layout && ['胶囊组', '操作组合'].includes(kind)) return '这个模板没有设备布局，请选择带内容';
        const additions = [];
        if (!layout)
          items.forEach((n, i) => {
            const id = d['match' + i] || uid();
            map.set(n.id, id);
            if (!d['match' + i]) {
              const { role, placed, x, y, ...copy } = structuredClone(n);
              additions.push({
                ...copy,
                id,
                groupId: c.state.groups.find((g) => g.fixedRole === role)?.id || null
              });
            }
          });
        if (new Set(map.values()).size !== map.size) return '请为每个来源指定独立目标，避免合并同名胶囊';
        const swap = (id) => map.get(id);
        if (layout) {
          p.bindings = [];
          p.combos = [];
          delete p.order;
          delete p.frequency;
          delete p.requirements;
        }
        for (const b of p.bindings)
          for (const v of K.variants(b)) {
            v.targets = v.targets.map(swap);
            if (v.refs) v.refs = v.refs.map(swap);
          }
        for (const g of p.combos || []) g.ids = g.ids.map(swap);
        for (const key of ['requirements', 'frequency'])
          if (p[key])
            p[key] = Object.fromEntries(
              Object.entries(p[key])
                .filter(([id]) => map.has(id))
                .map(([id, v]) => [swap(id), v])
            );
        if (p.order) p.order = p.order.map(swap).filter(Boolean);
        p.id = uid();
        p.name = template.name;
        const assets = new Map(Object.keys(template.media || {}).map((id) => [id, uid()]));
        for (const n of p.nodes || []) {
          if (n.icon) n.icon = assets.get(n.icon);
          if (layout) delete n.capsuleId;
          else if (n.capsuleId) n.capsuleId = swap(n.capsuleId);
        }
        for (const b of Object.values(p.backgrounds || {})) b.id = assets.get(b.id);
        update(() => {
          c.state.items.push(...additions);
          for (const [old, id] of assets) (c.controls.media ??= {})[id] = template.media[old];
          for (const [old, id] of map)
            if (template.colors?.[old] && additions.some((n) => n.id === id))
              (c.controls.colors ??= {})[id] = template.colors[old];
          c.controls.plans.push(p);
          Object.assign(ui, { plan: p.id, sheet:'', game:'', scene: '', key: '', multi: [], editScope:'base', deviceOverride:false });
        });
        K.show('overview', null);
      }
    );
  }
  K.actions.saveTemplate = () => {
    const c = K.ctx;
    K.form(
      '保存到跨工程模板库',
      K.field('name', '模板名', c.scheme.name) +
        choice('kind', '来源', types) +
        choice('content', '内容', ['带内容', '仅布局']) +
        choice(
          'group',
          '胶囊组来源',
          c.state.groups.filter((g) => g.fixedRole).map((g) => [g.id, g.name])
        ) +
        choice(
          'combo',
          '操作组合来源',
          (c.scheme.combos || []).map((g) => [g.id, g.name])
        ),
      (d) => {
        if (!d.name.trim()) return '请填写模板名';
        if (d.content === '仅布局' && types.indexOf(d.kind) > 4) return '请选择包含设备布局的来源';
        try {
          save(validate(template(d.name.trim(), d.kind, d.content === '仅布局', d.group, d.combo)));
        } catch (e) {
          return e.message;
        }
      }
    );
  };
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.json';
  file.id = 'template-file';
  file.hidden = true;
  document.body.append(file);
  file.onchange = async () => {
    if (!file.files.length) return;
    try {
      const template = validate({ ...JSON.parse(await file.files[0].text()), id: uid() });
      await window.KapsuleProjects.validateMedia([{ controls: template }]);
      await save(template);
    } catch (e) {
      K.toast('模板导入失败 · ' + e.message);
    }
  };
  K.layoutTemplates = {
    builtins: builtinList, personal: () => library(null, null, true), apply: applyTemplate
  };
  Object.assign(K.actions, {
    apply: id => applyTemplate(find(id)),
    importTemplate() {
      file.value = '';
      file.click();
    },
    exportTemplate(id) {
      const t = find(id);
      K.archive.download(
        t.name + '.template.json',
        new Blob([JSON.stringify(t)], { type: 'application/json' })
      );
    },
    deleteTemplate(id) {
      if (confirm('删除本地模板？已创建的方案将保留。'))
        library('delete', id).catch(() => K.toast('删除失败'));
    }
  });
  K.panels.push(() => {
    if (ui.resource !== 'templates') return;
    const row = (t) =>
      '<div class="template-row">' +
      button('apply', t.name, t.id) +
      button('exportTemplate', '导出', t.id) +
      (local.includes(t) ? button('deleteTemplate', '删除', t.id) : '') +
      '</div>';
    K.$('#resource-list').insertAdjacentHTML(
      'beforeend',
      '<h3>我的模板</h3><div class="map-row">' +
        button('saveTemplate', '＋ 存为模板') +
        button('importTemplate', '导入') +
        '</div>' +
        local.map(row).join('') +
        '<h3>通用起点</h3>' +
        builtinList.map(row).join('')
    );
  });
  library().catch(() => {});
})();
