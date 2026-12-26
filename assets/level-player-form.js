'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const { btn, ib, block, row, note, item, section, optional, editDraft, choices } = L;
  const required = 'required',
    positive = 'min="0.00001" required';
  const asRows = (o) => Object.entries(o || {}).map(([key, value]) => ({ key, value }));
  const fromRows = (rows) => {
    const map = new Map();
    for (const a of rows) {
      if (!L.keyOK(a.key) || map.has(a.key)) throw Error('请填写不重复的属性名');
      map.set(a.key, a.value);
    }
    return Object.fromEntries(map);
  };
  function editor(e, old, copy) {
    const sc = e.sc,
      c = choices(sc),
      selected = e.picked()[0],
      camera = e.camera();
    const base = old ||
      copy || {
        ...L.player(sc),
        x: selected?.x ?? camera.x,
        y: selected?.y ?? camera.y,
        objectId: selected?.id || '',
        name: '玩家 ' + (c.players.length + 1),
        capsuleId: selected?.capsuleId || ''
      };
    const value = { ...L.player(sc), ...structuredClone(base) };
    if (copy) value.name += ' 副本';
    if (!old) value.id = L.id();
    value.inventory ??= [];
    value.resources ??= [];
    value.states = asRows(value.states);
    value.attributes = asRows(value.attributes);
    value.known = (value.known || []).map((id) => ({ id }));
    for (const k of ['remember', 'hear', 'showGoals']) value[k] ??= true;
    function draw(a) {
      const { draft, text, flag, pick, num, actions } = a;
      const anchors = c.level('objects').filter((o) => o.floorId === draft.floorId && L.placed(o));
      const areas = c.level('objects').filter((o) => o.floorId === draft.floorId && o.kind === 'area');
      const table = (k, title, label, make, open = true) =>
        section(
          title,
          draft[k].map((r, i) => item(i, row(make(k + '.' + i + '.')), actions(k + '.' + i))).join('') +
            btn('addEntry', label, 'add', k),
          open,
          String(draft[k].length)
        );
      const state = (key, label) =>
        table(
          key,
          label,
          '添加' + label,
          (p) => text(p + 'key', '名称', required) + a.value(p + 'value', '初始值'),
          !!draft[key].length
        );
      return (
        row(text('name', '模型名称', required), pick('capsuleId', '玩家胶囊', optional(c.items))) +
        block(
          '起点',
          row(
            pick('floorId', '空间层', c.floors, true),
            pick('objectId', '跟随起点对象', optional(anchors.map(c.option), '使用坐标'), true),
            pick('areaId', '起始区域', optional(areas.map(c.option), '按位置判断'))
          ) +
            (draft.objectId ? note('进入走查时使用所选对象的位置。对象移走后，模型仍保留下方坐标。') : '') +
            row(num('x', '起点 X', required), num('y', '起点 Y', required))
        ) +
        block(
          '占地与感知 · ' + sc.level.unit,
          row(
            pick('shape', '碰撞轮廓', { circle: '圆形', rect: '矩形', capsule: '胶囊形' }, true),
            num('w', draft.shape === 'circle' ? '直径' : '宽', positive),
            draft.shape === 'circle' ? '' : num('h', '高', positive),
            num('reach', '交互距离', positive)
          ) +
            row(
              num('sight', '视距', positive),
              num('arc', '视野角度 °', positive + ' max="360"'),
              num('hearing', '听觉距离', 'min="0"')
            )
        ) +
        table(
          'modes',
          '移动方式',
          '添加移动方式',
          (p) =>
            text(p + 'name', '名称', required) +
            num(p + 'speed', '速度（' + sc.level.unit + '/秒）', positive) +
            pick(p + 'actionId', '动作胶囊', optional(c.items))
        ) +
        table(
          'inventory',
          '初始物品',
          '添加物品',
          (p) => pick(p + 'itemId', '物品胶囊', c.items) + num(p + 'count', '件数', 'min="1" required'),
          !!draft.inventory.length
        ) +
        table(
          'resources',
          '资源',
          '添加资源',
          (p) =>
            text(p + 'key', '资源名', required) +
            num(p + 'amount', '初始值', required) +
            num(p + 'rate', '每秒消耗', 'min="0" required')
        ) +
        state('states', '状态') +
        state('attributes', '自定义属性') +
        section(
          '玩家观察',
          row(
            flag('remember', '保留已探索地形'),
            flag('hear', '听觉提示'),
            flag('showEnemies', '显示未发现敌人'),
            flag('showItems', '显示隐藏道具'),
            flag('showGoals', '显示已知目标')
          ) +
            row(
              flag('screen', '限制可见窗口'),
              num('screenW', '窗口宽', 'min="0.00001"'),
              num('screenH', '窗口高', 'min="0.00001"')
            ),
          false
        ) +
        table('known', '初始已知对象', '添加已知对象', (p) => pick(p + 'id', '对象', c.objects), false) +
        text('notes', '备注')
      );
    }
    return editDraft(
      old ? '编辑玩家模型' : '新建玩家模型',
      value,
      draw,
      (next) => {
        if (!next.name.trim()) return '请填写模型名称';
        next.states = fromRows(next.states);
        next.attributes = fromRows(next.attributes);
        next.known = [...new Set(next.known.map((v) => v.id))];
        if (next.shape === 'circle') next.h = next.w;
        L.putRecord(e, 'players', old, next);
        e.ui.playerId = next.id;
        e.render();
      },
      {
        buttons: '保存模型',
        action: (cmd, k, a) => {
          if (cmd !== 'addEntry') return;
          const id = L.id();
          a.get(k).push(
            {
              inventory: { itemId: c.items[0]?.[0], count: 1 },
              modes: { id, name: '移动', speed: 3 },
              resources: { key: '', amount: 100, rate: 1 },
              known: { id: c.objects[0]?.[0] }
            }[k] || { key: '', value: '' }
          );
        },
        changed: (k, v, a) => {
          if (k === 'floorId') {
            a.set('objectId', '');
            a.set('areaId', '');
          }
          if (k === 'objectId' && v) {
            const o = c.m.objects.get(v);
            a.set('x', o.x);
            a.set('y', o.y);
            a.set('areaId', o.areaId || '');
          }
        }
      }
    );
  }
  L.editPlayer = editor;
})();
