'use strict';
(() => {
  const P = window.PG,
    { check, valid } = P;
  const scopes = {
    all: '整个工作区',
    growthGraphs: '指定成长图',
    growthBranches: '下游分支',
    growthZones: '视觉分区',
    selection: '当前选区',
    growthItems: '指定成长项',
    growthRange: '等级区间',
    growthLimits: '互斥组与条件',
    growthTracks: '等级体系',
    growthCurves: '成长曲线',
    growthShared: '共享成长规则',
    growthStats: '属性叠加规则',
    growthRetentions: '资源保留规则',
    growthSettlements: '结算规则',
    growthRespecs: '洗点规则',
    growthResets: '重置规则',
    growthProfiles: '走查起点',
    growthPlans: '走查方案',
    growthCases: '验证用例',
    growthRuns: '走查记录',
    growthTemplates: '成长模板',
    growthVersions: '成长图快照'
  };
  const rangeKinds = ['growthItems', 'growthTracks', 'growthCurves'];
  const primary = (scope, opt = {}) =>
    scope === 'growthRange'
      ? opt.rangeKind || 'growthItems'
      : ['growthBranches', 'selection'].includes(scope)
        ? 'growthItems'
        : scope;
  const dependencies = {
    necessary: '带上必要依赖',
    references: '仅保留外部引用',
    extended: '带上引用所在的整张图'
  };
  const record = (v) => v && typeof v === 'object' && !Array.isArray(v);
  function range(from, to) {
    check(
      Number.isSafeInteger(from) && from >= 0 && Number.isSafeInteger(to) && to >= from,
      '等级区间需要递增的非负整数'
    );
  }
  function prepareScope(d) {
    const s = d.growthScope;
    if (d.scope === 'growthRange') {
      check(s, '等级区间缺少 growthScope');
      range(s.from, s.to);
    }
    if (s !== undefined) {
      check(
        record(s) &&
          record(s.focus) &&
          Object.keys(s.focus).length &&
          Object.keys(s).every((k) => ['focus', 'from', 'to', 'dependencies'].includes(k)) &&
          (s.dependencies === undefined || Object.hasOwn(dependencies, s.dependencies)),
        '成长交换范围无效'
      );
      const kinds = Object.keys(s.focus);
      if (d.scope === 'growthRange')
        check(kinds.length === 1 && rangeKinds.includes(kinds[0]), '请选择一个等级区间的对象类型');
      else
        check(
          s.from === undefined &&
            s.to === undefined &&
            d.scope !== 'all' &&
            kinds.includes(primary(d.scope)) &&
            kinds.every(
              (k) =>
                k === primary(d.scope) ||
                (k === 'growthItems' && ['growthLimits', 'growthZones'].includes(d.scope))
            ),
          '范围与选定对象不符'
        );
      for (const [k, list] of Object.entries(s.focus)) {
        check(
          P.collections.includes(k) &&
            Array.isArray(list) &&
            list.length &&
            list.every(valid) &&
            new Set(list).size === list.length,
          '范围包含重复或无效标识'
        );
        if (d.mode === 'full') {
          const ids = new Set((d[k] || []).map((r) => r.id));
          check(
            list.every((id) => ids.has(id)),
            '范围缺少所选' + P.labels[k]
          );
        }
      }
    }
    if (d.growthTaskId !== undefined)
      check(valid(d.growthTaskId) && d.mode === 'delta', '成长任务只接收带标识的增量文件');
    if (d.growthEdits !== undefined) P.prepareEdits(d);
  }
  function focusFor(a, scope, ids, opt) {
    const k = primary(scope, opt);
    check(
      Object.hasOwn(scopes, scope) && a[k] instanceof Map && ids.length && ids.every((id) => a[k].has(id)),
      '请选择要导出的' + (scopes[scope] || '内容')
    );
    if (scope === 'growthRange') {
      range(opt.from, opt.to);
      check(rangeKinds.includes(k), '请选择等级区间对象');
    }
    const focus = { [k]: [...new Set(ids)] };
    if (scope === 'growthBranches') {
      const set = new Set(ids),
        edges = P.structure(a).out;
      for (const id of set) for (const child of edges.get(id) || []) set.add(child);
      focus.growthItems = [...set];
    }
    if (['growthZones', 'growthLimits'].includes(k)) {
      const rows = ids.flatMap((id) => (k === 'growthZones' ? a.zoneNodes(id) : a.members(id)));
      if (rows.length) focus.growthItems = [...new Set(rows.map((r) => r.id))];
    }
    return focus;
  }
  function focusRows(d, focus = d.growthScope?.focus) {
    return P.dependents(
      d,
      Object.fromEntries(Object.entries(focus || {}).map(([k, ids]) => [k, new Set(ids)]))
    );
  }
  // Structural parents are always present. Only explicit roots pull in the whole graph.
  // A referenced prerequisite pulls in its paths and conditions, never unrelated siblings.
  function exportScope(rows, scope, ids, opt) {
    const X = window.WorkspaceIO,
      a = P.index(rows),
      all = scope === 'all',
      focus = all ? null : focusFor(a, scope, ids, opt),
      mode = all ? 'necessary' : opt.dependencies || 'necessary',
      roots = focusRows(rows, focus),
      included = Object.fromEntries(P.collections.map((k) => [k, new Set()])),
      todo = [],
      needed = new Set(),
      hints = new Map(),
      out = {};
    check(Object.hasOwn(dependencies, mode), '请选择依赖范围');
    if (focus)
      out.growthScope = {
        focus,
        dependencies: mode,
        ...(scope === 'growthRange' ? { from: opt.from, to: opt.to } : {})
      };
    const children = new Map();
    for (const [k, [field, parent]] of Object.entries(P.owners)) {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push([k, P.group(rows[k], field)]);
    }
    const inRange = (k, r) =>
      scope !== 'growthRange' ||
      !roots[k]?.has(r.id) ||
      !(r.at || r.level) ||
      ((r.at || r.level) >= opt.from && (r.at || r.level) <= opt.to);
    function add(k, id) {
      if (!id || included[k]?.has(id)) return;
      const r = a[k]?.get(id);
      if (!r || !included[k] || !inRange(k, r)) return;
      included[k].add(id);
      todo.push([k, r]);
    }
    function hint(k, id, name) {
      hints.set(X.token(k, id), { kind: k, id, name: name || a.caption(k, id) || id });
    }
    if (all) {
      for (const k of P.collections) for (const r of rows[k]) add(k, r.id);
    } else {
      for (const [k, set] of Object.entries(roots)) for (const id of set) add(k, id);
    }
    const extra = opt.extra || {};
    const expanded = new Set(extra.growthGraphs || []);
    for (const [k, list] of Object.entries(extra)) for (const id of list) add(k, id);
    if (scope === 'growthPresets') {
      for (const id of ids) {
        const preset = a.growthPresets.get(id);
        if (preset.scope === 'all') continue;
        const k = primary(preset.scope, preset);
        const found = preset.ids.filter((key) => a[k].has(key));
        if (!found.length) continue;
        const chosen = focusFor(a, preset.scope, found, preset);
        for (const key of chosen.growthGraphs || []) expanded.add(key);
        for (const [kind, selected] of Object.entries(chosen)) for (const key of selected) add(kind, key);
      }
    }
    const controls = new Set();
    for (const [k, r] of todo) {
      if (!all && (k !== 'growthGraphs' || mode === 'extended' || expanded.has(r.id))) {
        for (const [kind, owned] of children.get(k) || []) for (const sub of owned(r.id)) add(kind, sub.id);
      }
      if (P.archiveKinds?.includes(k)) continue;
      const target = P.target(k, r);
      X.translateGrowth(k, structuredClone(r), (kind, key) => {
        const outside = target && kind === target[1] && key === r[target[0]];
        const mayHold =
          outside ||
          k === 'growthRuns' ||
          (kind === 'growthPaths' && ['growthChecks', 'growthEffects'].includes(k));
        if (
          kind === 'objects' ||
          kind === 'levels' ||
          (mode === 'references' && mayHold) ||
          (opt.boundary && mayHold && ['growthItems', 'growthPaths'].includes(kind) && !roots[kind]?.has(key))
        )
          hint(kind, key);
        else if (kind === 'items') needed.add(key);
        else if (!all) add(kind, key);
        return key;
      });
      if (!all && ['stat', 'attribute'].includes(r.kind) && a.stats.has(r.key))
        add('growthStats', a.stats.get(r.key).id);
      if (
        !all &&
        mode !== 'references' &&
        k === 'growthSteps' &&
        ['end', 'start'].includes(r.kind) &&
        !controls.has(r.kind)
      ) {
        controls.add(r.kind);
        for (const rule of rows.growthRetentions) add('growthRetentions', rule.id);
        if (r.kind === 'end') for (const rule of rows.growthSettlements) add('growthSettlements', rule.id);
      }
    }
    for (const k of P.collections) {
      out[k] = rows[k].filter((r) => included[k].has(r.id));
      if (scope === 'growthRange') {
        for (const r of out[k])
          if (roots[k]?.has(r.id)) {
            for (const f of ['overrides', 'markers'])
              if (r[f])
                r[f] = Object.fromEntries(Object.entries(r[f]).filter(([n]) => n >= opt.from && n <= opt.to));
          }
      }
    }
    for (const id of needed)
      for (const attr of a.items.get(id)?.attrs || [])
        if (attr.type === 'capsule' && attr.value) needed.add(attr.value);
    X.dependencies(out, rows, needed, 'progression');
    const external = [...hints.values()].filter(
      (r) => !included[r.kind]?.has(r.id) && !(r.kind === 'items' && needed.has(r.id))
    );
    if (external.length) out.growthRefs = external;
    return out;
  }
  function scopeBaseline(snapshot, opt) {
    const X = window.WorkspaceIO;
    const kind = primary(opt.scope, opt);
    const rows = X.rows(snapshot),
      previous = new Set(rows[kind].map((r) => r.id));
    const ids = opt.ids.filter((id) => previous.has(id));
    // A selected graph or branch may have been created after this snapshot.
    // Keep a baseline for previously existing dependencies without scheduling
    // removal of unrelated objects absent from the selection.
    const old = ids.length ? X.exportData(snapshot, 'progression', { ...opt, ids }) : { baseline: {} };
    for (const k of X.allowed.progression) {
      for (const r of rows[k]) old.baseline[X.token(k, r.id)] ??= X.baseOf(r, k);
    }
    return old;
  }
  function replaceGraphs(c) {
    const ids = c.d.growthScope?.focus.growthGraphs;
    return ids ? new Set(ids.map((id) => c.m.resolve('growthGraphs', id))) : c.included.growthGraphs;
  }
  Object.assign(P, {
    exchangeScopes: scopes,
    scopeKind: primary,
    dependencies,
    rangeKinds,
    focusFor,
    focusRows,
    prepareScope,
    exportScope,
    scopeBaseline,
    replaceGraphs
  });
})();
