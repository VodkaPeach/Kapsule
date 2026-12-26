'use strict';
window.LD.readerModule(() => {
  const L = window.LD;
  function drawRoute(g, c, t, r, { handles = false, highlight = false } = {}) {
    const path = L.routePath(r),
      ps = path.map(c.screen);
    g.save();
    g.strokeStyle = r.color || t.blue;
    g.lineWidth = highlight ? 2.5 : 1.8;
    g.setLineDash([6, 4]);
    g.stroke(new Path2D(L.path(ps)));
    g.setLineDash([]);
    for (let i = 0; i < r.points.length; i++) {
      const p = r.points[i],
        [x, y] = c.screen(L.xy(p));
      const size = handles ? 9 : p.wait ? 5 : 3.5;
      g.fillStyle = t.paper;
      g.beginPath();
      g.arc(x, y, size, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      if (handles) L.text(g, i + 1 + '', x, y, 10, t.ink);
      if (p.wait && (handles || c.z > 6)) L.text(g, L.fmt(p.wait) + ' s', x, y - size - 10, 10, t.ink, t.paper);
      if (i < r.points.length - 1 || r.mode === 'loop') {
        const pieces = L.routePart(r, i, (i + 1) % r.points.length);
        const road = L.pathSampler(pieces),
          middle = road.sample(road.length / 2);
        if (road.length * c.z < 35) continue;
        g.save();
        g.translate(...c.screen(middle.p));
        g.rotate(L.rad(middle.angle) + (r.direction === 'reverse' ? Math.PI : 0));
        g.beginPath();
        g.moveTo(-5, -4);
        g.lineTo(2, 0);
        g.lineTo(-5, 4);
        g.stroke();
        g.restore();
      }
    }
    g.restore();
  }
  Object.assign(L, { drawRoute });
});

(() => {
  const L = window.LD,
    { esc } = K;
  const {
    btn,
    ib,
    select,
    field,
    row,
    note,
    section,
    primary,
    form,
    bind,
    dialog,
    check,
    hook,
    number,
    numberKeys,
    pairs
  } = L;
  L.tools.route = ['绘制路线', 'route'];
  L.tools.spawner = ['生成器', 'tiles'];
  L.tools.waypoints = ['路线点', 'route'];
  L.toolGroups.splice(8, 0, ['路线', 'route'], ['生成', 'spawner']);
  L.pointTools.add('route');
  const { drawRoute } = L;
  function install(e) {
    const { ui, actions } = e;
    const all = () => e.sc.d.routes.filter((a) => a.floorId === ui.floorId);
    const get = (id) => all().find((a) => a.id === id);
    const job = (id) => e.sc.d.patrols.find((a) => a.objectId === id);
    const users = (id) => e.sc.d.patrols.filter((a) => a.routeId === id);
    const point = (p) => ({ id: L.id(), x: L.round(p[0], 7), y: L.round(p[1], 7) });
    const routeOptions = (r) =>
      r.points.map((p, i) => [i, '点 ' + (i + 1) + ' · ' + L.fmt(p.x) + ', ' + L.fmt(p.y)]);
    const writable = (r) => !e.sc.layerMap.get(r.layerId)?.locked;
    const label = (r) =>
      r.name +
      ' · ' +
      r.points.length +
      ' 点 · ' +
      L.fmt(L.pathSampler(L.routePath(r)).length) +
      ' ' +
      e.sc.level.unit;
    function assignment(o, routeId) {
      if (!o || e.sc.locked(o)) return;
      const existing = job(o.id),
        source = get(routeId || existing?.routeId) || all()[0];
      if (!source) return start(o.id);
      const attrs = L.attrsFor(o, e.sc.items.get(o.capsuleId)).filter((a) =>
        L.positive(Number(L.attrValue(o, a)))
      );
      const old = existing || {},
        f = form(
          '巡逻安排 · ' + e.sc.name(o),
          select('routeId', '路线', pairs(all()), source.id) +
            '<div class="ld-job-start"></div>' +
            row(
              select(
                'direction',
                '方向',
                [['', '沿用路线'], ...Object.entries(L.directions)],
                old.direction || ''
              ),
              number('offset', '快进（秒）', old.offset ?? '', 'min="0" placeholder="沿用路线"'),
              number('delay', '出发延迟（秒）', old.delay || 0, 'min="0" required')
            ) +
            row(
              select(
                'speedAttr',
                '速度来源',
                [['', '按路线'], ...attrs.map((a) => [a.key, a.key + (a.unit ? ' · ' + a.unit : '')])],
                old.speedAttr || ''
              ),
              number(
                'speed',
                '指定速度（' + e.sc.level.unit + '/秒）',
                old.speed ?? '',
                'min="0.000001" placeholder="可选"'
              )
            ) +
            row(
              check('enabled', '启用', old.enabled !== false),
              check('follow', '随路线转向', old.follow !== false)
            ) +
            note('路线点速度优先。其余路段依次采用指定速度、胶囊属性、路线默认值。'),
          (v, cmd) => {
            if (cmd === 'remove') {
              e.edit((d) => L.clean(d, { patrols: new Set([existing.id]) }), '已解除巡逻，路线保留');
              return;
            }
            const r = get(v.routeId);
            if (!r) return '请选择路线';
            if (v.direction === '') delete v.direction;
            numberKeys(v, 'start delay offset speed');
            const next = {
              ...v,
              id: old.id || L.id(),
              name: e.sc.name(o) + ' · 巡逻',
              levelId: ui.levelId,
              objectId: o.id,
              enabled: !!v.enabled,
              follow: !!v.follow
            };
            e.edit((d) => {
              if (cmd === 'independent') {
                const copy = L.copyRoute(r);
                d.routes.push(copy);
                next.routeId = copy.id;
              }
              if (existing) d.patrols[d.patrols.indexOf(existing)] = next;
              else d.patrols.push(next);
            }, '已设置巡逻');
          },
          [
            ['bind', '引用路线'],
            ['independent', '复制为独立路线'],
            ...(existing ? [['remove', '解除巡逻']] : [])
          ]
        );
      const refresh = () => {
        const r = get(f.elements.routeId.value);
        f.querySelector('.ld-job-start').innerHTML =
          select(
            'start',
            '起点',
            [['', '沿用路线'], ...routeOptions(r)],
            r.id === old.routeId ? (old.start ?? '') : ''
          ) +
          note(label(r) + ' · ' + L.routeModes[r.mode || 'once'] + ' · 已有 ' + users(r.id).length + ' 个实例');
      };
      f.elements.routeId.onchange = refresh;
      refresh();
    }
    function edit(route, newPoints, focus = -1) {
      if (route && !writable(route)) return e.toast('请先解锁路线图层');
      const layer =
        e.sc.layers.find((l) => l.name === '路线' && !l.locked && !l.hidden) ||
        e.sc.layers.find((l) => !l.locked && !l.hidden);
      if (!route && !layer) return e.toast('本层没有可用图层');
      const original = route || {
        id: L.id(),
        levelId: ui.levelId,
        floorId: ui.floorId,
        layerId: layer.id,
        name: '巡逻路线 ' + (all().length + 1),
        mode: 'pingpong',
        style: 'polyline',
        speed: 2,
        color: '#2971ce',
        points: newPoints.map(point)
      };
      const pts = structuredClone(original.points);
      const assigned = users(original.id);
      const attached = ui.assignActor;
      const f = form(
        route ? '编辑路线' : '新建路线',
        row(
          field('name', '名称', original.name, 'text', 'required'),
          field('color', '颜色', original.color || '#3276c3', 'color')
        ) +
          row(
            select('mode', '行进方式', Object.entries(L.routeModes), original.mode || 'once'),
            select('style', '线形', Object.entries(L.routeStyles), original.style || 'polyline'),
            number(
              'speed',
              '默认速度（' + e.sc.level.unit + '/秒）',
              original.speed ?? 1,
              'min="0.000001" required'
            )
          ) +
          row(
            select('direction', '行进方向', Object.entries(L.directions), original.direction || 'forward'),
            '<div class="ld-start-choice"></div>',
            number('offset', '快进（秒）', original.offset ?? 0, 'min="0" required')
          ) +
          row(
            select(
              'layerId',
              '所属图层',
              pairs(e.sc.layers.filter((l) => !l.locked)),
              original.layerId || layer?.id
            ),
            field('notes', '路线说明', original.notes || '')
          ) +
          note(
            assigned.length
              ? '此路线已供 ' + assigned.length + ' 个实例使用，点位变化会一并更新。'
              : '在「更多」设置停留朝向、下一段速度和到达行为。'
          ) +
          '<div class="ld-steps"></div>' +
          btn('append', '添加路线点', 'add'),
        (v) => {
          saveValues();
          if (!v.name.trim()) return '请填写名称';
          if (v.style === 'line' && pts.length !== 2) return '直线只能有两个点，请改用折线或平滑曲线';
          const next = { ...original, points: pts };
          for (const k of ['name', 'color', 'mode', 'style', 'layerId', 'direction', 'notes']) next[k] = v[k];
          next.speed = +v.speed;
          next.offset = +v.offset;
          if (v.start === '') delete next.start;
          else next.start = +v.start;
          try {
            L.records.routes.verify(next, { floors: L.byId(e.sc.floors), layers: e.sc.layerMap });
          } catch (err) {
            return err.message;
          }
          if (!route) e.cancel(true);
          ui.routeId = next.id;
          e.edit(
            (d) => {
              for (const a of assigned)
                if (a.start != null) {
                  const ix = pts.findIndex((p) => p.id === original.points[a.start]?.id);
                  if (ix >= 0) a.start = ix;
                  else delete a.start;
                }
              if (route) Object.assign(route, next);
              else d.routes.push(next);
              if (v.start === '') delete (route || next).start;
              if (!route && attached && e.sc.raw.has(attached)) {
                const old = job(attached);
                if (old) {
                  old.routeId = next.id;
                  delete old.start;
                } else
                  d.patrols.push({
                    id: L.id(),
                    objectId: attached,
                    routeId: next.id,
                    levelId: ui.levelId,
                    name: e.sc.name(e.sc.raw.get(attached)) + ' · 巡逻'
                  });
              }
              L.afterRouteChange?.(d, route || next);
            },
            route ? '已更新路线' : attached ? '已绘制路线并关联实例' : '已添加路线'
          );
          if (attached) e.select([attached]);
        },
        route ? '更新路线' : '保存路线'
      );
      f.closest('dialog').classList.add('ld-wide');
      const box = f.querySelector('.ld-steps'),
        choice = f.querySelector('.ld-start-choice');
      const act = [['', '无动作胶囊'], ...pairs(e.sc.s.items)];
      const saveValues = () => {
        const data = Object.fromEntries(new FormData(f));
        for (const [i, p] of pts.entries())
          for (const k of ['x', 'y', 'wait', 'angle', 'speed', 'behavior', 'event', 'notes', 'actionId']) {
            const v = data[k + i];
            if (v === '') delete p[k];
            else p[k] = ['x', 'y', 'wait', 'angle', 'speed'].includes(k) ? +v : v;
          }
      };
      const draw = (start, open = -1) => {
        choice.innerHTML = select(
          'start',
          '起点',
          [['', '按方向'], ...routeOptions({ points: pts })],
          start ?? ''
        );
        box.innerHTML = pts
          .map(
            (p, i) =>
              '<div class="ld-step">' +
              row(
                '<strong>' + (i + 1) + '</strong>',
                number('x' + i, 'X', p.x, 'required'),
                number('y' + i, 'Y', p.y, 'required'),
                number('wait' + i, '停留（秒）', p.wait || 0, 'min="0" required'),
                ib('up', 'up', '向前移', i),
                ib('down', 'down', '向后移', i),
                ib('insert', 'add', '在后面插入', i),
                ib('drop', 'remove', '移除路线点', i, 'danger')
              ) +
              section(
                '更多 · 点 ' + (i + 1),
                row(
                  number('angle' + i, '到达朝向 °', p.angle ?? '', 'placeholder="随路线"'),
                  number('speed' + i, '下一段速度', p.speed ?? '', 'min="0.000001" placeholder="默认"'),
                  select('actionId' + i, '动作胶囊', act, p.actionId || '')
                ) +
                  row(
                    field('behavior' + i, '到达行为', p.behavior || ''),
                    field('event' + i, '发出事件', p.event || ''),
                    field('notes' + i, '备注', p.notes || '')
                  ),
                open === i
              ) +
              '</div>'
          )
          .join('');
      };
      const alter = (i, cmd) => {
        const oldStart = f.elements.start.value,
          ind = oldStart === '' ? null : pts[+oldStart];
        saveValues();
        const p = pts[i];
        if (cmd === 'drop') {
          if (pts.length <= 2) {
            f.querySelector('[role=alert]').textContent = '请保留至少两个点';
            return;
          }
          pts.splice(i, 1);
        } else if (cmd === 'insert') {
          const q = pts[i + 1],
            xy = q ? L.pointAt(L.xy(p), L.xy(q), 0.5) : [p.x + e.sc.level.grid, p.y];
          pts.splice(i + 1, 0, point(xy));
          i++;
        } else {
          const j = i + (cmd === 'up' ? -1 : 1);
          if (!pts[j]) return;
          [pts[i], pts[j]] = [pts[j], pts[i]];
          i = j;
        }
        f.querySelector('[role=alert]').textContent = '';
        if (pts.length > 2 && f.elements.style.value === 'line') f.elements.style.value = 'polyline';
        draw(ind && pts.includes(ind) ? pts.indexOf(ind) : '');
        box.children[i]?.scrollIntoView({ block: 'nearest' });
      };
      bind(
        f,
        {
          append: () => alter(pts.length - 1, 'insert'),
          ...Object.fromEntries(['drop', 'insert', 'down', 'up'].map((k) => [k, (i) => alter(+i, k)]))
        },
        {}
      );
      draw(original.start, focus);
      if (focus >= 0) box.children[focus]?.scrollIntoView({ block: 'center' });
    }
    function start(actorId) {
      if (ui.dock) e.closeDock(false);
      e.tool('route');
      ui.assignActor = actorId || '';
      const o = actorId && e.sc.map.get(actorId);
      if (o && L.placed(o)) ui.points = [L.xy(o)];
      e.render();
    }
    const show = (r, editPoints = false) => {
      if (!r) return;
      if (r.floorId !== ui.floorId || ui.view !== 'plane') e.go(r.levelId, r.floorId, [], true);
      else e.rememberPosition();
      e.tool(editPoints ? 'waypoints' : 'select');
      ui.routeId = r.id;
      e.select([], false);
      e.fit([{ kind: 'rect', ...L.fromPoints(L.routePath(r)) }]);
      e.render();
    };
    Object.assign(actions, {
      newRoute: () => start(),
      drawFor: (started) => start(started),
      routeEdit: (key) => edit(get(key)),
      routePoints: (key) => show(get(key), true),
      patrol: (id) => assignment(e.sc.raw.get(id)),
      routeJump: (key) => show(get(key)),
      routeCopy: (key) => {
        const r = L.copyRoute(get(key));
        ui.routeId = r.id;
        e.edit((d) => d.routes.push(r), '已建立独立路线');
      },
      routeDelete: (key) => {
        const r = get(key);
        if (!r || !writable(r)) return e.toast('请先解锁路线图层');
        const g = e.sc.d.generators.filter((a) => a.routeId === key);
        if (
          !confirm(
            '删除「' +
              r.name +
              '」？解除 ' +
              users(key).length +
              ' 份巡逻安排，移除沿线生成器 ' +
              g.length +
              ' 个。实例保留。'
          )
        )
          return;
        ui.routeId = '';
        e.edit((d) => L.clean(d, { routes: new Set([key]) }), '已移除路线');
      }
    });
    hook(e, 'cancelExtra', () => {
      ui.assignActor = '';
      ui.routeId = '';
    });
    hook(
      e,
      'finishSpecial',
      (tool, ps) => {
        if (tool !== 'route') return false;
        edit(null, ps);
        return true;
      },
      'first'
    );
    const closest = (r, d) => r.points.findIndex((p) => L.dist(d.world, L.xy(p)) * d.c.z < (d.touch ? 23 : 13));
    hook(
      e,
      'drawSpecial',
      (d) => {
        if (d.tool !== 'waypoints') return false;
        const r = get(ui.routeId);
        if (!r) return true;
        const i = closest(r, d);
        if (i < 0) return true;
        if (!d.moved) edit(r, null, i);
        else if (writable(r))
          e.edit(() => Object.assign(r.points[i], { x: d.last[0], y: d.last[1] }), '已移动路线点');
        else e.toast('请先解锁路线图层');
        return true;
      },
      'first'
    );
    hook(
      e,
      'viewOptions',
      () => {
        if (ui.tool === 'route')
          return (
            primary('finish', '完成路线', 'check') +
            ib('popPoint', 'undo', '退一点') +
            ib('cancel', 'close', '取消绘制') +
            btn('openDock', '本层路线', 'route', 'routes') +
            note('依次点选路线点，回车完成')
          );
        if (ui.tool === 'waypoints')
          return (
            btn('routeEdit', '精确编辑', 'route', ui.routeId) +
            btn('cancel', '完成', 'check') +
            note('拖动点调整路线，点一下打开属性')
          );
      },
      'first'
    );
    hook(e, 'paintExtra', (g, c, opt) => {
      if (opt.readOnly || !e.sc.level) return;
      const active = new Set(e.picked().map((o) => job(o.id)?.routeId));
      const draft = e.drag();
      for (let r of all()) {
        if (r.layerId && (e.sc.layerMap.get(r.layerId)?.hidden || (ui.solo && ui.solo !== r.layerId))) continue;
        const editing = ui.routeId === r.id && ui.tool === 'waypoints',
          highlight = ui.routeId === r.id || active.has(r.id);
        if (!highlight && ui.dock !== 'routes' && ui.tool !== 'route' && !ui.showRoutes) continue;
        if (editing && draft?.moved && draft.kind === 'draw') {
          const i = closest(r, draft);
          if (i >= 0) {
            r = structuredClone(r);
            Object.assign(r.points[i], { x: draft.last[0], y: draft.last[1] });
          }
        }
        drawRoute(g, c, opt.t, r, { handles: editing, highlight });
      }
    });
    hook(
      e,
      'extraParts',
      (o) => {
        if (o.kind !== 'instance') return '';
        const a = job(o.id),
          r = get(a?.routeId);
        return section(
          '移动与路线',
          (r
            ? note(label(r) + ' · ' + (a.enabled === false ? '停用' : L.routeModes[r.mode || 'once'])) +
              row(btn('routeEdit', '路线点', 'route', r.id), btn('routePoints', '拖动点位', 'pin', r.id))
            : '') +
            row(
              btn('drawFor', '绘制路线', 'add', o.id),
              all().length ? btn('patrol', r ? '巡逻安排' : '引用路线', 'route', o.id) : ''
            ) +
            (r ? btn('preview', '预览巡逻', 'play') : ''),
          !!r,
          r ? users(r.id).length + ' 个实例引用' : ''
        );
      },
      'html'
    );
    hook(e, 'searchExtra', (rows) => {
      const floors = L.byId(e.sc.d.floors);
      for (const a of e.sc.d.routes)
        rows.push({ name: a.name, tag: '路线 · ' + floors.get(a.floorId).name, run: () => show(a) });
    });
    e.docks.routes = {
      name: '路线',
      icon: 'route',
      html: () =>
        '<div class="ld-toolbar">' +
        primary('newRoute', '绘制路线', 'add') +
        check('toggle', '显示本层路线', ui.showRoutes, 'showRoutes') +
        btn('preview', '预览巡逻', 'play') +
        '</div>' +
        (all()
          .map(
            (r) =>
              '<div class="ld-dock-row">' +
              btn('routeJump', r.name, 'pin', r.id) +
              note(
                r.points.length +
                  ' 点 · ' +
                  L.routeModes[r.mode || 'once'] +
                  ' · ' +
                  users(r.id).length +
                  ' 个实例'
              ) +
              btn('routeEdit', '编辑', 'route', r.id) +
              btn('routePoints', '调整点位', 'pin', r.id) +
              ib('routeCopy', 'copy', '独立复制', r.id) +
              ib('routeDelete', 'remove', '删除路线', r.id, 'danger') +
              '</div>'
          )
          .join('') || note('在平面点选至少两个位置，完成后可为多个实例安排巡逻。'))
    };
    hook(
      e,
      'treeExtras',
      () => row(btn('openDock', '路线', 'route', 'routes'), btn('openDock', '生成器', 'tiles', 'generators')),
      'html'
    );
    actions.routes = () => e.openDock('routes');
    e.quickActions.routes = { label: '路线', icon: 'route' };
    e.routes = all;
    e.patrol = job;
    L.components.patrol = ['巡逻路线', (o) => !!job(o.id)];
  }
  L.modules.push(install);
})();
