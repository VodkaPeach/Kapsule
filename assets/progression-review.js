'use strict';
(() => {
  const P = window.PG,
    { check } = P;
  const verbs = {
    add: '新增',
    remove: '删除',
    move: '移动',
    edit: '修改',
    condition: '条件',
    conflict: '冲突'
  };
  const isCell = (e) => e.cell !== undefined;
  const equal = (a, b) => window.WorkspaceIO.canonical(a) === window.WorkspaceIO.canonical(b);
  const rowKey = (k, id, field, cell) => JSON.stringify([k, id, field, cell]);
  function location(a, k, r, local = (kind, id) => a[kind]?.get(id)) {
    const target = P.target(k, r);
    const names = [];
    let graphId = '',
      itemId = '',
      row = r,
      kind = k;
    while (row) {
      if (kind === 'growthGraphs') graphId = row.id;
      if (kind === 'growthItems') itemId = row.id;
      if (row.name || row.title) names.unshift(row.name || row.title);
      if (!P.owners[kind]) break;
      const [field, parent] = P.owners[kind];
      row = local(parent, row[field]);
      kind = parent;
      if (kind === 'growthGraphs' && row) {
        graphId = row.id;
        break;
      }
    }
    if (target && k !== 'growthItems') {
      const [field, type] = target;
      const subject = local(type, r[field]);
      const label = a.caption(type, r[field]) || subject?.title || subject?.name || r.pending?.name;
      if (label && label !== names.at(-1)) names.push(label);
    } else if (r.key) names.push(r.key);
    const name = names.join(' → ') || P.effects[r.kind] || P.conditions[r.kind] || P.labels[k] || r.id;
    return { name, graphId, itemId };
  }
  const rowTitle = (a, k, r) => location(a, k, r).name;
  const fieldLabel = (k, f) =>
    k === 'growthPresets' && Object.hasOwn(P.deliveryLabels, f)
      ? P.deliveryLabels[f]
      : f === 'step'
        ? k === 'growthChecks'
          ? '预期步骤'
          : '步长'
        : P.taskFields[f] || f;
  function selectGrowth(review, d, m, opt) {
    const X = window.WorkspaceIO,
      { token, fingerprint } = X;
    const a = P.index(m.local),
      sources = Object.fromEntries(X.allowed.progression.map((k) => [k, P.byId(d[k])]));
    const byId = (k, id) => a[k]?.get(id) || sources[k]?.get(id);
    const task = opt.growthTask;
    const permissions = task && P.permissions(a, task, d);
    const choices = new Set(opt.growthAllow || []),
      reject = new Set(opt.growthReject || []);
    const focus = d.growthScope?.focus;
    const localFocus =
      focus && P.focusRows(m.local, P.mapScope(d.growthScope, (k, id) => m.resolve(k, id) || id).focus);
    const sentFocus = focus && P.focusRows(d);
    const inFocus = (k, r, prev) => {
      if (!focus) return true;
      if (prev) return localFocus[k]?.has(prev.id);
      if (sentFocus[k]?.has(r.id)) return true;
      const parent = P.owners[k];
      return parent && localFocus[parent[1]]?.has(m.resolve(parent[1], r[parent[0]]));
    };
    const unselected = new Set(),
      selected = new Set(),
      dropped = new Set();
    const leaves = P.editGroups(d),
      mutations = [],
      previousCells = new WeakMap();
    const previous = (r, f, n) => {
      if (!previousCells.has(r)) previousCells.set(r, new Map());
      const fields = previousCells.get(r);
      if (!fields.has(f)) fields.set(f, P.cells(r, f));
      return fields.get(f).get(n);
    };
    const diff = (k, r, prev, field, value, action = 'edit', cell, implicit = false) => {
      const id = m.resolve(k, r.id) || r.id;
      const level = cell ?? (prev || r).at ?? (k === 'growthTiers' ? (prev || r).level : undefined);
      const before = prev && (cell !== undefined ? previous(prev, field, cell) : field ? prev[field] : prev);
      if (action === 'edit' && equal(before, value)) return true;
      let denied = permissions?.(k, r, prev, field, cell, action) || '';
      const parent = P.owners[k];
      const attached = parent && a[parent[1]].has(m.resolve(parent[1], r[parent[0]]));
      if (focus && (prev || attached) && !inFocus(k, r, prev) && !implicit) denied = '随附依赖，只读';
      if (d.scope === 'growthRange') {
        if (
          (prev || attached || (level != null && inFocus(k, r, prev))) &&
          (level == null || !P.inScope(d.growthScope, level) || field === 'at' || field === 'level')
        )
          denied = '超出指定等级区间';
      }
      if (task?.kind === 'xp' && !denied && value !== undefined)
        check(Number.isFinite(value) && value > 0, '每级经验需求必须是正数');
      const key = rowKey(k, r.id, field, cell);
      const chosen = (!denied || choices.has(key)) && !reject.has(key);
      const display =
        action !== 'edit'
          ? action
          : ['x', 'y'].includes(field)
            ? 'move'
            : k === 'growthConditions'
              ? 'condition'
              : 'edit';
      const row = {
        key,
        k,
        id,
        source: r.id,
        owner: token(k, r.id),
        label: X.labels[k],
        field,
        cell,
        level,
        before,
        value,
        action,
        display,
        ...location(a, k, prev || r, byId),
        denied,
        selected: chosen,
        implicit
      };
      review.rows.push(row);
      if (!chosen) {
        if (action === 'add') dropped.add(row.owner);
        unselected.add(row.owner);
      } else selected.add(row.owner);
      return chosen;
    };
    review.m = m;
    review.active = selected;
    review.focus = localFocus;
    const skip = new Set();
    for (const k of X.allowed.progression) {
      const kept = [];
      for (const r of d[k]) {
        const t = token(k, r.id),
          hit = m.hits.get(t),
          prev = hit.local;
        if (!prev) {
          if (diff(k, r, null, '', r, 'add')) {
            check(!leaves.has(t), '逐级修改找不到已有的' + P.labels[k] + ' · ' + r.id);
            kept.push(r);
          } else skip.add(t);
          continue;
        }
        const known = hit.link && !hit.changed && !hit.link.reference;
        const base = (m.same && d.baseline?.[t]) || (known ? hit.link.base : {});
        const remote = known && !m.same ? { ...base, ...hit.link.external } : base;
        const result = { id: r.id },
          whole = { ...prev, ...r },
          edits = leaves.get(t) || new Map();
        // Compare reference values under the matching chosen in this preview, not by label.
        const local = structuredClone(r),
          ref = (kind, id) => m.resolve(kind, id) || id;
        if (P.collections.includes(k)) X.translateGrowth(k, local, ref, whole);
        if (k === 'items') {
          if (local.groupId) local.groupId = ref('groups', local.groupId);
          X.translateLevel(k, local, ref);
        }
        for (const [f, value] of Object.entries(r)) {
          if (f === 'id' || f === 'unset') continue;
          const layout = f === 'x' || f === 'y';
          if (layout && opt.layout !== 'file' && !task) continue;
          if (equal(local[f], prev[f]) || (!layout && remote[f] === fingerprint(value))) {
            if (!task) result[f] = value;
            continue;
          }
          if (
            P.cellFields(k).includes(f) &&
            !(['values', 'points'].includes(f) && whole.kind !== prev.kind) &&
            !(f === 'values' && (value?.length !== prev.values?.length || whole.start !== prev.start))
          ) {
            if (['points', 'values'].includes(f)) {
              check(Array.isArray(value), '数值表与关键点应为列表');
              if (f === 'points')
                check(
                  value.every(
                    (p, i) =>
                      Number.isSafeInteger(p.level) &&
                      p.level >= 0 &&
                      Number.isFinite(p.value) &&
                      (!i || p.level > value[i - 1].level)
                  ),
                  '关键点需按等级递增且不重复'
                );
            } else
              check(
                value &&
                  typeof value === 'object' &&
                  !Array.isArray(value) &&
                  Object.keys(value).every((n) => /^(0|[1-9]\d*)$/.test(n) && Number.isSafeInteger(+n)),
                '单级覆盖的等级无效'
              );
            const next = P.cells(r, f, prev.start);
            if (d.mode === 'full')
              for (const n of P.cellLevels(base, f))
                if (!next.has(n) && P.inScope(d.growthScope, n)) next.set(n, undefined);
            edits.set(
              f,
              [...next].map(([level, value]) => ({
                kind: k,
                id: r.id,
                field: f,
                level,
                ...(value === undefined ? { clear: true } : { value })
              }))
            );
          } else if (diff(k, r, prev, f, local[f])) result[f] = value;
        }
        for (const f of r.unset || [])
          if (Object.hasOwn(prev, f) && diff(k, r, prev, f, undefined)) (result.unset ??= []).push(f);
        for (const [f, list] of edits)
          for (const e of list) {
            const key = P.cellKey(f, e.level);
            if (base[key] === fingerprint(e.value)) continue;
            if (diff(k, r, prev, f, e.value, 'edit', e.level)) mutations.push(e);
          }
        if (!selected.has(t) && unselected.has(t)) {
          if (opt.mode === 'replace') review.keep.push([k, prev.id]);
          skip.add(t);
        } else kept.push(result);
      }
      d[k] = kept;
      if (d.delete?.[k])
        d.delete[k] = d.delete[k].filter((id) => {
          const prev = a[k].get(m.resolve(k, id));
          return !prev || diff(k, { id }, prev, '', undefined, 'remove');
        });
    }
    d.growthEdits = mutations;
    if (opt.mode === 'replace') {
      const graphIds = P.replaceGraphs({
        d,
        m,
        included: { growthGraphs: new Set(d.growthGraphs.map((r) => m.resolve('growthGraphs', r.id))) }
      });
      const scope = d.scope === 'all' ? null : P.dependents(m.local, { growthGraphs: graphIds });
      for (const k of P.collections) {
        const given = new Set([...sources[k].keys()].map((id) => m.resolve(k, id)));
        for (const r of m.local[k]) {
          if (given.has(r.id) || (scope && !scope[k]?.has(r.id)) || d.delete?.[k]?.includes(r.id)) continue;
          if (!diff(k, r, r, '', undefined, 'remove', undefined, true)) review.keep.push([k, r.id]);
        }
      }
    }
    m.choices.splice(0, m.choices.length, ...m.choices.filter((c) => !skip.has(c.t)));
    if (dropped.size) {
      const missing = new Set();
      // A new path without one of its submitted conditions or costs could silently
      // become free. The same applies to a new group with some children omitted.
      const added = new Set(review.rows.filter((e) => e.action === 'add' && e.selected).map((e) => e.owner));
      for (const e of review.rows) {
        if (!dropped.has(e.owner) || !['growthConditions', 'growthCosts'].includes(e.k)) continue;
        const r = sources[e.k].get(e.source);
        if (
          added.has(token('growthPaths', r.pathId)) ||
          (r.parentId && added.has(token('growthConditions', r.parentId)))
        ) {
          missing.add('新途径或条件组缺少' + e.label + '「' + e.name + '」，请一并接收或排除该途径');
        }
      }
      for (const k of X.allowed.progression)
        for (const r of d[k]) {
          const hit = m.hits.get(token(k, r.id));
          const needs = (kind, key) => {
            if (dropped.has(token(kind, key)))
              missing.add(
                X.labels[k] +
                  '「' +
                  X.name(r) +
                  '」需要' +
                  X.labels[kind] +
                  '「' +
                  X.name(sources[kind].get(key)) +
                  '」'
              );
            return key;
          };
          if (P.collections.includes(k))
            X.translateGrowth(k, structuredClone(r), needs, { ...hit.local, ...r });
          if (k === 'items') {
            if (r.groupId) needs('groups', r.groupId);
            X.translateLevel(k, structuredClone(r), needs);
          }
        }
      if (missing.size) throw Error('漏选了依赖。' + [...missing].slice(0, 12).join('，'));
    }
  }

  function verifyApplied(c, review) {
    const X = window.WorkspaceIO;
    const applied = new Map();
    for (const e of review.rows) {
      const t = X.token(e.k, e.id);
      if (!e.selected) {
        if (e.action === 'remove') (review.kept ??= new Set()).add(t);
        continue;
      }
      if (!applied.has(t)) applied.set(t, new Set());
      applied.get(t).add(isCell(e) ? P.cellKey(e.field, e.cell) : e.field);
    }
    for (const change of c.changes) {
      if (change.action === '复用') continue;
      const { k, id, before, after } = change,
        approved = applied.get(X.token(k, id));
      if (P.sharedKinds.includes(k) && before) review.shared.push(change.title);
      if (!after && review.kept?.has(X.token(k, id)))
        throw Error('漏选了依赖。删除上级会同时删除已保留的' + change.title);
      if (!c.opt.growthTask) continue;
      const fail = () => {
        throw Error('回传间接改动了未选内容 · ' + change.title);
      };
      if (!approved) fail();
      if (!before || !after) {
        if (!approved.has('')) fail();
        continue;
      }
      for (const f of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (equal(before[f], after[f]) || approved.has(f)) continue;
        if (P.cellFields(k).includes(f)) {
          const a = P.cells(before, f),
            b = P.cells(after, f);
          for (const n of new Set([...a.keys(), ...b.keys()]))
            if (a.get(n) !== b.get(n) && !approved.has(P.cellKey(f, n))) fail();
        } else if (!(
          ['pending', 'pendingGate', 'pendingPath'].includes(f) &&
          ['targetId', 'capsuleId', 'pathId', 'requirePathId'].some((key) => approved.has(key))
        ))
          fail();
      }
    }
  }
  function reviewGrowth(state, d, opt, compose) {
    const X = window.WorkspaceIO;
    const review = { rows: [], keep: [], shared: [], task: opt.growthTask };
    let c;
    try {
      c = compose(review);
      verifyApplied(c, review);
    } catch (error) {
      if (!review.rows.some((e) => !e.selected || e.denied)) throw error;
      c = {
        d,
        opt,
        m: review.m,
        problems: [error.message],
        warnings: [],
        counts: { 新增: 0, 更新: 0, 删除: 0, 复用: 0, 冲突: 0 },
        conflicts: [],
        changes: [],
        choices: review.m?.choices || [],
        result: structuredClone(state),
        changed: false,
        growthReview: review
      };
      review.invalid = error.message;
    }
    const conflicts = new Map(c.conflicts.map((f) => [f.t, f]));
    const candidate = P.index(c.result);
    for (const e of review.rows) {
      const live = candidate[e.k]?.get(e.id);
      if (live)
        Object.assign(
          e,
          location(candidate, e.k, live, (k, id) => candidate[k]?.get(id))
        );
      const key = isCell(e) ? P.cellKey(e.field, e.cell) : e.field;
      if (!e.selected) continue;
      e.shared = conflicts.get(X.token(e.owner, 'shared'));
      e.conflict =
        conflicts.get(X.token(e.owner, key)) ||
        conflicts.get(e.owner) ||
        conflicts.get(X.token(e.owner, 'delete'));
      if (e.conflict) e.display = 'conflict';
    }
    review.exceeded = review.rows.filter((e) => e.denied);
    review.expanded = review.exceeded.filter((e) => e.selected);
    review.picked = review.rows.filter((e) => e.selected);
    return c;
  }
  Object.assign(P, {
    fieldLabel,
    rowTitle,
    reviewVerbs: verbs,
    reviewKey: rowKey,
    reviewGrowth,
    selectGrowth
  });
})();

(() => {
  const P = window.PG;
  function trialPair(before, after, operation, opt = {}) {
    const pair = [before, after].map((a) => {
      if (operation === 'cases') return P.batchCases(a, opt);
      if (
        (opt.profileId && !a.growthProfiles.has(opt.profileId)) ||
        opt.goals.some((id) => !a.growthItems.has(id))
      )
        return null;
      return P.routeSearch(a, opt);
    });
    const result = { total: pair.reduce((n, j) => n + (j?.result.total || 0), 0), completed: 0, visited: 0 };
    function* run() {
      while (pair.some((job) => job && !job.done)) {
        for (const job of pair) if (job && !job.done) job.step(3);
        for (const key of ['completed', 'visited'])
          result[key] = pair.reduce((n, j) => n + (j?.result[key] || 0), 0);
        yield;
      }
    }
    return P.paced(result, run, (r, reason) => {
      if (reason) for (const job of pair) job?.cancel();
      [r.before, r.after] = pair.map(
        (job) => job?.result || { status: 'unknown', reason: '该设计中没有此起点或目标' }
      );
      r.cancelled = !!reason;
    });
  }
  function trialReport(before, after) {
    const key = (r) => JSON.stringify([r.category, r.code, r.ids, r.reason, r.basis]);
    const audit = (a) => new Map(P.auditGrowth(a).rows.map((v) => [key(v), v]));
    const old = audit(before),
      next = audit(after);
    const only = (map, other) => [...map].filter(([k]) => !other.has(k)).map(([, r]) => r);
    return {
      added: only(next, old),
      resolved: only(old, next),
      kept: [...next].filter(([k]) => old.has(k)).map(([, r]) => r)
    };
  }
  function trialCosts(a, id, level) {
    const n = a.growthItems.get(id);
    if (!n || level > P.ceiling(P.config(a, n))) return [];
    const view = P.atLevel(a, id, level);
    return view
      .paths(id)
      .map((p) => [
        p.name,
        view.costs(p.id).map((c) => [a.caption('items', c.capsuleId) || c.pending?.name, c.amount])
      ]);
  }
  Object.assign(P, { trialPair, trialReport, trialCosts });
})();
