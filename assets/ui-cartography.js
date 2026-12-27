'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { esc } = K;
  const { textS, boxS, ringS, at } = U.art;
  function terrain(w, c, r) {
    const L = window.LD;
    const canvas = document.createElement('canvas');
    const factor = Math.min(2, 2048 / Math.max(c.w, c.h));
    canvas.width = Math.max(1, c.w * factor);
    canvas.height = Math.max(1, c.h * factor);
    const g = canvas.getContext('2d');
    g.scale(factor, factor);
    const palette = {
      ...L.paperPalette,
      bg: '#133248',
      area: '#529aa4',
      paper: '#21425d',
      ink: '#f7f8ff',
      edge: '#86adbd'
    };
    g.fillStyle = '#0d202e';
    g.fillRect(0, 0, c.w, c.h);
    const landscape = {
      t: palette,
      readOnly: true,
      names: false,
      grid: false,
      solo: r.layerId || '',
      selected: new Set(),
      exclude: w.geometry().dynamic,
      transform: (o) =>
        o.hidden ||
        w.q.hidden.has(o.id) ||
        w.disabled(o) ||
        o.ranges?.length ||
        (o.kind === 'instance' && !o.blockSight && !o.blockPlayer) ||
        o.kind === 'text'
          ? null
          : o
    };
    // Clip terrain to just the prefix the chosen walkthrough has already explored.
    if (r.fog !== false && w.model.remember !== false && w.cursor > 0) {
      const mask = document.createElement('canvas');
      mask.width = canvas.width;
      mask.height = canvas.height;
      const ctx = mask.getContext('2d');
      ctx.scale(factor, factor);
      const visited = new Set();
      for (const f of w.frames.slice(0, w.cursor)) {
        if (f.q.floorId !== w.q.floorId || !f.sight) continue;
        const key = f.q.pos.join(',') + '-' + f.q.angle + '-' + f.q.eventCount;
        if (visited.has(key)) continue;
        visited.add(key);
        ctx.save();
        L.clipSight(ctx, c, f.sight);
        ctx.fillRect(0, 0, c.w, c.h);
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-in';
      const paint = document.createElement('canvas');
      paint.width = canvas.width;
      paint.height = canvas.height;
      const back = paint.getContext('2d');
      back.scale(factor, factor);
      L.paint(back, w.sc, c, landscape);
      ctx.drawImage(paint, 0, 0, c.w, c.h);
      g.save();
      g.globalAlpha = 0.46;
      g.drawImage(mask, 0, 0, c.w, c.h);
      g.restore();
    }
    g.save();
    L.clipSight(g, c, w.frames[w.cursor].sight || L.visibleArea(w.geometry().world, w.q, w.model));
    L.paint(g, w.sc, c, landscape);
    g.restore();
    return canvas.toDataURL();
  }
  function camera(m, r, w, h) {
    return window.LD.camera(
      { x: m.pos[0], y: m.pos[1], z: (Math.min(w, h) * (r.zoom ?? 1)) / (r.span || 45) },
      w,
      h
    );
  }
  function captureTerrain(w, m, r, width, height) {
    return terrain(w, camera(m, r, width, height), r);
  }
  function mapArt(a, mapping, i) {
    const m = a.map,
      r = m.config,
      w = a.w,
      h = a.h,
      mid = [w / 2, h / 2],
      id = 'ui-map-' + i;
    const c = camera(m, r, w, h);
    const dir = r.orientation === 'player' ? -90 - m.angle : 0;
    const zoom = r.mode === 'art' ? r.zoom : 1;
    const shape =
      r.shape === 'polygon'
        ? `<polygon points="${r.points.map(([x, y]) => (x * w) / 100 + ',' + (y * h) / 100).join(' ')}"/>`
        : r.shape === 'circle'
          ? `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2 - 1 > 0 ? w / 2 - 1 : w / 2}" ry="${h / 2 - 1 > 0 ? h / 2 - 1 : h / 2}"/>`
          : `<rect width="${w}" height="${h}" rx="${a.radius || 0}"/>`;
    const colour = { enemy: '#ff8074', goal: '#ffdb79', item: '#bed6f3', exit: '#70efaa' };
    const size = r.expanded ? 6 : 3;
    const media =
      r.mode === 'art'
        ? U.fileFor(mapping.state, U.find(mapping.state.uiDesign.uiAssets, r.assetId))
        : mapping.layout.readback
          ? m.terrain
          : terrain(U.worldView(mapping.layout, r), c, r);
    let html =
      `<defs><clipPath id="${id}">${shape}</clipPath></defs><g clip-path="url(#${id})">` +
      boxS(0, 0, w, h, 0, '#0e2234');
    html += `<g transform="rotate(${dir} ${mid[0]} ${mid[1]})">`;
    if (media)
      html += `<image data-terrain="" x="${(w * (1 - zoom)) / 2}" y="${(h * (1 - zoom)) / 2}" width="${w * zoom}" height="${h * zoom}" href="${esc(media)}" preserveAspectRatio="xMidYMid slice"/>`;
    for (const o of m.markers) {
      const [x, y] = c.screen(o.pos),
        color = colour[o.kind];
      if (x < -size || y < -size || x > w + size || y > h + size) continue;
      html +=
        `<g data-map-id="${esc(o.id)}" data-map-kind="${o.kind}" transform="translate(${x} ${y}) rotate(${-dir})">` +
        (o.kind === 'item'
          ? ringS(0, 0, size, o.seen ? color : 'none', color, 1)
          : `<path d="M0 -${size + 1}l${size + 1} ${size + 1} -${size + 1} ${size + 1} -${size + 1} -${size + 1}z" stroke="${color}" fill="${o.seen ? color : '#16333e'}" stroke-width="1.5"/>`) +
        (r.names || r.expanded
          ? textS(
              0,
              -size - 4,
              o.name + (o.cross ? ' · ' + o.cross : ''),
              r.expanded ? 16 : 10,
              '#effcff',
              'middle'
            )
          : '') +
        '</g>';
    }
    if (!r.include || r.include.includes('player'))
      html += `<g data-map-kind="player" transform="translate(${w / 2} ${h / 2}) rotate(${m.angle})"><path d="M9 0 -6 -6 -3 0 -6 6Z" fill="#62eff1" stroke="white" stroke-width="1.2"/></g>`;
    html += '</g></g>';
    return (
      html +
      `<g fill="none" stroke="${esc(a.line || '#91d9e7')}" stroke-width="${a.stroke || 1.3}">${shape}</g>`
    );
  }
  function direction(a) {
    const rad = (a.direction * Math.PI) / 180;
    const delta = Math.max(
      1,
      Math.min(
        (a.w * 0.38) / Math.max(0.01, Math.abs(Math.cos(rad))),
        (a.h * 0.42) / Math.max(0.01, Math.abs(Math.sin(rad)))
      )
    );
    return `<g transform="translate(${a.w / 2 + Math.cos(rad) * delta} ${a.h / 2 + Math.sin(rad) * delta}) rotate(${a.direction})"><path d="M10 0 -6 -7 -3 0 -6 7Z" stroke="#071d27" stroke-width="1.25" fill="#ffdc79"/></g>`;
  }
  Object.assign(U, { mapArt, direction, captureTerrain });
});
