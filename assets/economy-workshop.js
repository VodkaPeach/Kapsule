'use strict';
(() => {
  const E = window.EC,
    U = E.ui,
    F = E.forms,
    B = E.labUI,
    { esc } = K;
  const { button, select, line, choose, submit, note, details, nav, uid, header, toolrow, raw, fmt, qty } = B;
  const groups = {
    ecBins: '容器',
    ecRecipes: '配方',
    ecStores: '商店',
    ecDrops: '掉落',
    ecEndings: '结算',
    ecPorts: '接口',
    ecZones: '区域'
  };
  const children = {
    ecLots: 'ecBins',
    ecParts: 'ecRecipes',
    ecOffers: 'ecStores',
    ecPrices: 'ecStores',
    ecRewards: 'ecDrops',
    ecDisposals: 'ecEndings',
    ecChannels: 'ecPorts',
    ecLinks: 'ecPorts'
  };
  const kinds = [...Object.keys(groups), ...Object.keys(children)];
  const names = {
    craft: 'convert',
    shop: 'trade',
    reward: 'source',
    result: 'exit',
    call: 'flow',
    checkpoint: 'timeline',
    restock: 'stock',
    claim: 'wallet',
    collect: 'stock',
    cancel: 'close'
  };
  E.jobIcon = (kind) => names[kind] || kind;
  const full = (k) => 'data-k="' + esc(k) + '"';
  const add = (k, p = '', caption = '添加' + E.labels[k]) => button('op-add', caption, p, '', full(k));
  const edit = (k, r, title, cls = 'ec-link') => button('op-edit', title, r.id, cls, full(k));
  const badge = (key, value, cls = '') =>
    '<div class="ec-op-fact ' + cls + '"><span>' + esc(key) + '</span><b>' + esc(value) + '</b></div>';
  const row = (title, right, details = '', extra = '') =>
    '<div class="ec-op-line"><div>' +
    title +
    (details ? '<small>' + esc(details) + '</small>' : '') +
    '</div><span>' +
    esc(right) +
    '</span>' +
    extra +
    '</div>';
  const format = (sc, v, unit = '') =>
    v === undefined ? '不限' : typeof v === 'number' ? qty(v, unit) : sc.readable(v);
  const list = (v, k, mid = v.modelId) => v.d[k].filter((a) => !a.modelId || a.modelId === mid);
  const desc = (v, k, r) => E.display(v.sc.m, k, r);
  const hints = {
    ecBins: '库存分别计量，装在同一容器中的物品一起占用空间。重量按千克，体积按升。',
    ecLots: '数量包含在库存初值中。独立物品有内部库存时，请每件单独登记。',
    ecRecipes: '材料先扣除或预留。中途取消和生产失败各自按设定比例返还。',
    ecParts: '同名替代组任选一种。工具只检查是否齐备，完成时仍然保留。',
    ecStores: '成交倍率 0.85 表示八五折。手续费率 0.05 表示收取 5%。',
    ecOffers: '每份商品可有多项对价。商店库存和限购留空时不限制份数。',
    ecPrices: '每份对价按所选资源的单位填写。固定手续费每笔只计算一次。',
    ecDrops: '固定奖励和独立概率各判断一次。加权抽取按权重占比计算，保底留空时不启用。',
    ecRewards: '选择资源或嵌套掉落表。两者都留空代表空奖励。',
    ecEndings: '只有执行结算时才会处理指定库存。未列出的库存保持原状。',
    ecDisposals: '比例 0.5 表示保留一半，随机损失时代表一半概率全部失去。出售单价留空时读取库存估值。',
    ecChannels: '多个库存保存同一资源时，为每条规则指定来源和目标。不指定商人库存时按无限供应或支付处理。',
    ecPorts: '输入、输出和共享使用库存。参数使用数值定义。其他库存仅在子模型内部使用。',
    ecLinks: '选择调用规则后，绑定子模型公开的库存或参数。共享库存只记一次收支。',
    ecZones: '折叠只影响图上显示。锁定后，拖动和自动整理都会保留位置。'
  };
  E.opActions = (v, k, r) => {
    if (k === 'ecModels')
      return line(button('go', '库存与经营', 'workshop') + button('op-sample', '打捞与维修示例'));
    if (k === 'ecStocks') {
      const lots = v.frame.lots?.get(r.id) || [];
      const bin = v.sc.m.ecBins.get(r.binId);
      return (
        line(
          (bin ? edit('ecBins', bin, bin.name) : button('go', '管理容器', 'workshop')) +
            add('ecLots', r.id, '添加明细')
        ) +
        (lots.length
          ? details(
              '当前明细 · ' + lots.length,
              lots
                .slice(0, 60)
                .map((a) =>
                  row(
                    esc(a.name),
                    qty(a.quantity, v.sc.stockUnit(r)),
                    [
                      a.originName,
                      a.quality,
                      a.paid !== undefined ? '单价 ' + a.paid : '',
                      a.durability !== undefined ? '耐久 ' + a.durability : ''
                    ]
                      .filter(Boolean)
                      .join(' · '),
                    a.insideId ? nav('ecStocks', a.insideId, '内部库存') : ''
                  )
                )
                .join('')
            )
          : '')
      );
    }
    if (k !== 'ecRules') return '';
    const html = [];
    if (['transfer', 'trade', 'convert'].includes(r.kind)) {
      for (const [id, label] of [
        ['convert', '改为转换'],
        ['trade', '改为交易'],
        ['condition', '添加条件']
      ])
        if (r.kind !== id) html.push(button('op-wire', label, id));
    }
    if (r.childId) html.push(nav('ecModels', r.childId, '进入子模型'), add('ecLinks', r.id, '绑定接口'));
    for (const key of ['dropId', 'recipeId', 'offerId', 'storeId', 'endingId']) {
      const kind = E.schema.ecRules.refs[key],
        obj = v.sc.m[kind]?.get(r[key]);
      if (obj) html.push(edit(kind, obj, '查看' + E.labels[kind]));
    }
    if (['shop', 'craft', 'reward'].includes(r.kind)) html.push(add('ecChannels', r.id, '指定库存'));
    for (const kind of ['ecChannels', 'ecLinks'])
      for (const q of v.d[kind].filter((a) => a.ruleId === r.id)) html.push(edit(kind, q, desc(v, kind, q)));
    if (r.trigger === 'manual') html.push(button('op-try', '试算这一步', r.id));
    return html.length ? line(html.join('')) : '';
  };
  B.enums.workshop = '库存与经营';
  B.families.workshop = 'operations';
  B.desks.workshop = {
    model: true,
    bar: (v) =>
      '<strong class="ec-work-title">' +
      esc(v.sc.model?.name || '库存与经营') +
      '</strong>' +
      (v.run?.last?.net != null
        ? '<span class="ec-work-profit">单局净收益 ' + esc(qty(v.run.last.net, v.run.unit)) + '</span>'
        : ''),
    matches: (c) => kinds.some((k) => c.included[k]?.size)
  };
  B.parts.push((L) => {
    const {
      v,
      host,
      state,
      left,
      open,
      go,
      panels,
      forms,
      views,
      actions,
      fields,
      hooks,
      commit,
      redraw,
      discard,
      changeModel
    } = L;
    const initial = () => ({ group: 'ecRecipes', ids: {}, query: '', record: null });
    let st = initial();
    const active = () => v.view === 'workshop';
    function selectItem(k, key) {
      const r = L.data(k, key);
      if (!r) return;
      if (r.modelId && r.modelId !== v.modelId) changeModel(r.modelId);
      st.group = children[k] || k;
      let a = r;
      if (k === 'ecPrices') a = L.data('ecOffers', r.offerId);
      const owner = E.parent(a === r ? k : 'ecOffers', a);
      st.ids[st.group] =
        k === st.group ? key : k === 'ecLots' ? L.data('ecStocks', r.stockId)?.binId : owner?.[1];
      st.record = { k, key };
    }
    function locate(k, key) {
      if (!kinds.includes(k)) return false;
      selectItem(k, key);
      go('workshop');
      open('op-record', { k, key });
      return true;
    }
    function chosen(k, mid = v.modelId) {
      const rows = list(v, k, mid);
      return rows.find((r) => r.id === st.ids[k]) || rows[0];
    }
    function tools() {
      if (!active()) return;
      return (
        (v.d.ecModels.length
          ? select('model', '计算使用的模型', F.pairs(v.d.ecModels), v.modelId)
          : U.button('new', '新建模型', { k: 'ecModels' })) +
        button('go', '数值表', 'ecTables') +
        U.button('new', '添加操作', { k: 'ecRules' }) +
        '<span class="ec-fill"></span>' +
        button('op-sample', '打捞与维修示例')
      );
    }
    function library() {
      if (!active()) return false;
      if (!left.querySelector('[data-lab-field=opFind]'))
        left.innerHTML =
          '<div class="ec-search">' +
          B.input('opFind', '查找配方、商店或容器', st.query, 'type="search"') +
          '</div><div id="ec-list"></div>';
      const q = st.query.toLocaleLowerCase();
      const section = (k, title) => {
        const rows = list(v, k).filter((a) => !q || desc(v, k, a).toLocaleLowerCase().includes(q));
        const current = k === st.group && chosen(k)?.id;
        return (
          '<section class="ec-lab-list">' +
          header(title + ' · ' + rows.length, add(k, '', '＋')) +
          rows
            .slice(0, 80)
            .map((a) =>
              button(
                'op-select',
                desc(v, k, a),
                a.id,
                'ec-row' + (current === a.id ? ' ec-lab-current' : ''),
                full(k)
              )
            )
            .join('') +
          (rows.length > 80 ? note('显示前 80 项，可按名称查找。') : '') +
          '</section>'
        );
      };
      left.querySelector('#ec-list').innerHTML = Object.keys(groups)
        .map((k) => section(k, E.labels[k]))
        .join('');
      return true;
    }
    function showRecord(p) {
      const { k, key } = p,
        existing = L.data(k, key),
        record = existing || p.seed || {};
      const schema = E.schema[k],
        keys = schema.fields.filter((f) => f !== 'modelId');
      const input = E.opFields.fields(v, k, record, keys);
      return {
        title: (existing ? '编辑' : '新建') + E.labels[k],
        html:
          submit('opRecord', input + note(hints[k]), existing ? '保存修改' : '添加' + E.labels[k]) +
          (existing
            ? line(
                button('trace', '查看引用', key, 'ec-link', full(k)) +
                  (record.name ? button('op-copy', '复制为独立副本', key, 'ec-link', full(k)) : '') +
                  button('remove', '删除' + E.labels[k], key, 'ec-danger', full(k))
              )
            : '')
      };
    }
    panels['op-record'] = showRecord;
    panels.workshop = () => {
      const k = st.group,
        active = chosen(k);
      if (
        st.record &&
        L.data(st.record.k, st.record.key) &&
        (!L.data(st.record.k, st.record.key).modelId ||
          L.data(st.record.k, st.record.key).modelId === v.modelId)
      )
        return showRecord(st.record);
      if (active) return showRecord({ k, key: active.id });
      return { title: E.labels[k], html: note(hints[k]) + line(add(k, '', '新建' + E.labels[k])) };
    };
    forms.opRecord = (f, form) => {
      const p =
        state.panel?.name === 'op-record'
          ? state.panel
          : st.record || { k: st.group, key: chosen(st.group)?.id };
      const { k, key } = p;
      const r = { id: key || uid() };
      if (E.schema[k].refs?.modelId) {
        E.check(v.modelId, '请先建立经济模型');
        r.modelId = v.modelId;
      }
      E.opFields.saveFields(v, form, r, k);
      const old = st.record;
      st.record = { k, key: r.id };
      try {
        commit((s, d) => {
          const at = d[k].findIndex((a) => a.id === r.id);
          if (at < 0) d[k].push(r);
          else d[k][at] = r;
        }, '已保存' + E.labels[k]);
        selectItem(k, r.id);
        redraw();
      } catch (err) {
        st.record = old;
        throw err;
      }
    };

    function body(k, r, mid, run) {
      const m = v.sc.m,
        sc = mid === v.modelId ? v.sc : E.scene(v.s, mid);
      const out = [];
      const n = (kind, id) => E.display(m, kind, m[kind].get(id));
      const resource = (id) => n('ecResources', id);
      const item = (kind, a, value, text = '', extra = '') =>
        row(edit(kind, a, desc(v, kind, a)), value, text, extra);
      const section = (title, lines, button = '', hint = '还没有明细。') =>
        out.push('<section>' + header(title, button) + (lines.join('') || note(hint)) + '</section>');
      const measure = (v, id) => format(sc, v, m.ecResources.get(id)?.unit);
      const f = (v, u) => format(sc, v, u);
      const opt = E.opFields.options;
      const amount = (n, cap, unit) => fmt(n) + (cap == null ? '' : ' / ' + fmt(cap)) + ' ' + unit;
      if (k === 'ecBins') {
        const b = run?.last.bins?.find((a) => a.id === r?.id);
        if (b)
          out.push(
            '<div class="ec-op-facts">' +
              badge('占格', amount(b.slots, b.maxSlots, '格')) +
              badge('负重', amount(b.weight, b.maxWeight, '千克')) +
              badge('体积', amount(b.volume, b.maxVolume, '升')) +
              '</div>'
          );
        const stocks = sc.stocks.filter((a) => a.binId === r?.id);
        const line = (a) =>
          row(
            nav('ecStocks', a.id, a.name),
            qty(run?.balances.get(a.id), sc.stockUnit(a)),
            resource(a.resourceId) + ' · ' + (E.lifetimes[a.lifetime] || '单局'),
            add('ecLots', a.id, '登记明细')
          );
        if (r)
          section(
            '容器内库存 · 单局结束时',
            stocks.map(line),
            button('op-stock', '添加库存', r.id),
            '在库存属性中选择该容器。'
          );
        section(
          '独立物品和批次',
          list(v, 'ecLots', mid).map((a) =>
            item(
              'ecLots',
              a,
              qty(a.quantity, sc.stockUnit(m.ecStocks.get(a.stockId))),
              [
                n('ecStocks', a.stockId),
                a.quality,
                a.originName,
                a.paid !== undefined ? '单价 ' + a.paid : '',
                a.durability !== undefined ? '耐久 ' + a.durability : ''
              ]
                .filter(Boolean)
                .join(' · '),
              a.insideId ? nav('ecStocks', a.insideId, n('ecStocks', a.insideId)) : ''
            )
          ),
          add('ecLots')
        );
        section('未指定容器的库存', sc.stocks.filter((a) => !a.binId).map(line));
      }
      if (k === 'ecRecipes' && r) {
        const parts = v.d.ecParts.filter((a) => a.recipeId === r.id);
        out.push(
          '<div class="ec-op-facts">' +
            badge('每份耗时', f(r.duration ?? 0, '秒')) +
            badge('材料', opt.payment[r.payment || 'start']) +
            badge(
              '生产成功率',
              typeof r.chance === 'string' ? f(r.chance) : qty(E.clean(100 * (r.chance ?? 1)), '%')
            ) +
            '</div>'
        );
        for (const [title, sides] of [
          ['投入与工具', ['take', 'tool']],
          ['成品与副产品', ['give', 'waste']]
        ]) {
          section(
            title,
            parts
              .filter((a) => sides.includes(a.side))
              .map((a) =>
                item(
                  'ecParts',
                  a,
                  measure(a.amount, a.resourceId),
                  [
                    a.quality,
                    a.alternative ? '替代组 · ' + a.alternative : '',
                    a.side === 'tool' ? '不扣除' : ''
                  ]
                    .filter(Boolean)
                    .join(' · ')
                )
              ),
            add('ecParts', r.id, sides[0] === 'take' ? '添加投入' : '添加产出')
          );
        }
        section(
          '使用这份配方',
          sc.rules
            .filter((a) => a.recipeId === r.id)
            .map((a) => row(nav('ecRules', a.id, a.name), a.queue ? '排队生产' : '等待完成')),
          button('op-use', '创建生产规则', r.id, '', full(k))
        );
      }
      if (k === 'ecStores' && r) {
        const offers = v.d.ecOffers.filter((a) => a.storeId === r.id);
        out.push(
          '<div class="ec-op-facts">' +
            badge('补货', opt.refresh[r.refresh || 'never']) +
            badge('成交倍率', f(r.discount ?? 1, '倍')) +
            badge('手续费率', typeof r.fee === 'string' ? f(r.fee) : qty(E.clean(100 * (r.fee || 0)), '%')) +
            '</div>'
        );
        section(
          '商品与对价',
          offers.map((a) => {
            const paid = run?.state?.sales.get(a.id) || 0;
            const prices = v.d.ecPrices.filter((p) => p.offerId === a.id);
            return (
              '<div class="ec-op-offer">' +
              item(
                'ecOffers',
                a,
                measure(a.quantity ?? 1, a.resourceId),
                [
                  opt.direction[a.direction] + ' · ' + resource(a.resourceId),
                  '已成交 ' + paid + ' 份',
                  a.limit !== undefined ? '限 ' + a.limit + ' 份' : '',
                  a.discount !== undefined ? '成交倍率 ' + f(a.discount) : ''
                ]
                  .filter(Boolean)
                  .join(' · '),
                add('ecPrices', a.id, '添加对价')
              ) +
              prices
                .map((p) =>
                  item(
                    'ecPrices',
                    p,
                    measure(p.price, p.resourceId),
                    [
                      '基础对价',
                      opt.roundAt[p.roundAt || 'deal'],
                      E.rounding[p.rounding || 'none'],
                      ...(run?.events || [])
                        .filter((e) => m.ecRules.get(e.id)?.offerId === a.id && e.status === 'done')
                        .flatMap((e) => e.lines || [])
                        .filter((q) => q.unit === m.ecResources.get(p.resourceId).unit)
                        .slice(-1)
                        .map((q) => '本次成交 ' + qty(q.total, q.unit))
                    ].join(' · ')
                  )
                )
                .join('') +
              line(button('op-use', '创建交易规则', a.id, 'ec-link', full('ecOffers'))) +
              '</div>'
            );
          }),
          add('ecOffers', r.id)
        );
      }
      if (k === 'ecDrops' && r) {
        const entries = v.d.ecRewards.filter((a) => a.dropId === r.id);
        const weights = entries.filter((a) => a.draw === 'weight');
        const total = weights.every((a) => typeof (a.weight ?? 1) === 'number' && !a.condition)
          ? weights.reduce((s, a) => s + (a.weight ?? 1), 0)
          : 0;
        out.push(
          '<div class="ec-op-facts">' +
            badge('加权抽取', qty(r.draws ?? 1, '次')) +
            badge('抽后放回', r.replacement === false ? '否' : '是') +
            badge('保底', r.pity ? '第 ' + r.pity + ' 抽' : '未设置') +
            '</div>'
        );
        section(
          '奖励内容',
          entries.map((a) => {
            const target = a.resourceId
              ? resource(a.resourceId) +
                ' × ' +
                f(a.amount ?? 1) +
                (a.maxQuantity !== undefined ? '～' + f(a.maxQuantity) : '')
              : a.nestedId
                ? '嵌套 · ' + n('ecDrops', a.nestedId)
                : '空奖励';
            const value =
              a.draw === 'weight'
                ? total
                  ? qty(Math.round((10000 * (a.weight ?? 1)) / total) / 100, '%')
                  : '权重 ' + f(a.weight ?? 1)
                : a.draw === 'chance'
                  ? '概率 ' + f(a.chance ?? 1)
                  : '固定';
            return item(
              'ecRewards',
              a,
              value,
              [target, a.rare ? '保底' : '', a.condition ? f(a.condition) : ''].filter(Boolean).join(' · '),
              a.nestedId ? edit('ecDrops', m.ecDrops.get(a.nestedId), '展开') : ''
            );
          }),
          add('ecRewards', r.id)
        );
        if (total) out.push(note('百分比按第一次加权抽取计算，不含保底。'));
        out.push(line(button('op-use', '创建掉落规则', r.id, '', full(k))));
      }
      if (k === 'ecEndings' && r) {
        section(
          opt.state[r.state] + ' · 库存处理',
          v.d.ecDisposals
            .filter((a) => a.endingId === r.id)
            .map((a) =>
              row(
                edit('ecDisposals', a, n('ecStocks', a.stockId)),
                opt.method[a.method],
                a.targetId
                  ? '转入 ' + n('ecStocks', a.targetId)
                  : a.fraction !== undefined
                    ? '比例 ' + f(a.fraction)
                    : ''
              )
            ),
          add('ecDisposals', r.id)
        );
        out.push(line(button('op-use', '创建结算规则', r.id, '', full(k))));
      }
      if (k === 'ecPorts') {
        section(
          '本模型公开的接口',
          list(v, 'ecPorts', mid).map((a) =>
            item(
              'ecPorts',
              a,
              opt.pass[a.pass],
              a.stockId ? n('ecStocks', a.stockId) : n('ecDefinitions', a.definitionId)
            )
          ),
          add('ecPorts')
        );
        section(
          '调用其他模型',
          sc.rules
            .filter((a) => a.childId)
            .map((a) =>
              row(nav('ecRules', a.id, a.name), n('ecModels', a.childId), '', add('ecLinks', a.id, '绑定'))
            )
        );
        section(
          '接口绑定',
          list(v, 'ecLinks', mid).map((a) =>
            item(
              'ecLinks',
              a,
              a.stockId
                ? n('ecStocks', a.stockId)
                : a.definitionId
                  ? n('ecDefinitions', a.definitionId)
                  : f(a.amount)
            )
          ),
          add('ecLinks')
        );
        section(
          '规则使用的库存',
          list(v, 'ecChannels', mid).map((a) =>
            item('ecChannels', a, resource(a.resourceId), n('ecRules', a.ruleId))
          ),
          add('ecChannels')
        );
      }
      if (k === 'ecZones' && r) {
        section(
          '区域内的展示',
          sc.d.ecNodes
            .filter((a) => a.zoneId === r.id)
            .map((a) =>
              row(
                nav(a.ruleId ? 'ecRules' : 'ecStocks', a.ruleId || a.stockId, desc(v, 'ecNodes', a)),
                a.locked ? '已锁定' : '可移动'
              )
            ),
          button('home', '返回流向图')
        );
      }
      return out.join('');
    }
    views.workshop = (key, side) => {
      const group = st.group,
        mid = key || v.modelId;
      const main = chosen(group, mid),
        run = mid === v.modelId ? v.run : mid ? E.simulate(E.scene(v.s, mid)) : null;
      const toolbar = toolrow(
        select('opGroup', '经营内容', groups, group) +
          select(
            'opRecord',
            '当前对象',
            F.blank(
              list(v, group, mid).map((a) => [a.id, a.name]),
              '选择' + E.labels[group]
            ),
            main?.id
          ) +
          add(group, '', '新建') +
          (main ? edit(group, main, '编辑', '') : '')
      );
      const noSelection = !main && !['ecBins', 'ecPorts'].includes(group);
      const inside = noSelection
        ? '<div class="ec-lab-empty"><h2>' +
          esc(E.labels[group]) +
          '</h2>' +
          note(hints[group]) +
          line(add(group, '', '新建' + E.labels[group]) + button('op-sample', '打捞与维修示例')) +
          '</div>'
        : '<article class="ec-workshop" data-keep="workshop-' +
          (side ? 'side' : 'main') +
          '-' +
          esc(group) +
          '-' +
          esc(main?.id || '') +
          '">' +
          '<h2>' +
          esc(main?.name || E.labels[group]) +
          '</h2>' +
          body(group, main, mid, run) +
          '</article>';
      return toolbar + inside;
    };

    fields.opFind = (el) => {
      st.query = el.value;
      library();
    };
    fields.opGroup = (el) => {
      st.group = el.value;
      st.record = null;
      state.panel = null;
      redraw();
    };
    fields.opRecord = (el) => {
      if (el.value) selectItem(st.group, el.value);
      state.panel = null;
      redraw();
    };
    actions['op-select'] = (key, el) => {
      selectItem(el.dataset.k, key);
      state.panel = null;
      redraw();
      host.dismiss();
    };
    actions['op-edit'] = (key, el) => {
      if (discard()) locate(el.dataset.k, key);
    };
    actions['op-add'] = (key, el) => {
      if (!discard()) return;
      const k = el.dataset.k;
      if (!v.modelId && E.schema[k].refs.modelId) return L.create('ecModels');
      st.group = children[k] || k;
      st.record = null;
      const parent = E.owners[k],
        seed = parent && key ? { [parent]: key } : {};
      if (k === 'ecParts') seed.side = el.textContent === '添加产出' ? 'give' : 'take';
      if (k === 'ecRewards') seed.draw = 'weight';
      if (k === 'ecDisposals') seed.method = 'keep';
      if (k === 'ecChannels') seed.stream = 'give';
      if (k === 'ecOffers') seed.direction = 'buy';
      if (k === 'ecEndings') seed.state = 'success';
      if (k === 'ecPorts') seed.pass = 'shared';
      if (!active()) go('workshop');
      open('op-record', { k, seed });
    };
    actions['op-stock'] = (binId) => L.create('ecStocks', { binId });
    actions['op-use'] = (key, el) => {
      const k = el.dataset.k;
      const obj = L.data(k, key);
      const [kind, field] = {
        ecRecipes: ['craft', 'recipeId'],
        ecOffers: ['shop', 'offerId'],
        ecDrops: ['reward', 'dropId'],
        ecEndings: ['result', 'endingId']
      }[k];
      L.create('ecRules', { kind, [field]: key, name: obj.name });
    };
    actions['op-wire'] = (key) => {
      const form = L.right.querySelector('#ec-form');
      if (key === 'condition') {
        const el = form.querySelector('[name=condition]');
        el.closest('details').open = true;
        el.focus();
        return;
      }
      form.elements.kind.value = key;
      F.update(v, form, 'kind');
      v.dirty = true;
      form.elements.kind.focus();
    };
    actions['op-try'] = (key) => {
      const result = E.simulate(v.sc, { steps: [key], operations: true, temporary: v.temporary });
      const event = result.events.find((e) => e.id === key);
      if (!event) return host.toast(result.issues[0]?.reason || '本次未触发');
      host.toast(
        event.name +
          ' · ' +
          (event.reason || U.status[event.status]) +
          ' · ' +
          (event.changes
            .map((a) => v.sc.m.ecStocks.get(a.stockId).name + ' ' + a.before + ' → ' + a.after)
            .join('，') || '无库存变化')
      );
    };
    actions['op-copy'] = (key, el) => {
      const k = el.dataset.k;
      let id;
      commit((s, d) => {
        id = E.duplicateObject(d, k, key, desc(v, k, L.data(k, key)) + ' 副本');
      }, '已创建独立副本');
      locate(k, id);
    };
    actions['op-sample'] = () => host.importData(E.workshop());
    hooks.push({
      tools,
      library,
      locate,
      reset() {
        st = initial();
      },
      sync() {
        if (!active()) return;
        if (st.record) {
          const r = L.data(st.record.k, st.record.key);
          if (!r || (r.modelId && r.modelId !== v.modelId)) st.record = null;
        }
      },
      imported(c) {
        if (!B.desks.workshop.matches(c)) return;
        st = initial();
        const scope = c.d.scope;
        if (kinds.includes(scope)) st.group = children[scope] || scope;
        else
          st.group =
            Object.keys(groups).find((k) => k === 'ecRecipes' && c.included[k]?.size) ||
            Object.keys(groups).find((k) => c.included[k]?.size) ||
            'ecPorts';
        for (const k of Object.keys(groups)) if (c.included[k]?.size) st.ids[k] = [...c.included[k]][0];
        v.view = 'workshop';
      }
    });
  });
})();
