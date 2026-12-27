'use strict';
(() => {
  const U = window.UID,
    { archive, output, esc } = K;
  const mime = {
    html: 'text/html;charset=utf-8',
    md: 'text/markdown;charset=utf-8',
    json: 'application/json',
    csv: 'text/csv;charset=utf-8',
    svg: 'image/svg+xml',
    png: 'image/png'
  };
  const step = () => new Promise((resolve) => setTimeout(resolve, 0));
  const blob = (content, type) => new Blob([content], { type: mime[type] });
  const json = (content) => blob(JSON.stringify(content, null, 2), 'json');
  const tag = (n) => String(n).padStart(3, '0');
  const limit = (s, n) =>
    Array.from(s || '')
      .slice(0, n)
      .join('');
  const xml = (v) => esc(v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  const css =
    'svg{font-family:system-ui,sans-serif}.digits{font-variant-numeric:tabular-nums}.ui-safe{fill:none;stroke:#ffbe59;stroke-dasharray:8 5;stroke-width:1.5}.ui-axis{fill:none;stroke:#8bc4fe77;stroke-dasharray:4}';
  // Use a detached delivery copy. Decoding is not a listening test.
  async function verifyFiles({ files, state }, update, alive) {
    const problems = [];
    let audio;
    for (const [i, file] of files.entries()) {
      update({ step: '读取素材', current: i + 1, total: files.length });
      if (!alive()) return;
      const image = !file.mime;
      const assets = state.uiDesign.uiAssets.filter((a) => a[image ? 'mediaId' : 'fileId'] === file.id);
      try {
        if (image) {
          const img = new Image();
          img.src = file.data;
          await img.decode();
        } else if (file.mime.startsWith('font/')) {
          for (const a of assets) if (!(await U.loadFont(state, a.id))) throw Error();
        } else {
          audio ??= new OfflineAudioContext(1, 1, 44100);
          const content = file.data.slice(file.data.indexOf(',') + 1);
          const bytes =
            Uint8Array.fromBase64?.(content) || Uint8Array.from(atob(content), (x) => x.charCodeAt(0));
          await audio.decodeAudioData(bytes.buffer);
        }
      } catch {
        delete file.data;
        if (image) {
          delete state.controls.media[file.id];
          state.controls.missing[file.id] = file.name;
        }
        for (const a of assets.length ? assets : [null])
          problems.push({
            type: '读取素材',
            message: (a?.name || file.name) + ' · 当前浏览器无法读取，已保留引用，请检查文件或格式',
            severity: '错误',
            result: '未验证',
            assetId: a?.id,
            file: file.id
          });
      }
    }
    return problems;
  }
  async function buildDelivery(c, opt, update = () => {}, alive = () => true) {
    if (!alive()) return;
    const task = U.prepareDelivery(c, opt);
    let start = -Infinity,
      verified;
    for (;;) {
      const progress = task.next(verified);
      if (progress.done) return alive() ? progress.value : undefined;
      if (progress.value.files) {
        verified = await verifyFiles(progress.value, update, alive);
        if (!alive()) return;
        continue;
      }
      if (performance.now() - start > 15) {
        update(progress.value);
        await step();
        if (!alive()) return;
        start = performance.now();
      }
    }
  }
  function artList(pkg) {
    const { frames, opt } = pkg,
      figures = [];
    if (opt.images !== 'flow')
      for (const f of frames)
        figures.push({ name: 'screen-' + tag(figures.length + 1), frame: f, title: f.title });
    if (opt.images !== 'scene') {
      const used = new Set();
      for (const f of frames) {
        const flow = U.activeFlow(f.context);
        if (!flow || !flow.nodes.length || used.has(flow.id)) continue;
        used.add(flow.id);
        figures.push({ name: 'flow-' + tag(used.size), frame: f, title: flow.name, flow });
      }
    }
    return figures;
  }
  function graphic(pkg, entry) {
    const { frame: f, flow, title } = entry,
      { opt } = pkg;
    const image = flow
      ? U.flowFigure(f.context, flow, title)
      : U.figure(f.context, {
          rows: f.rows,
          safe: opt.safe,
          hits: opt.hits,
          title,
          background: opt.background !== 'transparent',
          backdrop: opt.background === 'game'
        });
    const { w, h } = image.d || image,
      width = opt.width,
      height = Math.max(1, Math.round((width * h) / w));
    const style = css + U.embeddedFonts(image.svg, pkg.state);
    const svg = image.svg
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(
        /^(<svg [^>]*?)width="[\d.]+" height="[\d.]+"/,
        (_, open) => open + 'width="' + width + '" height="' + height + '"'
      )
      .replace(/^(<svg [^>]*>)/, (m) => m + '<title>' + xml(title) + '</title><style>' + style + '</style>');
    return { svg, width, height, name: entry.name, title };
  }
  async function png({ width, height, svg }) {
    U.check(width * height <= 33554432 && height <= 16384, '画面过长，请调低导出宽度或改用 SVG');
    const canvas = document.createElement('canvas'),
      img = new Image();
    const url = URL.createObjectURL(blob(svg, 'svg'));
    try {
      img.src = url;
      await img.decode();
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(img, 0, 0, width, height);
      const data = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      U.check(data, '图片超过浏览器限制，请降低宽度');
      return data;
    } finally {
      URL.revokeObjectURL(url);
      canvas.width = canvas.height = 1;
    }
  }
  const text = (x, y, value, size = 23, weight = 400, ink = '#263c55', anchor = 'start') =>
    `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${ink}" text-anchor="${anchor}">${xml(value)}</text>`;
  const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  function lines(label, w, size = 23) {
    const v = [];
    for (const s of String(label ?? '—').split(/\r\n?|\n/)) {
      let current = '',
        units = 0;
      for (const ch of s) {
        const n = /[il. ,|]/.test(ch)
          ? 0.38
          : /[A-ZMW@%#]/.test(ch)
            ? 0.95
            : /[\x21-\x7f]/.test(ch)
              ? 0.68
              : 1.1;
        if (current && (units + n) * size > w) {
          v.push(current);
          current = '';
          units = 0;
        }
        current += ch;
        units += n;
      }
      v.push(current);
    }
    return v;
  }
  function pageFrame(pkg, body, index) {
    const { opt } = pkg;
    return `<g font-family="system-ui,sans-serif">${rect(0, 0, 1800, 1200, 'white')}
      ${rect(0, 0, 1800, 7, '#2b6cd8')}${text(68, 64, limit(opt.name, 42), 31, 650)}
      ${text(1732, 62, U.deliveryOptions.mode[opt.mode] + '  /  ' + pkg.result, 23, 550, '#375b84', 'end')}
      ${body}${rect(68, 1130, 1664, 1, '#cfdeef')}
      ${text(68, 1172, 'Kapsule    /    界面设计', 20, 500, '#587291')}
      ${text(1732, 1172, index, 21, 600, '#587291', 'end')}</g>`;
  }
  function figurePage(pkg, picture, i) {
    const { title, svg, width, height } = picture;
    const scale = Math.min(1664 / width, 920 / height);
    const w = width * scale,
      h = height * scale;
    const art = svg
      .replace(/^<svg /, '<svg x="' + (1800 - w) / 2 + '" y="' + (163 + (920 - h) / 2) + '" ')
      .replace(/width="[\d.]+" height="[\d.]+"/, 'width="' + w + '" height="' + h + '"');
    return pageFrame(
      pkg,
      text(68, 124, limit(title, 58), 26, 600, '#155abb') + rect(68, 163, 1664, 920, '#eaf0f7') + art,
      i
    );
  }
  function* textPages(pkg, first = 1) {
    let y = 105,
      body = '',
      index = first;
    const bottom = 1090;
    function finish() {
      const page = pageFrame(pkg, body, index++);
      y = 105;
      body = '';
      return page;
    }
    for (const { title, columns, rows } of U.deliverySections(pkg)) {
      const shortTitle = limit(title.replace(/\s+/g, ' '), 120);
      const n = columns.length;
      const share = n === 2 ? [0.24, 0.76] : n === 3 ? [0.25, 0.28, 0.47] : [0.2, 0.21, 0.2, 0.39];
      const starts = share.map((_, i) => 68 + 1664 * share.slice(0, i).reduce((a, b) => a + b, 0));
      function section(cont) {
        const label = shortTitle + (cont ? '（续）' : '');
        for (const line of lines(label, 1630, 28)) {
          body += text(68, y + 30, line, 28, 650, '#175fba');
          y += 44;
        }
        body += rect(68, y + 5, 1664, 48, '#e7f0fc');
        columns.forEach((t, i) => (body += text(starts[i] + 14, y + 37, t, 22, 650, '#294969')));
        y += 58;
      }
      const heading = 102 + Math.max(0, lines(shortTitle, 1630, 28).length - 1) * 44;
      if (body && y + heading + Math.min(rows.length, 2) * 53 > bottom) yield finish();
      section(false);
      for (const row of rows) {
        const cols = row.map((str, i) => lines(str, share[i] * 1664 - 34));
        const count = Math.max(...cols.map((v) => v.length));
        for (let line = 0; line < count;) {
          if (y + 56 > bottom) {
            yield finish();
            section(true);
          }
          const room = Math.floor((bottom - y - 20) / 33);
          const take = Math.max(1, Math.min(count - line, room));
          cols.forEach((v, i) => {
            for (const [j, s] of v.slice(line, line + take).entries())
              body += text(starts[i] + 14, y + 33 + j * 33, s, 23, i ? 400 : 560);
          });
          line += take;
          y += take * 33 + 20;
          body += rect(68, y - 1, 1664, 1, '#dbe4ed');
        }
      }
      y += 23;
    }
    if (body) yield finish();
  }
  async function renderDelivery(pkg, update = () => {}, alive = () => true) {
    const { opt } = pkg,
      { format } = opt;
    const bag = format === 'bundle',
      files = Object.create(null);
    const base =
      limit(
        opt.name
          .trim()
          .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
          .replace(/^\.+/, ''),
        72
      ) || '界面设计';
    const file = (blob, ext) => ({ name: base + '.' + ext, blob });
    const progress = async (label, current = 0, total = 1) => {
      if (!alive()) return false;
      update({ step: label, current, total });
      await step();
      return alive();
    };
    const save = async (name, data) => {
      files[name] = new Uint8Array(await data.arrayBuffer());
    };
    if (!(await progress('整理交付内容'))) return;
    if (format === 'workspace') {
      const ws = { ...pkg.workspace, uiDeliveries: [U.deliveryPreset(opt)] };
      return file(json(ws), 'ui.json');
    }
    U.check(pkg.frames.length, '没有可交付的画面，请先补齐情境');
    let table;
    const sheet = () => (table ??= U.deliverySheet(pkg));
    for (const [kind, ext, make] of [
      ['html', 'html', () => blob(U.readerFile(pkg), 'html')],
      ['engine', 'engine.json', () => json(U.engineData(pkg))],
      ['md', 'md', () => blob(U.deliveryMarkdown(pkg), 'md')],
      ['csv', 'csv', () => blob(U.deliveryCSV(sheet()), 'csv')],
      ['xlsx', 'xlsx', () => output.xlsx(sheet(), '界面设计')]
    ]) {
      if (!bag && kind !== format) continue;
      if (!(await progress('生成' + U.deliveryFormats[kind]))) return;
      const result = make();
      if (!bag) return file(result, ext);
      await save('ui.' + ext, result);
    }
    const list = artList(pkg),
      pages = [],
      pdf = bag || format === 'pdf';
    U.check(list.length || pdf, '范围内没有可绘制的流程，请添加流程节点或改为界面效果图');
    const pdfWidth = Math.max(1800, Math.min(3200, opt.width));
    for (const [i, item] of list.entries()) {
      if (!(await progress('绘制' + (item.flow ? '流程' : '画面'), i + 1, list.length))) return;
      const pic = graphic(pkg, item);
      for (const ext of ['svg', 'png']) {
        if (!bag && ext !== format) continue;
        const result = ext === 'svg' ? blob(pic.svg, ext) : await png(pic);
        if (!alive()) return;
        if (!bag && list.length === 1) return file(result, ext);
        await save(pic.name + '.' + ext, result);
      }
      if (pdf) pages.push(await output.raster(figurePage(pkg, pic, pages.length + 1), pdfWidth, true));
    }
    if (pdf) {
      for (const page of textPages(pkg, pages.length + 1)) {
        if (!(await progress('排版设计文档 · 第 ' + (pages.length + 1) + ' 页'))) return;
        pages.push(await output.raster(page, pdfWidth, true));
      }
      if (!alive()) return;
      const result = output.pdf(pages, pdfWidth);
      if (!bag) return file(result, 'pdf');
      await save('ui.pdf', result);
    }
    if (!(await progress('打包文件', 1))) return;
    return file(archive.zip(files), 'zip');
  }
  Object.assign(U, {
    renderDelivery,
    buildDelivery,
    deliveryArt: artList,
    deliveryGraphic: graphic,
    deliveryPages: textPages,
    deliveryPlate: figurePage
  });
})();
