'use strict';
(() => {
  const E = window.EC,
    { archive, output } = K;
  const mime = {
    html: 'text/html',
    md: 'text/markdown',
    json: 'application/json',
    csv: 'text/csv',
    tsv: 'text/tab-separated-values',
    svg: 'image/svg+xml'
  };
  const textFile = (text, key) => new Blob([text], { type: mime[key] + ';charset=utf-8' });
  const json = (data) => textFile(JSON.stringify(data, null, 2), 'json');
  const filename = (name) =>
    Array.from(name.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-'))
      .slice(0, 70)
      .join('') || '数值交付';
  function downloadData(name, ext, data) {
    archive.download(filename(name) + '.' + ext + '.json', json(data));
  }
  async function deliveryFile(s, settings, records = [], update = () => {}, alive = () => true) {
    const opt = E.deliveryOptions(s, settings),
      format = opt.format;
    const file = (blob, ext = format) => ({ name: filename(opt.name) + '.' + ext, blob });
    const progress = async (step, count = 0, size = 1) => {
      update({ step, count, size });
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return alive();
    };
    if (!(await progress('整理交付内容'))) return;
    if (format === 'archive') return file(archive.pack(s), 'kapsule');
    if (format === 'analysis') {
      return file(json(E.analysisBundle(records, opt)), 'economy.analysis.json');
    }
    const design = E.historyOnly(opt) ? null : E.deliveryDesign(s, opt);
    if (format === 'workspace') return file(json(design), 'economy.json');
    if (format === 'engine') return file(json(E.engineDelivery(s, opt, design)), 'economy.engine.json');
    const book = E.deliveryReport(s, opt, records, design);
    if (!(await progress('生成' + E.deliveryFormats[format]))) return;
    if (format === 'html') return file(textFile(E.offlineEconomy(book), format));
    if (format === 'md') return file(textFile(E.deliveryMarkdown(book), format));
    if (['xlsx', 'csv', 'tsv'].includes(format)) {
      const rows = E.deliverySheet(book, opt.tableIdForReport);
      if (format === 'xlsx') {
        E.check(
          rows.length <= 1048576 &&
            rows.every(
              (r) => r.length <= 16384 && r.every((v) => typeof v !== 'string' || v.length <= 32767)
            ),
          '行数、列数或单元格内容超出工作簿上限，请改用 CSV'
        );
        return file(output.xlsx(rows, '数值配置'));
      }
      return file(textFile('\uFEFF' + E.delimited(rows, format === 'csv' ? ',' : '\t', true), format));
    }
    const width = 2400,
      pages = format === 'pdf' ? E.documentPlates(book) : E.deliveryPlates(book, opt);
    if (format === 'svg') return file(textFile(output.svg(pages, width), format));
    const images = [],
      sheets = {};
    for (const [i, page] of pages.entries()) {
      if (!(await progress('绘制第 ' + (i + 1) + ' / ' + pages.length + ' 页', i, pages.length))) return;
      const data = await output.raster(page, width, format === 'pdf');
      if (!alive()) return;
      if (format === 'pdf') images.push(data);
      else if (pages.length === 1) return file(new Blob([data], { type: 'image/png' }));
      else sheets['economy-' + String(i + 1).padStart(3, '0') + '.png'] = data;
    }
    if (!(await progress('整理文档', pages.length, pages.length))) return;
    return images.length ? file(output.pdf(images, width)) : file(archive.zip(sheets), 'zip');
  }
  Object.assign(E, { deliveryFile, downloadData });
})();
