'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  const { check, uid, nodes, find, localId, plans, context, project, screen, nodeOwner } = U;
  function dataUsage(design, ids) {
    const refs = [];
    const visit = (value) => {
      if (!value || typeof value !== 'object') return;
      if (ids.has(value.capsuleId)) refs.push(value);
      for (const child of Object.values(value)) visit(child);
    };
    for (const k of Object.keys(U.records || {})) visit(design[k]);
    return refs;
  }
  U.dataUsage = dataUsage;
  const usage = (state, ids) =>
    [...plans(state), ...state.uiDesign.uiPlans]
      .flatMap((p) => (p.nodes || []).filter((n) => ids.has(n.capsuleId)))
      .concat(dataUsage(state.uiDesign, ids));
  function mediaIds(state) {
    const ids = new Set();
    for (const p of [...plans(state), ...state.uiDesign.uiPlans]) {
      for (const bg of Object.values(p.backgrounds || p.extra || {})) ids.add(bg.id);
      for (const n of p.nodes || []) if (n.icon) ids.add(n.icon);
    }
    for (const r of state.uiDesign.uiLayouts) if (r.values.icon) ids.add(r.values.icon);
    for (const k of Object.keys(U.records || {}))
      U.references(
        state.uiDesign[k],
        (kind, id) => {
          if (kind === 'media') ids.add(id);
        },
        true
      );
    return ids;
  }
  function renameGame(state, game, name) {
    game.name = name;
    for (const link of game.links) find(find(plans(state), link.planId).scenes, link.sceneId).name = name;
  }
  function link(state, game, plan, sceneId = uid()) {
    const old = localId(game, plan.id);
    if (old) return old;
    if (!find(plan.scenes, sceneId)) plan.scenes.push({ id: sceneId, name: game.name });
    game.links.push({ planId: plan.id, sceneId });
    const sheet = U.primary(state, plan.id);
    if (sheet?.extra?.[game.id]) {
      (plan.backgrounds ??= {})[sceneId] = sheet.extra[game.id];
      delete sheet.extra[game.id];
    }
    return sceneId;
  }
  function unlink(state, plan, scene) {
    const game = U.forLocal(state, plan.id, scene);
    if (!game) return;
    const sheet = U.primary(state, plan.id);
    if (plan.backgrounds?.[scene] && sheet) (sheet.extra ??= {})[game.id] = plan.backgrounds[scene];
    game.links = game.links.filter((l) => l.planId !== plan.id);
  }
  function sceneBindings(plan, sceneId) {
    return plan.bindings.filter(
      (b) => b.scene === sceneId || Object.keys(b.changes).some((key) => key.split('|')[0] === sceneId)
    );
  }
  function removeLocal(state, plan, sceneId) {
    // Unlink first so the UI can continue to use its background if the game scene survives.
    unlink(state, plan, sceneId);
    plan.scenes = plan.scenes.filter((scene) => scene.id !== sceneId);
    plan.bindings = plan.bindings.filter((b) => b.scene !== sceneId);
    for (const b of plan.bindings)
      for (const key of Object.keys(b.changes)) if (key.split('|')[0] === sceneId) delete b.changes[key];
    for (const req of Object.values(plan.requirements || {}))
      req.scenes = req.scenes.filter((id) => id !== sceneId);
    delete plan.backgrounds?.[sceneId];
  }
  function removeGame(state, game) {
    const d = state.uiDesign;
    for (const { planId, sceneId } of game.links) removeLocal(state, find(plans(state), planId), sceneId);
    for (const r of d.uiLayouts.filter((r) => r.gameId === game.id && r.created)) {
      const c = context(state, { game: game.id, plan: r.planId, sheet: r.uiId });
      const n = find(
        (r.pageId ? find(d.uiPages, r.pageId) : r.kind === 'hud' ? c.owner : c.scheme).nodes,
        r.nodeId
      );
      if (!n) continue;
      // A newly scoped control can also have a common binding. Keep its identity in that case.
      if (
        !n.hud &&
        c.scheme.bindings.some(
          (b) =>
            b.platform === 'touch' &&
            [b.base, ...Object.values(b.changes)].some((v) =>
              v?.keys.some((key) => key === n.id || key.startsWith(n.id + '/'))
            )
        )
      ) {
        n.hidden = true;
      } else remove(c, n);
    }
    for (const sheet of d.uiPlans) {
      delete sheet.backgrounds?.[game.id];
      delete sheet.extra?.[game.id];
    }
    d.uiLayouts = d.uiLayouts.filter((r) => r.gameId !== game.id);
    d.gameScenes = d.gameScenes.filter((g) => g !== game);
  }
  function detachPlan(state, plan) {
    const d = state.uiDesign,
      s = U.primary(state, plan.id);
    for (const scene of plan.scenes) unlink(state, plan, scene.id);
    if (s) {
      s.backgrounds = s.extra || {};
      if (plan.backgrounds?.['']) s.backgrounds[''] = plan.backgrounds[''];
      s.nodes = (plan.nodes || []).filter((n) => n.hud);
      delete s.extra;
      delete s.sourceId;
    }
    for (const other of d.uiPlans) if (other.recommendedId === plan.id) delete other.recommendedId;
    // A HUD added only to a deleted pairing must not become visible everywhere.
    for (const r of d.uiLayouts)
      if (r.planId === plan.id && r.kind === 'page' && r.created) {
        const n = find(find(d.uiPages, r.pageId)?.nodes, r.nodeId);
        if (n) n.hidden = true;
      } else if (r.planId === plan.id && r.kind === 'hud' && r.created) {
        const sheet = find(d.uiPlans, r.uiId);
        const n = find((find(plans(state), sheet.sourceId) || sheet).nodes, r.nodeId);
        if (n) n.hidden = true;
      }
    d.uiLayouts = d.uiLayouts.filter((r) => r.planId !== plan.id);
  }
  function mergeGames(state, from, to) {
    check(from !== to && from && to, '请选择两个不同的场景');
    const { uiPlans, gameScenes, uiLayouts } = state.uiDesign;
    check(!from.links.some((l) => localId(to, l.planId)), '同一套操作中已有两个场景，请先分别核对绑定');
    const keep = new Set(uiLayouts.filter((r) => r.gameId === to.id).map(U.keyOf));
    const move = uiLayouts.filter((r) => r.gameId === from.id);
    check(
      !move.some((r) => keep.has(U.keyOf({ ...r, gameId: to.id }))),
      '两个场景都调整过同一元素，请先核对覆盖'
    );
    const backgrounds = uiPlans.map((s) => {
      const a = context(state, { sheet: s.id, game: from.id });
      const b = context(state, { sheet: s.id, game: to.id });
      check(!U.background(a) || !U.background(b), s.name + ' 中两张底图有冲突，请先保留其中一张');
      return [a, b, U.background(a) || U.background(b)];
    });
    for (const [a, b, bg] of backgrounds)
      if (bg) {
        U.setBackground(a, null);
        U.setBackground(b, null);
      }
    to.links.push(...from.links);
    gameScenes.splice(gameScenes.indexOf(from), 1);
    for (const [, b, bg] of backgrounds) if (bg) U.setBackground(b, bg);
    state.uiDesign.uiLayouts = uiLayouts.map((r) => (r.gameId === from.id ? { ...r, gameId: to.id } : r));
    for (const key of Object.keys(U.records))
      U.references(state.uiDesign[key], (kind, id) => (kind === 'gameScenes' && id === from.id ? to.id : id));
    renameGame(state, to, to.name);
  }
  function copyPlan(state, source, target) {
    const d = state.uiDesign;
    const old = U.primary(state, source.id);
    for (const scene of target.scenes) {
      const game = U.forLocal(state, source.id, scene.id);
      if (game) link(state, game, target, scene.id);
    }
    U.attach(state);
    const copy = U.primary(state, target.id);
    if (old?.extra) copy.extra = structuredClone(old.extra);
    if (old?.legacy) copy.legacy = true;
    // A new combination cannot create an existing layer in a second scope.
    const retained = new Set(
      d.uiLayouts
        .filter((r) => r.created && (r.kind === 'hud' ? r.uiId !== old?.id : r.planId !== source.id))
        .map(U.ownerKey)
    );
    for (const row of [...d.uiLayouts]) {
      if (retained.has(U.ownerKey(row))) continue;
      if (row.planId !== source.id && row.uiId !== old?.id) continue;
      const clone = structuredClone(row);
      clone.id = uid();
      if (row.planId === source.id) clone.planId = target.id;
      if (row.uiId === old?.id && old) clone.uiId = copy.id;
      d.uiLayouts.push(clone);
    }
  }
  function parent(c, n, container) {
    const effective = project(c, n);
    const base = project(c, n, screen(c), true);
    if (container) {
      check(
        n.hud && container.hud && n.pageId === container.pageId && container.type === '容器',
        '请使用同一界面的容器'
      );
      let depth = 0;
      for (let p = container; p; p = find(nodeOwner(c, n).nodes, p.parentId)) {
        check(n !== p && ++depth <= 32, '不能嵌套自身或超过 32 层');
      }
      const frame = project(c, container);
      n.parentId = container.id;
      n.relative = 'parent';
      n.parentRef = { x: frame.x - frame.w / 2, y: frame.y - frame.h / 2, w: frame.w, h: frame.h };
    } else {
      delete n.parentId;
      delete n.parentRef;
      n.relative = 'safe';
    }
    n.ref = { ...screen(c) };
    for (const key of ['x', 'y', 'w', 'h', 'hitW', 'hitH', 'dx', 'dy', 'font', 'radius']) n[key] = base[key];
    if (effective.x === base.x && effective.y === base.y) return;
    // Field overrides keep their own coordinates when an element changes parent.
    for (const key of ['x', 'y']) {
      const scope = U.history(c, n, key).at(-1)?.scope;
      if (scope && scope !== 'base') U.edit(c, n, { [key]: effective[key] }, scope);
    }
  }
  function remove(c, n) {
    const owner = nodeOwner(c, n);
    for (const child of owner.nodes) if (child.parentId === n.id) parent(c, child, null);
    owner.nodes = owner.nodes.filter((x) => x !== n);
    const key = U.ownerKey(U.identity(c, n, 'base'));
    c.design.uiLayouts = c.design.uiLayouts.filter((r) => U.ownerKey(r) !== key);
  }
  function ordered(c) {
    return U.visibleNodes(c)
      .map((n, i) => ({ n, z: project(c, n).z ?? i }))
      .sort((a, b) => a.z - b.z)
      .map((r) => r.n);
  }
  function reorder(c, n, delta, scope) {
    const list = ordered(c),
      i = list.indexOf(n);
    if (i < 0) return;
    const next = Math.min(list.length - 1, Math.max(0, i + delta));
    if (next === i) return;
    list.splice(next, 0, ...list.splice(i, 1));
    for (const [z, item] of list.entries()) U.edit(c, item, { z }, scope);
  }
  Object.assign(U, {
    ordered,
    reorder,
    usage,
    mediaIds,
    renameGame,
    link,
    unlink,
    removeLocal,
    sceneBindings,
    removeGame,
    detachPlan,
    mergeGames,
    copyPlan,
    parent,
    remove
  });
});
