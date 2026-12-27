'use strict';
(() => {
  const P = window.PG,
    L = window.LD,
    { archive, output } = K;
  const mime = {
    md: 'text/markdown',
    csv: 'text/csv',
    html: 'text/html',
    svg: 'image/svg+xml',
    json: 'application/json'
  };
  const textFile = (data, type) => new Blob([data], { type: mime[type] + ';charset=utf-8' });
  const json = (data) => textFile(JSON.stringify(data, null, 2), 'json');
  async function file(s, raw, update = () => {}, alive = () => true) {
    const opt = P.deliveryOptions(s, raw),
      format = opt.format;
    const base = Array.from(opt.name.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-'))
      .slice(0, 55)
      .join('');
    const result = (blob, ext = format) => ({ blob, name: base + '.' + ext });
    const progress = async (step, count = 0, size = 1) => {
      update({ step, count, size });
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return alive();
    };
    if (!(await progress('整理交付范围'))) return;
    if (format === 'json') return result(json(P.editableGrowth(s, opt)), 'progression.json');
    if (format === 'engine') return result(json(P.growthEngine(s, opt)), 'progression.engine.json');
    const data = P.deliverySlice(s, opt);
    const book = await L.chunks(P.deliveryBook(data), update, alive);
    if (!book || !(await progress('生成' + P.deliveryFormats[format]))) return;
    if (format === 'html') return result(textFile(P.growthReader(book), 'html'));
    if (format === 'md') return result(textFile(P.growthMarkdown(book), 'md'));
    if (format === 'csv') return result(textFile(L.deliveryCSV(P.growthTable(book)), 'csv'));
    if (format === 'xlsx') {
      const table = P.growthTable(book);
      P.check(
        !table.some((row) => row.some((cell) => cell.length > 32767)),
        '有单元格超过工作簿字数上限，请改用 CSV'
      );
      return result(output.xlsx(table, '成长与解锁'));
    }
    const pages = await L.chunks(P.growthPlates(book), update, alive);
    if (!pages || !alive()) return;
    const width = 2400;
    if (format === 'svg') return result(textFile(output.svg(pages, width), 'svg'));
    const sheets = {},
      images = [];
    for (const [index, page] of pages.entries()) {
      if (!(await progress('绘制第 ' + (index + 1) + ' / ' + pages.length + ' 页', index, pages.length)))
        return;
      const data = await output.raster(page, width, format === 'pdf');
      if (!alive()) return;
      if (format === 'pdf') images.push(data);
      else if (pages.length === 1) return result(new Blob([data], { type: 'image/png' }));
      else sheets['growth-' + String(index + 1).padStart(3, '0') + '.png'] = data;
    }
    if (!(await progress('整理图纸', pages.length, pages.length))) return;
    return images.length ? result(output.pdf(images, width)) : result(archive.zip(sheets), 'zip');
  }
  P.growthFile = file;
})();
