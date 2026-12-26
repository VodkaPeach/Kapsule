'use strict';
window.LD.readerModule(() => {
  const L = window.LD;
  const { byId, requireValid: check, safeId, point, num, positive, obj } = L;
  const records = {};
  const entries = () => Object.entries(records);
  function register(name, spec) {
    records[name] = spec;
    L.collections.push(name);
  }
  // Modules append independent paint / validation passes or claim a particular view or gesture.
  function hook(target, name, fn, kind = 'after') {
    const before = target[name];
    if (!before) {
      target[name] = fn;
      return;
    }
    if (kind === 'first') target[name] = (...a) => fn(...a) || before(...a);
    else if (kind === 'html') target[name] = (...a) => (before(...a) || '') + (fn(...a) || '');
    else
      target[name] = (...a) => {
        before(...a);
        return fn(...a);
      };
  }
  const levelOf = (maps, o) => maps.floors.get(o?.floorId)?.levelId;
  function remap(r, refs, ref) {
    for (const [key, k] of Object.entries(refs || {})) if (r[key]) r[key] = ref(k, r[key]);
  }
  function translateExtra(k, r, ref) {
    const v = records[k];
    if (!v) return;
    if (!v.project && r.levelId) r.levelId = ref('levels', r.levelId);
    remap(r, v.refs, ref);
    v.rewrite?.(r, ref);
  }
  function references(k, r, visit) {
    const ref = (kind, id) => {
      visit(kind, id);
      return id;
    };
    ref.maybe = ref;
    translateExtra(k, structuredClone(r), ref);
  }
  const memberRefs = { capsuleId: 'items', imageId: 'levelMedia' };
  const passageRefs = { from: 'objects', to: 'objects', doorId: 'objects', capsuleId: 'items' };
  const passageValid = (r, objects, level, id) => {
    const a = objects.get(r.from),
      b = objects.get(r.to);
    check(
      a?.kind === 'area' && b?.kind === 'area' && a !== b && level(a) && level(b),
      '通路须连接本关两个不同区域 · ' + id
    );
    if (r.doorId) check(objects.has(r.doorId) && level(objects.get(r.doorId)), '通路关联对象不存在 · ' + id);
    check(!('cost' in r) || (num(r.cost) && r.cost >= 0), '通行成本应为非负数');
    check(!r.initial || ['open', 'closed', 'locked'].includes(r.initial), '通路初始状态无效');
    if ('oneWay' in r) check(typeof r.oneWay === 'boolean', '通路方向无效');
  };
  const requireList = (a, label) =>
    check(
      Array.isArray(a) && a.every((x) => obj(x) && safeId(x.id)) && byId(a).size === a.length,
      label + ' 缺少标识或重复'
    );
  const matchesLevel = (r, maps) => (o) => levelOf(maps, o) === r.levelId;
  register('passages', {
    label: '通路',
    optional: ['doorId', 'capsuleId', 'cost', 'initial', 'type', 'notes', 'condition', 'oneWay'],
    refs: passageRefs,
    verify(r, maps) {
      passageValid(r, maps.objects, matchesLevel(r, maps), r.name || r.id);
    },
    include: (r, q) => q.included.has(r.from) && q.included.has(r.to)
  });
  register('portals', {
    label: '出入口',
    optional: [
      'areaId',
      'objectId',
      'targetId',
      'targetName',
      'unresolved',
      'mode',
      'condition',
      'notes',
      'returnable'
    ],
    refs: { floorId: 'floors', areaId: 'objects', objectId: 'objects' },
    rewrite(r, ref) {
      if (r.targetId) {
        const target = (ref.maybe || ref)('portals', r.targetId);
        if (target) r.targetId = target;
        else {
          r.unresolved = r.targetId;
          r.targetId = '';
          r.enabled = false;
        }
      }
    },
    verify(r, maps) {
      check(levelOf(maps, r) === r.levelId && L.placed(r), '出入口应指定本关空间层和位置');
      if (r.areaId)
        check(
          maps.objects.get(r.areaId)?.kind === 'area' && maps.objects.get(r.areaId).floorId === r.floorId,
          '出入口所属区域无效'
        );
      if (r.objectId) check(maps.objects.get(r.objectId)?.floorId === r.floorId, '出入口关联对象不在该空间层');
      if (r.targetId)
        check(
          maps.portals.has(r.targetId) && maps.portals.get(r.targetId).levelId !== r.levelId,
          '出入口的目标须在另一关卡'
        );
      if (r.enabled) check(!!r.targetId, '请先指定连接目标');
      for (const k of ['enabled', 'returnable'])
        if (k in r) check(typeof r[k] === 'boolean', '连接开关应为布尔值');
    },
    include: (r, q) =>
      q.chosen.has(r.floorId) &&
      (!r.areaId || q.included.has(r.areaId)) &&
      (!r.objectId || q.included.has(r.objectId))
  });
  register('kits', {
    label: '组合模板',
    project: true,
    rewrite(r, ref) {
      for (const o of r.members || []) {
        remap(o, memberRefs, ref);
        for (const key of o.refAttrs || []) if (o.attrs?.[key]) o.attrs[key] = ref('items', o.attrs[key]);
        L.translateMember?.(o, ref);
      }
      for (const a of r.links || []) remap(a, { capsuleId: 'items' }, ref);
    },
    verify(r, maps) {
      requireList(r.members, '组合模板');
      check(r.members.length > 0, '模板没有内容');
      const members = byId(r.members);
      for (const o of r.members) {
        check(L.placed(o) && Object.hasOwn(L.kinds, o.kind), '模板对象缺少位置或对象种类');
        check(!o.areaId || members.get(o.areaId)?.kind === 'area', '模板区域无效');
        if (o.kind === 'instance') check(maps.items.has(o.capsuleId), '模板胶囊缺失');
        const seen = new Set([o.id]);
        for (let a = o; a.areaId;) {
          a = members.get(a.areaId);
          check(a && !seen.has(a.id), '模板区域循环嵌套');
          seen.add(a.id);
        }
        L.checkStyle(o, maps.levelMedia, '组合模板');
        check(!o.points || L.validPoints(o.points, 2), '模板顶点无效');
      }
      requireList(r.links || [], '模板通路');
      for (const p of r.links || []) passageValid(p, members, () => true, p.id);
    }
  });
  register('palettes', {
    label: '关卡快捷栏',
    project: true,
    rewrite(r, ref) {
      for (const slot of r.slots || [])
        if (slot) slot.ref = ref(slot.type === 'kit' ? 'kits' : 'items', slot.ref);
    },
    verify(r) {
      check(
        Array.isArray(r.slots) &&
          r.slots.length <= 9 &&
          r.slots.every((slot) => slot === null || (['cap', 'kit'].includes(slot?.type) && safeId(slot.ref))),
        '快捷栏最多容纳九个有效引用'
      );
    }
  });
  register('bookmarks', {
    label: '空间书签',
    refs: { floorId: 'floors' },
    verify(r, m) {
      check(levelOf(m, r) === r.levelId && L.placed(r) && positive(r.z), '书签视口无效');
    },
    include: (r, q) => q.chosen.has(r.floorId)
  });
  register('schemes', {
    label: '图层显示方案',
    refs: { floorId: 'floors' },
    rewrite(r, ref) {
      for (const a of r.states || []) a.id = ref('layers', a.id);
    },
    verify(r, m) {
      requireList(r.states, '图层显示方案');
      check(
        levelOf(m, r) === r.levelId &&
          r.states.every(
            (a) =>
              m.layers.get(a.id)?.floorId === r.floorId &&
              typeof a.hidden === 'boolean' &&
              (!('opacity' in a) || (num(a.opacity) && a.opacity >= 0 && a.opacity <= 1))
          ),
        '图层显示方案无效'
      );
    },
    include: (r, q) => ['all', 'levels', 'floors'].includes(q.scope) && q.chosen.has(r.floorId)
  });
  register('filters', {
    label: '筛选条件',
    refs: { capsuleId: 'items', floorId: 'floors', groupId: 'groups', layerId: 'layers', areaId: 'objects' },
    verify(r, m) {
      if (r.floorId) check(m.floors.get(r.floorId)?.levelId === r.levelId, '筛选范围不在本关');
    }
  });
  register('versions', {
    label: '关卡快照',
    history: true,
    rewrite(r, ref) {
      // Historical IDs stay in the captured design. Only translate its live bindings.
      for (const [kind, list] of Object.entries(r.aliases || {}))
        for (const x of list) {
          if (x.live) x.live = (ref.maybe || ref)(kind, x.live) || '';
        }
    },
    verify(r) {
      const v = r.saved;
      check(
        obj(v) &&
          v.levels?.length === 1 &&
          obj(r.aliases) &&
          Array.isArray(v.items) &&
          Array.isArray(v.groups) &&
          Number.isFinite(r.time),
        '快照内容不完整'
      );
      check(
        !Object.keys(records).some((k) => records[k].history && v[k]?.length) &&
          !v.levelMedia?.some((m) => m.data),
        '快照不能嵌套历史或内嵌图片'
      );
      for (const [kind, list] of Object.entries(r.aliases))
        check(
          [...L.collections, 'items', 'groups'].includes(kind) &&
            Array.isArray(list) &&
            list.every((a) => safeId(a.id) && (!a.live || safeId(a.live))),
          '快照历史对应无效'
        );
      L.validate({ items: v.items, groups: v.groups, levelDesign: structuredClone(v) });
    }
  });
  function validateMore(s, maps) {
    maps.groups = byId(s.groups || []);
    for (const o of [...maps.objects.values(), ...maps.levels.values()])
      if (o.node) check(point(o.node), '拓扑位置无效');
    for (const [k, v] of entries())
      for (const r of maps[k].values()) {
        if (!v.project) check(maps.levels.has(r.levelId), v.label + ' 所属关卡无效');
        if (!v.anonymous) check(typeof r.name === 'string' && r.name.trim(), v.label + ' 需要名称');
        v.verify?.(r, maps, s);
        if (!v.history && !v.weak)
          references(k, r, (type, id) => check(maps[type]?.has(id), v.label + ' · 找不到引用 ' + id));
      }
  }
  function reserveIds(d, level, ids, mode) {
    for (const [k, v] of entries()) {
      if (v.project || v.history || mode === 'terrain' || (mode === 'layout' && v.logic)) continue;
      for (const r of d[k]) if (r.levelId === level.id) L.mapId(ids, r.id);
    }
  }
  function copyContents(d, level, next, ids, mode) {
    if (level.node) next.node = [level.node[0] + 12, level.node[1] + 12];
    for (const [k, v] of entries()) {
      if (v.project || v.history) continue;
      for (const r of d[k].slice())
        if (r.levelId === level.id && ids.has(r.id)) {
          const a = structuredClone(r);
          a.id = ids.get(r.id);
          const redirect = (type, key) =>
            ['items', 'groups', 'levelMedia', 'kits'].includes(type) ? key : ids.get(key) || key;
          translateExtra(k, a, redirect);
          if (k === 'portals' && a.targetId) a.enabled = false;
          v.onCopy?.(a, mode);
          d[k].push(a);
        }
    }
  }
  function exportExtra(q) {
    const { a, out, scope, levels, opt, used, media } = q;
    const whole = scope === 'all' || scope === 'levels';
    const more = {};
    const gather = (k, id) => {
      if (k === 'items') used.add(id);
      else if (k === 'levelMedia') media.add(id);
      else if (k === 'groups') q.groups.add(id);
      else if (records[k]?.project) (more[k] ??= new Set()).add(id);
    };
    for (const [k, v] of entries()) {
      out[k] = a[k].filter(
        (r) =>
          q.selectedRecords?.[k]?.has(r.id) ||
          (v.project ? scope === 'all' : levels.has(r.levelId) && (whole || v.include?.(r, q)))
      );
      if (v.history && !opt.history && scope !== k) out[k] = [];
      for (const r of out[k]) references(k, r, gather);
    }
    for (const [k, keys] of Object.entries(more)) {
      const included = new Set(out[k].map((r) => r.id));
      for (const r of a[k])
        if (keys.has(r.id) && !included.has(r.id)) {
          out[k].push(r);
          references(k, r, gather);
        }
    }
    const ports = byId(a.portals),
      names = byId(a.levels);
    const targetIds = new Set(out.portals.map((r) => r.id));
    for (const p of out.portals)
      if (p.targetId && !targetIds.has(p.targetId)) {
        const dest = ports.get(p.targetId);
        p.targetName = names.get(dest?.levelId)?.name + ' · ' + dest?.name;
      }
    if (!whole)
      for (const r of out.passages)
        if (r.doorId && !q.included.has(r.doorId)) {
          r.doorName = a.objects.find((o) => o.id === r.doorId)?.name || r.doorId;
          delete r.doorId;
        }
    for (const kit of out.kits) for (const o of kit.members) if (o.imageId) media.add(o.imageId);
  }
  function detach(d, removed) {
    const pending = removed.objects || new Set(),
      caps = removed.items || new Set();
    const still = (k) => new Set(d[k].filter((r) => !removed[k]?.has(r.id)).map((r) => r.id));
    const ports = still('portals');
    for (const p of d.portals) {
      if (p.targetId && !ports.has(p.targetId)) {
        p.unresolved = p.targetId;
        p.enabled = false;
        p.targetId = '';
      }
      if (pending.has(p.areaId)) p.areaId = '';
      if (pending.has(p.objectId)) p.objectId = '';
    }
    for (const p of d.passages) {
      if (pending.has(p.doorId)) p.doorId = '';
      if (caps.has(p.capsuleId)) p.capsuleId = '';
    }
    for (const s of d.schemes) s.states = s.states.filter((a) => !removed.layers?.has(a.id));
    for (const f of d.filters)
      for (const [key, type] of Object.entries(records.filters.refs))
        if (removed[type]?.has(f[key])) f[key] = '';
    for (const bar of d.palettes)
      bar.slots = bar.slots.map((slot) =>
        slot && (slot.type === 'kit' ? removed.kits : caps)?.has(slot.ref) ? null : slot
      );
    for (const a of d.kits) {
      for (const o of a.members) {
        if (caps.has(o.capsuleId)) {
          if (o.kind === 'instance') {
            o.kind = 'rect';
            o.name ||= '已解除的胶囊';
            delete o.attrs;
          }
          delete o.capsuleId;
        }
        for (const key of o.refAttrs || []) if (caps.has(o.attrs?.[key])) o.attrs[key] = '';
      }
      for (const p of a.links || []) if (caps.has(p.capsuleId)) p.capsuleId = '';
    }
    L.detachExtra?.(d, removed);
  }
  function markRemoved(d, removed, replace) {
    for (const [k, v] of entries()) {
      removed[k] ??= new Set();
      for (const r of d[k])
        if (
          removed.levels?.has(r.levelId) ||
          (removed.floors?.has(r.floorId) && k !== 'filters') ||
          (k === 'passages' && (removed.objects?.has(r.from) || removed.objects?.has(r.to))) ||
          (!v.project && !v.history && replace?.levels.has(r.levelId) && !replace[k].has(r.id))
        )
          removed[k].add(r.id);
    }
    L.cascade?.(d, removed);
    detach(d, removed);
  }
  function clean(d, removed) {
    markRemoved(d, removed);
    for (const [k] of entries()) d[k] = d[k].filter((r) => !removed[k].has(r.id));
  }
  function removeExtra(ctx, removed) {
    const { out, opt, included, d } = ctx;
    const replace = opt.mode === 'replace' && d.workspace === 'level';
    for (const [k, v] of entries())
      if (v.history)
        for (const r of out[k]) {
          if (!removed.levels.has(r.levelId) && !d.delete?.[k]?.length) removed[k].delete(r.id);
        }
    markRemoved(out, removed, replace ? included : null);
  }
  function extraRemoval(s, items, lines, changes) {
    const d = s.levelDesign;
    let n = 0;
    for (const [k, v] of entries())
      if (!v.history)
        for (const r of d[k])
          references(k, r, (kind, id) => {
            if (kind === 'items' && items.has(id)) n++;
          });
    if (n) lines.push('解除通路、模板、快捷栏或配置中的 ' + n + ' 处引用，模板实例保留为图形');
    const objects = new Set(
      d.objects.filter((o) => o.kind === 'instance' && items.has(o.capsuleId)).map((o) => o.id)
    );
    changes.push(() => clean(d, { items, objects }));
  }
  Object.assign(L, {
    records,
    register,
    hook,
    levelOf,
    remap,
    translateExtra,
    references,
    validateMore,
    reserveIds,
    copyContents,
    exportExtra,
    removeExtra,
    extraRemoval,
    clean,
    requireList,
    eraseExtra: (d, objects) => clean(d, { objects }),
    removeContents: (d, l, floors) => clean(d, { levels: new Set([l.id]), floors }),
    removeFloorExtra: (d, f) => clean(d, { floors: new Set([f.id]) })
  });
  L.reconcile = (s) => {
    const d = s.levelDesign;
    if (!d.portals.length) return;
    const map = byId(d.objects);
    for (const p of d.portals) {
      const o = map.get(p.objectId);
      if (o) Object.assign(p, { x: o.x, y: o.y, floorId: o.floorId, areaId: o.areaId || '' });
      if (p.areaId && map.get(p.areaId)?.floorId !== p.floorId) p.areaId = '';
    }
  };
});

(() => {
  const L = window.LD;
  L.specialExamples = {};
  L.specialExamples.structure = () => ({
    minimal: {
      type: 'kapsule-workspace',
      version: 1,
      workspace: 'level',
      source: 'warehouse',
      levels: [{ id: 'dock', name: '码头' }],
      objects: [
        { id: 'a', name: '舱口', kind: 'area', node: [0, 0] },
        { id: 'b', name: '货舱', kind: 'area', node: [14, 0] }
      ],
      passages: [{ id: 'gate', levelId: 'dock', name: '正门', from: 'a', to: 'b', initial: 'closed' }]
    },
    delta: {
      type: 'kapsule-workspace',
      version: 1,
      workspace: 'level',
      mode: 'delta',
      source: 'kapsule-wreck',
      passages: [{ id: 'access', cost: 3 }],
      objects: [
        { id: 'cargo', node: [14, 0] },
        { id: 'fish-a', attrs: { 移动速度: '1.2' } },
        { id: 'fish-b', attrs: { 移动速度: '1.2' } }
      ]
    }
  });
  L.sampleExtra = (d) => {
    for (const [id, node] of Object.entries({
      entrance: [0, 0],
      cargo: [14, 0],
      bridge: [28, -5],
      engine: [28, 5],
      stern: [0, 13],
      bow: [14, 13]
    }))
      d.objects.find((o) => o.id === id).node = node;
    const connect = (id, name, from, to, doorId = '', type = '水密门') =>
      d.passages.push({
        id,
        name,
        levelId: 'wreck',
        from,
        to,
        doorId,
        type,
        initial: 'open',
        cost: 1,
        oneWay: false
      });
    connect('access', '进舱门', 'entrance', 'cargo', 'door-a');
    connect('bridgeDoor', '驾驶室门', 'cargo', 'bridge', 'door-b');
    connect('engineDoor', '引擎室门', 'cargo', 'engine', 'door-c');
    connect('steps', '后舷梯', 'entrance', 'stern', 'stair-a', '舷梯');
    connect('deckPath', '甲板走道', 'stern', 'bow', '', '走道');
    d.portals.push({
      id: 'escape',
      name: '备用通道',
      levelId: 'wreck',
      floorId: 'hold',
      x: 61,
      y: 26,
      objectId: 'exit-a',
      enabled: false,
      returnable: false,
      mode: '撤离'
    });
    d.kits.push({
      id: 'store',
      name: '货舱掩体',
      category: '沉船',
      members: [
        { id: 'a', kind: 'instance', capsuleId: 'box', x: -2, y: -2, layerName: '障碍物' },
        { id: 'b', kind: 'instance', capsuleId: 'box', x: 2, y: -2, layerName: '障碍物' },
        { id: 'c', kind: 'instance', capsuleId: 'rock', x: 0, y: 2, layerName: '障碍物' }
      ],
      links: []
    });
    d.palettes.push({
      id: 'utility',
      name: '沉船打捞',
      slots: [
        ...['fish', 'ray', 'rock', 'box', 'door', 'oxygen'].map((ref) => ({ ref, type: 'cap' })),
        { ref: 'store', type: 'kit' }
      ]
    });
  };
  L.aiRules =
    '通路 passages 需要 id、name、levelId、from、to，连接同一关卡的两个 area，可跨空间层，不从接触自动建路。oneWay 指定单向，doorId 关联门，cost 为非负通行成本，initial 为 open、closed、locked。node 是区域或关卡的拓扑位置 [x,y]，与平面坐标独立。出入口 portals 用 floorId、levelId、x、y 和 targetId 连接到另一关。kits 的 members 为相对坐标集合，links 仅引用模板内部区域。批量排布请展开为带稳定 id 的普通 objects，给出带种子的散布结果时保留位置和角度。';
})();
