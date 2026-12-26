'use strict';
(() => {
  const L = window.LD;
  const base = () => ({ type: 'kapsule-workspace', version: 1, workspace: 'level' });
  L.minimal = () => ({
    ...base(),
    source: 'example-dock',
    levels: [{ id: 'dock', name: '码头' }],
    items: [{ id: 'fish', title: '巡游鱼' }],
    objects: [{ id: 'fish-1', kind: 'instance', capsuleId: 'fish', x: 4, y: 2 }]
  });
  L.deltaSample = () => ({
    ...base(),
    source: 'kapsule-wreck',
    mode: 'delta',
    objects: [{ id: 'fish-a', x: 31, y: 22, attrs: { 移动速度: '0.6' } }]
  });
  L.ship = () => {
    const d = {
      ...base(),
      source: 'kapsule-wreck',
      name: '沉船打捞',
      ...L.empty(),
      groups: [
        { id: 'enemy', name: '敌人', color: '#c04335' },
        { id: 'parts', name: '关卡构件', color: '#506a85' },
        { id: 'loot', name: '道具', fixedRole: 'item', color: '#b45309' }
      ],
      items: []
    };
    const solid = { blockPlayer: true, blockEnemy: true, blockSight: true, blockShot: true };
    function item(id, title, groupId, glyph, color, w, h, extra = {}, attrs = []) {
      d.items.push({
        id,
        title,
        groupId,
        tags: [glyph === 'fish' || glyph === 'ray' ? '巡逻' : '沉船'],
        appearance: { glyph, color, w, h, footprint: false, shape: 'rect', ...extra },
        attrs
      });
    }
    const speed = (value) => [{ key: '移动速度', value, type: 'quantity', unit: 'm/s', pinned: true }];
    item('fish', '巡游鱼', 'enemy', 'fish', '#c44532', 3.6, 2.2, { shape: 'ellipse' }, speed('1.5'));
    item('ray', '伏击鳐', 'enemy', 'ray', '#7645a1', 3.4, 3.4, { shape: 'ellipse' }, speed('0.8'));
    item('rock', '岩石', 'parts', 'rock', '#647b94', 4, 3, { ...solid, shape: 'ellipse', use: '遮蔽物' });
    item('door', '水密门', 'parts', 'door', '#087e87', 1.55, 3.5);
    item('box', '货箱', 'parts', 'box', '#7794ae', 2.7, 2.7, { ...solid, use: '阻挡物' });
    item('ladder', '舷梯', 'parts', 'stairs', '#536883', 2.5, 2.5);
    item('exit', '撤离点', 'parts', 'exit', '#087d63', 2.4, 2.4);
    item('chest', '遗物宝箱', 'loot', 'chest', '#b67210', 3.2, 2.2);
    item('oxygen', '氧气瓶', 'loot', 'bottle', '#148a8b', 1.6, 2.8);
    item('diver', '潜水员', null, 'arrow', '#2563eb', 2, 2);
    d.levels.push({
      id: 'wreck',
      name: '沉船残骸',
      view: 'top',
      unit: '米',
      meters: 1,
      grid: 1,
      major: 5,
      notes: '从船尾潜入货舱，带回驾驶室遗物。',
      status: '草图',
      tags: ['打捞']
    });
    let floorId;
    function floor(id, name, height) {
      floorId = id;
      d.floors.push({ id, name, levelId: 'wreck', height });
      L.layerNames.forEach((name, order) => d.layers.push({ id: id + order, floorId: id, name, order }));
    }
    function add(id, order, kind, x, y, o) {
      d.objects.push({ id, floorId, layerId: floorId + order, kind, x, y, ...o });
    }
    const put = (id, capsuleId, x, y, areaId = '', extra = {}) =>
      add(
        id,
        ['fish', 'ray', 'diver'].includes(capsuleId) ? 3 : ['rock', 'box'].includes(capsuleId) ? 5 : 4,
        'instance',
        x,
        y,
        { areaId, capsuleId, ...extra }
      );
    const area = (id, name, x, y, w, h, color) =>
      add(id, 6, 'area', x, y, { name, w, h, color, fillOpacity: 0.06, dashed: true, label: 'always' });
    const line = (id, x1, y1, x2, y2, order = 5, w = 0.55, more = {}) =>
      add(id, order, 'wall', (x1 + x2) / 2, (y1 + y2) / 2, {
        w: Math.abs(x2 - x1) || 0.01,
        h: Math.abs(y2 - y1) || 0.01,
        points: [
          [-0.5, -0.5],
          [0.5, 0.5]
        ],
        thickness: w,
        color: '#536b85',
        use: '墙体',
        ...solid,
        ...more
      });
    const hull = [
      [6, 20],
      [5, 15],
      [8, 10],
      [14, 7],
      [42, 7],
      [50, 8],
      [56, 10],
      [61, 14],
      [65, 20],
      [66, 23],
      [64, 27],
      [60, 32],
      [54, 36],
      [48, 38],
      [42, 39],
      [14, 39],
      [8, 36],
      [5, 31],
      [6, 27]
    ];
    function deck() {
      const points = hull.map(([x, y]) => [(x - 35.5) / 61, (y - 23) / 32]);
      add(floorId + '-deck', 6, 'polygon', 35.5, 23, {
        w: 61,
        h: 32,
        color: '#8ca4bc',
        fill: '#98aec7',
        fillOpacity: 0.11,
        points,
        use: '可通行空间',
        thickness: 0.22
      });
      add(floorId + '-hull', 5, 'polyline', 35.5, 23, {
        w: 61,
        h: 32,
        color: '#50677e',
        points,
        thickness: 0.92,
        use: '墙体',
        ...solid
      });
      for (let i = 0; i < 12; i++)
        for (const y of [8, 38])
          add(floorId + '-rib' + i + '-' + y, 6, 'rect', 15 + i * 2.3, y, {
            w: 1.4,
            h: 0.52,
            color: '#66819b',
            fillOpacity: 0.75
          });
    }
    floor('hold', '主舱层', 0);
    deck();
    area('entrance', '沉船入口', 12, 23, 14, 26, '#49769e');
    area('cargo', '货舱', 30, 23, 22, 29, '#257b99');
    area('bridge', '驾驶室', 49, 16, 16, 12, '#5b75a4');
    area('engine', '引擎室', 49, 30, 16, 13, '#986930');
    line('wall-1', 19, 7, 19, 22);
    line('wall-2', 19, 25.5, 19, 39);
    line('wall-3', 41, 7, 41, 15);
    line('wall-4', 41, 18.5, 41, 29);
    line('wall-5', 41, 32.5, 41, 39);
    line('wall-6', 41, 23, 59, 23);
    put('fish-a', 'fish', 29, 22, 'cargo', { name: '巡游鱼 01' });
    put('fish-b', 'fish', 52, 32, 'engine', { name: '巡游鱼 02', angle: 202, attrs: { 移动速度: '1.1' } });
    put('ray-a', 'ray', 12, 29, 'entrance');
    put('door-a', 'door', 19, 23.75, 'entrance');
    put('door-b', 'door', 41, 16.75, 'bridge');
    put('door-c', 'door', 41, 30.75, 'engine');
    put('rock-a', 'rock', 4, 11, '', { w: 5.5, h: 4.4 });
    put('rock-b', 'rock', 3, 34);
    put('rock-c', 'rock', 31, 27, 'cargo');
    put('rock-d', 'rock', 61, 9);
    put('rock-e', 'rock', 65, 12, '', { w: 2.6, h: 2 });
    put('box-1', 'box', 24, 15, 'cargo');
    put('box-2', 'box', 28, 15, 'cargo');
    put('box-3', 'box', 36, 34, 'cargo');
    put('stair-a', 'ladder', 11, 17, 'entrance');
    put('secret', 'chest', 51, 18, 'bridge');
    put('bottle-a', 'oxygen', 36, 14, 'cargo');
    put('diver-a', 'diver', 8, 24, 'entrance', { name: '下潜点', label: 'always' });
    put('exit-a', 'exit', 61, 26, '', { name: '备用通道', label: 'always' });
    for (const x of [46, 51]) {
      add('turbine' + x, 6, 'ellipse', x, 27, { w: 4, h: 4, color: '#839bb4', areaId: 'engine' });
      for (const angle of [0, 60, 120])
        add('blade' + x + angle, 6, 'rect', x, 27, {
          angle,
          w: 3,
          h: 0.32,
          color: '#839bb4',
          areaId: 'engine'
        });
    }
    floor('deck', '上甲板', 4);
    deck();
    area('stern', '后甲板', 17, 23, 22, 24, '#49769e');
    area('bow', '前甲板', 44, 23, 30, 25, '#257b99');
    put('fish-c', 'fish', 39, 26, 'bow', { name: '巡游鱼 03' });
    put('rock-f', 'rock', 50, 20, 'bow');
    put('box-4', 'box', 20, 26, 'stern');
    put('box-5', 'box', 20, 29, 'stern');
    put('stair-b', 'ladder', 11, 17, 'stern');
    put('bottle-b', 'oxygen', 27, 19, 'stern');
    put('exit-b', 'exit', 57, 23, 'bow', { label: 'always' });
    L.sampleExtra?.(d);
    return d;
  };
})();
