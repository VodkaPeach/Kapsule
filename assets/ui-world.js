'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { check, find } = U;
  const modes = {
    screen: '固定在屏幕',
    follow: '跟随目标',
    world: '世界空间',
    edge: '屏幕边缘指引',
    map: '关卡地图',
    art: '美术地图'
  };
  const masks = { circle: '圆形', rect: '矩形', polygon: '自定义轮廓' };
  const markers = { player: '玩家', goal: '已知目标', item: '物品和交互', enemy: '敌人', exit: '撤离点' };
  U.register(
    'uiWorlds',
    '空间与地图',
    ['mode'],
    [
      'levelId',
      'playerId',
      'journeyId',
      'floorId',
      'objectId',
      'capsuleId',
      'layerId',
      'assetId',
      'occlusion',
      'orientation',
      'zoom',
      'span',
      'shape',
      'points',
      'include',
      'cross',
      'maxDistance',
      'minScale',
      'dx',
      'dy',
      'fog',
      'distance',
      'onlyOffscreen',
      'state',
      'side',
      'camera',
      'names',
      'zoomMin',
      'zoomMax'
    ]
  );
  U.refs.worldId = 'uiWorlds';
  function view(c, config) {
    if (c.readback) {
      const snapshot = find(c.readback.worlds, config.id);
      check(snapshot && !snapshot.error, snapshot?.error || '此画面没有记录关卡位置');
      return { snapshot, level: { meters: snapshot.meters } };
    }
    const p = U.preview(c).world || {},
      s = c.state,
      d = s.levelDesign;
    check(d, '未接入关卡数据');
    const id = config.levelId,
      journeyId = p.journeyId || config.journeyId;
    const key = JSON.stringify([id, journeyId, config.playerId, config.floorId]);
    check(id && find(d.levels, id), '请重新关联关卡');
    if (config.layerId) check(find(d.layers, config.layerId), '关联的图层已不存在');
    if (config.playerId) check(find(d.players, config.playerId), '玩家起点已不存在');
    if (journeyId) check(find(d.journeys, journeyId)?.levelId === id, '玩家路线不属于这张地图');
    if (config.objectId) check(find(d.objects, config.objectId), '目标实例已移除');
    if (c.worlds?.has(key)) return c.worlds.get(key);
    const start = Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : undefined;
    const w = new window.LD.Walk(s, {
      levelId: id,
      playerId: config.playerId || undefined,
      journeyId: journeyId || undefined,
      floorId: config.floorId || undefined,
      vision: true,
      start
    });
    if (Number.isFinite(p.angle)) {
      w.q.angle = p.angle;
      w.version++;
      w.frames[0].sight = window.LD.visibleArea(w.geometry().world, w.q, w.model);
    }
    if (p.seconds > 0) w.advance(Math.min(600, p.seconds), { auto: !!journeyId });
    (c.worlds ??= new Map()).set(key, w);
    return w;
  }
  function mapState(w, r) {
    if (w.snapshot) return { ...w.snapshot };
    const L = window.LD,
      { q, model } = w,
      sc = w.sc,
      obs = w.observe(),
      geo = w.geometry();
    const allow = (o) =>
      o &&
      L.placed(o) &&
      !w.disabled(o) &&
      !q.hidden.has(o.id) &&
      !o.hidden &&
      !w.geometry(o.floorId).sc.layerMap.get(o.layerId)?.hidden;
    const known = r.occlusion !== 'visible' ? L.knownMarkers(w, allow) : new Map();
    const plot = new Map(),
      flags = new Map();
    for (const e of w.rules('interact')) {
      if (!e.responses?.some((v) => v.type === 'give' || v.type === 'resource')) continue;
      if (e.event.objectId) flags.set(e.event.objectId, 'item');
      if (e.event.capsuleId) flags.set(e.event.capsuleId, 'item');
    }
    for (const e of w.d.triggers)
      if (e.responses?.some((a) => ['exit', 'finish', 'escape'].includes(a.type)))
        flags.set(e.event.objectId, 'exit');
    const enemies = new Set(geo.sensors.map((o) => o.id));
    const mark = (o, seen) => {
      if (!allow(o) || (r.layerId && o.layerId !== r.layerId)) return;
      const kind =
        o.ranges?.length || enemies.has(o.id)
          ? 'enemy'
          : flags.get(o.id) ||
            flags.get(o.capsuleId) ||
            (q.known.has(o.id)
              ? w.d.passages.some((e) => e.toId === o.id || e.fromId === o.id)
                ? 'exit'
                : 'goal'
              : 'item');
      const floor = find(w.d.floors, o.floorId);
      if (!floor || floor.levelId !== q.levelId) return;
      const marker = {
        id: o.id,
        capsuleId: o.capsuleId,
        name: sc.name(o),
        kind,
        pos: L.xy(o),
        seen,
        cross: q.floorId !== o.floorId ? floor.name : '',
        floorId: o.floorId
      };
      if (
        r.mode !== 'map' ||
        ((o.capsuleId || q.known.has(o.id) || flags.has(o.id) || o.ranges?.length) &&
          (!r.include || r.include.includes(kind)))
      )
        plot.set(o.id, marker);
    };
    for (const id of obs.visible) mark(w.object(id), true);
    for (const o of known.values()) mark(o, false);
    if (r.cross && r.occlusion !== 'visible' && model.showGoals !== false)
      for (const id of q.known) {
        const o = w.object(id);
        if (o?.floorId !== q.floorId) mark(o, false);
      }
    return { pos: [...q.pos], angle: q.angle, floorId: q.floorId, markers: [...plot.values()], time: q.t };
  }
  function projectWorld(w, r, a, d) {
    const m = mapState(w, r),
      L = window.LD;
    const [x, y] = r.camera || m.pos;
    const scale = (d.w / (r.span || 32)) * (r.zoom || 1);
    const padding = 6,
      mid = [(d.w + d.left - d.right) / 2, (d.h + d.top - d.bottom) / 2];
    const out = [];
    for (const dest of m.markers) {
      if (r.objectId ? r.objectId !== dest.id : !r.capsuleId || r.capsuleId !== dest.capsuleId) continue;
      const distance = L.dist(m.pos, dest.pos) * (w.level.meters || 1);
      if (r.maxDistance > 0 && distance > r.maxDistance) continue;
      const factor =
        r.mode === 'world'
          ? Math.min(1, Math.max(r.minScale ?? 0.4, (r.span || 32) / (distance * 3 + 1)))
          : 1;
      const width = a.w * factor,
        height = a.h * factor;
      const vx = (dest.pos[0] - x) * scale + (r.dx || 0),
        vy = (dest.pos[1] - y) * scale + (r.dy || 0);
      const lenX = Math.max(0, (d.w - d.left - d.right - width) / 2 - padding),
        lenY = Math.max(0, (d.h - d.top - d.bottom - height) / 2 - padding);
      const limit = Math.min(1, vx === 0 ? 1 : lenX / Math.abs(vx), vy === 0 ? 1 : lenY / Math.abs(vy));
      if (r.onlyOffscreen && limit >= 1) continue;
      const edge = r.mode === 'edge' && limit < 1;
      const sample =
        (a.label || dest.name) +
        (r.distance !== false ? ' ' + U.distanceText(distance) : '') +
        (dest.cross ? ' · ' + dest.cross : '');
      out.push({
        x: mid[0] + vx * (edge ? limit : 1),
        y: mid[1] + vy * (edge ? limit : 1),
        w: width,
        h: height,
        objectId: dest.id,
        edge,
        distance,
        sample,
        direction: L.heading([0, 0], [vx, vy]),
        world: true
      });
    }
    return out.sort((a, b) => a.distance - b.distance);
  }
  function applyWorld(c, r, d) {
    const { a } = r;
    if (!a.worldId || a.hidden) return;
    const config = find(c.design.uiWorlds, a.worldId);
    try {
      check(config, '找不到空间关联');
      if (config.mode === 'screen') return;
      if (config.state && !a.states?.includes(config.state)) {
        a.hidden = true;
        return;
      }
      if (config.mode === 'map' || config.mode === 'art') {
        const expanded = c.settings.expandedMap === r.id;
        const cfg = {
          ...config,
          expanded,
          zoom: Math.max(
            config.zoomMin || 0.1,
            Math.min(config.zoomMax || 10, c.settings.mapZoom ?? config.zoom ?? 1)
          )
        };
        if (expanded)
          Object.assign(a, {
            x: d.w / 2,
            y: d.h / 2,
            w: d.w - d.left - d.right - 24,
            h: d.h - d.top - d.bottom - 24,
            z: 1e6,
            clipBox: null,
            angle: 0
          });
        const walk = config.mode === 'map' ? view(c, cfg) : null;
        a.map = walk
          ? mapState(walk, cfg)
          : { markers: [], pos: [0, 0], angle: U.preview(c).world?.angle || 0 };
        a.map.config = cfg;
        if (!walk) check(U.fileFor(c.state, find(c.design.uiAssets, config.assetId)), '缺少美术地图');
        return;
      }
      const list = projectWorld(view(c, config), config, a, d);
      if (!list.length) {
        a.hidden = true;
        a.outOfView = true;
        return;
      }
      Object.assign(a, list[0], { copies: list.slice(1) });
    } catch (e) {
      a.worldError = e.message;
      delete a.map;
      if (!['map', 'art'].includes(config?.mode)) a.hidden = true;
    }
  }
  U.validators.push((s) => {
    for (const r of s.uiDesign.uiWorlds) {
      check(Object.hasOwn(modes, r.mode), '空间模式无效');
      if (r.shape) check(Object.hasOwn(masks, r.shape), '地图遮罩无效');
      if (r.shape === 'polygon')
        check(
          Array.isArray(r.points) &&
            r.points.length >= 3 &&
            r.points.length <= 128 &&
            r.points.every(
              (p) =>
                Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && v >= 0 && v <= 100)
            ),
          '请填写 3 至 128 个轮廓点'
        );
      if (r.include)
        check(
          Array.isArray(r.include) && r.include.every((k) => Object.hasOwn(markers, k)),
          '地图标记不可识别'
        );
      if (r.camera)
        check(
          Array.isArray(r.camera) && r.camera.length === 2 && r.camera.every(Number.isFinite),
          '相机位置无效'
        );
      for (const key of ['zoom', 'span', 'zoomMin', 'zoomMax', 'minScale', 'maxDistance', 'dx', 'dy'])
        if (r[key] != null)
          check(Number.isFinite(r[key]) && (['dx', 'dy'].includes(key) || r[key] >= 0), '空间参数无效');
    }
  });
  U.presenters.push(applyWorld);
  U.inspectors.push((c, rows, add) => {
    for (const r of rows)
      if (r.a.worldError) add('关卡', r, (r.a.label || r.a.type) + ' · ' + r.a.worldError, '未验证');
  });
  Object.assign(U, {
    mapState,
    projectWorld,
    worldView: view,
    worldModes: modes,
    mapMasks: masks,
    mapMarkers: markers,
    distanceText: (d) => Number(d.toFixed(1)) + ' m'
  });
});
