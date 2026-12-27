'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { esc } = K;
  const fitModes = {
    contain: '等比适应',
    native: '原始尺寸',
    cover: '填满裁剪',
    stretch: '拉伸',
    tile: '平铺',
    nine: '九宫格',
    frames: '序列帧'
  };
  const fonts = new Map();
  function fontName(mapping, n) {
    if (n.fonts?.length)
      return n.fonts
        .map((fontId) => fontName(mapping, { fontId }))
        .filter(Boolean)
        .concat('sans-serif')
        .join(',');
    const id = n.fontId;
    if (!id) return;
    const state = mapping.state;
    const data = U.fileFor(state, U.find(state.uiDesign.uiAssets, id));
    if (!data || !window.FontFace) return;
    if (fonts.get(id)?.data !== data) {
      const prev = fonts.get(id);
      if (prev) document.fonts.delete(prev.face);
      const name = 'Kapsule' + U.uid().replaceAll('-', '');
      const face = new FontFace(name, 'url("' + data + '")');
      const entry = { name, data, face, loaded: false };
      fonts.set(id, entry);
      document.fonts.add(face);
      face.load().then(
        () => (entry.loaded = true),
        () => (entry.failed = true)
      );
    }
    return fonts.get(id).name;
  }
  async function loadFont(state, fontId) {
    if (!fontName({ state }, { fontId })) return false;
    const { face } = fonts.get(fontId);
    await face.loaded;
    return face.status === 'loaded';
  }
  const fontStatus = (id) =>
    fonts.get(id)?.failed ? '读取失败' : fonts.get(id)?.loaded ? '已加载' : '未验证';
  function imageArt(n, url, i, small = false) {
    const m = n.imageMode || {},
      w = small ? n.h * 0.68 : n.w,
      h = small ? n.h * 0.68 : n.h;
    const W = n.sourceW || w,
      H = n.sourceH || h;
    const x = Math.min(m.x || 0, W - 1),
      y = Math.min(m.y || 0, H - 1);
    const sw = Math.max(0.01, Math.min(W - x, m.w || W)),
      sh = Math.max(0.01, Math.min(H - y, m.h || H));
    const id = 'uimg-' + i;
    const cut = (l, t, a, b, u, v, tw, th, mode = 'none', extra = '') =>
      `<svg overflow="hidden" x="${u}" y="${v}" width="${tw}" height="${th}" viewBox="${l} ${t} ${a} ${b}" preserveAspectRatio="${mode}">${extra}<use href="#${id}"/></svg>`;
    let image;
    if (m.fit === 'nine') {
      const border = Math.min(m.border || 12, sw / 3, sh / 3);
      const edge = Math.min(border, w / 3, h / 3);
      const xs = [x, x + border, x + sw - border, x + sw],
        ys = [y, y + border, y + sh - border, y + sh];
      const dx = [0, edge, w - edge, w],
        dy = [0, edge, h - edge, h];
      image = '';
      for (let r = 0; r < 3; r++)
        for (let j = 0; j < 3; j++)
          image += cut(
            xs[j],
            ys[r],
            xs[j + 1] - xs[j],
            ys[r + 1] - ys[r],
            dx[j],
            dy[r],
            dx[j + 1] - dx[j],
            dy[r + 1] - dy[r]
          );
    } else if (m.fit === 'tile') {
      image = `<defs><pattern id="${id}-tile" patternUnits="userSpaceOnUse" width="${sw}" height="${sh}">${cut(x, y, sw, sh, 0, 0, sw, sh)}</pattern></defs><rect width="${w}" height="${h}" fill="url(#${id}-tile)"/>`;
    } else if (m.fit === 'native') image = cut(x, y, sw, sh, (w - sw) / 2, (h - sh) / 2, sw, sh);
    else if (m.fit === 'frames') {
      const cols = m.cols || 1,
        rows = m.rows || 1,
        frames = cols * rows,
        rate = m.rate || 12;
      const box = (j) => [
        x + ((j % cols) * sw) / cols,
        y + (Math.floor(j / cols) * sh) / rows,
        sw / cols,
        sh / rows
      ];
      const index = Math.floor((n.previewTime || 0) * rate) % frames;
      const animation =
        n.previewTime != null || n.reducedMotion
          ? ''
          : `<animate attributeName="viewBox" calcMode="discrete" dur="${frames / rate}s" values="${Array.from({ length: frames }, (_, j) => box(j).join(' ')).join(';')}" repeatCount="indefinite"/>`;
      image = cut(...box(index), 0, 0, w, h, 'xMidYMid meet', animation);
    } else
      image = cut(
        x,
        y,
        sw,
        sh,
        0,
        0,
        w,
        h,
        m.fit === 'stretch' ? 'none' : m.fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'
      );
    const clip =
      m.mask === 'circle'
        ? `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}"/>`
        : `<rect width="${w}" height="${h}" rx="${m.mask === 'round' ? n.radius || 8 : 0}"/>`;
    return `<defs><image id="${id}" href="${esc(url)}" width="${W}" height="${H}" preserveAspectRatio="none"/><clipPath id="${id}-mask">${clip}</clipPath></defs><g transform="translate(${small ? 8 : 0} ${small ? n.h * 0.16 : 0})" clip-path="url(#${id}-mask)">${image}${m.amount ? `<rect width="${w}" height="${h}" fill="${esc(m.overlay)}" opacity="${m.amount / 100}"/>` : ''}</g>`;
  }
  function embeddedFonts(svg, state) {
    const rules = [];
    for (const asset of state.uiDesign.uiAssets) {
      const font = fonts.get(asset.id);
      if (!font || !svg.includes(font.name) || font.data !== U.fileFor(state, asset)) continue;
      rules.push('@font-face{font-family:' + font.name + ';src:url("' + font.data + '")}');
    }
    return rules.join('\n');
  }
  Object.assign(U, { fitModes, imageArt, fontName, loadFont, fontStatus, embeddedFonts });
});
