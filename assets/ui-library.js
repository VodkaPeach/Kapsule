'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { uid, find, check, plain } = U;
  const records = {},
    validators = [],
    editors = [],
    refs = { componentId: 'uiComponents' };
  function register(key, label, required, optional = []) {
    records[key] = { label, required: ['name', ...required], optional };
    U.collections.push(key);
  }
  register('uiComponents', '界面组件', ['parts'], ['variants']);
  register('uiStyles', '界面样式', ['values']);
  register('uiThemes', '游戏主题', ['rules']);
  refs.styleId = 'uiStyles';
  const nodeOnly = ['interaction', 'partId', 'placementId', 'ownProps', 'variant', 'arrange', 'imageMode'];
  function references(obj, visit, extended = false) {
    if (!obj || typeof obj !== 'object') return;
    for (const [key, v] of Object.entries(obj)) {
      const kind = Object.hasOwn(refs, key)
        ? refs[key]
        : extended && (key === 'icon' ? 'media' : key === 'capsuleId' ? 'items' : null);
      if (kind && typeof v === 'string' && v) {
        const next = visit(kind, v);
        if (next != null && next !== v) obj[key] = next;
      } else if (v && typeof v === 'object') references(v, visit, extended);
    }
  }
  function portableNode(n) {
    for (const k of [...nodeOnly, ...Object.keys(refs)]) delete n[k];
    return n;
  }
  const linked = (n) => !!(n.componentId || n.styleId);
  const allNodes = (state) =>
    [...U.plans(state), ...state.uiDesign.uiPlans, ...(state.uiDesign.uiPages || [])].flatMap(
      (p) => p.nodes || []
    );
  const parts = (c, n) => U.nodes(c).filter((v) => v.placementId && v.placementId === n.placementId);
  const component = (c, n) => find(c.design.uiComponents, n.componentId);
  const partOf = (c, n) => find(component(c, n)?.parts, n.partId);
  const strip = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([key]) => !keys.includes(key)));
  const keep = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([key]) => keys.includes(key)));
  const local = [
    'pageId',
    'interaction',
    'id',
    'componentId',
    'partId',
    'placementId',
    'ownProps',
    'variant',
    'group',
    'parentId',
    'parentRef',
    'overrides',
    'z'
  ];
  const inheritable = U.properties.filter(
    (k) =>
      !['x', 'y', 'z', 'anchor', 'locked', 'hidden', 'relative', 'scale', 'variant', 'interaction'].includes(
        k
      )
  );
  function defaults(c, n, d, clean = false) {
    if (!linked(n)) return { ...n };
    const def = component(c, n),
      part = find(def?.parts, n.partId);
    let key = n.variant;
    if (def && !clean) for (const scope of U.scopes.slice(1)) key = U.values(c, n, scope, d)?.variant ?? key;
    const variant = find(def?.variants, key);
    const override = variant?.parts.find((p) => p.partId === n.partId);
    const style = find(c.design.uiStyles, n.styleId);
    const theme = find(c.design.uiThemes, c.settings.theme ?? c.sheet?.themeId);
    const rule = style && theme?.rules.find((r) => r.styleId === style.id);
    const out = {
      ...n,
      ...(part ? keep(part.node, inheritable) : {}),
      ...style?.values,
      ...rule?.values,
      ...override?.values,
      ...keep(n, n.ownProps || [])
    };
    if (override?.omit) out.variantOmitted = true;
    if (override?.dx && !n.ownProps?.includes('x')) out.x += override.dx;
    if (override?.dy && !n.ownProps?.includes('y')) out.y += override.dy;
    return out;
  }
  function create(list, name, properties) {
    check(name?.trim(), '请填写名称');
    const data = { id: uid(), name: name.trim(), ...structuredClone(properties) };
    list.push(data);
    return data;
  }
  const makeStyle = (c, name, values) => create(c.design.uiStyles, name, { values });
  const makeTheme = (c, name, rules) => create(c.design.uiThemes, name, { rules });
  const makeVariant = (def, name, parts) => create((def.variants ??= []), name, { parts });
  function useStyle(n, style) {
    if (style) {
      n.styleId = style.id;
      n.ownProps = (n.ownProps || []).filter((k) => !Object.hasOwn(style.values, k));
    } else delete n.styleId;
  }
  function uses(state, accept) {
    const out = [];
    for (const sheet of state.uiDesign.uiPlans) {
      const owner = find(U.plans(state), sheet.sourceId) || sheet;
      for (const n of owner.nodes || []) if (n.hud && accept(n)) out.push({ name: sheet.name, sheet, n });
    }
    for (const plan of U.plans(state))
      for (const n of plan.nodes || []) if (!n.hud && accept(n)) out.push({ name: plan.name, plan, n });
    for (const page of state.uiDesign.uiPages || [])
      for (const n of page.nodes) if (accept(n)) out.push({ name: page.name, page, n });
    return out;
  }
  const styleUses = (state, id) => uses(state, (n) => n.styleId === id);
  function variantImpact(c, n, variant) {
    return parts(c, n).flatMap((v) => {
      const target = variant?.parts.find((p) => p.partId === v.partId);
      if (!target?.omit) return [];
      const overrides = new Set([
        ...(v.ownProps || []),
        ...U.scopes.slice(1).flatMap((k) => Object.keys(U.values(c, v, k) || {}))
      ]);
      return [
        (v.label || v.type) +
          ' 将隐藏' +
          (overrides.size ? '，保留 ' + overrides.size + ' 项局部设置，切回后生效' : '')
      ];
    });
  }
  function chooseVariant(c, n, id, scope) {
    const def = component(c, n);
    check(def && (!id || find(def.variants, id)), '变体不存在');
    const list = parts(c, n);
    check(
      !list.some((v) => U.project(c, v).locked || U.mask(c, v, ['variant'], scope)),
      '部分图层已锁定或存在优先级更高的变体'
    );
    for (const v of list) U.edit(c, v, { variant: id }, scope);
  }
  Object.assign(U, {
    create,
    makeStyle,
    makeTheme,
    makeVariant,
    useStyle,
    uses,
    styleUses,
    variantImpact,
    chooseVariant
  });
  function defineComponent(c, members, name) {
    check(
      name?.trim() && members.length && members.every((n) => n.hud && !U.project(c, n).locked),
      '请选择未锁定的 HUD 图层'
    );
    const placementId = uid(),
      id = uid(),
      parts = [],
      ids = new Map(members.map((n) => [n.id, uid()]));
    for (const n of members) {
      const part = structuredClone(strip(defaults(c, n), local));
      const p = { id: ids.get(n.id), node: part };
      if (ids.has(n.parentId)) p.parent = ids.get(n.parentId);
      parts.push(p);
    }
    const def = { id, name: name.trim(), parts, variants: [] };
    for (const n of members)
      Object.assign(n, { componentId: id, partId: ids.get(n.id), placementId, ownProps: [], variant: '' });
    c.design.uiComponents.push(def);
    return def;
  }
  function placeComponent(c, def, center, scope = 'base') {
    const screen = U.screen(c);
    const placementId = uid(),
      ids = new Map(def.parts.map((p) => [p.id, uid()]));
    const views = def.parts.map((p) => U.project(c, p.node, screen, true));
    const first = views[0];
    const members = def.parts.map((p, i) => {
      const a = views[i];
      const n = {
        ...structuredClone(
          strip(a, ['icon', 'sourceW', 'sourceH', 'clipBox', 'arranged', 'overflow', 'variantOmitted'])
        ),
        ...(p.node.icon ? { icon: p.node.icon } : {}),
        id: ids.get(p.id),
        hud: true,
        componentId: def.id,
        placementId,
        partId: p.id,
        ownProps: [],
        ref: { ...screen },
        x: center.x + a.x - first.x,
        y: center.y + a.y - first.y,
        locked: false
      };
      U.add(c, n, scope);
      return n;
    });
    def.parts.forEach((p, i) => {
      if (p.parent)
        U.parent(
          c,
          members[i],
          members.find((n) => n.id === ids.get(p.parent))
        );
    });
    return members;
  }
  function changePart(def, id, patch) {
    const part = find(def.parts, id);
    check(part && Object.keys(patch).every((k) => inheritable.includes(k)), '组件属性无效');
    Object.assign(part.node, patch);
  }
  function unique(rows, title) {
    check(
      Array.isArray(rows) &&
        rows.every((r) => r && typeof r.id === 'string' && r.id) &&
        new Set(rows.map((r) => r.id)).size === rows.length,
      title + '标识无效或重复'
    );
  }
  validators.push((state, hasMedia) => {
    const design = state.uiDesign;
    for (const def of design.uiComponents) {
      unique(def.parts, '组件图层');
      check(def.parts.length, '组件缺少图层');
      for (const p of def.parts) {
        check(!p.node?.capsuleId || find(state.items, p.node.capsuleId), '组件胶囊不存在');
        check(!p.node?.icon || hasMedia(p.node.icon), '组件图标不存在');
        check(plain(p.node) && p.node.hud && !p.node.componentId, '组合组件只包含 HUD');
        window.KapsuleProjects.validateTouch(p.node);
        let depth = 0;
        for (let child = p; child.parent; child = find(def.parts, child.parent))
          check(find(def.parts, child.parent)?.node.type === '容器' && ++depth <= 32, '组件父容器无效或循环');
      }
    }
    const valid = (values) => {
      check(plain(values), '样式内容无效');
      for (const [key, value] of Object.entries(values)) {
        check(inheritable.includes(key), '样式含未支持的属性');
        U.validateValue(key, value, hasMedia);
      }
    };
    for (const style of design.uiStyles) valid(style.values);
    for (const theme of design.uiThemes) {
      check(
        Array.isArray(theme.rules) &&
          theme.rules.every((r) => find(design.uiStyles, r.styleId)) &&
          new Set(theme.rules.map((r) => r.styleId)).size === theme.rules.length,
        '主题样式无效'
      );
      for (const rule of theme.rules) valid(rule.values);
    }
    for (const s of design.uiPlans) check(!s.themeId || find(design.uiThemes, s.themeId), '游戏主题不存在');
    for (const def of design.uiComponents) {
      unique(def.variants || [], '组件变体');
      for (const v of def.variants || []) {
        check(typeof v.name === 'string' && Array.isArray(v.parts), '变体内容无效');
        for (const p of v.parts) {
          check(find(def.parts, p.partId) && [p.dx ?? 0, p.dy ?? 0].every(Number.isFinite), '变体图层无效');
          if (p.values) valid(p.values);
        }
      }
    }
    for (const n of allNodes(state)) {
      if (n.styleId) check(find(design.uiStyles, n.styleId), '图层关联的样式不存在');
      if (n.componentId)
        check(
          n.hud && n.placementId && find(find(design.uiComponents, n.componentId)?.parts, n.partId),
          '图层关联的组件不存在'
        );
      if (n.ownProps)
        check(Array.isArray(n.ownProps) && n.ownProps.every((k) => U.properties.includes(k)), '局部属性无效');
    }
  });
  Object.assign(U, {
    references,
    portableNode,
    nodeOnly,
    records,
    validators,
    editors,
    refs,
    register,
    unique,
    linked,
    allNodes,
    parts,
    component,
    partOf,
    defaults,
    defineComponent,
    placeComponent,
    changePart,
    strip,
    keep,
    inheritable
  });
});
