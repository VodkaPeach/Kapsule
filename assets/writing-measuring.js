'use strict';
(() => {
  const G = window.GW,
    { esc } = G.ui;
  const preset = /^(system-ui|sans-serif|monospace|serif|ui-sans-serif|ui-monospace)$/i;
  const family = (l) => (preset.test(l.family) ? l.family : '"' + l.family + '", sans-serif');
  function typography(node, l, lang) {
    node.lang = lang || 'zh-CN';
    node.dir = 'auto';
    Object.assign(node.style, {
      boxSizing: 'border-box',
      padding: '0',
      border: '0',
      margin: '0',
      textAlign: 'start',
      fontFamily: family(l),
      fontSize: l.size + 'px',
      fontWeight: '400',
      lineHeight: '1.35',
      width: l.width + 'px',
      whiteSpace: l.wrap ? 'pre-wrap' : 'pre',
      wordBreak: 'normal',
      overflowWrap: 'normal',
      fontVariantNumeric: 'normal',
      letterSpacing: 'normal'
    });
    G.textFlow?.(node, l, lang);
  }
  function measureCopy(text, l, lang) {
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, {
      position: 'fixed',
      top: '0',
      left: '-20000px',
      visibility: 'hidden',
      height: 'auto',
      pointerEvents: 'none'
    });
    typography(el, l, lang);
    el.textContent = text;
    document.body.append(el);
    try {
      const notes = [];
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()];
      const h = el.getBoundingClientRect().height;
      const lines = Math.max(text ? 1 : 0, Math.round(h / (l.size * 1.35)));
      const width = Math.max(0, ...rects.slice(0, 20000).map((v) => v.width)),
        height = Math.ceil(h);
      const overflowX = el.scrollWidth > Math.ceil(l.width) + 1,
        overflowY = height > Math.ceil(l.height) + 1;
      if (lines > l.lines) notes.push('行数超限 · ' + lines + ' / ' + l.lines + ' 行');
      if (overflowX || overflowY) notes.push('内容溢出 · ' + (overflowX ? '宽度' : '高度') + '不足');
      const clipped = lines > l.lines || overflowX || overflowY;
      if (l.noEllipsis && (clipped || /(?:…+|\.{3,})\s*$/u.test(text)))
        notes.push('禁止省略，请调整布局或选用已批准短版');
      if (l.seconds && [...text.replace(/\s/gu, '')].length / l.rate > l.seconds)
        notes.push('停留 ' + l.seconds + ' 秒可能读不完');
      for (const m of text.matchAll(
        /(?:\d[\d.,]*\s*)(?:%|％|米|千米|公里|秒|分钟?|小时|点|枚|金币|个|kg|ms|km|HP|MP)/giu
      )) {
        range.setStart(el.firstChild, m.index);
        range.setEnd(el.firstChild, m.index + m[0].length);
        if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) {
          notes.push('数字与单位分行 · ' + m[0]);
          break;
        }
      }
      if (!preset.test(l.family) && !fontAvailable(l))
        notes.push('未找到指定字体 · ' + l.family + '，使用本机回退字体');
      if (text.includes('\ufffd') || /[\ue000-\uf8ff]/u.test(text))
        notes.push('含替换字符或专用符号，请检查字形');
      else if (/[^\p{L}\p{N}\s\p{P}]/u.test(text) && !preset.test(l.family)) {
        const symbols = Array.from(new Set(text.match(/[^\p{L}\p{N}\s\p{P}]/gu))).slice(0, 50);
        const unknown = symbols.filter((g) => !fontAvailable(l, g));
        if (unknown.length) notes.push('下列符号可能使用回退字形 · ' + unknown.join(' '));
      }
      const linesText = text.split('\n').length;
      if (l.lines >= linesText && clipped && /撤离|离开|取消|确认/.test(text))
        notes.push('关键指令可能被截断，请核对末尾措辞');
      return {
        notes,
        lines,
        width: Math.ceil(width),
        height,
        clipped,
        environment:
          navigator.userAgent + ' · ' + l.family + ' · ' + l.size + ' px · ' + devicePixelRatio + 'x'
      };
    } finally {
      el.remove();
    }
  }
  function fontAvailable(l, sample = 'Kapsule 012345 测试') {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return false;
    return ['monospace', 'serif'].some((base) => {
      ctx.font = '40px ' + base;
      const a = ctx.measureText(sample).width;
      ctx.font = '40px "' + l.family + '", ' + base;
      return Math.abs(ctx.measureText(sample).width - a) > 0.01;
    });
  }
  function diagram(c, l, text, lang) {
    if (!l.screen) return '';
    const { w, h } = l.screen;
    const U = window.UID;
    if (U?.graphic && typeof K !== 'undefined') {
      const state = c.p;
      const ctx = U.context(state, { ...l });
      const map = ctx.scheme
        ? K.context(state, { ...l, scene: ctx.scene, model: 'Xbox' })
        : { controls: {}, rows: [], item: (id) => state.items.find((v) => v.id === id) };
      map.layout = ctx;
      const layers = (U.ordered?.(ctx) || U.visibleNodes(ctx))
        .map((n, i) => {
          const a = U.project(ctx, n);
          if (a.hidden) return '';
          const hit = U.viewId(ctx, n) === l.node;
          let graphic = U.graphic(a, map, i, false);
          // Artwork uses illustrative meter values. Keep the geometry but replace the sample label as a whole.
          if (hit)
            graphic = `<g class="gw-sample-art">${graphic}</g><foreignObject x="${-a.w / 2}" y="${-a.h / 2}" width="${a.w}" height="${a.h}"><div class="gw-caption-layer" lang="${esc(lang)}" dir="${l.dir || 'auto'}" style="font-size:${l.size}px;font-family:${esc(family(l))};white-space:${l.wrap ? 'pre-wrap' : 'pre'};color:${l.color}">${esc(text)}</div></foreignObject>`;
          const outline = hit
            ? `<rect x="${-a.w / 2}" y="${-a.h / 2}" width="${a.w}" height="${a.h}" class="selected" fill="none" stroke="#8af6d5" stroke-width="2" vector-effect="non-scaling-stroke"/>`
            : '';
          return `<g transform="translate(${a.x} ${a.y}) rotate(${a.angle || 0})">${graphic}${outline}</g>`;
        })
        .join('');
      return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="设计中的组件与选中位置" class="gw-map">${U.art.defs()}${ctx.scheme ? K.touch.background(map, U.screen(ctx)) : ''}${layers}</svg>`;
    }
    const rects = l.boxes
      .map(
        ({ rect: [a, b, c, d], selected, type }) =>
          `<rect x="${a}" y="${b}" width="${c - a}" height="${d - b}" rx="4" class="${selected ? 'selected' : ''}"><title>${esc(type)}</title></rect>`
      )
      .join('');
    return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="组件在界面中的位置" class="gw-map">${rects}</svg>`;
  }
  function previewBlock(c, r, settings, env, { compare = false } = {}) {
    const layout = G.projectLayout(c.p, settings, r.lang),
      v = G.renderCopy(c.p, r, env, c.idx),
      measure = measureCopy(v.text, layout, r.lang);
    const l = layout;
    const marks = [...new Set([...l.notes, ...measure.notes, ...v.signals.map((row) => row.message)])];
    const digits = (n) => Number(n.toPrecision(12));
    const details = v.trace
      .map(
        (a) =>
          `<p><b>${esc(a.name)}</b>　${esc(a.display)}<br><small>${esc(a.source)}${a.simulated ? ' · 模拟值' : ''}${typeof a.raw === 'number' ? ' · 原值 ' + digits(a.raw) + (a.format === 'percent' ? '（' + digits(a.raw * 100) + '%）' : '') : ''}</small></p>`
      )
      .join('');
    return `<div class="gw-live-card">${!compare ? '<p class="gw-caption">' + (l.source === 'design' ? '界面设计 · ' : '') + esc(l.caption) + '</p>' + diagram(c, l, v.text, r.lang) + (l.screen ? '<button type="button" data-enlarge>放大界面</button>' : '') : ''}
   <div class="gw-measure-pad"><div class="gw-frame" data-preview-frame><div data-rendered lang="${esc(r.lang)}" dir="auto">${esc(v.text)}</div></div></div>
   <small>${Math.round(l.width)} × ${Math.round(l.height)} px · ${esc(l.family)} ${+l.size.toFixed(1)} px · ${measure.lines} 行</small>
   ${marks.map((m) => '<p class="gw-warning">' + esc(m) + '</p>').join('')}
   ${measure.clipped ? '<details><summary>完整文案</summary><p class="gw-body">' + esc(v.text) + '</p></details>' : ''}
   ${details && !compare ? '<details class="gw-source" open><summary>取值依据</summary>' + details + '</details>' : ''}</div>`;
  }
  function fitPreview(root, layout) {
    for (const el of root.querySelectorAll('[data-rendered]')) {
      typography(el, layout, el.lang);
      const frame = el.parentElement;
      frame.style.width = 'min(100%, ' + (layout.width + 2) + 'px)';
      const scale = Math.min(1, Math.max(1, frame.clientWidth - 2) / layout.width);
      Object.assign(frame.style, {
        height: Math.max(1, layout.height * scale) + 2 + 'px',
        backgroundColor: layout.bg
      });
      Object.assign(el.style, {
        height: layout.height + 'px',
        overflow: 'hidden',
        color: layout.color,
        backgroundColor: layout.bg,
        transform: 'scale(' + scale + ')',
        transformOrigin: 'top left'
      });
      frame.title = scale < 1 ? '按 ' + Math.round(scale * 100) + '% 缩放查看，测量使用原始尺寸' : '原始尺寸';
    }
  }
  Object.assign(G, { measureCopy, previewBlock, fitPreview });
})();
