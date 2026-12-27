'use strict';
(() => {
  const U = window.UID,
    { esc, $, options, touch: T } = K,
    I = U.icon;
  const B = (k, icon, label = '', value = '', title = label, pressed, disabled = false) =>
    `<button type="button" class="ui-btn${label ? '' : ' ui-icon'}" data-ui="${k}" data-id="${esc(value)}"
      title="${esc(title)}" aria-label="${esc(title)}" ${pressed == null ? '' : 'aria-pressed="' + !!pressed + '"'} ${disabled ? 'disabled' : ''}>${I(icon)}${esc(label)}</button>`;
  const selector = (key, title, list, value, icon = '') =>
    `<label class="ui-select" title="${esc(title)}">${I(icon)}<span>${esc(title)}</span><select aria-label="${esc(title)}" data-ui-setting="${key}">${options(list, value)}</select></label>`;
  const names = (rows) => rows.map((r) => [r.id, r.name]);
  const sep = '<i class="ui-sep"></i>',
    gap = '<div class="ui-gap"></div>';
  const fmt = (v) => (typeof v === 'number' ? Number(v.toFixed(2)) : v);
  const heading = (title, tools = '') => `<div class="ui-head"><h3>${esc(title)}</h3>${tools}</div>`;
  const part = (title, content, tools = '') =>
    `<section class="ui-block">${title ? heading(title, tools) : ''}${content}</section>`;
  const pair = (text, body) => `<div class="ui-pair"><span>${esc(text)}</span>${body}</div>`;
  const categories = { layers: '图层', library: '胶囊库', pieces: '组件', assets: '资源' };
  const fieldNames = {
    interaction: '交互与焦点',
    worldId: '空间位置',
    displayId: '显示数据',
    copyId: '文案与文字适配',
    imageMode: '图片呈现',
    variant: '组件变体',
    assetId: '图片素材',
    fontId: '字体素材',
    x: '中心 X',
    y: '中心 Y',
    w: '宽度',
    h: '高度',
    angle: '旋转角度',
    alpha: '不透明度',
    radius: '圆角',
    color: '填色',
    line: '描边',
    font: '字号',
    label: '名称',
    sample: '示例值',
    anchor: '锚点',
    shadow: '阴影',
    gradient: '渐变',
    tint: '渐变色',
    stroke: '线宽',
    family: '字体',
    hidden: '隐藏',
    locked: '锁定',
    scale: '比例缩放',
    ratio: '锁定宽高比',
    noText: '隐藏名称',
    icon: '图标',
    z: '层级',
    limit: '内容限宽',
    minW: '最小宽',
    maxW: '最大宽',
    minH: '最小高',
    maxH: '最大高',
    widthMode: '宽度模式',
    heightMode: '高度模式',
    relative: '位置参考',
    hitW: '触控宽',
    hitH: '触控高',
    dx: '触控偏移 X',
    dy: '触控偏移 Y'
  };
  const sizes = { fixed: '固定', percent: '百分比', fill: '拉伸填充', content: '内容适应' };
  const meanings = {
    relative: { screen: '屏幕', safe: '安全区', parent: '父容器' },
    widthMode: sizes,
    heightMode: sizes,
    family: { sans: '黑体', serif: '宋体', mono: '等宽' },
    anchor: ['左上', '中上', '右上', '左中', '中心', '右中', '左下', '中下', '右下']
  };
  function displayValue(c, k, v) {
    if (typeof v === 'boolean') return v ? '开' : '关';
    if (v == null || v === '') return '未设置';
    if (k === 'icon')
      return c.state.controls?.mediaNames?.[v] || c.state.controls?.missing?.[v] || '自定义图片';
    return meanings[k]?.[v] ?? fmt(v);
  }
  function panels(E) {
    const { s, row, selected, main } = E;
    function scopes() {
      return U.scopes
        .filter((k) => E.c.game || !['combo', 'scene'].includes(k))
        .map((k) => [k, k === 'scene' ? '仅' + E.c.game.name : U.range[k]]);
    }
    function tools() {
      const { sheet, design, state, game } = E.c;
      const devices = [
        ['', '方案屏幕'],
        ...names(design.uiDevices),
        ...Object.keys(U.presets).map((k) => [k, k])
      ];
      return (
        B('context', 'more', '', '', '场景、方案与设备') +
        selector('sheet', '界面方案', names(design.uiPlans), sheet.id, 'layers') +
        B('manage', 'more', '', '', '管理界面和控制方案') +
        sep +
        selector('game', '游戏场景', [['', '通用'], ...names(design.gameScenes)], game?.id || '', 'screen') +
        B('gameAdd', 'plus', '', '', '新建游戏场景') +
        B('games', 'setup', '', '', '管理游戏场景') +
        gap +
        selector('plan', '控制方案', names(U.plans(state)), s.plan, 'pad') +
        selector('device', '预览设备', devices, s.device || '', 'screen') +
        B('rotate', 'rotate', '', '', '横竖切换', s.rotated) +
        B('devices', 'sliders', '', '', '设备与安全区')
      );
    }
    function actions() {
      const count = s.selected.length;
      return (
        B('mode', 'point', '', 'select', '选择', s.mode === 'select') +
        B('mode', 'pan', '', 'pan', '平移画面', s.mode === 'pan') +
        B('toggle', 'multi', '', 'multi', '多选', s.multi) +
        sep +
        B(
          'group',
          'group',
          '',
          '',
          main()?.group ? '解除组合' : '组合选中图层',
          null,
          count < 2 && !main()?.group
        ) +
        B('duplicate', 'copy', '', '', '复制选中图层', null, !count) +
        B('menu', 'more', '', '', '更多图层操作') +
        gap +
        B('background', 'photo', '', '', '底图与预览背景') +
        B('toggle', 'wire', '', 'wire', '线框', s.wire) +
        B('toggle', 'magnet', '', 'snap', '吸附对齐', s.snap) +
        B('toggle', 'safe', '', 'safe', '显示安全区', s.safe) +
        B('toggle', 'pad', '', 'hits', '触控范围', s.hits) +
        sep +
        B('player', 'play', '玩家视角')
      );
    }
    function chips(list) {
      return (
        '<div class="ui-chips">' +
        list
          .map((it) => {
            const color = U.find(E.c.state.groups, it.groupId)?.color || '#2864df';
            return `<button class="ui-chip" type="button" draggable="true" data-ui="capsule" data-id="${esc(it.id)}" style="--ui-chip:${esc(color)}" title="${esc(it.title)}">${I('cap')}<span>${esc(it.title)}</span></button>`;
          })
          .join('') +
        '</div>'
      );
    }
    function catalogue() {
      const { state } = E.c;
      const filter = s.search.trim().toLowerCase();
      const items = state.items.filter(
        (it) => !filter || [it.title, ...it.tags].join(' ').toLowerCase().includes(filter)
      );
      if (!state.items.length)
        return part(
          '胶囊库',
          '<p class="ui-note">工程中还没有胶囊。可以先放置组件，稍后再关联。</p>' +
            B('tab', 'shapes', '选择组件', 'pieces')
        );
      return (
        [...state.groups, { id: null, name: '未分组' }]
          .map((g) => {
            const list = items.filter((it) => (it.groupId || null) === g.id);
            return list.length ? part(g.name, chips(list)) : '';
          })
          .join('') || part('', '<p class="ui-note">没有匹配的胶囊。</p>')
      );
    }
    function pieces() {
      return [
        ['状态与信息', ['血条', '氧气条', '地图', '罗盘', '深度计', '进度条', '提示', '目标标记']],
        ['数据展示', U.forms],
        ['共享控件', ['道具栏', '固定摇杆', '圆形', '方形', '技能轮盘', '滑条']],
        ['图形与容器', ['容器', '按钮', '文字', '图片', '矩形面板', '圆形图案', '线条']]
      ]
        .map(([label, list]) =>
          part(
            label,
            '<div class="ui-pieces">' +
              list
                .map(
                  (k) =>
                    `<button type="button" draggable="true" data-ui="piece" data-id="${k}" aria-pressed="${s.pending?.type === k}">${I(U.library[k][0])}${k}</button>`
                )
                .join('') +
              '</div>'
          )
        )
        .join('');
    }
    function layerList(hud) {
      const rows = E.rows.filter((r) => !!r.n.hud === hud && (!s.page || r.n.pageId === s.page)).reverse();
      const list = rows
        .map(({ n, a }) => {
          const title = a.label || E.mapping.item(n.capsuleId)?.title || n.type;
          const selected = s.selected.includes(E.key(n));
          const local = !!U.layer(E.c, n, s.scope);
          const controls =
            B('lock', a.locked ? 'lock' : 'unlock', '', E.key(n), a.locked ? '解锁' : '锁定', a.locked) +
            B('hide', a.hidden ? 'hidden' : 'eye', '', E.key(n), a.hidden ? '显示' : '隐藏', a.hidden);
          return `<div class="ui-layer" data-picked="${selected}" data-muted="${!!a.hidden}">
          <button type="button" data-ui="pick" data-id="${esc(E.key(n))}" aria-pressed="${selected}" title="${esc(title)}" ${n.parentId ? 'class="ui-child"' : ''}>
          ${I(n.graphic || U.glyph(n))}<span>${esc(title)}</span>${n.group ? I('group') : ''}${local ? '<i title="当前范围有调整"></i>' : ''}</button>
          ${controls}</div>`;
        })
        .join('');
      return part(
        (hud ? '界面图层' : '共享控件') + (rows.length ? '  ' + rows.length : ''),
        list || B('tab', 'plus', hud ? '添加 HUD' : '添加触屏控件', 'pieces'),
        hud ? B('tab', 'plus', '', 'pieces', '添加组件') : B('mapping', 'pad', '', '', '打开操作映射')
      );
    }
    function left() {
      if (s.tab === 'pieces') return E.section('pieces') + pieces();
      if (s.tab === 'assets') return E.section('assets');
      if (s.tab === 'library')
        return `<div class="ui-search">${I('search')}<input type="search" aria-label="搜索胶囊" id="ui-query" placeholder="搜索名称或标签" value="${esc(s.search)}"></div><div id="ui-catalogue">${catalogue()}</div>`;
      const { game, sheet, state } = E.c;
      return (
        `<div class="ui-context">${I('screen')}<strong>${s.page ? esc(U.pageName(E.c, s.page)) : '场景 HUD'}</strong><span>${esc(game?.name || '通用')}</span></div>` +
        (sheet.legacy ? part('', B('migration', 'report', '查看旧工程接入结果')) : '') +
        layerList(true) +
        (s.page ? E.section('pageTools') : layerList(false)) +
        (state.items.length
          ? part('胶囊库', chips(state.items.slice(0, 6)), B('tab', 'right', '', 'library', '查看全部胶囊'))
          : '') +
        part('', B('example', 'wave', '加入沉船示例'))
      );
    }
    function field(k, label = fieldNames[k], type = 'number', fallback = 0) {
      const { a, n } = row(),
        value = a[k] ?? fallback;
      const attrs = `data-ui-field="${k}" aria-label="${fieldNames[k]}"`;
      const input =
        type === 'check'
          ? `<input type="checkbox" ${attrs} ${value ? 'checked' : ''}>`
          : Array.isArray(type)
            ? `<select ${attrs}>${options(type, value)}</select>`
            : `<input type="${type}" ${attrs} ${type === 'number' ? 'step="any"' : ''} value="${esc(type === 'number' ? fmt(value) : value || fallback)}">`;
      const history = U.history(E.c, n, k);
      const local =
        s.scope === 'base'
          ? n.ownProps?.includes(k) && U.inheritable.includes(k)
          : history.find((r) => r.scope === s.scope);
      const revert = local ? B('revert', 'reset', '', k, '恢复' + fieldNames[k] + '继承') : '';
      const hint = history.map((o) => U.range[o.scope] + ' ' + displayValue(E.c, k, o.value)).join(' → ');
      return `<div class="ui-field" data-local="${!!local}" title="${esc(hint || fieldNames[k])}"><label><span>${label}</span>${input}</label>${revert}</div>`;
    }
    function alignment() {
      const cmds = { L: '左对齐', X: '水平居中', R: '右对齐', T: '顶端对齐', Y: '垂直居中', B: '底部对齐' };
      return (
        '<div class="ui-align">' +
        Object.entries(cmds)
          .map(([k, v]) => B('align', 'align' + k, '', k, v))
          .join('') +
        '</div>'
      );
    }
    function scopeSelect() {
      const n = main();
      return (
        selector('scope', '编辑范围', scopes(), s.scope) +
        (s.masked
          ? `<div class="ui-warning">由「${U.range[s.masked]}」覆盖 ${B('scope', 'arrow', '前往调整', s.masked)}</div>`
          : '') +
        (n
          ? pair(
              '继承自',
              `<span>${esc(n.hud ? E.c.sheet.name : E.c.scheme.name)}</span>` +
                B('history', 'layers', '查看来源')
            )
          : '')
      );
    }
    function right() {
      const r = row(),
        { design, game, sheet, scheme } = E.c,
        count = selected().length;
      const title = heading('属性', B('menu', 'more', '', '', '图层操作'));
      const note = s.pending
        ? `<p class="ui-note">点按画面放置「${esc(s.pending.type)}」。</p>` + B('cancel', 'close', '取消放置')
        : '';
      if (!r)
        return (
          title +
          part('', scopeSelect() + note) +
          part(
            '游戏场景',
            pair('当前', esc(game?.name || '通用')) +
              B('games', 'setup', '场景与操作') +
              B('gameAdd', 'plus', '新建')
          ) +
          part(
            '方案搭配',
            pair('界面', esc(sheet.name)) +
              pair('操作', esc(scheme.name)) +
              B('manage', 'layers', '管理方案') +
              B('mapping', 'pad', '操作映射')
          ) +
          part(
            '屏幕',
            pair('分辨率', E.d.w + ' × ' + E.d.h) +
              B('devices', 'screen', '设备与安全区') +
              B('background', 'photo', '底图')
          )
        );
      const { n, a } = r;
      const anchors =
        '<div class="ui-anchor">' +
        Array.from({ length: 9 }, (_, i) =>
          B(
            'anchor',
            '',
            '',
            i,
            ['左上', '中上', '右上', '左中', '中心', '右中', '左下', '中下', '右下'][i],
            i === (a.anchor ?? 4)
          )
        ).join('') +
        '</div>';
      const actions =
        B('duplicate', 'copy', '复制') +
        B(
          'group',
          'group',
          n.group ? '解组' : '组合',
          '',
          n.group ? '解组' : '组合',
          null,
          !n.group && count < 2
        ) +
        B('order', 'up', '上移', '1') +
        B('order', 'down', '下移', '-1') +
        B('remove', 'trash', '删除');
      const arrange =
        alignment() +
        (count > 2
          ? B('align', 'alignX', '水平等距', 'spaceX') + B('align', 'alignY', '垂直等距', 'spaceY')
          : '');
      const header =
        title +
        part(
          '',
          `<div class="ui-identity">${I(n.graphic || U.glyph(n))}<strong>${esc(count > 1 ? '已选 ' + count + ' 个图层' : a.label || a.type)}</strong>${gap}${B('lock', a.locked ? 'lock' : 'unlock', '', E.key(n), a.locked ? '解锁' : '锁定')}${B('hide', a.hidden ? 'hidden' : 'eye', '', E.key(n), a.hidden ? '显示' : '隐藏')}</div>`
        ) +
        part('', scopeSelect() + note);
      if (count > 1)
        return header + part('对齐与分布', arrange) + E.section('multi') + part('图层操作', actions);
      const who = E.mapping.item(n.capsuleId);
      const binding = n.hud
        ? selector(
            'capsule',
            '关联胶囊',
            [['', '未关联'], ...E.c.state.items.map((it) => [it.id, E.mapping.title(it.id)])],
            n.capsuleId || ''
          ) +
          (who ? B('locate', 'cap', who.title, who.id, '定位胶囊') : '') +
          (U.forms.includes(n.type) ? selector('format', '展示形式', U.forms, n.type) : '')
        : E.mapping.rows
            .filter((r) => r.platform === 'touch' && r.keys.some((k) => T.keys(n).includes(k)))
            .map((r) => pair(K.position(E.mapping, r), esc(K.describe(E.mapping, r))))
            .join('') + B('mapping', 'pad', '编辑输入绑定', n.id);
      const parentList = E.rows
        .filter((r) => r.n.type === '容器' && r.n !== n && r.n.pageId === n.pageId)
        .map((r) => [r.id, r.a.label || '容器']);
      const content =
        field('label', '名称', 'text', '') +
        (n.hud &&
        (sheet.legacy ||
          !['地图', '罗盘', '图片', '图标加文字', '容器', '矩形面板', '圆形图案', '线条'].includes(n.type))
          ? field('sample', '示例值', 'text', '')
          : '') +
        binding +
        (n.hud && s.scope !== 'base'
          ? '<p class="ui-note">' +
            [
              '关联胶囊',
              U.forms.includes(n.type) && '展示形式',
              (parentList.length || n.parentId) && '父容器'
            ]
              .filter(Boolean)
              .join('、') +
            '在各场景共用。</p>'
          : '');
      return (
        header +
        `<fieldset ${a.locked ? 'disabled' : ''}>` +
        part(
          '位置与尺寸',
          arrange +
            '<div class="ui-grid">' +
            ['x', 'y', 'w', 'h'].map((k) => field(k, k.toUpperCase())).join('') +
            field('angle', '旋转') +
            field('ratio', '锁定比例', 'check') +
            '</div>' +
            `<div class="ui-pin">${anchors}<div>${field('relative', '参考', [['safe', '安全区'], ['screen', '屏幕'], ...(n.parentId ? [['parent', '父容器']] : [])], 'safe')}${field('scale', '比例缩放', 'check')}</div></div>` +
            (n.hud && (parentList.length || n.parentId)
              ? selector('parent', '父容器', [['', '无'], ...parentList], E.parentKey(n) || '')
              : ''),
          B('size', 'sliders', '', '', '尺寸模式与上下限')
        ) +
        E.section('arrange', r) +
        part(n.hud ? '显示内容' : '共享控件', content) +
        E.section('data', r) +
        E.section('inspector', r) +
        part(
          '外观',
          field('alpha', '不透明度') +
            '<div class="ui-grid">' +
            field('color', '填色', 'color', '#64748b') +
            field('line', '描边', 'color', '#ffffff') +
            field('radius') +
            field('font') +
            (n.hud
              ? field('stroke', '线宽') +
                field('tint', '渐变色', 'color', '#13344c') +
                field('gradient', '渐变', 'check') +
                field('shadow', '阴影', 'check')
              : '') +
            '</div>' +
            field(
              'family',
              '字体',
              [
                ['sans', '黑体'],
                ['serif', '宋体'],
                ['mono', '等宽']
              ],
              'sans'
            ) +
            B('icon', 'photo', a.icon ? '替换图片' : '选择图片') +
            (a.icon ? B('noIcon', 'close', '移除图片') : '')
        ) +
        E.section('appearance', r) +
        part('图层操作', actions) +
        '</fieldset>'
      );
    }
    function empty() {
      return (
        '<h2>添加界面元素</h2><div>' +
        ['血条', '地图', '道具栏'].map((k) => B('insert', U.library[k][0], k, k)).join('') +
        '</div>' +
        B('example', 'wave', '使用沉船示例')
      );
    }
    function render() {
      const risks = E.issues();
      $('#ui-tools').innerHTML = tools();
      E.renderViews?.();
      $('#ui-actions').innerHTML = E.section('actions-' + s.view) || actions();
      $('#ui-tabs').innerHTML = Object.entries(categories)
        .map(([k, v]) => B('tab', '', v, k, v, s.tab === k))
        .join('');
      $('#ui-left').innerHTML = E.section('left-' + s.view) || left();
      $('#ui-right').innerHTML = E.section('right-' + s.view) || right();
      $('#ui-tabs').hidden = !!E.hideTabs?.();
      $('#ui-zoom').innerHTML = s.player
        ? B('player', 'close', '退出玩家视角')
        : B('zoom', 'minus', '', '-1', '缩小') +
          B('fit', '', Math.round(s.zoom * 100) + '%', '', '适应画面') +
          B('zoom', 'plus', '', '1', '放大') +
          sep +
          B('full', 'full', '', '', '全屏画布', E.area.classList.contains('ui-full'));
      $('#ui-status').innerHTML = s.pending
        ? `<span>点按放置 · ${esc(s.pending.type)}</span>${B('cancel', 'close', '取消')}`
        : B('drawer', 'layers', '图层', 'left') +
          selector(
            'input',
            '预览输入',
            [
              ['touch', '触屏'],
              ['keyboard', '键鼠'],
              ['gamepad', '手柄']
            ],
            s.input
          ) +
          gap +
          B('range', 'layers', scopes().find(([k]) => k === s.scope)?.[1]) +
          B('checks', risks.length ? 'warning' : 'checks', risks.length ? '检查 ' + risks.length : '检查') +
          B('drawer', 'setup', '属性', 'right');
    }
    Object.assign(E, { panels: render, catalogue, empty, scopes });
  }
  Object.assign(U, { panels, B, selector, names, part, pair, heading, fieldNames, fmt, displayValue, sizes });
})();
