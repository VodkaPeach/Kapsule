'use strict';
(() => {
  const U = window.UID,
    { esc, field, choice, number, form } = K,
    { B, part, selector, find, names } = U;
  const line = (v) => '<p class="section-note">' + esc(v) + '</p>';
  const grid = (...v) => '<div class="form-grid ui-pair-grid">' + v.join('') + '</div>';
  const checkBox = (k, label, on = false, value = '1') =>
    '<label><input type="checkbox" name="' +
    esc(k) +
    '" value="' +
    esc(value) +
    '" ' +
    (on ? 'checked' : '') +
    '>' +
    esc(label) +
    '</label>';
  const note = (k, label, val = '') =>
    '<label>' + esc(label) + '<textarea rows="3" name="' + esc(k) + '">' + esc(val) + '</textarea></label>';
  const rgb = (k, label, v) =>
    '<label>' + esc(label) + '<input type="color" name="' + k + '" value="' + esc(v) + '"></label>';
  const list = (items) =>
    '<ul class="ui-list">' + items.map((i) => '<li>' + esc(i) + '</li>').join('') + '</ul>';
  const button = (k, title, id = '', selected = false) =>
    `<button type="button" class="text-btn" data-ui="${esc(k)}" data-id="${esc(id)}" aria-pressed="${selected}">${esc(title)}</button>`;
  const decide = (title, body, accept, label = '应用') => {
    const f = form(
      title,
      body,
      (d, cmd, fd) => {
        try {
          return accept?.(d, cmd, fd);
        } catch (e) {
          return e.message;
        }
      },
      Array.isArray(label) ? label : [['ok', label]]
    );
    f.addEventListener('input', (e) => {
      const option = e.target.closest('.ui-option');
      if (option && e.target.type !== 'checkbox') option.querySelector('input[type=checkbox]').checked = true;
    });
    return f;
  };
  const named = (title, fallback, fn, extra = '', button = '保存') => {
    const f = decide(
      title,
      field('name', '名称', fallback) + extra,
      (d) => (d.name.trim() ? fn(d.name.trim(), d) : '请填写名称'),
      button
    );
    f.elements.name.select();
    return f;
  };
  const renderKey = (k, v) => (U.fieldNames[k] || k) + ' ' + U.fmt(v);
  const delta = (prev, next) =>
    list(
      Object.keys(next)
        .filter((k) => next[k] !== prev[k])
        .map((k) => renderKey(k, prev[k] ?? '未设置') + ' → ' + U.fmt(next[k]))
    );
  const bind = (f, E) => {
    f.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ui]');
      if (!b || b.disabled) return;
      f.parentElement.close();
      E.actions[b.dataset.ui]?.(b.dataset.id, e);
    });
    return f;
  };
  const colorKeys = ['color', 'line', 'tint'];
  function look(a, { size = false, prefix = '', select = false } = {}) {
    const key = (k) => prefix + k;
    const input = (k, h) =>
      select
        ? '<div class="ui-option">' +
          checkBox('use' + k, U.fieldNames[k], k in a) +
          h.replace(
            '<label>' + U.fieldNames[k],
            '<label><span class="ui-sr">' + U.fieldNames[k] + '</span>'
          ) +
          '</div>'
        : h;
    return grid(
      ...colorKeys.map((k, i) =>
        input(k, rgb(key(k), U.fieldNames[k], a[k] || ['#63e0ed', '#ffffff', '#13344c'][i]))
      ),
      ...['font', 'radius', 'alpha', 'stroke', ...(size ? ['w', 'h'] : [])].map((k) =>
        input(
          k,
          number(
            key(k),
            U.fieldNames[k],
            a[k] ?? (k === 'font' ? 18 : 0),
            ['font', 'w', 'h'].includes(k) ? 1 : 0
          )
        )
      ),
      input(
        'family',
        choice(
          key('family'),
          '字体',
          [
            ['sans', '黑体'],
            ['serif', '宋体'],
            ['mono', '等宽']
          ],
          a.family || 'sans'
        )
      ),
      ...['gradient', 'shadow'].map((k) =>
        input(
          k,
          select
            ? choice(
                key(k),
                U.fieldNames[k],
                [
                  ['0', '关'],
                  ['1', '开']
                ],
                a[k] ? '1' : '0'
              )
            : checkBox(key(k), U.fieldNames[k], a[k])
        )
      )
    );
  }
  function readLook(data, { prefix = '', select = false, size = false } = {}) {
    const v = {};
    for (const k of [
      ...colorKeys,
      'font',
      'radius',
      'alpha',
      'stroke',
      'family',
      'gradient',
      'shadow',
      ...(size ? ['w', 'h'] : [])
    ]) {
      if (select && !data['use' + k]) continue;
      const raw = data[prefix + k];
      v[k] = ['shadow', 'gradient'].includes(k)
        ? !!raw && raw !== '0'
        : [...colorKeys, 'family'].includes(k)
          ? raw
          : +raw;
      U.validateValue(k, v[k], () => true);
    }
    return v;
  }
  const rowsUsing = (hits) =>
    line('影响 ' + hits.length + ' 处。单独调整过的属性保留原值。') +
    list(hits.slice(0, 80).map((r) => r.name + ' · ' + (r.n.label || r.n.type)));
  Object.assign(U, {
    line,
    grid,
    checkBox,
    note,
    rgb,
    list,
    button,
    bind,
    decide,
    named,
    delta,
    look,
    readLook,
    rowsUsing
  });
  U.editors.push((E) => {
    const { s, main, row, commit, host } = E;
    const make = B('makeComponent', 'plus', '保存为组件');
    const uses = () =>
      U.uses(E.c.state, (n) => n.componentId === main().componentId && n.partId === main().partId);
    E.extend('multi', () =>
      part('批量编辑', (E.selected().every((r) => r.n.hud) ? make : '') + B('batch', 'sliders', '批量调整'))
    );
    E.extend('pieces', () =>
      part(
        '工程组件',
        (E.c.design.uiComponents
          .map(
            (def) =>
              `<button class="ui-resource" type="button" data-ui="placeComponent" data-id="${esc(def.id)}" draggable="true">${U.icon('group')}<span>${esc(def.name)}</span><small>${def.parts.length} 层</small></button>`
          )
          .join('') || '<p class="ui-note">选中画面中的图层，可保存为组件。</p>') +
          (E.selected().length ? make : '')
      )
    );
    E.extend(
      'assets',
      () =>
        part(
          '游戏主题',
          selector(
            'theme',
            '当前主题',
            [['', '原始样式'], ...names(E.c.design.uiThemes)],
            E.c.sheet.themeId || ''
          ) +
            B('themeSave', 'plus', '新建主题') +
            (E.c.sheet.themeId ? B('themeEdit', 'sliders', '编辑主题') : '') +
            B('styles', 'layers', '样式库')
        ) + part('批量操作', B('batch', 'sliders', '筛选与编辑') + B('audit', 'checks', '检查多种布局'))
    );
    E.extend('inspector', ({ n, a }) => {
      const def = U.component(E.c, n),
        style = find(E.c.design.uiStyles, n.styleId);
      const contents = def
        ? selector('variant', '组件变体', [['', '默认'], ...names(def.variants || [])], a.variant || '') +
          B('partEdit', 'setup', '编辑定义') +
          B('variantSave', 'plus', '新建变体') +
          B('selectPlacement', 'group', '选中整组') +
          B('detachComponent', 'unlink', '解除关联')
        : n.hud
          ? make
          : '';
      return part(
        def ? def.name : '复用与样式',
        contents +
          selector('style', '界面样式', [['', '未关联'], ...names(E.c.design.uiStyles)], style?.id || '') +
          B('styleSave', 'plus', '保存样式') +
          (style ? B('styleEdit', 'sliders', '修改样式') + B('themeSave', 'layers', '新建主题') : '')
      );
    });
    E.extend('arrange', ({ n, a }) =>
      n.type === '容器'
        ? part(
            '容器布局',
            B('arrange', 'grid', U.modes[n.arrange?.mode] || '自由定位') +
              B('fillSlots', 'plus', '放入物品格')
          )
        : a.arranged
          ? part('', B('parentSelect', 'up', '定位自动布局容器'))
          : ''
    );
    function styleEdit(id) {
      const st = find(E.c.design.uiStyles, id || main()?.styleId);
      if (!st) return;
      const before = st.values;
      named(
        '修改共享样式',
        st.name,
        (name, data) => {
          const next = readLook(data, { select: true });
          for (const key of ['assetId', 'fontId']) if (data[key]) next[key] = data[key];
          if (!Object.keys(next).length) return '请至少勾选一项属性';
          const values = {
            ...U.strip(before, [
              'assetId',
              'fontId',
              'font',
              'family',
              'alpha',
              'color',
              'line',
              'stroke',
              'radius',
              'gradient',
              'shadow',
              'tint'
            ]),
            ...next
          };
          decide(
            '更新「' + name + '」',
            delta(before, values) + rowsUsing(U.styleUses(E.c.state, st.id)),
            () => commit(() => Object.assign(st, { name, values })),
            '更新引用'
          );
        },
        look(before, { select: true }) + E.section('partAssets', before),
        '预览影响'
      );
    }
    function themeEdit(edit) {
      const { sheet, design } = E.c,
        theme = edit ? find(design.uiThemes, sheet.themeId) : null;
      if (!design.uiStyles.length) return host.toast('请先将一个图层的外观保存为样式');
      let st = find(design.uiStyles, main()?.styleId) || design.uiStyles[0];
      const render = () => {
        const v = { ...st.values, ...theme?.rules.find((r) => r.styleId === st.id)?.values };
        return look(v, { select: true }) + E.section('partAssets', v);
      };
      const f = named(
        edit ? '调整主题中的样式' : '创建游戏主题',
        theme?.name || '高对比度',
        (name, d) => {
          const values = readLook(d, { select: true });
          if (!Object.keys(values).length) return '请至少勾选一项属性';
          for (const key of ['assetId', 'fontId']) if (d[key]) values[key] = d[key];
          const rule = { styleId: st.id, values };
          const save = () =>
            commit((c) => {
              if (theme) {
                theme.name = name;
                theme.rules = [...theme.rules.filter((r) => r.styleId !== st.id), rule];
              } else sheet.themeId = U.makeTheme(c, name, [rule]).id;
            });
          if (theme) decide('更新主题', rowsUsing(U.styleUses(E.c.state, st.id)), save, '确认更新');
          else save();
        },
        choice('style', '主题中要调整的样式', names(design.uiStyles), st.id) +
          '<div data-theme-values>' +
          render() +
          '</div>' +
          line('勾选需要替换的样式属性。主题跟随界面方案，可继续添加其他样式。'),
        edit ? '预览影响' : '创建并应用'
      );
      f.elements.style.onchange = () => {
        st = find(design.uiStyles, f.elements.style.value);
        f.querySelector('[data-theme-values]').innerHTML = render();
      };
    }
    Object.assign(E.settings, {
      style(id) {
        commit((c) => U.useStyle(main(), find(c.design.uiStyles, id)));
      },
      theme(id) {
        commit((c) => {
          if (id) c.sheet.themeId = id;
          else delete c.sheet.themeId;
        });
      },
      variant(id) {
        const n = main(),
          v = find(U.component(E.c, n)?.variants, id),
          issues = U.variantImpact(E.c, n, v);
        E.redraw();
        decide(
          '切换至「' + (v?.name || '默认') + '」',
          line('当前实例共 ' + U.parts(E.c, n).length + ' 层。兼容的局部设置继续生效。') + list(issues),
          () => {
            const locked = U.parts(E.c, n).some(
              (m) => U.project(E.c, m).locked || U.mask(E.c, m, ['variant'], s.scope)
            );
            if (locked) return '请先解锁，或切换到生效的编辑范围';
            commit((c) => U.chooseVariant(c, n, id, s.scope));
          },
          '切换变体'
        );
      }
    });
    Object.assign(E.actions, {
      makeComponent() {
        const members = E.selected();
        if (members.some((r) => !r.n.hud || r.a.locked)) return host.toast('请选择未锁定的 HUD 图层');
        named(
          '保存为工程组件',
          members[0].a.label || members[0].a.type,
          (name) =>
            commit((c) =>
              U.defineComponent(
                c,
                members.map((r) => r.n),
                name
              )
            ),
          line('保存 ' + members.length + ' 个图层，原位置成为第一个实例。')
        );
      },
      placeComponent(id, e, point, capsuleId = s.pending?.capsuleId) {
        const def = find(E.c.design.uiComponents, id);
        if (!def) return;
        if (!point) {
          s.pending = { type: def.name, action: 'placeComponent', id, capsuleId };
          s.mode = 'select';
          host.dismiss();
          E.refresh();
          return;
        }
        commit((c) => {
          const nodes = U.placeComponent(c, def, point, s.scope);
          if (capsuleId) nodes[0].capsuleId = capsuleId;
          Object.assign(s, { pending: null, tab: 'layers', selected: nodes.map((n) => n.id) });
        });
      },
      selectPlacement() {
        E.show(U.parts(E.c, main()).map((n) => E.key(n)));
      },
      detachComponent() {
        const members = U.parts(E.c, main());
        if (members.some((m) => U.project(E.c, m).locked)) return host.toast('请先解锁该组件的图层');
        decide(
          '解除组件关联',
          line('这 ' + members.length + ' 层将保留当前外观，不再跟随组件定义。'),
          () =>
            commit((c) => {
              for (const m of members) {
                Object.assign(m, U.keep(U.defaults(c, m), U.inheritable));
                for (const key of ['componentId', 'partId', 'placementId', 'variant']) delete m[key];
                for (const k of U.scopes.slice(1)) U.clear(c, m, k, 'variant');
              }
            }),
          '解除关联'
        );
      },
      partEdit() {
        const def = U.component(E.c, main()),
          p = U.partOf(E.c, main()),
          before = p.node;
        decide(
          '编辑定义 · ' + (before.label || before.type),
          field('label', '名称', before.label) +
            field('sample', '示例值', before.sample) +
            look(before, { size: true }) +
            E.section('partAssets', before),
          (d) => {
            const next = { ...readLook(d, { size: true }), label: d.label, sample: d.sample };
            for (const key of ['assetId', 'fontId']) if (d[key] !== undefined) next[key] = d[key];
            const patch = U.changed(before, next);
            decide(
              '更新「' + def.name + '」的图层',
              delta(before, patch) + rowsUsing(uses()),
              () => commit(() => U.changePart(def, p.id, patch)),
              '更新定义'
            );
          },
          '预览影响'
        );
      },
      variantSave() {
        const def = U.component(E.c, main());
        named(
          '新建组件变体',
          '紧凑',
          (name, d) => {
            const parts = def.parts.map((p, i) => ({
              partId: p.id,
              omit: !!d['omit' + i],
              dx: +d['dx' + i],
              dy: +d['dy' + i],
              values: U.changed(p.node, { w: +d['w' + i], h: +d['h' + i], font: +d['font' + i] })
            }));
            if (parts.every((p) => p.omit)) return '至少保留一个图层';
            commit(() => U.makeVariant(def, name, parts));
          },
          def.parts
            .map(
              ({ node: a }, i) =>
                '<h3>' +
                esc(a.label || a.type) +
                '</h3>' +
                grid(
                  number('w' + i, '宽', a.w),
                  number('h' + i, '高', a.h),
                  number('dx' + i, '水平偏移', 0, -99999),
                  number('dy' + i, '垂直偏移', 0, -99999),
                  number('font' + i, '字号', a.font),
                  checkBox('omit' + i, '在变体中隐藏')
                )
            )
            .join('')
        );
      },
      styleSave() {
        const n = main(),
          a = row().a;
        named(
          '新建共享样式',
          (a.label || a.type) + '样式',
          (name, d) => {
            const values = readLook(d, { select: true });
            if (!Object.keys(values).length) return '请至少勾选一项属性';
            if (d.assetId) values.assetId = d.assetId;
            if (d.fontId) values.fontId = d.fontId;
            commit((c) => U.useStyle(n, U.makeStyle(c, name, values)));
          },
          look(a, { select: true }) + E.section('partAssets', a),
          '保存并关联'
        );
      },
      styles() {
        const all = E.c.design.uiStyles;
        bind(
          decide(
            '界面样式库',
            all.length
              ? all
                  .map((r) =>
                    button('styleEdit', r.name + ' · ' + U.styleUses(E.c.state, r.id).length + ' 处', r.id)
                  )
                  .join('')
              : line('请先选中一个图层，在「复用与样式」中保存样式。'),
            null,
            []
          ),
          E
        );
      },
      styleEdit,
      themeSave() {
        themeEdit(false);
      },
      themeEdit() {
        themeEdit(true);
      },
      parentSelect() {
        E.show([E.parentKey(main())]);
      },
      arrange() {
        const n = main(),
          a = n.arrange || {};
        decide(
          '容器自动布局',
          choice('mode', '排列方式', Object.entries(U.modes), a.mode || 'grid') +
            grid(
              number('gap', '间距', a.gap ?? 8, 0),
              number('padding', '内边距', a.padding ?? 12, 0),
              number('cell', '网格最小列宽', a.cell ?? 80),
              number('columns', '固定列数，0 为自适应', a.columns ?? 0, 0, 1),
              number('radius', '环形半径，0 为自适应', a.radius ?? 0, 0),
              number('angle', '起始角度', a.angle ?? 0, -360),
              choice(
                'align',
                '交叉轴对齐',
                [
                  ['start', '起点'],
                  ['center', '居中'],
                  ['end', '末端']
                ],
                a.align || 'center'
              ),
              number('scroll', '滚动距离', a.scroll ?? 0, 0),
              checkBox('clip', '裁剪超出区域', a.clip ?? true)
            ) +
            line('宽度变化时网格自动换列。内含图层的顺序取自图层列表。玩家视角可滚动裁剪区域。'),
          (d) => {
            const rule = { mode: d.mode, align: d.align, clip: !!d.clip };
            for (const k of ['gap', 'padding', 'cell', 'columns', 'radius', 'angle', 'scroll'])
              rule[k] = +d[k];
            commit(() => (n.arrange = rule));
          }
        );
      },
      fillSlots() {
        const parent = main();
        const f = decide(
          '添加物品格',
          grid(
            number('count', '格数', 30, 1, 1),
            number('size', '每格尺寸', 52),
            number('gap', '间距', 8, 0),
            number('padding', '内边距', 12, 0)
          ) + line('生成可独立编辑的图层。已有排列方式会保留。'),
          (d) => {
            if (+d.count > 500) return '一次最多添加 500 格';
            commit((c) => {
              parent.arrange ??= {
                mode: 'grid',
                gap: +d.gap,
                padding: +d.padding,
                cell: +d.size,
                clip: true,
                align: 'center'
              };
              const count = c.owner.nodes.filter((m) => m.parentId === parent.id).length;
              for (let i = 1; i <= +d.count; i++) {
                const slot = Object.assign(U.createNode('矩形面板', E.d), {
                  type: '物品格',
                  label: '物品格 ' + (count + i),
                  w: +d.size,
                  h: +d.size,
                  scale: false,
                  slotIndex: count + i,
                  parentId: parent.id,
                  relative: 'parent',
                  x: row().a.x,
                  y: row().a.y,
                  parentRef: {
                    x: row().a.x - row().a.w / 2,
                    y: row().a.y - row().a.h / 2,
                    w: row().a.w,
                    h: row().a.h
                  }
                });
                U.add(c, slot, s.scope);
              }
            });
          },
          '添加'
        );
        f.elements.count.max = 500;
      }
    });
  });
})();
