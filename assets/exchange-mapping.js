'use strict';
(() => {
  const X = window.WorkspaceIO;
  const { check, role } = X;
  const variants = (b) => [b.base, ...Object.values(b.changes || {})].filter(Boolean);
  const targets = (b) => variants(b).flatMap((v) => [...v.targets, ...(v.refs || [])]);
  const mediaIds = (p) =>
    new Set(
      [...(p.nodes || []).map((n) => n.icon), ...Object.values(p.backgrounds || {}).map((b) => b.id)].filter(
        Boolean
      )
    );
  const planIds = (p) =>
    new Set([
      ...(p.bindings || []).flatMap(targets),
      ...(p.nodes || []).map((n) => n.capsuleId).filter(Boolean),
      ...(p.combos || []).flatMap((c) => c.ids),
      ...Object.keys(p.frequency || {}),
      ...Object.keys(p.requirements || {}),
      ...(p.order || [])
    ]);
  Object.assign(X, { planIds, mediaIds });
  X.exporters.mapping = (a, scope, selected, opt) => {
    const plans = a.plans.filter((p) => scope === 'all' || selected.includes(p.id));
    check(plans.length, '请先保存一套控制方案');
    for (const p of plans) {
      for (const n of p.nodes || []) window.UID.portableNode(n);
      for (const b of Object.values(p.backgrounds || {})) delete b.assetId;
    }
    const ids = new Set(plans.flatMap((p) => [...planIds(p)]));
    if (!opt.usedOnly) for (const i of a.items) if (role(i, a.groups)) ids.add(i.id);
    const needed = new Set(plans.flatMap((p) => [...mediaIds(p)]));
    const media = a.media.filter((r) => needed.has(r.id));
    const data = new Map();
    for (const r of media) {
      if (opt.light) {
        delete r.data;
        continue;
      }
      if (!r.data) continue;
      if (data.has(r.data)) {
        r.sameAs = data.get(r.data);
        delete r.data;
      } else data.set(r.data, r.id);
    }
    const out = { plans, media };
    X.dependencies(out, a, ids, 'mapping');
    return out;
  };
  X.adapters.media = (c, r, p) => (p ? r : { name: r.id, ...r });
  X.adapters.plans = (c, r, p) => {
    const item = (id) => c.ref('items', id),
      asset = (id) => c.ref('media', id);
    if (!p) {
      r.scenes ??= [];
      r.bindings ??= [];
    }
    for (const b of r.bindings || []) {
      b.changes ??= {};
      b.scene ??= '';
      check(b.base, '映射 ' + b.id + ' 缺少 base');
      for (const key of Object.keys(b.changes)) {
        const scene = key.split('|')[0];
        check(
          !scene || (r.scenes || p?.scenes || []).some((s) => s.id === scene),
          '映射 ' + b.id + ' 的覆盖场景不存在 · ' + scene
        );
      }
      for (const v of variants(b)) {
        check(Array.isArray(v.keys) && v.keys.length, '映射 ' + b.id + ' 缺少输入位');
        check(Array.isArray(v.targets), '映射 ' + b.id + ' 缺少目标');
        v.targets = v.targets.map(item);
        if (v.refs) v.refs = v.refs.map(item);
        v.trigger ??= '单击';
      }
    }
    for (const g of r.combos || []) g.ids = g.ids.map(item);
    if (r.order) r.order = r.order.map(item);
    for (const k of ['frequency', 'requirements'])
      if (r[k]) r[k] = Object.fromEntries(Object.entries(r[k]).map(([id, v]) => [item(id), v]));
    for (const n of r.nodes || []) {
      if (n.icon) n.icon = asset(n.icon);
      if (n.capsuleId) n.capsuleId = item(n.capsuleId);
    }
    for (const b of Object.values(r.backgrounds || {})) {
      b.id = asset(b.id);
      if (c.d.workspace === 'ui' && b.assetId) b.assetId = c.ref('uiAssets', b.assetId);
    }
    for (const review of r.reviews || []) {
      const parts = review.parts;
      check(Array.isArray(parts) && parts.length === 8 && parts[0] === r.id, '检查记录不属于方案 ' + r.id);
      parts[0] = c.ref('plans', r.id);
      if (c.m.resolve('items', parts[4])) parts[4] = item(parts[4]);
    }
    if (c.d.workspace === 'ui') window.UID.references(r.nodes, c.ref);
    X.prepareDevices?.(c, r, p);
    return r;
  };
  X.cleanPlans = (c, removed) => {
    const { items, plans, groups } = c.out;
    const lost = new Set(removed.items);
    const originally = new Set(
      c.m.original.items.filter((i) => role(i, c.m.original.groups)).map((i) => i.id)
    );
    for (const i of items) if (originally.has(i.id) && !role(i, groups)) lost.add(i.id);
    for (const p of plans) {
      p.bindings = p.bindings.filter((b) => {
        const remove = targets(b).some((id) => lost.has(id));
        if (remove)
          c.changes.push({
            k: 'plans',
            id: b.id,
            title: p.name + ' · 解除映射 ' + b.base.keys.join(' + '),
            action: '删除',
            before: b
          });
        return !remove;
      });
      if (p.combos) p.combos = p.combos.filter((g) => !g.ids.some((id) => lost.has(id)));
      if (p.order) p.order = p.order.filter((id) => !lost.has(id));
      for (const id of lost) {
        delete p.requirements?.[id];
        delete p.frequency?.[id];
      }
      if (c.included.plans.has(p.id)) {
        for (const b of p.bindings)
          for (const v of variants(b)) {
            const roles = v.targets.map((id) =>
              role(
                items.find((i) => i.id === id),
                groups
              )
            );
            check(
              roles.every(Boolean) &&
                (roles.length === 1 || (roles.length === 2 && new Set(roles).size === 2)),
              p.name + ' · 映射目标须为动作、道具或两者搭配'
            );
          }
      }
    }
    const needed = new Set(plans.flatMap((p) => [...mediaIds(p)]));
    for (const p of c.out.uiPlans) {
      for (const id of mediaIds(p)) needed.add(id);
      for (const bg of Object.values(p.extra || {})) needed.add(bg.id);
    }
    for (const r of c.out.uiLayouts) if (r.values?.icon) needed.add(r.values.icon);
    for (const k of Object.keys(window.UID.records))
      window.UID.references(
        c.out[k],
        (kind, id) => {
          if (kind === 'media') needed.add(id);
        },
        true
      );
    c.out.media = c.out.media.filter(
      (r) => needed.has(r.id) || !c.m.original.plans.some((p) => mediaIds(p).has(r.id))
    );
  };
})();
