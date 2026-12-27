'use strict';
(() => {
  const U = window.UID,
    {
      B,
      part,
      find,
      names,
      selector,
      uiNote: note,
      readingRow: value,
      line,
      grid,
      checkBox,
      button,
      decide,
      look,
      readLook
    } = U;
  const { esc, field, number, choice } = K;
  function sourceList(s, n) {
    const a = s.economy,
      rows = [];
    const add = (name, ref) => rows.push({ name, ref });
    const title = (id) => find(s.items, id)?.title || '缺少胶囊';
    const model = (id) => find(a.ecModels, id)?.name || '未指定模型';
    add('图层示例', { kind: 'sample' });
    add('手填', { kind: 'literal' });
    if (n.capsuleId) {
      add('关联胶囊名称', { kind: 'title' });
      add('关联胶囊的输入提示', { kind: 'input' });
    }
    for (const st of a.ecStocks) {
      const label = model(st.modelId) + ' / ' + st.name;
      const v = {
        modelId: st.modelId,
        stockId: st.id,
        capsuleId: find(a.ecResources, st.resourceId)?.capsuleId
      };
      add('持有量 · ' + label, { kind: 'stock', ...v });
      add('容量 · ' + label, { kind: 'capacity', ...v });
    }
    for (const resource of a.ecResources) {
      for (const subject of ['player', 'equipment']) {
        const label = (subject === 'player' ? '当前玩家' : '当前装备') + ' / ' + title(resource.capsuleId);
        add('持有量 · ' + label, { kind: 'stock', capsuleId: resource.capsuleId, subject });
        add('容量 · ' + label, { kind: 'capacity', capsuleId: resource.capsuleId, subject });
      }
    }
    for (const model of a.ecModels.length ? a.ecModels : [{ name: '通用' }]) {
      for (const v of a.ecDefinitions)
        add((v.formula ? '计算结果' : '数值定义') + ' · ' + model.name + ' / ' + v.name, {
          kind: 'definition',
          definitionId: v.id,
          ...(model.id ? { modelId: model.id } : {})
        });
      for (const v of a.ecBindings)
        add('数值属性 · ' + model.name + ' / ' + title(v.capsuleId) + ' / ' + v.key, {
          kind: 'binding',
          bindingId: v.id,
          ...(model.id ? { modelId: model.id } : {})
        });
    }
    const keys = new Set();
    for (const v of s.items) {
      for (const attr of v.attrs || []) {
        keys.add(attr.key);
        add('属性 · ' + v.title + ' / ' + attr.key, { kind: 'attribute', capsuleId: v.id, key: attr.key });
      }
      if (K.role(s, v)) add('输入位 · ' + v.title, { kind: 'input', capsuleId: v.id });
    }
    for (const key of keys)
      for (const subject of ['player', 'equipment'])
        add((subject === 'player' ? '当前玩家' : '当前装备') + ' / ' + key, {
          kind: 'attribute',
          subject,
          key
        });
    for (const o of s.levelDesign.objects) {
      const item = find(s.items, o.capsuleId);
      for (const attr of item?.attrs || [])
        add('关卡实例 · ' + (o.name || item.title) + ' / ' + attr.key, {
          kind: 'attribute',
          capsuleId: o.capsuleId,
          objectId: o.id,
          key: attr.key
        });
    }
    const used = new Set();
    for (const entry of rows) {
      const key = entry.name;
      if (used.has(key))
        entry.name +=
          ' · ' + (entry.ref.stockId || entry.ref.objectId || entry.ref.capsuleId || rows.indexOf(entry));
      used.add(key);
    }
    return rows;
  }
  function sourcesForm(display, rows) {
    const signature = (ref) =>
      JSON.stringify(Object.entries(U.strip(ref, ['value'])).sort(([a], [b]) => a.localeCompare(b)));
    const opts = Object.entries(U.channels).map(([k, label]) => {
      const ref = display.sources[k];
      let index = ref ? rows.findIndex((row) => signature(row.ref) === signature(ref)) : -1;
      if (ref && index < 0) {
        index = rows.length;
        rows.push({ name: '原来源 · 待核对', ref });
      }
      return `<div class="ui-data-row" data-channel="${k}">${choice(k + '-source', label, [['', '不使用'], ...rows.map((r, i) => [String(i), r.name])], index < 0 ? '' : String(index))}<div ${ref?.kind === 'literal' ? '' : 'hidden'}>${field(k + '-value', '预览值', ref?.value)}</div></div>`;
    });
    return (
      opts.slice(0, 2).join('') +
      '<details ' +
      (Object.keys(display.sources).some((k) => !['current', 'max'].includes(k)) ? 'open' : '') +
      '><summary>时间、阈值、输入提示和文字</summary>' +
      opts.slice(2).join('') +
      '</details>'
    );
  }
  function formatForm(f) {
    return (
      grid(
        choice('channel', '显示哪一项', Object.entries(U.channels), f.channel || 'current'),
        choice('kind', '数值格式', Object.entries(U.formats), f.kind || 'number'),
        field('unit', '单位', f.unit),
        choice(
          'round',
          '取整',
          [
            ['near', '四舍五入'],
            ['down', '向下'],
            ['up', '向上']
          ],
          f.round || 'near'
        ),
        number('precision', '小数位', f.precision || 0, 0, 1),
        number('segments', '分段数', f.segments || 8, 1, 1)
      ) +
      '<details><summary>数值变化</summary>' +
      grid(
        number('smooth', '平滑过渡，秒', f.smooth || 0, 0),
        number('delay', '进度延迟，秒', f.delay || 0, 0),
        checkBox('showDelta', '显示增减量', f.showDelta)
      ) +
      '</details>'
    );
  }
  function conditionHTML(prefix, index, t = {}) {
    const key = prefix + '-' + index + '-';
    const refs = [
      ['', '手填'],
      ['threshold', '告警阈值'],
      ['max', '最大值'],
      ['current', '当前值'],
      ['time', '剩余时间']
    ];
    return (
      '<div class="ui-data-row ui-condition" data-index="' +
      index +
      '">' +
      choice(key + 'key', '条件', Object.entries(U.conditions), t.key || 'percent') +
      choice(key + 'op', '判断', Object.entries(U.comparisons), t.op || (t.key === 'flag' ? 'is' : 'lt')) +
      choice(key + 'compare', '比较值', refs, t.compare || '') +
      field(key + 'value', '值', t.value ?? 15) +
      '<button class="text-btn" type="button" data-remove-condition>移除</button></div>'
    );
  }
  function conditionGroup(prefix, name, rows) {
    return (
      '<section data-conditions="' +
      prefix +
      '"><div class="ui-head"><b>' +
      esc(name) +
      '</b><button type="button" class="text-btn" data-add-condition>＋ 条件</button></div>' +
      rows.map((t, i) => conditionHTML(prefix, i, t)).join('') +
      '</section>'
    );
  }
  function wireConditions(f) {
    let serial = f.querySelectorAll('.ui-condition').length;
    f.addEventListener('click', (e) => {
      if (e.target.closest('[data-add-condition]')) {
        const box = e.target.closest('[data-conditions]');
        box.insertAdjacentHTML('beforeend', conditionHTML(box.dataset.conditions, serial++));
      }
      if (e.target.closest('[data-remove-condition]')) e.target.closest('.ui-condition').remove();
    });
    f.addEventListener('change', (e) => {
      if (!e.target.name.endsWith('-key')) return;
      const key = e.target.name.slice(0, -3);
      if (['flag', 'event', 'missing'].includes(e.target.value)) {
        f.elements[key + 'op'].value = 'is';
        f.elements[key + 'value'].value = { flag: '悬停', event: '获得道具', missing: '是' }[e.target.value];
      }
    });
  }
  function readConditions(f, prefix, d) {
    return Array.from(f.querySelectorAll('[data-conditions="' + prefix + '"] .ui-condition'), (el) => {
      const k = prefix + '-' + el.dataset.index + '-',
        key = d[k + 'key'],
        compare = d[k + 'compare'],
        op = d[k + 'op'];
      const text = ['flag', 'event', 'missing'].includes(key),
        v = d[k + 'value'];
      if (text) U.check(['is', 'not'].includes(op) && !compare, '状态与事件请用手填值判断相等或不等');
      U.check(compare || (v.trim() && (text || Number.isFinite(+v))), '请填写条件值');
      return { key, op, ...(compare ? { compare } : { value: text ? v : +v }) };
    });
  }
  Object.assign(U, { sourceList, conditionGroup, wireConditions, readConditions });
  U.editors.push((E) => {
    const { s, main, row, commit, host } = E;
    const current = () => find(E.c.design.uiDisplays, row()?.a.displayId);
    const usage = (id) =>
      U.uses(E.c.state, (n) => n.displayId === id).length +
      E.c.design.uiLayouts.filter((r) => r.values.displayId === id).length;
    E.extend('data', ({ n, a }) => {
      const item = current(),
        result = a.display;
      return part(
        '数据与状态',
        (E.c.design.uiDisplays.length
          ? selector(
              'display',
              '显示数据',
              [['', '图层示例'], ...names(E.c.design.uiDisplays)],
              item?.id || ''
            )
          : '') +
          (result ? value('当前显示', result.text) + result.errors.map(note).join('') : '') +
          B('displayEdit', 'rhythm', item ? '编辑来源' : '指定来源') +
          (item
            ? B('view', 'eye', '试改值', 'preview') +
              (item.states || [])
                .map((r) => B('editState', 'sliders', r.name, r.id, r.name, a.activeIds?.includes(r.id)))
                .join('') +
              B('addState', 'plus', '添加状态')
            : '')
      );
    });
    function displayEdit() {
      if (!E.canEdit(main(), ['displayId'])) return;
      const { a, n } = row(),
        record = current(),
        sample = (a.sample || '').split('/');
      const seed = {
        name: (a.label || a.type) + '取值',
        sources: { current: { kind: 'sample' }, ...(sample.length === 2 ? { max: { kind: 'sample' } } : {}) },
        format: { kind: sample.length === 2 ? 'fraction' : 'number' }
      };
      const before = record || seed,
        rows = sourceList(E.c.state, n),
        hits = record ? usage(record.id) : 0;
      const body =
        field('name', '数据名称', before.name) +
        sourcesForm(before, rows) +
        formatForm(before.format || {}) +
        (record
          ? choice(
              'editRange',
              '修改范围',
              [
                ['local', '仅此处，另存一份'],
                ['shared', '所有引用 · ' + hits + ' 处']
              ],
              hits > 1 ? 'local' : 'shared'
            )
          : '') +
        line('每项分别取值。图层示例中的 85/120 可拆为当前值和上限。');
      const f = decide(
        '指定显示来源',
        body,
        (d) => {
          const name = d.name.trim(),
            sources = {};
          if (!name) return '请填写名称';
          for (const k of Object.keys(U.channels)) {
            const ref = rows[d[k + '-source']]?.ref;
            if (ref)
              sources[k] = ref.kind === 'literal' ? { kind: ref.kind, value: d[k + '-value'] } : { ...ref };
          }
          if (!sources[d.channel]) return '请指定要显示的来源';
          const format = {
            kind: d.kind,
            channel: d.channel,
            unit: d.unit,
            round: d.round,
            precision: +d.precision,
            segments: +d.segments,
            smooth: +d.smooth,
            delay: +d.delay,
            showDelta: !!d.showDelta
          };
          if (format.precision > 8 || format.segments > 128 || format.smooth > 600 || format.delay > 600)
            return '小数位最多 8 位，最多 128 段，过渡最长 600 秒';
          commit((c) => {
            if (record && d.editRange === 'shared') Object.assign(record, { name, sources, format });
            else
              U.edit(
                c,
                n,
                {
                  displayId: U.create(c.design.uiDisplays, name, {
                    sources,
                    format,
                    states: record?.states || []
                  }).id
                },
                s.scope
              );
          });
        },
        '应用来源'
      );
      f.onchange = (e) => {
        if (!e.target.name.endsWith('-source')) return;
        const el = e.target.closest('[data-channel]');
        el.querySelector('div').hidden = rows[e.target.value]?.ref.kind !== 'literal';
      };
    }
    function editState(id) {
      const display = current();
      if (!display || !E.canEdit(main(), ['displayId'])) return;
      const r = find(display.states, id),
        before = r?.values || { color: '#ff7863' };
      const f = decide(
        r ? '编辑状态' : '添加状态',
        grid(
          field('name', '状态名称', r?.name || '提醒'),
          number('priority', '优先级，越大越靠前', r?.priority ?? 10, -10000, 1)
        ) +
          choice(
            'match',
            '进入条件',
            [
              ['all', '同时满足'],
              ['any', '满足一项']
            ],
            r?.match || 'all'
          ) +
          conditionGroup('when', '进入状态', r?.when || [U.condition('percent', 'lt', 15)]) +
          conditionGroup('until', '单独解除，满足一项', r?.until || []) +
          line(
            '不指定解除条件时，进入条件失效即解除。组件状态可填「冷却」「聚焦」等，事件名与预览保持一致。'
          ) +
          grid(
            number('hold', '持续多久后进入，秒', r?.hold || 0, 0),
            number('repeat', '重复间隔，0 为不重复', r?.repeat || 0, 0)
          ) +
          field('sample', '替换显示文字，留空沿用取值', before.sample) +
          look(before, { select: true, size: true }) +
          E.section('partAssets', before) +
          choice(
            'visibility',
            '可见性',
            [
              ['', '沿用'],
              ['show', '显示'],
              ['hide', '隐藏']
            ],
            before.hidden == null ? '' : before.hidden ? 'hide' : 'show'
          ) +
          line('将更新「' + display.name + '」的所有引用，共 ' + usage(display.id) + ' 处。'),
        (d, cmd) => {
          if (cmd === 'remove') {
            commit(() => (display.states = display.states.filter((x) => x !== r)));
            return;
          }
          const when = readConditions(f, 'when', d),
            until = readConditions(f, 'until', d);
          if (!when.length || !d.name.trim()) return '请填写名称和进入条件';
          const values = readLook(d, { select: true, size: true });
          for (const k of ['sample', 'assetId', 'fontId']) if (d[k]) values[k] = d[k];
          if (d.visibility) values.hidden = d.visibility === 'hide';
          const attrs = {
            when,
            until,
            values,
            priority: +d.priority,
            hold: +d.hold,
            repeat: +d.repeat,
            match: d.match
          };
          commit(() => {
            if (r) Object.assign(r, attrs, { name: d.name.trim() });
            else U.create((display.states ??= []), d.name, attrs);
          });
        },
        r
          ? [
              ['remove', '删除状态'],
              ['ok', '保存']
            ]
          : [['ok', '添加状态']]
      );
      for (const k of ['w', 'h', 'font', 'alpha'])
        if (f.elements[k] && before[k] == null) f.elements[k].value = row().a[k] ?? 1;
      wireConditions(f);
    }
    Object.assign(E.actions, { displayEdit, addState: () => editState(''), editState });
    E.settings.display = (id) => E.patch('displayId', id);
  });
})();
