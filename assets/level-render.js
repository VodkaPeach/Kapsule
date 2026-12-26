'use strict';
window.LD.readerModule(() => {
  const L = window.LD,
    { esc } = K;
  const palettes = {
    light: {
      bg: '#edf3f8',
      dot: '#c7d7e7',
      line: '#d4e1ed',
      ink: '#25415e',
      paper: '#ffffff',
      blue: '#2061e9',
      focus: '#0b7d82',
      area: '#376282',
      edge: '#526f8e'
    },
    dark: {
      bg: '#101c2a',
      dot: '#253d56',
      line: '#25364c',
      ink: '#e5f0ff',
      paper: '#192a3e',
      blue: '#98bdff',
      focus: '#50dfd5',
      area: '#bdd9f5',
      edge: '#90aac7'
    }
  };
  const palette = () => palettes[document.documentElement.dataset.theme] || palettes.light;
  const images = new Map();
  function imageOf(url, invalidate) {
    if (!url) return;
    let img = images.get(url);
    if (!img) {
      img = new Image();
      images.set(url, img);
      if (images.size > 256) images.delete(images.keys().next().value);
      img.onload = () => invalidate?.();
      img.src = url;
    }
    return img.complete && img.naturalWidth ? img : null;
  }
  const minScale = 0.0001,
    maxScale = 10000;
  function fit(rows, w, h, margin = 50, unit = 1) {
    const b = rows.length ? L.boundAll(rows) : { x: 0, y: 0, w: 40 * unit, h: 30 * unit };
    const z = L.clamp(
      Math.min(
        Math.max(30, w - 2 * margin) / Math.max(unit * 4, b.w),
        Math.max(30, h - 2 * margin) / Math.max(unit * 4, b.h)
      ),
      minScale,
      maxScale
    );
    return { x: b.x, y: b.y, z };
  }
  function camera(pose, w, h) {
    const { z, x, y } = pose;
    const origin = [w / 2 - x * z, h / 2 - y * z];
    const screen = ([a, b]) => [a * z + origin[0], b * z + origin[1]];
    const world = ([a, b]) => [(a - origin[0]) / z, (b - origin[1]) / z];
    return { w, h, z, x, y, origin, screen, world, view: L.box([world([0, 0]), world([w, h])]) };
  }
  function path(ps, close = false, smooth = false) {
    let d = 'M' + ps[0];
    for (let i = 1; i < ps.length; i++) {
      if (smooth && i < ps.length - 1) d += 'Q' + ps[i] + ' ' + L.pointAt(ps[i], ps[i + 1], 0.5);
      else d += 'L' + ps[i];
    }
    return d + (close ? 'Z' : '');
  }
  const shape = (o) => {
    const a = o.w / 2,
      b = o.h / 2;
    if (o.points || L.open(o) || o.shape === 'diamond')
      return path(
        L.localPoints(o).map(([x, y]) => [x * o.w, y * o.h]),
        !L.open(o),
        o.kind === 'curve' || o.kind === 'pen'
      );
    if (o.kind === 'ellipse' || o.shape === 'ellipse')
      return `M-${a} 0A${a} ${b} 0 1 0 ${a} 0A${a} ${b} 0 1 0 -${a} 0Z`;
    if (o.shape === 'capsule') {
      const r = Math.min(a, b);
      return `M${-a + r} -${b}H${a - r}a${r} ${r} 0 0 1 ${r} ${r}V${b - r}a${r} ${r} 0 0 1 -${r} ${r}H${-a + r}a${r} ${r} 0 0 1 -${r} -${r}V${-b + r}a${r} ${r} 0 0 1 ${r} -${r}Z`;
    }
    return `M-${a} -${b}h${o.w}v${o.h}h-${o.w}Z`;
  };
  function grid(g, sc, c, t) {
    const { w, h, z, origin } = c;
    let step = sc.level.grid * z;
    const major = sc.level.major > 1 ? sc.level.major : 5;
    while (step < 7) step *= major;
    const n = step * major;
    g.save();
    g.fillStyle = t.dot;
    g.beginPath();
    for (let x = origin[0] % step; x < w; x += step)
      for (let y = origin[1] % step; y < h; y += step) g.rect(Math.round(x), Math.round(y), 1.5, 1.5);
    g.fill();
    g.strokeStyle = t.line;
    g.lineWidth = 1;
    g.beginPath();
    for (let x = origin[0] % n; x < w; x += n) {
      g.moveTo(Math.round(x) + 0.5, 0);
      g.lineTo(Math.round(x) + 0.5, h);
    }
    for (let y = origin[1] % n; y < h; y += n) {
      g.moveTo(0, Math.round(y) + 0.5);
      g.lineTo(w, Math.round(y) + 0.5);
    }
    g.stroke();
    g.restore();
  }
  function text(g, str, x, y, size, ink, paper, align = 'center') {
    g.save();
    g.font = '600 ' + size + 'px "PingFang SC",system-ui,sans-serif';
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    if (paper) {
      g.strokeStyle = paper;
      g.lineWidth = 3;
      g.strokeText(str, x, y);
    }
    g.fillStyle = ink;
    g.fillText(str, x, y);
    g.restore();
  }
  const paintIcon = (glyph, color) =>
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 32 32">${L.mark(glyph, color)}</svg>`
    );
  const labels = { text: 1, note: 1, pin: 1, dimension: 1, area: 1, room: 1 };
  function label(o, sc, z, opts) {
    if (opts.compactNames && o.kind === 'instance' && Math.max(o.w, o.h) * z < 23 && !opts.selected?.has(o.id))
      return null;
    if (opts.namedOnly && !o.name && !['instance', 'dimension'].includes(o.kind)) return null;
    if (opts.hideNames && !['text', 'note', 'dimension'].includes(o.kind)) return null;
    const required = ['text', 'note', 'dimension'].includes(o.kind);
    const show =
      required ||
      (o.label !== 'never' &&
        (opts.names ||
          o.label === 'always' ||
          opts.selected?.has(o.id) ||
          (o.label !== 'selected' &&
            (labels[o.kind] || (o.kind === 'instance' && Math.max(o.w, o.h) * z >= 58)))));
    if (!show) return null;
    let name = sc.name(o);
    const size = o.fontSize
      ? Math.max(6, o.fontSize * z)
      : o.kind === 'text'
        ? Math.max(11, o.h * z * 0.7)
        : o.kind === 'area'
          ? 13
          : 11;
    let [x, y] = [0, (o.h * z) / 2 + 10];
    if (o.kind === 'area' || o.kind === 'room') y = (-o.h * z) / 2 + Math.min((o.h * z) / 2, 14);
    if (o.kind === 'text') y = 0;
    if (o.kind === 'dimension') {
      const ps = L.vertices(o);
      name = L.fmt(L.dist(ps[0], ps.at(-1))) + ' ' + sc.level.unit;
      y = -10;
    }
    if (o.kind === 'note') {
      const p = L.vertices(o).at(-1);
      x = (p[0] - o.x) * z;
      y = (p[1] - o.y) * z - 10;
    }
    return { name, size, x, y };
  }
  function metrics(o, sc, c, opt) {
    const { z } = c,
      t = opt.t;
    const instance = o.kind === 'instance',
      icon = (instance && o.display === 'icon') || o.kind === 'pin',
      photo = o.kind === 'image' || o.kind === 'background' || (instance && o.display === 'image');
    const capsule = instance && o.display === 'capsule';
    const url = photo && sc.media.get(o.imageId)?.data;
    const w = o.w * z,
      h = o.h * z;
    const drawShape =
      !['text', 'pin'].includes(o.kind) &&
      (!instance || o.display === 'shape' || o.footprint || opt.footprints);
    const fill = !(L.open(o) || (photo && url) || o.kind === 'text');
    const ink = o.stroke || o.color;
    const lw = o.thickness
      ? Math.max(0.7, o.thickness * z)
      : o.kind === 'wall'
        ? Math.max(2, 0.5 * z)
        : o.kind === 'area'
          ? 1.3
          : 1.5;
    const alpha = (o.opacity ?? 1) * (sc.layerMap.get(o.layerId)?.opacity ?? 1);
    const dash = o.dashed || (o.kind === 'area' && o.dashed !== false) || (instance && o.display !== 'shape');
    const side = Math.max(17, w, h);
    const glyph = o.kind === 'pin' ? 'pin' : o.glyph;
    let [iw, ih] = [side, side];
    if (glyph === 'door') [iw, ih] = [Math.max(w, 13), Math.max(h, 13)];
    const stroke = photo && url ? 'none' : ink;
    const color = o.fill || o.color,
      fillOpacity = o.fillOpacity ?? (instance ? 0.18 : o.kind === 'area' ? 0.05 : 0.23);
    const caption = label(o, sc, z, opt);
    return {
      icon,
      capsule,
      photo,
      url,
      w,
      h,
      drawShape,
      fill,
      ink,
      lw,
      alpha,
      dash,
      iw,
      ih,
      glyph,
      stroke,
      color,
      fillOpacity,
      caption,
      t
    };
  }
  function crop(o) {
    const [left, top, right, bottom] = o.crop || [0, 0, 0, 0];
    return [left, top, 1 - left - right, 1 - top - bottom];
  }
  function arrow(o, z) {
    const ps = L.localPoints(o).map(([x, y]) => [x * o.w * z, y * o.h * z]);
    const b = ps.at(-1),
      angle = L.heading(ps.at(-2), b);
    return path([L.add(b, L.rotate([-9, -4], angle)), b, L.add(b, L.rotate([-9, 4], angle))]);
  }
  function drawOne(g, o, sc, c, opt) {
    const [x, y] = c.screen(L.xy(o)),
      z = c.z;
    const m = metrics(o, sc, c, opt);
    g.save();
    g.globalAlpha *= m.alpha;
    g.translate(x, y);
    g.save();
    if (o.angle) g.rotate(L.rad(o.angle));
    if (o.flipX || o.flipY) g.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
    if (m.drawShape) {
      g.save();
      g.scale(z, z);
      const p = new Path2D(shape(o));
      if (m.fill) {
        g.save();
        g.globalAlpha *= m.fillOpacity;
        g.fillStyle = m.color;
        g.fill(p);
        g.restore();
      }
      if (m.stroke !== 'none') {
        if (m.dash) g.setLineDash([4 / z, 3 / z]);
        g.lineWidth = m.lw / z;
        g.strokeStyle = m.stroke;
        g.stroke(p);
        if (o.kind === 'wall' && m.lw > 3) {
          g.strokeStyle = m.t.bg;
          g.lineWidth = (m.lw * 0.35) / z;
          g.setLineDash([8 / z, 3 / z]);
          g.stroke(p);
        }
      }
      g.restore();
    }
    if (o.kind === 'arrow' || o.kind === 'note') {
      g.strokeStyle = m.ink;
      g.lineWidth = m.lw;
      g.stroke(new Path2D(arrow(o, z)));
    }
    if (m.photo) {
      const img = imageOf(m.url, opt.invalidate);
      if (img) {
        const [a, b, w, h] = crop(o);
        g.drawImage(
          img,
          a * img.width,
          b * img.height,
          w * img.width,
          h * img.height,
          -m.w / 2,
          -m.h / 2,
          m.w,
          m.h
        );
      } else if (!m.url) text(g, '缺图', 0, 0, 11, m.t.ink, m.t.paper);
    }
    if (m.icon) {
      const img = imageOf(paintIcon(m.glyph, o.color), opt.invalidate);
      if (img) {
        if (m.glyph === 'door' && m.h > m.w) {
          g.rotate(Math.PI / 2);
          g.drawImage(img, -m.ih * 0.6, -m.iw * 0.85, m.ih * 1.2, m.iw * 1.7);
        } else g.drawImage(img, -m.iw / 2, -m.ih / 2, m.iw, m.ih);
      }
    }
    if (m.capsule) {
      const name = sc.items.get(o.capsuleId).title;
      g.font = '600 12px system-ui';
      const w = Math.max(36, g.measureText(name).width + 22);
      g.fillStyle = m.t.paper;
      g.strokeStyle = o.color;
      g.lineWidth = 1.5;
      g.beginPath();
      g.roundRect(-w / 2, -12, w, 24, 12);
      g.fill();
      g.stroke();
      text(g, name, 0, 0, 12, m.t.ink);
    }
    if (o.kind === 'text') text(g, m.caption.name, 0, 0, m.caption.size, m.ink, m.t.paper);
    g.restore();
    if (m.caption && o.kind !== 'text' && (!m.capsule || o.name)) {
      const l = m.caption;
      text(g, l.name, l.x, l.y, l.size, m.t.ink, m.t.paper);
    }
    g.restore();
  }
  // A paused camera can reuse the static plane while actors and visibility advance independently.
  function paintBackdrop(g, sc, c, opt) {
    const cache = opt.backdrop;
    const view = [
      g.canvas.width,
      g.canvas.height,
      c.x,
      c.y,
      c.z,
      c.w,
      c.h,
      opt.t,
      opt.grid,
      opt.solo,
      opt.clip,
      opt.names,
      opt.footprints
    ];
    if (!cache.view || cache.scene !== sc || view.some((v, i) => v !== cache.view[i])) {
      const canvas = (cache.canvas ??= document.createElement('canvas'));
      canvas.width = g.canvas.width;
      canvas.height = g.canvas.height;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(g.getTransform());
      paint(ctx, sc, c, { ...opt, backdrop: null });
      cache.view = view;
      cache.scene = sc;
    }
    g.save();
    g.resetTransform();
    g.drawImage(cache.canvas, 0, 0);
    g.restore();
  }
  function paint(g, sc, c, opt = {}) {
    const t = (opt.t = opt.t || palette());
    if (opt.backdrop && !opt.overlay && !sc.media.size && sc.rows.length > 1000)
      return paintBackdrop(g, sc, c, opt);
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'round';
    if (!opt.overlay) {
      g.fillStyle = t.bg;
      g.fillRect(0, 0, c.w, c.h);
    }
    if (!sc.level) {
      g.restore();
      return;
    }
    if (opt.grid) grid(g, sc, c, t);
    const limit = sc.level.boundary;
    if (limit) {
      const edge = new Path2D(path(limit.map(c.screen), true));
      g.strokeStyle = t.focus;
      g.lineWidth = 2;
      g.setLineDash([8, 5]);
      g.stroke(edge);
      g.setLineDash([]);
      if (opt.clip) g.clip(edge);
    }
    opt.underlay?.(g, c, sc);
    const rows = sc.index.query(L.pad(c.view, 50 / c.z));
    const simplified = rows.length > 800;
    for (let o of rows) {
      if ((opt.solo && o.layerId !== opt.solo) || opt.exclude?.has(o.id)) continue;
      if (opt.transform) o = opt.transform(o);
      if (!o) continue;
      if (simplified && Math.max(o.w, o.h) * c.z < 10 && !opt.selected?.has(o.id) && !o.imageId) {
        const x = c.w / 2 + (o.x - c.x) * c.z,
          y = c.h / 2 + (o.y - c.y) * c.z;
        const size = o.kind === 'instance' ? 4 : 1.5;
        g.fillStyle = o.color;
        g.globalAlpha =
          (o.opacity ?? 1) * (sc.layerMap.get(o.layerId)?.opacity ?? 1) * (opt.overlay?.alpha ?? 1);
        g.fillRect(x - size / 2, y - size / 2, Math.max(size, o.w * c.z), Math.max(size, o.h * c.z));
        g.globalAlpha = opt.overlay?.alpha ?? 1;
      } else drawOne(g, o, sc, c, opt);
    }
    g.restore();
  }
  function svgShape(o, sc, c, opt) {
    const m = metrics(o, sc, c, opt),
      z = c.z,
      [x, y] = c.screen(L.xy(o));
    const p = shape(o);
    const text = (s, x, y, size) =>
      `<text x="${x}" y="${y}" font-weight="600" text-anchor="middle" dominant-baseline="central" font-size="${size}" stroke="${m.t.paper}" stroke-width="3" paint-order="stroke" fill="${m.t.ink}">${esc(s)}</text>`;
    let art = m.drawShape
      ? `<path d="${p}" transform="scale(${z})" stroke="${m.stroke}" stroke-width="${m.lw / z}" fill="${m.fill ? m.color : 'none'}" fill-opacity="${m.fillOpacity}" ${m.dash ? 'stroke-dasharray="' + 4 / z + ' ' + 3 / z + '"' : ''}/>`
      : '';
    if (o.kind === 'arrow' || o.kind === 'note')
      art += `<path d="${arrow(o, z)}" fill="none" stroke="${m.ink}" stroke-width="${m.lw}"/>`;
    if (m.icon)
      art += `<svg x="${-m.iw / 2}" y="${-m.ih / 2}" width="${m.iw}" height="${m.ih}" viewBox="0 0 32 32" preserveAspectRatio="none">${L.mark(m.glyph, o.color)}</svg>`;
    if (m.photo && m.url) {
      const [a, b, w, h] = crop(o);
      art += `<svg x="${-m.w / 2}" y="${-m.h / 2}" width="${m.w}" height="${m.h}" viewBox="${a} ${b} ${w} ${h}" preserveAspectRatio="none" overflow="hidden"><image width="1" height="1" preserveAspectRatio="none" href="${m.url}"/></svg>`;
    } else if (m.photo) art += text('缺图', 0, 0, 12);
    if (m.capsule) {
      const name = sc.items.get(o.capsuleId).title,
        w = name.length * 12 + 24;
      art +=
        `<rect x="${-w / 2}" y="-12" width="${w}" height="24" rx="12" stroke="${o.color}" fill="${m.t.paper}"/>` +
        text(name, 0, 0, 12);
    }
    const l = m.caption,
      caption = l && (!m.capsule || o.name) ? text(l.name, l.x, l.y, l.size) : '';
    return `<g transform="translate(${x} ${y})" opacity="${m.alpha}"><g transform="rotate(${o.angle}) scale(${o.flipX ? -1 : 1} ${o.flipY ? -1 : 1})">${art}${o.kind === 'text' ? caption : ''}</g>${o.kind === 'text' ? '' : caption}</g>`;
  }
  function boardSVG(sc, opts = {}) {
    const { w = 1440, h = 960 } = opts,
      t = opts.t || palette();
    const rows = sc.visible.filter((o) => !opts.solo || opts.solo === o.layerId);
    const c = camera(opts.pose || fit(rows, w, h, Math.min(w, h) * 0.08, sc.level.grid), w, h);
    const limit = sc.level.boundary;
    const pathData = limit ? path(limit.map(c.screen), true) : '';
    const clip = opts.clip && limit;
    const art = rows.map((o) => svgShape(o, sc, c, { ...opts, t })).join('');
    const id = 'bound-' + L.id();
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(sc.level.name + ' · ' + sc.floor.name)}" stroke-linejoin="round" stroke-linecap="round" font-family="system-ui,sans-serif"><rect width="100%" height="100%" fill="${t.bg}"/>${limit ? `<path d="${pathData}" stroke="${t.focus}" stroke-width="2" fill="none" stroke-dasharray="8 5"/>` : ''}${clip ? `<clipPath id="${id}"><path d="${pathData}"/></clipPath><g clip-path="url(#${id})">` : ''}${opts.underlay?.(sc, c) || ''}${art}${opts.extra?.(sc, c) || ''}${clip ? '</g>' : ''}</svg>`;
  }
  function previewFigure(c) {
    const floors = new Set(c.included.floors);
    for (const o of c.out.objects) if (c.included.objects.has(o.id)) floors.add(o.floorId);
    if (!floors.size) for (const f of c.out.floors) if (c.included.levels.has(f.levelId)) floors.add(f.id);
    const sketches = c.result.levelDesign.floors
      .filter((f) => floors.has(f.id))
      .map((f) => {
        const sc = L.scene(c.result, f.levelId, f.id);
        if (!sc.visible.length) return '';
        return (
          '<strong>' + esc(sc.level.name + ' · ' + f.name) + '</strong>' + boardSVG(sc, { w: 760, h: 400 })
        );
      })
      .join('');
    return (L.previewExtra?.(c) || '') + sketches;
  }
  async function downloadImage(sc, format, opts = {}) {
    const name = sc.level.name + '-' + sc.floor.name + '.' + format;
    const blob = new Blob([boardSVG(sc, opts)], { type: 'image/svg+xml;charset=utf-8' });
    if (format === 'svg') return K.archive.download(name, blob);
    const image = new Image();
    image.src = URL.createObjectURL(blob);
    try {
      await image.decode();
      const board = document.createElement('canvas');
      board.width = image.width * 2;
      board.height = image.height * 2;
      board.getContext('2d').drawImage(image, 0, 0, board.width, board.height);
      const png = await new Promise((resolve) => board.toBlob(resolve));
      if (!png) throw Error('无法生成图片');
      K.archive.download(name, png);
    } finally {
      URL.revokeObjectURL(image.src);
    }
  }
  Object.assign(L, {
    palette,
    paperPalette: palettes.light,
    minScale,
    maxScale,
    fit,
    camera,
    path,
    shape,
    grid,
    text,
    drawOne,
    paint,
    boardSVG,
    previewFigure,
    downloadImage
  });
});
