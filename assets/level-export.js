'use strict';
(() => {
  const L = window.LD,
    { archive, output } = K;
  const formats = {
    html: '离线交互稿 · HTML',
    pdf: '分页图纸 · PDF',
    png: '位图 · PNG',
    svg: '矢量图 · SVG',
    md: '交付文档 · Markdown',
    csv: '表格 · CSV',
    xlsx: '工作簿 · XLSX',
    engine: '引擎数据 · JSON',
    bundle: '整套只读资料 · ZIP',
    json: '可编辑关卡 · JSON',
    project: '完整工程 · Kapsule'
  };
  const json = (v) => JSON.stringify(v, null, 2);
  const types = {
    html: 'text/html',
    svg: 'image/svg+xml',
    md: 'text/markdown',
    csv: 'text/csv',
    json: 'application/json'
  };
  const blob = (v, k) => new Blob([v], { type: types[k] + ';charset=utf-8' });
  function editable(s, opt) {
    const X = window.WorkspaceIO,
      d = s.levelDesign,
      levels = new Set(opt.levelIds);
    const floors = d.floors.filter((f) => levels.has(f.levelId));
    const selected = new Set(opt.floorIds),
      layers = new Set(opt.layerIds);
    const area = new Set(floors.filter((f) => selected.has(f.id)).map((f) => f.id));
    const rows = d.layers.filter((a) => area.has(a.floorId));
    const scope = rows.some((r) => !layers.has(r.id))
      ? 'layers'
      : area.size < floors.length
        ? 'floors'
        : 'levels';
    const ids =
      scope === 'levels'
        ? [...levels]
        : scope === 'floors'
          ? [...area]
          : rows.filter((r) => layers.has(r.id)).map((r) => r.id);
    return X.exportData(s, 'level', { scope, ids, source: s.exchange?.source || X.currentSource() });
  }
  async function deliveryFile(s, opt, format, update = () => {}, alive = () => true) {
    const base = (opt.name.trim() || '关卡').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').slice(0, 86);
    const result = (data, ext) => ({ name: base + '.' + ext, blob: data });
    const progress = async (step, count = 0, size = 1) => {
      update({ step, count, size });
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return alive();
    };
    if (!(await progress('整理资料'))) return;
    if (format === 'project') return result(archive.pack(s), 'kapsule');
    if (format === 'json') return result(blob(json(editable(s, opt)), 'json'), 'level.json');
    const pkg =
      format === 'engine' ? L.deliverySlice(s, opt) : await L.chunks(L.prepareDelivery(s, opt), update, alive);
    if (!pkg || !alive()) return;
    const all = format === 'bundle',
      outputFiles = {};
    async function file(ext, data) {
      if (!all) return result(data, ext);
      outputFiles['level.' + ext] = new Uint8Array(await data.arrayBuffer());
    }
    const sheet = () => L.sheetTable(pkg);
    const writers = [
      ['html', 'html', () => blob(L.readerFile(pkg), 'html')],
      ['engine', 'engine.json', () => blob(json(L.engineData(pkg)), 'json')],
      ['csv', 'csv', () => blob(L.deliveryCSV(sheet()), 'csv')],
      ['xlsx', 'xlsx', () => output.xlsx(sheet(), '关卡交付')],
      ['md', 'md', () => blob(L.deliveryMarkdown(pkg), 'md')]
    ];
    for (const [k, ext, write] of writers)
      if (all || k === format) {
        if (!(await progress('生成' + formats[k]))) return;
        const out = await file(ext, write());
        if (out) return out;
      }
    if (!(await progress('准备图纸'))) return;
    const pages = await L.chunks(L.deliveryPlates(pkg), update, alive);
    if (!pages || !alive()) return;
    const width = 2400;
    if (all || format === 'svg') {
      const out = await file('svg', blob(output.svg(pages, width), 'svg'));
      if (out) return out;
    }
    const images = [];
    for (const [i, page] of pages.entries()) {
      if (!(await progress('绘制图纸 ' + (i + 1) + ' / ' + pages.length, i, pages.length))) return;
      if (all || format === 'png') {
        const png = await output.raster(page, width, false);
        if (!alive()) return;
        if (!all && pages.length === 1) return result(new Blob([png], { type: 'image/png' }), 'png');
        outputFiles['sheet-' + String(i + 1).padStart(3, '0') + '.png'] = png;
      }
      if (all || format === 'pdf') images.push(await output.raster(page, width, true));
    }
    if (!alive()) return;
    if (images.length) {
      const out = await file('pdf', output.pdf(images, width));
      if (out) return out;
    }
    if (!(await progress('打包交付文件', 1, 1))) return;
    return result(archive.zip(outputFiles), 'zip');
  }
  Object.assign(L, { deliveryFormats: formats, deliveryFile, editableLevel: editable });
})();
