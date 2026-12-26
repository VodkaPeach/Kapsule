'use strict';
(() => {
  const E = window.EC,
    { esc, options } = K;
  const paths = {
    flow: 'M3 3h6v6H3zM15 15h6v6h-6zM9 6h7v5m-3-3 3 3 3-3M6 9v9h5',
    transfer: 'M3 7h18l-4-4M21 17H3l4 4',
    produce: 'M12 3v12m-5-5 5 5 5-5M3 14v6h18v-6',
    consume: 'M3 6h14M3 11h9M3 16h6m4-1h8l-4-4m4 4-4 4',
    convert: 'M7 4h12v8M5 12v8h12M3 8l4-4-4-2M21 16l-4 4 4 2',
    trade: 'M4 10a8 8 0 0 1 14-4l2 3m0-5v5h-5M20 14a8 8 0 0 1-14 4l-2-3m0 5v-5h5M12 9v6m-3-3h6',
    exit: 'M5 21V3l7 2 7-2v10l-7 2-7-2',
    assign: 'M3 9h18M3 15h18',
    wallet: 'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h15V8m0 4h-6v4h6',
    before: 'M6 5v14M19 5L9 12l10 7Z',
    after: 'M18 5v14M5 5l10 7-10 7Z',
    source: 'M3 9l9-6 9 6v12H3zM7 21v-8h10v8M7 17h10',
    formula: 'M18 4h-2c-4 0-5 3-6 8s-2 8-5 8H4m2-11h11m-2 5 6 6m0-6-6 6',
    warning: 'M12 3 2 21h20ZM12 9v5m0 3v.2',
    stock: 'M3 7l9-4 9 4v11l-9 4-9-4zm0 0 9 4 9-4m-9 4v11M8 5l9 4',
    empty: 'M3 5h18v14H3Zm4 4h10M7 13h6'
  };
  const icon = (name) =>
    paths[name]
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
        paths[name] +
        '"/></svg>'
      : window.LD.icon(name);
  const button = (act, label, o = {}) =>
    '<button type="button" data-ec="' +
    act +
    '" class="ec-btn ' +
    (o.cls || '') +
    '"' +
    (o.id !== undefined ? ' data-id="' + esc(o.id) + '"' : '') +
    (o.k ? ' data-k="' + esc(o.k) + '"' : '') +
    (o.title ? ' title="' + esc(o.title) + '" aria-label="' + esc(o.title) + '"' : '') +
    (o.pressed === undefined ? '' : ' aria-pressed="' + !!o.pressed + '"') +
    (o.disabled ? ' disabled' : '') +
    '>' +
    (o.icon ? icon(o.icon) : '') +
    (o.html ?? esc(label)) +
    '</button>';
  const tool = (act, name, title, o = {}) => button(act, '', { icon: name, title, cls: 'ec-icon', ...o });
  const select = (name, choices, value, title) =>
    '<select name="' +
    name +
    '" aria-label="' +
    esc(title) +
    '">' +
    options(Array.isArray(choices) ? choices : Object.entries(choices), value) +
    '</select>';
  const fmt = (value, digits) => {
    if (value == null || (typeof value === 'number' && !Number.isFinite(value))) return '—';
    if (typeof value === 'boolean') return value ? '是' : '否';
    if (Array.isArray(value)) return value.join(' ～ ');
    if (typeof value !== 'number') return String(value);
    return digits === undefined ? String(+value.toFixed(6)) : value.toFixed(digits);
  };
  const qty = (value, unit = '', digits) =>
    fmt(value, digits) + (unit && value != null ? (unit === '%' ? '' : ' ') + unit : '');
  const signed = (n) => (n > 0 ? '+' : '') + fmt(n);
  const signClass = (n) => (n > 0 ? 'ec-good' : n < 0 ? 'ec-bad' : '');
  const selected = (v, k, id) => v.sel?.k === k && v.sel.id === id;
  const status = {
    done: '已执行',
    skipped: '跳过',
    failed: '未执行',
    depleted: '耗尽',
    lost: '撤离失败',
    invalid: '未验证',
    start: '初始'
  };
  const failed = (e) => ['failed', 'depleted', 'lost', 'invalid'].includes(e?.status);
  const valueText = (v, key) => {
    const info = v.sc.entries.get(key),
      result = v.values.get(key);
    if (!result || result.error) return '未验证';
    if (info.def?.type === 'capsule') return v.sc.m.items.get(result.value)?.title || '失效引用';
    return qty(result.value, result.unit, info.def?.digits);
  };
  const roleIcon = {
    ecStocks: 'stock',
    ecDefinitions: 'formula',
    ecModels: 'flow',
    ecResources: 'capsule',
    ecBindings: 'link',
    ecUnits: 'measure',
    ecRules: 'list',
    items: 'capsule'
  };
  function choice(v, k, r, text, extra = {}) {
    const name = E.display(v.sc.m, k, r);
    const sym = k === 'ecRules' ? r.kind : roleIcon[k];
    return button('pick', '', {
      k,
      id: r.id,
      cls: 'ec-row',
      pressed: selected(v, k, r.id),
      title: name,
      icon: sym,
      html: '<span>' + esc(name) + '</span>' + (text ? '<small>' + esc(text) + '</small>' : ''),
      ...extra
    });
  }
  function tools(v) {
    const { sc } = v,
      model = sc.model;
    return (
      (model
        ? select(
            'ecModel',
            v.d.ecModels.map((m) => [m.id, m.name]),
            model.id,
            '当前经济模型'
          ) +
          tool('model', 'sliders', '模型设置') +
          tool('new', 'add', '新建模型', { k: 'ecModels' })
        : button('new', '新建模型', { icon: 'add', cls: 'ec-primary', k: 'ecModels' })) +
      '<span class="ec-sep"></span>' +
      button('new', '新建数值', { k: 'ecDefinitions', icon: 'formula' }) +
      (model
        ? button('new', '新建库存', { k: 'ecStocks', icon: 'stock' }) +
          button('new', '添加操作', { k: 'ecRules', icon: 'add' })
        : '') +
      '<span class="ec-fill"></span>' +
      button('example', '沉船示例', { icon: 'book' })
    );
  }
  const tabs = {
    flow: ['资源流向', 'flow'],
    order: ['执行顺序', 'timeline'],
    values: ['数值定义', 'formula'],
    ledger: ['逐笔流水', 'list']
  };
  function bar(v) {
    const a = v.run?.issues.length || 0;
    if (v.connect)
      return (
        '<strong>选择转入库存</strong><span class="ec-fill"></span>' +
        button('disconnect', '取消连接', { icon: 'close' })
      );
    const tabsHtml = Object.entries(tabs)
      .map(([id, [name, symbol]]) => button('view', name, { id, icon: symbol, pressed: v.view === id }))
      .join('');
    return (
      '<div class="ec-tabs">' +
      tabsHtml +
      '</div><span class="ec-fill"></span>' +
      (v.run
        ? (a ? button('issue', a + ' 条异常', { icon: 'warning', cls: 'ec-warn' }) : '') +
          button('run', '运行单局', { icon: 'play', cls: 'ec-primary', disabled: !v.sc.rules.length })
        : '')
    );
  }
  function libraryHead(v) {
    const categories = [
      ['items', '胶囊库'],
      ['model', '模型对象'],
      ['values', '定义库']
    ];
    return (
      '<div class="ec-tabs">' +
      categories.map(([id, label]) => button('category', label, { id, pressed: v.library === id })).join('') +
      '</div>' +
      '<div class="ec-search">' +
      icon('search') +
      '<input type="search" aria-label="搜索模型与数值" placeholder="搜索' +
      categories.find((a) => a[0] === v.library)[1] +
      '" value="' +
      esc(v.query) +
      '"></div><div id="ec-list"></div>'
    );
  }
  function library(v) {
    const { sc, d } = v,
      q = v.query.trim().toLocaleLowerCase();
    function group(label, k, rows, draw) {
      const found = q
        ? rows.filter((r) =>
            (E.display(sc.m, k, r) + ' ' + (r.unit || '') + ' ' + (r.tags || []).join(' '))
              .toLocaleLowerCase()
              .includes(q)
          )
        : rows;
      const limit = v.limits.get(k) || 75;
      return (
        '<section><h3>' +
        label +
        ' <span>' +
        found.length +
        '</span>' +
        tool('new', 'add', '新建' + (E.labels[k] || '胶囊'), { k }) +
        '</h3>' +
        found.slice(0, limit).map(draw).join('') +
        (found.length > limit
          ? button('more', '再显示 ' + Math.min(75, found.length - limit) + ' 项', { k })
          : '') +
        '</section>'
      );
    }
    if (v.library === 'items') {
      const resources = new Map(d.ecResources.map((r) => [r.capsuleId, r]));
      const count = new Map();
      for (const r of sc.stocks) count.set(r.resourceId, (count.get(r.resourceId) || 0) + 1);
      return (
        group('胶囊', 'items', v.s.items, (r) => {
          const res = resources.get(r.id),
            n = count.get(res?.id) || 0;
          const group = v.s.groups.find((g) => g.id === r.groupId);
          const color = /^#[0-9a-f]{6}$/i.test(group?.color) ? group.color : 'var(--accent)';
          return (
            '<div class="ec-capsule" data-item="' +
            esc(r.id) +
            '" draggable="true" style="--cap-color:' +
            color +
            '">' +
            choice(v, 'items', r, res?.unit || '') +
            (n
              ? button('positions', n, { id: res.id, title: '定位 ' + n + ' 处库存', cls: 'ec-count' })
              : '') +
            tool('stock', 'add', '用「' + r.title + '」创建库存', { id: r.id }) +
            '</div>'
          );
        }) +
        '<p class="ec-note">' +
        (!v.s.items.length
          ? '可在这里新建胶囊，也可以先建立数值定义。'
          : '拖入画布或点加号创建库存。点数量逐个定位。') +
        '</p>'
      );
    }
    if (v.library === 'model')
      return (
        group('经济模型', 'ecModels', d.ecModels, (r) =>
          choice(v, 'ecModels', r, r.id === sc.model?.id ? '当前' : '')
        ) +
        group('库存', 'ecStocks', sc.stocks, (r) => choice(v, 'ecStocks', r, valueText(v, 'stock:' + r.id))) +
        group('操作', 'ecRules', sc.rules, (r) =>
          choice(v, 'ecRules', r, r.draft ? '草稿' : r.enabled === false ? '停用' : E.operations[r.kind])
        )
      );
    return (
      group('数值定义', 'ecDefinitions', d.ecDefinitions, (r) =>
        choice(v, 'ecDefinitions', r, valueText(v, 'def:' + r.id))
      ) +
      group('关联属性', 'ecBindings', d.ecBindings, (r) =>
        choice(v, 'ecBindings', r, valueText(v, 'attr:' + r.id))
      ) +
      group('资源', 'ecResources', d.ecResources, (r) => choice(v, 'ecResources', r, r.unit)) +
      group('自定义单位', 'ecUnits', d.ecUnits, (r) =>
        choice(v, 'ecUnits', r, r.base ? (r.factor ?? 1) + ' ' + r.base : '')
      )
    );
  }
  function empty(v) {
    const model = v.sc.model;
    const title = model ? '先添加库存或操作' : '还没有经济模型';
    const hasObjects = v.sc.stocks.length || v.sc.rules.length;
    return (
      '<div class="ec-empty"><h2>' +
      (hasObjects ? '流向图上没有展示' : title) +
      '</h2><p>' +
      (hasObjects
        ? '在模型对象中选一项，点「放到图上」。'
        : model
          ? '用已有胶囊计量资源，或先设定一个参数。'
          : '从一趟出航开始，算算还剩多少氧气，带回的战利品能否抵消补给费。') +
      '</p><div class="ec-actions">' +
      (hasObjects
        ? button('show-all', '展示全部对象', { cls: 'ec-primary', icon: 'eye' })
        : button('new', model ? '新建库存' : '新建模型', {
            k: model ? 'ecStocks' : 'ecModels',
            cls: 'ec-primary',
            icon: 'add'
          })) +
      button('example', '预览沉船示例', { icon: 'book' }) +
      button('new', '新建数值', { icon: 'formula', k: 'ecDefinitions' }) +
      '</div></div>'
    );
  }
  function definitions(v) {
    const section = (k, tag, label) => {
      const list = v.d[k],
        limit = v.tableLimit;
      return (
        '<div class="ec-head"><h3>' +
        label +
        ' · ' +
        list.length +
        '</h3>' +
        button('new', '新建' + E.labels[k], { k, icon: 'add' }) +
        '</div>' +
        (!list.length
          ? '<p class="ec-note">' +
            (tag === 'def'
              ? '先定义一个参数或变量。暂时用不到库存时，也可以单独计算。'
              : '关联胶囊属性后，可在公式中引用它。') +
            '</p>'
          : '<table><thead><tr><th>名称</th><th>用途</th><th>当前值</th><th>取值来源</th><th>公式或检查结果</th></tr></thead><tbody>' +
            list
              .slice(0, limit)
              .map((r) => {
                const key = tag + ':' + r.id,
                  info = v.sc.entries.get(key),
                  a = v.values.get(key);
                const source = v.sc.overrides.get(key) || r;
                return (
                  '<tr data-ec="pick" data-k="' +
                  k +
                  '" data-id="' +
                  esc(r.id) +
                  '" class="' +
                  (selected(v, k, r.id) ? 'ec-current' : '') +
                  '"><td>' +
                  button('pick', info.name, { id: r.id, k, cls: 'ec-link' }) +
                  '</td><td>' +
                  esc(tag === 'attr' ? '关联属性' : E.roles[info.def.role || 'parameter']) +
                  '</td><td class="ec-num">' +
                  esc(valueText(v, key)) +
                  '</td><td>' +
                  esc(a.source || '—') +
                  '</td><td class="' +
                  (a.error ? 'ec-warn' : '') +
                  '">' +
                  esc(a.error || v.sc.readable(source.formula) || '') +
                  '</td></tr>'
                );
              })
              .join('') +
            '</tbody></table>') +
        (list.length > limit ? button('more-table', '显示更多') : '')
      );
    };
    return (
      '<div class="ec-sheet ec-values">' +
      section('ecDefinitions', 'def', '数值定义') +
      section('ecBindings', 'attr', '关联属性') +
      '</div>'
    );
  }
  function stockChanges(v, e) {
    return (
      e.changes
        .map((a) => {
          const s = v.sc.m.ecStocks.get(a.stockId);
          return (
            '<div class="ec-change"><span>' +
            esc(s.name) +
            '</span> <b>' +
            esc(fmt(a.before) + ' → ' + qty(a.after, v.sc.stockUnit(s))) +
            '</b></div>'
          );
        })
        .join('') || '<span class="ec-note">无库存变化</span>'
    );
  }
  function filterLog(v, e) {
    const f = v.filters,
      r = v.sc.m.ecRules.get(e.id);
    if ((f.ecEvent && r?.event !== f.ecEvent) || (f.ecStatus && e.status !== f.ecStatus)) return false;
    if ((f.ecFrom && e.time < Number(f.ecFrom)) || (f.ecTo && e.time > Number(f.ecTo))) return false;
    if (!f.ecStock && !f.ecResource) return true;
    return [...e.changes, ...(r?.inputs || []), ...(r?.outputs || [])].some(
      (a) =>
        (!f.ecStock || a.stockId === f.ecStock) &&
        (!f.ecResource || v.sc.m.ecStocks.get(a.stockId)?.resourceId === f.ecResource)
    );
  }
  function logFilters(v, events) {
    const { sc } = v,
      f = v.filters;
    const all = (name, selectLabel, items) =>
      select(name, [['', selectLabel], ...items], f[name] || '', selectLabel);
    const currencies = new Set(sc.stocks.map((s) => s.resourceId));
    const tokens = new Set(sc.rules.map((r) => r.event).filter(Boolean));
    const time = (key, label) =>
      '<input type="number" name="' +
      key +
      '" value="' +
      esc(f[key]) +
      '" aria-label="' +
      label +
      '" min="0" step="any" placeholder="' +
      label +
      '">';
    return (
      '<details class="ec-log-filter" ' +
      (Object.values(f).some(Boolean) ? 'open' : '') +
      '><summary>筛选流水 · ' +
      events.length +
      ' 笔</summary><div>' +
      all(
        'ecResource',
        '全部资源',
        [...currencies].map((id) => [id, E.display(sc.m, 'ecResources', sc.m.ecResources.get(id))])
      ) +
      all(
        'ecStock',
        '全部库存',
        sc.stocks.map((s) => [s.id, s.name])
      ) +
      all(
        'ecEvent',
        '全部事件',
        [...tokens].map((a) => [a, a])
      ) +
      all('ecStatus', '全部结果', Object.entries(status)) +
      time('ecFrom', '起始秒') +
      time('ecTo', '结束秒') +
      button('clear-log', '清除筛选') +
      '</div></details>'
    );
  }
  function report(v) {
    const { run, sc, idx } = v;
    if (!run) return empty(v);
    const end = run.last,
      unit = run.unit;
    const metric = (label, n, sign = false) =>
      '<span>' +
      label +
      ' <b class="' +
      (sign ? signClass(n) : '') +
      '">' +
      esc(sign ? signed(n) + ' ' + unit : qty(n, unit)) +
      '</b></span>';
    const header =
      '<div class="ec-summary">' +
      (end.net == null
        ? ''
        : metric('总收入', end.income) +
          metric('总支出', end.expense) +
          metric('净收益', end.net, true) +
          metric('钱包余额', end.wallet)) +
      (end.assets === undefined ? '' : metric('未售估值', end.assets)) +
      '</div>';
    const events = run.events.filter((e) => filterLog(v, e));
    const valued = run.events.some((a) => a.assets !== undefined || a.valuationError);
    const rows = events
      .map(
        (e) =>
          '<tr data-ec="step" data-id="' +
          e.index +
          '" class="' +
          (idx === e.index ? 'ec-current' : '') +
          '">' +
          '<td>' +
          e.index +
          '</td><td>' +
          button('step', e.name, { id: e.index, cls: 'ec-link' }) +
          '<small>' +
          fmt(e.time) +
          ' 秒</small></td>' +
          '<td><b class="' +
          (failed(e) ? 'ec-warn' : '') +
          '">' +
          status[e.status] +
          '</b></td><td>' +
          stockChanges(v, e) +
          '</td>' +
          (sc.model.walletId
            ? '<td data-label="钱包" class="ec-num">' +
              esc(qty(e.wallet, unit)) +
              '</td><td data-label="累计净收益" class="ec-num ' +
              signClass(e.net) +
              '">' +
              esc(signed(e.net)) +
              '</td>'
            : '') +
          (!valued
            ? ''
            : '<td data-label="库存估值" class="ec-num">' +
              esc(fmt(e.assets)) +
              (e.estimated == null ? '' : '<small>估算 ' + esc(signed(e.estimated)) + '</small>') +
              '</td>') +
          '<td>' +
          esc([sc.m.ecRules.get(e.id)?.external, e.reason, e.valuationError].filter(Boolean).join(' · ')) +
          '</td></tr>'
      )
      .join('');
    return (
      header +
      logFilters(v, events) +
      (events.length ? '' : '<p class="ec-note ec-no-result">当前条件下没有流水，试着清除筛选。</p>') +
      '<div class="ec-sheet ec-ledger"><table><thead><tr><th>步骤</th><th>操作 / 累计时间</th><th>结果</th><th>库存变化</th>' +
      (sc.model.walletId ? '<th>钱包余额</th><th>累计净收益</th>' : '') +
      (!valued ? '' : '<th>库存估值<small>估算净收益</small></th>') +
      '<th>说明</th></tr></thead><tbody>' +
      rows +
      '</tbody></table></div>'
    );
  }
  function order(v) {
    if (!v.sc.rules.length) return empty(v);
    return (
      '<div class="ec-order"><div class="ec-head"><h3>执行顺序</h3>' +
      button('new', '添加操作', { k: 'ecRules', icon: 'add' }) +
      '</div>' +
      v.sc.rules
        .map((r, i) => {
          const e = v.run.events[i + 1];
          return (
            '<div class="ec-order-row">' +
            button('pick', '', {
              id: r.id,
              k: 'ecRules',
              pressed: selected(v, 'ecRules', r.id),
              html:
                '<span class="ec-index">' +
                (i + 1) +
                '</span><span class="ec-desc"><strong>' +
                esc(r.name) +
                '</strong><small>' +
                esc(
                  [
                    E.operations[r.kind],
                    r.when ? E.when[r.when] : '',
                    v.sc.readable(r.condition),
                    r.event ? '事件 ' + r.event : ''
                  ]
                    .filter(Boolean)
                    .join(' · ')
                ) +
                '</small></span><span class="' +
                (failed(e) ? 'ec-warn' : '') +
                '">' +
                status[e.status] +
                '</span>'
            }) +
            tool('earlier', 'up', '提前执行 ' + r.name, { id: r.id, disabled: i === 0 }) +
            tool('later', 'down', '推后执行 ' + r.name, { id: r.id, disabled: i === v.sc.rules.length - 1 }) +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }
  function metrics(v) {
    const { run, idx } = v;
    if (!run) return '';
    const e = run.events[idx],
      n = run.events.length - 1;
    const tracked =
      v.sc.stocks.find(
        (s) => s.id === v.sel?.id && v.sel?.k === 'ecStocks' && s.id !== v.sc.model.walletId
      ) ||
      v.sc.m.ecStocks.get(
        v.sc.rules.find(
          (r) => r.kind === 'consume' && r.inputs?.[0] && r.inputs[0].stockId !== v.sc.model.walletId
        )?.inputs[0].stockId
      );
    const focus = tracked
      ? '<span class="ec-focus-stock">' +
        esc(tracked.name) +
        ' <b>' +
        esc(qty(v.frame.balances.get(tracked.id), v.sc.stockUnit(tracked))) +
        '</b></span>'
      : '';
    return (
      focus +
      (e.wallet === undefined ? '' : '<span>钱包 <b>' + esc(qty(e.wallet, run.unit)) + '</b></span>') +
      (e.assets == null ? '' : '<span>估值 <b>' + esc(qty(e.assets, run.unit)) + '</b></span>') +
      (run.last.net == null
        ? ''
        : '<span>' +
          (idx === n ? '净收益' : '预计净收益') +
          ' <b class="' +
          signClass(run.last.net) +
          '">' +
          esc(signed(run.last.net) + ' ' + run.unit) +
          '</b></span>')
    );
  }
  function playback(v) {
    const { run, idx } = v;
    if (!run) return '';
    const n = run.events.length - 1;
    return (
      '<div class="ec-controls">' +
      tool('start', 'reset', '回到初值', { disabled: idx === 0 && !v.playing }) +
      tool('prev', 'before', '上一步', { disabled: idx === 0 }) +
      button('play', v.playing ? '暂停' : '播放', {
        icon: v.playing ? 'pause' : 'play',
        cls: 'ec-primary',
        disabled: !n
      }) +
      tool('next', 'after', '下一步', { disabled: idx === n }) +
      select(
        'ecSpeed',
        [
          ['0.5', '0.5×'],
          ['1', '1×'],
          ['2', '2×'],
          ['4', '4×']
        ],
        String(v.speed),
        '播放速度'
      ) +
      '<b>' +
      idx +
      ' / ' +
      n +
      '</b><div class="ec-metrics">' +
      metrics(v) +
      '</div>' +
      (v.temporary.size ? button('clear-temp', '清除试算', { icon: 'reset' }) : '') +
      '</div>' +
      '<div class="ec-timeline" aria-label="单局时间轴">' +
      run.events
        .slice(Math.max(0, idx - 30), idx + 60)
        .map((a) =>
          button('step', '', {
            id: a.index,
            pressed: a.index === idx,
            cls: failed(a) ? 'ec-warn' : '',
            html: '<span class="ec-index">' + a.index + '</span>' + esc(a.name)
          })
        )
        .join('') +
      '</div>'
    );
  }
  E.ui = {
    icon,
    button,
    tool,
    select,
    fmt,
    qty,
    signed,
    signClass,
    selected,
    failed,
    status,
    valueText,
    choice,
    tools,
    bar,
    libraryHead,
    library,
    empty,
    definitions,
    report,
    order,
    metrics,
    playback,
    stockChanges
  };
})();
