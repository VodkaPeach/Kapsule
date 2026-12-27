'use strict';
(() => {
  const U = window.UID;
  const pretty = (n) => (Number.isFinite(n) ? +n.toFixed(3) : n);
  const join = (...v) => v.filter((x) => x != null && x !== '').join(' · ');
  const named = (rows, id) => U.find(rows, id)?.name || id || '';
  const roles = { hud: '常驻界面', control: '触屏控件', page: '页面图层' };
  const anchorNames = ['左上', '上中', '右上', '左中', '居中', '右中', '左下', '下中', '右下'];
  const box = (r) => [pretty(r.x), pretty(r.y)].join(', ') + ' / ' + pretty(r.w) + ' × ' + pretty(r.h);
  const json = (v) =>
    v == null
      ? ''
      : JSON.stringify(v, (k, x) =>
          k === 'data' && typeof x === 'string' && x.startsWith('data:') ? undefined : x
        );
  function references(o) {
    const seen = new Set();
    U.references(
      o,
      (kind, id) => {
        seen.add(
          (U.records[kind]?.label ||
            {
              items: '胶囊',
              media: '图片',
              plans: '控制方案',
              gameScenes: '游戏场景',
              uiPlans: '界面方案',
              uiDevices: '设备'
            }[kind] ||
            kind) +
            ' ' +
            id
        );
      },
      true
    );
    return [...seen].join('，');
  }
  function instruction(cmd) {
    switch (cmd.type) {
      case 'nav':
        return U.navNames[cmd.nav] || cmd.nav;
      case 'event':
        return '触发 ' + cmd.event;
      case 'input':
        return cmd.keys.join(' + ');
      case 'tick':
        return '等待 ' + cmd.seconds + ' 秒';
      case 'result':
        return '请求返回 ' + cmd.result;
      case 'preview':
        return '改值 ' + json(cmd.changes);
      default:
        return join(U.triggers[cmd.type] || cmd.type, cmd.nodeId, cmd.action);
    }
  }
  function routeInfo(d, r) {
    const page = (id) => named(d.uiPages, id) || '游戏画面';
    return join(
      r.disabled ? '停用' : '',
      r.anyPage ? '任意页面' : page(r.fromPageId),
      r.nodeId,
      U.triggers[r.trigger],
      r.event || r.request || r.result || U.navNames[r.nav],
      r.delay ? r.delay + ' 秒' : '',
      '→ ' + U.effects[r.effect],
      r.targetPageId && page(r.targetPageId),
      r.when?.length ? '条件 ' + json(r.when) : ''
    );
  }
  function assetStatus(state, a) {
    return U.fileFor(state, a) ? '已内嵌' : '仅引用';
  }
  function deliverySheet(pkg) {
    const { opt, state, frames, problems, integrations } = pkg,
      d = state.uiDesign;
    const result = [
      [
        '类别',
        '名称',
        '标识',
        '画面或归属',
        '类型',
        '中心 X',
        '中心 Y',
        '宽',
        '高',
        '旋转角度',
        '层级',
        '锚点',
        '生效内容',
        '引用',
        '属性',
        '状态'
      ]
    ];
    const add = (category, name, id, owner, kind, content, refs, values, status, a = {}) => {
      result.push(
        [
          category,
          name,
          id,
          owner,
          kind,
          pretty(a.x),
          pretty(a.y),
          pretty(a.w),
          pretty(a.h),
          pretty(a.angle),
          a.z,
          anchorNames[a.anchor],
          content,
          refs,
          values,
          status
        ].map((v) => v ?? '')
      );
    };
    add(
      '交付',
      opt.name,
      opt.id,
      '',
      U.deliveryOptions.mode[opt.mode],
      opt.notes,
      '',
      U.deliveryOptions.layout[opt.layout],
      pkg.result
    );
    for (const f of frames) {
      add(
        '画面',
        f.title,
        f.id,
        f.context.sheet?.name,
        f.screen.w + ' × ' + f.screen.h,
        '安全区 ' + box(f.safeArea),
        references(f.situation),
        json(f.situation),
        pkg.checks.find((t) => t.frameId === f.id)?.result
      );
      for (const l of f.layers) {
        const text = join(
          l.label,
          l.sample,
          l.focused ? '当前焦点' : '',
          l.interaction?.focus ? '可聚焦' : ''
        );
        add(
          '图层',
          l.label || l.type,
          l.id,
          join(f.id, roles[l.kind], l.ownerId),
          l.type,
          text,
          references(l),
          json(U.strip(l, ['copies', 'map', 'bindings', 'display'])),
          l.shown ? '显示' : '隐藏',
          l
        );
      }
      for (const b of f.bindings)
        add(
          '操作映射',
          b.description,
          b.id,
          f.id,
          b.platform,
          b.targets.map((id) => U.find(state.items, id)?.title || id).join('、'),
          b.targets.join('、'),
          json(b)
        );
      for (const v of f.values)
        add(
          '显示数据',
          v.name,
          v.id,
          f.id,
          '读数',
          v.text,
          references(U.find(d.uiDisplays, v.id)),
          json(v.readings),
          v.errors.join('，') || '有值'
        );
      for (const t of f.copy)
        add(
          '文案',
          named(d.uiCopyLinks, t.id),
          t.id,
          f.id,
          t.locale,
          t.text,
          join(t.entryId, t.usageId, t.revisionId),
          t.short,
          join(t.status, t.gap)
        );
    }
    for (const a of d.uiAssets)
      add(
        '素材',
        a.name,
        a.id,
        a.filename,
        a.kind,
        join(a.author, a.source, a.license),
        references(a),
        json(a),
        assetStatus(state, a)
      );
    for (const r of pkg.workspace.media)
      if (!d.uiAssets.some((a) => a.mediaId === r.id))
        add('素材', r.name, r.id, '操作映射', '图片', null, null, null, r.data ? '已内嵌' : '仅引用');
    for (const x of state.items)
      add(
        '胶囊',
        x.title,
        x.id,
        named(state.groups, x.groupId),
        '胶囊',
        x.tags?.join('、'),
        '',
        json(x.attrs)
      );
    for (const k of [
      'uiComponents',
      'uiStyles',
      'uiThemes',
      'uiDisplays',
      'uiWorlds',
      'uiPages',
      'uiFlows',
      'uiRoutes',
      'uiMotions',
      'uiFeedback',
      'uiLessons',
      'uiCases'
    ]) {
      for (const o of d[k]) {
        const value =
          k === 'uiRoutes'
            ? routeInfo(d, o)
            : k === 'uiCases'
              ? o.steps.map(instruction).join(' → ')
              : o.description;
        add(
          U.records[k].label,
          o.name,
          o.id,
          named(d.uiFlows, o.flowId),
          U.pageKinds[o.kind] || U.effectTriggers[o.trigger],
          value,
          references(o),
          json(U.strip(o, ['nodes', 'tracks', 'description', 'expected'])),
          o.disabled ? '停用' : ''
        );
        if (k === 'uiPages')
          for (const n of o.nodes)
            add(
              '页面组件',
              n.label || n.type,
              n.id,
              o.name,
              n.type,
              n.sample,
              references(n),
              json(n),
              n.hidden ? '隐藏' : '显示',
              n
            );
        if (k === 'uiFeedback')
          for (const t of o.tracks)
            add(
              '反馈轨道',
              t.name,
              t.id,
              o.name,
              U.feedbackChannels[t.channel],
              join((t.delay || 0) + ' 秒后', t.duration + ' 秒', t.text),
              references(t),
              json(t)
            );
      }
    }
    for (const r of integrations) add('游戏接入', r.label, r.id, '', r.kind, r.need);
    for (const q of problems)
      add(
        '待核对',
        q.type,
        q.assetId || q.id || q.caseId || q.copyId,
        q.frameId,
        q.severity,
        q.message,
        '',
        '',
        q.result
      );
    return result;
  }
  function deliveryCSV(table) {
    const cell = (v) =>
      '"' +
      (typeof v === 'string' && /^\s*[=+@-]/.test(v) ? "'" : '') +
      String(v ?? '').replaceAll('"', '""') +
      '"';
    return '\ufeff' + table.map((row) => row.map(cell).join(',')).join('\r\n');
  }
  function deliverySections(pkg) {
    const { opt, state, frames, problems, checks, integrations } = pkg,
      d = state.uiDesign,
      sections = [];
    const add = (title, columns, rows) => {
      if (rows.length)
        sections.push({ title, columns, rows: rows.map((r) => r.map((v) => String(v ?? '—'))) });
    };
    add(
      '交付指引',
      ['内容', '说明'],
      [
        [
          '交付方式',
          join(
            U.deliveryOptions.mode[opt.mode],
            U.deliveryOptions.layout[opt.layout],
            opt.all ? '完整工作区' : '所选画面及依赖'
          )
        ],
        ['复核', join(pkg.result, frames.length + ' 个画面', problems.length + ' 项待核对')],
        [
          '坐标',
          '左上角为原点，图层记录中心和宽高，安全区记录左上角和宽高。长度为设计像素，角度顺时针，时间为秒。'
        ],
        ['复现', '用对应画面的设备、输入和读数开始走查，按用例执行，核对焦点、输入阻断和返回顺序。'],
        ...(opt.notes ? [['说明', opt.notes]] : [])
      ]
    );
    add(
      '待核对',
      ['画面', '检查', '结果', '说明'],
      problems.map((p) => [p.frameId || '共用', p.type, p.result, p.message])
    );
    const page = (id) => named(d.uiPages, id) || '游戏画面';
    for (const f of frames) {
      const c = f.context;
      add(
        f.id + ' · ' + f.title,
        ['复现条件', '生效值'],
        [
          ['方案', join(c.sheet?.name, c.scheme?.name, named(d.uiThemes, f.themeId))],
          ['安全区', join(f.screen.w + ' × ' + f.screen.h, box(f.safeArea), f.locale)],
          ['叠加顺序', f.interaction.order.map(page).join(' → ')],
          [
            '当前焦点',
            join(page(f.interaction.pageId), f.layers.find((l) => l.focused)?.label || f.interaction.focus)
          ],
          ...f.interaction.blocked.map((v) => [
            '底层输入',
            page(v.byPageId) + ' 阻断 ' + page(v.pageId) + ' 的普通操作'
          ]),
          ...f.values.map((r) => [
            r.name,
            join(
              r.text,
              r.errors.join('，'),
              Object.entries(r.readings)
                .filter(([, v]) => v.origin)
                .map(([k, v]) => (U.channels[k] || k) + '取自' + v.origin)
                .join('，')
            )
          ])
        ]
      );
      add(
        '画面图层 · ' + f.id,
        ['图层', '中心 / 宽高', '所属与锚点', '内容和状态'],
        f.layers.map((l) => [
          l.label || l.type,
          box(l),
          join(l.kind === 'page' ? page(l.ownerId) : roles[l.kind], anchorNames[l.anchor]),
          join(l.shown ? '' : '隐藏', l.focused ? '当前焦点' : '', l.sample, l.type)
        ])
      );
      add(
        '操作映射 · ' + f.id,
        ['设备', '按键', '动作'],
        f.bindings.length
          ? f.bindings.map((b) => [
              b.platform,
              b.description,
              b.targets.map((id) => U.find(state.items, id)?.title || id).join('、')
            ])
          : [['—', '—', '此场景没有生效映射']]
      );
      add(
        '文案版本 · ' + f.id,
        ['名称', '状态', '文字', '引用版本'],
        f.copy.map((r) => [named(d.uiCopyLinks, r.id), join(r.status, r.gap), r.text, r.revisionId])
      );
    }
    add(
      '胶囊',
      ['名称', '标识'],
      state.items.map((x) => [x.title, x.id])
    );
    add(
      '页面与输入阻断',
      ['页面', '底层输入', '返回', '叠加'],
      d.uiPages.map((p) => [
        p.name,
        U.inputModes[p.input] || (p.passive ? '允许底层操作' : '阻断底层操作'),
        U.backModes[p.back || 'pop'],
        U.onTop[p.policy || 'stack']
      ])
    );
    add(
      '界面跳转',
      ['跳转', '交互说明'],
      d.uiRoutes.map((r) => [r.name, routeInfo(d, r)])
    );
    add(
      '反馈时间轴',
      ['触发', '轨道', '类型', '时序'],
      d.uiFeedback.flatMap((r) =>
        r.tracks.map((t) => [
          join(r.name, r.event),
          t.name || t.text,
          U.feedbackChannels[t.channel],
          join((t.delay || 0) + ' 秒后', t.duration + ' 秒', U.feedbackClocks[t.clock || r.clock || 'ui'])
        ])
      )
    );
    add(
      '教学',
      ['名称', '指引', '完成'],
      d.uiLessons.flatMap((l) => l.steps.map((t) => [l.name, t.text || t.name, t.complete]))
    );
    add(
      '素材与授权',
      ['名称', '类型', '作者与许可', '文件'],
      d.uiAssets.map((a) => [a.name, a.kind, join(a.author, a.license), assetStatus(state, a)])
    );
    add(
      '走查用例',
      ['用例', '操作顺序', '复核结果'],
      d.uiCases.map((t) => [
        t.name,
        t.steps.map(instruction).join(' → '),
        checks.find((q) => q.caseId === t.id)?.result || '未验证'
      ])
    );
    add(
      '游戏接入',
      ['名称', '标识', '接入要求'],
      integrations.map((r) => [r.label, r.id, r.need])
    );
    return sections;
  }
  function deliveryMarkdown(pkg) {
    const escape = (s) =>
      String(s)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replace(/([\\|*_\x60[\]!~#])/g, '\\$1')
        .replace(/\r\n?|\n/g, '<br>');
    const line = (row) => '| ' + row.map(escape).join(' | ') + ' |';
    return (
      '# ' +
      escape(pkg.opt.name) +
      '\n\n' +
      deliverySections(pkg)
        .map((s) =>
          [
            '## ' + escape(s.title),
            '',
            line(s.columns),
            line(s.columns.map(() => '---')),
            ...s.rows.map(line)
          ].join('\n')
        )
        .join('\n\n') +
      '\n'
    );
  }
  Object.assign(U, {
    deliverySheet,
    deliveryCSV,
    deliverySections,
    deliveryMarkdown,
    deliveryInstruction: instruction
  });
})();
