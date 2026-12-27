'use strict';
(() => {
  const P = window.PG;
  const { btn, ib, check, input, row, note, select, esc, heading, pairs, form, bind, dialog } = P.ui;
  const contains = (v, key) =>
    !key ||
    String(v ?? '')
      .toLowerCase()
      .includes(key.trim().toLowerCase());
  P.modules.push((e) => {
    const { ui, actions } = e;
    const filterNode = (n) => {
      const q = ui.filter;
      if (!q) return true;
      const a = e.a,
        paths = a.paths(n.id);
      if ((q.starred && !n.favorite) || (q.capsuleId && n.capsuleId !== q.capsuleId)) return false;
      if (q.mode && !paths.some((p) => p.mode === q.mode)) return false;
      if (
        q.cost &&
        !paths.some((p) => a.costs(p.id).some((c) => contains(e.targetTitle('growthCosts', c), q.cost)))
      )
        return false;
      if (q.effect && !a.effects(n.id).some((r) => contains(e.effectText(r), q.effect))) return false;
      if (
        q.text &&
        !contains(
          [
            n.name,
            n.notes,
            a.caption('growthGraphs', n.graphId),
            a.caption('items', n.capsuleId),
            ...paths.map((p) => p.name)
          ].join(' '),
          q.text
        )
      )
        return false;
      if (
        q.pending &&
        ![
          n,
          ...a.effects(n.id),
          ...a.everyPath(n.id).flatMap((p) => [...a.conditions(p.id), ...a.costs(p.id)])
        ].some((r) => r.pending)
      )
        return false;
      return e.extraFilters?.every((fn) => fn(n, q)) !== false;
    };
    e.extraFilters = [];
    e.filterFields = [];
    function filters() {
      const q = ui.filter || {};
      form(
        '筛选成长项',
        input('text', '名称、成长图或备注', q.text || '') +
          row(
            select('capsuleId', '关联胶囊', [['', '全部胶囊'], ...pairs(e.s.items)], q.capsuleId || ''),
            select('mode', '取得方式', [['', '不限'], ...Object.entries(P.modes)], q.mode || '')
          ) +
          row(input('cost', '消耗的资源', q.cost || ''), input('effect', '取得效果', q.effect || '')) +
          row(check('starred', '只看收藏', q.starred), check('pending', '有待解析引用', q.pending)) +
          e.filterFields.map((fn) => fn(q)).join('') +
          note('目录和数据表只列出符合条件的项。成长图保留位置并淡化其余项。'),
        (v, op) => {
          ui.filter = op === 'clear' ? null : Object.fromEntries(Object.entries(v).filter(([, x]) => !!x));
          ui.tab = 'items';
          ui.search = '';
          e.render();
        },
        [
          ['apply', '应用筛选'],
          ['clear', '清除筛选']
        ]
      );
    }
    function capture() {
      if (!e.item || ui.selected.size !== 1) return;
      ui.recent = [e.item.id, ...(ui.recent || []).filter((k) => k !== e.item.id)].slice(0, 14);
    }
    const map = document.createElement('canvas');
    map.className = 'pg-overview';
    map.hidden = true;
    map.setAttribute('aria-label', '缩略地图，点按以定位');
    map.setAttribute('role', 'img');
    e.board.append(map);
    function mapBounds() {
      const b = P.bounds(e.nodes);
      const scale = Math.min((map.clientWidth - 12) / b.w, (map.clientHeight - 12) / b.h);
      return {
        scale,
        x: (map.clientWidth - b.w * scale) / 2 - b.x * scale,
        y: (map.clientHeight - b.h * scale) / 2 - b.y * scale
      };
    }
    function paint(g, p) {
      map.hidden = !ui.map || !e.nodes.length;
      if (map.hidden) return;
      const w = map.clientWidth,
        h = map.clientHeight,
        dpr = Math.min(devicePixelRatio, 2);
      if (!w || !h) return;
      if (map.width !== Math.round(w * dpr) || map.height !== Math.round(h * dpr)) {
        map.width = Math.round(w * dpr);
        map.height = Math.round(h * dpr);
      }
      const c = map.getContext('2d'),
        { x, y, scale } = mapBounds();
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      const style = getComputedStyle(map),
        accent = style.getPropertyValue('--accent'),
        muted = style.getPropertyValue('--border-strong');
      for (const n of e.nodes) {
        c.fillStyle = ui.selected.has(n.id) ? accent : muted;
        c.fillRect(
          n.x * scale + x,
          n.y * scale + y,
          Math.max(2, P.width * scale),
          Math.max(1.5, P.height * scale)
        );
      }
      c.strokeStyle = accent;
      c.lineWidth = 1.5;
      const factor = scale / p.z;
      c.strokeRect(
        x - p.x * factor,
        y - p.y * factor,
        e.board.clientWidth * factor,
        e.board.clientHeight * factor
      );
    }
    map.onpointerdown = (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      map.setPointerCapture(ev.pointerId);
      const go = (event) => {
        const box = map.getBoundingClientRect(),
          { x, y, scale } = mapBounds(),
          z = e.pose().z;
        e.setPose({
          x: e.board.clientWidth / 2 - ((event.clientX - box.left - x) / scale) * z,
          y: e.board.clientHeight / 2 - ((event.clientY - box.top - y) / scale) * z,
          z
        });
      };
      go(ev);
      map.onpointermove = go;
      map.onlostpointercapture = () => (map.onpointermove = null);
    };
    function bookmark() {
      const filter = { ...ui.filter },
        capsuleId = filter.capsuleId || '';
      delete filter.capsuleId;
      const pose = { ...e.pose() },
        density = ui.density,
        graphId = ui.graphId;
      form(
        '保存位置与显示方案',
        input('name', '书签名称', e.item?.name || e.graph.name, 'text', '', 'required') +
          note('保留当前位置、缩放、信息密度和已应用的筛选条件。'),
        (v) => {
          if (!P.valid(v.name)) return '请填写书签名称';
          e.edit((d) =>
            d.growthBookmarks.push(
              P.create('growthBookmarks', { name: v.name.trim(), pose, density, graphId, filter, capsuleId })
            )
          );
        },
        '保存'
      );
    }
    function travel(id) {
      const b = e.a.growthBookmarks.get(id);
      if (!b) return;
      ui.past.push({
        id: ui.graphId,
        pose: { ...e.pose() },
        selected: [...ui.selected],
        view: ui.view,
        filter: ui.filter,
        density: ui.density
      });
      ui.poses.set(b.graphId, { ...b.pose });
      ui.filter = { ...b.filter, capsuleId: b.capsuleId || '' };
      ui.density = b.density;
      ui.view = 'graph';
      e.open(b.graphId);
    }
    function navigate() {
      const a = e.a,
        marks = e.d.growthBookmarks;
      const jumps = (nodes) =>
        nodes
          .map((n) =>
            btn('go', a.caption('growthGraphs', n.graphId) + ' / ' + n.name, 'focus', n.id, 'pg-wide pg-flat')
          )
          .join('');
      const d = dialog(
        '成长图导航',
        row(
          btn('filter', '筛选', 'search'),
          btn('map', ui.map ? '关闭缩略图' : '缩略地图', 'map'),
          btn('mark', '存书签', 'bookmark')
        ) +
          (e.item
            ? heading('高亮路线') +
              row(
                btn('trace', '全部前置', '', 'up'),
                btn('trace', '全部后续', '', 'down'),
                btn('trace', '两项之间', '', 'between')
              ) +
              (e.item.capsuleId ? btn('trace', '同一胶囊的使用位置', 'capsule', 'shared', 'pg-wide') : '')
            : '') +
          (ui.trace ? btn('trace', '取消高亮', '', 'clear', 'pg-wide') : '') +
          heading('位置与显示方案') +
          (marks
            .map((b) =>
              row(
                btn('open', b.name, 'bookmark', b.id, 'pg-wide pg-flat'),
                ib('erase', '删除书签', 'remove', b.id)
              )
            )
            .join('') || note('在图中找到需要保留的位置，点「存书签」。')) +
          heading('收藏') +
          (jumps(e.d.growthItems.filter((n) => n.favorite)) || note('选中成长项可收藏。')) +
          heading('最近访问') +
          (jumps((ui.recent || []).map((k) => a.growthItems.get(k)).filter(Boolean)) ||
            note('尚未访问成长项。'))
      );
      const close = (fn) => (id) => {
        d.close();
        fn(id);
      };
      bind(d, {
        go: close(e.jump),
        filter: close(filters),
        open: close(travel),
        map: close(actions.toggleMap),
        mark: close(bookmark),
        erase: close((id) =>
          form(
            '删除位置书签',
            note(a.growthBookmarks.get(id).name),
            () => e.edit((d) => P.removeRows(d, { growthBookmarks: new Set([id]) })),
            '删除'
          )
        ),
        trace: close(trace)
      });
    }
    function trace(mode) {
      const a = e.a,
        n = e.item;
      const show = (keys, title) => {
        ui.trace = keys;
        e.render();
        if (!keys.size) {
          ui.trace = null;
          e.render();
          return e.toast('两项之间没有依赖路径');
        }
        ui.tab = 'items';
        ui.search = '';
        e.library();
        e.hint(title + ' · ' + keys.size + ' 项。点「清除高亮」恢复。');
      };
      if (mode === 'clear') {
        ui.trace = null;
        e.hint();
        e.render();
        return;
      }
      if (!n) return;
      if (mode === 'shared')
        return show(
          new Set(
            a
              .uses('items', n.capsuleId)
              .map((r) => r.item?.id)
              .filter(Boolean)
          ),
          '共用胶囊'
        );
      if (mode === 'between')
        return form(
          '高亮两项间的路径',
          select('from', '前置', e.targets('growthItems'), [...ui.selected][0]) +
            select('to', '后续', e.targets('growthItems'), n.id),
          (v) => {
            if (v.from === v.to) return '请选择两项不同的进展';
            const down = P.trace(a, [v.from], true),
              up = P.trace(a, [v.to]);
            show(new Set([...down].filter((key) => up.has(key))), '依赖路径');
          },
          '高亮'
        );
      show(P.trace(a, [n.id], mode === 'down'), mode === 'down' ? '全部后续' : '全部前置');
    }
    e.captureSelection = capture;
    e.filterNode = (n) => filterNode(n) && (!ui.trace || ui.trace.has(n.id));
    e.dim = (n) => !e.filterNode(n);
    e.itemTools = () =>
      row(btn('filters', '筛选', 'search'), btn('navigate', '收藏与书签', 'bookmark')) +
      (ui.filter && Object.values(ui.filter).some(Boolean)
        ? btn('clearFilters', '清除筛选', 'close', '', 'pg-wide')
        : '') +
      (ui.trace ? btn('trace', '清除高亮', 'close', 'clear', 'pg-wide') : '');
    e.top.push(
      () =>
        btn('navigate', '导航', 'map', '', '', '导航') +
        (ui.trace ? btn('trace', '清除高亮', 'close', 'clear', '', '清除高亮') : '')
    );
    e.sections.push((n) =>
      row(
        btn('favorite', n.favorite ? '取消收藏' : '收藏', 'star', n.id),
        btn('navigate', '高亮路线', 'link')
      )
    );
    e.paintOverlay = paint;
    e.contextMenu = (n) =>
      btn('favorite', n.favorite ? '取消收藏' : '收藏', 'star', n.id) +
      btn('trace', '高亮全部后续', 'link', 'down');
    Object.assign(actions, {
      navigate,
      filters,
      trace,
      bookmark,
      toggleMap: () => {
        ui.map = !ui.map;
        e.invalidate();
      },
      clearFilters: () => {
        ui.filter = null;
        e.render();
      },
      favorite: (id) =>
        e.edit(() => {
          const n = e.a.growthItems.get(id);
          n.favorite = !n.favorite;
        })
    });
  });
})();
