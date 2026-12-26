'use strict';
window.LD.readerModule(() => {
  const L = window.LD,
    { byId, num, positive, requireValid: check, requireList, register, hook } = L;
  const color = (c) => /^#[\da-f]{6}$/i.test(c);
  const own = (o, k) => Object.hasOwn(o, k);
  const nonnegative = (n) => num(n) && n >= 0;
  const whole = (n) => Number.isSafeInteger(n) && n >= 0;
  function fields(o, keys, valid, hint) {
    for (const k of keys.split(' ')) if (own(o, k)) check(valid(o[k]), hint + ' · ' + k);
  }
  const strings = (o, keys) => fields(o, keys, (a) => typeof a === 'string', '请填写文字');
  const flags = (o, keys) => fields(o, keys, (a) => typeof a === 'boolean', '开关应为布尔值');
  const one = (r, key, values) => {
    if (own(r, key)) check(own(values, r[key]), '选项无效 · ' + key);
  };
  const shapes = {
    circle: '圆形',
    ring: '圆环',
    sector: '扇形',
    rect: '矩形',
    capsule: '胶囊形',
    polygon: '多边形'
  };
  const blocks = { sight: '视线遮挡', shot: '投射阻挡', none: '忽略障碍', direct: '直线可达' };
  const travel = { once: '单次', loop: '循环', pingpong: '往返' };
  const lines = { line: '直线', polyline: '折线', smooth: '平滑曲线' };
  const directions = { forward: '正向', reverse: '反向' };
  const sources = { point: '固定点', candidates: '候选点', area: '区域内', route: '沿路线' };
  const draws = { fixed: '固定顺序', random: '等概率', weighted: '按权重', bag: '无放回' };
  const triggers = { start: '关卡开始', enter: '进入区域', event: '收到事件', timer: '定时' };
  function checkRange(a) {
    if (a.disabled === true) return;
    check(typeof a.name === 'string' && a.name.trim() && own(shapes, a.shape), '作用范围需要名称和形状');
    strings(a, 'purpose');
    flags(a, 'follow disabled');
    one(a, 'block', blocks);
    fields(a, 'dx dy angle', num, '范围偏移和角度应为数值');
    if (a.color != null) check(color(a.color), '无效的范围颜色');
    if (a.opacity != null) check(nonnegative(a.opacity) && a.opacity <= 1, '不透明度应在 0 至 1 之间');
    if (a.shape === 'polygon') check(L.validPoints(a.points, 3), '范围多边形至少需要三个相对坐标');
    else if (['capsule', 'rect'].includes(a.shape)) check(positive(a.w) && positive(a.h), '范围的宽高应大于零');
    else {
      check(positive(a.radius), '半径应大于零');
      if (a.shape === 'ring') check(nonnegative(a.inner) && a.inner < a.radius, '内半径应小于外半径');
      if (a.shape === 'sector') check(positive(a.arc) && a.arc <= 360, '扇形角度应在 0 到 360 度之间');
    }
  }
  function checkRanges(node) {
    if (!node || !own(node, 'ranges')) return;
    requireList(node.ranges, '作用范围');
    node.ranges.forEach(checkRange);
  }
  function rangeList(o, item) {
    const inherited = o.kind === 'instance' ? item?.appearance?.ranges || [] : [];
    if (!o.ranges) return inherited;
    const rows = byId(inherited);
    for (const a of o.ranges)
      if (a.disabled) rows.delete(a.id);
      else rows.set(a.id, a);
    return [...rows.values()];
  }
  const same = (a, b) => window.WorkspaceIO.canonical(a) === window.WorkspaceIO.canonical(b);
  hook(L, 'sharedAppearance', (old, next, style) => {
    if (!same(old.appearance?.ranges || [], next.appearance?.ranges || []))
      style.ranges = next.appearance?.ranges || [];
  });
  L.affects = (o, key, before, after) =>
    key === 'ranges' ? !same(rangeList(o, before), rangeList(o, after)) : undefined;
  L.overrideAppearance = (o, key, list, old, next) => {
    if (key !== 'ranges') return false;
    const local = byId(o.ranges || []),
      base = byId(old.appearance?.ranges || []),
      updates = byId(list);
    for (const id of new Set([...base.keys(), ...updates.keys()]))
      if (!local.has(id) && !same(base.get(id), updates.get(id)))
        local.set(id, structuredClone(updates.get(id) || { id, disabled: true }));
    if (local.size) o.ranges = [...local.values()];
    return true;
  };
  const savedFloor = (a, m) =>
    check(m.floors.get(a.floorId)?.levelId === a.levelId, '所属空间层不在本关 · ' + a.name);
  function timing(r, n) {
    one(r, 'direction', directions);
    if (own(r, 'start')) check(whole(r.start) && r.start < n, '起始点不在路线内');
    fields(r, 'offset delay', nonnegative, '时间不能为负数');
    fields(r, 'speed', positive, '速度应大于零');
  }
  register('routes', {
    label: '路线',
    logic: true,
    refs: { floorId: 'floors', layerId: 'layers' },
    optional: 'direction mode style start offset speed color notes layerId'.split(' '),
    rewrite(a, ref) {
      for (const p of a.points || []) if (p.actionId) p.actionId = ref('items', p.actionId);
    },
    verify(a, m) {
      savedFloor(a, m);
      if (a.layerId) check(m.layers.get(a.layerId)?.floorId === a.floorId, '路线图层不匹配');
      requireList(a.points, '路线点');
      one(a, 'mode', travel);
      one(a, 'style', lines);
      timing(a, a.points.length);
      check(
        a.points.length >= 2 && (a.style !== 'line' || a.points.length === 2),
        '直线需要两个端点，其他路线至少需要两个点'
      );
      if (a.color) check(color(a.color), '路线颜色无效');
      for (const p of a.points) {
        check(L.placed(p), '路线点缺少坐标');
        fields(p, 'angle', num, '无效的到达朝向');
        fields(p, 'wait', nonnegative, '停留时间不能为负数');
        fields(p, 'speed', positive, '点速度应大于零');
        strings(p, 'behavior event notes');
      }
    },
    include: (r, q) =>
      (q.scope === 'floors' && q.chosen.has(r.floorId)) ||
      (q.scope === 'layers' && q.ids.includes(r.layerId)) ||
      q.a.patrols.some((p) => p.routeId === r.id && q.included.has(p.objectId)) ||
      q.selectedRecords?.routes?.has(r.id)
  });
  register('patrols', {
    label: '巡逻安排',
    logic: true,
    anonymous: true,
    refs: { objectId: 'objects', routeId: 'routes' },
    optional: 'direction start offset delay speed speedAttr follow enabled'.split(' '),
    verify(a, m) {
      const o = m.objects.get(a.objectId),
        route = m.routes.get(a.routeId);
      check(
        o?.kind === 'instance' && route?.levelId === a.levelId && route.floorId === o.floorId,
        '巡逻需要同一空间层的路线和实例'
      );
      timing(a, route.points.length);
      strings(a, 'speedAttr');
      flags(a, 'follow enabled');
    },
    include: (r, q) => q.included.has(r.objectId)
  });
  register('generators', {
    label: '生成器',
    logic: true,
    refs: { floorId: 'floors', layerId: 'layers', areaId: 'objects', routeId: 'routes', regionId: 'objects' },
    optional:
      'areaId regionId routeId event layerId points skipAreas gap seed avoid waves interval delay cooldown limit loop enabled'.split(
        ' '
      ),
    rewrite(a, ref) {
      for (const q of a.pool || []) q.ref = ref(q.type === 'kit' ? 'kits' : 'items', q.ref);
      if (a.skipAreas) a.skipAreas = a.skipAreas.map((key) => ref('objects', key));
    },
    verify(a, m) {
      savedFloor(a, m);
      one(a, 'source', sources);
      one(a, 'draw', draws);
      one(a, 'trigger', triggers);
      if (a.layerId) check(m.layers.get(a.layerId)?.floorId === a.floorId, '生成器图层不匹配');
      flags(a, 'loop enabled avoid');
      strings(a, 'event');
      if (a.seed != null) check(typeof a.seed === 'string' || num(a.seed), '生成种子应为文字或数值');
      check(L.placed(a), '请填写生成器位置');
      if (a.points) check(L.validPoints(a.points, 1), '候选点无效');
      if (a.source === 'candidates') check(a.points?.length, '需要候选点');
      if (a.source === 'route' || a.routeId)
        check(m.routes.get(a.routeId)?.floorId === a.floorId, '生成路线不在本层');
      check(!a.skipAreas || Array.isArray(a.skipAreas), '避让区域格式不正确');
      for (const key of [a.areaId, a.regionId, ...(a.skipAreas || [])].filter(Boolean)) {
        const r = m.objects.get(key);
        check(r?.kind === 'area' && r.floorId === a.floorId, '生成区域不在本层');
      }
      if (a.source === 'area') check(!!a.areaId, '请选择生成区域');
      if (a.trigger === 'enter') check(!!a.regionId, '请选择触发区域');
      if (a.trigger === 'event') check(a.event?.trim(), '请输入触发事件');
      check(
        Array.isArray(a.pool) &&
          a.pool.length &&
          a.pool.every(
            (v) =>
              ['cap', 'kit'].includes(v?.type) && L.safeId(v.ref) && (v.weight == null || positive(v.weight))
          ),
        '候选内容需要胶囊或模板，权重须大于零'
      );
      fields(a, 'min max limit waves', whole, '数量、波次和上限应为非负整数');
      fields(a, 'delay gap cooldown', nonnegative, '时间或间距不能为负数');
      fields(a, 'interval', positive, '间隔应大于零');
      check(
        (a.min ?? 1) <= (a.max ?? a.min ?? 1) && (a.max ?? a.min ?? 1) <= 50000,
        '每次最少数量不得超过最多数量，最多 50,000'
      );
    },
    include: (r, q) =>
      (q.scope === 'floors' && q.chosen.has(r.floorId)) || q.selectedRecords?.generators?.has(r.id)
  });
  hook(L, 'validateMore', (s, m) => {
    for (const i of s.items) checkRanges(i.appearance);
    for (const o of m.objects.values()) checkRanges(o);
    for (const k of m.kits.values()) for (const o of k.members) checkRanges(o);
    const active = new Set();
    for (const a of m.patrols.values()) {
      check(!active.has(a.objectId), '同一实例只能配置一份巡逻安排');
      active.add(a.objectId);
    }
  });
  hook(L, 'cascade', (d, removed) => {
    for (const a of d.patrols)
      if (removed.objects?.has(a.objectId) || removed.routes.has(a.routeId)) removed.patrols.add(a.id);
    for (const a of d.generators)
      if (
        removed.routes.has(a.routeId) ||
        removed.objects?.has(a.areaId) ||
        removed.objects?.has(a.regionId) ||
        a.pool?.every((r) => (r.type === 'kit' ? removed.kits.has(r.ref) : removed.items?.has(r.ref)))
      )
        removed.generators.add(a.id);
  });
  hook(L, 'detachExtra', (d, removed) => {
    for (const route of d.routes) {
      if (removed.layers?.has(route.layerId)) delete route.layerId;
      for (const p of route.points) if (removed.items?.has(p.actionId)) delete p.actionId;
    }
    for (const r of d.generators) {
      if (removed.layers?.has(r.layerId)) delete r.layerId;
      if (r.skipAreas) r.skipAreas = r.skipAreas.filter((key) => !removed.objects?.has(key));
      r.pool = r.pool.filter((a) => !(a.type === 'kit' ? removed.kits.has(a.ref) : removed.items?.has(a.ref)));
    }
  });
  hook(L, 'reconcile', (s) => {
    const d = s.levelDesign;
    if (!d.patrols.length && !d.generators.length) return;
    const routes = byId(d.routes),
      objects = byId(d.objects),
      gone = new Set();
    for (const r of d.patrols)
      if (objects.get(r.objectId)?.floorId !== routes.get(r.routeId)?.floorId) gone.add(r.id);
    if (gone.size) L.clean(d, { patrols: gone });
    for (const r of d.generators) {
      if (r.skipAreas) r.skipAreas = r.skipAreas.filter((key) => objects.get(key)?.floorId === r.floorId);
      for (const k of ['areaId', 'regionId'])
        if (r[k] && objects.get(r[k])?.floorId !== r.floorId) {
          delete r[k];
          r.enabled = false;
          if (k === 'areaId') r.source = 'point';
          else r.trigger = 'start';
        }
    }
  });
  Object.assign(L, {
    rangeShapes: shapes,
    rangeBlocks: blocks,
    routeModes: travel,
    routeStyles: lines,
    directions,
    spawnSources: sources,
    drawModes: draws,
    spawnTriggers: triggers,
    checkRange,
    rangeList,
    fields,
    flags,
    strings,
    one,
    whole,
    nonnegative
  });
});

(() => {
  const L = window.LD;
  const sense = {
    id: 'sight',
    name: '警戒视野',
    purpose: '视觉',
    shape: 'sector',
    block: 'sight',
    radius: 13,
    arc: 86,
    follow: true,
    angle: 0,
    dx: 0,
    dy: 0,
    color: '#d65b36',
    opacity: 0.22
  };
  const point = (id, x, y, wait = 0, angle) => ({ id, x, y, wait, ...(angle === undefined ? {} : { angle }) });
  L.hook(L, 'sampleExtra', (d) => {
    d.items.find((i) => i.id === 'fish').appearance.ranges = [{ ...sense }];
    d.items.find((i) => i.id === 'ray').appearance.ranges = [
      {
        id: 'sound',
        name: '水声感知',
        purpose: '听觉',
        shape: 'circle',
        block: 'none',
        radius: 5,
        color: '#9061d8',
        opacity: 0.13
      }
    ];
    const route = (id, name, color, points) => ({
      id,
      name,
      color,
      levelId: 'wreck',
      floorId: 'hold',
      layerId: 'hold2',
      mode: 'pingpong',
      style: 'polyline',
      speed: 1.5,
      points
    });
    d.routes.push(
      route('watch', '货舱警戒线', '#cc5036', [
        point('w1', 29, 22, 2, 68),
        point('w2', 36, 22, 2, 120),
        point('w3', 36, 29, 1, 180)
      ]),
      route('engine-watch', '引擎室巡逻', '#bd7430', [
        point('e1', 52, 32, 2, 202),
        point('e2', 45, 32, 2, 190),
        point('e3', 45, 26, 1, 0)
      ])
    );
    d.patrols.push(
      {
        id: 'watch-a',
        levelId: 'wreck',
        name: '货舱值守',
        objectId: 'fish-a',
        routeId: 'watch',
        speedAttr: '移动速度'
      },
      {
        id: 'watch-b',
        levelId: 'wreck',
        name: '引擎室值守',
        objectId: 'fish-b',
        routeId: 'engine-watch',
        offset: 3.5,
        delay: 0,
        speedAttr: '移动速度'
      }
    );
    d.generators.push({
      id: 'supplies',
      levelId: 'wreck',
      floorId: 'hold',
      name: '货舱补给',
      x: 25,
      y: 19,
      source: 'area',
      areaId: 'cargo',
      trigger: 'start',
      pool: [
        { type: 'cap', ref: 'oxygen', weight: 2 },
        { type: 'cap', ref: 'box', weight: 1 }
      ],
      draw: 'weighted',
      min: 2,
      max: 4,
      gap: 4,
      seed: '1962',
      waves: 1,
      avoid: true,
      limit: 5
    });
  });
  const base = { type: 'kapsule-workspace', version: 1, workspace: 'level' };
  L.specialExamples.dynamics = () => ({
    minimal: {
      ...base,
      source: 'dock-watch',
      levels: [{ id: 'dock', name: '码头' }],
      floors: [{ id: 'top', name: '栈桥', levelId: 'dock' }],
      items: [{ id: 'eye', title: '哨兵', appearance: { ranges: [{ ...sense }] } }],
      objects: [{ id: 'eye-a', kind: 'instance', capsuleId: 'eye', x: 2, y: 1 }],
      routes: [
        {
          id: 'pier',
          name: '左舷',
          levelId: 'dock',
          floorId: 'top',
          speed: 2,
          mode: 'pingpong',
          points: [point('one', 2, 1, 1), point('two', 14, 1, 2)]
        }
      ],
      patrols: [{ id: 'guard', objectId: 'eye-a', levelId: 'dock', routeId: 'pier' }],
      generators: [
        {
          id: 'shift',
          name: '换班',
          levelId: 'dock',
          floorId: 'top',
          source: 'point',
          x: 3,
          y: 9,
          trigger: 'timer',
          delay: 8,
          seed: 7,
          pool: [{ type: 'cap', ref: 'eye' }]
        }
      ]
    },
    delta: {
      ...base,
      mode: 'delta',
      source: 'kapsule-wreck',
      patrols: [{ id: 'watch-b', offset: 7 }],
      generators: [{ id: 'supplies', min: 2, max: 2, seed: 'new' }],
      objects: [{ id: 'fish-a', ranges: [{ ...sense, radius: 9 }] }]
    }
  });
  L.aiRules +=
    ' 作用范围放在 items[].appearance.ranges 或对象 ranges，按范围 id 局部覆盖，disabled:true 屏蔽继承。shape 取 circle、ring、sector、rect、capsule、polygon，圆用 radius，环加 inner，扇形加 arc 度数，矩形和胶囊用 w、h，多边形用相对 points。block 取 sight、shot、direct、none。routes 包含 name、levelId、floorId 和至少两个带 id、x、y 的点 points，wait 单位秒，speed 为关卡单位/秒。patrols 将同层 objectId、routeId 和 levelId 关联，每个实例最多一条，start 从 0 计、offset 快进、delay 延迟。generators 用 x、y、levelId、floorId、name、pool、seed，source 为 point、candidates、area、route。pool 项 type 为 cap 或 kit，ref 指向胶囊或工程模板，weight 为正。只生成配置，不把预览写成 objects。';
})();

(() => {
  const L = window.LD;
  // Pull dependencies of a selected rule or route without expanding the contents of every referenced room.
  L.scopeRecords = ({ a, scope, ids, selectedRecords, objects, chosen, included, layerIds, opt }) => {
    const maps = {},
      queue = [];
    const pick = (kind, key) => {
      if (!key || kind === 'levels' || ['items', 'groups', 'levelMedia'].includes(kind)) return;
      if (kind === 'floors') {
        chosen.add(key);
        return;
      }
      if (kind === 'layers') {
        layerIds.add(key);
        return;
      }
      const set = kind === 'objects' ? included : (selectedRecords[kind] ??= new Set());
      if (set.has(key)) return;
      const r = (maps[kind] ??= L.byId(a[kind])).get(key);
      if (!r) return;
      set.add(key);
      if (kind === 'objects') objects.push(r);
      else queue.push([kind, r]);
    };
    if (L.records[scope]) for (const id of ids) pick(scope, id);
    if (!['all', 'levels', 'floors'].includes(scope)) {
      for (const r of a.patrols) if (included.has(r.objectId)) pick('patrols', r.id);
      if (scope === 'areas') for (const r of a.generators) if (included.has(r.areaId)) pick('generators', r.id);
    }
    L.scopeExtra?.({ a, scope, ids, pick, included, layerIds, chosen, opt });
    for (const [kind, r] of queue) {
      if (r.floorId) chosen.add(r.floorId);
      if (r.levelId && !r.floorId) {
        const f = a.floors.find((f) => f.levelId === r.levelId);
        if (f) chosen.add(f.id);
      }
      if (!opt.only)
        L.references(kind, r, (key, id) => {
          if (kind === 'portals' && key === 'portals') return;
          if (key === 'routes' && opt.fullRoutes === false) return;
          pick(key, id);
        });
    }
    for (const f of chosen)
      if (!a.layers.some((l) => l.floorId === f && layerIds.has(l.id))) {
        const layer = a.layers.find((l) => l.floorId === f);
        if (layer) layerIds.add(layer.id);
      }
  };
})();
