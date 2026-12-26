'use strict';
(function levelModel() {
  const L = (window.LD = {});
  // Share the exact local geometry and simulation code with self-contained, read-only files.
  L.readerModules = [levelModel];
  L.readerModule = (factory) => {
    L.readerModules.push(factory);
    factory();
  };
  const collections = ['levels', 'floors', 'layers', 'objects', 'levelMedia'];
  const empty = () => Object.fromEntries(collections.map((k) => [k, []]));
  const id = () =>
    globalThis.crypto.randomUUID?.() ||
    Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(36)).join('-');
  const byId = (rows) => new Map(rows.map((r) => [r.id, r]));
  const layerNames = ['标注', '事件与触发', '路线', '敌人与角色', '道具与交互', '障碍物', '地形', '参考底图'];
  const kinds = {
    instance: '关卡实例',
    area: '区域',
    room: '房间',
    wall: '墙体',
    rect: '矩形',
    ellipse: '椭圆',
    polygon: '多边形',
    line: '直线',
    polyline: '折线',
    curve: '曲线',
    pen: '自由笔',
    arrow: '箭头',
    text: '文本',
    note: '引线标注',
    dimension: '尺寸线',
    image: '图片',
    pin: '图钉',
    background: '底图'
  };
  const uses = ['普通', '可通行空间', '阻挡物', '墙体', '平台', '遮蔽物', '特殊地形', '触发区域', '危险区域'];
  const roles = {
    blockPlayer: '阻挡玩家',
    blockEnemy: '阻挡敌人',
    blockSight: '阻挡视线',
    blockShot: '阻挡投射物'
  };
  const defaults = {
    w: 2,
    h: 2,
    angle: 0,
    shape: 'ellipse',
    display: 'icon',
    label: 'auto',
    glyph: 'diamond',
    color: '#2563eb',
    footprint: true,
    imageId: '',
    use: '普通',
    speed: 1,
    blockPlayer: false,
    blockEnemy: false,
    blockSight: false,
    blockShot: false
  };
  const glyphs = {
    diamond: '菱形',
    circle: '圆点',
    arrow: '方向',
    fish: '鱼',
    ray: '鳐',
    rock: '岩石',
    door: '门',
    chest: '宝箱',
    box: '箱子',
    stairs: '楼梯',
    exit: '出口',
    bottle: '气瓶',
    pin: '图钉',
    star: '星形'
  };
  const attrTypes = {
    text: '文本',
    integer: '整数',
    decimal: '小数',
    boolean: '布尔',
    enum: '枚举',
    capsule: '胶囊引用',
    quantity: '带单位数值',
    range: '数值区间',
    formula: '简单公式'
  };
  const def = (item, color) => ({ ...defaults, ...(color ? { color } : {}), ...item?.appearance });
  const effective = (o, item, color) => {
    const value =
      o.kind === 'instance' ? { ...def(item, color), ...o } : { w: 2, h: 2, angle: 0, color: '#58789a', ...o };
    if (o.ranges && L.rangeList) value.ranges = L.rangeList(o, item);
    return value;
  };
  const attrValue = (o, a) => (Object.hasOwn(o.attrs || {}, a.key) ? o.attrs[a.key] : a.value);
  const title = (o, items) => o.name || items.get(o.capsuleId)?.title || kinds[o.kind];
  const placed = (o) => Number.isFinite(o.x) && Number.isFinite(o.y);
  const mediaUrls = (s) => (s.levelDesign?.levelMedia || []).map((r) => r.data).filter(Boolean);
  const levelDefaults = () => ({ view: 'top', unit: '米', meters: 1, grid: 1, major: 5, updated: Date.now() });
  function addFloor(d, levelId, name, height = 0) {
    const floor = { id: id(), levelId, name, height };
    d.floors.push(floor);
    layerNames.forEach((name, order) => d.layers.push({ id: id(), floorId: floor.id, name, order }));
    return floor;
  }
  function addLevel(d, fields) {
    const level = { id: id(), ...levelDefaults(), ...fields };
    d.levels.push(level);
    addFloor(d, level.id, '空间层 1');
    return level;
  }
  function inside(d, levelId) {
    const floors = d.floors.filter((r) => r.levelId === levelId);
    const ids = new Set(floors.map((r) => r.id));
    const inLevel = (r) => ids.has(r.floorId);
    return { floors, layers: d.layers.filter(inLevel), objects: d.objects.filter(inLevel) };
  }
  const mapId = (ids, key) => {
    if (!ids.has(key)) ids.set(key, id());
    return ids.get(key);
  };
  function replicate(rows, ids = new Map(), keepParent = false) {
    for (const o of rows) mapId(ids, o.id);
    return rows.map((r) => {
      const a = structuredClone(r);
      a.id = ids.get(r.id);
      if (a.floorId) a.floorId = ids.get(r.floorId) || r.floorId;
      if (a.layerId) a.layerId = ids.get(r.layerId) || r.layerId;
      if (a.areaId) a.areaId = ids.get(r.areaId) || (keepParent ? r.areaId : '');
      if (a.bundle) a.bundle = mapId(ids, r.bundle);
      L.rewireObject?.(a, ids);
      return a;
    });
  }
  function copyLevel(d, level, name, mode = 'full', behavior) {
    const next = { ...structuredClone(level), id: id(), name, updated: Date.now(), favorite: false };
    const subset = inside(d, level.id);
    const ids = new Map([[level.id, next.id]]);
    d.levels.push(next);
    for (const f of subset.floors)
      d.floors.push({ ...structuredClone(f), id: mapId(ids, f.id), levelId: next.id });
    for (const l of subset.layers)
      d.layers.push({ ...structuredClone(l), id: mapId(ids, l.id), floorId: ids.get(l.floorId) });
    const objects = subset.objects.filter(
      (o) =>
        mode !== 'terrain' || (o.kind !== 'instance' && !['note', 'text', 'pin', 'dimension'].includes(o.kind))
    );
    L.reserveIds?.(d, level, ids, mode);
    d.objects.push(...replicate(objects, ids));
    L.copyContents?.(d, level, next, ids, mode);
    if (behavior) window.SB.copyOverrides(behavior, ids);
    return next;
  }
  function removeLevel(d, level) {
    const ids = new Set(inside(d, level.id).floors.map((f) => f.id));
    d.levels = d.levels.filter((a) => a.id !== level.id);
    d.floors = d.floors.filter((a) => !ids.has(a.id));
    for (const k of ['layers', 'objects']) d[k] = d[k].filter((a) => !ids.has(a.floorId));
    L.removeContents?.(d, level, ids);
  }
  function usage(s, key) {
    const d = s.levelDesign;
    const floors = byId(d.floors),
      levels = byId(d.levels);
    const rows = d.objects.filter((o) => o.kind === 'instance' && o.capsuleId === key);
    const names = new Set(rows.map((o) => levels.get(floors.get(o.floorId).levelId).name));
    return { rows, names: [...names] };
  }
  function removal(s, owners) {
    const d = s.levelDesign,
      lines = [];
    const changes = [];
    for (const level of d.levels) {
      const { objects } = inside(d, level.id);
      const refs = [level, ...objects].filter((r) => owners.has(r.capsuleId));
      const instances = refs.filter((r) => r.kind === 'instance').length;
      if (refs.length)
        lines.push(
          '关卡「' +
            level.name +
            '」将移除 ' +
            instances +
            ' 个实例，解除 ' +
            (refs.length - instances) +
            ' 处关联'
        );
      for (const r of refs) if (r.kind !== 'instance') changes.push(() => delete r.capsuleId);
    }
    const attributes = [];
    const items = byId(s.items);
    for (const item of s.items) {
      if (owners.has(item.id)) continue;
      for (const a of item.attrs) {
        if (a.type === 'capsule' && owners.has(a.value))
          attributes.push(() => {
            a.value = '';
          });
      }
    }
    for (const o of d.objects) {
      if (!o.attrs || owners.has(o.capsuleId)) continue;
      for (const a of items.get(o.capsuleId)?.attrs || []) {
        if (a.type === 'capsule' && owners.has(o.attrs[a.key]))
          attributes.push(() => {
            o.attrs[a.key] = '';
          });
      }
    }
    if (attributes.length) {
      lines.push('解除 ' + attributes.length + ' 个属性的胶囊引用');
      changes.push(...attributes);
    }
    for (const key of ['recent', 'favorites'])
      if (d[key])
        changes.push(() => {
          d[key] = d[key].filter((id) => !owners.has(id));
        });
    L.extraRemoval?.(s, owners, lines, changes);
    return {
      lines,
      apply() {
        for (const change of changes) change();
        d.objects = d.objects.filter((r) => r.kind !== 'instance' || !owners.has(r.capsuleId));
      }
    };
  }

  const requireValid = (ok, hint) => {
    if (!ok) throw Error(hint);
  };
  const safeId = (x) =>
    typeof x === 'string' && !!x.trim() && !['__proto__', 'prototype', 'constructor'].includes(x);
  const num = (x) => Number.isFinite(x) && Math.abs(x) <= 1e12;
  const positive = (x) => num(x) && x > 0;
  const point = (p) => Array.isArray(p) && p.length === 2 && p.every(num);
  const validPoints = (p, n) => Array.isArray(p) && p.length >= n && p.every(point);
  const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const color = (c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c);
  function checkStyle(o, media, path) {
    requireValid(obj(o), path + ' 缺少表现');
    for (const k of ['w', 'h', 'speed', 'thickness', 'fontSize'])
      if (k in o) requireValid(positive(o[k]), path + ' · ' + k + ' 应为正数');
    for (const k of ['angle', 'order']) if (k in o) requireValid(num(o[k]), path + ' · ' + k + ' 不是有效数值');
    for (const k of ['color', 'fill', 'stroke'])
      if (k in o) requireValid(color(o[k]), path + ' · ' + k + ' 颜色无效');
    for (const k of ['opacity', 'fillOpacity'])
      if (k in o) requireValid(num(o[k]) && o[k] >= 0 && o[k] <= 1, path + ' · 透明度应为 0 至 1');
    for (const k of [...Object.keys(roles), 'footprint', 'flipX', 'flipY', 'hidden', 'locked', 'dashed'])
      if (k in o) requireValid(typeof o[k] === 'boolean', path + ' · ' + k + ' 应为布尔值');
    for (const [k, options] of Object.entries({
      shape: ['rect', 'ellipse', 'capsule', 'diamond'],
      display: ['icon', 'shape', 'image', 'capsule'],
      label: ['always', 'auto', 'selected', 'never'],
      glyph: Object.keys(glyphs),
      use: uses
    }))
      if (k in o) requireValid(options.includes(o[k]), path + ' · ' + k + ' 无效');
    if (o.imageId) requireValid(media.has(o.imageId), path + ' · 找不到图片 ' + o.imageId);
    if (o.crop)
      requireValid(
        Array.isArray(o.crop) &&
          o.crop.length === 4 &&
          o.crop.every((n) => num(n) && n >= 0 && n < 1) &&
          o.crop[0] + o.crop[2] < 1 &&
          o.crop[1] + o.crop[3] < 1,
        path + ' · 裁剪越界'
      );
  }
  function validate(s) {
    const d = s.levelDesign;
    requireValid(obj(d), '缺少关卡设计');
    const maps = { items: byId(s.items) };
    for (const k of ['recent', 'favorites'])
      if (k in d) requireValid(Array.isArray(d[k]) && d[k].every(safeId), '胶囊列表无效');
    for (const k of collections) {
      if (L.records?.[k] && !(k in d)) d[k] = [];
      requireValid(Array.isArray(d[k]) && d[k].every((r) => obj(r) && safeId(r.id)), '关卡设计缺少有效的 ' + k);
      maps[k] = byId(d[k]);
      requireValid(maps[k].size === d[k].length, k + ' 标识重复');
      for (const r of d[k])
        for (const a of ['name', 'notes', 'category', 'folder', 'status', 'group', 'bundle'])
          if (a in r) requireValid(typeof r[a] === 'string', k + ' · ' + a + ' 应为文字');
    }
    const { items, levels, floors, layers, objects, levelMedia } = maps;
    for (const m of levelMedia.values())
      if ('data' in m)
        requireValid(
          typeof m.data === 'string' && /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/]+=*$/.test(m.data),
          '关卡图片格式无效'
        );
    for (const a of items.values()) {
      if (a.appearance) {
        requireValid(
          Object.keys(a.appearance).every((k) => Object.hasOwn(defaults, k) || k === 'ranges'),
          '胶囊关卡表现字段无效'
        );
        checkStyle(a.appearance, levelMedia, '胶囊 ' + a.title);
      }
      for (const attr of a.attrs)
        if (attr.type === 'enum')
          requireValid(
            Array.isArray(attr.options) && attr.options.every((o) => typeof o === 'string'),
            '枚举选项无效'
          );
    }
    const occupied = new Set(d.floors.map((r) => r.levelId)),
      layered = new Set(d.layers.map((r) => r.floorId));
    for (const level of levels.values()) {
      requireValid(
        typeof level.name === 'string' &&
          ['top', 'side'].includes(level.view) &&
          typeof level.unit === 'string' &&
          level.unit.trim() &&
          positive(level.meters) &&
          positive(level.grid) &&
          level.grid >= 0.0001 &&
          Number.isInteger(level.major) &&
          level.major > 0,
        '关卡名称、视角、单位或网格无效'
      );
      requireValid(occupied.has(level.id), '关卡至少保留一个空间层');
      requireValid(!level.capsuleId || items.has(level.capsuleId), '关卡关联的胶囊不存在');
      if (level.boundary) requireValid(validPoints(level.boundary, 3), '关卡边界至少需要三个点');
      if (level.tags)
        requireValid(
          Array.isArray(level.tags) && level.tags.every((t) => typeof t === 'string'),
          '关卡标签无效'
        );
    }
    for (const f of floors.values())
      requireValid(
        levels.has(f.levelId) && layered.has(f.id) && typeof f.name === 'string' && num(f.height),
        '空间层归属、高度、名称或图层无效'
      );
    for (const a of layers.values()) {
      requireValid(floors.has(a.floorId) && typeof a.name === 'string', '图层归属或名称无效');
      checkStyle(a, levelMedia, '图层 ' + a.name);
    }
    for (const a of objects.values()) {
      const path = 'objects[' + a.id + ']';
      requireValid(
        floors.has(a.floorId) && layers.get(a.layerId)?.floorId === a.floorId,
        path + ' 所属图层与空间层不符'
      );
      requireValid(Object.hasOwn(kinds, a.kind), path + ' 未知图形');
      requireValid(
        (num(a.x) && num(a.y)) || (a.x == null && a.y == null),
        path + ' 需要同时给出 x 和 y，或两项都省略以待布置'
      );
      requireValid((a.kind !== 'instance' && !a.capsuleId) || items.has(a.capsuleId), path + ' 找不到胶囊');
      if (a.points)
        requireValid(
          validPoints(a.points, a.kind === 'polygon' || a.kind === 'area' ? 3 : 2),
          path + ' 顶点无效'
        );
      if (a.attrs)
        requireValid(
          obj(a.attrs) && Object.values(a.attrs).every((v) => typeof v === 'string'),
          path + ' 局部属性应为文本键值对'
        );
      const seen = new Set([a.id]);
      for (let o = a; o.areaId;) {
        o = objects.get(o.areaId);
        requireValid(
          o?.kind === 'area' && a.floorId === o.floorId && !seen.has(o.id),
          path + ' 所属区域无效或循环嵌套'
        );
        seen.add(o.id);
      }
      checkStyle(a, levelMedia, path);
    }
    L.validateMore?.(s, maps);
  }
  Object.assign(L, {
    collections,
    empty,
    id,
    byId,
    layerNames,
    kinds,
    uses,
    roles,
    defaults,
    glyphs,
    attrTypes,
    def,
    effective,
    attrValue,
    title,
    placed,
    mediaUrls,
    levelDefaults,
    addFloor,
    addLevel,
    inside,
    mapId,
    replicate,
    copyLevel,
    removeLevel,
    usage,
    removal,
    checkStyle,
    validate,
    requireValid,
    num,
    positive,
    validPoints,
    obj,
    point,
    safeId
  });
})();
