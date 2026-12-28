'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  const fitting = {
    wrap: '换行',
    grow: '扩大容器',
    shrink: '缩小字号',
    short: '已批准的短版',
    scroll: '滚动',
    ellipsis: '省略号与全文',
    strict: '保留全文并报错'
  };
  const fallback = (text, size) =>
    Array.from(text).reduce((width, t) => width + (/[ -~]/.test(t) ? 0.55 : 1) * size, 0);
  const segmenter = globalThis.Intl?.Segmenter && new Intl.Segmenter('zh', { granularity: 'grapheme' });
  const letters = (text) =>
    segmenter ? Array.from(segmenter.segment(text), (v) => v.segment) : Array.from(text);
  // Keep markup deliberately small. Variable values and names are never interpreted as markup.
  function runs(text, options = {}) {
    const unknown = [],
      atoms = [];
    let bold = false;
    const add = (word, extra = {}) =>
      atoms.push({ ...extra, text: word, emphasis: bold || !!extra.emphasis });
    function plain(str) {
      for (const part of String(str).split(/(\r?\n|[a-zA-Z0-9_'.%+/:,-]+|[ \t]+)/)) {
        if (!part) continue;
        if (part === '\r\n' || part === '\n') add('\n', { kind: 'break' });
        else if (/^[ -~\t]+$/.test(part)) add(part);
        else for (const g of letters(part)) add(g);
      }
    }
    if (options.parts) {
      // Values from the writing renderer are already resolved. Only template literals may style them.
      for (const part of options.parts) {
        if (part.literal != null) {
          for (const s of part.literal.split(/(\*\*)/)) {
            if (s === '**') bold = !bold;
            else plain(s);
          }
        } else if (part.kind === 'key') add(part.text, part);
        else plain(part.text);
      }
    } else for (const str of text.split(/(\*\*|\{\{?[^{}\n]{1,120}\}\}?)/)) {
      if (!str) continue;
      if (str === '**') {
        bold = !bold;
        continue;
      }
      const k = str.match(/^\{\{?([^{}]+)\}\}?$/)?.[1]?.trim();
      if (!k) {
        plain(str);
        continue;
      }
      const token = Object.hasOwn(options.tokens || {}, k) && options.tokens[k];
      if (!token) {
        unknown.push(k);
        plain(str);
      } else if (token.kind === 'key' || token.kind === 'icon') add(token.text, token);
      else plain(token.text);
    }
    const extra = Math.ceil(
      (atoms.reduce((v, t) => v + Array.from(t.text).length, 0) *
        ([30, 50, 100].includes(options.growth) ? options.growth : 0)) /
        100
    );
    if (extra && atoms.length) {
      const glyph = atoms.some((t) => /[\u2e80-\u9fff]/.test(t.text))
        ? '字'
        : options.direction === 'rtl'
          ? 'م'
          : 'm';
      for (let i = 0; i < extra; i++) add(glyph);
    }
    return { atoms, unknown, plain: atoms.map((v) => v.text).join('') };
  }
  function layout(atoms, width, size, wrap, measure) {
    const lines = [[]],
      widths = [0];
    let i = 0;
    const next = () => {
      lines.push([]);
      widths.push(0);
      i++;
    };
    const put = (t) => {
      if (t.kind === 'break') {
        next();
        return;
      }
      const w =
        t.kind === 'icon'
          ? size * 1.25
          : measure(t.text, size, t.emphasis) + (t.kind === 'key' ? size * 0.8 : 0);
      if (wrap && w > width && !t.kind && t.text.length > 1) {
        const chars = letters(t.text);
        if (chars.length > 1) {
          for (const g of chars) put({ ...t, text: g });
          return;
        }
      }
      if (wrap && widths[i] + w > width + 0.01 && lines[i].length) {
        if (/^\s+$/.test(t.text)) return;
        next();
      }
      const prior = lines[i].at(-1);
      if (prior && !t.kind && !prior.kind && prior.emphasis === t.emphasis) {
        prior.text += t.text;
        prior.w += w;
      } else lines[i].push({ ...t, w });
      widths[i] += w;
    };
    for (const t of atoms) put(t);
    return { lines, widths, maxWidth: Math.max(0, ...widths), height: lines.length * size * 1.22 };
  }
  function typeset(text, box, style = {}, options = {}) {
    const measure = options.measure || fallback;
    const direction = style.direction || options.direction || 'ltr';
    const original = runs(String(text ?? ''), { ...options, direction });
    const applied = [];
    let content = original,
      w = box.w,
      h = box.h,
      size = box.font || 16,
      wrap = false,
      result,
      scroll,
      truncated = false;
    const limit = style.lines || 8;
    const fits = () =>
      result.maxWidth <= w + 0.01 && result.height <= h + 0.01 && result.lines.length <= limit;
    const place = () => (result = layout(content.atoms, w, size, wrap, measure));
    place();
    for (const op of style.order || ['strict']) {
      if (fits() || op === 'strict') break;
      if (op === 'wrap') wrap = true;
      if (op === 'grow') {
        const natural = layout(content.atoms, w, size, false, measure);
        w = Math.max(w, Math.min(style.maxW || w * 1.5, natural.maxWidth));
        place();
        h = Math.max(h, Math.min(style.maxH || h * 2, result.height));
      }
      if (op === 'shrink') {
        const min = Math.min(size, style.min || 12);
        let lo = min,
          hi = size;
        size = lo;
        place();
        if (fits()) {
          for (let i = 0; i < 10 && hi - lo > 0.1; i++) {
            size = (lo + hi) / 2;
            place();
            if (fits()) lo = size;
            else hi = size;
          }
          size = lo;
        }
      }
      if (op === 'short') {
        if (!options.approved || !options.short) continue;
        content = runs(options.short, { ...options, direction, parts: options.shortParts });
      }
      if (op === 'scroll') {
        const vertical = result.height > h || result.lines.length > 1;
        const distance = Math.max(0, vertical ? result.height - h : result.maxWidth - w);
        scroll = distance
          ? Math.min(
              distance,
              Math.max(0, (((options.elapsed || 0) * size * 2) % (distance + size * 3)) - size)
            )
          : 0;
        applied.push(op);
        break;
      }
      if (op === 'ellipsis') {
        const count = Math.max(1, Math.min(limit, Math.floor(h / (size * 1.22))));
        result.lines.length = Math.min(result.lines.length, count);
        const line = result.lines.at(-1),
          ellipsis = measure('…', size);
        let width = line.reduce((sum, t) => sum + t.w, 0);
        while (line.length && width + ellipsis > w) {
          const end = line.at(-1);
          width -= end.w;
          if (end.kind) {
            line.pop();
            continue;
          }
          const chars = letters(end.text);
          while (chars.length && width + ellipsis + measure(chars.join(''), size, end.emphasis) > w)
            chars.pop();
          if (!chars.length) {
            line.pop();
            continue;
          }
          end.text = chars.join('');
          end.w = measure(end.text, size, end.emphasis);
          width += end.w;
        }
        line.push({ text: '…', w: ellipsis });
        result.widths = result.lines.map((row) => row.reduce((n, v) => n + v.w, 0));
        result.maxWidth = Math.max(...result.widths);
        result.height = result.lines.length * size * 1.22;
        truncated = true;
        applied.push(op);
        break;
      }
      applied.push(op);
      place();
    }
    const broken = result.lines.some(
      (row, i) =>
        (i > 0 && /^[、。，：；！）》」』”]/.test(row[0]?.text || '')) ||
        (i + 1 < result.lines.length && /[（《「『“]$/.test(row.at(-1)?.text || ''))
    );
    return {
      ...result,
      size,
      w,
      h,
      wrap,
      applied,
      broken,
      scroll,
      truncated,
      overflow: scroll == null ? !fits() : result.height > h && result.maxWidth > w,
      direction,
      value: content.plain,
      full: original.plain,
      unknown: content.unknown
    };
  }
  Object.assign(U, { typeset, fitting, textRuns: runs, letters });
});
