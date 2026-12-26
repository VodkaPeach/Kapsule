'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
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
    form,
    request,
    bind,
    dialog
  } = L;
  const defaultLayer = (kind) =>
    ({ instance: 3, wall: 5, room: 6, area: 6, rect: 6, ellipse: 6, polygon: 6, background: 7, route: 2 })[
      kind
    ] ?? 0;
  const areaKinds = ['area', 'areaPath'];
  function install(e) {
    const { actions, changes, ui, host } = e;
    function layerFor(kind) {
      const sc = e.sc;
      const existing = sc.layerMap.get(ui.layerId || ui.solo);
      const layer =
        existing ||
        sc.layers.find((l) => l.name === L.layerNames[defaultLayer(kind)] && !l.locked && !l.hidden) ||
        sc.layers.find((l) => !l.locked && !l.hidden);
      if (!layer || layer.locked || layer.hidden) {
        host.toast('请在图层面板选择可见且未锁定的图层');
        return;
      }
      return layer;
    }
    function addObject(data, extra, keep = false) {
      const sc = e.sc,
        layer = layerFor(data.kind);
      if (!layer) return;
      const o = { id: L.id(), floorId: ui.floorId, layerId: layer.id, ...data };
      if (!o.areaId) o.areaId = L.regionAt(sc, L.xy(o));
      if (o.kind === 'area' && o.areaId) {
        const parent = sc.map.get(o.areaId);
        if (!L.vertices(sc.data(o)).every((p) => L.hit(parent, p))) o.areaId = '';
      }
      if (!keep) ui.tool = 'select';
      ui.points = [];
      ui.guides = [];
      ui.vertices = false;
      ui.pendingId = '';
      e.select([o.id], false);
      e.edit((d) => {
        d.objects.push(o);
        if (o.kind === 'instance')
          d.recent = [o.capsuleId, ...(d.recent || []).filter((id) => id !== o.capsuleId)].slice(0, 40);
        extra?.(d, o);
      });
      return o;
    }
    function place(key, p, keep = ui.continuous) {
      if (!e.sc.items.has(key)) return host.toast('请从胶囊库选择放置对象');
      return addObject({ kind: 'instance', capsuleId: key, x: p[0], y: p[1] }, null, keep);
    }
    function drawing(tool, ps) {
      const sc = e.sc;
      const kind = { floor: 'rect', areaPath: 'area' }[tool] || tool;
      const b = L.box(ps);
      const t = ui.thickness;
      const w = Math.max(0.001, b.w),
        h = Math.max(0.001, b.h);
      const o = { kind, x: b.x, y: b.y, w, h, color: '#547596' };
      if (L.open(o) || ['polygon', 'areaPath'].includes(tool)) Object.assign(o, L.fromPoints(ps));
      if (kind === 'area' || kind === 'room')
        Object.assign(o, {
          name: L.kinds[kind] + ' ' + (sc.all.filter((r) => r.kind === kind).length + 1),
          color: kind === 'area' ? '#247999' : '#476d8e',
          fillOpacity: 0.08
        });
      if (kind === 'room') Object.assign(o, { thickness: t, use: '可通行空间' });
      if (kind === 'wall') o.thickness = t;
      if (kind === 'pin') Object.assign(o, { w: 1.5, h: 1.5, name: '标记', color: '#b45309' });
      if (['wall', 'rect', 'ellipse', 'line', 'polygon', 'room'].includes(kind)) o.use = ui.drawUse;
      if (o.use === '墙体' || o.use === '阻挡物')
        Object.assign(o, { blockPlayer: true, blockEnemy: true, blockSight: true, blockShot: true });
      if (o.use === '平台') Object.assign(o, { blockPlayer: true, blockEnemy: true });
      if (o.use === '遮蔽物') Object.assign(o, { blockSight: true });
      return o;
    }
    const measure = (tool, points) => {
      const l = e.sc.level,
        unit = l.unit;
      if (tool === 'angle' && points.length >= 3) {
        const a = L.heading(points[1], points[0]),
          b = L.heading(points[1], points[2]);
        return L.fmt(Math.abs(((a - b + 540) % 360) - 180)) + '°';
      }
      const area = tool === 'surface',
        v = area ? L.areaOf(points) : L.dist(points[0], points.at(-1));
      const power = area ? '²' : '';
      return (
        L.fmt(v) +
        ' ' +
        unit +
        power +
        (unit !== '米' || l.meters !== 1 ? ' · ' + L.fmt(v * l.meters ** (area ? 2 : 1)) + ' 米' + power : '')
      );
    };
    function finishGeometry(tool, ps) {
      if (e.finishSpecial?.(tool, ps)) return;
      if (['boundary', 'boundaryPath'].includes(tool)) {
        const p = tool === 'boundary' ? L.rect(L.box(ps)) : ps;
        if (L.areaOf(p) < 0.000001) return host.toast('边界面积需要大于零');
        ui.points = [];
        ui.tool = 'select';
        return e.edit(() => {
          e.sc.level.boundary = p;
        });
      }
      if (['ruler', 'angle', 'surface'].includes(tool)) {
        ui.measure = { ps, tool, label: measure(tool, ps) };
        ui.points = [];
        e.render();
        return;
      }
      if (tool === 'calibrate') {
        const distance = L.dist(ps[0], ps[1]),
          o = e.sc.raw.get(ui.calibrate);
        if (!distance || !o) return host.toast('请选择底图上两个不同的点');
        ui.points = [];
        ui.tool = 'select';
        e.render();
        return request(
          '两点校准底图',
          '实际距离（' + e.sc.level.unit + '）',
          L.round(distance),
          (n) => {
            if (n <= 0) return '距离应为正数';
            const ratio = n / distance,
              center = L.pointAt(ps[0], L.xy(o), ratio);
            if (![o.w * ratio, o.h * ratio, ...center].every(L.num)) return '距离过大';
            e.edit(
              () => Object.assign(o, { x: center[0], y: center[1], w: o.w * ratio, h: o.h * ratio }),
              '已校准底图'
            );
          },
          'number',
          '第一个点保持原位，底图按实际距离等比缩放。'
        );
      }
      if (tool === 'position') {
        const o = e.sc.raw.get(ui.pendingId);
        if (!o) return;
        ui.tool = 'select';
        ui.pendingId = '';
        return e.edit(() => Object.assign(o, { x: ps[0][0], y: ps[0][1] }));
      }
      const o = drawing(tool, ps);
      if (['text', 'note'].includes(tool))
        return request(L.kinds[tool], '文字', '', (v) => {
          o.name = v;
          if (tool === 'text') {
            o.w = Math.max(2, v.length * 1.2);
            o.h = 1.7;
          }
          addObject(o);
        });
      addObject(o);
    }
    function idsWithContents(ids, includeLocked = false) {
      const sc = e.sc;
      const chosen = L.descendants(sc.all, new Set(ids));
      return [...chosen].filter((id) => sc.raw.has(id) && (includeLocked || !sc.locked(sc.raw.get(id))));
    }
    function erase(d, ids) {
      d.objects = d.objects.filter((o) => !ids.has(o.id));
      for (const o of d.objects) if (ids.has(o.areaId)) o.areaId = '';
      L.eraseExtra?.(d, ids);
    }
    function remove() {
      const a = e.editable();
      if (!a.length) return host.toast('请先解锁所选内容');
      const ids = new Set(a.map((o) => o.id));
      const affected = e.sc.all.filter((o) => ids.has(o.areaId) && !ids.has(o.id));
      if (
        a.some((o) => o.kind === 'area') &&
        !confirm('移除所选区域和已选内容？另有 ' + affected.length + ' 项保留并脱离区域。')
      )
        return;
      if (e.beforeRemove && !e.beforeRemove(ids)) return;
      window.PG.protect(e.sc.s, {objects: ids}, (apply) => {
        e.select([], false);
        e.edit((d) => { apply(); erase(d, ids); }, '已移除 ' + ids.size + ' 项关卡内容');
      });
    }
    function copy() {
      const sc = e.sc;
      const rows = idsWithContents(ui.selected, true).map((id) => sc.raw.get(id));
      if (!rows.length) return;
      const ids = new Set(rows.map((r) => r.id));
      const links = sc.d.passages.filter((p) => ids.has(p.from) && ids.has(p.to));
      ui.clipboard = {
        rows: structuredClone(rows),
        layers: structuredClone(sc.layers),
        origin: sc.floor.id,
        links: structuredClone(links)
      };
      return ui.clipboard;
    }
    function paste(clip, duplicate = false, newItem = false) {
      if (!clip?.rows.length) return;
      const sc = e.sc,
        step = sc.level.grid;
      if (clip.rows.some((r) => r.capsuleId && !sc.items.has(r.capsuleId)))
        return host.toast('剪贴板中的源胶囊已删除');
      if (clip.rows.some((r) => r.imageId && !sc.d.levelMedia.some((m) => m.id === r.imageId)))
        return host.toast('剪贴板中的图片已不在工程中');
      const same = clip.origin === ui.floorId;
      const idsMap = new Map();
      const rows = L.replicate(clip.rows, idsMap, same);
      for (const o of rows) if (o.node) o.node = L.add(o.node, [3, 6]);
      const ids = new Set(rows.map((r) => r.id));
      for (const o of rows) {
        const layerName = clip.layers.find((l) => l.id === o.layerId)?.name;
        const dest = sc.layers.find((a) => a.name === layerName && !a.hidden && !a.locked);
        const l = same ? sc.layerMap.get(o.layerId) : dest;
        const layer = !l || l.locked || l.hidden ? layerFor(o.kind) : l;
        if (!layer) return;
        o.floorId = ui.floorId;
        o.layerId = layer.id;
        if (L.placed(o) && same) {
          o.x += step;
          o.y += step;
        }
        if (o.areaId && !ids.has(o.areaId) && !sc.raw.has(o.areaId)) o.areaId = '';
        if (!o.areaId && o.kind !== 'area' && L.placed(o)) o.areaId = L.regionAt(sc, L.xy(o));
        o.locked = false;
        o.hidden = false;
      }
      const capsuleCopies = new Map();
      e.select(ids, false);
      ui.tool = 'select';
      e.edit(
        (d, s) => {
          if (newItem)
            for (const o of rows)
              if (o.capsuleId) {
                const key = o.capsuleId;
                if (!capsuleCopies.has(key)) {
                  const a = structuredClone(sc.items.get(key));
                  a.id = L.id();
                  a.title += ' 副本';
                  s.items.push(a);
                  capsuleCopies.set(key, a.id);
                }
                o.capsuleId = capsuleCopies.get(key);
              }
          d.objects.push(...rows);
          if (!newItem) window.SB.copyOverrides(s.behavior, idsMap);
          for (const link of clip.links) {
            d.passages.push({
              ...link,
              id: L.id(),
              levelId: ui.levelId,
              from: idsMap.get(link.from),
              to: idsMap.get(link.to),
              doorId: idsMap.get(link.doorId) || ''
            });
          }
        },
        newItem ? '已创建独立胶囊并放置' : (duplicate ? '已复制 ' : '已粘贴 ') + rows.length + ' 项'
      );
    }
    function bundle(unset = false) {
      if (!unset && e.editable().length < 2) return host.toast('请至少选择两项');
      const id = unset ? '' : L.id();
      e.update(
        (o) => {
          o.bundle = id;
        },
        unset ? '已取消编组' : '已编组'
      );
    }
    function moveFloor(id) {
      if (id === ui.floorId) return;
      const sc = e.sc,
        ids = new Set(idsWithContents(ui.selected, true)),
        rows = [...ids].map((id) => sc.raw.get(id));
      const layers = sc.d.layers.filter((l) => l.floorId === id && !l.locked && !l.hidden);
      if (!layers.length || rows.some((o) => sc.locked(o)))
        return host.toast('选区含锁定内容，或目标空间层没有可用图层');
      e.edit(() => {
        L.transferPatrols?.(sc.d, ids, id);
        for (const o of rows) {
          o.floorId = id;
          for (const p of sc.d.portals)
            if (p.objectId === o.id || (ids.has(p.objectId) && p.areaId === o.id)) p.floorId = id;
          o.layerId = (layers.find((l) => l.name === sc.layerMap.get(o.layerId).name) || layers[0]).id;
          if (!ids.has(o.areaId)) o.areaId = '';
        }
      });
      e.go(ui.levelId, id, [...ids], true);
    }
    function align(cmd) {
      const x = ['left', 'center', 'right', 'dx'].includes(cmd),
        k = x ? 'x' : 'y',
        sel = e.editable();
      const targets = sel
        .filter(L.placed)
        .map((o) => e.sc.map.get(o.id))
        .sort((a, b) => a[k] - b[k]);
      if (targets.length < 2) return;
      const b = L.boundAll(targets);
      const edge = { left: 'l', right: 'r', top: 't', bottom: 'b' }[cmd];
      const offsets = new Map();
      for (const [i, o] of targets.entries()) {
        const goal = edge
          ? b[edge] - L.bounds(o)[edge]
          : cmd.startsWith('d')
            ? targets[0][k] + (i * (targets.at(-1)[k] - targets[0][k])) / (targets.length - 1) - o[k]
            : b[k] - o[k];
        offsets.set(o.id, goal);
      }
      e.edit(() => {
        for (const [id, v] of offsets) e.sc.raw.get(id)[k] += v;
      });
    }
    function menu() {
      const targets = e.picked(),
        single = targets.length === 1 ? targets[0] : null;
      const commands = [
        ['duplicate', '复制所选', 'copy'],
        ['copy', '复制到剪贴板', 'copy'],
        ['paste', '粘贴', 'layers'],
        ['bundle', '编组', 'box'],
        ['unbundle', '取消编组', 'box'],
        ['right', '属性', 'sliders'],
        ['remove', '从关卡移除', 'remove']
      ];
      if (single?.kind === 'instance') commands.splice(1, 0, ['fork', '复制为新胶囊', 'capsule']);
      if (single)
        commands.unshift([
          'lock',
          e.sc.locked(single) ? '解锁' : '锁定',
          e.sc.locked(single) ? 'unlock' : 'lock'
        ]);
      const d = dialog(
        '关卡操作',
        commands
          .filter(([k]) => (k === 'paste' ? ui.clipboard : targets.length))
          .map(([k, label, icon]) =>
            btn('run', label, icon, k, 'ld-wide-btn ' + (k === 'remove' ? 'danger' : ''))
          )
          .join('') + btn('run', '适应整关', 'fit', 'fit', 'ld-wide-btn'),
        'ld-small'
      );
      bind(
        d,
        {
          run: (k) => {
            d.close();
            actions[k]();
          }
        },
        {}
      );
    }
    e.multiPanel = () =>
      '<div class="ld-scroll ld-padded">' +
      row(btn('bundle', '编组', 'box'), btn('unbundle', '取消编组')) +
      section(
        '对齐与分布',
        '<div class="ld-grid">' +
          Object.entries({
            left: '左对齐',
            right: '右对齐',
            center: '水平居中',
            middle: '垂直居中',
            top: '顶对齐',
            bottom: '底对齐',
            dx: '水平等距',
            dy: '垂直等距'
          })
            .map(([k, v]) => btn('align', v, '', k))
            .join('') +
          '</div>'
      ) +
      select('batchLayer', '移入图层', [['', '选择图层'], ...pairs(e.sc.layers)], '') +
      select('moveFloor', '移至空间层', pairs(e.sc.floors), ui.floorId) +
      (e.batchExtras?.() || '') +
      '</div>';
    Object.assign(actions, {
      remove,
      menu,
      duplicate: () => paste(copy(), true),
      copy: () => {
        if (copy()) host.toast('已复制关卡内容');
      },
      paste: () => paste(ui.clipboard),
      fork: () => paste(copy(), true, true),
      bundle: () => bundle(),
      unbundle: () => bundle(true),
      align,
      tool: (k) => e.tool(k),
      vertices: () => {
        ui.vertices = !ui.vertices;
        ui.vertex = null;
        e.render();
      },
      addVertex: () => {
        const o = e.picked()[0],
          ps = L.vertices(o),
          i = ui.vertex ?? 0;
        ps.splice(i + 1, 0, L.pointAt(ps[i], ps[(i + 1) % ps.length], 0.5));
        ui.vertex = i + 1;
        e.update((r) => Object.assign(r, L.fromPoints(ps)));
      },
      delVertex: () => {
        const o = e.picked()[0],
          ps = L.vertices(o);
        if (ps.length <= (L.open(o) ? 2 : 3)) return host.toast('已是最少顶点数');
        ps.splice(ui.vertex ?? 0, 1);
        ui.vertex = null;
        e.update((r) => Object.assign(r, L.fromPoints(ps)));
      }
    });
    Object.assign(changes, {
      moveFloor,
      batchLayer: (v) => {
        if (v)
          e.update((o) => {
            o.layerId = v;
          });
      }
    });
    Object.assign(e, { layerFor, addObject, place, drawing, measure, finishGeometry, idsWithContents, erase });
  }
  L.modules.push(install);
})();
