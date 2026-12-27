'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  const base = { w: 975, h: 450, id: '19.5:9', left: 0, right: 0, top: 0, bottom: 0, cut: '无', round: 32 };
  const presets = {
    '19.5:9': [975, 450],
    '16:9': [800, 450],
    '20:9': [1000, 450],
    '4:3': [800, 600],
    '16:10': [960, 600],
    '21:9': [1050, 450],
    '32:9': [1600, 450]
  };
  const rotate = (d) => ({
    ...d,
    w: d.h,
    h: d.w,
    left: d.bottom,
    top: d.left,
    right: d.top,
    bottom: d.right
  });
  const sizeKey = (d) => d.w + 'x' + d.h;
  const builtin = (id) => Object.hasOwn(presets, id) && { ...base, id, w: presets[id][0], h: presets[id][1] };
  function screen(c) {
    const d = c.device || builtin(c.settings?.device) || c.scheme?.screen || base;
    return c.settings?.rotated ? rotate(d) : d;
  }
  const native = (c) => !c.device && !builtin(c.settings?.device);
  const range = {
    base: '通用布局',
    scene: '当前场景',
    pair: '方案搭配',
    device: '仅此设备',
    combo: '完整组合'
  };
  const scopes = Object.keys(range);
  const dim = ['x', 'y', 'w', 'h', 'hitW', 'hitH', 'dx', 'dy', 'font', 'radius'];
  const legacyKeys = [...dim, 'alpha', 'angle'];
  const fields = {
    object: ['imageMode', 'interaction'],
    number: [...legacyKeys, 'z', 'anchor', 'minW', 'minH', 'maxW', 'maxH', 'limit', 'stroke'],
    boolean: ['hidden', 'locked', 'scale', 'ratio', 'noText', 'shadow', 'gradient'],
    string: [
      'label',
      'sample',
      'icon',
      'color',
      'line',
      'family',
      'relative',
      'widthMode',
      'heightMode',
      'tint',
      'worldId',
      'displayId',
      'copyId',
      'variant',
      'assetId',
      'fontId'
    ]
  };
  const properties = Object.values(fields).flat();
  function identity(c, n, scope, d = screen(c)) {
    const pair = scope === 'pair' || scope === 'combo';
    const scene = scope === 'scene' || scope === 'combo';
    const device = scope === 'device' || scope === 'combo';
    if ((pair && !(c.sheet && c.scheme)) || (scene && !c.game)) return;
    const key = { nodeId: n.id, kind: n.pageId ? 'page' : n.hud ? 'hud' : 'control', scope };
    if (n.pageId) key.pageId = n.pageId;
    if (pair || (n.hud && !n.pageId)) key.uiId = c.sheet?.id;
    if (pair || !n.hud) key.planId = c.scheme?.id;
    if (scene) key.gameId = c.game.id;
    if (device) {
      key.deviceId = c.device?.id || builtin(c.settings?.device)?.id || '@' + sizeKey(d);
      if (c.settings?.rotated && !native(c)) key.rotated = true;
    }
    return key;
  }
  const keyOf = (a) =>
    JSON.stringify([a.kind, a.nodeId, a.scope, a.uiId, a.planId, a.gameId, a.deviceId, a.rotated, a.pageId]);
  // Build once per read context. The index is transient and never stored in the project.
  const cache = new WeakMap();
  function rows(c) {
    const list = c.design.uiLayouts;
    const entry = cache.get(list);
    if (!entry || entry.index.size !== list.length) {
      c.index = new Map();
      c.births = new Map();
      for (const r of c.design.uiLayouts) {
        c.index.set(keyOf(r), r);
        if (r.created) c.births.set(ownerKey(r), r);
      }
      cache.set(list, { index: c.index, births: c.births });
    } else {
      c.index = entry.index;
      c.births = entry.births;
    }
    return c.index;
  }
  const ownerKey = (a) =>
    JSON.stringify([a.kind, a.pageId || (a.kind === 'hud' ? a.uiId : a.planId), a.nodeId]);
  function layer(c, n, scope, create = false, d = screen(c)) {
    if (scope === 'base') return;
    const key = identity(c, n, scope, d);
    if (!key) return;
    const index = rows(c),
      token = keyOf(key);
    if (create && !index.has(token)) {
      const r = { id: U.uid(), ...key, values: {} };
      c.design.uiLayouts.push(r);
      index.set(token, r);
    }
    return index.get(token);
  }
  function exists(c, n, depth = 0) {
    rows(c);
    const r = c.births.get(ownerKey(identity(c, n, 'base')));
    if (r && layer(c, n, r.scope) !== r) return false;
    if (!n.parentId) return true;
    const parent = U.find(U.nodeOwner(c, n).nodes, n.parentId);
    return !!parent && depth < 32 && exists(c, parent, depth + 1);
  }
  function visibleNodes(c) {
    const list = U.nodes(c);
    return c.design.uiLayouts.length ? list.filter((n) => exists(c, n)) : list;
  }
  function add(c, n, scope = 'base') {
    if (n.hud && !n.pageId && c.settings.page && U.find(c.design.uiPages, c.settings.page))
      n.pageId = c.settings.page;
    U.check(identity(c, n, scope), '请先选择场景或方案');
    const list = (U.nodeOwner(c, n).nodes ??= []);
    // A newly drawn container starts behind the elements it will hold.
    if (n.hud && n.type === '容器') list.unshift(n);
    else list.push(n);
    delete c.hudKeys;
    if (scope !== 'base') {
      const row = layer(c, n, scope, true);
      row.created = true;
      c.births.set(ownerKey(row), row);
    }
  }
  function values(c, n, scope, d) {
    if (scope === 'base') return n;
    const patch = layer(c, n, scope, false, d)?.values;
    if (scope !== 'device' || !native(c)) return patch;
    const legacy = n.overrides?.[sizeKey(d)];
    return legacy && patch ? { ...legacy, ...patch } : legacy || patch;
  }
  function viewport(d, n, parent) {
    if (parent && n.relative === 'parent') return parent;
    const safe = n.relative !== 'screen';
    const left = safe ? d.left : 0,
      top = safe ? d.top : 0;
    const width = d.w - left - (safe ? d.right : 0);
    const w = n.limit ? Math.min(width, n.limit) : width;
    return { x: left + (width - w) / 2, y: top, w, h: d.h - top - (safe ? d.bottom : 0) };
  }
  function bounds(a) {
    const angle = ((a.angle || 0) * Math.PI) / 180;
    const cos = Math.abs(Math.cos(angle)),
      sin = Math.abs(Math.sin(angle));
    const width = a.w * cos + a.h * sin,
      height = a.h * cos + a.w * sin;
    return [a.x - width / 2, a.y - height / 2, a.x + width / 2, a.y + height / 2];
  }
  const anchor = (box, i = 4) => [box.x + (box.w * (i % 3)) / 2, box.y + (box.h * Math.floor(i / 3)) / 2];
  function transform(n, d, parent) {
    const ref = n.ref || base;
    const from = viewport(ref, n, n.parentRef),
      to = viewport(d, n, parent);
    const scale = n.scale ? Math.min(d.w / ref.w, d.h / ref.h) : 1;
    const a = anchor(from, n.anchor),
      b = anchor(to, n.anchor);
    return { from, to, scale, a, b };
  }
  function measure(n, key, v, t, inverse = false) {
    const { from, to, scale, a, b } = t;
    if (key === 'x' || key === 'y') {
      const i = key === 'x' ? 0 : 1;
      return inverse ? a[i] + (v - b[i]) / scale : b[i] + (v - a[i]) * scale;
    }
    if (key === 'w' || key === 'h') {
      const mode = key === 'w' ? n.widthMode : n.heightMode;
      if (mode === 'percent') return v * (inverse ? from[key] / to[key] : to[key] / from[key]);
      if (mode === 'fill') return v + (inverse ? from[key] - to[key] : to[key] - from[key]);
      if (mode === 'content' && !inverse)
        return (
          (key === 'w' ? Array.from(String(n.label || n.sample || n.type)).length + 1 : 1.6) * n.font * scale
        );
    }
    if (dim.includes(key)) return inverse ? v / scale : v * scale;
    return v;
  }
  function parentBox(c, n, d, depth) {
    if (!n.parentId || depth > 32) return;
    const parent = U.find(U.nodeOwner(c, n)?.nodes, n.parentId);
    if (!parent) return;
    const p = project(c, parent, d, false, depth + 1);
    return {
      x: p.x - p.w / 2,
      y: p.y - p.h / 2,
      w: p.w,
      h: p.h,
      hidden: p.hidden,
      locked: p.locked,
      arrange: p.arrange,
      clipBox: p.clipBox
    };
  }
  function project(c, n, d = screen(c), clean = false, depth = 0, measuring) {
    const out = U.defaults ? U.defaults(c, n, d, clean) : { ...n };
    if (!clean && c.design.uiLayouts.length) {
      for (const k of ['scene', 'pair']) Object.assign(out, values(c, n, k, d));
    }
    const device = !clean && values(c, n, 'device', d);
    const combo = !clean && c.design.uiLayouts.length && values(c, n, 'combo', d);
    const raw = device || combo ? { ...out, ...device, ...combo } : out;
    const parent = measuring || parentBox(c, n, d, depth);
    const t = transform(raw, d, parent);
    for (const key of dim) out[key] = measure(raw, key, out[key], t);
    // The old width/height overrides and named device values use screen pixels.
    Object.assign(out, device || {}, combo || {});
    out.w = Math.max(out.minW || 1, Math.min(out.maxW || Infinity, out.w));
    out.h = Math.max(out.minH || 1, Math.min(out.maxH || Infinity, out.h));
    if (parent?.hidden || out.variantOmitted) out.hidden = true;
    if (parent?.locked) out.locked = true;
    if (out.assetId) U.resourceView(c, out, d);
    if (parent && !measuring) U.arrangeChild?.(c, n, out, parent, d, clean, depth);
    return out;
  }
  function history(c, n, key, d = screen(c)) {
    const out = [],
      current = project(c, n, d);
    const t = transform(current, d, parentBox(c, n, d, 0));
    for (const scope of scopes) {
      const row = scope === 'base' && U.defaults ? U.defaults(c, n, d, false) : values(c, n, scope, d);
      if (!row || !Object.hasOwn(row, key)) continue;
      const value = ['device', 'combo'].includes(scope) ? row[key] : measure(current, key, row[key], t);
      out.push({ scope, value });
    }
    return out;
  }
  function mask(c, n, keys, scope, d = screen(c)) {
    return scopes
      .slice(scopes.indexOf(scope) + 1)
      .reverse()
      .find((k) => {
        const row = values(c, n, k, d);
        return row && keys.some((key) => Object.hasOwn(row, key));
      });
  }
  // A horizontal drag must leave the vertical position inherited.
  const changed = (a, patch) =>
    Object.fromEntries(
      Object.entries(patch).filter(([k, v]) =>
        typeof v === 'number' && typeof a[k] === 'number' ? Math.abs(v - a[k]) > 1e-7 : v !== a[k]
      )
    );
  function edit(c, n, patch, scope = 'base', d = screen(c)) {
    U.check(scopes.includes(scope) && identity(c, n, scope, d), '编辑范围不完整');
    const resolved = { ...project(c, n, d), ...patch };
    if (Object.hasOwn(patch, 'icon') && !Object.hasOwn(patch, 'assetId') && resolved.assetId)
      patch = { ...patch, assetId: '' };
    const t = transform(resolved, d, parentBox(c, n, d, 0));
    for (const [key, value] of Object.entries(patch)) {
      U.check(properties.includes(key), '不支持的布局覆盖');
      const v = scope === 'device' || scope === 'combo' ? value : measure(resolved, key, value, t, true);
      if (scope === 'base') {
        n[key] = v;
        if (U.linked?.(n) && !(n.ownProps || []).includes(key)) (n.ownProps ??= []).push(key);
      } else if (scope === 'device' && native(c) && legacyKeys.includes(key)) {
        ((n.overrides ??= {})[sizeKey(d)] ??= {})[key] = v;
      } else layer(c, n, scope, true, d).values[key] = v;
    }
  }
  function clear(c, n, scope, key) {
    if (scope === 'base') {
      if (n.ownProps) n.ownProps = key ? n.ownProps.filter((k) => k !== key) : [];
      return;
    }
    if (scope === 'device' && native(c)) {
      const size = sizeKey(screen(c)),
        old = n.overrides?.[size];
      if (old && key) delete old[key];
      if (old && (!key || !Object.keys(old).length)) delete n.overrides[size];
    }
    const row = layer(c, n, scope);
    if (!row) return;
    if (key) delete row.values[key];
    else row.values = {};
    if (!Object.keys(row.values).length && !row.created) {
      c.design.uiLayouts.splice(c.design.uiLayouts.indexOf(row), 1);
      c.index.delete(keyOf(row));
    }
  }
  function split(c) {
    U.check(c.device, '请先选择独立设备');
    for (const n of U.nodes(c)) {
      const legacy = n.overrides?.[sizeKey(screen(c))];
      if (!legacy) continue;
      const row = layer(c, n, 'device', true);
      row.values = { ...legacy, ...row.values };
    }
  }
  Object.assign(U, {
    base,
    presets,
    screen,
    rotate,
    viewport,
    anchor,
    native,
    sizeKey,
    range,
    scopes,
    identity,
    bounds,
    properties,
    changed,
    edit,
    layer,
    mask,
    clear,
    split,
    project,
    history,
    values,
    exists,
    visibleNodes,
    add,
    keyOf,
    ownerKey
  });
  const goodColor = (v) => !v || /^#[\da-f]{6}$/i.test(v);
  function validateValue(key, v, hasMedia) {
    U.check(
      fields[typeof v]?.includes(key) && (typeof v !== 'number' || Number.isFinite(v)),
      '布局覆盖字段无效'
    );
    if (['w', 'h', 'font', 'hitW', 'hitH'].includes(key)) U.check(v > 0, '尺寸覆盖无效');
    if (['radius', 'stroke', 'limit', 'minW', 'minH', 'maxW', 'maxH'].includes(key))
      U.check(v >= 0, '范围无效');
    if (key === 'anchor') U.check(Number.isInteger(v) && v >= 0 && v <= 8, '锚点无效');
    if (key === 'alpha') U.check(v >= 0 && v <= 100, '透明度覆盖无效');
    if (['line', 'color', 'tint'].includes(key)) U.check(goodColor(v), '颜色覆盖无效');
    if (key === 'interaction') U.validateInteraction(v);
    if (key === 'imageMode') U.validateMode(v);
    if (key === 'icon') U.check(!v || hasMedia(v), '图标引用无效');
    if (key === 'relative') U.check(['safe', 'screen', 'parent'].includes(v), '位置参考无效');
    if (['heightMode', 'widthMode'].includes(key))
      U.check(['fixed', 'percent', 'fill', 'content'].includes(v), '尺寸模式无效');
  }
  function validateLayouts(state, hasMedia) {
    const { uiPlans, gameScenes, uiDevices, uiLayouts } = state.uiDesign;
    const capsules = new Set(state.items.map((r) => r.id)),
      owners = new Map();
    const nodeKey = (kind, id) => JSON.stringify([kind, id]);
    for (const [kind, rows] of [
      ['control', U.plans(state)],
      ['hud', uiPlans],
      ['page', state.uiDesign.uiPages || []]
    ])
      for (const p of rows) {
        const list = (p.sourceId ? U.find(U.plans(state), p.sourceId) : p).nodes || [];
        const index = new Map(list.filter((n) => !!n.hud === (kind !== 'control')).map((n) => [n.id, n]));
        owners.set(nodeKey(kind, p.id), index);
        for (const n of index.values()) {
          U.check(!n.capsuleId || capsules.has(n.capsuleId), '胶囊引用无效');
          if (n.parentRef)
            U.check(
              [n.parentRef.x, n.parentRef.y, n.parentRef.w, n.parentRef.h].every(Number.isFinite) &&
                n.parentRef.w > 0 &&
                n.parentRef.h > 0,
              '父容器参考尺寸无效'
            );
          let depth = 0;
          for (let child = n; child.parentId; child = index.get(child.parentId))
            U.check(
              index.get(child.parentId)?.type === '容器' && ++depth <= 32,
              '父容器缺失、循环或嵌套过深'
            );
          for (const k of [
            'tint',
            'stroke',
            'relative',
            'widthMode',
            'heightMode',
            'limit',
            'minW',
            'minH',
            'maxW',
            'maxH',
            'imageMode',
            'assetId',
            'fontId',
            'z'
          ])
            if (n[k] != null) validateValue(k, n[k], hasMedia);
        }
      }
    const seen = new Set(),
      births = new Set();
    for (const r of uiLayouts) {
      const { kind, uiId, planId, gameId, deviceId, scope } = r;
      const pair = scope === 'pair' || scope === 'combo';
      const hud = kind === 'hud';
      U.check(
        ['control', 'hud', 'page'].includes(kind) &&
          !!r.pageId === (kind === 'page') &&
          scopes.slice(1).includes(scope) &&
          !!uiId === (hud || pair) &&
          !!planId === (kind === 'control' || pair) &&
          (!uiId || U.find(uiPlans, uiId)) &&
          (!planId || U.find(U.plans(state), planId)) &&
          owners.get(nodeKey(kind, r.pageId || (hud ? uiId : planId)))?.has(r.nodeId) &&
          !!gameId === (scope === 'scene' || scope === 'combo') &&
          (!gameId || U.find(gameScenes, gameId)) &&
          !!deviceId === (scope === 'device' || scope === 'combo') &&
          (!deviceId ||
            U.find(uiDevices, deviceId) ||
            builtin(deviceId) ||
            /^@\d+(\.\d+)?x\d+(\.\d+)?$/.test(deviceId)) &&
          (!Object.hasOwn(r, 'rotated') || (deviceId && r.rotated === true)),
        '布局覆盖引用无效'
      );
      U.check(!seen.has(keyOf(r)) && U.plain(r.values), '重复或无效的布局覆盖');
      seen.add(keyOf(r));
      if (r.created) {
        U.check(r.created === true && !births.has(ownerKey(r)), '重复的新增范围');
        births.add(ownerKey(r));
      }
      for (const [key, value] of Object.entries(r.values)) validateValue(key, value, hasMedia);
    }
  }
  U.validateValue = validateValue;
  U.validateLayouts = validateLayouts;
});
