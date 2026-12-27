'use strict';
(() => {
  const U = window.UID,
    X = window.WorkspaceIO;
  const { check, validId } = X;
  const optional = (X.interfaceOptional = {
    uiPlans: ['themeId', 'sourceId', 'recommendedId', 'legacy', 'nodes', 'backgrounds', 'extra'],
    uiLayouts: ['pageId', 'gameId', 'uiId', 'planId', 'deviceId', 'rotated', 'created']
  });
  const fields = {
    gameScenes: ['name', 'links'],
    uiPlans: ['name', ...optional.uiPlans],
    uiDevices: ['name', 'w', 'h', 'left', 'right', 'top', 'bottom', 'cut', 'round'],
    uiLayouts: ['kind', 'nodeId', 'scope', 'values', ...optional.uiLayouts]
  };
  for (const [k, config] of Object.entries(U.records || {})) {
    optional[k] = config.optional;
    fields[k] = [...config.required, ...config.optional];
  }
  const compact = (object) => Object.fromEntries(Object.entries(object).filter(([, v]) => v !== undefined));
  X.checkInterfaceRow = (d, k, r) => {
    const keys = fields[k],
      full = d.mode === 'full';
    check(
      Object.keys(r).every((key) => key === 'id' || keys.includes(key) || (!full && key === 'unset')),
      X.labels[k] + ' 有不支持的字段'
    );
    if (r.unset !== undefined)
      check(
        Array.isArray(r.unset) && r.unset.every((key) => optional[k]?.includes(key) && !(key in r)),
        '移除的字段无效'
      );
    if (full)
      for (const key of keys)
        if (!optional[k]?.includes(key)) check(Object.hasOwn(r, key), X.labels[k] + ' 缺少 ' + key);
    for (const key of ['sourceId', 'recommendedId', 'nodeId', 'gameId', 'uiId', 'planId', 'deviceId'])
      if (key in r) check(validId(r[key]), '界面引用无效 · ' + key);
    if (k === 'gameScenes' && r.links)
      check(
        Array.isArray(r.links) && r.links.every((l) => validId(l.planId) && validId(l.sceneId)),
        '游戏场景的操作关联无效'
      );
    if (['uiPlans', 'uiPages'].includes(k) && r.nodes) X.index(r.nodes, 'uiPlans.' + r.id + '.nodes');
    if (k === 'uiLayouts' && r.values)
      check(
        U.plain(r.values) && Object.keys(r.values).every((key) => U.properties.includes(key)),
        '布局覆盖字段无效'
      );
    if (full && k === 'uiPlans') check(r.sourceId || Array.isArray(r.nodes), '独立界面缺少 HUD 列表');
  };
  X.exporters.ui = (a, scope, selected, opt) => {
    if (scope !== 'all') return U.scopedRows(a, scope, selected, opt);
    const out = Object.fromEntries(X.uiKinds.map((k) => [k, a[k]]));
    out.plans = a.plans;
    if (opt.light) out.uiFiles = out.uiFiles.map(({ data, ...ref }) => ref);
    const ids = new Set(out.plans.flatMap((p) => [...X.planIds(p)]));
    const needed = new Set();
    for (const p of [...out.plans, ...out.uiPlans]) {
      for (const n of p.nodes || []) if (n.capsuleId) ids.add(n.capsuleId);
      for (const id of X.mediaIds(p)) needed.add(id);
      for (const b of Object.values(p.extra || {})) needed.add(b.id);
    }
    for (const r of out.uiLayouts) if (r.values.icon) needed.add(r.values.icon);
    for (const k of Object.keys(U.records))
      U.references(
        out[k],
        (kind, id) => {
          if (kind === 'items') ids.add(id);
          if (kind === 'media') needed.add(id);
        },
        true
      );
    for (const p of [...out.plans, ...out.uiPlans])
      U.references(p.nodes, (kind, id) => {
        if (kind === 'items') ids.add(id);
      });
    out.media = a.media
      .filter((m) => needed.has(m.id))
      .map((r) => (opt.light ? { id: r.id, name: r.name } : r));
    X.dependencies(out, a, ids, 'mapping');
    return out;
  };
  // Only project-wide IDs are translated. Binding keys, slots and node IDs stay local to the owner.
  function translate(k, r, ref) {
    const one = (key, kind) => {
      if (r[key]) r[key] = ref(kind, r[key]);
    };
    if (Object.hasOwn(U.records, k)) U.references(r, ref, true);
    if (k === 'uiPlans') {
      one('themeId', 'uiThemes');
      U.references(r.nodes, ref);
      one('sourceId', 'plans');
      one('recommendedId', 'plans');
      for (const n of r.nodes || []) {
        if (n.icon) n.icon = ref('media', n.icon);
        if (n.capsuleId) n.capsuleId = ref('items', n.capsuleId);
      }
      for (const key of ['backgrounds', 'extra'])
        if (r[key])
          r[key] = Object.fromEntries(
            Object.entries(r[key]).map(([scene, b]) => [
              scene ? ref('gameScenes', scene) : '',
              { ...b, ...(b.assetId ? { assetId: ref('uiAssets', b.assetId) } : {}), id: ref('media', b.id) }
            ])
          );
    }
    if (k === 'gameScenes') for (const l of r.links || []) l.planId = ref('plans', l.planId);
    if (k === 'uiLayouts') {
      one('gameId', 'gameScenes');
      one('pageId', 'uiPages');
      one('uiId', 'uiPlans');
      one('planId', 'plans');
      if (r.deviceId && !Object.hasOwn(U.presets, r.deviceId) && !r.deviceId.startsWith('@'))
        one('deviceId', 'uiDevices');
      U.references(r.values, ref);
      if (r.values?.icon) r.values.icon = ref('media', r.values.icon);
    }
    return r;
  }
  X.translateInterface = translate;
  for (const k of X.uiKinds)
    X.adapters[k] = (c, r, p) => {
      translate(k, r, c.ref);
      if (k === 'gameScenes' && c.d.uiScope && p && r.links) {
        const plans = new Set(r.links.map(l=>l.planId));
        r.links = [...p.links.filter(l=>!plans.has(l.planId)), ...r.links];
        r.links.sort((x,y)=>p.links.findIndex(l=>l.planId===x.planId)-p.links.findIndex(l=>l.planId===y.planId));
      }
      if (['uiPlans', 'uiPages'].includes(k) && r.nodes) {
        for (const n of r.nodes) {
          check(n.hud !== false, '独立界面只能包含 HUD 元素');
          n.hud = true;
          if (k === 'uiPages') n.pageId = c.ref('uiPages', r.id);
        }
        X.prepareDevices(c, r, p);
      }
      return r;
    };
  // A reply to an earlier import can arrive after a second edit from the same source.
  // Compare against its supplied baseline, accounting for remapped references.
  X.interfaceBaseline = (ctx, t, link) => {
    const sent = ctx.d.baseline?.[t];
    if (!link || ctx.m.same || ctx.d.workspace !== 'ui' || ctx.d.mode !== 'delta' || !sent) return;
    return Object.fromEntries(
      Object.entries(sent).map(([field, hash]) => [
        field,
        hash === link.external?.[field] ? (link.base[field] ?? link.synced?.[field] ?? hash) : hash
      ])
    );
  };
  X.interfaceImpact = (ctx, k, prev, next, users) => {
    const old = ctx.m.original;
    U.scopeImpact(ctx,k,prev,next,users);
    if (k === 'items' && ctx.d.workspace !== 'ui') {
      if (U.dataUsage(old, new Set([prev.id])).length) users.push('界面设计 · 显示来源与组件');
      for (const p of [...old.uiPlans, ...old.plans]) {
        if (p.nodes?.some((n) => n.capsuleId === prev.id)) users.push('界面 · ' + p.name);
      }
    }
    if (k === 'plans' && ctx.d.workspace === 'ui') {
      for (const key of ['bindings', 'combos', 'requirements', 'scenes']) {
        if (X.canonical(prev[key]) !== X.canonical(next[key])) {
          users.push('操作映射 · ' + prev.name + ' 的绑定或操作场景');
          break;
        }
      }
    }
  };
  X.cleanInterface = (ctx, removed) => {
    const { out, m } = ctx;
    for (const p of [...out.plans, ...out.uiPlans])
      for (const n of p.nodes || []) {
        if (removed.items.has(n.capsuleId)) {
          ctx.warnings.push('解除界面引用 · ' + p.name + ' / ' + (n.label || n.type) + '，保留图层');
          delete n.capsuleId;
        }
      }
    if (removed.items.size) for (const row of U.dataUsage(out, removed.items)) delete row.capsuleId;
    if (ctx.d.workspace === 'ui') {
      // Do not silently regenerate a deleted companion or linked scene under a different ID.
      for (const sheet of m.original.uiPlans)
        if (removed.uiPlans.has(sheet.id) && sheet.sourceId)
          check(
            !U.find(out.plans, sheet.sourceId) || out.uiPlans.some((s) => s.sourceId === sheet.sourceId),
            '保留控制方案时须保留配套界面 · ' + sheet.name
          );
      for (const game of m.original.gameScenes)
        if (removed.gameScenes.has(game.id))
          for (const link of game.links)
            check(
              !U.find(U.find(out.plans, link.planId)?.scenes, link.sceneId) ||
                out.gameScenes.some((g) => U.localId(g, link.planId) === link.sceneId),
              '请一并移除或重新关联操作场景 · ' + game.name
            );
    }
    if (ctx.d.workspace !== 'mapping') return;
    const design = Object.fromEntries(X.uiKinds.map((k) => [k, out[k]]));
    const state = { uiDesign: design, controls: { plans: out.plans } };
    for (const p of m.original.plans) {
      const incoming = U.find(out.plans, p.id);
      if (!incoming) {
        U.detachPlan(state, p);
        ctx.warnings.push('保留被移除控制方案的 HUD 和底图 · ' + p.name);
        continue;
      }
      if (!ctx.included.plans.has(p.id)) continue;
      for (const old of p.scenes) {
        const next = U.find(incoming.scenes, old.id);
        if (!next) {
          U.unlink(state, p, old.id);
          ctx.warnings.push('保留界面场景 · ' + old.name);
        } else if (old.name !== next.name) {
          const game = U.forLocal(state, p.id, old.id);
          if (game?.links.length === 1) game.name = next.name;
          else if (game) ctx.warnings.push('保留共享游戏场景名称 · ' + game.name);
        }
      }
    }
    for (const k of X.uiKinds) out[k] = design[k];
  };
  U.aiContext = (state, source) => {
    const a = X.rows(state);
    return {
      source,
      groups: a.groups.map(({ id, name, fixedRole }) => ({ id, name, fixedRole })),
      items: a.items.map(({ id, title, groupId }) => ({ id, title, groupId })),
      plans: a.plans.map((p) => ({
        id: p.id,
        name: p.name,
        scenes: p.scenes.map(({ id, name }) => ({ id, name })),
        nodes: (p.nodes || []).map(nodeInfo)
      })),
      ...Object.fromEntries(
        Object.keys(U.records).map((k) => [k, a[k].map((r) => ({ id: r.id, name: r.name }))])
      ),
      uiPages: a.uiPages.map((p) => ({ id: p.id, name: p.name, kind: p.kind, nodes: p.nodes.map(nodeInfo) })),
      uiFlows: a.uiFlows.map((p) => ({ id: p.id, name: p.name, nodes: p.nodes, startPageId: p.startPageId })),
      uiRoutes: a.uiRoutes.map((p) =>
        U.keep(p, ['id', 'name', 'trigger', 'effect', 'flowId', 'fromPageId', 'targetPageId', 'nodeId'])
      ),
      gameScenes: a.gameScenes,
      uiDevices: a.uiDevices,
      uiLayouts: a.uiLayouts,
      uiPlans: a.uiPlans.map((p) =>
        compact({
          id: p.id,
          name: p.name,
          sourceId: p.sourceId,
          recommendedId: p.recommendedId,
          nodes: p.nodes?.map(nodeInfo)
        })
      )
    };
  };
  function nodeInfo(n) {
    return compact({
      id: n.id,
      type: n.type,
      hud: n.hud,
      capsuleId: n.capsuleId,
      x: n.x,
      y: n.y,
      w: n.w,
      h: n.h,
      label: n.label,
      hidden: n.hidden,
      anchor: n.anchor,
      parentId: n.parentId,
      sectors: n.sectors
    });
  }
  U.minimal = () => ({
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'ui',
    source: 'ui-minimal',
    uiPlans: [
      { id: 'surface', name: '水面', nodes: [{ id: 'depth', type: '数字', x: 66, y: 33, w: 110, h: 30 }] }
    ]
  });
  U.fullExample = () => ({
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'ui',
    name: '沉船打捞界面',
    source: 'ui-dive',
    items: [
      { id: 'oxygen', title: '随身氧气' },
      { id: 'bottle', title: '补氧瓶', groupId: 'fixed-item' }
    ],
    plans: [
      {
        id: 'touch',
        name: '默认操作',
        scenes: [
          { id: 'dive', name: '探索' },
          { id: 'work', name: '打捞' }
        ],
        nodes: [
          {
            id: 'gauge',
            hud: true,
            type: '氧气条',
            x: 160,
            y: 60,
            w: 258,
            h: 46,
            sample: '85/120',
            capsuleId: 'oxygen',
            anchor: 0
          },
          { id: 'map', hud: true, type: '地图', x: 880, y: 88, w: 130, h: 130, anchor: 2 },
          { id: 'quick', type: '道具栏', sectors: 5, x: 485, y: 390, w: 330, h: 72, anchor: 7, noText: true },
          { id: 'progress', type: '进度条', hud: true, x: 490, y: 286, w: 245, h: 54, sample: '46/100' }
        ],
        backgrounds: { '': { id: 'bg' } },
        bindings: [
          {
            id: 'use',
            platform: 'touch',
            base: { keys: ['quick/1'], targets: ['bottle'], trigger: '单击' },
            changes: { work: null }
          }
        ]
      }
    ],
    media: [
      {
        id: 'bg',
        name: '底色.png',
        data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
      }
    ],
    gameScenes: [
      { id: 'explore', name: '探索', links: [{ planId: 'touch', sceneId: 'dive' }] },
      { id: 'salvage', name: '打捞', links: [{ planId: 'touch', sceneId: 'work' }] }
    ],
    uiPlans: [{ id: 'standard', name: '标准界面', sourceId: 'touch', recommendedId: 'touch' }],
    uiDevices: [
      {
        id: 'phone',
        name: '长屏手机',
        w: 975,
        h: 450,
        left: 24,
        right: 18,
        top: 10,
        bottom: 14,
        cut: '开孔',
        round: 20
      }
    ],
    uiLayouts: [
      {
        id: 'map-width',
        kind: 'hud',
        nodeId: 'map',
        scope: 'scene',
        gameId: 'salvage',
        uiId: 'standard',
        values: { w: 100, h: 100 }
      },
      {
        id: 'only-work',
        kind: 'hud',
        nodeId: 'progress',
        scope: 'scene',
        gameId: 'salvage',
        uiId: 'standard',
        created: true,
        values: {}
      },
      {
        id: 'hide-quick',
        kind: 'control',
        nodeId: 'quick',
        scope: 'scene',
        gameId: 'salvage',
        planId: 'touch',
        values: { hidden: true }
      },
      {
        id: 'phone-hud',
        kind: 'hud',
        nodeId: 'gauge',
        scope: 'device',
        uiId: 'standard',
        deviceId: 'phone',
        values: { x: 183 }
      }
    ]
  });
  U.deltaExample = () => ({
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'ui',
    mode: 'delta',
    source: 'ui-dive',
    uiLayouts: [{ id: 'map-width', values: { w: 80, h: 80 } }]
  });
})();
