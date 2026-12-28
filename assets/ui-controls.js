'use strict';
// One resolver serves the mapping editor, canvas, checks and read-only deliveries.
window.UID.readerModule(() => {
  const U = window.UID;
  const sceneName = (p, id) => p.scenes.find((s) => s.id === id)?.name || '通用';
  function resolve(c, includeDisabled = false) {
    const result = [];
    for (const b of c.scheme.bindings) {
      if ((b.scene && b.scene !== c.scene) || (b.model && b.model !== c.settings.model)) continue;
      let value = b.base;
      let source = b.scene ? sceneName(c.scheme, b.scene) + '新增' : c.scene ? '继承通用' : '通用';
      if (b.model) source += ' · ' + b.model;
      let disabled = false;
      const apply = (key, name) => {
        if (!Object.hasOwn(b.changes, key)) return;
        const change = b.changes[key];
        if (change) value = change;
        disabled = !change;
        source = name + (disabled ? '停用' : '覆盖');
      };
      if (c.scene && !b.scene) apply(c.scene, sceneName(c.scheme, c.scene));
      if (b.platform === 'gamepad' && !b.model && !disabled) {
        apply(c.scene + '|' + c.settings.model, c.settings.model);
      }
      if (disabled && !includeDisabled) continue;
      result.push({
        ...value,
        platform: b.platform,
        id: b.id,
        source,
        disabled,
        value,
        priority: value.priority ?? 10
      });
    }
    return result.sort((a, b) => a.priority - b.priority);
  }
  function role(state, item) {
    return state.groups.find((g) => g.id === item?.groupId)?.fixedRole;
  }
  function context(state, settings) {
    const controls = state.controls || settings.draft;
    const scheme = controls.plans.find((p) => p.id === settings.plan) || controls.plans[0];
    const scene = scheme.scenes.find((s) => s.id === settings.scene)?.id || '';
    const items = state.items.filter((i) => role(state, i));
    const item = (id) => state.items.find((i) => i.id === id);
    const title = (id) => {
      const it = item(id);
      if (!it) return '已缺失';
      const same = state.items.filter((i) => i.title === it.title);
      return it.title + (same.length > 1 ? ' · ' + (same.indexOf(it) + 1) : '');
    };
    const ctx = { state, controls, scheme, scene, items, item, title, settings };
    ctx.layout = layoutContext(ctx);
    ctx.rows = resolve(ctx);
    return ctx;
  }

  function layoutContext(c) {
    const U = window.UID,
      { state, controls, scheme, scene, settings } = c;
    const game = U.forLocal(state, scheme.id, scene)?.id || (!scene && settings.game);
    const opts = { ...settings, plan: scheme.id, game };
    const layout = U.context(state.controls ? state : { ...state, controls }, opts);
    if (!layout.sheet && !layout.owner) layout.owner = scheme;
    return layout;
  }
  function mappingFor(c) {
    if (!c.scheme) return;
    return context(c.state, {
      ...c.settings,
      plan: c.scheme.id,
      sheet: c.sheet?.id,
      scene: c.scene,
      model: c.settings.model || U.controllerModel?.() || 'Xbox'
    });
  }
  const describeInput = (c, r, label = U.controlLabel) => {
    const sep = r.mode === '顺序输入' ? ' → ' : r.mode === '按键拖动' ? ' 拖动至 ' : ' + ';
    return (
      r.keys.map((k) => label?.(c, r.platform, k) ?? k).join(sep) +
      (r.mode === '按键拖动' && r.keys.length === 1 ? ' 拖动' : '') +
      (r.threshold != null ? ' ≥ ' + r.threshold + '%' : '') +
      (r.directions && r.directions !== '整体' ? ' · ' + r.directions : '')
    );
  };
  const describe = (c, r) => r.targets.map(c.title).join('＋');
  const controlNodes = (c) => (c.layout ? U.visibleNodes(c.layout) : c.scheme.nodes || []);
  Object.assign(U, {
    controlNodes,
    mappingFor,
    describeInput,
    controlAction: describe,
    role,
    controlContext: context,
    layoutContext,
    resolveControls: resolve,
    sceneName
  });
});
