'use strict';
(() => {
  const P = window.PG,
    X = window.WorkspaceIO,
    { esc } = P.ui,
    { select, box } = X.ui;
  function label(a, k, r) {
    const name = r.name || r.title || '';
    const graph = a.caption('growthGraphs', r.graphId);
    const target =
      a.caption('items', r.capsuleId) || a.caption(P.walkTarget(k, r)?.[1], r.targetId) || r.pending?.name;
    if (k === 'growthSettlements')
      return [
        a.outcome(r.outcome),
        P.sources[r.source],
        target || P.settlementTargets[r.target],
        P.settlementModes[r.mode]
      ]
        .filter(Boolean)
        .join(' · ');
    if (k === 'growthRetentions')
      return [target, P.openings[r.kind], P.retention[r.retention]].filter(Boolean).join(' · ');
    return [graph, name || P.rowTitle(a, k, r) || target || r.key || r.id].filter(Boolean).join(' / ');
  }
  const list = (a, k, key, ids) =>
    '<div class="io-grid pg-io-options">' +
    a.d[k].map((r) => box(key, label(a, k, r), ids.includes(r.id), r.id)).join('') +
    '</div>';
  const extraKinds = [
    'growthGraphs',
    'growthItems',
    'growthTracks',
    'growthCurves',
    'growthShared',
    'growthStats'
  ];
  function scopeOptions(rows, opt) {
    if (opt.scope === 'all') return '';
    const a = P.index(rows),
      k = P.scopeKind(opt.scope, opt);
    const deps = (opt.dependencies ??= 'necessary');
    let html = '';
    if (opt.scope === 'growthRange') {
      opt.from ??= 1;
      opt.to ??= 10;
      const num = (key, label) =>
        `<label>${label}<input type="number" name="${key}" class="field-input" value="${esc(opt[key])}" min="0" step="1"></label>`;
      html +=
        '<div class="io-grid">' +
        select(
          'rangeKind',
          '逐级对象',
          P.rangeKinds.map((k) => [k, P.labels[k]]),
          k
        ) +
        num('from', '从哪一级') +
        num('to', '到哪一级') +
        '</div>';
    }
    html +=
      opt.scope === 'selection'
        ? '<p>选中 ' + opt.ids.length + ' 个成长项</p>'
        : rows[k].length
          ? list(a, k, 'ids', opt.ids)
          : '<p>还没有可选的' + P.labels[k] + '。</p>';
    html += select('dependencies', '依赖范围', Object.entries(P.dependencies), deps);
    if (deps === 'references')
      html += '<p>未带上的前置、奖励和胶囊会保留引用。缺少对应时仍需解析。计算所需的规则和结构会随附。</p>';
    if (opt.scope === 'growthRange')
      html += '<p>只修改所选等级。随附基础规则和计算所需的曲线，可供核对继承值。</p>';
    if (opt.scope === 'growthBranches') html += '<p>从选中项沿下游展开。向上追溯的前置依赖会单列。</p>';
    html +=
      '<details ' +
      (opt.extraOpen ? 'open' : '') +
      ' data-growth-extra><summary>手动补充其他图、前置项或共享定义</summary>';
    for (const key of extraKinds)
      if (rows[key].length)
        html += '<h4>' + P.labels[key] + '</h4>' + list(a, key, 'extra-' + key, opt.extra?.[key] || []);
    return html + '</details>';
  }
  function scopeChange(body, opt, el) {
    if (el.name === 'rangeKind') {
      opt.rangeKind = el.value;
      opt.ids = [];
      return true;
    }
    if (['from', 'to'].includes(el.name)) {
      opt[el.name] = el.valueAsNumber;
      return true;
    }
    if (!el.name.startsWith('extra-')) return false;
    opt.extraOpen = true;
    (opt.extra ??= {})[el.name.slice(6)] = [...body.querySelectorAll('[name="' + el.name + '"]:checked')].map(
      (v) => v.value
    );
    return true;
  }
  function scopeManifest(rows, file, opt, state) {
    if (!file.growthScope && !file.growthRefs?.length && !file.growthEdits?.length) return '';
    const map = new Map();
    if (opt.origin)
      for (const link of state.exchange?.links || [])
        if (link.source === opt.origin) map.set(X.token(link.kind, link.key), link.id);
    const local = (kind, key) => map.get(X.token(kind, key)) || key;
    const a = P.index(rows);
    const scope = file.growthScope && P.mapScope(file.growthScope, local);
    const focus = scope ? P.focusRows(rows, scope.focus) : {};
    const extra = [],
      chosen = [],
      omitted = [];
    for (const k of ['items', ...P.collections]) {
      const live = new Set((file[k] || []).map((r) => r.id));
      for (const r of file[k] || []) {
        const current = a[k].get(local(k, r.id)) || r;
        (!scope || focus[k]?.has(current.id) ? chosen : extra).push(
          X.labels[k] + ' · ' + label(a, k, current)
        );
      }
      if (rows[k].length > live.size && file.mode === 'full')
        omitted.push(X.labels[k] + ' ' + (rows[k].length - live.size));
    }
    for (const e of file.growthEdits || []) {
      const current = a[e.kind].get(local(e.kind, e.id));
      const item = current ? P.rowTitle(a, e.kind, current) : e.id;
      (!scope || focus[e.kind]?.has(current?.id) ? chosen : extra).push(
        item + ' · ' + e.level + ' 级 · ' + P.columns[e.field] + ' · ' + (e.clear ? '清除' : e.value)
      );
    }
    const outside = (file.growthRefs || []).map((h) => X.labels[h.kind] + ' · ' + h.name);
    const group = (title, values) =>
      values.length
        ? `<details><summary>${title} · ${values.length}</summary><div class="pg-manifest">${values.map((v) => '<div>' + esc(v) + '</div>').join('')}</div></details>`
        : '';
    return (
      '<div class="io-list">' +
      group(file.mode === 'delta' ? '本次改动' : '所选内容', chosen) +
      group(file.mode === 'delta' ? '更新的依赖' : '随附依赖', extra) +
      group('仅保留引用，未带入目标', outside) +
      (omitted.length ? '<p>未包含 ' + esc(omitted.join('、')) + '</p>' : '') +
      '</div>'
    );
  }
  // Personal templates and authorization records are device-local. Neither belongs in a project export.
  function shelf(store, method = 'getAll', value) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('KapsuleGrowthLibrary', 1);
      req.onupgradeneeded = () => {
        for (const k of ['personal', 'tasks']) req.result.createObjectStore(k, { keyPath: 'id' });
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(Error('本机模板库正在使用，请关闭其他旧窗口'));
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(store, ['get', 'getAll'].includes(method) ? 'readonly' : 'readwrite');
        const records = tx.objectStore(store);
        const op = method === 'getAll' ? records.getAll() : records[method](value);
        tx.oncomplete = () => {
          db.close();
          resolve(op.result);
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      };
    });
  }
  Object.assign(P, { scopeOptions, scopeChange, scopeManifest, shelf, scopeLabel: label });
})();
