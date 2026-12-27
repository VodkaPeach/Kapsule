'use strict';
(() => {
  const P = window.PG,
    { check, valid } = P;
  const archiveKinds = ['growthTemplates', 'growthVersions'];
  for (const [i, k] of archiveKinds.entries()) {
    P.register(k, i ? '成长图快照' : '成长模板', () => ({ description: '', created: 0 }));
    P.optionalFields[k] = [];
  }
  const graphScopes = [
    'growthGraphs',
    'growthBranches',
    'growthZones',
    'growthLimits',
    'growthItems',
    'selection'
  ];
  const kitScopes = Object.keys(P.exchangeScopes).filter(
    (k) => !['all', 'growthRange', 'growthRuns', ...archiveKinds].includes(k)
  );
  const baseTranslate = P.translateExtra;
  P.translateExtra = (k, r, ref, full) => {
    baseTranslate(k, r, ref, full);
    if (archiveKinds.includes(k))
      for (const link of r.bindings || []) {
        if (!link.id) continue;
        try {
          link.id = ref(link.kind, link.id) || '';
        } catch {
          link.id = '';
        }
      }
  };
  // The saved document is immutable. Only its identity bindings point into the current project.
  function capture(state, { name, description = '', source, scope = 'growthGraphs', ids, version = false }) {
    const X = window.WorkspaceIO;
    check(valid(name) && kitScopes.includes(scope), '请选择模板内容并填写名称');
    if (version) check(scope === 'growthGraphs' && ids?.length === 1, '快照只能保存一张成长图');
    const file = X.exportData(state, 'progression', {
      scope,
      ids,
      source: source || P.id(),
      boundary: graphScopes.includes(scope)
    });
    const bindings = new Map();
    const remember = (kind, key) => bindings.set(X.token(kind, key), { kind, key, id: key });
    delete file.baseline;
    for (const k of X.allowed.progression) {
      if (!file[k].length) delete file[k];
      else for (const r of file[k]) remember(k, r.id);
    }
    for (const hint of file.growthRefs || []) remember(hint.kind, hint.id);
    return P.create(archiveKinds[+version], {
      name: name.trim(),
      description: description.trim(),
      created: Date.now(),
      file,
      bindings: [...bindings.values()]
    });
  }
  function archiveCheck(entry, version) {
    const f = entry.file;
    check(
      valid(entry.name) &&
        typeof entry.description === 'string' &&
        Number.isFinite(entry.created) &&
        entry.created >= 0 &&
        f?.type === 'kapsule-workspace' &&
        f.version === 1 &&
        f.workspace === 'progression' &&
        f.mode === 'full' &&
        valid(f.source) &&
        kitScopes.includes(f.scope) &&
        f.growthScope?.focus &&
        !f.delete &&
        !f.growthTaskId &&
        !f.growthEdits &&
        !archiveKinds.some((k) => Object.hasOwn(f, k)),
      '成长模板或快照的源文件无效，不能嵌套历史'
    );
    if (version)
      check(
        f.scope === 'growthGraphs' &&
          f.growthGraphs?.length === 1 &&
          f.growthScope.focus.growthGraphs?.length === 1,
        '快照必须只包含一张完整成长图'
      );
    const entries = new Set();
    check(Array.isArray(entry.bindings), '模板或快照缺少身份对应');
    for (const b of entry.bindings) {
      const key = JSON.stringify([b?.kind, b?.key]);
      check(
        ['items', 'groups', 'objects', 'levels', ...P.collections].includes(b?.kind) &&
          !archiveKinds.includes(b.kind) &&
          valid(b.key) &&
          (b.id === '' || valid(b.id)) &&
          !entries.has(key),
        '模板或快照包含无效的身份对应'
      );
      entries.add(key);
    }
    const file = window.WorkspaceIO.parse(f);
    const members = Object.fromEntries(
      window.WorkspaceIO.allowed.progression.map((k) => [k, new Set(file[k].map((r) => r.id))])
    );
    for (const k of ['groups', 'items', ...P.collections])
      for (const r of file[k]) {
        check(entries.has(JSON.stringify([k, r.id])), '模板或快照缺少身份对应 · ' + (P.labels[k] || k));
        const owner = P.owners[k];
        if (owner) check(members[owner[1]].has(r[owner[0]]), '模板或快照缺少所属' + P.labels[owner[1]]);
      }
    return file;
  }
  P.validators.push((s, a) => {
    for (const k of archiveKinds) for (const r of a.d[k]) archiveCheck(r, k === 'growthVersions');
  });
  function binding(entry, foreign = false) {
    const X = window.WorkspaceIO;
    const map = new Map(foreign ? [] : entry.bindings.map((r) => [X.token(r.kind, r.key), r.id]));
    return (k, id) => map.get(X.token(k, id)) || '';
  }
  function versionGraph(entry) {
    const key = entry.file.growthGraphs?.[0]?.id;
    return key ? binding(entry)('growthGraphs', key) : '';
  }
  function snapshotDiff(s, entry) {
    const X = window.WorkspaceIO,
      current = P.index(s);
    archiveCheck(entry, true);
    const id = binding(entry),
      f = entry.file;
    const snapshot = P.index({ ...P.empty(), ...f });
    const owned = P.dependents(s.progression, { growthGraphs: new Set([versionGraph(entry)]) });
    const result = [];
    const note = (k, key, from, to, fields, original) =>
      result.push({
        k,
        key,
        from,
        to,
        fields,
        name: to ? P.rowTitle(current, k, to) : P.rowTitle(snapshot, k, original),
        action: !from ? '新增' : !to ? '删除' : '修改'
      });
    for (const k of [...P.collections, 'items']) {
      const keys = new Set();
      for (const r of f[k] || []) {
        const key = id(k, r.id);
        keys.add(key);
        const saved = structuredClone(r),
          live = current[k].get(key);
        saved.id = key;
        if (k === 'items') {
          if (saved.groupId) saved.groupId = id('groups', saved.groupId);
          X.translateLevel('items', saved, id);
        } else X.translateGrowth(k, saved, id, r);
        const fields = [...new Set([...Object.keys(saved), ...Object.keys(live || {})])].filter(
          (field) =>
            !['id', 'updated', 'appearance', 'engineRefs', 'mappingColor'].includes(field) &&
            X.canonical(saved[field]) !== X.canonical(live?.[field])
        );
        if (!live || fields.length) note(k, key, saved, live, fields, r);
      }
      for (const key of owned[k] || []) if (!keys.has(key)) note(k, key, null, current[k].get(key), []);
    }
    return result;
  }
  function planCapsules(s, a, entry, id, opt, ref, bind, warnings) {
    const X = window.WorkspaceIO,
      file = entry.file,
      created = [];
    const labels = new Map((file.groups || []).map((g) => [g.id, g]));
    for (const r of file.items || []) {
      const current = a.items.get(id('items', r.id)),
        choice = opt.capsules?.[r.id] || current?.id;
      if (!choice) {
        check(!opt.foreign, '请为「' + r.title + '」明确选择对应胶囊或新建');
        warnings.push('胶囊已删除，保留待解析引用 · ' + r.title);
        continue;
      }
      if (choice === '@new') {
        bind('items', r.id, P.id());
        created.push(r);
      } else {
        const target = a.items.get(choice);
        check(
          target && X.role(target, s.groups) === X.role(r, file.groups || []),
          '对应胶囊的分组身份不符 · ' + r.title
        );
        bind('items', r.id, choice);
        if (target.title !== r.title) warnings.push('使用当前胶囊 · ' + r.title + ' → ' + target.title);
      }
    }
    for (const r of created) {
      let groupId = null;
      if (r.groupId) {
        const group = labels.get(r.groupId);
        check(group, '模板缺少胶囊分组');
        groupId =
          ref('groups', group.id) ||
          s.groups.find((g) => group.fixedRole && g.fixedRole === group.fixedRole)?.id;
        if (!groupId) {
          groupId = P.id();
          s.groups.push({ ...structuredClone(group), id: groupId });
        }
        bind('groups', group.id, groupId);
      }
      const added = { ...structuredClone(r), id: ref('items', r.id), groupId };
      delete added.appearance;
      delete added.engineRefs;
      delete added.mappingColor;
      X.translateLevel('items', added, (k, v) => {
        const target = ref(k, v);
        check(target, '请同时对应属性引用的胶囊');
        return target;
      });
      s.items.push(added);
    }
  }

  function libraryPlan(state, entry, opt = {}) {
    const X = window.WorkspaceIO,
      version = opt.version || opt.restore;
    const file = archiveCheck(entry, version),
      s = structuredClone(state),
      d = s.progression,
      a = P.index(s);
    const id = binding(entry, opt.foreign),
      local = new Map(),
      skip = new Set(),
      warnings = [],
      focus = P.focusRows(file);
    const bind = (k, key, value) => local.set(X.token(k, key), value);
    const existing = (k, key) => a[k]?.get(id(k, key));
    const ref = (k, key) => local.get(X.token(k, key)) || existing(k, key)?.id || '';
    const skipRow = (k, key, value) => {
      skip.add(X.token(k, key));
      bind(k, key, value);
    };
    const owner = versionGraph(entry),
      target = opt.restore ? owner : opt.graphId;
    const insert = !!target && !opt.restore,
      graph = graphScopes.includes(file.scope);
    if (target) check(graph && a.growthGraphs.has(target), '目标成长图已移除，请根据快照新建');
    if (opt.restore) check(target && !opt.foreign, '快照没有可恢复的本图，请新建成长图');
    if (insert) check(file.growthGraphs.length === 1, '包含多张图的模板需要新建成长图');
    const owned = opt.restore ? P.dependents(d, { growthGraphs: new Set([target]) }) : {};
    planCapsules(s, a, entry, id, opt, ref, bind, warnings);
    const hints = new Map((file.growthRefs || []).map((r) => [X.token(r.kind, r.id), r]));
    const generated = new Set();
    for (const k of P.collections)
      for (const row of file[k]) {
        const orig = id(k, row.id),
          live = existing(k, row.id);
        if (insert && k === 'growthGraphs') {
          skipRow(k, row.id, target);
          continue;
        }
        let root = k;
        while (P.owners[root]) root = P.owners[root][1];
        if (opt.restore && root === 'growthGraphs' && orig && (!live || owned[k]?.has(orig))) {
          bind(k, row.id, orig);
          continue;
        }
        if (!graph && live && !focus[k]?.has(row.id) && !opt.independent) {
          skipRow(k, row.id, live.id);
          continue;
        }
        if (k === 'growthStats' && a.stats.has(row.name) && file.scope !== 'growthStats') {
          const stat = a.stats.get(row.name);
          skipRow(k, row.id, stat.id);
          if (
            !live ||
            stat.id !== live.id ||
            X.canonical({ ...row, id: stat.id, capsuleId: ref('items', row.capsuleId) }) !== X.canonical(stat)
          )
            warnings.push('属性「' + row.name + '」沿用工程中的叠加规则');
          continue;
        }
        bind(k, row.id, P.id());
      }
    // Curves, rules and tracks can have users outside the restored graph. When their
    // definition has changed, a private copy restores the saved result for this graph.
    function translate(k, row) {
      const r = structuredClone(row);
      const t = P.target(k, r);
      function soft(field, kind, pending) {
        const key = r[field];
        if (!key || ref(kind, key)) return;
        const hint = hints.get(X.token(kind, key));
        const name = hint?.name || file[kind]?.find((v) => v.id === key)?.title || key;
        r[pending] = { key, name, source: hint?.source || file.source };
        r[field] = '';
        warnings.push('待解析 · ' + P.labels[k] + ' · ' + name);
      }
      if (t) soft(t[0], t[1], 'pending');
      if (k === 'growthEffects') soft('requirePathId', 'growthPaths', 'pendingGate');
      if (k === 'growthChecks') soft('pathId', 'growthPaths', 'pendingPath');
      X.translateGrowth(
        k,
        r,
        (kind, key) => {
          const p = ref(kind, key);
          check(p, '模板缺少' + (X.labels[kind] || kind) + ' · ' + key);
          return p;
        },
        row
      );
      r.id = ref(k, row.id);
      return r;
    }
    if (graph) {
      const same = (k, r) => {
        const live = existing(k, r.id);
        return live && X.canonical({ ...translate(k, r), id: live.id }) === X.canonical(live);
      };
      for (const k of ['growthCurves', 'growthShared', 'growthTracks'])
        for (const r of file[k]) {
          const live = existing(k, r.id);
          if (!live || opt.independent) continue;
          const rewards = k === 'growthTracks' ? file.growthRewards.filter((v) => v.trackId === r.id) : [];
          if (k === 'growthTracks') bind(k, r.id, live.id);
          const changed =
            !same(k, r) ||
            (k === 'growthTracks' &&
              (rewards.length !== d.growthRewards.filter((v) => v.trackId === live.id).length ||
                rewards.some((v) => !same('growthRewards', v))));
          if (changed && version) {
            if (k === 'growthTracks') bind(k, r.id, P.id());
            warnings.push('保留当前' + P.labels[k] + '「' + live.name + '」，本图使用快照副本');
          } else {
            skipRow(k, r.id, live.id);
            for (const v of rewards) skipRow('growthRewards', v.id, id('growthRewards', v.id));
            if (changed) warnings.push('模板沿用当前' + P.labels[k] + ' · ' + live.name);
          }
        }
    }
    const inserted = P.empty();
    for (const k of P.collections)
      for (const row of file[k]) {
        if (skip.has(X.token(k, row.id))) continue;
        const r = translate(k, row);
        if (k === 'growthGraphs' && !opt.restore) {
          if (graph && file.growthGraphs.length === 1)
            Object.assign(r, { name: opt.name || entry.name, ...opt.props });
          else r.name += ' · ' + entry.name;
          r.updated = Date.now();
        }
        if (k === 'growthGraphs' && opt.restore) r.updated = Date.now();
        if (
          ['growthCurves', 'growthShared', 'growthTracks', 'growthStats'].includes(k) &&
          d[k].some((v) => v.name === r.name)
        ) {
          const base = r.name + (version ? ' · 快照' : ' · 副本');
          r.name = base;
          for (let i = 2; d[k].some((v) => v.name === r.name) || generated.has(k + r.name); i++)
            r.name = base + ' ' + i;
          generated.add(k + r.name);
        }
        if (!r.pending && ['growthRetentions', 'growthSettlements'].includes(k)) {
          const slot = (v) =>
            k === 'growthRetentions'
              ? [v.kind, v.capsuleId]
              : [v.outcome, v.source, v.target, v.targetId || v.capsuleId || ''];
          const previous = d[k].find((v) => !v.pending && X.canonical(slot(v)) === X.canonical(slot(r)));
          if (previous) {
            warnings.push(P.labels[k] + '已存在，' + (opt.replaceRule ? '将用模板替换' : '沿用当前规则'));
            if (!opt.replaceRule) continue;
            r.id = previous.id;
            d[k] = d[k].filter((v) => v !== previous);
          }
        }
        inserted[k].push(r);
      }
    if (opt.restore) {
      const backup = capture(state, {
        name: '恢复前 · ' + a.growthGraphs.get(target).name,
        ids: [target],
        version: true,
        source: opt.source
      });
      const lost = {};
      for (const k of P.collections) {
        if (!owned[k]) continue;
        const revived = new Set(inserted[k].map((r) => r.id));
        lost[k] = new Set([...owned[k]].filter((v) => !revived.has(v)));
        d[k] = d[k].filter((r) => !owned[k].has(r.id));
      }
      const outside = P.index(s),
        impact = P.walkRemoval(outside, lost);
      check(!impact.blockers.length, impact.warning);
      for (const { r, key, kind, pendingField } of impact.pending)
        if (pendingField) {
          r[pendingField] = {
            source: entry.file.source,
            name: a.caption(kind, r[key]) || r[key],
            key: r[key]
          };
          r[key] = '';
        }
      for (const [k, keys] of Object.entries(lost))
        for (const key of keys)
          for (const use of outside.uses(k, key)) {
            use.r[use.key] = '';
            use.r.pending = { source: entry.file.source, name: a.caption(k, key) || key, key };
            warnings.push('其他设计保留待解析引用 · ' + P.referenceName(a, use));
          }
      d.growthVersions.push(backup);
    }
    for (const k of P.collections) {
      if (!owned[k]?.size) {
        d[k].push(...inserted[k]);
        continue;
      }
      // Use the original graph's slots so restoring it cannot reorder unrelated graphs or rules.
      const shared = P.byId(d[k]),
        result = [];
      let pos = 0,
        seen = 0;
      for (const old of state.progression[k]) {
        if (!owned[k].has(old.id)) result.push(shared.get(old.id));
        else {
          if (pos < inserted[k].length) result.push(inserted[k][pos++]);
          if (++seen === owned[k].size) while (pos < inserted[k].length) result.push(inserted[k][pos++]);
        }
      }
      d[k] = result;
    }
    const graphId = target || inserted.growthGraphs[0]?.id;
    const selected = inserted.growthItems.map((r) => r.id);
    if (insert) {
      const idx = P.index(s);
      P.place(idx.nodes(graphId), new Set(selected), idx);
      idx.growthGraphs.get(graphId).updated = Date.now();
    }
    return { state: window.KapsuleProjects.normalize(s), graphId, selected, warnings, inserted };
  }
  Object.assign(P, {
    archiveKinds,
    kitScopes,
    graphScopes,
    capture,
    binding,
    versionGraph,
    snapshotDiff,
    libraryPlan,
    archiveCheck
  });
})();
