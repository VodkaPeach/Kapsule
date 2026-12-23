'use strict';
(() => {
  const { esc, output: out, archive } = K;
  const W = 1800,
    H = 1200;
  const line = (x, y, content, size = 20, weight = 400) =>
    `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}">${esc(content)}</text>`;
  function wrap(value, width) {
    const lines = [];
    let current = '',
      units = 0;
    for (const ch of value) {
      const size = ch.charCodeAt(0) < 128 ? 0.67 : 1.05;
      if (units + size > width || ch === '\n') {
        lines.push(current);
        current = '';
        units = 0;
      }
      if (ch !== '\n') {
        current += ch;
        units += size;
      }
    }
    return [...lines, current];
  }
  function sheets(c, opts) {
    const list = out.selectedPorts(opts),
      span = (W - 80) / list.length;
    const dark = opts.background === '深色',
      ink = dark ? '#eef4ff' : '#162236';
    const background =
      opts.background === '透明'
        ? ''
        : `<rect width="${W}" height="${H}" fill="${dark ? '#121a29' : '#f7f9fd'}"/>`;
    const title = c.state.meta.title + ' · ' + c.scheme.name + ' / ' + K.sceneName(c.scheme, c.scene);
    const header = wrap(title, 54)
      .slice(0, 2)
      .map((v, i) => line(44, 55 + i * 36, v, 30, 650))
      .join('');
    const columns = list.map((p, i) => {
      const x = 40 + span * i;
      const image = out
        .device(c, p)
        .replace('<svg ', `<svg x="${x + 10}" y="153" width="${span - 20}" height="438" `);
      const notes = c.rows
        .filter((r) => r.platform === p)
        .flatMap((r) => {
          const first = K.position(c, r) + '  ·  ' + K.describe(c, r);
          const detail = r.source + ' / ' + K.summary(c, r) + ' / 优先级 ' + r.priority;
          const len = Math.floor((span - 45) / 19);
          return [...wrap(first, len).map((v) => [v, 600]), ...wrap(detail, len).map((v) => [v, 400])];
        });
      return { x, image, notes, name: out.caption(c, p) };
    });
    const pages = [];
    const count = Math.max(1, ...columns.map((col) => Math.ceil(col.notes.length / 18)));
    for (let i = 0; i < count; i++) {
      const body = columns
        .map(
          ({ x, name, image, notes }) =>
            line(x + 16, 132, name, 24, 600) +
            image +
            notes
              .slice(i * 18, i * 18 + 18)
              .map(([v, w], j) => line(x + 16, 628 + j * 29, v, 19, w))
              .join('')
        )
        .join('');
      pages.push(`<g style="--panel:${dark ? '#202e45' : '#fff'};--ink:${ink};--line:${dark ? '#7386a6' : '#9caac0'};--shell:${dark ? '#334766' : '#e6ebf5'}" fill="${ink}" font-family="system-ui,sans-serif">
        ${background}${header}${body}${line(50, H - 20, 'Kapsule     /     ' + (i + 1) + ' · ' + count, 17)}</g>`);
    }
    return pages;
  }
  function svg(pages, w) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${Math.round((H * pages.length * w) / W)}" viewBox="0 0 ${W} ${H * pages.length}">${pages.map((p, i) => '<g transform="translate(0 ' + i * H + ')">' + p + '</g>').join('')}</svg>`;
  }
  async function raster(page, width, jpeg) {
    const url = URL.createObjectURL(new Blob([svg([page], width)], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = Math.round((H * width) / W);
      canvas.getContext('2d').drawImage(img, 0, 0);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, jpeg ? 'image/jpeg' : 'image/png', 0.96)
      );
      if (!blob) throw Error('图片过大，请降低分辨率');
      return new Uint8Array(await blob.arrayBuffer());
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  // Each scene page uses one JPEG XObject, so Chinese glyphs survive offline without installed fonts.
  function pdf(images, width) {
    const chunks = [],
      offsets = [0],
      encoder = new TextEncoder();
    let length = 0;
    const put = (v) => {
      const bytes = typeof v === 'string' ? encoder.encode(v) : v;
      chunks.push(bytes);
      length += bytes.length;
    };
    const obj = (id, ...parts) => {
      offsets[id] = length;
      put(id + ' 0 obj\n');
      parts.forEach(put);
      put('\nendobj\n');
    };
    put('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(
      2,
      '<< /Type /Pages /Count ' +
        images.length +
        ' /Kids [' +
        images.map((_, i) => 3 + i * 3 + ' 0 R').join(' ') +
        '] >>'
    );
    images.forEach((bytes, i) => {
      const id = 3 + i * 3;
      const content = 'q 900 0 0 600 0 0 cm /Img Do Q';
      obj(
        id,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 900 600] /Resources << /XObject << /Img ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`
      );
      obj(
        id + 1,
        `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${Math.round((H * width) / W)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`,
        bytes,
        '\nendstream'
      );
      obj(id + 2, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    });
    const start = length;
    put('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
    for (const n of offsets.slice(1)) put(String(n).padStart(10, '0') + ' 00000 n \n');
    put('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF');
    return new Blob(chunks, { type: 'application/pdf' });
  }
  async function render(opts) {
    const contexts = out.contexts(opts),
      pages = contexts.flatMap((c) => sheets(c, opts));
    const width = Number(opts.width),
      name = contexts[0].state.meta.title;
    if (opts.format === 'SVG')
      return archive.download(name + '.svg', new Blob([svg(pages, width)], { type: 'image/svg+xml' }));
    const images = [];
    for (const page of pages) images.push(await raster(page, width, opts.format === 'PDF'));
    if (opts.format === 'PDF') archive.download(name + '.pdf', pdf(images, width));
    else if (images.length === 1) archive.download(name + '.png', new Blob(images, { type: 'image/png' }));
    else
      archive.download(
        name + '.zip',
        archive.zip(Object.fromEntries(images.map((v, i) => ['layout-' + (i + 1) + '.png', v])))
      );
  }
  K.actions.graphics = () =>
    out.watch(
      K.form(
        '导出设备图',
        out.fields(K.ctx, false) +
          K.choice('format', '格式', ['PNG', 'SVG', 'PDF']) +
          K.choice('width', '画布宽度 · 像素', ['1200', '1800', '2700', '3600'], '1800') +
          K.choice('background', '背景', ['浅色', '深色', '透明']) +
          '<small>多页 PNG 打包为 ZIP，SVG 保留文字和矢量路径，PDF 按场景分页并内嵌渲染图。透明背景适用于 PNG 和 SVG。</small>',
        (d) => {
          if (d.format === 'PDF' && d.background === '透明') return 'PDF 请选择浅色或深色背景';
          render(d).catch((e) => K.toast('导出失败 · ' + e.message));
        },
        [['export', '导出']]
      )
    );
  K.panels.push(() =>
    K.$('#checks .map-row').insertAdjacentHTML('beforeend', K.button('graphics', '设备图'))
  );
  Object.assign(out, { sheets, svg, raster, pdf });
})();
