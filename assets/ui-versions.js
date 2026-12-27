'use strict';
(() => {
  const U = window.UID,
    { check, find, uid } = U;
  const token = (k, id) => window.WorkspaceIO.token(k, id);
  const collections = ['templates', 'versions'];
  U.archiveKeys = collections;
  const viewKeys = [
    'sheet',
    'plan',
    'game',
    'device',
    'rotated',
    'input',
    'theme',
    'page',
    'flowId',
    'previewId',
    'types',
    'access',
    'preview'
  ];
  const scopedCopy = [
    'uiPages',
    'uiFlows',
    'uiRoutes',
    'uiFeedback',
    'uiLessons',
    'uiCases',
    'uiPreviews',
    'uiChecks'
  ];
  function validEntry(e) {
    const d = e?.data;
    return (
      U.plain(e) &&
      typeof e.name === 'string' &&
      e.name.trim() &&
      typeof e.id === 'string' &&
      d?.workspace === 'ui' &&
      d.version === 1 &&
      d.type === 'kapsule-workspace' &&
      d.mode === 'full' &&
      !d.delete &&
      !d.uiTaskId &&
      !d.sharedBookmarks &&
      Object.hasOwn(U.exchangeScopes, d.scope) &&
      d.scope !== 'all' &&
      Array.isArray(d.uiScope?.ids) &&
      d.uiScope.ids.length &&
      d.uiScope.ids.every((id) => find(d[d.scope], id))
    );
  }
  U.validators.push(({ uiDesign: d }) => {
    for (const k of collections)
      if (k in d) {
        window.KapsuleProjects.index(d[k], '界面模板和快照');
        for (const e of d[k])
          check(
            validEntry(e) &&
              (k === 'templates' || (e.data.scope === 'uiPlans' && e.data.uiScope.ids.length === 1)),
            '界面模板或方案快照无效'
          );
      }
  });
  function libraryEntry(c, opt) {
    const X = window.WorkspaceIO;
    const name = opt.name?.trim();
    check(name, '请填写名称');
    const scope = opt.scope || 'uiPlans';
    const ids = opt.ids || [c.sheet.id];
    const data = X.exportData(c.state, 'ui', {
      scope,
      ids,
      uiInclude: opt.uiInclude || 'linked',
      light: !!opt.light
    });
    delete data.baseline;
    delete data.source;
    data.name = name;
    const view = {
      ...X.copy(
        U.keep(
          c.settings,
          viewKeys.filter((k) => k !== 'preview')
        )
      ),
      sheet: c.sheet?.id,
      plan: c.scheme?.id
    };
    const entry = { type: 'kapsule-ui-template', version: 1, id: uid(), time: Date.now(), name, data, view };
    check(validEntry(entry), '请选择要保存的内容');
    return entry;
  }
  function saveVersion(c, name) {
    const entry = libraryEntry(c, { name, uiInclude: 'related' });
    const X = window.WorkspaceIO;
    // Also freeze the currently inspected page, flow, preview, pairing and device when not directly referenced by the HUD.
    const more = {
      uiPages: entry.view.page,
      uiFlows: entry.view.flowId,
      uiPreviews: entry.view.previewId,
      uiPlans: U.primary(c.state, c.scheme?.id)?.id
    };
    const merge = (data) => {
      for (const k of X.allowed.ui) {
        const existing = new Map(entry.data[k].map((v) => [v.id, v]));
        for (const row of data[k] || []) {
          const matched = existing.get(row.id);
          if (!matched) entry.data[k].push(row);
          else if (k === 'gameScenes')
            for (const l of row.links)
              if (!matched.links.some((v) => v.planId === l.planId)) matched.links.push(l);
        }
      }
    };
    for (const [scope, id] of Object.entries(more))
      if (id && !find(entry.data[scope], id) && find(c.design[scope], id)) {
        merge(X.exportData(c.state, 'ui', { scope, ids: [id] }));
      }
    for (const [kind, id] of [
      ['gameScenes', entry.view.game],
      ['uiDevices', entry.view.device],
      ['uiThemes', entry.view.theme]
    ]) {
      const row = find(c.design[kind], id);
      if (row && !find(entry.data[kind], id)) {
        const saved = X.copy(row);
        if (kind === 'gameScenes') saved.links = saved.links.filter((l) => find(entry.data.plans, l.planId));
        entry.data[kind].push(saved);
      }
    }
    if (c.settings.preview) entry.view.preview = X.copy(c.settings.preview);
    (c.design.versions ??= []).unshift(entry);
    return entry;
  }
  function versionContext(state, entry) {
    const X = window.WorkspaceIO;
    check(validEntry(entry), '请选择可用的方案快照');
    const packet = structuredClone(entry.data);
    packet.scope = 'all';
    delete packet.uiScope;
    const data = X.parse(packet);
    const s = { ...state, uiDesign: U.empty(), controls: undefined, cycle: { ...state.cycle } };
    for (const k of ['behavior', 'progression', 'levelDesign', 'economy', 'writing'])
      if (s[k]) s[k] = { ...s[k] };
    const rows = X.rows(state);
    for (const k of X.allowed.ui) rows[k] = data[k];
    if (!rows.plans.length && rows.media.length)
      rows.plans = [{ id: 'snapshot-media', name: '预览图片', nodes: [], scenes: [], bindings: [] }];
    X.stateFrom(s, rows);
    U.attach(s);
    U.validate(s);
    for (const p of U.plans(s)) for (const n of p.nodes || []) window.KapsuleProjects.validateTouch(n);
    return U.context(s, { ...U.keep(entry.view || {}, viewKeys), sheet: entry.data.uiScope.ids[0] });
  }
  function compareVersion(state, entry) {
    const X = window.WorkspaceIO;
    const old = versionContext(state, entry),
      id = old.sheet.id;
    const current = find(state.uiDesign.uiPlans, id);
    const live = current
      ? X.exportData(state, 'ui', { scope: 'uiPlans', ids: [id], uiInclude: 'related' })
      : {};
    const result = [],
      all = X.rows(state);
    for (const k of X.allowed.ui) {
      const before = new Map(entry.data[k].map((r) => [r.id, r])),
        after = new Map((live[k] || []).map((r) => [r.id, r]));
      for (const key of before.keys())
        if (!after.has(key) && find(all[k], key)) after.set(key, find(all[k], key));
      for (const key of new Set([...before.keys(), ...after.keys()])) {
        const a = before.get(key),
          b = after.get(key);
        for (const diff of U.differences(k, key, a, b)) {
          const [name, member] = diff.path;
          const own =
            (k === 'uiPlans' && key === id) ||
            (k === 'uiLayouts' && (a || b).uiId === id && (a || b).kind === 'hud') ||
            (k === 'plans' &&
              key === old.sheet.sourceId &&
              (name === 'backgrounds' ||
                (name === 'nodes' && (find(a?.nodes, member) || find(b?.nodes, member))?.hud)));
          result.push({ ...diff, protected: !own });
        }
      }
    }
    return result;
  }
  function cloneSet(data) {
    const X = window.WorkspaceIO,
      roots = new Set(data.uiScope.ids.map((id) => token(data.scope, id))),
      clone = new Set(roots);
    if (['uiFlows', 'uiCases', 'uiLessons'].includes(data.scope) || data.uiScope.include === 'related')
      for (const k of scopedCopy) for (const r of data[k]) clone.add(X.token(k, r.id));
    for (const r of data.uiLayouts)
      if (U.scopeOwners('uiLayouts', r).some((ref) => clone.has(ref))) clone.add(token('uiLayouts', r.id));
    return clone;
  }
  function templateOptions(state, entry, local = false) {
    const X = window.WorkspaceIO;
    check(validEntry(entry), '无效的界面模板');
    const data = entry.data;
    const packet = structuredClone(data);
    packet.scope = 'all';
    delete packet.uiScope;
    X.parse(packet);
    const clone = cloneSet(data),
      all = X.rows(state);
    const rows = [];
    for (const k of X.allowed.ui)
      for (const r of data[k]) {
        if (clone.has(token(k, r.id)) || r.fixedRole || k === 'uiLayouts') continue;
        let choices = all[k].filter((v) => !v.fixedRole);
        if (k === 'items') choices = choices.filter((v) => X.role(v, all.groups) === X.role(r, data.groups));
        if (k === 'uiAssets') choices = choices.filter((v) => v.kind === r.kind);
        if (k === 'uiFiles') choices = choices.filter((v) => v.mime === r.mime);
        const same = local && find(choices, r.id);
        const suggested = choices.filter((v) => X.name(v) === X.name(r));
        rows.push({
          k,
          id: r.id,
          key: token(k, r.id),
          name: X.name(r),
          choices,
          selected: same?.id || '@new',
          suggested: suggested.length === 1 ? suggested[0].id : ''
        });
      }
    return rows;
  }
  function detach(sheet, data) {
    const plan = find(data.plans, sheet.sourceId);
    check(plan, '快照缺少原始 HUD');
    sheet.nodes = (plan.nodes || []).filter((n) => n.hud);
    sheet.backgrounds = sheet.extra || {};
    for (const [key, bg] of Object.entries(plan.backgrounds || {})) {
      const id = key ? data.gameScenes.find((g) => U.localId(g, plan.id) === key)?.id : '';
      if (id !== undefined)
        Object.defineProperty(sheet.backgrounds, id, {
          value: bg,
          enumerable: true,
          configurable: true,
          writable: true
        });
    }
    delete sheet.extra;
    delete sheet.sourceId;
  }
  function applyTemplate(state, entry, opt = {}) {
    const X = window.WorkspaceIO;
    const choices = templateOptions(state, entry, !!opt.local),
      matches = {};
    const data = structuredClone(entry.data),
      { scope, uiScope } = data;
    const clone = cloneSet(data);
    for (const v of choices) {
      const id = opt.matches?.[v.key] || v.selected;
      check(id === '@new' || find(v.choices, id), '请选择有效的依赖 · ' + v.name);
      matches[v.key] = id;
    }
    const existing = (k, id) => id && matches[token(k, id)] && matches[token(k, id)] !== '@new';
    for (const sheet of data.uiPlans)
      if (clone.has(token('uiPlans', sheet.id)) && existing('plans', sheet.sourceId)) detach(sheet, data);
    for (const sheet of data.uiPlans)
      if (!clone.has(token('uiPlans', sheet.id)) && existing('plans', sheet.sourceId)) {
        const target = U.primary(state, matches[token('plans', sheet.sourceId)]);
        if (target) matches[token('uiPlans', sheet.id)] = target.id;
      }
    for (const g of data.gameScenes) g.links = g.links.filter((l) => !existing('plans', l.planId));
    data.uiLayouts = data.uiLayouts.filter((r) => {
      if (r.kind === 'control' && existing('plans', r.planId) && (!r.uiId || r.created)) return false;
      if (r.kind === 'page' && existing('uiPages', r.pageId)) return false;
      return r.kind !== 'hud' || !existing('uiPlans', r.uiId);
    });
    for (const k of X.allowed.ui)
      for (const r of data[k]) {
        const key = token(k, r.id);
        if (clone.has(key) || (!r.fixedRole && !matches[key])) matches[key] = '@new';
      }
    const focusRows = data[scope].filter((r) => uiScope.ids.includes(r.id));
    if (opt.name?.trim())
      for (const v of focusRows) v.name = opt.name.trim() + (focusRows.length === 1 ? '' : ' · ' + v.name);
    data.scope = 'all';
    delete data.uiScope;
    data.source = uid();
    const result = X.preview(state, data, { uiTemplate: true, matches, created: opt.created || {} });
    check(!result.problems.length, result.problems[0]);
    const output = result.result;
    if (state.exchange) output.exchange = X.copy(state.exchange);
    else delete output.exchange;
    const focus = uiScope.ids.map((id) => result.m.resolve(scope, id));
    return { state: output, focus, scope, choices, counts: result.counts };
  }
  function restoreVersion(state, entry) {
    const X = window.WorkspaceIO;
    const id = entry.data.uiScope.ids[0];
    const current = find(state.uiDesign.uiPlans, id);
    check(current, '原界面方案已移除，可从快照新建方案');
    const stored = versionContext(state, entry);
    const backupState = X.copy(state);
    saveVersion(U.context(backupState, { ...stored.settings, sheet: id }), '恢复前 · ' + current.name);
    const data = X.copy(entry.data);
    // Only reconstruct this sheet and its dependencies. Other pages and visible flows are comparison evidence.
    const source = X.rows(stored.state);
    Object.assign(data, U.scopedRows(source, 'uiPlans', [id], { uiInclude: 'linked' }));
    const { state: out, focus } = applyTemplate(backupState, { ...entry, data }, { local: true });
    const d = out.uiDesign,
      sheet = find(d.uiPlans, focus[0]),
      target = find(d.uiPlans, id);
    const binding = target.sourceId;
    check(!sheet.sourceId, '当前控制方案和快照中的归属不同，请从快照新建界面方案');
    const result = { ...sheet, id };
    if (binding) {
      const plan = find(U.plans(out), binding);
      const controls = (plan.nodes || []).filter((n) => !n.hud);
      const ids = new Set(controls.map((n) => n.id));
      check(
        sheet.nodes.every((n) => !ids.has(n.id)),
        '原图层标识已被新控件使用，请从快照新建'
      );
      const hud = [...sheet.nodes],
        merged = [],
        remaining = controls.slice();
      for (const n of stored.owner.nodes || []) {
        const next = n.hud ? hud.shift() : remaining.shift();
        if (next) merged.push(next);
      }
      plan.nodes = [...merged, ...hud, ...remaining];
      delete result.nodes;
      delete result.backgrounds;
      result.sourceId = binding;
      delete plan.backgrounds;
      for (const [game, bg] of Object.entries(sheet.backgrounds || {}))
        U.setBackground(U.context(out, { sheet: id, game }), bg);
      if (
        Object.keys(sheet.backgrounds || {}).some(
          (game) => game && !U.localId(find(d.gameScenes, game), binding)
        )
      ) {
        result.extra = Object.fromEntries(
          Object.entries(sheet.backgrounds || {}).filter(
            ([game]) => game && !U.localId(find(d.gameScenes, game), binding)
          )
        );
      }
    }
    d.uiPlans = d.uiPlans.filter((o) => o !== sheet).map((o) => (o === target ? result : o));
    d.uiLayouts = d.uiLayouts
      .filter((r) => r.uiId !== id || r.kind !== 'hud')
      .filter((r) => r.uiId !== sheet.id || r.kind === 'hud');
    for (const row of d.uiLayouts)
      if (row.uiId === sheet.id) {
        row.uiId = id;
        const old = data.uiLayouts.find(
          (v) => v.kind === 'hud' && v.nodeId === row.nodeId && U.keyOf(v) === U.keyOf(row)
        );
        if (old && !find(d.uiLayouts, old.id)) row.id = old.id;
      }
    return window.KapsuleProjects.normalize(out);
  }
  Object.assign(U, {
    libraryEntry,
    validEntry,
    saveVersion,
    versionContext,
    compareVersion,
    restoreVersion,
    templateOptions,
    applyTemplate
  });
})();
