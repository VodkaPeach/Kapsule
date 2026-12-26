'use strict';
(() => {
  const L = window.LD,
    { fmt, placed } = L;
  const showValue = (v) =>
    typeof v === 'number' ? fmt(v, 4) : typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');
  const join = (values) => values.filter(Boolean).join(' · ');
  const number = (n, unit) => (n == null ? '' : fmt(n, 3) + ' ' + unit);
  const status = { confirm: '已确认', ignore: '已忽略', changed: '证据有变化' };
  const seconds = (n) => number(n, '秒');
  const how = (r) => (r.exited ? '已撤离' : r.pending || r.blocked || (r.finished ? '已走完' : '未走完'));
  function walkSummary(r) {
    return join([
      how(r),
      seconds(r.time),
      number(r.distance, '米'),
      r.exposure == null ? '' : '暴露 ' + seconds(r.exposure),
      r.events + ' 次事件',
      ...r.resources.map((a) => a.name + ' ' + (a.start == null ? '—' : fmt(a.start)) + ' → ' + fmt(a.value))
    ]);
  }
  function sheetRows({ state: s, opt, full, issues, checks }) {
    const d = s.levelDesign,
      show = opt.include,
      list = [];
    const items = L.byId(s.items),
      floors = L.byId(d.floors),
      layers = L.byId(d.layers),
      objects = L.byId(d.objects);
    const title = (id) => {
      const o = objects.get(id);
      return o && show.names ? L.title(o, items) : id;
    };
    for (const msg of issues) list.push({ type: '范围说明', detail: msg });
    for (const l of d.levels) {
      const here = (k) => d[k].filter((r) => r.levelId === l.id);
      function add(type, r, detail = '', extra = {}) {
        list.push({
          type,
          levelId: l.id,
          level: l.name,
          floor: floors.get(r.floorId)?.name,
          layer: layers.get(r.layerId)?.name,
          name: show.names ? r.name : r.id,
          area: r.areaId ? title(r.areaId) : '',
          unit: l.unit,
          id: r.id,
          capsuleId: r.capsuleId,
          notes: show.notes ? r.notes : '',
          detail,
          ...extra
        });
      }
      add(
        '关卡',
        l,
        join([
          l.view === 'side' ? '侧视' : '俯视',
          '1 ' + l.unit + ' = ' + number(l.meters, '米'),
          ...opt.views.map((k) => L.outputViews[k])
        ])
      );
      if (opt.views.includes('plane'))
        for (const f of here('floors')) {
          const sc = L.scene(s, l.id, f.id);
          add('空间层', f, '高度 ' + number(f.height, l.unit), { floor: f.name });
          for (const o of sc.rows) {
            const item = items.get(o.capsuleId);
            const attrs = (item?.attrs || []).map(
              (a) =>
                a.key +
                ' ' +
                showValue(L.attrValue(o, a)) +
                (a.unit ? ' ' + a.unit : '') +
                (Object.hasOwn(o.attrs || {}, a.key) ? '（覆盖）' : '')
            );
            add(
              L.kinds[o.kind],
              o,
              join([
                placed(o) ? '' : '待布置',
                o.use === '普通' ? '' : o.use,
                ...L.deliveryBlocks(o).map((k) => L.roles[k]),
                ...attrs,
                show.ranges &&
                  o.ranges
                    ?.map((r) => join([r.name, L.rangeShapes[r.shape], number(r.radius, l.unit)]))
                    .join('、')
              ]),
              { name: show.names ? sc.name(o) : o.id, x: o.x, y: o.y, w: o.w, h: o.h, angle: o.angle }
            );
          }
          if (show.routes)
            for (const r of here('routes').filter((r) => r.floorId === f.id)) {
              add(
                '路线',
                r,
                join([
                  L.routeModes[r.mode || 'once'],
                  number(L.pathSampler(L.routePath(r)).length, l.unit),
                  r.points.length + ' 个点'
                ])
              );
              r.points.forEach((p, i) =>
                add(
                  '路线点',
                  { ...p, layerId: r.layerId, floorId: r.floorId, name: r.name + ' / ' + (i + 1) },
                  join([p.wait ? '等待 ' + seconds(p.wait) : '', p.event, p.behavior]),
                  { x: p.x, y: p.y, angle: p.angle }
                )
              );
            }
        }
      if (opt.views.includes('topology')) {
        for (const o of d.objects)
          if (floors.get(o.floorId)?.levelId === l.id && o.kind === 'area') add('区域节点', o);
        for (const r of here('passages'))
          add(
            '通路',
            r,
            join([
              title(r.from) + (r.oneWay ? ' → ' : ' ↔ ') + title(r.to),
              r.condition,
              r.doorId && title(r.doorId)
            ])
          );
      }
      if (opt.views.includes('world'))
        for (const r of here('portals')) {
          const target = d.portals.find((p) => p.id === r.targetId);
          add(
            '出入口',
            r,
            join([
              r.enabled ? '已连接' : '未启用',
              target && d.levels.find((a) => a.id === target.levelId)?.name,
              target?.name
            ])
          );
        }
      if (opt.views.includes('events'))
        for (const r of here('triggers'))
          add(
            '事件',
            r,
            join([
              r.enabled === false ? '已停用' : '',
              L.events[r.event.type],
              r.event.label || r.event.key || title(r.event.objectId),
              r.condition && JSON.stringify(r.condition),
              r.responses
                .map((a) =>
                  join([
                    L.responses[a.type],
                    a.key || a.text || items.get(a.itemId)?.title || title(a.target?.ref)
                  ])
                )
                .join(' → ')
            ])
          );
      for (const g of here('generators'))
        add(
          '生成器',
          g,
          join([
            g.pool
              .map(
                (a) =>
                  (items.get(a.ref)?.title || d.kits.find((k) => k.id === a.ref)?.name) +
                  ' × ' +
                  (a.weight ?? 1)
              )
              .join('、'),
            '种子 ' + (g.seed ?? 0)
          ]),
          { x: g.x, y: g.y }
        );
      if (show.beats)
        for (const r of here('journeys'))
          for (const [i, b] of (r.beats || []).entries())
            add(
              '节奏',
              b,
              join([
                r.name + ' / ' + (i + 1),
                b.purpose,
                b.play,
                seconds(b.seconds),
                b.intensity != null ? '强度 ' + b.intensity + '/10' : ''
              ])
            );
      if (!full.includes(l.id)) continue;
      if (show.checks) {
        const findings = checks.filter((q) => q.levelId === l.id);
        if (!findings.length) add('检查', { id: l.id }, '在当前检查范围内未发现问题');
        for (const a of findings)
          add(
            '检查',
            a,
            join([L.severities[a.severity], L.checkCategories[a.category], a.detail, status[a.decision]]),
            { name: a.message, x: a.point?.[0], y: a.point?.[1] }
          );
      }
      if (show.reports) {
        const runs = here('runs');
        if (!runs.length) add('走查', { id: l.id }, '未保存走查记录');
        for (const r of runs) add('走查', r, join([r.model.name, '种子 ' + r.seed, walkSummary(r.result)]));
      }
    }
    return list;
  }
  const columns = {
    type: '类别',
    level: '关卡',
    floor: '空间层',
    layer: '图层',
    name: '名称',
    area: '所属区域',
    x: 'X',
    y: 'Y',
    w: '宽',
    h: '高',
    angle: '角度',
    unit: '单位',
    detail: '内容',
    notes: '备注',
    id: '稳定标识',
    capsuleId: '胶囊标识'
  };
  function sheetTable(pkg, rows = sheetRows(pkg)) {
    const show = pkg.opt.include;
    const keys = Object.keys(columns).filter(
      (k) =>
        !(
          (!show.coords && ['x', 'y'].includes(k)) ||
          (!show.names && k === 'name') ||
          (!show.notes && k === 'notes')
        )
    );
    return [keys.map((k) => columns[k]), ...rows.map((a) => keys.map((k) => showValue(a[k])))];
  }
  function csv(table) {
    function cell(value) {
      const s = String(value);
      const prefix = /^\s*[=+@-]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s) ? "'" : '';
      return '"' + prefix + s.replaceAll('"', '""') + '"';
    }
    return '\ufeff' + table.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  function markdown(pkg) {
    const escape = (s) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/([\\|*_`\[\]#])/g, '\\$1')
        .replace(/[\r\n]+/g, '<br>');
    const show = pkg.opt.include;
    const lines = ['# ' + escape(pkg.opt.name), '', pkg.opt.views.map((k) => L.outputViews[k]).join(' · '), ''];
    let level = null,
      group = null;
    for (const row of sheetRows(pkg)) {
      if (!row.level) {
        lines.push('> ' + escape(row.detail), '');
        continue;
      }
      if (level !== row.level) {
        level = row.level;
        group = null;
        lines.push('## ' + escape(level), '');
      }
      const section = row.type === '空间层' || row.layer ? '平面 · ' + row.floor : row.type;
      const keys = [
        'type',
        show.names ? 'name' : 'id',
        'layer',
        ...(show.coords ? ['x', 'y'] : []),
        'detail',
        ...(show.notes ? ['notes'] : [])
      ];
      if (group !== section) {
        group = section;
        lines.push(
          '',
          '### ' + escape(group),
          '',
          '| ' + keys.map((k) => columns[k]).join(' | ') + ' |',
          '| ' + keys.map(() => '---').join(' | ') + ' |'
        );
      }
      lines.push('| ' + keys.map((k) => escape(showValue(row[k]))).join(' | ') + ' |');
    }
    return lines.join('\n') + '\n';
  }
  Object.assign(L, { walkSummary, sheetRows, sheetTable, deliveryCSV: csv, deliveryMarkdown: markdown });
})();
