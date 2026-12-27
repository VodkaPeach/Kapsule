'use strict';
(() => {
  const E = window.EC,
    { check } = E;
  const byteLimit = 64 * 1024 * 1024,
    cellLimit = 2000000;
  const safeText = (v) =>
    typeof v === 'string' && /^[\s\u0000]*[=+@-]/.test(v) && !E.numericLiteral.test(v.trim()) ? "'" + v : v;
  function delimited(rows, sep = '\t', safe = false) {
    return rows
      .map((row) =>
        row
          .map((value) => {
            const s = String((safe ? safeText(value) : value) ?? '');
            return /["\r\n]/.test(s) || s.includes(sep) ? '"' + s.replaceAll('"', '""') + '"' : s;
          })
          .join(sep)
      )
      .join('\r\n');
  }
  function parseDelimited(source, sep = '\t') {
    const input = source.replace(/^\uFEFF/, '');
    check(input.length <= byteLimit, '文件太大，请分批导入');
    const rows = [];
    let row = [],
      v = '',
      quoted = false,
      total = 0;
    function push() {
      check(++total <= cellLimit, '单元格过多，请分批导入');
      row.push(v);
      v = '';
    }
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if (quoted) {
        if (ch === '"') {
          if (input[i + 1] === '"') {
            v += ch;
            i++;
          } else quoted = false;
        } else v += ch;
      } else if (!v && ch === '"') quoted = true;
      else if (ch === sep) push();
      else if (ch === '\r' || ch === '\n') {
        push();
        rows.push(row);
        row = [];
        if (ch === '\r' && input[i + 1] === '\n') i++;
      } else v += ch;
    }
    check(!quoted, '引号未闭合，请检查表格文件');
    if (v || row.length || input.endsWith('"')) {
      push();
      rows.push(row);
    }
    return rows;
  }
  const decode = (b) => new TextDecoder('utf-8', { fatal: true }).decode(b);
  // Workbook imports only read the relationship and cell parts. External links are never opened.
  async function workbook(buffer) {
    check(buffer.byteLength <= byteLimit, '工作簿大于 64 MiB，请分批导入');
    const dv = new DataView(buffer),
      u16 = (i) => dv.getUint16(i, true),
      u32 = (i) => dv.getUint32(i, true);
    let end = dv.byteLength - 22;
    while (
      end >= 0 &&
      end >= dv.byteLength - 65557 &&
      (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== dv.byteLength)
    )
      end--;
    check(end >= 0 && end >= dv.byteLength - 65557, '工作簿不完整或格式不受支持');
    const files = new Map();
    let pos = u32(end + 16),
      total = 0;
    for (let i = 0; i < u16(end + 10); i++) {
      check(u32(pos) === 0x02014b50, '工作簿目录损坏');
      const offset = u32(pos + 42),
        len = u32(pos + 24),
        size = u32(pos + 20),
        method = u16(pos + 10),
        crc = u32(pos + 16),
        name = decode(new Uint8Array(buffer, pos + 46, u16(pos + 28)));
      check(
        !files.has(name) && !(u16(pos + 8) & 1) && u32(offset) === 0x04034b50,
        '请使用未加密的有效 XLSX 文件'
      );
      const start = offset + 30 + u16(offset + 26) + u16(offset + 28);
      check(start + size <= u32(end + 16), '工作簿内容不完整');
      if (
        /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(
          name
        )
      ) {
        total += len;
        check(total <= byteLimit, '解压后表格超过 64 MiB，请拆分工作簿');
        files.set(name, { start, len, size, method, crc });
      }
      pos += 46 + u16(pos + 28) + u16(pos + 30) + u16(pos + 32);
    }
    async function xml(name) {
      const part = files.get(name);
      check(part, '工作簿缺少 ' + name);
      const { start, len, size, method, crc } = part;
      let raw = new Uint8Array(buffer, start, size);
      if (method === 8) {
        check(typeof DecompressionStream === 'function', '浏览器不支持解压工作簿，请改用 CSV 或 TSV');
        const reader = new Blob([raw])
          .stream()
          .pipeThrough(new DecompressionStream('deflate-raw'))
          .getReader();
        const out = new Uint8Array(len);
        let offset = 0;
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            check(offset + value.length <= len, '表格大小与目录不符');
            out.set(value, offset);
            offset += value.length;
          }
        } finally {
          await reader.cancel();
        }
        check(offset === len, '工作簿解压不完整');
        raw = out;
      } else check(method === 0, '不支持此工作簿的压缩方式');
      check(raw.length === len && K.archive.crc(raw) === crc, '工作簿校验未通过');
      const str = decode(raw);
      check(!/<!(DOCTYPE|ENTITY)/i.test(str), '不支持带外部实体的表格');
      const doc = new DOMParser().parseFromString(str, 'application/xml');
      check(!doc.querySelector('parsererror'), '工作表内容损坏');
      return doc;
    }
    const all = (el, tag) => Array.from(el.getElementsByTagNameNS('*', tag));
    const rich = (el) =>
      all(el, 't')
        .map((t) => t.textContent)
        .join('');
    const names = await xml('xl/workbook.xml'),
      rels = await xml('xl/_rels/workbook.xml.rels');
    const targets = new Map(
      all(rels, 'Relationship')
        .filter((a) => a.getAttribute('TargetMode') !== 'External')
        .map((r) => [r.getAttribute('Id'), r.getAttribute('Target')])
    );
    const sheets = [];
    const shared = files.has('xl/sharedStrings.xml')
      ? all(await xml('xl/sharedStrings.xml'), 'si').map(rich)
      : [];
    for (const sheet of all(names, 'sheet')) {
      const id = Array.from(sheet.attributes).find((a) => a.localName === 'id')?.value;
      const target = targets.get(id);
      if (!target) continue;
      const name = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
      if (!/^xl\/worksheets\/[^/]+\.xml$/.test(name)) continue;
      sheets.push({
        name: sheet.getAttribute('name'),
        async read() {
          const doc = await xml(name),
            rows = [];
          let count = 0;
          for (const r of all(doc, 'row')) {
            const row = [],
              n = Number(r.getAttribute('r')) || rows.length + 1;
            check(n > 0 && n <= 1048576 && Number.isInteger(n), '工作表行号无效');
            for (const cell of all(r, 'c')) {
              const ref = cell.getAttribute('r'),
                k = ref ? columnIndex(ref) : row.length;
              check(k >= 0 && k < 16384 && ++count <= cellLimit, '单元格超出工作表范围');
              const type = cell.getAttribute('t'),
                result = all(cell, 'v')[0]?.textContent,
                expr = all(cell, 'f')[0];
              let value =
                type === 'inlineStr'
                  ? rich(cell)
                  : type === 's'
                    ? shared[+result]
                    : type === 'b'
                      ? result === '1'
                      : result;
              if (type === 'e') value = undefined;
              row[k] = expr ? { original: '=' + expr.textContent, result: value } : (value ?? '');
            }
            if (row.length) rows[n - 1] = row;
          }
          return rows;
        }
      });
    }
    check(sheets.length, '工作簿没有可用的工作表');
    return sheets;
  }
  function columnIndex(name) {
    const cols = /^[A-Z]+/i.exec(name)?.[0];
    check(cols, '列号无效');
    return [...cols.toUpperCase()].reduce((v, l) => v * 26 + l.charCodeAt(0) - 64, 0) - 1;
  }
  async function readSheets(file) {
    check(file.size <= byteLimit, '表格文件大于 64 MiB，请分批导入');
    if (/\.xlsx$/i.test(file.name)) return workbook(await file.arrayBuffer());
    const rows = parseDelimited(decode(await file.arrayBuffer()), /\.csv$/i.test(file.name) ? ',' : '\t');
    return [{ name: file.name, read: async () => rows }];
  }
  const header = (v) => {
    const match = /^(.*?)\s*(?:[（(\[]([^）)\]]+)[）)\]])?\s*$/.exec(String(v ?? '').trim());
    return { name: match?.[1] || '', unit: match?.[2] || '' };
  };
  function mapping(sc, tableId, rows, hasHeader = true) {
    const cols = E.tableIndex(sc).columns.get(tableId) || [],
      sample = rows.find((a) => a?.length) || [];
    return Array.from({ length: sample.length }, (_, i) => {
      const { name, unit } = header(sample[i]),
        found = cols.filter((c) => c.name === name);
      const columnId = hasHeader ? (found.length === 1 ? found[0].id : '') : cols[i]?.id || '';
      return {
        index: i,
        columnId,
        name: hasHeader ? name : '第 ' + (i + 1) + ' 列',
        unit: hasHeader ? unit : ''
      };
    });
  }
  // A1 references are converted only for a mapped row or fixed row in this same import.
  function convertFormula(formula, map, rowIds, current, onReference = () => {}) {
    check(/^=[\s\w.$()+*/^%-]+$/.test(formula) && !/[!:"'[\]]/.test(formula), '外部公式无法精确转换');
    check(!/\^.*\^|(?:^|[=+*/(-])\s*[-+]\s*[^()*/+-]+\s*\^/.test(formula), '请先用括号明确外部幂运算的顺序');
    const source = formula
      .slice(1)
      .replace(/(\$?)([A-Za-z]+)(\$?)([1-9]\d*)/g, (_, colFixed, letters, fixed, n) => {
        const col = map.find((r) => r.index === columnIndex(letters))?.columnId;
        check(col && rowIds.has(+n), '公式引用了映射范围外的单元格');
        onReference(col);
        if (!fixed && +n === current) return '[col:' + col + ']';
        return 'at([col:' + col + '],[row:' + rowIds.get(+n) + '])';
      });
    const result = E.compile(source);
    function visit(node) {
      if (node.ref) check(/^(col|row):/.test(node.ref), '外部公式包含未映射的名称');
      if (node.op)
        check(
          ['+', '-', '*', '/', '^', 'u+', 'u-', 'at'].includes(node.op),
          '外部函数请使用已有结果或保留原文'
        );
      node.args?.forEach(visit);
    }
    visit(result);
    return source;
  }
  function sheetPreview(
    sc,
    tableId,
    rows,
    map,
    {
      header = true,
      mode = 'replace',
      formulas = 'original',
      keyId,
      uid = () => window.WorkspaceIO.uid()
    } = {}
  ) {
    const first = rows.findIndex((r) => r?.length) + (header ? 1 : 0);
    const data = rows
      .map((values, i) => ({ values, i }))
      .filter((r) => r && r.i >= first && r.values?.some((v) => v !== '' && v != null));
    const t = E.tableIndex(sc),
      existing = t.rows.get(tableId) || [],
      table = sc.m.ecTables.get(tableId);
    const selected = map.filter((r) => r.columnId);
    check(selected.length, '请至少映射一列');
    check(new Set(selected.map((a) => a.columnId)).size === selected.length, '同一列映射了多次');
    const missing = [],
      issues = [],
      additions = [],
      requests = [],
      ids = new Map(),
      keyed = new Map(),
      seen = new Set();
    const keyCol = selected.find((a) => a.columnId === keyId),
      context = E.context(sc);
    function translated(value, col) {
      const def = E.definition(sc.m, sc.m.ecColumns.get(col.columnId));
      if (!col.unit || col.unit === E.unitName(def)) return value;
      check(E.numericLiteral.test(String(value).trim()), '带单位的列需要有效数值');
      return E.convert(sc, +value, col.unit, E.unitName(def));
    }
    if (mode === 'key') {
      check(keyCol, '请选择匹配用的键列');
      for (const r of existing) {
        const k = String(context.grid().read(r.id, keyId).value);
        check(!keyed.has(k), '本地重复键 · ' + k);
        keyed.set(k, r.id);
      }
    }
    let order = existing.at(-1)?.order || 0;
    for (const [offset, { values, i }] of data.entries()) {
      let rowId = mode === 'replace' ? existing[offset]?.id : null;
      if (mode === 'key') {
        const key = String(translated(values[keyCol.index], keyCol) ?? '');
        if (!key || seen.has(key)) {
          issues.push('第 ' + (i + 1) + ' 行 · 缺少键或重复匹配 ' + key);
          continue;
        }
        seen.add(key);
        rowId = keyed.get(key);
      }
      if (!rowId) {
        if (table.mode !== 'config') {
          issues.push('第 ' + (i + 1) + ' 行没有对应的来源对象');
          continue;
        }
        rowId = uid();
        additions.push({ id: rowId, tableId, order: ++order });
      }
      ids.set(i + 1, rowId);
    }
    const temp = E.scene(
      { ...sc.s, economy: { ...sc.d, ecRows: sc.d.ecRows.concat(additions) } },
      sc.model?.id
    );
    for (const { values, i } of data)
      for (const col of selected) {
        const rowId = ids.get(i + 1);
        if (!rowId) continue;
        const raw = values[col.index],
          columnId = col.columnId;
        try {
          if (raw == null || raw === '') {
            missing.push('第 ' + (i + 1) + ' 行 · ' + col.name);
            continue;
          }
          let input;
          const expr = raw?.original || (typeof raw === 'string' && raw.startsWith('=') ? raw : null);
          if (expr) {
            if (formulas === 'convert') {
              const sameScale = (key) => {
                const mapped = selected.find((item) => item.columnId === key);
                const u = E.unitName(E.definition(sc.m, sc.m.ecColumns.get(key)));
                if (mapped?.unit)
                  check(
                    E.convert(sc, 1, mapped.unit, u) === 1,
                    '含单位换算的外部公式请使用已有结果或保留原文'
                  );
              };
              sameScale(columnId);
              input = '=' + convertFormula(expr, map, ids, i + 1, sameScale);
            } else if (formulas === 'result') {
              check(raw.result !== undefined && raw.result !== '', '文件没有缓存结果');
              input = translated(raw.result, col);
            } else input = { original: expr };
          } else input = translated(raw, col);
          requests.push({ rowId, columnId, input });
        } catch (e) {
          issues.push('第 ' + (i + 1) + ' 行 · ' + col.name + ' · ' + e.message);
        }
      }
    const preview = E.planEdits(temp, requests);
    preview.issues.push(...issues);
    if (!preview.issues.length && preview.changes.some((a) => a.patch?.formula !== undefined)) {
      const candidate = {
        ...sc.s,
        items: structuredClone(sc.s.items),
        economy: structuredClone(temp.d),
        levelDesign: structuredClone(sc.s.levelDesign)
      };
      E.applyEdits(candidate, preview, uid);
      const grid = E.context(E.scene(candidate, sc.model?.id)).grid();
      for (const a of preview.changes) {
        if (a.patch?.formula === undefined) continue;
        const cell = grid.safe(a.row.id, a.col.id);
        if (cell.error) preview.issues.push(cell.error + '，请改用已有结果或保留原文');
      }
    }
    return { ...preview, missing, additions };
  }
  function exportTable(sc, tableId, ext = 'csv') {
    const c = E.context(sc),
      grid = c.grid(),
      cols = grid.columns.get(tableId) || [],
      table = sc.m.ecTables.get(tableId);
    check(cols.length, '请先添加列');
    const rows = [
      cols.map((col) => {
        const u = E.unitName(E.definition(sc.m, col));
        return col.name + (u ? ' (' + u + ')' : '');
      })
    ];
    for (const r of grid.rows.get(tableId) || [])
      rows.push(
        cols.map((col) => {
          const a = grid.safe(r.id, col.id);
          return (
            a.original ??
            a.cell?.original ??
            (a.error ? '' : Array.isArray(a.value) ? a.value.join('~') : a.value)
          );
        })
      );
    if (ext === 'xlsx')
      return K.output.xlsx(rows, table.name.replace(/[\\/\[\]:*?]/g, ' ').slice(0, 31) || '数值表');
    return new Blob(['\uFEFF', delimited(rows, ext === 'csv' ? ',' : '\t', true)], {
      type: 'text/plain;charset=utf-8'
    });
  }
  Object.assign(E, {
    delimited,
    parseDelimited,
    workbook,
    readSheets,
    mapping,
    convertFormula,
    sheetPreview,
    exportTable
  });
})();
