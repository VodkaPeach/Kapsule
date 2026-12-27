'use strict';
(() => {
  const E = window.EC,
    U = E.ui,
    B = E.labUI,
    F = E.forms,
    { esc } = K;
  const { button, select, choose, field, line, duo, details, submit, note, uid } = B;
  const range = (nodes) => {
    const x = Math.min(...nodes.map((n) => n.x)),
      y = Math.min(...nodes.map((n) => n.y));
    return {
      x,
      y,
      w: Math.max(...nodes.map((n) => n.x)) + 178 - x,
      h: Math.max(...nodes.map((n) => n.y)) + 102 - y
    };
  };
  E.zoneHtml = (v, data) => {
    const zones = [];
    for (const [z, rows] of data.zones) {
      const { x, y, w, h } = range(rows);
      zones.push(
        '<section class="ec-zone ec-zone-' +
          (z.tone || 'gray') +
          '" data-ec-zone="' +
          esc(z.id) +
          '" style="left:' +
          (x - 18) +
          'px;top:' +
          (y - 40) +
          'px;width:' +
          (z.collapsed ? 215 : w + 36) +
          'px;height:' +
          (z.collapsed ? 40 : h + 58) +
          'px">' +
          button(
            'map-collapse',
            (z.collapsed ? '▸ ' : '▾ ') + z.name + ' · ' + rows.length,
            z.id,
            'ec-link',
            'aria-expanded="' + !z.collapsed + '"'
          ) +
          '</section>'
      );
    }
    return zones.join('');
  };
  const defaults = (v) => ({
    open: true,
    kind: '',
    resource: '',
    zone: '',
    q: '',
    mode: '',
    from: '',
    to: '',
    mini: v.mapView?.mini,
    labels: v.mapView?.labels
  });
  const selected = (v, nodes) =>
    nodes.find((n) => n.id === v.sel?.nodeId) ||
    nodes.find((n) => E.nodeKey(n) === (v.sel?.k === 'ecStocks' ? 's' : 'r') + v.sel?.id);
  function options(v, data) {
    const sc = v.sc,
      d = v.d,
      view = v.mapView,
      zones = E.owned(sc, 'ecZones');
    const n = selected(v, data.filtered);
    const objects = [
      ...sc.stocks.map((s) => ['s' + s.id, '库存 · ' + s.name]),
      ...sc.rules.map((r) => ['r' + r.id, '规则 · ' + r.name])
    ];
    const resources = d.ecResources.map((r) => [r.id, E.display(sc.m, 'ecResources', r)]);
    const filter =
      duo(
        choose(
          'kind',
          '显示',
          { '': '全部', stocks: '只看库存', rules: '只看规则', favorite: '只看收藏' },
          view.kind
        ),
        choose('resource', '资源', F.blank(resources, '全部资源'), view.resource)
      ) +
      duo(
        choose('zone', '所在区域', F.blank(F.pairs(zones), '全部区域'), view.zone),
        choose('labels', '连线文字', { '': '数量', full: '资源与单位', none: '隐藏' }, view.labels)
      ) +
      field('q', '名称或标签', view.q, 'type="search" placeholder="输入关键词"') +
      choose(
        'mode',
        '相关路径',
        { '': '不限', up: '上游', down: '下游', both: '上下游', path: '两个对象之间' },
        view.mode
      ) +
      duo(
        choose('from', '起点或当前对象', F.blank(objects, '选择对象'), view.from || (n && E.nodeKey(n))),
        choose('to', '终点', F.blank(objects, '选择对象'), view.to)
      ) +
      line(
        '<button type="submit" class="ec-btn ec-primary">仅显示匹配项</button>' +
          button('map-clear', '清除筛选')
      );
    const selectedTitle = n
      ? E.display(
          sc.m,
          n.stockId ? 'ecStocks' : 'ecRules',
          sc.m[n.stockId ? 'ecStocks' : 'ecRules'].get(n.stockId || n.ruleId)
        )
      : '';
    const node = n
      ? '<form data-lab-form="mapNode" data-node-id="' +
        esc(n.id) +
        '">' +
        E.opFields.fields(v, 'ecNodes', n, 'zoneId tags') +
        line(F.check('locked', '锁定位置', n.locked) + F.check('favorite', '收藏展示', n.favorite)) +
        line('<button type="submit" class="ec-btn">保存展示设置</button>') +
        '</form>'
      : note('先在图中选择一个库存或规则。');
    return (
      '<div class="ec-head"><h3>整理流向图 · ' +
      data.filtered.length +
      ' 处</h3><span class="ec-fill"></span>' +
      button('map-toggle', '收起') +
      '</div>' +
      '<div class="ec-map-scroll">' +
      line(
        button('map-toggle-mini', view.mini ? '隐藏缩略图' : '显示缩略图') +
          button('op-add', '新建区域', '', '', 'data-k="ecZones"')
      ) +
      details('选中展示' + (selectedTitle ? ' · ' + selectedTitle : ''), node, !!n) +
      details(
        '筛选与路径',
        '<form data-lab-form="mapFilter">' + filter + '</form>',
        !n || !!(view.mode || view.q || view.kind || view.resource || view.zone)
      ) +
      details(
        '整理当前显示的对象',
        line(
          button('map-lay', '自动布局', 'layout') +
            button('map-lay', '纵向对齐', 'vertical') +
            button('map-lay', '横向对齐', 'horizontal')
        ) +
          (zones.length
            ? '<form data-lab-form="mapGroup">' +
              choose('zoneId', '将可见展示移到', F.blank(F.pairs(zones), '移出区域')) +
              line('<button type="submit" class="ec-btn">应用分组</button>') +
              '</form>'
            : '') +
          note('锁定位置的展示保持原位。'),
        true
      ) +
      (zones.length
        ? details(
            '所有区域',
            zones
              .map((z) =>
                line(
                  button('map-collapse', (z.collapsed ? '展开 ' : '折叠 ') + z.name, z.id) +
                    B.nav('ecZones', z.id, '设置')
                )
              )
              .join(''),
            true
          )
        : '') +
      '</div>'
    );
  }
  function map(v, data, stage) {
    let box = stage.querySelector('#ec-minimap');
    if (!v.mapView.mini || !data.nodes.length) {
      box?.remove();
      return;
    }
    if (!box) {
      box = document.createElement('button');
      box.type = 'button';
      box.id = 'ec-minimap';
      box.title = '点选缩略图定位';
      stage.append(box);
    }
    const { x, y, w, h } = range(data.nodes),
      scale = Math.min(155 / w, 100 / h);
    const width = Math.round(w * scale),
      height = Math.round(h * scale);
    box._bounds = { x, y, w, h };
    box.innerHTML =
      '<svg width="' +
      width +
      '" height="' +
      height +
      '" viewBox="' +
      [x, y, w, h].join(' ') +
      '" preserveAspectRatio="none">' +
      data.nodes
        .map(
          (a) =>
            '<rect x="' +
            a.x +
            '" y="' +
            a.y +
            '" width="178" height="102" rx="12" fill="var(--ec-c' +
            a.color +
            ')" opacity="' +
            (a.id && a.id === v.sel?.nodeId ? '1' : '.52') +
            '"/>'
        )
        .join('') +
      '<rect class="ec-map-window" fill="transparent" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
  }
  E.drawMap = (v, data, stage) => {
    map(v, data, stage);
    let tools = stage.querySelector('#ec-map-tools');
    if (!v.mapView.open) {
      tools?.remove();
      return;
    }
    if (!tools) {
      tools = document.createElement('aside');
      tools.id = 'ec-map-tools';
      stage.append(tools);
    }
    const scroll = tools.querySelector('.ec-map-scroll')?.scrollTop || 0;
    tools.innerHTML = options(v, data);
    tools.querySelector('.ec-map-scroll').scrollTop = scroll;
  };
  E.moveMap = (stage, pose) => {
    const frame = stage.querySelector('.ec-map-window');
    if (!frame) return;
    for (const [k, value] of Object.entries({
      x: -pose.x,
      y: -pose.y,
      width: stage.clientWidth,
      height: stage.clientHeight
    }))
      frame.setAttribute(k, String(value / pose.z));
  };

  B.parts.push((L) => {
    const { v, graph, stage, actions, forms, discard, save } = L;
    const ids = () =>
      new Set(
        E.graphSelection(v.sc, v.mapView, v.flowIndex)
          .filter((n) => !v.sc.m.ecZones.get(n.zoneId)?.collapsed)
          .map((n) => n.id)
      );
    const apply = (fn, message) => {
      if (discard()) save((s, d) => fn(d), v.sel, { layout: true, message });
    };
    actions['map-toggle'] = () => {
      v.mapView.open = !v.mapView.open;
      graph.render();
    };
    actions['map-toggle-mini'] = () => {
      v.mapView.mini = !v.mapView.mini;
      graph.render();
    };
    actions['map-clear'] = () => {
      v.mapView = defaults(v);
      graph.render();
      graph.fit();
    };
    actions['map-collapse'] = (id) =>
      apply((d) => {
        const z = d.ecZones.find((q) => q.id === id);
        z.collapsed = !z.collapsed;
      }, '已更新区域显示');
    actions['map-lay'] = (mode) => {
      const nodes = ids();
      apply((d) => E.organize(d, v.sc, nodes, mode), '已整理可见展示，可撤销');
      graph.fit();
    };
    forms.mapFilter = (f) => {
      Object.assign(v.mapView, Object.fromEntries(f));
      graph.render();
      graph.fit();
    };
    forms.mapNode = (f, form) =>
      apply((d) => {
        const n = d.ecNodes.find((a) => a.id === form.dataset.nodeId);
        if (f.get('zoneId')) n.zoneId = f.get('zoneId');
        else delete n.zoneId;
        n.tags = [
          ...new Set(
            f
              .get('tags')
              .split(/[,，]/)
              .map((q) => q.trim())
              .filter(Boolean)
          )
        ];
        n.locked = f.has('locked');
        n.favorite = f.has('favorite');
      }, '已保存展示设置');
    forms.mapGroup = (f) => {
      const list = ids();
      apply((d) => {
        for (const n of d.ecNodes)
          if (list.has(n.id) && !E.pinned(v.sc, n)) {
            if (f.get('zoneId')) n.zoneId = f.get('zoneId');
            else delete n.zoneId;
          }
      }, '已更新可见展示的分组');
    };
    stage.addEventListener('click', (e) => {
      const map = e.target.closest('#ec-minimap');
      if (!map) return;
      const b = map.querySelector('svg').getBoundingClientRect(),
        pos = map._bounds;
      graph.focusPoint(
        pos.x + pos.w * (e.detail ? (e.clientX - b.left) / b.width : 0.5),
        pos.y + pos.h * (e.detail ? (e.clientY - b.top) / b.height : 0.5)
      );
    });
  });
})();
