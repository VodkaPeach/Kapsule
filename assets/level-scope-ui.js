'use strict';
(() => {
  const L = window.LD,
    X = window.WorkspaceIO,
    { esc } = K;
  const { select, box } = X.ui;
  const dependencyChoices = [
    ['needed', '包含必要依赖'],
    ['only', '仅选中内容'],
    ['extend', '手选扩展范围']
  ];
  const permitted = [
    'objects',
    'items',
    'routes',
    'triggers',
    'passages',
    'portals',
    'patrols',
    'generators',
    'players',
    'journeys',
    'cases',
    'kits'
  ];
  function title(a, k, r, maps) {
    const d = L.describe(a, k, r.id, maps);
    return (
      [d.level, d.floor, d.name].filter(Boolean).join(' / ') +
      (k === 'objects' && L.placed(r) ? ' (' + L.fmt(r.x) + ', ' + L.fmt(r.y) + ')' : '')
    );
  }
  function options(a, opt) {
    if (['levels', 'all'].includes(opt.scope)) return '';
    const maps = {},
      kind = opt.extendKind || 'objects';
    let html = '<div class="io-grid">' + select('deps', '依赖', dependencyChoices, opt.deps || 'needed');
    if (opt.deps !== 'only' && !['routes', 'cases', 'runs'].includes(opt.scope))
      html += box('fullRoutes', '附完整路线', opt.fullRoutes !== false);
    html += '</div>';
    if (opt.deps === 'extend') {
      const taking = new Set((opt.extend || []).map((pair) => X.token(...pair)));
      const selected = (opt.extend || []).map(([k, id], i) => {
        const row = (maps[k] ??= L.byId(a[k])).get(id);
        return row
          ? '<button type="button" class="text-btn" data-less="' +
              i +
              '" title="移出扩展范围">' +
              esc(X.labels[k] + ' · ' + title(a, k, row, maps)) +
              ' ×</button>'
          : '';
      });
      const source = a[kind].filter((r) => !taking.has(X.token(kind, r.id)));
      html +=
        '<div class="io-grid">' +
        select(
          'extendKind',
          '扩展类型',
          permitted.map((k) => [k, X.labels[k]]),
          kind
        ) +
        select(
          'extendId',
          '添加到本次范围',
          [
            ['', source.length ? '选择一项…' : '没有更多内容'],
            ...source.map((r) => [r.id, title(a, kind, r, maps)])
          ],
          ''
        ) +
        '</div>' +
        '<div class="io-row">' +
        selected.join('') +
        '</div>';
    }
    return '<div class="io-list ld-scope-opt">' + html + '</div>';
  }
  function change(opt, el) {
    const key = el.name;
    if (key === 'extendId' && el.value) (opt.extend ??= []).push([opt.extendKind || 'objects', el.value]);
    else if (key === 'deps') {
      opt.deps = el.value;
      opt.only = el.value === 'only';
      opt.extend = [];
      opt.fullRoutes = true;
    } else if (key === 'extendKind') opt.extendKind = el.value;
    else if (key === 'fullRoutes') opt.fullRoutes = el.checked;
    else return false;
    return true;
  }
  function manifest(data) {
    const info = data.scopeInfo,
      rows = [];
    const groups = {};
    for (const k of X.allowed.level) {
      if (!data[k]?.length) continue;
      const focus = new Set(info?.focus[k]);
      const list = data[k].filter((r) => !focus.has(r.id));
      if (!list.length) continue;
      if (k === 'objects' && info?.focus.objects && list.length > 25) groups[k] = list.length + ' 个';
      else
        groups[k] =
          list
            .slice(0, 24)
            .map((r) => X.name(r))
            .join('、') + (list.length > 24 ? ' 等 ' + list.length + ' 项' : '');
    }
    const names = new Map(
      [...(data.objects || []), ...(info?.external || []).filter((a) => a.kind === 'objects')].map((r) => [
        r.id,
        r.name || r.id
      ])
    );
    const links = (info?.connections || []).map(
      (r) =>
        r.name + ' · ' + (names.get(r.from) || r.from) + (r.oneWay ? ' → ' : ' ↔ ') + (names.get(r.to) || r.to)
    );
    const external = info?.external || [];
    if (data.items?.length) rows.push('胶囊 · ' + groups.items);
    if (links.length) rows.push('边界通路 · ' + links.join('，'));
    if (info)
      for (const [k, list] of Object.entries(groups))
        if (!['items', 'groups'].includes(k)) rows.push(X.labels[k] + ' · ' + list);
    if (external.length)
      rows.push('仅引用 · ' + external.map((a) => X.labels[a.kind] + '「' + a.name + '」').join('、'));
    if (!rows.length) return '';
    const summary = [
      (data.objects?.length || 0) + ' 个对象',
      (data.items?.length || 0) + ' 枚胶囊',
      external.length + ' 个外部引用'
    ];
    return (
      '<details class="ld-manifest" ' +
      (info ? 'open' : '') +
      '><summary>随附内容 · ' +
      summary.join(' · ') +
      '</summary><div class="io-list">' +
      rows.map((a) => '<p>' + esc(a) + '</p>').join('') +
      '</div></details>'
    );
  }
  function clear(opt) {
    Object.assign(opt, { extend: [], deps: 'needed', only: false, fullRoutes: true });
  }
  Object.assign(L, { scopeUI: { options, change, clear, title, manifest } });
})();
