'use strict';
(() => {
  const U = window.UID,
    { uid, touch: T } = K;
  const library = {
    血条: ['heart', 258, 46, '#ff726c', '92/100'],
    氧气条: ['oxygen', 258, 46, '#63e0ed', '85/120'],
    地图: ['map', 172, 172],
    罗盘: ['compass', 358, 45],
    深度计: ['depth', 130, 45, '', '32.6'],
    进度条: ['progress', 255, 61, '#f6c263', '64/100'],
    数字: ['type', 130, 46, '', '85'],
    横条: ['progress', 258, 46, '', '85/120'],
    环形仪表: ['stick', 110, 110, '', '85/120'],
    分段指示器: ['slots', 202, 38, '', '6/8'],
    图标加文字: ['cap', 165, 45],
    目标标记: ['marker', 128, 66, '#ffd589', '货箱 8 m'],
    提示: ['warning', 330, 56, '#ffbd66', '左侧有动静'],
    文字: ['text', 160, 46],
    按钮: ['hand', 157, 48],
    图片: ['photo', 180, 140],
    容器: ['box', 320, 210, '#203c54'],
    矩形面板: ['rect', 170, 96, '#215168'],
    圆形图案: ['circle', 85, 85],
    线条: ['line', 160, 4],
    道具栏: ['slots', 330, 74],
    固定摇杆: ['stick', 138, 138],
    圆形: ['hand', 90, 90],
    方形: ['rect', 80, 80],
    技能轮盘: ['grid', 180, 180],
    滑条: ['sliders', 180, 50]
  };
  const forms = ['数字', '横条', '环形仪表', '分段指示器', '图标加文字'];
  const glyph = (n) => library[n.type]?.[0] || (n.hud ? 'layers' : 'pad');
  function createNode(type, d, x = d.w / 2, y = d.h / 2) {
    const n = T.create(type, x, y);
    const [, w, h, color, sample] = library[type] || [];
    const hud = !T.types.includes(type);
    Object.assign(n, { ref: { ...d }, hud, w: w || n.w, h: h || n.h, anchor: 4, alpha: 100 });
    n.hitW = n.w;
    n.hitH = n.h;
    if (hud) {
      n.sample = sample || '';
      n.color = color || '#63e0ed';
      n.font = 18;
      n.line = '#a5d6e5';
      n.radius = 8;
      n.stroke = 1;
      n.scale = true;
      if (type === '按钮') n.interaction = { focus: true };
    }
    if (T.wheel(n)) n.noText = true;
    if (type === '道具栏') {
      n.sectors = 5;
      n.graphic = 'slots';
    }
    if (type === '固定摇杆') n.graphic = 'stick';
    return n;
  }
  function sample(state) {
    const { uiDesign: d } = state;
    const controls = (state.controls ??= { plans: [] });
    const games = ['探索', '打捞', '躲藏', '撤离'].map((name) => ({ id: uid(), name, links: [] }));
    const [dive, salvage, hide, leave] = games;
    d.gameScenes.push(...games);
    const desktop = {
      ...U.base,
      id: uid(),
      name: '桌面 16:9',
      w: 1280,
      h: 720,
      left: 24,
      right: 24,
      top: 22,
      bottom: 22,
      round: 0
    };
    d.uiDevices.push(
      desktop,
      { ...U.base, id: uid(), name: '长屏手机', left: 46, right: 30, top: 10, bottom: 18, cut: '灵动岛' },
      {
        ...U.base,
        id: uid(),
        name: '平板 4:3',
        w: 1024,
        h: 768,
        round: 24,
        left: 18,
        right: 18,
        top: 20,
        bottom: 20
      }
    );
    const bgId = Object.entries(controls.media || {}).find(([, url]) => url === U.wreck)?.[0] || uid();
    (controls.media ??= {})[bgId] = U.wreck;
    (controls.mediaNames ??= {})[bgId] = '沉船遗迹.jpg';
    const sources = {};
    const slots = ['补氧瓶', '医疗包', '探照灯', '维修工具', '声呐'];
    for (const title of ['生命值', '氧气', '深度', '打捞进度', '移动', '交互', '背包', ...slots]) {
      const role = slots.includes(title) ? 'item' : ['移动', '背包', '交互'].includes(title) ? 'action' : '';
      const groupId = role && state.groups.find((g) => g.fixedRole === role)?.id;
      sources[title] = uid();
      state.items.push({
        id: sources[title],
        title,
        groupId: groupId || null,
        tags: ['沉船打捞'],
        attrs: [],
        summary: '',
        notes: ''
      });
    }
    const result = [];
    const meter = U.create(state.uiDesign.uiDisplays, '随身氧气', {
      sources: { current: { kind: 'sample' }, max: { kind: 'sample' } },
      format: { kind: 'fraction' },
      states: U.oxygenStates()
    });
    for (const [name, percent] of [
      ['正常探索', 72],
      ['背包打开时缺氧', 5],
      ['氧气耗尽', 0]
    ])
      U.create(state.uiDesign.uiPreviews, name, {
        overrides: [{ displayId: meter.id, values: { percent } }],
        elapsed: 0
      });
    for (const left of [false, true]) {
      const p = K.plan(left ? '左手操作' : '默认操作');
      p.screen = { ...desktop, id: '自定义' };
      p.backgrounds = {
        '': { id: bgId, x: 0, y: 0, scale: 100, alpha: 100, left: 0, right: 0, top: 0, bottom: 0 }
      };
      controls.plans.push(p);
      for (const game of games) U.link(state, game, p);
      U.attach(state);
      const sheet = U.primary(state, p.id);
      sheet.name = left ? '沉浸界面' : '标准界面';
      const ctx = (game) =>
        U.context(state, { game: game?.id || '', sheet: sheet.id, plan: p.id, device: desktop.id });
      const c = ctx();
      function put(type, label, a, dx, dy, attrs = {}, scene) {
        const n = Object.assign(createNode(type, desktop), { label, anchor: a, scale: true }, attrs);
        const [x, y] = U.anchor(U.viewport(desktop, n), a);
        n.x = x + dx + ((1 - (a % 3)) * n.w) / 2;
        n.y = y + dy + ((1 - Math.floor(a / 3)) * n.h) / 2;
        U.add(scene ? ctx(scene) : c, n, scene ? 'scene' : 'base');
        return n;
      }
      put('血条', '生命条', 0, 13, 12, { capsuleId: sources['生命值'], hidden: left });
      const o2 = put(left ? '环形仪表' : '氧气条', '氧气仪表', 0, 13, left ? 12 : 68, {
        capsuleId: sources['氧气'],
        displayId: meter.id
      });
      put('深度计', '深度计', 0, 14, 128, { capsuleId: sources['深度'] });
      put('罗盘', '方位罗盘', 1, 0, 9);
      const map = put('地图', '小地图', 2, -14, 10, left ? { w: 118, h: 118, alpha: 75 } : {});
      U.edit(ctx(salvage), map, { w: 117, h: 117 }, 'scene');
      U.edit(ctx(hide), map, { hidden: true }, 'scene');
      put('目标标记', '货箱标记', 4, 151, 64, {}, dive);
      put('进度条', '打捞进度', 4, 140, 84, { capsuleId: sources['打捞进度'] }, salvage);
      put('提示', '警戒方向', 1, 0, 91, { sample: '左侧有动静  ·  保持隐蔽' }, hide);
      put('提示', '撤离状态', 1, 0, 91, { sample: '撤离点  26 m', color: '#6eeec8' }, leave);
      const stick = put('固定摇杆', '移动摇杆', left ? 8 : 6, left ? -24 : 24, -24);
      const bar = put('道具栏', '快捷道具栏', 7, 0, -17);
      const bag = put('圆形', '背包按钮', left ? 6 : 8, left ? 153 : -153, -28, {
        w: 70,
        h: 70,
        hitW: 70,
        hitH: 70
      });
      const use = put('圆形', '交互按钮', left ? 6 : 8, left ? 38 : -38, -67);
      for (const [n, key] of [
        [stick, 'stick'],
        [bar, 'slots'],
        [bag, 'bag'],
        [use, 'hand']
      ]) {
        n.graphic = key;
        n.noText = true;
      }
      for (const game of [hide, salvage]) U.edit(ctx(game), bar, { hidden: true }, 'scene');
      const bind = (key, title, changes = {}) =>
        p.bindings.push({
          id: uid(),
          platform: 'touch',
          scene: '',
          base: { keys: [key], targets: [sources[title]], trigger: '单击' },
          changes
        });
      slots.forEach((title, i) => bind(bar.id + '/' + (i + 1), title, { [U.localId(salvage, p.id)]: null }));
      bind(stick.id, '移动');
      bind(bag.id, '背包');
      bind(use.id, '交互');
      result.push({ ...c.settings, game: dive.id, selected: [o2.id], scope: 'scene' });
    }
    U.diveFlow(state, desktop, sources, meter, result[0]);
    return result[0];
  }
  Object.assign(U, { library, forms, glyph, createNode, sample });
})();
