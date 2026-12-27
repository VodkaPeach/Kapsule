'use strict';
(() => {
  const U = window.UID;
  const exchangeScopes = {
    all: '整个工作区',
    uiPlans: '指定界面方案',
    uiPages: '指定游戏页面',
    uiComponents: '指定界面组件',
    uiFlows: '指定界面流程',
    uiFeedback: '指定反馈编排',
    uiMotions: '指定动效',
    uiLessons: '指定教学流程',
    uiCases: '指定走查用例',
    uiChecks: '指定检查组合',
    uiDeliveries: '指定交付设置',
    uiPreviews: '指定预览条件'
  };
  const packages = {
    linked: '带上所需依赖',
    related: '另含相关流程、反馈和用例',
    only: '只带所选内容和依赖标识'
  };
  function index(a) {
    const X = window.WorkspaceIO;
    const rows = new Map(),
      forward = new Map(),
      reverse = new Map();
    const insert = (map, k, t) => {
      if (!map.has(k)) map.set(k, new Set());
      map.get(k).add(t);
    };
    for (const k of X.allowed.ui)
      for (const r of a[k] || []) {
        const token = X.token(k, r.id);
        rows.set(token, { k, r });
        const add = (kind, id) => {
          if (id) {
            const target = X.token(kind, id);
            if (target !== token) {
              insert(forward, token, target);
              insert(reverse, target, token);
            }
          }
          return id;
        };
        if (k === 'plans') {
          for (const id of X.planIds(r)) add('items', id);
          for (const id of X.mediaIds(r)) add('media', id);
          U.references(r.nodes, add, true);
          U.references(r.backgrounds, add);
        } else if (k === 'items') add('groups', r.groupId);
        else if (k === 'uiPlans' || k === 'gameScenes' || k === 'uiLayouts') {
          X.translateInterface(k, X.copy(r), add);
        } else if (X.uiKinds.includes(k)) {
          U.references(r, add, true);
        }
      }
    return { rows, forward, reverse };
  }
  // Identity comes from the actual page, sheet or flow. Dependencies never become owners.
  function owners(k, r) {
    const { token } = window.WorkspaceIO;
    const result = [token(k, r.id)];
    if (k === 'uiLayouts') {
      if (r.pageId) result.push(token('uiPages', r.pageId));
      if (r.uiId) result.push(token('uiPlans', r.uiId));
    }
    if (k === 'uiRoutes' && r.flowId) result.push(token('uiFlows', r.flowId));
    return result;
  }
  function scopedRows(a, scope, ids, opt) {
    const X = window.WorkspaceIO,
      { token, check } = X;
    const include = opt.uiInclude || 'linked';
    check(Object.hasOwn(exchangeScopes, scope) && Object.hasOwn(packages, include), '界面导出范围无效');
    const graph = index(a),
      focus = new Set(ids.map((id) => token(scope, id))),
      selected = new Set(focus);
    for (const key of focus) check(graph.rows.has(key), '导出范围中有已移除的对象');
    const more = new Set([
      'uiFlows',
      'uiRoutes',
      'uiCases',
      'uiChecks',
      'uiFeedback',
      'uiLessons',
      'uiPreviews'
    ]);
    const expanded = new Set();
    const follow = () => {
      for (const key of selected) {
        if (expanded.has(key)) continue;
        expanded.add(key);
        const row = graph.rows.get(key);
        if (!row) continue;
        const { k } = row;
        if (include !== 'only' && k !== 'gameScenes') {
          for (const ref of graph.forward.get(key) || []) selected.add(ref);
        }
        for (const ref of graph.reverse.get(key) || []) {
          const item = graph.rows.get(ref);
          if (!item) continue;
          if (owners(item.k, item.r).includes(key)) selected.add(ref);
          if (include === 'only') continue;
          if (k === 'plans' && (item.k === 'gameScenes' || (item.k === 'uiLayouts' && !item.r.uiId)))
            selected.add(ref);
          if (
            include === 'related' &&
            more.has(item.k) &&
            (focus.has(key) || k === 'uiPages' || k === 'uiFlows' || k === 'uiFeedback')
          )
            selected.add(ref);
        }
      }
    };
    follow();
    if (scope === 'uiDeliveries' && include !== 'only') {
      const has = (k, id) => !id || selected.has(token(k, id));
      const add = (k, id) => selected.add(token(k, id));
      // A route first reached on a popup can itself open a new page or trigger feedback.
      do {
        U.deliveryRelated(a, has, add);
        if (expanded.size === selected.size) break;
        follow();
      } while (true);
    }
    const slice = Object.fromEntries(
      X.allowed.ui.map((k) => [k, (a[k] || []).filter((r) => selected.has(token(k, r.id)))])
    );
    // Filter the links to other control plans without deleting their local counterparts on return.
    slice.gameScenes = slice.gameScenes.map((g) => ({
      ...g,
      links: g.links.filter((l) => selected.has(token('plans', l.planId)))
    }));
    if (opt.light) for (const k of ['media', 'uiFiles']) slice[k] = slice[k].map(({ data, ...ref }) => ref);
    slice.uiScope = { ids: [...new Set(ids)], include };
    return slice;
  }
  function scopedBaseline(snapshot, opt) {
    const X = window.WorkspaceIO;
    const keys = new Set(snapshot.uiDesign?.[opt.scope]?.map((v) => v.id));
    const ids = opt.ids.filter((id) => keys.has(id));
    return ids.length ? X.exportData(snapshot, 'ui', { ...opt, ids }) : { baseline: {} };
  }
  function manifest(d) {
    const X = window.WorkspaceIO;
    if (d.uiTaskId != null) X.check(X.validId(d.uiTaskId), '界面任务标识无效');
    if (d.scope === 'all') {
      X.check(!d.uiScope, '整个工作区不能指定局部范围');
      return;
    }
    const info = (d.uiScope ??= { ids: d[d.scope].map((v) => v.id) });
    X.check(
      U.plain(info) &&
        Object.keys(info).every((k) => ['ids', 'include'].includes(k)) &&
        Array.isArray(info.ids) &&
        info.ids.length &&
        info.ids.every(X.validId) &&
        new Set(info.ids).size === info.ids.length &&
        Object.hasOwn(packages, info.include || 'linked'),
      '请明确界面交换范围'
    );
    if (d.mode === 'full') {
      const found = new Set(d[d.scope].map((v) => v.id));
      X.check(
        info.ids.every((id) => found.has(id)),
        '指定范围缺少' + X.labels[d.scope]
      );
      const allowed = scopedRows(d, d.scope, info.ids, { uiInclude: info.include });
      for (const k of X.allowed.ui)
        X.check(allowed[k].length === d[k].length, '文件含范围外的' + X.labels[k]);
    }
  }
  function localScope(d, m) {
    return new Set(
      d.uiScope.ids.map((key) => window.WorkspaceIO.token(d.scope, m.resolve(d.scope, key) || key))
    );
  }
  function scopeGuard(ctx) {
    const { d, m, opt } = ctx;
    if (!d.uiScope) return;
    const X = window.WorkspaceIO;
    const roots = localScope(d, m);
    ctx.uiRoots = roots;
    if (d.mode === 'delta') {
      // A delta may contain just one changed dependency. Rebuild its reachable set using the local owners.
      const source = { ...m.original },
        incoming = [];
      for (const k of X.allowed.ui)
        if (d[k].length) {
          const rows = new Map(source[k].map((r) => [r.id, r]));
          for (const row of d[k]) {
            const translated = X.translateRow(k, row, (kind, id) => m.resolve(kind, id) || id, row, d);
            const local = { ...rows.get(translated.id), ...translated };
            for (const key of row.unset || []) delete local[key];
            rows.set(local.id, local);
            incoming.push([k, local]);
          }
          source[k] = Array.from(rows.values());
        }
      const ids = d.uiScope.ids.map((id) => m.resolve(d.scope, id) || id);
      const allowed = new Set();
      for (const snapshot of [m.original, source]) {
        const selectable = ids.filter((id) => U.find(snapshot[d.scope], id));
        if (!selectable.length) continue;
        const slice = scopedRows(snapshot, d.scope, selectable, { uiInclude: d.uiScope.include });
        for (const k of X.allowed.ui) for (const row of slice[k]) allowed.add(X.token(k, row.id));
      }
      for (const [k, row] of incoming)
        X.check(
          allowed.has(X.token(k, row.id)),
          '不能修改界面交换范围外的' + X.labels[k] + ' · ' + X.name(row)
        );
    }
    if (d.uiScope.include === 'only')
      X.check(
        !opt.copy && opt.mode !== 'new' && (m.same || ctx.exchange.links.some((l) => l.source === m.source)),
        '仅带标识的文件需回到原工程，或先导入含依赖的完整内容'
      );
    for (const [k, keys] of Object.entries(d.delete || {}))
      for (const key of keys) {
        const id = m.resolve(k, key),
          old = U.find(m.original[k], id);
        const refs = old ? owners(k, old) : m.link(k, key)?.owners || [];
        X.check(
          refs.some((ref) => roots.has(ref)),
          '不能删除界面交换范围外的' + X.labels[k] + ' · ' + (old?.name || key)
        );
      }
  }
  function impact(ctx, k, prev, next, users) {
    if (!ctx.uiRoots) return;
    const X = window.WorkspaceIO;
    const graph = (ctx.uiGraph ??= index(ctx.m.original));
    const owned = owners(k, prev).some((v) => ctx.uiRoots.has(v));
    if (!owned) users.push('所选范围外的' + X.labels[k] + ' · ' + X.name(prev));
    if (
      [
        'uiComponents',
        'uiStyles',
        'uiAssets',
        'uiFiles',
        'uiDisplays',
        'uiMotions',
        'uiCopyLinks',
        'media',
        'items'
      ].includes(k)
    ) {
      for (const key of graph.reverse.get(X.token(k, prev.id)) || []) {
        const other = graph.rows.get(key);
        if (other && !owners(other.k, other.r).some((v) => ctx.uiRoots.has(v)))
          users.push(X.labels[other.k] + ' · ' + X.name(other.r));
      }
    }
  }
  Object.assign(U, {
    exchangeScopes,
    packages,
    referenceGraph: index,
    scopeOwners: owners,
    scopedRows,
    scopedBaseline,
    scopeManifest: manifest,
    scopeGuard,
    scopeImpact: impact
  });
})();
