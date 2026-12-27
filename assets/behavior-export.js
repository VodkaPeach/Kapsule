'use strict';
(() => {
  const B = window.SB;
  const mime = {
    json: 'application/json',
    md: 'text/markdown',
    csv: 'text/csv',
    svg: 'image/svg+xml',
    html: 'text/html'
  };
  const fileName = (s) =>
    s
      .replace(/[\u0000-\u001f\\/:*?"<>|]/g, ' ')
      .trim()
      .slice(0, 58) || '状态与行为';
  async function renderDelivery(a, opts, update = () => {}, alive = () => true) {
    const { output, archive } = K,
      { format, width } = opts;
    const expect = () => {
      if (!alive()) throw Error('已取消导出');
    };
    const progress = async (step, count, total) => {
      expect();
      update(step, count, total);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect();
    };
    function result(data, ext = format) {
      expect();
      const suffix = ext === 'json' ? '.behavior-data.json' : '.' + ext;
      return {
        name: fileName(a.name) + suffix,
        blob:
          data instanceof Blob ? data : new Blob([data], { type: (mime[ext] || 'text/plain') + ';charset=utf-8' })
      };
    }
    await progress('整理交付内容', 0, 1);
    if (format === 'json') return result(JSON.stringify(a, null, 2) + '\n');
    const sections = B.deliverySections(a);
    if (format === 'md') return result(B.behaviorMarkdown(a, sections));
    if (format === 'csv') return result(B.behaviorCsv(B.behaviorSheet(a, sections)));
    if (format === 'xlsx') return result(output.xlsx(B.behaviorSheet(a, sections), '行为设计'));
    const diagrams = [];
    for (const m of a.behavior.machines) {
      await progress('绘制图表', diagrams.length, a.behavior.machines.length);
      diagrams.push(B.diagram(a, m));
    }
    if (format === 'html') return result(B.readerFile(a, diagrams, sections));
    const pages = B.deliveryPages(a, diagrams, sections, {
      toc: format === 'pdf',
      appendix: format === 'pdf' || opts.appendix
    });
    if (format === 'svg') return result(output.svg(pages, +width));
    const images = [];
    for (const page of pages) {
      await progress(format === 'pdf' ? '生成文档' : '生成图片', images.length, pages.length);
      images.push(await output.raster(page, +width, format === 'pdf'));
    }
    if (format === 'pdf') return result(output.pdf(images, +width));
    if (images.length === 1) return result(new Blob(images, { type: 'image/png' }));
    await progress('打包图片', images.length, pages.length);
    return result(
      archive.zip(
        Object.fromEntries(
          images.map((bytes, i) => [
            String(i + 1).padStart(3, '0') + '-' + fileName(diagrams[i]?.name || '交付说明') + '.png',
            bytes
          ])
        )
      ),
      'zip'
    );
  }
  B.renderDelivery = renderDelivery;
})();
