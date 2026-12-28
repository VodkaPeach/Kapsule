'use strict';
(() => {
  const X = window.WorkspaceIO;
  const canUnset = (k) => X.level.includes(k) || X.progression.includes(k) || X.economy.includes(k) || X.behavior.includes(k) || X.uiKinds.includes(k);
  const { copy, uid, kinds, check, token, labels, name, canonical, fingerprint } = X;
  const nested = ['bindings', 'scenes', 'nodes', 'combos'];
  function baseOf(r, kind) {
    const result = Object.fromEntries(
      Object.entries(r)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, fingerprint(v)])
    );
    for (const key of nested)
      for (const a of r[key] || []) {
        result[token(key, a.id)] = fingerprint(a);
        for (const [field, value] of Object.entries(a))
          if (value !== undefined) result[token([key, a.id], field)] = fingerprint(value);
      }
    if (X.uiKinds.includes(kind) || kind === 'plans') window.UID.markFields(result,kind,r);
    if (X.progression.includes(kind)) window.PG.markCells(result, kind, r);
    if (r.formula && X.economy.includes(kind)) X.markEconomyFormula(result, r.formula);
    return result;
  }
  // Plan-local IDs let independent edits to different controls or bindings commute.
  function mergeMembers(ctx, t, label, key, local, remote, base) {
    const result = [];
    const before = new Map(local.map((r) => [r.id, r])),
      after = new Map(remote.map((r) => [r.id, r]));
    for (const id of new Set([...after.keys(), ...before.keys()])) {
      const a = before.get(id),
        b = after.get(id),
        path = token(key, id),
        title = label + ' · ' + (fields[key] || key) + ' · ' + name(b || a);
      if (!a || !b) {
        if (!base[path]) result.push(copy(a || b));
        else if (base[path] !== fingerprint(a || b)) {
          const selected = conflict(ctx, token(t, path), title, a, b) ? b : a;
          if (selected) result.push(copy(selected));
        }
        continue;
      }
      const out = copy(a);
      for (const [field, v] of Object.entries(b)) {
        const subkey = token([key, id], field),
          stamp = base[subkey];
        if (fingerprint(v) === stamp || canonical(v) === canonical(a[field])) continue;
        if (
          a[field] !== undefined &&
          fingerprint(a[field]) !== stamp &&
          !conflict(ctx, token(t, subkey), title + ' · ' + (fields[field] || field), a[field], v)
        )
          continue;
        out[field] = copy(v);
      }
      result.push(out);
    }
    return result;
  }
  const adapters = (X.adapters = {});
  const fields = {
    name: '名称',
    title: '胶囊名',
    label: '说明',
    notes: '备注',
    summary: '摘要',
    attrs: '属性',
    tags: '标签',
    roleTag: '局部角色',
    direction: '方向',
    parent: '父环路',
    start: '起点',
    level: '层级',
    kind: '阶段类型',
    color: '配色',
    phases: '阶段',
    flows: '流转',
    defaults: '默认分支',
    systems: '封闭系统',
    capsules: '挂载胶囊',
    media: '媒介',
    data: '图片',
    groupId: '所属分组',
    nodes: '触屏布局',
    bindings: '操作映射',
    scenes: '操作场景',
    nodeIds: '系统成员',
    values: '布局属性', gameId: '游戏场景', deviceId: '设备', links: '场景关联',
    sourceId: '配套方案', recommendedId: '推荐控制方案', backgrounds: '底图',
    x: '横坐标',
    y: '纵坐标'
  };
  const canReplace = (d) =>
    d.workspace !== 'writing' && d.workspace !== 'ui' && d.mode !== 'delta' &&
    (d.workspace === 'level' ? ['levels', 'all'].includes(d.scope) :
      d.workspace === 'behavior' ? !d.behaviorPartial && ['all', 'behaviorPlans'].includes(d.scope) :
      d.workspace === 'progression' ? ['all', 'growthGraphs'].includes(d.scope) : d.scope !== 'selection') &&
    (d.workspace !== 'economy' || ['all', 'ecModels', 'ecTables', 'ecCurves', 'ecPlans', 'ecScenarios'].includes(d.scope));
  function conflict(ctx, t, label, before, after, options = ['保留本地', '采用外部']) {
    const value = ctx.opt.decisions?.[t];
    ctx.conflicts.push({ t, label, before, after, options, value, owner: ctx.owner });
    if (!value) ctx.problems.push(label + ' 需要确认');
    return value === 'remote';
  }
  function mergeRow(ctx, k, r, incoming) {
    const { opt, m, exchange, changes } = ctx,
      t = token(k, r.id),
      hit = m.hits.get(t),
      id = m.resolve(k, r.id),
      prev = hit.local;
    const source = m.source;
    let link = hit.link;
    const known = link && !hit.changed && !link.reference;
    // A scoped override can deliberately leave the original shared value unchanged.
    const reviewed = m.same && known && link.economyReview && ctx.d.workspace === 'economy' &&
      link.economyReview === fingerprint([m.range, r, ctx.d.baseline?.[t]]);
    const baseline = X.interfaceBaseline(ctx, t, known && link) ||
      (!reviewed && m.same && ctx.d.baseline?.[t]) || (known ? link.base : {});
    const title = labels[k] + ' · ' + (prev && X.progression.includes(k)
      ? window.PG.rowTitle(ctx.growthIndex ??= window.PG.index(ctx.s), k, prev)
      : prev && X.economy.includes(k) && window.EC.schema[k].display
        ? window.EC.display(ctx.ecNames ??= window.EC.byId(ctx.s), k, prev)
        : name(prev) || name(r)),
      next = copy(prev || { id });
    if (ctx.uiReview) {
      incoming = window.UID.selectRow(ctx,k,r,prev,incoming,baseline,known||m.same);
      if (!incoming) return;
    }
    const unset = canUnset(k) ? incoming.unset || [] : [];
    if (canUnset(k)) delete incoming.unset;
    const stamp = baseOf(incoming, k);
    for (const key of unset) stamp[key] = fingerprint(undefined);
    if (!prev && !hit.forked && (known || (m.same && ctx.d.baseline?.[t]))) {
      if (Object.keys(stamp).every((key) => baseline[key] === stamp[key])) {
        ctx.skipped[k].add(id);
        return;
      }
      if (!conflict(ctx, t, title + ' 已在本地删除', '已删除', name(r), ['维持删除', '恢复对象'])) {
        if (link && opt.decisions?.[t]) Object.assign(link.base, stamp);
        ctx.skipped[k].add(id);
        return;
      }
    }
    const outside = (kind, row) =>
      !ctx.included[kind].has(row.id) &&
      !(
        ctx.d.scope === 'all' &&
        X.allowed[ctx.d.workspace].includes(kind) &&
        !(ctx.d.workspace === 'cycle' && X.graph.includes(kind))
      );
    const users = [];
    if (prev && k === 'phases') {
      const owners = ctx.out.loops.filter((l) => l.phases.includes(id));
      if (ctx.included.loops.size || owners.length > 1)
        users.push(...owners.filter((l) => outside('loops', l)).map(name));
    }
    if (prev && k === 'media')
      users.push(...ctx.out.plans.filter((p) => outside('plans', p) && X.mediaIds(p).has(id)).map(name));
    if (prev && k === 'items') {
      for (const kind of ['instances', 'phases', 'flows', 'plans'])
        for (const a of ctx.out[kind]) {
          if (!outside(kind, a)) continue;
          if (a.capsuleId === id)
            users.push(
              '实例 · ' + (a.roleTag || ctx.out.systems.find((s) => s.nodeIds.includes(a.id))?.name || a.id)
            );
          else if (
            a.capsules?.includes(id) ||
            a.media?.includes(id) ||
            (kind === 'plans' && X.planIds(a).has(id))
          )
            users.push(labels[kind] + ' · ' + name(a));
        }
    }
    const previous = !!(known || (m.same && id === r.id));
    if (X.progression.includes(k))
      window.PG.mergeCells(ctx, k, r, incoming, prev, next, baseline, stamp, title);
    const payload = prev ? X.economyPayload?.(ctx, k, t, title, prev, incoming, unset, next, baseline, stamp, previous) : undefined;
    for (const [key, v] of Object.entries(incoming)) {
      if (payload?.includes(key)) continue;
      if (key === 'id' || v === undefined) continue;
      if (prev) {
        if (X.behaviorPosition(k,key) || (!X.level.includes(k) && !X.behavior.includes(k) && ['x', 'y'].includes(key)) || (X.level.includes(k) && key === 'node')) {
          if (opt.layout !== 'file') continue;
          if (!opt.behaviorTask && !opt.growthTask) {
            next[key] = v;
            continue;
          }
          // An explicitly editable layout still has the task's original conflict baseline.

        }
        if(ctx.uiReview?.prepared.has(token(t,key))) {
          next[key] = copy(v);
          continue;
        }
        if (key === 'fixedRole') continue;
        if (prev[key] !== undefined && fingerprint(prev[key]) === stamp[key]) continue;
        if ((known || m.same) && stamp[key] === baseline[key] && !(key === 'data' && !prev.data)) continue;
        if (
          !previous &&
          ['groups', 'relationTypes', 'items', 'media'].includes(k) &&
          opt.styles !== 'incoming' &&
          !(key === 'data' && !prev.data)
        )
          continue;
        // A field absent from a saved baseline can have been added on both sides.
        const addedOnBothSides = (X.behavior.includes(k) || X.uiKinds.includes(k) || ctx.d.workspace === 'ui' && k === 'plans') && (known || (m.same && ctx.d.baseline?.[t]));
        const diverged = baseline[key] !== undefined ? baseline[key] !== fingerprint(prev[key]) :
          (X.progression.includes(k) || X.economy.includes(k) || addedOnBothSides) && previous && prev[key] !== undefined;
        if (diverged && ['plans','uiPlans','uiPages'].includes(k) && nested.includes(key) && Array.isArray(prev[key])) {
          next[key] = mergeMembers(ctx, t, title, key, prev[key], v, baseline);
          continue;
        }
        if (
          (diverged || (!previous && !['groups', 'relationTypes', 'items', 'media'].includes(k))) &&
          !conflict(ctx, token(t, key), title + ' · ' + (X.progression.includes(k) ? window.PG.fieldLabel(k, key) : fields[key] || key), prev[key], v)
        )
          continue;
      }
      next[key] = copy(v);
    }
    for (const key of unset) {
      if (payload?.includes(key)) continue;
      if ((key === 'node' || X.behaviorPosition(k,key)) && opt.layout !== 'file') continue;
      if (!prev || !Object.hasOwn(prev, key) || baseline[key] === stamp[key]) continue;
      if (
        baseline[key] !== fingerprint(prev[key]) &&
        !conflict(ctx, token(t, key), title + ' · ' + (X.progression.includes(k) ? window.PG.fieldLabel(k, key) : fields[key] || key), prev[key], '移除覆盖')
      )
        continue;
      delete next[key];
    }
    if (prev && canonical(next) !== canonical(prev)) {
      X.interfaceImpact(ctx, k, prev, next, users);
      X.levelImpact?.(ctx, k, prev, next, users);
      X.behaviorImpact(ctx, k, prev, users);
      X.growthImpact?.(ctx, k, prev, users);
      X.economyImpact?.(ctx, k, prev, next, users);
    }
    let preserveShared = false;
    if (users.length && canonical(next) !== canonical(prev)) {
      const update = conflict(ctx, token(t, 'shared'), title + ' 也用于 ' + users.join('、'), prev, next, [
        '保留本地',
        '更新所有使用方'
      ]);
      if (
        (ctx.d.mode === 'full' && !X.behavior.includes(k) && (!X.economy.includes(k) || X.selectEconomy.includes(k))) ||
        (ctx.d.workspace === 'level' && k === 'items' && ctx.included.objects.size)
      )
        ctx.conflicts.at(-1).split = t;
      if (ctx.growthReview) Object.assign(ctx.conflicts.at(-1), { sharedUsers: [...new Set(users)], title });
      X.economyConflict?.(ctx, k, prev, next);
      if (ctx.d.workspace === 'level' && k === 'items') {
        const f = ctx.conflicts.at(-1);
        f.override = true;
        if (f.value === 'override') (ctx.overrides ??= []).push([prev, copy(next)]);
      }
      if (!update) {
        preserveShared = ctx.d.workspace === 'economy' && m.same;
        for (const key of Object.keys(next)) delete next[key];
        Object.assign(next, copy(prev));
      }
    }
    if (!link) {
      link = { source, kind: k, key: r.id, id, base: {} };
      if (hit.range) link.range = hit.range;
      exchange.links.push(link);
    }
    if (hit.changed) {
      link.id = id;
      link.base = {};
      delete link.synced;
      delete link.external;
    }
    if (preserveShared) link.economyReview = fingerprint([m.range, r, ctx.d.baseline?.[t]]);
    Object.assign(link.base, stamp);
    delete link.reference;
    link.workspace = ctx.d.workspace;
    link.external ??= {};
    for (const [key, hash] of Object.entries(baseOf(r, k)))
      if (hash !== stamp[key]) link.external[key] = hash;
      else delete link.external[key];
    if (!prev) ctx.out[k].push(next);
    else ctx.out[k][ctx.positions[k].get(prev.id)] = next;
    const action = !prev ? '新增' : canonical(prev) === canonical(next) ? '复用' : '更新';
    changes.push({ k, id, title, action, before: prev, after: next });
  }
  function deletions(ctx) {
    const { out, d, m, opt, included } = ctx;
    const remove = ctx.skipped;
    for (const [k, list] of Object.entries(d.delete || {})) {
      for (const key of list) {
        const id = m.resolve(k, key);
        if (!id) {
          ctx.problems.push('无法定位要删除的' + labels[k] + ' ' + key);
          continue;
        }
        if (!m.link(k, key) && m.same) {
          const local = m.original[k].find((r) => r.id === id);
          if (local)
            ctx.exchange.links.push({
              source: m.source,
              kind: k,
              key,
              id,
              workspace: d.workspace,
              ...(X.uiKinds.includes(k)?{owners: window.UID.scopeOwners(k,local)}:{}),
              base: baseOf(local, k),
              synced: baseOf(local, k)
            });
        }
        if (['level', 'progression', 'economy', 'behavior', 'ui'].includes(d.workspace)) {
          const local = m.original[k].find((r) => r.id === id);
          const link = m.link(k, key);
          const baseline = X.interfaceBaseline(ctx,token(k,key),link) ||
            (m.same && d.baseline?.[token(k, key)]) || link?.synced;
          if (local && baseline && canonical(baseOf(local, k)) !== canonical(baseline)) {
            ctx.owner = token(k, key);
            if (
              !conflict(
                ctx,
                token(ctx.owner, 'delete'),
                labels[k] + ' · ' + name(local) + ' 在本地已修改',
                local,
                '删除',
                ['保留本地', '确认删除']
              )
            )
              continue;
          }
        }
        remove[k].add(id);
      }
    }
    if (opt.mode === 'replace') {
      check(canReplace(d), '此文件不支持替换');
      if (d.scope === 'all') {
        const keys = {
          graph: ['instances', 'edges', 'systems'],
          cycle: X.cycle,
          behavior: X.behavior,
          mapping: ['plans'],
          progression: X.progression,
          economy: X.economy,
          level: X.level.filter((k) => k !== 'levelMedia')
        }[d.workspace];
        for (const k of keys) for (const r of out[k]) if (!included[k].has(r.id)) remove[k].add(r.id);
      } else {
        for (const r of d[d.scope]) {
          if (d.ecTargets && !d.ecTargets.includes(r.id)) continue;
          if (d.scope === 'growthGraphs' && d.growthScope && !d.growthScope.focus.growthGraphs.includes(r.id)) continue;
          const hit = m.hits.get(token(d.scope, r.id));
          if (!hit.local) ctx.problems.push('请选择要替换的' + labels[d.scope]);
        }
      }
      for (const s of m.original.systems)
        if (included.systems.has(s.id) && d.workspace === 'graph') {
          for (const id of s.nodeIds) if (!included.instances.has(id)) remove.instances.add(id);
          for (const e of m.original.edges)
            if (s.nodeIds.includes(e.from) && !included.edges.has(e.id)) remove.edges.add(e.id);
        }
      for (const l of m.original.loops)
        if (included.loops.has(l.id)) {
          for (const k of ['flows', 'phases'])
            for (const id of l[k])
              if (
                !included[k].has(id) &&
                !out.loops.some((a) => !included.loops.has(a.id) && a[k].includes(id))
              )
                remove[k].add(id);
        }
    }
    X.removeLevelRows?.(ctx, remove);
    X.removeGrowthRows?.(ctx, remove);
    X.removeEconomyRows?.(ctx, remove);
    X.removeBehaviorRows(ctx, remove);
    const drop = (k, r, detail = '') => {
      remove[k].add(r.id);
      ctx.changes.push({
        k,
        id: r.id,
        before: r,
        title: labels[k] + ' · ' + name(r) + detail,
        action: '删除'
      });
    };
    for (const k of kinds) {
      for (const r of out[k]) {
        if (k === 'instances' && remove.items.has(r.capsuleId)) remove[k].add(r.id);
        if (k === 'edges' && (remove.instances.has(r.from) || remove.instances.has(r.to))) remove[k].add(r.id);
        if (k === 'systems' && r.nodeIds.some((id) => remove.instances.has(id))) {
          r.nodeIds = r.nodeIds.filter((id) => !remove.instances.has(id));
          if (!r.nodeIds.length) remove.systems.add(r.id);
        }
        if (k === 'flows' && (remove.phases.has(r.from) || remove.phases.has(r.to))) remove.flows.add(r.id);
        if (remove[k].has(r.id)) {
          check(!r.fixedRole, '不能删除固定分组');
          const affected =
            k === 'phases'
              ? out.loops.filter((l) => l.phases.includes(r.id))
              : k === 'systems'
                ? out.phases.filter((p) => p.systems.includes(r.id))
                : [];
          drop(k, r, affected.length ? ' · 影响 ' + affected.map(name).join('、') : '');
        }
      }
      out[k] = out[k].filter((r) => !remove[k].has(r.id));
    }
    for (const p of out.phases) {
      p.systems = p.systems.filter((id) => !remove.systems.has(id));
      p.capsules = p.capsules.filter((id) => !remove.items.has(id));
    }
    for (const f of out.flows) f.media = f.media.filter((id) => !remove.items.has(id));
    for (const l of out.loops) {
      if (remove.loops.has(l.parent)) l.parent = '';
      if (remove.phases.has(l.start)) l.start = '';
      l.phases = l.phases.filter((id) => !remove.phases.has(id));
      for (const key of ['flows', 'defaults']) l[key] = l[key].filter((id) => !remove.flows.has(id));
    }
    for (const i of out.items) if (remove.groups.has(i.groupId)) i.groupId = null;
    for (const id of remove.items) {
      const refs = [
        ...ctx.m.original.phases.filter((p) => p.capsules.includes(id)),
        ...ctx.m.original.flows.filter((f) => f.media.includes(id)),
        ...ctx.m.original.plans.filter((p) => X.planIds?.(p).has(id))
      ];
      if (!ctx.m.original.items.some((i) => i.id === id)) continue;
      ctx.warnings.push(
        '彻底删除胶囊 · ' +
          name(ctx.m.original.items.find((i) => i.id === id)) +
          ' 影响 ' +
          (refs.map(name).join('、') || '无其他引用')
      );
    }
    X.cleanInterface(ctx, remove);
    X.cleanPlans?.(ctx, remove);
    check(
      (!ctx.m.original.plans.length && d.workspace !== 'mapping') || out.plans.length,
      '须保留至少一个控制方案'
    );
    ctx.exchange.pending = ctx.exchange.pending.filter(
      (p) => !(p.kind === 'parent' ? remove.loops : remove.phases).has(p.owner)
    );
  }
  // Check the original task before choosing a workspace-specific preview, including writing.
  function checkDestination(d, opt = {}) {
    for (const [area, task] of [
      ['level', opt.guard], ['progression', opt.growthTask], ['behavior', opt.behaviorTask],
      ['ui', opt.uiTask], ['writing', opt.expectedTask || opt.grant]
    ]) {
      if (task) check(d.workspace === area,
        '回传来源不符，请选择本次' + X.names[area] + '任务的回传文件。');
    }
    if (opt.transfer) check(d.workspace === opt.transfer.area,
      '文件属于' + X.names[d.workspace] + '，当前选择了' + X.names[opt.transfer.area] + '。请返回工程面板切换工作区。');
  }
  function preview(state, raw, opt = {}) {
    const d = X.parse(raw);
    checkDestination(d, opt);
    if (d.workspace === 'writing') return window.GW.preview(state, d, opt);
    if (opt.growthTask || d.growthTaskId) window.PG.checkTask(state, d, opt);
    if (d.workspace === 'progression' && (opt.growthReview || opt.growthTask || d.growthScope))
      return window.PG.reviewGrowth(state, d, opt, (review) => compose(state, d, opt, raw, review));
    return compose(state, d, opt, raw);
  }
  function compose(state, d, opt, raw, growthReview) {
    const uiTask = d.uiTaskId || opt.uiTask ? window.UID.restrictTask(state,d,opt) : null;
    const blocked = d.taskId || opt.behaviorTask ? window.SB.restrict(state, d, opt) : null;
    if (d.placements?.length) {
      const settings = { ...opt, created: opt.created || {} };
      const plan = window.LD.consume(window.LD.layoutFile(state, raw, settings));
      const c = preview(state, plan.file, settings);
      c.placementReport = plan.summaries;
      return c;
    }
    if (d.workspace === 'level' && (opt.review || opt.reject?.length))
      return window.LD.planReview(state, raw, opt);
    if (opt.guard) window.LD.guardInput(state, d, opt);
    check(d.mode !== 'delta' || (!opt.copy && opt.mode !== 'new'), '增量只能更新已有工程');
    if (d.ecScope) check(!opt.copy && (!opt.mode || opt.mode === 'merge'), '数值组合选区只能合并到已有工程');
    if (d.workspace === 'cycle' && d.attachments?.length) X.attach?.(d, opt);
    const s = copy(state),
      exchange = (s.exchange ??= { source: opt.source || uid(), links: [], records: [], pending: [] });
    for (const k of ['links', 'records', 'pending']) exchange[k] ??= [];
    if (d.workspace === 'level') window.LD.includeInstances(s, d, opt);
    const m = X.match(s, d, opt),
      out = m.local;
    if (d.mode === 'delta' && opt.mode === 'replace') throw Error('增量只能合并到已有工程');
    if (growthReview) window.PG.selectGrowth(growthReview, d, m, opt);
    const kept = opt.omit ? window.LD.omitRows(d, m, opt) : [];
    const external = d.workspace === 'level' ? window.LD.holdMissing(d, m, exchange, opt) :
      d.workspace === 'economy' ? window.EC.holdSelection(d, m, exchange, opt) : null;
    m.original = copy(out);
    const included = Object.fromEntries(kinds.map((k) => [k, new Set(d[k].map((r) => m.resolve(k, r.id)))]));
    for (const [k, id] of growthReview?.keep || []) included[k].add(id);
    for (const [k, id] of kept) included[k].add(id);
    const ctx = {
      d,
      m,
      opt,
      s,
      exchange,
      out,
      included,
      growthReview,
      problems: m.problems,
      choices: m.choices,
      external,
      changes: [],
      warnings: [],
      conflicts: [],
      positions: Object.fromEntries(kinds.map((k) => [k, new Map(out[k].map((r, i) => [r.id, i]))])),
      skipped: Object.fromEntries(kinds.map((k) => [k, new Set()]))
    };
    if (d.workspace === 'ui') {
      window.UID.scopeGuard(ctx);
      window.UID.initReview(ctx);
    }
    ctx.ref = (k, id) => {
      const target = m.resolve(k, id);
      check(target, '找不到' + labels[k] + ' · ' + id);
      return target;
    };
    ctx.ref.maybe = (k, id) => m.resolve(k, id);
    for (const k of kinds) {
      for (const r of d[k]) {
        const hit = m.hits.get(token(k, r.id)),
          prev = hit.local;
        ctx.owner = token(k, r.id);
        if (opt.uiTemplate && prev) continue;
        const split = d.workspace === 'level' && k === 'items' && hit.forked && hit.origin;
        let v = adapters[k] ? adapters[k](ctx, copy(r), split || prev) : copy(r);
        if (split) {
          v = { ...copy(split), ...v };
          (ctx.forks ??= []).push([split.id, m.resolve(k, r.id)]);
        }
        delete v.id;
        mergeRow(ctx, k, r, v);
      }
    }
    deletions(ctx);
    if (ctx.uiReview) window.UID.verifyDependencies(ctx);
    X.finishLevels?.(ctx);
    X.finishEconomy?.(ctx);
    X.finishCycle?.(ctx);
    X.finishProgression?.(ctx);
    if (!['level', 'economy', 'behavior', 'ui'].includes(d.workspace)) X.layout?.(ctx);
    X.finishBehavior(ctx);
    for (const e of out.edges) {
      const prev = state.edges.find((a) => a.id === e.id);
      if (
        prev &&
        !prev.direction &&
        e.direction === (out.relationTypes.find((t) => t.id === e.relationTypeId)?.direction || 'forward')
      ) {
        if ('direction' in prev) e.direction = prev.direction;
        else delete e.direction;
      }
    }
    if (d.workspace==='ui' && !out.plans.length && out.media.length) {
      out.plans.push({id:uid(), name:'默认操作', scenes:[], nodes:[], bindings:[]});
      ctx.warnings.push('首次保存图片，已建立空白控制方案以保留工程图片。');
    }
    X.stateFrom(s, out);
    if (d.workspace === 'mapping' || d.workspace === 'ui') window.UID.attach(s, d.workspace === 'mapping');
    if (d.workspace === 'level') window.LD.reconcile?.(s);
    if (
      state.controls &&
      ['plans', 'media'].every((k) => canonical(out[k]) === canonical(m.original[k])) &&
      canonical(state.controls.colors || {}) === canonical(s.controls.colors || {})
    )
      s.controls = copy(state.controls);
    if (s.workbench?.images) window.KapsuleWorkbench.reconcileImages(state,s);
    if (d.sharedBookmarks?.length) window.KapsuleWorkbench.merge(ctx);
    ctx.result = window.KapsuleProjects.normalize(s);
    if (d.workspace === 'economy') {
      if (external?.held.length) ctx.warnings.push('待解析内容未验证，暂不参加计算。');
      X.checkEconomy(ctx);
    }
    // Normalization detaches the result. Record the final local baseline on that copy.
    const normalized = X.rows(ctx.result);
    const linksByKey = new Map();
    for (const link of ctx.result.exchange.links)
      if (link.source === m.source) {
        const key = token(link.kind, link.key);
        if (!link.range || link.range === m.range) {
          if (!linksByKey.has(key) || link.range) linksByKey.set(key, link);
        }
      }
    const currentById = Object.fromEntries(kinds.map((k) => [k, window.LD.byId(normalized[k])]));
    const originalById = Object.fromEntries(kinds.map((k) => [k, window.LD.byId(m.original[k])]));
    const changed = new Map(ctx.changes.map((r) => [token(r.k, r.id), r]));
    for (const k of kinds)
      for (const r of d[k]) {
        const id = m.resolve(k, r.id),
          row = currentById[k].get(id);
        if (!row) continue;
        const old = originalById[k].get(id);
        const change = changed.get(token(k, id));
        if (change) {
          change.after = row;
          if (old) change.action = canonical(old) === canonical(row) ? '复用' : '更新';
        }
        const link = linksByKey.get(token(k, r.id));
        if (link) {
          const fields = baseOf(row, k);
          if (['instances', 'edges'].includes(k))
            link.owners = normalized.systems
              .filter((s) => s.nodeIds.includes(k === 'instances' ? id : row.from))
              .map((s) => s.id);
          if (['phases', 'flows'].includes(k))
            link.owners = normalized.loops.filter((l) => l[k].includes(id)).map((l) => l.id);
          if (X.uiKinds.includes(k)) link.owners = window.UID.scopeOwners(k, row);
          if (X.economy.includes(k)) link.owners = X.economyOwners(k, row, currentById);
          if (X.behavior.includes(k)) link.owners = X.behaviorOwners(k, row, currentById);
          if (X.level.includes(k)) link.owners = X.levelOwners(k, row, currentById);
          if (X.progression.includes(k)) link.owners = X.growthOwners(k, row, currentById);
          if (link.synced && X.progression.includes(k)) window.PG.syncCells(k, old, row, link.synced);
          if (!link.synced) link.synced = fields;
          else
            for (const key of [...Object.keys(r), ...(canUnset(k) ? r.unset || [] : [])]) {
              if (!old || canonical(old[key]) !== canonical(row[key])) {
                if (fields[key] !== undefined) link.synced[key] = fields[key];
                else delete link.synced[key];
              }
            }
        }
      }
    for (const k of kinds)
      for (const previous of m.original[k]) {
        if (changed.has(token(k, previous.id))) continue;
        const current = currentById[k].get(previous.id);
        if (canonical(current) === canonical(previous)) continue;
        ctx.changes.push({
          k,
          id: previous.id,
          title: labels[k] + ' · ' + name(previous),
          before: previous,
          after: current,
          action: current ? '更新' : '删除'
        });
      }
    if (d.workspace === 'behavior') window.SB.collectAdditions(ctx, originalById, currentById, changed);
    ctx.counts = Object.fromEntries(
      ['新增', '更新', '复用', '删除'].map((a) => [a, ctx.changes.filter((c) => c.action === a).length])
    );
    ctx.counts['冲突'] = ctx.conflicts.length;
    if (ctx.sharedAdded) ctx.counts['共享书签'] = ctx.sharedAdded;
    ctx.changed = !!ctx.sharedAdded ||
      ctx.changes.some((c) => c.action !== '复用') ||
      canonical(state.exchange?.pending || []) !== canonical(exchange.pending) ||
      canonical(state.exchange?.economyPending || []) !== canonical(exchange.economyPending || []) ||
      canonical(state.exchange?.levelPending || []) !== canonical(exchange.levelPending || []);
    if (uiTask) window.UID.verifyTask(state,ctx,uiTask);
    if (opt.guard) window.LD.guardResult(state, ctx, opt.guard);
    if (blocked) window.SB.verify(state, ctx, blocked);
    else if (opt.behaviorReview && d.workspace === 'behavior' && opt.mode !== 'new')
      window.SB.reviewDestination(state, ctx);
    return ctx;
  }
  Object.assign(X, { baseOf, conflict, preview, canReplace, checkDestination });
})();
