'use strict';
(() => {
  const L = window.LD,
    { $, esc, options } = K;
  const {
    btn,
    ib,
    check,
    field,
    select,
    row,
    note,
    pairs,
    primary,
    section,
    divider,
    dismiss,
    form,
    request,
    bind,
    dialog,
    compact
  } = L;
  const tools = {
    select: ['选择', 'point'],
    lasso: ['套索', 'multi'],
    pan: ['平移', 'pan'],
    room: ['房间', 'room'],
    wall: ['墙体', 'wall'],
    floor: ['地面', 'map'],
    area: ['区域', 'region'],
    areaPath: ['多边形区域', 'polygon'],
    rect: ['矩形', 'rect'],
    ellipse: ['椭圆', 'circle'],
    polygon: ['多边形', 'polygon'],
    line: ['直线', 'line'],
    polyline: ['折线', 'route'],
    curve: ['曲线', 'route'],
    pen: ['自由笔', 'tool'],
    arrow: ['箭头', 'arrow'],
    place: ['放置', 'capsule'],
    text: ['文本', 'text'],
    pin: ['图钉', 'pin'],
    note: ['引线标注', 'link'],
    dimension: ['尺寸线', 'measure'],
    image: ['图片', 'tiles'],
    background: ['底图', 'layers'],
    ruler: ['测距', 'measure'],
    angle: ['量角', 'line'],
    surface: ['面积', 'polygon'],
    boundary: ['关卡边界', 'region'],
    boundaryPath: ['多边形边界', 'polygon'],
    calibrate: ['校准底图', 'measure'],
    position: ['布置位置', 'pin']
  };
  const groups = [
    ['选择', 'select', 'lasso'],
    ['平移', 'pan'],
    ['房间', 'room', 'floor'],
    ['墙体', 'wall'],
    ['区域', 'area', 'areaPath'],
    ['形状', 'rect', 'ellipse', 'polygon'],
    ['线条', 'line', 'polyline', 'curve', 'pen', 'arrow'],
    ['放置', 'place'],
    ['标注', 'text', 'pin', 'note', 'dimension', 'image', 'background'],
    ['测量', 'ruler', 'angle', 'surface'],
    ['边界', 'boundary', 'boundaryPath']
  ];
  const tabs = { library: '胶囊库', tree: '层级', layers: '图层' };
  const on = (v) => (v ? 'is-on' : '');
  const toggle = (key, label, icon, ui) =>
    btn('toggle', label, icon, key, on(ui[key]), '', `aria-pressed="${!!ui[key]}"`);
  function preserve(root, html) {
    const top = root.scrollTop,
      scrolls = [...root.querySelectorAll('.ld-scroll')].map((n) => n.scrollTop);
    const saved = new Map(
      [...root.querySelectorAll('details[data-part]')].map((n) => [n.dataset.part, n.open])
    );
    root.innerHTML = html;
    for (const el of root.querySelectorAll('details[data-part]'))
      if (saved.has(el.dataset.part)) el.open = saved.get(el.dataset.part);
    root.scrollTop = top;
    root.querySelectorAll('.ld-scroll').forEach((el, i) => (el.scrollTop = scrolls[i] || 0));
  }
  function toolMenu(e, group) {
    const items = group ? [group] : groups;
    const d = dialog(
      '关卡工具',
      items
        .map(
          ([name, ...list]) =>
            divider(name) + row(...list.map((k) => btn('tool', ...tools[k], k, on(e.ui.tool === k))))
        )
        .join('') + row(btn('settings', '关卡设置', 'sliders'), btn('newFloor', '新增空间层', 'layers')),
      'ld-small'
    );
    bind(
      d,
      {
        tool: (k) => {
          d.close();
          e.tool(k);
        },
        settings: () => {
          d.close();
          e.actions.settings();
        },
        newFloor: () => {
          d.close();
          e.actions.newFloor();
        }
      },
      {}
    );
  }
  function install(e) {
    const { ui, actions, changes } = e;
    const left = $('#ld-left'),
      touch = $('#ld-touch'),
      empty = $('#ld-empty'),
      palette = $('#ld-palette'),
      status = $('#ld-status'),
      opt = $('#ld-options');
    e.chrome = () => {
      const sc = e.sc,
        level = sc.level,
        sel = e.picked(),
        single = sel.length === 1 ? sel[0] : null;
      const { tool } = ui;
      e.bar.innerHTML =
        ib('manage', 'list', '管理关卡') +
        (level
          ? select('level', '关卡', pairs(sc.d.levels), level.id, '', true) +
            (e.views?.() || '') +
            select('floor', '空间层', pairs(sc.floors), ui.floorId, '', true) +
            ib('newFloor', 'add', '新增空间层') +
            '<span class="ld-fill"></span>' +
            (e.modes?.() || '') +
            btn('outputs', '导出图纸', 'map', '', '', '导出图纸') +
            ib('settings', 'sliders', '关卡设置')
          : primary('newLevel', '新建关卡', 'add'));
      empty.hidden = !!level;
      palette.hidden = !level;
      e.area.dataset.view = ui.view;
      e.bar.dataset.view = ui.view;
      status.hidden = !level;
      opt.hidden = !level;
      if (!level) {
        empty.innerHTML = `<strong>还没有关卡</strong>${note('新建一张关卡，就能放置胶囊库中的敌人和构件。')}${row(primary('newLevel', '新建关卡', 'add'), btn('sample', '预览沉船样本', 'map'))}`;
        touch.hidden = true;
        return;
      }
      touch.hidden = false;
      e.board.dataset.tool = tool;
      const group = groups.find((g) => g.slice(1).includes(tool));
      palette.innerHTML =
        e.viewPalette?.() ||
        groups
          .map(([name, ...keys], i) => {
            const k = ui.subtools[name] || keys[0];
            return btn(
              'groupTool',
              name,
              tools[k][1],
              i,
              on(group?.[0] === name) + (keys.length > 1 ? ' ld-more' : ''),
              keys.map((k) => tools[k][0]).join(' / ')
            );
          })
          .join('');
      const optionsFor = () => {
        if (group?.length > 2)
          return select(
            'tool',
            '工具',
            group.slice(1).map((k) => [k, tools[k][0]]),
            tool,
            '',
            true
          );
        return '<strong>' + esc(tools[tool]?.[0] || tool) + '</strong>';
      };
      let controls = optionsFor();
      if (tool === 'select' || tool === 'lasso')
        controls +=
          check('toggle', '多选', ui.multi, 'multi') +
          check('toggle', '名称', ui.names, 'names') +
          check('toggle', '占地', ui.footprints, 'footprints');
      if (tool === 'place')
        controls +=
          select('cap', '放置胶囊', pairs(sc.s.items), ui.cap, '', true) +
          check('toggle', '连续放置', ui.continuous, 'continuous');
      if (tool === 'wall')
        controls += field('thickness', '墙厚', ui.thickness, 'number', 'min="0.001"') + esc(level.unit);
      if (['rect', 'polygon', 'ellipse', 'room', 'line', 'wall', 'floor'].includes(tool))
        controls += select('drawUse', '空间用途', L.uses, ui.drawUse, '', true);
      if (tool === 'calibrate') controls += note('依次点选已知距离的两端');
      if (ui.points.length) controls += btn('finish', '完成', 'check') + btn('popPoint', '退一点', 'undo');
      if (tool !== 'select') controls += ib('cancel', 'close', '取消操作');
      if ((tool === 'select' || tool === 'lasso') && sel.length) {
        controls +=
          '<span class="ld-fill"></span><span class="ld-truncate">' +
          esc(single ? sc.name(single) : '选中 ' + sel.length + ' 项') +
          '</span>' +
          ib('duplicate', 'copy', '复制所选') +
          ib('remove', 'remove', '从关卡移除', '', 'danger') +
          ib('right', 'sliders', '编辑属性');
      }
      if (!sel.length && tool === 'select')
        controls +=
          '<span class="ld-fill"></span>' +
          ib('background', 'layers', '添加底图') +
          ib('settings', 'sliders', '关卡设置');
      if (ui.pastViews.length) controls = ib('back', 'back', '返回上个位置') + controls;
      opt.innerHTML = e.viewOptions?.() || controls + (e.extraControls?.() || '');
      status.innerHTML =
        ib('zoom', 'minus', '缩小', 1 / 1.2) +
        '<button data-ld="zoomReset" class="ld-btn ld-numeric" title="重置缩放" id="ld-percent"></button>' +
        ib('zoom', 'add', '放大', 1.2) +
        ib('fit', 'fit', '聚焦所选或适应整关') +
        '<span id="ld-pos" class="ld-numeric"></span><span class="ld-fill"></span><span id="ld-size"></span>' +
        toggle('grid', '网格', 'grid', ui) +
        toggle('snap', '吸附', 'magnet', ui);
      touch.innerHTML =
        e.viewTouch?.() ||
        btn('left', tabs[ui.tab] || '胶囊库', 'capsule') +
          btn('tools', '工具', 'tool') +
          toggle('multi', '多选', 'multi', ui) +
          (tool !== 'select'
            ? btn('finish', '完成', 'check') + btn('cancel', '取消', 'close')
            : btn('manage', '关卡', 'map') + btn('right', '属性', 'sliders'));
      e.status = (c) => {
        const p = $('#ld-pos');
        if (!p) return;
        const point = ui.cursor || (single && L.placed(single) && L.xy(single)) || [c.x, c.y];
        const set = (el, txt) => {
          if (el.textContent !== txt) el.textContent = txt;
        };
        set($('#ld-percent'), Math.round(((c.z * (ui.view === 'plane' ? level.grid : 1)) / 16) * 100) + '%');
        if (ui.view !== 'plane') {
          set(p, '');
          set($('#ld-size'), e.viewStatus?.() || '');
          return;
        }
        set(p, 'X ' + L.fmt(point[0]) + '  Y ' + L.fmt(point[1]) + ' ' + level.unit);
        set(
          $('#ld-size'),
          (single ? L.fmt(single.w) + ' × ' + L.fmt(single.h) + ' ' + level.unit + '  ' : '') +
            (sel.length ? '选中 ' + sel.length + ' 项' : '每格 ' + level.grid + ' ' + level.unit)
        );
      };
    };
    function library() {
      const { s, d, items, groups, floors } = e.sc;
      const counts = new Map(),
        ids = new Set(floors.map((f) => f.id));
      for (const o of d.objects)
        if (o.kind === 'instance' && ids.has(o.floorId))
          counts.set(o.capsuleId, (counts.get(o.capsuleId) || 0) + 1);
      const recent = d.recent || [],
        favorites = d.favorites || [];
      const queries = ui.search
        .toLowerCase()
        .split(/[\s#]+/)
        .filter(Boolean);
      const list = s.items.filter((i) => {
        const words = [i.title, groups.get(i.groupId)?.name, ...i.tags].join(' ').toLowerCase();
        return (
          queries.every((q) => words.includes(q)) &&
          (!ui.filter ||
            (ui.filter === 'used'
              ? counts.has(i.id)
              : ui.filter === 'fav'
                ? favorites.includes(i.id)
                : ui.filter === 'recent'
                  ? recent.includes(i.id)
                  : ui.filter === i.groupId))
        );
      });
      const entry = (i) => {
        const a = L.def(i, groups.get(i.groupId)?.color),
          n = counts.get(i.id) || 0;
        const img = a.imageId && e.sc.media.get(a.imageId)?.data;
        const glyph =
          img && a.display === 'image'
            ? '<img class="ld-symbol" alt="" src="' + img + '">'
            : L.symbol(a.glyph, a.color);
        return `<div class="ld-card ${on(ui.cap === i.id && ui.tool === 'place')}" data-item="${esc(i.id)}" draggable="true"><button data-ld="cap" data-val="${esc(i.id)}" title="${esc(i.title)}" class="ld-name">${glyph}<span>${esc(i.title || '未命名胶囊')}</span></button>${ib('favorite', 'star', favorites.includes(i.id) ? '取消收藏' : '收藏胶囊', i.id, favorites.includes(i.id) ? 'ld-fav' : '')}${btn('uses', String(n), '', i.id, 'ld-count', '查看 ' + i.title + ' 的 ' + n + ' 个关卡实例')}</div>`;
      };
      const names =
        ui.filter === 'recent'
          ? [{ name: '最近使用', members: recent.map((id) => items.get(id)).filter((i) => list.includes(i)) }]
          : [...s.groups, { name: '未分组', id: null }].map((g) => ({
              name: g.name,
              members: list.filter((i) => (i.groupId ?? null) === g.id)
            }));
      const html = names
        .filter((g) => g.members.length)
        .map(
          (g) =>
            divider(g.name + '  ' + g.members.length) +
            `<div class="ld-cards ${ui.tiles ? 'ld-tiles' : ''}">${g.members.map(entry).join('')}</div>`
        )
        .join('');
      return `<div class="ld-padded">${divider('本关实例 ' + [...counts.values()].reduce((a, b) => a + b, 0), primary('newItem', '新建胶囊', 'add'))}<input id="ld-search" type="search" class="field-input" placeholder="搜索名称、分组或 #标签" aria-label="搜索关卡胶囊库" value="${esc(ui.search)}">${row(select('filter', '筛选胶囊', [['', '全部胶囊'], ['used', '本关已用'], ['fav', '收藏'], ['recent', '最近使用'], ...pairs(s.groups)], ui.filter, '', true), ib('toggle', ui.tiles ? 'list' : 'tiles', '切换缩略图和列表', 'tiles'))}${note(compact() ? '点胶囊后在图上放置，点数量定位。' : '拖到画布新增实例，点数量逐个定位。')}</div><div class="ld-scroll ld-padded">${html || note(s.items.length ? '没有匹配的胶囊。' : '可以先画关卡，也可以在这里新建胶囊。')}</div>`;
    }
    e.left = () => {
      const content =
        ui.tab === 'library'
          ? library()
          : ui.tab === 'layers'
            ? e.layerPanel()
            : ui.tab === 'tree'
              ? e.tree()
              : e.otherTab?.();
      preserve(
        left,
        `<div class="ld-tabs">${Object.entries(tabs)
          .map(([k, v]) => btn('tab', v, '', k, on(ui.tab === k)))
          .join('')}${dismiss()}</div>${content || ''}`
      );
      e.afterLeft?.();
      const search = $('#ld-search');
      if (search)
        search.oninput = () => {
          const p = search.selectionStart;
          ui.search = search.value;
          e.left();
          const next = $('#ld-search');
          next.focus();
          next.setSelectionRange(p, p);
        };
    };
    left.addEventListener('dragstart', (ev) => {
      const el = ev.target.closest('[data-item],[data-tree],[data-layer]');
      if (!el) return;
      ev.dataTransfer.setData(
        'application/x-kapsule',
        JSON.stringify({ item: el.dataset.item, object: el.dataset.tree, layer: el.dataset.layer })
      );
      ev.dataTransfer.effectAllowed = el.dataset.item ? 'copy' : 'move';
    });
    Object.assign(actions, {
      tab: (v) => {
        ui.tab = v;
        e.left();
      },
      tools: () => toolMenu(e),
      groupTool: (i) => {
        const group = groups[i],
          key = ui.subtools[group[0]] || group[1];
        if (group.length > 2 && ui.tool === key) toolMenu(e, group);
        else e.tool(key);
      },
      cap: (id) => {
        if (!e.sc.level) return actions.newLevel(id);
        ui.cap = id;
        e.tool('place');
      },
      favorite: (id) =>
        e.edit(
          (d) => {
            const list = (d.favorites ??= []);
            if (list.includes(id)) list.splice(list.indexOf(id), 1);
            else list.push(id);
          },
          '',
          false
        ),
      zoomReset: () => e.zoom(16 / e.sc.level.grid / e.camera().z),
      outputs: () => {
        const d = dialog(
          '导出当前空间层',
          note(e.sc.level.name + ' · ' + e.sc.floor.name) +
            row(primary('file', '下载 PNG', '', 'png'), btn('file', '下载 SVG', '', 'svg')),
          'ld-small'
        );
        bind(
          d,
          {
            file: (format) => {
              d.close();
              actions.export(format);
            }
          },
          {}
        );
      }
    });
    Object.assign(changes, {
      filter: (v) => {
        ui.filter = v;
        e.left();
      },
      cap: actions.cap,
      tool: (k) => e.tool(k),
      drawUse: (v) => {
        ui.drawUse = v;
      },
      thickness: (v) => {
        ui.thickness = v;
      }
    });
  }
  L.modules.push(install);
  Object.assign(L, { tools, toolGroups: groups, tabs, on, toggle, preserve });
})();
