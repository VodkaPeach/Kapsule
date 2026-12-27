'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { esc } = K,
    { textS, boxS, pathS } = U.art;
  const tested = new WeakMap();
  const glyphs = (asset) => {
    const previous = tested.get(asset.file);
    if (previous && previous.data === asset.file.data) return previous.has;
    const has = U.glyphCoverage(asset.file.data);
    tested.set(asset.file, { data: asset.file.data, has });
    return has;
  };
  const family = (c, a) =>
    U.fontName({ state: c.state }, a) ||
    { serif: 'serif', mono: 'monospace', sans: 'sans-serif' }[a.family] ||
    'sans-serif';
  let canvas;
  function measureFor(c, a) {
    canvas ??= document.createElement('canvas').getContext('2d');
    const fonts = family(c, a);
    if (!canvas) return;
    return (text, size, bold) => {
      canvas.font = (bold ? '700 ' : '400 ') + size + 'px ' + fonts;
      return canvas.measureText(text).width;
    };
  }
  function fontProblems(c, a, report) {
    const list = [];
    for (const id of a.fonts) {
      const asset = U.find(c.design.uiAssets, id);
      const file = U.find(c.design.uiFiles, asset?.fileId);
      if (!file?.data || U.fontStatus(id) !== '已加载') {
        report('字体', (asset?.name || '指定字体') + '未加载，已使用备用字体', '未验证');
        continue;
      }
      const has = glyphs({ file });
      if (!has) report('字体', asset.name + ' 的字形覆盖需人工核对', '未验证');
      list.push({ has, name: asset.name });
    }
    const missing = [],
      fallback = [];
    for (const char of new Set(Array.from(a.print.value))) {
      if (/\s|\p{Mark}|\p{Cf}/u.test(char) || !list[0]?.has || list[0].has(char)) continue;
      const other = list.slice(1).find((f) => f.has?.(char));
      if (other) fallback.push(char + ' → ' + other.name);
      else missing.push(char);
    }
    if (missing.length)
      report('缺字', '指定字体缺字，系统可能替代 · ' + missing.slice(0, 16).join(''), '未验证');
    if (fallback.length) report('字体', '使用备用字形 · ' + fallback.slice(0, 4).join('、'), '提示');
  }
  function printArt(n, mapping, i, color) {
    const p = n.print;
    const size = p.size,
      rtl = p.direction === 'rtl',
      id = 'text-clip-' + i;
    const x = p.x;
    const vertical = p.lines.length > 1 || p.height > p.h;
    const inner = p.lines
      .map((row, j) => {
        const y = (p.h - p.height) / 2 + size * (0.94 + j * 1.22);
        const count = p.widths[j];
        const left =
          p.scroll == null || vertical
            ? n.type === '提示' || n.type === '图标加文字'
              ? rtl
                ? p.w - count
                : 0
              : (p.w - count) / 2
            : rtl
              ? p.w - count + p.scroll
              : -p.scroll;
        let cursor = left;
        return (rtl ? [...row].reverse() : row)
          .map((v) => {
            const start = cursor;
            cursor += v.w;
            if (v.kind === 'icon') {
              const file = U.fileFor(mapping.state, U.find(mapping.state.uiDesign.uiAssets, v.assetId));
              return file
                ? `<image x="${start + size * 0.1}" y="${y - size * 0.92}" width="${size}" height="${size}" href="${esc(file)}"/>`
                : '';
            }
            if (v.kind === 'key')
              return (
                boxS(start + 1, y - size * 0.94, v.w - 2, size * 1.18, size * 0.21, '#e7f8ff', '#99b8c6', 1) +
                textS(start + v.w / 2, y, v.text, size * 0.9, '#0b2833', 'middle')
              );
            return textS(
              rtl ? cursor : start,
              y,
              v.text,
              size,
              v.emphasis ? '#ffdb88' : color,
              'start',
              `direction="${p.direction}" unicode-bidi="isolate" xml:space="preserve" font-weight="${v.emphasis ? 700 : 400}"`
            );
          })
          .join('');
      })
      .join('');
    const clip = p.scroll != null || p.overflow || p.truncated;
    const pos = p.scroll != null && vertical ? Math.max(0, (p.height - p.h) / 2) - p.scroll : 0;
    return `<g data-print="${p.direction}" transform="translate(${x} 0)"><title>${esc(p.full)}</title>${clip ? `<defs><clipPath id="${id}"><rect width="${p.w}" height="${p.h}"/></clipPath></defs>` : ''}<g ${clip ? 'clip-path="url(#' + id + ')"' : ''}><g transform="translate(0 ${pos})">${inner}</g></g></g>`;
  }
  function copyArt(n, mapping, index, plate, color) {
    const offset = n.print.direction === 'rtl' ? n.w - 36 : 11;
    const bg = n.type === '文字' ? '' : plate(n.type === '按钮' ? '#163e53' : U.art.baseFill);
    const icon =
      n.type === '提示'
        ? pathS('warning', offset, n.h / 2 - 12, 24, color)
        : n.type === '图标加文字' && !n.icon
          ? pathS('cap', offset, n.h / 2 - 12, 24, color)
          : '';
    return bg + icon + printArt(n, mapping, index, color);
  }
  Object.assign(U, { measureFor, fontProblems, printArt, copyArt });
});
