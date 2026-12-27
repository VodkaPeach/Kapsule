'use strict';
(() => {
  const E = window.EC,
    { esc } = K,
    U = E.ui;
  const { button, select, tool, icon, qty, fmt, failed, status, choice, valueText, stockChanges } = U;
  const blank = (rows, caption = '未指定') => [['', caption], ...rows];
  const pairs = (rows, field = 'name') => rows.map((r) => [r.id, r[field]]);
  const label = (title, content) =>
    '<label class="ec-field"><span>' + esc(title) + '</span>' + content + '</label>';
  const input = (key, name, value = '', extra = '') =>
    label(
      name,
      '<input name="' +
        key +
        '" value="' +
        esc(Array.isArray(value) ? value.join(' ～ ') : value) +
        '" ' +
        extra +
        '>'
    );
  const pick = (key, name, rows, value = '') => label(name, select(key, rows, value, name));
  const check = (key, name, checked, value = 'on') =>
    '<label class="ec-check"><input type="checkbox" name="' +
    key +
    '" value="' +
    esc(value) +
    '"' +
    (checked ? ' checked' : '') +
    '>' +
    esc(name) +
    '</label>';
  const duo = (a, b) => '<div class="ec-duo">' + a + b + '</div>';
  const note = (text) => '<p class="ec-note">' + esc(text) + '</p>';
  const details = (label, text, open = false) =>
    '<details class="ec-details"' +
    (open ? ' open' : '') +
    '><summary>' +
    esc(label) +
    '</summary>' +
    text +
    '</details>';
  const expression = (v, key, name, value, placeholder = '数字或公式') =>
    input(
      key,
      name,
      v.sc.readable(value ?? ''),
      'data-expression="1" autocomplete="off" spellcheck="false" placeholder="' + esc(placeholder) + '"'
    );
  const unit = (key, title, val = '') =>
    input(key, title, val, 'list="ec-unit-list" autocomplete="off" placeholder="如 点/秒"');
  const number = (key, title, value, extra = '') =>
    input(key, title, value, 'type="number" step="any" ' + extra);
  const precision = (key, title, value) =>
    input(key, title, value, 'type="number" min="0" max="10" placeholder="自动"');
  const controls = (v, k, html, caption) => {
    const names = [...E.builtins.keys(), ...v.d.ecUnits.map((a) => a.name), '点/秒', '金币/件'].filter(
      Boolean
    );
    return (
      '<form id="ec-form" data-kind="' +
      k +
      '" autocomplete="off">' +
      html +
      '<datalist id="ec-unit-list">' +
      names.map((u) => '<option value="' + esc(u) + '"></option>').join('') +
      '</datalist>' +
      '<div class="ec-error" role="alert"></div><div class="ec-actions ec-save"><button class="ec-btn ec-primary" type="submit">' +
      esc(caption || (v.edit ? '创建' : '保存修改')) +
      '</button>' +
      (k === 'ecRules' ? button('draft', '暂存草稿') : '') +
      button('cancel', '取消') +
      '</div></form>'
    );
  };
  function refOptions(v, search = '') {
    const q = search.trim().toLocaleLowerCase(),
      limit = v.sc.entries.size > 120 ? 50 : 120;
    let html = '<option value="">选择数值…</option>',
      n = 0;
    for (const a of v.sc.entries.values()) {
      if (q && !a.name.toLocaleLowerCase().includes(q) && !a.key.toLocaleLowerCase().includes(q)) continue;
      html +=
        '<option value="' +
        esc(a.key) +
        '">' +
        esc(a.name + ' · ' + (v.sc.names.get(a.name).length > 1 ? a.key : valueText(v, a.key))) +
        '</option>';
      if (++n >= limit) break;
    }
    for (const [key, name] of v.sc.symbols) {
      if (!/^(curve|query|subject):/.test(key) || (q && !name.toLocaleLowerCase().includes(q))) continue;
      html +=
        '<option value="' +
        esc(key) +
        '">' +
        esc(name) +
        (key.startsWith('curve:') ? ' · 采样' : key.startsWith('subject:') ? ' · 情境取值' : ' · 查表') +
        '</option>';
      n++;
    }
    return n ? html : '<option value="">没有匹配的引用</option>';
  }
  function references(v) {
    return (
      '<div class="ec-references">' +
      (v.sc.entries.size > 120
        ? '<input name="ecRefSearch" type="search" aria-label="查找数值引用" placeholder="按名称查找引用，显示前 50 项">'
        : '') +
      '<label><span>插入引用</span><select aria-label="插入引用" name="ecRef">' +
      refOptions(v) +
      '</select></label><output class="ec-live"></output></div>'
    );
  }
  function direct(v, def, key, val, title) {
    if (def.type === 'capsule') return pick(key, title, blank(pairs(v.s.items, 'title'), '选择胶囊'), val);
    if (def.type === 'boolean')
      return pick(
        key,
        title,
        [
          ['', '未填写'],
          ['true', '是'],
          ['false', '否']
        ],
        val === undefined ? '' : String(window.LD.scalarInput(val))
      );
    if (def.type === 'enum' && def.options?.length && key !== 'value')
      return pick(key, title, blank(def.options.map((x) => [x, x])), val);
    return input(
      key,
      title,
      val,
      'placeholder="' +
        esc(
          { percent: '85 表示 85%', probability: '0 到 1', range: '下限 ～ 上限', text: '填写文字' }[
            def.type
          ] || '直接填写'
        ) +
        '"'
    );
  }
  const defs = (v, r, asLocal = false) => {
    const def = asLocal ? v.sc.entries.get(v.edit.key).def : r;
    const type = def.type || 'number',
      isNumeric = E.numericTypes.has(type);
    const intro = asLocal
      ? ''
      : input('name', '名称', r.name, 'required') +
        duo(pick('role', '用途', E.roles, r.role || 'parameter'), pick('type', '类型', E.types, type)) +
        (type === 'enum' ? input('options', '可选值，用逗号隔开', (r.options || []).join('，')) : '') +
        (isNumeric && type !== 'percent'
          ? unit('unit', '单位', r.unit || (type === 'duration' ? '秒' : ''))
          : '');
    const raw = r.method || (r.formula !== undefined ? 'formula' : 'value');
    return (
      intro +
      pick(
        'method',
        '取值方式',
        [
          ['value', '直接填写'],
          ['formula', '公式计算']
        ],
        raw
      ) +
      (raw === 'formula'
        ? expression(v, 'formula', '公式', r.formula, '如 [潜水时间] * [基础耗氧]') + references(v)
        : direct(
            v,
            def,
            'value',
            r.value,
            asLocal ? '当前模型取值' : def.role === 'variable' ? '变量初值' : '默认值'
          )) +
      (asLocal || !isNumeric
        ? ''
        : details(
            '范围与精度',
            duo(expression(v, 'min', '下限', r.min, '不限'), expression(v, 'max', '上限', r.max, '不限')) +
              duo(
                number('suggestMin', '建议下限', r.suggestMin),
                number('suggestMax', '建议上限', r.suggestMax)
              ) +
              duo(
                number('step', '调整步长', r.step, 'min="0"'),
                precision('digits', '显示小数位', r.digits)
              ) +
              duo(
                pick('rounding', '计算取整', E.rounding, r.rounding || 'none'),
                precision('precision', '保留小数位', r.precision)
              )
          ))
    );
  };
  function attributeField(v, a, i) {
    const key = 'attr' + i,
      title = a.key || '未命名属性';
    if (a.type === 'capsule' && (!a.value || v.sc.m.items.has(a.value)))
      return direct(v, a, key, a.value, title);
    if (a.type === 'enum' && a.options?.includes(a.value)) return direct(v, a, key, a.value, title);
    if (/[\r\n]/.test(a.value))
      return label(title, '<textarea name="' + key + '" rows="3">\n' + esc(a.value) + '</textarea>');
    return input(key, title, a.value);
  }
  function itemFields(v, r) {
    const attrs = r.attrs || [];
    return (
      input('title', '胶囊名称', r.title, 'required') +
      (v.edit ? pick('groupId', '分组', blank(pairs(v.s.groups), '未分组'), r.groupId) : '') +
      attrs
        .map((a, i) => {
          const connected = v.d.ecBindings.filter((b) => b.capsuleId === r.id && b.key === a.key);
          return (
            '<div class="ec-attribute">' +
            attributeField(v, a, i) +
            (connected.length
              ? connected
                  .map((b) => button('pick', '查看关联', { id: b.id, k: 'ecBindings', cls: 'ec-link' }))
                  .join('')
              : button('promote', '关联定义', { id: i, cls: 'ec-link' })) +
            '</div>'
          );
        })
        .join('') +
      duo(input('extraKey', '新增属性名'), input('extraValue', '属性取值')) +
      note('胶囊名称和基础属性在工程中共享。已有文本会原样保留。')
    );
  }
  function bindingFields(v, r) {
    const item = v.sc.m.items.get(r.capsuleId),
      attrs = item?.attrs || [];
    const options = attrs.filter((a) => a.key?.trim()).map((a) => [a.key, a.key + ' · ' + a.value]);
    const instances = v.s.levelDesign.objects.filter(
      (o) => o.capsuleId === r.capsuleId && o.kind === 'instance'
    );
    const attr = attrs.find((a) => a.key === r.key);
    const guessed =
      attr?.type && E.types[attr.type]
        ? attr.type
        : attr?.value?.trim() && Number.isFinite(Number(attr.value))
          ? 'number'
          : 'text';
    const defs = v.d.ecDefinitions;
    const group = r.definitionId || '';
    return (
      pick('capsuleId', '胶囊', blank(pairs(v.s.items, 'title'), '选择胶囊'), r.capsuleId) +
      pick('key', '属性', blank(options, '选择现有属性'), r.key) +
      (!options.length ? note('先在胶囊上填写属性，再关联定义。') : '') +
      pick(
        'objectId',
        '取值对象',
        blank(
          instances.map((o) => [o.id, o.name || o.label || o.id]),
          '胶囊基础属性'
        ),
        r.objectId
      ) +
      pick('definitionId', '数值定义', blank(pairs(defs), '提升为新定义'), group) +
      (!group
        ? input('newName', '定义名称', r.newName || r.key) +
          duo(pick('newType', '类型', E.types, r.newType || guessed), unit('newUnit', '单位', r.newUnit))
        : '') +
      note('关联沿用现有取值。定义约束和值不相容时会显示原因。')
    );
  }
  function resourceFields(v, r) {
    const names = new Set(v.s.levelDesign.players.flatMap((p) => (p.resources || []).map((a) => a.key)));
    if (r.levelKey) names.add(r.levelKey);
    return (
      pick('capsuleId', '资源胶囊', blank(pairs(v.s.items, 'title'), '选择胶囊'), r.capsuleId) +
      unit('unit', '计量单位', r.unit) +
      check('integer', '只允许整数', r.integer) +
      (names.size
        ? pick(
            'levelKey',
            '关联关卡资源名',
            blank(
              [...names].map((s) => [s, s]),
              '不关联'
            ),
            r.levelKey
          ) + note('只记录对应关系，关卡初值和当前持有量分别保留。')
        : '')
    );
  }
  function stockFields(v, r) {
    const { sc, s, d } = v;
    const capsuleId = r.capsuleId || sc.m.ecResources.get(r.resourceId)?.capsuleId;
    const resource = d.ecResources.find((a) => a.capsuleId === capsuleId);
    return (
      input('name', '库存名称', r.name, 'required') +
      pick(
        'capsuleId',
        '计量的资源',
        blank(
          s.items.map((a) => [a.id, a.title]),
          '选用已有胶囊'
        ),
        capsuleId
      ) +
      (resource
        ? '<div class="ec-inline"><span>单位 · ' +
          esc(resource.unit) +
          (resource.integer ? '，整数' : '') +
          '</span>' +
          button('pick', '查看资源', { k: 'ecResources', id: resource.id, cls: 'ec-link' }) +
          '</div>'
        : (capsuleId ? '' : input('resourceTitle', '或新建资源胶囊', r.resourceTitle)) +
          unit('unit', '计量单位', r.unit || '点') +
          check('integer', '只允许整数', r.integer)) +
      duo(
        expression(v, 'initial', '初始持有量', r.initial),
        expression(v, 'capacity', '容量上限', r.capacity, '不限')
      ) +
      check('wallet', '设为结算钱包', r.wallet ?? sc.model.walletId === r.id) +
      details(
        '持有者、透支与估值',
        pick('ownerId', '持有者', blank(pairs(s.items, 'title'), '公共库存'), r.ownerId) +
          expression(v, 'minimum', '持有量下限', r.minimum, '0，负数允许透支') +
          expression(v, 'price', '单位估值', r.price, '按钱包单位计价') +
          pick('priceAt', '取价时机', E.enums.priceAt, r.priceAt || 'live') +
          note('库存估值只用于查看资产。需要收到金币时请添加交易。'),
        r.price !== undefined
      ) +
      references(v)
    );
  }
  function edgeTitle(s, edge) {
    const title = (id) =>
      s.items.find((a) => a.id === s.instances.find((n) => n.id === id)?.capsuleId)?.title || '未知';
    return title(edge.from) + ' → ' + title(edge.to) + (edge.label ? ' · ' + edge.label : '');
  }
  function ruleFields(v, r) {
    const { sc, s } = v,
      kind = r.kind,
      one = kind === 'transfer';
    const stocks = blank(pairs(sc.stocks), '选择库存');
    const quantities = (key, title) => {
      const list = r[key]?.length ? r[key] : [{}];
      return (
        '<div class="ec-leg"><div class="ec-head"><h4>' +
        title +
        '</h4>' +
        (!one ? tool('add-leg', 'add', '添加' + title, { id: key }) : '') +
        '</div>' +
        list
          .slice(0, one ? 1 : undefined)
          .map(
            (a, i) =>
              '<div class="ec-leg-row">' +
              duo(
                pick(key + 'Stock', '库存', stocks, a.stockId),
                key === 'outputs' && one
                  ? note('数量同转出端')
                  : expression(v, key + 'Amount', '数量', a.amount)
              ) +
              (i > 0 ? tool('drop-leg', 'minus', '移除' + title, { id: i, k: key }) : '') +
              '</div>'
          )
          .join('') +
        '</div>'
      );
    };
    const lossOrAssignment = kind === 'exit' || kind === 'assign' || !!E.specialFields[kind];
    const labels =
      kind === 'exit'
        ? details(
            '撤离失败时清空',
            sc.stocks.map((a) => check('lossIds', a.name, r.lossIds?.includes(a.id), a.id)).join(''),
            true
          )
        : kind === 'assign'
          ? pick(
              'variableId',
              '变量',
              blank(pairs(v.d.ecDefinitions.filter((a) => a.role === 'variable')), '选择变量'),
              r.variableId
            ) + expression(v, 'amount', '赋值', r.amount)
          : '';
    return (
      input('name', '操作名称', r.name, 'required') +
      duo(pick('kind', '操作类型', E.operations, kind), number('order', '顺序', r.order)) +
      check('enabled', '启用规则', r.enabled !== false) +
      (lossOrAssignment
        ? ''
        : (kind === 'produce' ? '' : quantities('inputs', one ? '转出' : '投入')) +
          (kind === 'consume' ? '' : quantities('outputs', one ? '转入' : '产出'))) +
      labels +
      E.opFields.ruleExtra(v, r) +
      (['consume', 'produce'].includes(kind)
        ? input('external', kind === 'consume' ? '外部去向' : '外部来源', r.external)
        : '') +
      references(v) +
      details(
        '触发条件与耗时',
        (kind !== 'exit' ? pick('when', '执行阶段', E.when, r.when || 'always') : '') +
          expression(
            v,
            'condition',
            kind === 'exit' ? '撤离成功条件' : '执行条件',
            r.condition,
            '布尔公式，可留空'
          ) +
          expression(v, 'duration', '持续时间', r.duration, '秒') +
          input('event', '防重复事件标识', r.event, 'placeholder="每局只执行一次，可留空"'),
        !!r.condition
      ) +
      (lossOrAssignment
        ? ''
        : details(
            '库存限制与结算',
            (kind === 'consume'
              ? pick(
                  'shortage',
                  '不足时',
                  blank(Object.entries(E.enums.shortage), '按库存或资源设置'),
                  r.shortage
                )
              : pick(
                  'overflow',
                  '容量溢出',
                  Object.entries(E.overflow).filter(
                    ([k]) => ['produce', 'transfer'].includes(kind) || !['partial', 'leave'].includes(k)
                  ),
                  r.overflow || 'reject'
                ) +
                (r.overflow === 'redirect' ? pick('overflowId', '备用库存', stocks, r.overflowId) : '') +
                (!one
                  ? duo(
                      pick('rounding', '产出取整', E.rounding, r.rounding || 'none'),
                      precision('digits', '结算小数位', r.digits)
                    )
                  : '')) + pick('onFailure', '失败后', E.enums.onFailure, r.onFailure || 'continue'),
            r.overflow === 'redirect'
          )) +
      (s.edges.length || r.edgeIds?.length
        ? details(
            '关联关系画布',
            s.edges.map((e) => check('edgeIds', edgeTitle(s, e), r.edgeIds?.includes(e.id), e.id)).join('') +
              note('仅作说明。关联多条关系仍执行一次。')
          )
        : '')
    );
  }
  function inspection(v, k, r) {
    const sc = v.sc;
    switch (k) {
      case 'items':
        return itemFields(v, r);
      case 'ecModels':
        return (
          input('name', '模型名称', r.name, 'required') +
          (v.edit
            ? ''
            : pick('walletId', '结算钱包', blank(pairs(sc.stocks), '不统计货币收支'), r.walletId)) +
          pick('outcome', '默认撤离结果', E.enums.outcome, r.outcome || 'success') +
          E.opFields.extendForm(v, k, r) +
          (v.s.levelDesign.levels.length || r.scaleLevelId
            ? pick(
                'scaleLevelId',
                '格与米的换算',
                blank(
                  v.s.levelDesign.levels.map((a) => [
                    a.id,
                    a.name + ' · 每格 ' + E.clean(a.grid * a.meters) + ' 米'
                  ]),
                  '不关联关卡比例'
                ),
                r.scaleLevelId
              )
            : '')
        );
      case 'ecDefinitions':
        return defs(v, r);
      case 'ecOverrides':
        return defs(v, r, true);
      case 'ecUnits':
        return (
          input('name', '单位名称', r.name, 'required') +
          unit('base', '换算为', r.base) +
          number('factor', '换算倍数', r.factor, 'min="0" placeholder="默认 1"') +
          note('例如 1 箱等于 12 件，换算为「件」，倍数填 12。基础单位留空表示独立计量。')
        );
      case 'ecBindings':
        return bindingFields(v, r);
      case 'ecResources':
        return resourceFields(v, r) + E.opFields.extendForm(v, k, r);
      case 'ecStocks':
        return stockFields(v, r) + E.opFields.extendForm(v, k, r);
      case 'ecRules':
        return ruleFields(v, r);
    }
    return '';
  }
  function current(v) {
    const { k, id } = v.edit || v.sel;
    return { k, r: v.pending || v.edit?.row || v.sc.m[k]?.get(id) };
  }
  function showValue(v, k, r) {
    const key = E.keyOf(k, r.id),
      a = v.values.get(key),
      def = v.sc.entries.get(key)?.def;
    if (!a) return '';
    const local = v.sc.overrides.get(key);
    const hasFormula = local?.formula ?? (local ? undefined : r.formula);
    let html =
      '<div class="ec-value"><div><span>' +
      esc(a.source || (a.error ? '未验证' : '当前值')) +
      '</span><b>' +
      esc(valueText(v, key)) +
      '</b></div>' +
      (a.error ? '<p class="ec-warn">' + esc(a.error) + '</p>' : '') +
      (hasFormula ? '<p class="ec-calc">' + esc(v.sc.readable(hasFormula)) + '</p>' : '') +
      '</div>';
    if (!v.sc.model || k === 'ecStocks') return html;
    html +=
      '<div class="ec-actions">' +
      button('override', local ? '修改模型覆盖' : '仅此模型覆盖', { id: key, icon: 'layers' }) +
      (local ? button('inherit', '恢复继承', { id: local.id }) : '') +
      '</div>';
    if (E.numericTypes.has(def.type || 'number') || def.type === 'boolean')
      html += details(
        '本次试算',
        direct(v, def, 'testValue', v.temporary.get(key) ?? a.value, '临时取值') +
          '<div class="ec-actions">' +
          button('test', '试算一次', { id: key, icon: 'play' }) +
          (v.temporary.has(key) ? button('untry', '清除临时值', { id: key }) : '') +
          '</div>',
        v.temporary.has(key)
      );
    return html;
  }
  function eventView(v, e) {
    if (!e) return '';
    if (!Number.isInteger(e.index)) return note(e.reason || '本次未触发');
    const sc = v.sc;
    const reads = (e.reads || [])
      .map((a) => {
        const info = sc.entries.get(a.key);
        return info
          ? choice(v, info.k, info.row, qty(a.value, a.unit), { title: a.name + ' · ' + a.source })
          : '';
      })
      .join('');
    const requests = (e.requested || [])
      .map((a) => {
        const n = sc.m.ecStocks.get(a.stockId);
        return (
          '<p class="ec-calc">' +
          esc(
            n.name +
              ' · ' +
              a.side +
              ' ' +
              sc.readable(a.expression) +
              ' = ' +
              qty(a.amount, a.unit) +
              (a.raw === a.amount ? '' : '，取整前 ' + fmt(a.raw))
          ) +
          '</p>'
        );
      })
      .join('');
    return (
      '<div class="ec-trace"><div class="ec-inline"><b>试算第 ' +
      e.index +
      ' 步 · ' +
      status[e.status] +
      '</b>' +
      button('go-step', '查看这一步', { id: e.index, cls: 'ec-link' }) +
      '</div>' +
      (e.reason ? '<p class="' + (failed(e) ? 'ec-warn' : 'ec-note') + '">' + esc(e.reason) + '</p>' : '') +
      stockChanges(v, e) +
      E.opFields.eventDetail(v, e) +
      (e.assets != null && e.estimated != null
        ? '<div class="ec-change">持有估值 <b>' +
          esc(qty(e.assets, v.run.unit)) +
          '</b></div>' +
          '<div class="ec-change">按估值净收益 <b>' +
          esc(qty(e.estimated, v.run.unit)) +
          '</b></div>'
        : '') +
      (e.valuationError ? '<p class="ec-warn">' + esc(e.valuationError) + '</p>' : '') +
      (e.variable ? note(fmt(e.variable.value)) : '') +
      (requests || reads ? details('计算依据', requests + reads, !!e.reason && failed(e)) : '') +
      '</div>'
    );
  }
  function usage(v, k, r) {
    if (k === 'ecModels') return '';
    v.back ??= E.reverse(v.d);
    const all = E.dependents(v.d, k, r.id, false, v.back).filter(([kind]) => kind !== 'ecNodes');
    const uses = E.refs(k, r, v.d).filter(([to, id]) => to !== 'ecModels' && v.sc.m[to]?.has(id));
    const refs = (rows) =>
      rows
        .map(([to, row]) => {
          if (to === 'ecOverrides') {
            const local = v.sc.m.ecModels.get(row.modelId);
            return choice(v, 'ecModels', local, '模型覆盖');
          }
          return choice(v, to, row, E.labels[to] || '胶囊');
        })
        .join('');
    return (
      (uses.length
        ? details('取值与来源 · ' + uses.length, refs(uses.map(([a, id]) => [a, v.sc.m[a].get(id)])))
        : '') +
      (all.length
        ? details(
            '使用位置 · ' + all.length,
            refs(all.slice(0, 80)) + (all.length > 80 ? note('显示前 80 个位置。') : ''),
            k === 'ecStocks'
          )
        : '')
    );
  }
  function objectActions(v, k, r) {
    const isStock = k === 'ecStocks',
      isRule = k === 'ecRules';
    if (isStock || isRule) {
      const nodes = v.d.ecNodes.filter((n) => (isStock ? n.stockId === r.id : n.ruleId === r.id));
      return (
        '<div class="ec-actions">' +
        (isStock
          ? button('connect', '连接库存', { icon: 'link', id: r.id })
          : button('flow', '在图上查看', { icon: 'flow', id: r.id })) +
        (nodes.length ? button('locate-node', nodes.length + ' 处展示', { icon: 'focus' }) : '') +
        button('repeat', nodes.length ? '复制展示' : '放到图上', { icon: 'copy' }) +
        (nodes.length ? button('unplace', '移除展示', { icon: 'off' }) : '') +
        button('independent', '复制为独立' + (isStock ? '库存' : '规则'), { icon: 'copy' }) +
        '</div>'
      );
    }
    if (k === 'items') {
      const resource = v.d.ecResources.find((a) => a.capsuleId === r.id);
      return (
        '<div class="ec-actions">' +
        button('stock', '创建库存', { id: r.id, icon: 'stock' }) +
        (resource
          ? button('pick', '资源设置', { id: resource.id, k: 'ecResources' })
          : button('make-resource', '设为资源', { id: r.id })) +
        button('locate-item', '在胶囊库定位', { id: r.id, icon: 'focus' }) +
        '</div>'
      );
    }
    if (k === 'ecModels')
      return (
        '<div class="ec-actions">' +
        button('copy-model', '复制模型', { icon: 'copy' }) +
        button('new', '新建库存', { icon: 'add', k: 'ecStocks' }) +
        button('new', '添加操作', { icon: 'add', k: 'ecRules' }) +
        '</div>'
      );
    if (k === 'ecResources') return button('stock', '创建库存', { id: r.capsuleId, icon: 'stock' });
    if (k === 'ecDefinitions')
      return (
        '<div class="ec-actions">' +
        button('bind', '关联胶囊属性', { id: r.id, icon: 'link' }) +
        button('dependency', '计算依赖', { id: r.id, k, icon: 'flow' }) +
        '</div>'
      );
    return '';
  }
  function modelStatus(v) {
    const { run, sc } = v;
    if (!run) return '';
    const end = run.last;
    return (
      '<div class="ec-trace"><div class="ec-inline"><strong>单局试算</strong><span>' +
      sc.stocks.length +
      ' 处库存 · ' +
      sc.rules.length +
      ' 条规则</span></div>' +
      (end.net === undefined
        ? ''
        : [
            ['总收入', end.income],
            ['总支出', end.expense],
            ['净收益', end.net],
            ['钱包余额', end.wallet]
          ]
            .map(
              ([name, val]) =>
                '<div class="ec-change">' + name + '<b>' + esc(qty(val, run.unit)) + '</b></div>'
            )
            .join('')) +
      (run.issues.length
        ? run.issues
            .slice(0, 12)
            .map((a) => button('pick', a.reason, { k: a.kind, id: a.id, cls: 'ec-warn ec-link' }))
            .join('')
        : '') +
      '</div>'
    );
  }
  function inspector(v) {
    const close = tool('dismiss', 'close', '收起属性', { cls: 'ec-icon ec-mobile' });
    if (!v.sel && !v.edit)
      return (
        '<div class="ec-head"><h3>属性</h3>' +
        close +
        '</div>' +
        note('选择一项数值、胶囊或模型对象，查看取值与引用。') +
        button('new', '新建数值', { k: 'ecDefinitions', icon: 'formula' })
      );
    const { k, r } = current(v);
    if (!r) return '';
    const name = E.labels[k] || '胶囊';
    const title = v.edit ? (k === 'ecOverrides' ? '仅在此模型覆盖' : '新建' + name) : E.display(v.sc.m, k, r);
    const summary = v.edit
      ? ''
      : k === 'ecRules'
        ? eventView(v, v.run?.events[v.idx]?.id === r.id ? v.run.events[v.idx] : v.eventById.get(r.id))
        : k === 'ecModels'
          ? modelStatus(v)
          : showValue(v, k, r);
    return (
      '<div class="ec-head"><h3>' +
      esc(v.edit ? '编辑' : name) +
      '</h3>' +
      close +
      '</div><div class="ec-inspect">' +
      '<h2>' +
      esc(title) +
      '</h2>' +
      summary +
      (v.edit ? '' : objectActions(v, k, r) + (E.opActions?.(v, k, r) || '')) +
      (k === 'ecOverrides' ? note(v.sc.model.name + ' · ' + v.sc.entry(v.edit.key).name) : '') +
      controls(v, k, inspection(v, k, r), k === 'ecOverrides' ? '应用到此模型' : '') +
      (v.edit
        ? ''
        : usage(v, k, r) +
          (k !== 'items' ? button('remove', '删除' + name, { cls: 'ec-danger', icon: 'remove' }) : '')) +
      '</div>'
    );
  }
  // Keep the form outside project history until the complete edit has been checked.
  function collect(v, form) {
    const { k, r } = current(v);
    const f = new FormData(form),
      raw = { ...r, ...Object.fromEntries(f.entries()) };
    for (const field of ['integer', 'wallet', 'enabled'])
      if (form.elements.namedItem(field)) raw[field] = f.has(field);
    const many = (key) => {
      if (form.elements.namedItem(key)) raw[key] = f.getAll(key);
    };
    if (k === 'items')
      raw.attrs = (r.attrs || []).map((a, i) => {
        const field = form.elements.namedItem('attr' + i);
        // Textarea line breaks are normalised by the browser. Preserve unchanged source bytes.
        if (field.value === field.defaultValue) return { ...a };
        return { ...a, value: field.value };
      });
    if (k === 'ecRules') {
      for (const side of ['inputs', 'outputs']) {
        const amounts = f.getAll(side + 'Amount');
        if (f.has(side + 'Stock'))
          raw[side] = f
            .getAll(side + 'Stock')
            .map((stockId, i) => ({ stockId, amount: amounts[i] ?? raw.inputs?.[0]?.amount ?? '' }));
      }
      many('lossIds');
      many('edgeIds');
    }
    return raw;
  }
  function update(v, form, changed, slot) {
    const r = collect(v, form);
    if (changed === 'add-leg') (r[slot.k] ??= []).push({});
    if (changed === 'drop-leg') r[slot.k].splice(+slot.id, 1);
    if (changed === 'capsuleId') {
      delete r.key;
      delete r.objectId;
      delete r.newName;
    }
    if (changed === 'key') {
      delete r.newName;
      delete r.newType;
    }
    if (changed === 'kind') {
      if (r.kind === 'transfer') {
        r.inputs = r.inputs?.slice(0, 1);
        r.outputs = r.outputs?.slice(0, 1);
      }
      r.overflow = 'reject';
      r.shortage = 'reject';
    }
    if (changed === 'options')
      r.options = r.options
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean);
    if (typeof r.options === 'string') r.options = r.options.split(/[,，]/);
    v.pending = r;
    const opened = [...form.querySelectorAll('details[open]>summary')].map((a) => a.textContent);
    const { k } = current(v);
    form.innerHTML = controls(v, k, inspection(v, k, r), k === 'ecOverrides' ? '应用到此模型' : '').replace(
      /^<form[^>]*>|<\/form>$/g,
      ''
    );
    for (const el of form.querySelectorAll('details'))
      if (opened.includes(el.querySelector('summary').textContent)) el.open = true;
    form.elements.namedItem(changed)?.focus();
    v.expression = null;
  }
  const uid = () => window.WorkspaceIO.uid();
  function store(v, form, draft = false) {
    const { k } = current(v),
      r = collect(v, form),
      { sc } = v;
    const initial = sc.m[k]?.get(r.id);
    const row = { id: r.id || uid() };
    if (initial) Object.assign(row, structuredClone(initial));
    const text = (...keys) => {
      for (const key of keys) {
        if (r[key] !== undefined && String(r[key]).trim()) row[key] = String(r[key]).trim();
        else delete row[key];
      }
    };
    const numbers = (...keys) => {
      for (const key of keys) {
        if (r[key] !== undefined && r[key] !== '') row[key] = Number(r[key]);
        else delete row[key];
      }
    };
    function expr(value) {
      if (typeof value !== 'string') return value;
      if (draft) {
        try {
          return sc.bind(value);
        } catch {
          return value;
        }
      }
      return sc.bind(value);
    }
    const formulas = (...keys) => {
      for (const key of keys) {
        if (r[key] !== undefined && String(r[key]).trim()) row[key] = expr(r[key]);
        else delete row[key];
      }
    };
    function directValue(def) {
      delete row.formula;
      delete row.value;
      if (r.method === 'formula') {
        const bound = expr(r.formula || '');
        E.check(
          k === 'ecOverrides' || !String(bound).includes('[stock:'),
          '库存属于具体模型。先保存定义，再用「仅此模型覆盖」填写库存公式。'
        );
        row.formula = bound;
      } else if (r.value !== undefined && (r.value !== '' || def.type === 'text')) {
        try {
          row.value = E.inputValue(def, r.value, sc.m);
        } catch {
          row.value = r.value;
        }
      }
    }
    if (E.schema[k]?.fields.includes('name')) text('name');
    if (E.schema[k]?.refs?.modelId) row.modelId = sc.model.id;
    if (k === 'ecModels') text('walletId', 'outcome', 'scaleLevelId');
    if (k === 'ecDefinitions') {
      text('role', 'type');
      if (E.numericTypes.has(row.type)) {
        text('unit', 'rounding');
        formulas('min', 'max');
        numbers('step', 'digits', 'precision', 'suggestMin', 'suggestMax');
        if (row.type === 'percent') row.unit = '%';
      } else
        for (const key of [
          'unit',
          'min',
          'max',
          'suggestMin',
          'suggestMax',
          'step',
          'digits',
          'precision',
          'rounding'
        ])
          delete row[key];
      if (row.type === 'enum')
        row.options = String(r.options || '')
          .split(/[,，]/)
          .map((a) => a.trim())
          .filter(Boolean);
      else delete row.options;
      directValue(row);
    }
    if (k === 'ecOverrides') {
      const entry = sc.entry(v.edit.key);
      row[entry.k === 'ecBindings' ? 'bindingId' : 'definitionId'] = entry.row.id;
      directValue(entry.def);
      E.check(row.value !== undefined || row.formula !== undefined, '请填写覆盖值');
    }
    if (k === 'ecUnits') {
      text('base');
      numbers('factor');
      E.check(!E.builtins.has(row.name), '内置单位不能重复定义');
    }
    if (k === 'items') {
      text('title');
      E.check(row.title, '请填写胶囊名称');
      if (!initial) Object.assign(row, { groupId: r.groupId || null, summary: '', notes: '', tags: [] });
      row.attrs = r.attrs;
      if (r.extraKey?.trim()) {
        const key = r.extraKey.trim();
        E.check(!r.attrs.some((a) => a.key === key), '胶囊已有同名属性');
        row.attrs.push({ key, value: r.extraValue || '' });
      } else E.check(!r.extraValue, '请为新增属性填写名称');
    }
    if (k === 'ecResources') {
      text('unit', 'levelKey', 'capsuleId');
      row.integer = !!r.integer;
      if (initial && initial.capsuleId !== row.capsuleId)
        E.check(!v.d.ecStocks.some((a) => a.resourceId === row.id), '该资源仍用于库存，请新建另一种资源');
    }
    if (k === 'ecBindings') text('capsuleId', 'definitionId', 'objectId', 'key');
    if (k === 'ecStocks') {
      text('ownerId', 'priceAt');
      row.initial = expr(r.initial ?? '');
      formulas('minimum', 'capacity', 'price');
      if (row.price === undefined) delete row.priceAt;
    }
    if (k === 'ecRules') {
      for (const key of E.schema[k].optional) delete row[key];
      text('kind', 'event');
      formulas('condition', 'duration');
      numbers('order');
      row.enabled = r.enabled !== false;
      if (draft) row.draft = true;
      if (row.kind !== 'exit') text('when');
      if (row.kind === 'exit') row.lossIds = r.lossIds || [];
      else if (E.specialFields[row.kind]) text('onFailure');
      else if (row.kind === 'assign') {
        text('variableId');
        formulas('amount');
      } else {
        text('onFailure');
        for (const side of ['inputs', 'outputs']) {
          if ((side === 'inputs' && row.kind === 'produce') || (side === 'outputs' && row.kind === 'consume'))
            continue;
          row[side] = (r[side] || [])
            .filter((a) => !draft || a.stockId)
            .map((a) => ({ stockId: a.stockId, amount: expr(a.amount ?? '') }));
        }
        if (row.kind === 'transfer' && row.outputs?.length && row.inputs?.length)
          row.outputs[0].amount = row.inputs[0].amount;
        if (['consume', 'produce'].includes(row.kind)) text('external');
        if (row.kind === 'consume') text('shortage');
        else {
          text('overflow');
          if (row.overflow === 'redirect') text('overflowId');
          if (row.kind !== 'transfer') {
            text('rounding');
            numbers('digits');
          }
        }
      }
      if (r.edgeIds?.length) row.edgeIds = r.edgeIds;
    }
    if (['ecStocks', 'ecResources', 'ecModels', 'ecRules'].includes(k))
      E.opFields.saveFields(v, form, row, k, expr);
    const hasLocal = k === 'ecOverrides';
    const selection = hasLocal
      ? { k: v.sel.k, id: v.sel.id }
      : { k, id: row.id, nodeId: initial ? v.sel?.nodeId : undefined };
    const where = v.edit?.point;
    v.save(
      (s, d) => {
        if (k === 'ecUnits' && initial && initial.name !== row.name) {
          for (const a of [
            ...d.ecUnits,
            ...d.ecDefinitions,
            ...d.ecResources,
            ...d.ecColumns,
            ...d.ecCurves
          ]) {
            for (const key of ['base', 'unit', 'inputUnit'])
              if (a[key])
                a[key] = a[key]
                  .split(/([*/·])/)
                  .map((t) => (t.trim() === initial.name ? row.name : t))
                  .join('');
          }
        }
        if (k === 'ecBindings' && !row.definitionId) {
          E.check(r.newName?.trim(), '请为新定义命名');
          row.definitionId = uid();
          const attr = sc.m.items.get(row.capsuleId)?.attrs.find((a) => a.key === row.key);
          d.ecDefinitions.push({
            id: row.definitionId,
            name: r.newName.trim(),
            type: r.newType,
            role: 'attribute',
            unit: r.newUnit.trim(),
            ...(r.newType === 'enum' && attr?.options ? { options: [...attr.options] } : {})
          });
        }
        if (k === 'ecStocks') {
          let capsuleId = r.capsuleId;
          if (!capsuleId) {
            E.check(r.resourceTitle?.trim(), '请选择已有胶囊或填写新胶囊名称');
            capsuleId = uid();
            s.items.push({
              id: capsuleId,
              title: r.resourceTitle.trim(),
              groupId: null,
              summary: '',
              notes: '',
              attrs: [],
              tags: []
            });
          }
          let resource = d.ecResources.find((a) => a.capsuleId === capsuleId);
          if (!resource) {
            E.check(r.unit?.trim(), '请填写计量单位');
            resource = { id: uid(), capsuleId, unit: r.unit.trim(), integer: !!r.integer };
            d.ecResources.push(resource);
          }
          row.resourceId = resource.id;
          const model = d.ecModels.find((m) => m.id === row.modelId);
          if (r.wallet) model.walletId = row.id;
          else if (model.walletId === row.id) delete model.walletId;
        }
        const list = k === 'items' ? s.items : d[k];
        if (initial) list[list.findIndex((a) => a.id === row.id)] = row;
        else list.push(row);
        if (!initial && ['ecStocks', 'ecRules'].includes(k)) selection.nodeId = v.place(d, k, row.id, where);
      },
      selection,
      { message: draft ? '已暂存草稿，尚未参与计算' : undefined }
    );
  }
  function formulaFeedback(v, input, form) {
    const output = form.querySelector('.ec-live');
    if (!output) return;
    const text = input.value.trim();
    output.textContent = '';
    if (!text) return;
    try {
      const c = E.context(v.sc, v.frame.balances, v.frame.variables, v.temporary);
      const raw = v.sc.bind(text);
      const parsed = c.formula(String(raw));
      let unit = '';
      const { k, r } = current(v);
      if (k === 'ecDefinitions') unit = E.unitName(collect(v, form));
      if (k === 'ecOverrides') unit = v.sc.entry(v.edit.key).unit;
      if (k === 'ecStocks')
        unit =
          input.name === 'price'
            ? v.run.unit + '/' + (v.sc.m.ecResources.get(r.resourceId)?.unit || '')
            : v.sc.m.ecResources.get(r.resourceId)?.unit;
      if (['duration', 'period', 'moment', 'cooldown'].includes(input.name)) unit = '秒';
      if (['weight', 'volume'].includes(input.name)) {
        const u = v.sc.m.ecResources.get(r.resourceId)?.unit || r.unit;
        unit = u ? (input.name === 'weight' ? '千克/' : '升/') + u : '';
      }
      if (input.name === 'resetIf') unit = '';
      if (input.name.endsWith('Amount')) {
        const stock = v.sc.m.ecStocks.get(input.closest('.ec-leg-row').querySelector('select').value);
        if (stock)
          unit = v.sc.stockUnit(stock) + (form.elements.trigger?.value === 'continuous' ? '/秒' : '');
      }
      const result = unit ? c.number(raw, unit) : parsed.v;
      output.className = 'ec-live ec-good';
      output.textContent = '当前计算值 · ' + qty(result, unit);
    } catch (e) {
      output.className = 'ec-live ec-warn';
      output.textContent = e.message;
    }
  }
  const tips = {
    sample: '[曲线], 输入',
    lookup: '[查表规则], 输入, 可选第二键',
    at: '[列], [行]',
    clamp: '数值, 下限, 上限',
    if: '条件, 成立时的值, 否则的值',
    pow: '底数, 指数',
    log: '数值, 可选底数',
    min: '数值1, 数值2, …',
    max: '数值1, 数值2, …',
    avg: '数值1, 数值2, …',
    sum: '数值1, 数值2, …'
  };
  function closeSuggestions(v) {
    if (!v.suggest) return;
    v.suggest.input.removeAttribute('aria-activedescendant');
    v.suggest.input.removeAttribute('aria-controls');
    v.suggest.list.remove();
    v.suggest = null;
  }
  function complete(v, input) {
    closeSuggestions(v);
    const pos = input.selectionStart,
      source = input.value.slice(0, pos);
    const tail = source.match(/(?:\[([^\[\]\r\n]*)|([\p{L}_][\p{L}\p{N}_]*))$/u);
    if (!tail || input.selectionEnd !== pos) return;
    const query = (tail[1] ?? tail[2]).toLocaleLowerCase();
    const items = [];
    if (tail[1] === undefined)
      for (const [name, hint] of Object.entries(E.fns)) {
        if (!name.startsWith(query) && !hint.startsWith(query)) continue;
        items.push({ text: name + '()', name: hint + ' · ' + name, detail: tips[name] || '数值', fn: true });
      }
    for (const a of v.sc.entries.values()) {
      if (items.length >= 7) break;
      if (!a.name.toLocaleLowerCase().includes(query) && !a.key.toLowerCase().includes(query)) continue;
      items.push({
        name: a.name,
        text: v.sc.readable('[' + a.key + ']'),
        detail: v.sc.names.get(a.name).length > 1 ? a.key : valueText(v, a.key)
      });
    }
    for (const [key, name] of v.sc.symbols) {
      if (items.length >= 7) break;
      if (!name.toLocaleLowerCase().includes(query) && !key.toLowerCase().includes(query)) continue;
      items.push({
        name,
        text: v.sc.readable('[' + key + ']'),
        detail: key.startsWith('curve:')
          ? '曲线采样'
          : key.startsWith('query:')
            ? '查表'
            : key.startsWith('subject:')
              ? '情境取值'
              : '列引用'
      });
    }
    if (!items.length) return;
    const list = document.createElement('div');
    list.className = 'ec-hints';
    list.id = 'ec-hints';
    list.setAttribute('role', 'listbox');
    list.innerHTML = items
      .map(
        (a, i) =>
          '<button type="button" role="option" aria-selected="false" id="ec-hint-' +
          i +
          '" data-ec="suggest" data-id="' +
          i +
          '"><span>' +
          esc(a.name) +
          '</span><small>' +
          esc(a.detail) +
          '</small></button>'
      )
      .join('');
    list.onpointerdown = (e) => e.preventDefault();
    input.setAttribute('aria-controls', list.id);
    input.parentElement.after(list);
    v.suggest = { items, input, start: pos - tail[0].length, end: pos, index: -1, list };
  }
  function insert(v, index) {
    if (!v.suggest) return;
    const { input, items, start, end } = v.suggest,
      a = items[index];
    closeSuggestions(v);
    input.setRangeText(a.text, start, end, 'end');
    input.focus();
    if (a.fn) input.setSelectionRange(input.selectionStart - 1, input.selectionStart - 1);
    formulaFeedback(v, input, input.closest('form'));
    v.dirty = true;
  }
  function keydown(v, e) {
    const hint = v.suggest;
    if (!hint || hint.input !== e.target) return false;
    switch (e.key) {
      case 'Escape':
        closeSuggestions(v);
        break;
      case 'Enter':
        if (hint.index === -1) return false;
        insert(v, hint.index);
        break;
      case 'ArrowDown':
      case 'ArrowUp': {
        const n = hint.items.length;
        hint.index =
          hint.index < 0
            ? e.key === 'ArrowDown'
              ? 0
              : n - 1
            : (hint.index + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
        [...hint.list.children].forEach((el, i) => el.setAttribute('aria-selected', i === hint.index));
        const active = hint.list.children[hint.index];
        active.scrollIntoView({ block: 'nearest' });
        hint.input.setAttribute('aria-activedescendant', active.id);
        break;
      }
      default:
        return false;
    }
    e.preventDefault();
    e.stopPropagation();
    return true;
  }
  E.forms = {
    inspector,
    eventView,
    input,
    pick,
    number,
    check,
    note,
    details,
    label,
    duo,
    pairs,
    blank,
    direct,
    current,
    collect,
    update,
    store,
    formulaFeedback,
    refOptions,
    closeSuggestions,
    complete,
    insert,
    keydown
  };
})();
