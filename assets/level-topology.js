'use strict';
(() => {
  const L = window.LD;
  const { btn, ib, select, field, row, pairs, note, primary, section, divider, form, check, bind, dialog } = L;
  const directions = { open: '开启', closed: '关闭', locked: '上锁' };
  const named = (title, body, save, current, remove) => {
    const f = form(
      title,
      field('name', '名称', current?.name || '', 'text', 'required') + body,
      (data, cmd) => {
        if (cmd === 'remove') return remove();
        data.name = data.name.trim();
        if (!data.name) return '请填写名称';
        return save(data);
      },
      remove
        ? [
            ['save', '保存'],
            ['remove', '删除']
          ]
        : [['save', '创建']]
    );
    f.elements.name.select();
    return f;
  };
  function install(e) {
    const { ui, actions, host } = e;
    const inside = () => L.inside(e.sc.d, ui.levelId);
    const areas = () => inside().objects.filter((o) => o.kind === 'area');
    const passages = () => e.sc.d.passages.filter((p) => p.levelId === ui.levelId);
    const portalName = (p) =>
      (e.sc.d.levels.find((l) => l.id === p.levelId)?.name || '外部关卡') + ' · ' + p.name;
    const areaName = (a) => (e.sc.floors.find((f) => f.id === a.floorId)?.name || '') + ' · ' + e.sc.name(a);
    const linksFor = (id) => passages().filter((p) => [p.from, p.to, p.doorId].includes(id));
    const routesFor = (id) =>
      linksFor(id)
        .map((p) =>
          btn('passage', p.name + ' · ' + (directions[p.initial] || '开启'), 'link', p.id, 'ld-wide-btn')
        )
        .join('');
    const removePassage = (p) => {
      if (!p || !confirm('删除通路「' + p.name + '」？两端的区域和关联对象保留。')) return '通路已保留';
      ui.graphId = '';
      e.edit((d) => {
        d.passages = d.passages.filter((r) => r !== p);
        L.clean(d, { passages: new Set([p.id]) });
      }, '已删除通路');
    };
    function editPassage(id, from, to) {
      const list = areas(),
        p = passages().find((a) => a.id === id);
      if (list.length < 2) return e.toast('先建立两个区域，再连接通路');
      const choices = list.map((a) => [a.id, areaName(a)]);
      from = p?.from || from || list[0].id;
      to = p?.to || to || list.find((r) => r.id !== from)?.id;
      const doors = inside().objects.filter((o) => o.kind === 'instance');
      const body =
        select('from', '起点区域', choices, from) +
        select('to', '终点区域', choices, to) +
        row(
          select(
            'direction',
            '通行方向',
            [
              ['both', '双向'],
              ['one', '单向']
            ],
            p?.oneWay ? 'one' : 'both'
          ),
          select('initial', '初始状态', Object.entries(directions), p?.initial || 'open')
        ) +
        row(
          field('type', '类型', p?.type || '通道', 'text', 'required'),
          field('cost', '通行成本', p?.cost ?? 1, 'number', 'min="0" required')
        ) +
        select(
          'doorId',
          '关联门或实例',
          [
            ['', '不关联'],
            ...doors.map((o) => [
              o.id,
              areaName(o) + (L.placed(o) ? ' (' + L.fmt(o.x) + ', ' + L.fmt(o.y) + ')' : '')
            ])
          ],
          p?.doorId || ''
        ) +
        select('capsuleId', '关联胶囊', [['', '不关联'], ...pairs(e.sc.s.items)], p?.capsuleId || '') +
        field('condition', '通行条件', p?.condition || '') +
        field('notes', '备注', p?.notes || '');
      named(
        p ? '编辑通路' : '新建通路',
        body,
        (v) => {
          if (v.from === v.to) return '起点和终点不能相同';
          const entry = p || { id: L.id(), levelId: ui.levelId };
          ui.graphId = entry.id;
          e.edit(
            (d) => {
              const { direction, ...rest } = v;
              Object.assign(entry, rest, { cost: +v.cost, oneWay: direction === 'one' });
              if (!p) d.passages.push(entry);
            },
            p ? '已更新通路' : '已建立通路'
          );
        },
        p || { name: list.find((r) => r.id === from).name + ' → ' + list.find((r) => r.id === to).name },
        p && (() => removePassage(p))
      );
    }
    function removeArea(o) {
      if (!o) return;
      const layer = e.sc.d.layers.find((l) => l.id === o.layerId);
      if (o.locked || layer?.locked) {
        e.toast('请先解锁区域或所在图层');
        return '区域已锁定';
      }
      const attached = linksFor(o.id),
        count = e.sc.d.objects.filter((a) => a.areaId === o.id).length;
      if (
        !confirm(
          '删除「' +
            e.sc.name(o) +
            '」和 ' +
            attached.length +
            ' 条通路？' +
            count +
            ' 个下属对象将保留并脱离区域。'
        )
      )
        return '区域已保留';
      const ids = new Set([o.id]);
      window.PG.protect(e.sc.s, {objects: ids}, (apply) => {
        ui.graphId = '';
        e.edit((d) => { apply(); e.erase(d, ids); }, '已移除区域');
      });
    }
    function editArea(id) {
      const o = areas().find((a) => a.id === id);
      if (o && (o.locked || e.sc.d.layers.find((l) => l.id === o.layerId)?.locked))
        return e.toast('请先解锁区域');
      named(
        o ? '编辑区域' : '新增待布置区域',
        (o ? note(areaName(o)) : select('floor', '空间层', pairs(e.sc.floors), ui.floorId)) +
          field('color', '颜色', o?.color || '#247999', 'color') +
          select('capsuleId', '关联胶囊', [['', '不关联'], ...pairs(e.sc.s.items)], o?.capsuleId || '') +
          field('notes', '设计说明', o?.notes || ''),
        (v) => {
          const fields = { name: v.name, color: v.color, capsuleId: v.capsuleId, notes: v.notes };
          const layer =
            e.sc.d.layers.find((l) => l.floorId === v.floor && l.name === '地形' && !l.locked && !l.hidden) ||
            e.sc.d.layers.find((l) => l.floorId === v.floor && !l.locked && !l.hidden);
          if (!o && !layer) return '这个空间层没有可绘制图层';
          const n = o || {
            id: L.id(),
            kind: 'area',
            floorId: v.floor,
            layerId: layer.id,
            w: 12,
            h: 8,
            fillOpacity: 0.07,
            dashed: true,
            label: 'always'
          };
          ui.graphId = n.id;
          e.edit(
            (d) => {
              Object.assign(n, fields);
              if (!o) d.objects.push(n);
            },
            o ? '已同步区域' : '区域已加入待布置列表'
          );
          if (!o) e.fit([]);
        },
        o || { name: '区域 ' + (areas().length + 1) },
        o && (() => removeArea(o))
      );
    }
    function confirmRemove(id) {
      const o = areas().find((a) => a.id === id);
      if (o) removeArea(o);
      else removePassage(passages().find((p) => p.id === id));
    }
    function editPortal(id, objectId = '', locationId = '') {
      const { d } = e.sc;
      const p = d.portals.find((a) => a.id === id);
      const levelId = p?.levelId || locationId || ui.levelId;
      const floors = d.floors.filter((f) => f.levelId === levelId);
      const layer = new Set(floors.map((f) => f.id));
      const rows = d.objects.filter((o) => layer.has(o.floorId) && L.placed(o));
      const o = rows.find((r) => r.id === (objectId || p?.objectId));
      const tos = d.portals.filter((t) => t.levelId !== levelId);
      const list = rows
        .filter((r) => r.kind !== 'area' && r.kind !== 'background')
        .map((r) => [r.id, e.sc.name(r) + ' · ' + floors.find((f) => f.id === r.floorId).name]);
      const dest = p?.targetId || '';
      const body =
        note('所属关卡 · ' + d.levels.find((l) => l.id === levelId).name) +
        select('objectId', '跟随对象', [['', '自定坐标'], ...list], o?.id || '') +
        select(
          'floorId',
          '空间层',
          pairs(floors),
          o?.floorId || p?.floorId || (levelId === ui.levelId ? ui.floorId : floors[0].id)
        ) +
        row(
          field('x', 'X', o?.x ?? p?.x ?? L.round(e.camera().x), 'number', 'required'),
          field('y', 'Y', o?.y ?? p?.y ?? L.round(e.camera().y), 'number', 'required')
        ) +
        select('targetId', '目标入口', [['', '暂不连接'], ...tos.map((t) => [t.id, portalName(t)])], dest) +
        (p?.unresolved ? note('待关联 · ' + (p.targetName || p.unresolved)) : '') +
        field('mode', '切换方式', p?.mode || '场景切换') +
        field('condition', '通行条件', p?.condition || '') +
        row(
          check('enabled', '启用连接', p?.enabled ?? true),
          check('returnable', '允许返回', p?.returnable ?? true)
        ) +
        note(
          tos.length
            ? '选择跟随对象后，位置与空间层随它更新。'
            : '可先保存出入口，在另一关创建入口后回到此处连接。'
        );
      const f = named(
        p ? '编辑出入口' : '新增出入口',
        body,
        (v) => {
          const anchor = rows.find((r) => r.id === v.objectId);
          const target = tos.find((t) => t.id === v.targetId);
          const next = p || { id: L.id(), levelId };
          const floorId = anchor?.floorId || v.floorId,
            x = anchor?.x ?? +v.x,
            y = anchor?.y ?? +v.y;
          const sc = L.scene(e.sc.s, levelId, floorId);
          e.edit(() => {
            Object.assign(next, v, {
              floorId,
              x,
              y,
              areaId: anchor?.areaId || L.regionAt(sc, [x, y]),
              enabled: !!v.enabled && !!target,
              returnable: !!v.returnable,
              unresolved: '',
              targetName: target ? portalName(target) : ''
            });
            if (!p) d.portals.push(next);
          }, '出入口已保存');
        },
        p || { name: o ? e.sc.name(o) : '入口 ' + (d.portals.length + 1) },
        p &&
          (() => {
            const n = d.portals.filter((a) => a.targetId === id).length;
            if (!confirm('删除出入口「' + p.name + '」？' + n + ' 条指向这里的连接会停用。'))
              return '已保留出入口';
            e.edit(() => {
              L.clean(d, { portals: new Set([p.id]) });
            }, '已删除出入口');
          })
      );
      for (const c of f.querySelectorAll('input[type=checkbox]')) c.name = c.dataset.bind;
      const anchor = () => {
        const a = rows.find((r) => r.id === f.elements.objectId.value);
        for (const key of ['floorId', 'x', 'y']) {
          const field = f.elements[key];
          field.disabled = !!a;
          if (a) field.value = a[key];
        }
      };
      f.elements.objectId.onchange = anchor;
      anchor();
    }
    const portalsFor = (id) => e.sc.d.portals.filter((p) => p.levelId === id);
    const portalList = (id) =>
      section(
        '出入口',
        btn('addPortal', '新增出入口', 'add', id) +
          portalsFor(id)
            .map((p) =>
              btn(
                'portal',
                p.name +
                  ' · ' +
                  (p.enabled ? '已连接' : p.targetId ? '已停用' : p.unresolved ? '待关联' : '未连接'),
                'link',
                p.id,
                'ld-wide-btn'
              )
            )
            .join(''),
        true,
        String(portalsFor(id).length)
      );
    const near = (o, a) => {
      if (![o, a].every(L.placed)) return false;
      const b = L.bounds(o),
        c = L.bounds(a),
        t = Math.max(0.01, e.sc.level.grid * 0.1);
      return b.l <= c.r + t && c.l <= b.r + t && b.t <= c.b + t && c.t <= b.b + t;
    };
    const part = (o) => {
      const area = o.kind === 'area';
      const quick = area ? e.sc.rows.filter((a) => a.kind === 'area' && a.id !== o.id && near(o, a)) : [];
      const links = routesFor(o.id);
      return section(
        '通路与出入口',
        links +
          (area
            ? row(btn('fromArea', '新建通路', 'add', o.id), btn('showNode', '查看拓扑', 'link', o.id)) +
              quick
                .map((a) => btn('quickLink', '连接相邻区域 · ' + e.sc.name(a), 'link', a.id, 'ld-wide-btn'))
                .join('')
            : btn('anchor', '设为出入口', 'pin', o.id)) +
          portalsFor(ui.levelId)
            .filter((p) => p.objectId === o.id || (area && p.areaId === o.id))
            .map((p) => btn('portal', p.name, 'link', p.id))
            .join(''),
        area || !!links
      );
    };
    const network = () => {
      const a = areas(),
        names = L.byId(a);
      const nodes = a.map((r, i) => ({
        row: r,
        id: r.id,
        name: e.sc.name(r),
        color: r.color,
        pending: !L.placed(r),
        sub:
          e.sc.floors.find((f) => f.id === r.floorId)?.name +
          (!L.placed(r) ? ' · 待布置' : r.areaId ? ' · ' + names.get(r.areaId)?.name : ''),
        initial: [(i % 3) * 14, Math.floor(i / 3) * 10]
      }));
      const links = passages().map((p) => ({
        id: p.id,
        name: p.name,
        from: p.from,
        to: p.to,
        oneWay: p.oneWay,
        off: ['closed', 'locked'].includes(p.initial),
        accent: names.get(p.from)?.floorId !== names.get(p.to)?.floorId
      }));
      return { nodes, links, empty: '创建区域，再连接通路' };
    };
    function panel(id) {
      const a = areas(),
        o = a.find((r) => r.id === id),
        p = passages().find((r) => r.id === id);
      if (o)
        return (
          divider(e.sc.name(o), ib('editArea', 'text', '修改区域', o.id)) +
          note(areaName(o)) +
          row(
            primary('locate', L.placed(o) ? '定位到平面' : '在平面布置', 'pin', id),
            btn('beginLink', ui.connectFrom ? '取消连接' : '连到…', 'link', o.id)
          ) +
          note(o.notes || '') +
          part(o) +
          btn('removeNode', '移除区域', 'remove', o.id, 'danger')
        );
      if (p)
        return (
          divider(p.name) +
          note(
            areaName(a.find((r) => r.id === p.from)) +
              (p.oneWay ? ' → ' : ' ↔ ') +
              areaName(a.find((r) => r.id === p.to))
          ) +
          note(
            [p.type, directions[p.initial] || '开启', '成本 ' + (p.cost ?? 1), p.condition]
              .filter(Boolean)
              .join(' · ')
          ) +
          note(p.notes || '') +
          row(
            primary('passage', '编辑通路', 'sliders', p.id),
            p.doorId ? btn('locate', '定位关联实例', 'pin', p.doorId) : ''
          ) +
          btn('removeNode', '删除通路', 'remove', p.id, 'danger')
        );
      return (
        row(primary('editArea', '新增区域', 'add'), btn('passage', '新建通路', 'link')) +
        section(
          '本关区域',
          a
            .map((o) =>
              btn('node', areaName(o) + (L.placed(o) ? '' : ' · 待布置'), 'region', o.id, 'ld-wide-btn')
            )
            .join('') || note('从一个区域开始。')
        ) +
        section(
          '通路',
          passages()
            .map((p) =>
              btn('passage', p.name + ' · ' + (directions[p.initial] || '开启'), 'link', p.id, 'ld-wide-btn')
            )
            .join('') || note('两个区域间可以有多条通路。')
        )
      );
    }
    const create = () => primary('editArea', '区域', 'add') + btn('passage', '通路', 'link');
    e.netViews.topology = {
      name: '拓扑',
      title: '区域与通路',
      graph: network,
      inspector: panel,
      remove: confirmRemove,
      controls: () =>
        ui.connectFrom
          ? note('选择终点区域') + btn('beginLink', '取消', 'close')
          : create() + btn('arrange', '整理', 'grid'),
      touch: create,
      connect: (from, to) => {
        if (areas().some((o) => o.id === to)) editPassage('', from, to);
      },
      summary: () => areas().length + ' 个区域 · ' + passages().length + ' 条通路',
      edit: (id) => (areas().some((o) => o.id === id) ? editArea(id) : editPassage(id))
    };
    const worldGraph = () => {
      const { d } = e.sc,
        ports = L.byId(d.portals);
      const nodes = d.levels.map((r, i) => ({
        id: r.id,
        row: r,
        name: r.name,
        sub:
          portalsFor(r.id).length + ' 个出入口 · ' + d.floors.filter((f) => f.levelId === r.id).length + ' 层',
        initial: [(i % 3) * 19, Math.floor(i / 3) * 11]
      }));
      const links = d.portals
        .filter((p) => ports.has(p.targetId))
        .map((p) => ({
          id: p.id,
          name: p.name,
          from: p.levelId,
          to: ports.get(p.targetId).levelId,
          oneWay: !p.returnable,
          off: !p.enabled
        }));
      return { nodes, links };
    };
    const worldPanel = (id) => {
      const { d } = e.sc;
      const portal = d.portals.find((p) => p.id === id);
      const l = d.levels.find((l) => l.id === (portal?.levelId || id)) || e.sc.level;
      return (
        divider(l.name) +
        row(btn('openPlane', '打开关卡', 'map', l.id), btn('openTopology', '区域拓扑', 'region', l.id)) +
        (portal
          ? section(
              '跨关卡连接',
              note(portal.name + ' → ' + portal.targetName) +
                note(
                  [
                    portal.mode,
                    portal.condition,
                    portal.enabled ? '启用' : '停用',
                    portal.returnable ? '可返回' : '单向'
                  ]
                    .filter(Boolean)
                    .join(' · ')
                ) +
                primary('portal', '编辑连接', 'link', portal.id)
            )
          : '') +
        portalList(l.id) +
        section(
          '世界中的关卡',
          d.levels.map((a) => btn('node', a.name, 'map', a.id, 'ld-wide-btn ' + L.on(a === l))).join('')
        )
      );
    };
    e.netViews.world = {
      name: '世界',
      title: '世界拓扑',
      graph: worldGraph,
      inspector: worldPanel,
      controls: () => primary('addPortal', '出入口', 'add') + btn('arrange', '整理', 'grid'),
      touch: () => btn('addPortal', '出入口', 'add') + btn('manage', '关卡', 'map'),
      summary: () => e.sc.d.levels.length + ' 关 · ' + e.sc.d.portals.length + ' 个出入口',
      edit: (id) => {
        if (e.sc.d.portals.some((p) => p.id === id)) editPortal(id);
        else e.go(id);
      }
    };
    const overlay = () => {
      if (!ui.showLinks) return [];
      const sc = e.sc;
      return passages()
        .map((p) => [p, sc.map.get(p.from), sc.map.get(p.to), sc.map.get(p.doorId)])
        .filter(([, a, b]) => (a && L.placed(a)) || (b && L.placed(b)));
    };
    e.paintExtra = (g, c, { t }) => {
      g.save();
      for (const [p, a, b, door] of overlay()) {
        const start = a && L.placed(a) ? a : b,
          end = b && L.placed(b) ? b : a;
        const x = c.screen(L.xy(start)),
          y = end && L.placed(end) ? c.screen(L.xy(end)) : L.add(x, [0, -50]);
        const mid = door && L.placed(door) ? c.screen(L.xy(door)) : L.pointAt(x, y, 0.5);
        g.strokeStyle = g.fillStyle = t.focus;
        g.lineWidth = 2;
        g.setLineDash([5, 4]);
        L.netLine(g, x, mid);
        L.netLine(g, mid, y);
        g.setLineDash([]);
        L.arrow(g, mid, y);
        if (!p.oneWay) L.arrow(g, mid, x);
        L.pill(g, ...mid, p.name, t, t.focus);
      }
      if (ui.showLinks)
        for (const p of portalsFor(ui.levelId))
          if (p.floorId === ui.floorId) {
            const o = e.sc.map.get(p.objectId) || p;
            L.pill(g, ...L.add(c.screen(L.xy(o)), [0, -24]), p.name + ' ↗', t, t.blue);
          }
      g.restore();
    };
    e.idleParts = () =>
      section(
        '连接',
        row(btn('passage', '新建通路', 'link'), btn('view', '查看拓扑', 'region', 'topology')) +
          check('toggle', '在平面显示连接', ui.showLinks, 'showLinks') +
          portalList(ui.levelId),
        false
      );
    e.extraParts = (o) => (['instance', 'area'].includes(o.kind) ? part(o) : '');
    e.treeExtras = () =>
      section(
        '通路',
        row(btn('view', '拓扑', 'link', 'topology'), btn('passage', '新建通路', 'add')) +
          passages()
            .map((p) => btn('passage', p.name, 'link', p.id, 'ld-wide-btn'))
            .join('') +
          check('toggle', '在平面显示连接', ui.showLinks, 'showLinks'),
        false,
        passages().length
      );
    e.beforeRemove = (ids) => {
      const lost = passages().filter((p) => ids.has(p.from) || ids.has(p.to) || ids.has(p.doorId));
      return !lost.length || confirm('将删除或解除关联的通路共 ' + lost.length + ' 条。继续移除？');
    };
    Object.assign(actions, {
      editArea,
      removeNode: confirmRemove,
      passage: (id) => editPassage(id),
      portal: (id) => editPortal(id),
      beginLink: (id) => {
        ui.connectFrom = ui.connectFrom ? '' : id;
        e.render();
      },
      fromArea: (id) => editPassage('', id),
      quickLink: (id) =>
        editPassage('', ui.graphId && ui.view === 'topology' ? ui.graphId : e.picked()[0]?.id, id),
      anchor: (id) => editPortal('', id),
      addPortal: (id) =>
        editPortal('', '', id || e.sc.d.levels.find((l) => l.id === ui.graphId)?.id || ui.levelId),
      showNode: (id) => e.switchView('topology', id),
      openPlane: (id) => e.go(id),
      openTopology: (id) => {
        e.go(id);
        e.switchView('topology');
      }
    });
  }
  L.modules.push(install);
})();

(() => {
  const L = window.LD,
    { esc } = K;
  // Show explicit connections even for a plan with no drawing coordinates yet.
  L.hook(
    L,
    'previewExtra',
    (c) => {
      const d = c.result.levelDesign,
        m = L.byId(d.objects),
        floors = L.byId(d.floors),
        portals = L.byId(d.portals);
      const label = (o) => [floors.get(o.floorId)?.name, o.name || o.id].join(' · ');
      const rows = [];
      for (const a of d.objects)
        if (c.included.objects.has(a.id) && a.kind === 'area' && !L.placed(a))
          rows.push('待布置 · ' + label(a));
      for (const p of d.passages)
        if (c.included.passages.has(p.id))
          rows.push(
            p.name +
              ' · ' +
              label(m.get(p.from)) +
              (p.oneWay ? ' → ' : ' ↔ ') +
              label(m.get(p.to)) +
              ' · ' +
              ({ open: '开启', closed: '关闭', locked: '上锁' }[p.initial] || '开启') +
              ' · 成本 ' +
              (p.cost ?? 1)
          );
      for (const p of d.portals)
        if (c.included.portals.has(p.id)) {
          const target = portals.get(p.targetId);
          rows.push(
            p.name +
              ' → ' +
              (target ? label(target) : p.targetName || '未连接') +
              ' · ' +
              (p.enabled ? '启用' : p.unresolved ? '待关联' : '停用')
          );
        }
      for (const p of d.kits)
        if (c.included.kits.has(p.id)) rows.push('模板 · ' + p.name + ' · ' + p.members.length + ' 项');
      return rows.length
        ? '<details class="ld-plan-preview" open><summary>区域与连接 · ' +
            rows.length +
            '</summary><ul>' +
            rows.map((s) => '<li>' + esc(s) + '</li>').join('') +
            '</ul></details>'
        : '';
    },
    'html'
  );
})();
