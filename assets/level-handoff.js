'use strict';
(() => {
  const L = window.LD,
    { hook, register, requireValid: check, safeId, obj, nonnegative, positive } = L;
  const outputFlags = {
    grid: '网格',
    coords: '坐标',
    scale: '比例尺',
    names: '名称',
    routes: '路线',
    ranges: '作用范围',
    notes: '备注与标注',
    beats: '节奏表',
    checks: '检查结果',
    reports: '走查报告',
    legend: '图例',
    background: '参考底图'
  };
  const outputViews = { plane: '平面', topology: '区域拓扑', events: '事件', world: '世界拓扑' };
  const placementModes = {
    center: '居中',
    near: '靠近对象',
    entrance: '靠近入口',
    wall: '沿墙',
    scatter: '区域散布',
    path: '沿路线'
  };
  function assetRefs(list) {
    check(
      Array.isArray(list) &&
        list.every((a) => obj(a) && safeId(a.engine) && a.engine.trim() && safeId(a.key) && a.key.trim()) &&
        new Set(list.map((a) => a.engine.trim().toLowerCase())).size === list.length,
      '请为每个引擎填写一份不重复的资源标识'
    );
  }
  hook(L, 'validateMore', (s) => {
    for (const a of s.items) if (a.engineRefs !== undefined) assetRefs(a.engineRefs);
    const held = s.exchange?.levelPending;
    if (held !== undefined)
      check(
        Array.isArray(held) &&
          held.every(
            (a) =>
              obj(a) &&
              safeId(a.id) &&
              obj(a.file) &&
              a.file.workspace === 'level' &&
              Array.isArray(a.missing) &&
              a.missing.every((r) => obj(r) && safeId(r.name) && safeId(r.id) && safeId(r.kind))
          ),
        '待解析的关卡引用无效'
      );
  });
  const validList = (v, fn) => Array.isArray(v) && v.every(fn) && new Set(v).size === v.length;
  register('deliveries', {
    label: '交付配置',
    optional: ['engine', 'unit', 'floorIds', 'layerIds'],
    rewrite(r, ref) {
      for (const [k, list] of [
        ['floors', r.floorIds],
        ['layers', r.layerIds]
      ])
        if (list) for (const [i, id] of list.entries()) list[i] = ref(k, id);
    },
    verify(r, m) {
      check(
        validList(r.views, (k) => Object.hasOwn(outputViews, k)) && r.views.length,
        '交付配置至少需要一种视图'
      );
      check(
        obj(r.include) &&
          Object.entries(r.include).every(([k, v]) => Object.hasOwn(outputFlags, k) && typeof v === 'boolean'),
        '交付配置的显示选项无效'
      );
      if (r.floorIds)
        check(
          validList(r.floorIds, (id) => m.floors.get(id)?.levelId === r.levelId),
          '交付配置的空间层无效'
        );
      if (r.layerIds)
        check(
          validList(r.layerIds, (id) => m.floors.get(m.layers.get(id)?.floorId)?.levelId === r.levelId),
          '交付配置的图层无效'
        );
      if (r.engine !== undefined) check(typeof r.engine === 'string', '引擎名称无效');
      if (r.unit !== undefined) check(positive(r.unit), '每米对应的引擎单位数必须大于零');
    }
  });
  hook(L, 'detachExtra', (d, removed) => {
    for (const r of d.deliveries) {
      if (r.floorIds) r.floorIds = r.floorIds.filter((id) => !removed.floors?.has(id));
      if (r.layerIds) r.layerIds = r.layerIds.filter((id) => !removed.layers?.has(id));
    }
  });
  function checkScope(d) {
    const info = d.scopeInfo;
    const allowed = ['items', 'groups', ...L.collections];
    if (info !== undefined) {
      check(
        obj(info) &&
          obj(info.focus) &&
          Object.entries(info.focus).every(([k, ids]) => allowed.includes(k) && validList(ids, safeId)),
        '范围内的标识无效'
      );
      check(
        Array.isArray(info.external) &&
          info.external.every(
            (row) => obj(row) && allowed.includes(row.kind) && safeId(row.id) && safeId(row.name)
          ),
        '外部引用需要类型、标识和名称'
      );
      if (info.connections)
        check(
          Array.isArray(info.connections) &&
            info.connections.every(
              (a) => obj(a) && safeId(a.id) && safeId(a.name) && safeId(a.from) && safeId(a.to)
            ),
          '外部通路信息无效'
        );
    }
    if (d.placements === undefined) return;
    check(
      Array.isArray(d.placements) && new Set(d.placements.map((r) => r?.id)).size === d.placements.length,
      '布置规则需要唯一标识'
    );
    let n = 0;
    for (const r of d.placements) {
      check(
        obj(r) &&
          safeId(r.id) &&
          safeId(r.capsuleId) &&
          safeId(r.floorId) &&
          safeId(r.layerId) &&
          Object.hasOwn(placementModes, r.mode),
        '布置规则需要 id、胶囊、空间层、图层与布置方式'
      );
      check(
        Number.isSafeInteger(r.count) && r.count > 0 && (n += r.count) <= 50000,
        '一次请布置 1 到 50,000 个位置'
      );
      for (const k of ['gap', 'radius', 'offset', 'angle'])
        if (k in r) check(k === 'angle' ? L.num(r[k]) : nonnegative(r[k]), '布置规则的尺寸或角度无效');
      if ('seed' in r) check(typeof r.seed === 'string' || L.num(r.seed), '随机种子应为数字或文本');
      for (const k of ['areaId', 'targetId', 'routeId', 'portalId'])
        if (k in r) check(safeId(r[k]), '布置目标需要稳定标识');
      if (['scatter', 'center'].includes(r.mode)) check(r.areaId, '散布或居中需要 areaId');
      if (['near', 'wall'].includes(r.mode)) check(r.targetId, '请用 targetId 指定对象或墙体');
      if (r.mode === 'entrance') check(r.portalId || r.targetId, '请用 portalId 或 targetId 指定入口');
      if (r.mode === 'path') check(r.routeId, '沿路线布置需要 routeId');
      L.flags(r, 'avoid face');
    }
  }
  hook(L, 'prepareExtra', checkScope);
  hook(L, 'sampleExtra', (d) => {
    d.items.find((i) => i.id === 'fish').engineRefs = [
      { engine: 'Godot', key: 'res://salvage/patrol_fish.tscn' },
      { engine: 'Unity', key: 'Salvage/PatrolFish' }
    ];
    d.deliveries = [
      {
        id: 'deck-sheet',
        levelId: 'wreck',
        name: '货舱与撤离路线',
        views: ['plane', 'topology'],
        floorIds: ['hold'],
        include: { scale: true, names: true, routes: true, legend: true, ranges: true },
        engine: 'Godot',
        unit: 1
      }
    ];
  });
  L.specialExamples.handoff = () => {
    const minimal = L.minimal();
    minimal.source = 'layout-example';
    minimal.levels[0].id = 'dock';
    minimal.floors = [{ id: 'f', name: '码头', levelId: 'dock' }];
    minimal.layers = [{ id: 'l', name: '水面', floorId: 'f' }];
    minimal.objects = [
      { id: 'water', kind: 'area', name: '停泊区', x: 4, y: 5, w: 12, h: 10, floorId: 'f', layerId: 'l' }
    ];
    minimal.items[0].engineRefs = [{ engine: 'Godot', key: 'res://example/fish.tscn' }];
    minimal.placements = [
      {
        id: 'spawn',
        mode: 'scatter',
        capsuleId: 'fish',
        floorId: 'f',
        layerId: 'l',
        areaId: 'water',
        seed: 23,
        gap: 3,
        count: 3,
        avoid: true
      }
    ];
    minimal.deliveries = [
      {
        id: 'paper',
        levelId: 'dock',
        name: '码头图纸',
        views: ['plane'],
        include: { scale: true, names: true, legend: true }
      }
    ];
    return {
      minimal,
      delta: {
        type: minimal.type,
        version: 1,
        workspace: 'level',
        mode: 'delta',
        scope: 'areas',
        source: 'kapsule-wreck',
        objects: [
          { id: 'fish-a', x: 30, y: 21, attrs: { 移动速度: '0.7' } },
          { id: 'box-1', angle: 20 }
        ],
        placements: [
          {
            id: 'cargo-bottles',
            capsuleId: 'oxygen',
            areaId: 'cargo',
            floorId: 'hold',
            layerId: 'hold4',
            mode: 'scatter',
            count: 2,
            seed: 7,
            gap: 3,
            avoid: true
          }
        ],
        deliveries: [{ id: 'deck-sheet', views: ['plane', 'events'] }],
        delete: { objects: ['box-3'] }
      }
    };
  };
  L.aiRules +=
    ' 如需候选位置，用顶层 placements，每项指定唯一 id、capsuleId、floorId、layerId、count、seed、gap、avoid 和 mode。scatter/center 需要 areaId，near/wall 需要 targetId，entrance 需要 portalId 或 targetId，path 需要 routeId。已知位置直接写 objects。不要猜测资源路径，不改 engineRefs、交付配置 deliveries 或历史。';
  Object.assign(L, { outputFlags, outputViews, placementModes, assetRefs });
})();
