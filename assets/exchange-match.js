'use strict';
(() => {
  const X = window.WorkspaceIO;
  const { kinds, labels, check, copy, fingerprint, validId } = X;
  const uid = () =>
    globalThis.crypto.randomUUID?.() ||
    Array.from(crypto.getRandomValues(new Uint32Array(4)), (v) => v.toString(36)).join('-');
  const name = (r) => r?.title || r?.name || r?.label || r?.id;
  const token = (k, id) => JSON.stringify([k, id]);
  function rows(s) {
    const c = s.controls || {},
      out = {};
    for (const k of kinds) out[k] = copy(s[k] || s.cycle?.[k] || s.levelDesign?.[k] || s.progression?.[k] || s.economy?.[k] || s.behavior?.[k] || s.uiDesign?.[k] || c[k] || []);
    for (const r of out.items) if (c.colors?.[r.id]) r.mappingColor = c.colors[r.id];
    for (const s of out.systems) delete s.edgeIds;
    for (const e of out.edges)
      if (!e.direction)
        e.direction = out.relationTypes.find((t) => t.id === e.relationTypeId)?.direction || 'forward';
    out.media = [...new Set([...Object.keys(c.media || {}), ...Object.keys(c.missing || {})])].map((id) => ({
      id,
      name: c.mediaNames?.[id] || c.missing?.[id] || id,
      ...(c.media?.[id] ? { data: c.media[id] } : {})
    }));
    for (const [key, review] of Object.entries(c.reviews || {})) {
      let parts;
      try {
        parts = JSON.parse(key);
      } catch {
        continue;
      }
      const p = out.plans.find((r) => r.id === parts[0]);
      if (p) (p.reviews ??= []).push({ parts, ...copy(review) });
    }
    return out;
  }
  function stateFrom(s, out) {
    for (const k of [...X.graph, ...X.common]) s[k] = out[k];
    for (const k of X.cycle) s.cycle[k] = out[k];
    if (s.uiDesign) for (const k of X.uiKinds) s.uiDesign[k] = out[k];
    if (s.behavior) for (const k of X.behavior) s.behavior[k] = out[k];
    if (s.levelDesign) for (const k of X.level) s.levelDesign[k] = out[k];
    if (s.progression) for (const k of X.progression) s.progression[k] = out[k];
    if (s.economy) for (const k of X.economy) s.economy[k] = out[k];
    if (out.plans.length) {
      const original = s.controls || {};
      const c = (s.controls = { ...original });
      c.plans = copy(out.plans);
      c.colors = Object.fromEntries(out.items.filter((r) => r.mappingColor).map((r) => [r.id, r.mappingColor]));
      c.media = Object.fromEntries(out.media.filter((r) => r.data).map((r) => [r.id, r.data]));
      c.missing = Object.fromEntries(out.media.filter((r) => !r.data).map((r) => [r.id, r.name || r.id]));
      c.mediaNames = Object.fromEntries(out.media.map((r) => [r.id, r.name || r.id]));
      c.reviews = {};
      for (const p of c.plans) {
        for (const { parts, ...review } of p.reviews || []) c.reviews[JSON.stringify(parts)] = review;
        delete p.reviews;
      }
      for (const key of ['colors', 'reviews', 'missing', 'mediaNames', 'media'])
        if (!Object.keys(c[key]).length && !Object.hasOwn(original, key)) delete c[key];
    }
    for (const i of s.items) delete i.mappingColor;
    return s;
  }
  const role = (r, groups) =>
    (
      groups.find((g) => g.id === r?.groupId) ||
      window.KapsuleProjects.fixedGroups.find((g) => g.id === r?.groupId)
    )?.fixedRole;
  // A project without stored controls presents one editable default plan.
  X.defaultPlan = () => ({ id: 'default-plan', name: '默认方案', scenes: [], bindings: [] });
  function match(s, d, opt = {}) {
    const local = rows(s),
      source = opt.copy ? 'copy-' + (opt.copyId || uid()) : d.source || 'input-' + fingerprint(d);
    const links = s.exchange?.links || [],
      choices = [],
      problems = [],
      ids = new Map(),
      hits = new Map();
    const same = source === (s.exchange?.source || opt.source);
    // Only the original placeholder has a virtual local counterpart. Never
    // revive a real plan that the user has deleted since export.
    if (same && d.workspace === 'mapping' && !local.plans.length) {
      const plan = X.defaultPlan();
      if (d.plans.some(p => p.id === plan.id) &&
          X.canonical(d.baseline?.[token('plans', plan.id)]) === X.canonical(X.baseOf(plan, 'plans')))
        local.plans.push(plan);
    }
    const keyed = Object.fromEntries(kinds.map((k) => [k, window.LD.byId(local[k])]));
    const find = (k, id) => keyed[k].get(id);
    const range =
      d.scope === 'all'
        ? ''
        : token(
            d.scope,
            (d.uiScope ? [...d.uiScope.ids] : d.ecTargets ? [...d.ecTargets] : d.ecScope ? window.EC.selectionKeys(d.ecScope) : d.workspace === 'behavior' && d.scope === 'selection' ? window.SB.selectionKeys(d) : (d[d.scope] || (d.workspace === 'level' ? d.objects : d.workspace === 'progression' ? d.growthItems : d.instances)).map((r) => r.id)).sort()
          );
    const indexed = new Map();
    for (const l of links) {
      if (l.source !== source || (l.range && l.range !== range)) continue;
      const key = token(l.kind, l.key);
      if (l.range || !indexed.has(key)) indexed.set(key, l);
    }
    const link = (k, key) => indexed.get(token(k, key));
    const forkFlows = new Set();
    for (const k of kinds) {
      const used = new Set();
      for (const r of d[k]) {
        const t = token(k, r.id),
          l = link(k, r.id),
          fixed = k === 'groups' && r.fixedRole;
        let id = l?.id || (same && find(k, r.id) ? r.id : null);
        const original = id;
        if (
          k === 'flows' &&
          id &&
          [r.from, r.to].some((key) => opt.matches?.[token('phases', key)] === '@new')
        ) {
          const selected = new Set(d.loops.map((a) => link('loops', a.id)?.id || (same ? a.id : null)));
          if (local.loops.some((a) => !selected.has(a.id) && a.flows.includes(id))) {
            forkFlows.add(t);
            id = null;
          }
        }
        if (fixed) {
          const g = local.groups.find((g) => g.fixedRole === fixed);
          check(g, '未知固定分组 ' + fixed);
          id = g.id;
        }
        const numeric = X.economy.includes(k);
        if (numeric && !opt.copy) {
          const mapped = (kind, key) => ids.get(token(kind, key)) || link(kind, key)?.id || (same ? key : null);
          const shared = X.matchEconomy(local, k, r, mapped);
          if (shared) id = shared.id;
          else if (X.forkEconomy(k, r, opt, d)) id = null;
        }
        let candidates =
          k === 'uiLayouts' || (X.level.includes(k) && k !== 'levels') || (X.progression.includes(k) && k !== 'growthGraphs') ||
          (X.behavior.includes(k) && k !== 'behaviorPlans') || (numeric && !X.selectEconomy.includes(k))
            ? []
            : local[k].filter((a) => !a.fixedRole);
        if (k === 'items' && ('groupId' in r || d.mode === 'full')) {
          const req = role(r, d.groups);
          candidates = candidates.filter((a) => role(a, local.groups) === req);
        }
        const selectable = [
          ...X.selectEconomy,
          'groups',
          'items',
          'relationTypes',
          'systems',
          'phases',
          'loops',
          'plans',
          'levels',
          'growthGraphs',
          'behaviorPlans',
          'uiPlans', 'gameScenes', 'uiDevices',
          ...(opt.uiTemplate || opt.matches?.[t] === '@new' ? X.uiKinds.filter(k=>k!=='uiLayouts') : []),
          'media'
        ].includes(k);
        const similar = candidates.filter((a) => name(a) === name(r) && !used.has(a.id));
        if (selectable && !fixed && !opt.copy && !opt.behaviorTask && !opt.growthTask && !opt.uiTask && (!id || find(k, id))) {
          const incompatible =
            k === 'items' && local.items.some((a) => name(a) === name(r) && !candidates.includes(a));
          let suggestion = id;
          if (!id) {
            const common = ['items', 'groups', 'relationTypes', 'ecUnits'].includes(k);
            suggestion =
              similar.length === 1 && common
                ? similar[0].id
                : similar.length || incompatible || (d.mode === 'delta' && !r.name && !r.title && k !== 'media')
                  ? ''
                  : '@new';
          }
          if (id && !candidates.some((a) => a.id === id) && k === 'items') suggestion = '';
          const selection = opt.matches?.[t] ?? suggestion;
          choices.push({
            t,
            k,
            r,
            candidates,
            selection,
            reason: incompatible ? '分组身份不同' : similar.length ? '同名候选' : '',
            linked: !!id
          });
          if (!selection) problems.push(labels[k] + '「' + name(r) + '」请选择对应对象或新建');
          id = selection === '@new' || !selection ? null : selection;
        }
        if (!id) {
          id = opt.created?.[t] || uid();
          if (opt.created) opt.created[t] = id;
        }
        check(validId(id), '目标标识无效');
        if (used.has(id)) problems.push(labels[k] + '「' + name(r) + '」与另一项指向同一对象，请分别选择');
        used.add(id);
        ids.set(t, id);
        const forked = !!original && (opt.matches?.[t] === '@new' || forkFlows.has(t) || (numeric && original !== id));
        hits.set(t, {
          link: forked && range && l?.range !== range ? null : l,
          range: forked ? range : '',
          forked,
          origin: original && find(k, original),
          local: find(k, id),
          same,
          changed: !!l && l.id !== id
        });
      }
    }
    const resolve = (k, id) => {
      if (!id) return id;
      const t = token(k, id);
      const known = ids.get(t) || link(k, id)?.id;
      if (known) return known;
      if (same && find(k, id)) return id;
      if (k === 'groups') {
        const fixed = window.KapsuleProjects.fixedGroups.find((g) => g.id === id);
        if (fixed) return local.groups.find((g) => g.fixedRole === fixed.fixedRole)?.id;
      }
      return null;
    };
    return {
      source,
      local,
      choices,
      problems,
      resolve,
      hits,
      link,
      same,
      range,
      bind: (k, key, id) => ids.set(token(k, key), id)
    };
  }
  Object.assign(X, { uid, name, token, role, rows, stateFrom, match });
})();
