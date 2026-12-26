'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const t = L.paperPalette,
    ink = t.ink,
    mute = t.edge;
  const truncate = (s, n = 24) =>
    Array.from(String(s ?? '')).length > n
      ? Array.from(String(s))
          .slice(0, n - 1)
          .join('') + '…'
      : String(s ?? '');
  const text = (x, y, v, size = 20, color = ink, weight = 400, anchor = 'start') =>
    `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${esc(v)}</text>`;
  const bar = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  const line = (p, color, width = 2, dash = '') =>
    `<path d="${L.path(p)}" fill="none" stroke="${color}" stroke-width="${width}" ${dash ? 'stroke-dasharray="' + dash + '"' : ''}/>`;
  function gridAndCoords(sc, c, show) {
    if (!show.grid && !show.coords) return '';
    const {
      w,
      h,
      origin: [x, y],
      z
    } = c;
    let step = sc.level.grid;
    while (step * z < 12) step *= 5;
    const gap = step * z;
    let art = '';
    const ticks = (start, max, axis) => {
      const n = Math.max(1, Math.ceil(95 / gap));
      for (let a = start % gap; a < max; a += gap) {
        if (a < 0) continue;
        const i = Math.round((a - start) / gap),
          major = i % n === 0;
        if (show.grid)
          art += line(
            axis
              ? [
                  [0, a],
                  [w, a]
                ]
              : [
                  [a, 0],
                  [a, h]
                ],
            major ? '#bdcfe3' : '#dce7f2',
            major ? 1.2 : 0.8
          );
        if (show.coords && major && a > 40 && a < max - 26)
          art += text(
            axis ? 12 : a,
            axis ? a : 24,
            L.fmt(i * step, 5),
            14,
            mute,
            500,
            axis ? 'start' : 'middle'
          );
      }
    };
    ticks(x, w, false);
    ticks(y, h, true);
    return art;
  }
  function ruler(sc, c) {
    const ideal = (190 * sc.level.meters) / c.z,
      power = 10 ** Math.floor(Math.log10(ideal)),
      n = ([5, 2, 1].find((a) => a * power <= ideal) || 1) * power;
    const width = (n * c.z) / sc.level.meters,
      y = c.h - 25;
    return (
      bar(26, y - 36, width + 34, 48, '#ffffff') +
      line(
        [
          [42, y - 7],
          [42, y],
          [42 + width, y],
          [42 + width, y - 7]
        ],
        ink,
        2.5
      ) +
      text(42, y - 13, L.fmt(n, 7) + ' m', 15, ink, 600)
    );
  }
  function rangeInk(o, c, world) {
    let art = '';
    for (const r of o.ranges || []) {
      if (r.disabled) continue;
      const info = L.rangeGeometry(o, r),
        color = r.color || o.color;
      const ps = L.visibility(world, info.center, info.radius, r.block, o.id);
      if (ps?.length === 0) continue;
      const id = 'sight-' + L.id();
      const path =
        L.path(info.points.map(c.screen), true) + (info.inner ? L.path(info.inner.map(c.screen), true) : '');
      const def = ps ? `<clipPath id="${id}"><path d="${L.path(ps.map(c.screen), true)}"/></clipPath>` : '';
      art += `${def}<path d="${path}" fill="${color}" stroke="${color}" fill-opacity="${r.opacity ?? 0.18}" stroke-width="1.4" fill-rule="evenodd" ${ps ? 'clip-path="url(#' + id + ')"' : ''}/>`;
    }
    return art;
  }
  function routeInk(r, c) {
    const color = r.color || t.blue;
    return (
      line(L.routePath(r).map(c.screen), color, 2.6, '8 5') +
      r.points
        .map((p, i) => {
          const [x, y] = c.screen(L.xy(p));
          return (
            `<circle cx="${x}" cy="${y}" r="9" fill="#fff" stroke="${color}" stroke-width="2"/>` +
            text(x, y + 4, i + 1, 11, color, 700, 'middle')
          );
        })
        .join('')
    );
  }
  const fitPlane = (sc, opt, w, h) => {
    const rows = [...sc.visible];
    const fitPoints = (ps) => {
      if (ps?.length) rows.push({ ...L.fromPoints(ps), kind: 'rect' });
    };
    if (opt.include.routes)
      for (const a of sc.d.routes) if (a.floorId === sc.floor.id) fitPoints(L.routePath(a));
    fitPoints(sc.level.boundary);
    return L.fit(rows, w, h, Math.min(w, h) * 0.07, sc.level.grid);
  };
  function* plane(sc, opt) {
    const show = opt.include,
      w = 1696,
      h = 962,
      pose = fitPlane(sc, opt, w, h);
    const routes = sc.d.routes.filter((a) => a.floorId === sc.floor.id);
    let ranges = '';
    if (show.ranges) {
      const c = L.camera(pose, w, h),
        space = L.space(sc),
        list = sc.visible.filter((o) => o.ranges?.length);
      for (const [i, o] of list.entries()) {
        ranges += rangeInk(o, c, space);
        if (i % 8 === 0) yield { step: '计算有效范围', count: i + 1, size: list.length };
      }
    }
    const svg = L.boardSVG(sc, {
      w,
      h,
      t,
      pose,
      namedOnly: true,
      names: show.names,
      hideNames: !show.names,
      underlay: (sc, c) => gridAndCoords(sc, c, show) + ranges,
      extra: (sc, c) =>
        (show.routes ? routes.map((r) => routeInk(r, c)).join('') : '') + (show.scale ? ruler(sc, c) : '')
    });
    const legend = show.legend
      ? [
          ['区域', t.focus],
          ['墙体', mute],
          ...(show.routes
            ? routes.slice(0, 4).map((r, i) => [show.names ? r.name : '路线 ' + (i + 1), r.color || t.blue])
            : []),
          ...(show.ranges ? [['有效范围', '#c45c33']] : [])
        ]
      : [];
    return {
      title: sc.floor.name,
      sub: sc.level.name + '  /  平面',
      data:
        sc.visible.length +
        ' 个对象  ·  ' +
        (sc.level.view === 'side' ? '侧视' : '俯视') +
        '  ·  单位 ' +
        sc.level.unit,
      body: `<g transform="translate(52 115)">${svg}</g>`,
      legend
    };
  }
  function graph(sc, view) {
    const { d, level } = sc;
    if (view === 'events') return L.eventGraph(sc);
    if (view === 'world') {
      const ports = L.byId(d.portals);
      return {
        nodes: d.levels.map((r, i) => ({
          id: r.id,
          row: r,
          name: r.name,
          sub:
            d.floors.filter((f) => f.levelId === r.id).length +
            ' 个空间层 · ' +
            d.portals.filter((p) => p.levelId === r.id).length +
            ' 个出入口',
          initial: [(i % 3) * 19, Math.floor(i / 3) * 11]
        })),
        links: d.portals
          .filter((p) => ports.has(p.targetId))
          .map((p) => ({
            name: p.name,
            from: p.levelId,
            to: ports.get(p.targetId).levelId,
            off: !p.enabled,
            oneWay: !p.returnable
          }))
      };
    }
    const floors = L.byId(sc.floors);
    return {
      nodes: d.objects
        .filter((o) => o.kind === 'area' && floors.has(o.floorId))
        .map((r, i) => ({
          id: r.id,
          row: r,
          name: sc.name(r),
          color: r.color,
          sub: floors.get(r.floorId).name,
          initial: [(i % 3) * 14, Math.floor(i / 3) * 10]
        })),
      links: d.passages
        .filter((p) => p.levelId === level.id)
        .map((r) => ({ ...r, off: ['closed', 'locked'].includes(r.initial) }))
    };
  }
  function network(sc, view, opt) {
    const { nodes, links } = graph(sc, view);
    const w = 1696,
      h = 962,
      ids = L.byId(nodes),
      names = opt.include.names;
    const id = 'arr-' + L.id();
    const pts = nodes.map((n) => n.row.node || n.initial);
    const box = L.box(pts.length ? pts : [[0, 0]]);
    const z = Math.min(26, (w - 64) / (box.w + 11), (h - 72) / (box.h + 5));
    const c = L.camera({ x: box.x, y: box.y, z }, w, h);
    const nw = 10 * z,
      nh = 4 * z;
    nodes.forEach((n, i) => {
      n.at = c.screen(pts[i]);
    });
    let art = `<defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="${mute}"/></marker></defs>`;
    const seen = new Map();
    for (const r of links) {
      const a = ids.get(r.from)?.at,
        b = ids.get(r.to)?.at;
      if (!a || !b || L.dist(a, b) < 0.01) continue;
      const key = JSON.stringify([r.from, r.to].sort()),
        n = seen.get(key) || 0;
      seen.set(key, n + 1);
      const offset = L.rotate(
        [0, (n % 2 ? 1 : -1) * (n + 1) * 0.8 * z],
        L.heading(a, b) + (r.from < r.to ? 0 : 180)
      );
      const m = L.add(L.pointAt(a, b, 0.5), offset);
      const edge = (p) =>
        L.pointAt(
          p,
          m,
          Math.min(1, 1 / Math.max((2 * Math.abs(p[0] - m[0])) / nw, (2 * Math.abs(p[1] - m[1])) / nh))
        );
      art += `<path d="${L.path([edge(a), m, edge(b)])}" fill="none" stroke="${mute}" stroke-width="${z * 0.085}" marker-end="url(#${id})" ${!r.oneWay ? 'marker-start="url(#' + id + ')"' : ''} ${r.off ? 'stroke-dasharray="5 5"' : ''}/>`;
      if (names)
        art += `<g stroke="${t.bg}" stroke-width="6" paint-order="stroke">${text(m[0], m[1] - 5, truncate(r.name, 10), z * 0.67, mute, 600, 'middle')}</g>`;
    }
    for (const [i, n] of nodes.entries()) {
      const [x, y] = n.at,
        colour = n.color || t.focus;
      art += `<g data-node="${i}" transform="translate(${x - nw / 2} ${y - nh / 2})"><title>${esc(n.name)}</title><rect width="${nw}" height="${nh}" rx="${z * 0.34}" fill="#fff" stroke="${t.dot}" stroke-width="2"/>${bar(0, z * 0.28, z * 0.25, nh - z * 0.56, colour)}${text(z * 0.65, z * 1.72, names ? truncate(n.name, 10) : i + 1, z * 0.84, ink, 650)}${text(z * 0.65, z * 3, names ? truncate(n.sub, 13) : L.outputViews[view], z * 0.64, mute)}</g>`;
    }
    if (!nodes.length)
      art += text(
        w / 2,
        h / 2,
        '选定范围没有' + (view === 'events' ? '触发器' : '区域'),
        28,
        mute,
        500,
        'middle'
      );
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="system-ui,sans-serif">${bar(0, 0, w, h, t.bg)}${art}</svg>`;
    return {
      title: L.outputViews[view],
      sub: view === 'world' ? opt.name : sc.level.name,
      data: nodes.length + ' 个节点  ·  ' + links.length + ' 条连接',
      body: `<g transform="translate(52 115)">${svg}</g>`,
      svg,
      nodes: nodes.map((n) => ({ id: n.objectId || n.id, name: n.name, sub: n.sub })),
      legend: opt.include.legend
        ? [
            [view === 'events' ? '事件流' : '连接方向', t.focus],
            ['虚线 · 未启用或关闭', mute]
          ]
        : []
    };
  }

  // Keep every line of long notes. The same pages feed vector, bitmap and image-backed PDF exports.
  function wrap(value, n) {
    let line = '',
      size = 0;
    const lines = [];
    for (const ch of String(value)) {
      const width = ch.charCodeAt(0) < 128 ? 0.6 : 1;
      if (size + width > n || ch === '\n') {
        lines.push(line);
        size = 0;
        line = '';
      }
      if (ch !== '\n') {
        line += ch;
        size += width;
      }
    }
    if (line) lines.push(line);
    return lines;
  }
  function supplements(pkg) {
    const notes = pkg.opt.include.notes;
    const list = L.sheetRows(pkg).filter(
      (r) => ['节奏', '检查', '走查', '范围说明'].includes(r.type) || (notes && r.notes)
    );
    const pages = [];
    let y, page;
    for (const r of list) {
      const detail = [...new Set([r.detail, r.notes].filter(Boolean))].join('　');
      const title = [...new Set([r.level, r.name || r.layer].filter(Boolean))].join(' · ');
      const lines = wrap(detail || title, 67);
      let j = 0;
      while (j < lines.length) {
        if (!page || y > 1010) {
          page = { title: '关卡记录', sub: pkg.opt.name, data: '备注、节奏与验证', body: '', legend: [] };
          pages.push(page);
          y = 142;
        }
        const colour = r.type === '检查' ? '#ae4a24' : t.focus;
        page.body +=
          bar(52, y - 21, 6, 25, colour) +
          text(78, y, r.type + (j ? '（续）' : ''), 19, colour, 600) +
          text(264, y, truncate(title, 57), 23, ink, 650);
        y += 37;
        while (y < 1070 && j < lines.length) {
          page.body += text(264, y, lines[j++], 20, mute);
          y += 31;
        }
        page.body += bar(52, y - 6, 1696, 1, t.line);
        y += 39;
      }
    }
    return pages;
  }
  function decorate(page, i, n) {
    let x = 55;
    let legend = '';
    for (const [label, color] of page.legend) {
      const value = truncate(label, 11);
      legend += bar(x, 1124, 14, 14, color) + text(x + 24, 1138, value, 18, mute, 500);
      x += Array.from(value).length * 18 + 65;
    }
    return `<g font-family="system-ui,sans-serif">${bar(0, 0, 1800, 1200, '#fff')}${bar(52, 40, 6, 53, t.blue)}${text(77, 51, truncate(page.sub, 50), 17, mute, 550)}${text(77, 91, truncate(page.title, 34), 30, ink, 680)}${text(1748, 81, truncate(page.data, 47), 19, mute, 500, 'end')}${page.body}${legend}${text(1748, 1138, 'Kapsule     /     ' + (i + 1) + '  ·  ' + n, 18, mute, 500, 'end')}</g>`;
  }
  function* plates(pkg) {
    const { state: s, opt } = pkg,
      d = s.levelDesign;
    const pages = [];
    for (const l of d.levels)
      for (const view of opt.views) {
        if (view === 'plane')
          for (const f of d.floors.filter((a) => a.levelId === l.id)) {
            yield { step: '绘制 ' + f.name, count: pages.length, size: d.floors.length };
            pages.push(yield* plane(L.scene(s, l.id, f.id), opt));
          }
        else if (view !== 'world' || l === d.levels[0]) pages.push(network(L.scene(s, l.id), view, opt));
      }
    pages.push(...supplements(pkg));
    return pages.map((p, i) => decorate(p, i, pages.length));
  }
  Object.assign(L, { deliveryPlates: plates, deliveryNetwork: network, deliveryFit: fitPlane });
})();
