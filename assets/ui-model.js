'use strict';
// A primary interface plan borrows the original HUD rows of its control plan.
// There is never a mirror of a button, item slot, binding or backdrop.
(function interfaceModel() {
  const U = (window.UID = {});
  // The offline viewer embeds the same local presentation and walk functions, without the editor.
  U.readerModules = [interfaceModel];
  U.readerModule = (factory) => {
    U.readerModules.push(factory);
    return factory();
  };
  const collections = ['gameScenes', 'uiPlans', 'uiDevices', 'uiLayouts'];
  const empty = () => Object.fromEntries(collections.map((k) => [k, []]));
  const uid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  const find = (rows, id) => rows?.find((r) => r.id === id);
  const plans = (state) => state.controls?.plans || [];
  const primary = (state, id) => state.uiDesign.uiPlans.find((s) => s.sourceId === id && id);
  const forLocal = (state, id, local) =>
    state.uiDesign.gameScenes.find((g) => g.links.some((l) => l.planId === id && l.sceneId === local));
  const localId = (game, plan) => game?.links.find((l) => l.planId === plan)?.sceneId || '';
  const unique = (rows, key) => {
    while (find(rows, key)) key += '-new';
    return key;
  };
  function attach(state, legacy = false) {
    const { uiPlans, gameScenes } = state.uiDesign;
    for (const p of plans(state)) {
      if (!primary(state, p.id)) {
        const sheet = {
          id: unique(uiPlans, 'ui-' + p.id),
          name: p.name + ' · 界面',
          sourceId: p.id,
          recommendedId: p.id
        };
        if (legacy) sheet.legacy = true;
        uiPlans.push(sheet);
      }
      for (const scene of p.scenes) {
        if (forLocal(state, p.id, scene.id)) continue;
        gameScenes.push({
          id: unique(gameScenes, 'scene-' + p.id + '-' + scene.id),
          name: scene.name,
          links: [{ planId: p.id, sceneId: scene.id }]
        });
      }
    }
    return state.uiDesign;
  }
  function migrate(state) {
    state.uiDesign = empty();
    return attach(state, state.version < 9);
  }
  function context(state, settings = {}) {
    const design = state.uiDesign;
    const scheme = find(plans(state), settings.plan) || plans(state)[0];
    const sheet = find(design.uiPlans, settings.sheet) || primary(state, scheme?.id) || design.uiPlans[0];
    const game = find(design.gameScenes, settings.game);
    const device = find(design.uiDevices, settings.device);
    const scene = localId(game, scheme?.id);
    const owner = find(plans(state), sheet?.sourceId) || sheet;
    return { state, design, scheme, sheet, owner, game, scene, device, settings };
  }
  function backgroundKey(c) {
    return c.sheet?.sourceId ? localId(c.game, c.sheet.sourceId) : c.game?.id || '';
  }
  function background(c, inherit = false) {
    if (!c.sheet) return;
    const key = backgroundKey(c);
    const store = c.game && !key ? c.sheet.extra : c.owner.backgrounds;
    const id = c.game && !key ? c.game.id : key;
    const bg = store && Object.hasOwn(store, id) ? store[id] : undefined;
    return bg || (inherit && !c.sheet.legacy ? c.owner.backgrounds?.[''] : undefined);
  }
  function setBackground(c, bg) {
    const key = backgroundKey(c);
    const target = c.game && !key ? (c.sheet.extra ??= {}) : (c.owner.backgrounds ??= {});
    const id = c.game && !key ? c.game.id : key;
    if (bg)
      Object.defineProperty(target, id, { value: bg, enumerable: true, configurable: true, writable: true });
    else delete target[id];
  }
  function nodes(c) {
    const base =
      c.scheme === c.owner
        ? c.scheme?.nodes || []
        : [...(c.owner?.nodes || []).filter((n) => n.hud), ...(c.scheme?.nodes || []).filter((n) => !n.hud)];
    const pages = U.openPages?.(c);
    return pages?.length ? [...base, ...pages.flatMap((p) => p.nodes)] : base;
  }
  // IDs are local to a plan. An independent HUD and a paired control may share one.
  // Only the editor's selection key is qualified. Never rewrite a saved ID or slot.
  function viewId(c, n) {
    if (!n?.hud) return n?.id;
    if (n.pageId) return U.pageKey(n.pageId, n.id);
    if (!c.hudKeys) {
      const all = nodes(c);
      const used = new Set();
      for (const node of all)
        if (!node.hud) {
          for (const key of U.controlKeys?.(node) || [node.id]) used.add(key);
        }
      const reserved = new Set(all.map((node) => node.id));
      c.hudKeys = new Map();
      for (const node of all)
        if (node.hud && used.has(node.id)) {
          let key = 'hud:' + node.id;
          while (used.has(key) || reserved.has(key)) key = 'hud:' + key;
          c.hudKeys.set(node.id, key);
          reserved.add(key);
        }
    }
    return c.hudKeys.get(n.id) || n.id;
  }
  const nodeOwner = (c, n) => (n.pageId ? find(c.design.uiPages, n.pageId) : n.hud ? c.owner : c.scheme);
  function check(ok, message) {
    if (!ok) throw new Error('界面设计 · ' + message);
  }
  const plain = (o) => o && typeof o === 'object' && !Array.isArray(o);
  function supportsDesign(d) {
    return plain(d) && Object.keys(d).every((k) => collections.includes(k) || U.archiveKeys?.includes(k));
  }
  function validate(state) {
    const { index, validateScreen, validateTouch } = window.KapsuleProjects;
    const d = state.uiDesign,
      controls = plans(state);
    check(plain(d), '缺少工作区');
    for (const k of collections) {
      if (U.records?.[k] && !Object.hasOwn(d, k)) d[k] = [];
      index(d[k], '界面设计 ' + k);
      if (k !== 'uiLayouts') for (const r of d[k]) check(typeof r.name === 'string', '名称无效');
    }
    for (const device of d.uiDevices) {
      check(!device.id.startsWith('@') && !Object.hasOwn(U.presets, device.id), '设备标识与预设重复');
      validateScreen(device);
      check(['无', '开孔', '刘海', '灵动岛'].includes(device.cut), '设备开孔无效');
    }
    const sources = new Set(),
      links = new Set();
    for (const g of d.gameScenes) {
      const used = new Set();
      check(Array.isArray(g.links), '游戏场景缺少操作场景');
      for (const { planId, sceneId } of g.links) {
        const key = JSON.stringify([planId, sceneId]);
        check(
          !used.has(planId) && !links.has(key) && find(find(controls, planId)?.scenes, sceneId),
          '操作场景缺失或重复关联'
        );
        used.add(planId);
        links.add(key);
      }
    }
    const hasMedia = (id) =>
      id &&
      (Object.hasOwn(state.controls?.media || {}, id) || Object.hasOwn(state.controls?.missing || {}, id));
    for (const s of d.uiPlans) {
      check(!s.recommendedId || find(controls, s.recommendedId), '推荐的控制方案不存在');
      if (s.sourceId) {
        check(
          find(controls, s.sourceId) && !sources.has(s.sourceId) && !s.nodes && !s.backgrounds,
          '配套方案不存在或重复'
        );
        sources.add(s.sourceId);
      } else {
        index(s.nodes, '界面元素');
        for (const n of s.nodes) {
          validateTouch(n);
          check(n.hud === true && (!n.icon || hasMedia(n.icon)), 'HUD 元素或图标无效');
        }
      }
      check(s.sourceId || !s.extra, '独立界面的底图应按游戏场景保存');
      for (const [id, bg] of Object.entries(s.extra || s.backgrounds || {})) {
        check(!id || find(d.gameScenes, id), '底图场景不存在');
        check(
          hasMedia(bg.id) &&
            [bg.x, bg.y, bg.left, bg.right, bg.top, bg.bottom, bg.scale, bg.alpha].every(Number.isFinite),
          '界面底图无效'
        );
      }
    }
    for (const p of controls) {
      check(sources.has(p.id), '控制方案缺少配套界面');
      for (const s of p.scenes) check(links.has(JSON.stringify([p.id, s.id])), '操作场景缺少对应的游戏场景');
    }
    U.validateLayouts(state, hasMedia);
    for (const validate of U.validators || []) validate(state, hasMedia);
  }
  Object.assign(U, {
    collections,
    supportsDesign,
    empty,
    uid,
    find,
    plans,
    primary,
    forLocal,
    localId,
    context,
    nodes,
    viewId,
    nodeOwner,
    background,
    setBackground,
    migrate,
    attach,
    validate,
    check,
    plain
  });
})();
