'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  const { boxS, textS, groupS, pathS } = U.art;
  const vision = {
    normal: '正常色觉',
    red: '红色辨识受限',
    green: '绿色辨识受限',
    blue: '蓝色辨识受限',
    mono: '灰度'
  };
  // These matrices are an illustrative display check, not an individual diagnosis.
  const matrices = {
    red: '.57 .43 0 0 0 .56 .44 0 0 0 0 .24 .76 0 0',
    green: '.625 .375 0 0 0 .7 .3 0 0 0 0 .3 .7 0 0',
    blue: '.95 .05 0 0 0 0 .43 .57 0 0 0 .475 .525 0 0',
    mono: '.213 .715 .072 0 0 .213 .715 .072 0 0 .213 .715 .072 0 0'
  };
  function edgeGlow(t, i) {
    const fill = t.color || '#c63325';
    const intensity = t.strength * (0.72 + 0.2 * Math.sin(t.progress * 2 * Math.PI));
    if (t.effect === 'shade')
      return `<defs><radialGradient id="ui-edge-${i}" r="65%"><stop offset="40%" stop-color="${fill}" stop-opacity="0"/><stop offset="100%" stop-color="${fill}" stop-opacity="${intensity}"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#ui-edge-${i})"/>`;
    if (t.effect === 'blur') return '';
    const alpha =
      t.effect === 'flash' ? t.strength * (1 - Math.cos(2 * Math.PI * t.progress)) * 0.14 : intensity * 0.58;
    return `<rect width="100%" height="100%" fill="${fill}" fill-opacity="${alpha}"/>`;
  }
  function backdrop(c, d, picture) {
    const fx = c.feedback;
    if (!fx || !picture) return picture;
    let x = 0,
      y = 0,
      s = 1;
    for (const t of fx.camera) {
      const k = Math.sin(t.progress * Math.PI) * t.strength;
      if (t.effect === 'shake') {
        x += Math.sin(50 * t.progress) * k * 15;
        y += Math.cos(39 * t.progress) * k * 9;
        s += k * 0.05;
      }
      if (t.effect === 'zoom') s += k * 0.26;
      if (t.effect === 'offset') {
        x += k * (t.dx ?? 40);
        y += k * (t.dy ?? 0);
      }
    }
    const blur = Math.max(0, ...fx.screen.filter((t) => t.effect === 'blur').map((t) => 10 * t.strength));
    const matrix = `translate(${d.w / 2 + x} ${d.h / 2 + y}) scale(${s}) translate(${-d.w / 2} ${-d.h / 2})`;
    return (
      (blur ? `<defs><filter id="fx-blur"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>` : '') +
      (x || y || s !== 1 || blur
        ? groupS(`transform="${matrix}"${blur ? ' filter="url(#fx-blur)"' : ''}`, picture)
        : picture)
    );
  }
  function accessibleScene(c, body) {
    const key = U.access(c).vision;
    return Object.hasOwn(matrices, key)
      ? `<defs><filter id="fx-vision" color-interpolation-filters="sRGB"><feColorMatrix values="${matrices[key]} 0 0 0 1 0"/></filter></defs><g filter="url(#fx-vision)">${body}</g>`
      : body;
  }
  const limit = (v, low, high) => Math.max(low, Math.min(high, v));
  function tag(text, x, y, width, size, fill, border, fg = '#e8ffff', icon = '') {
    const label = String(text || '');
    const w = Math.min(width, (Array.from(label).length + 2 + (icon ? 1.75 : 0)) * size);
    const h = size * 2.16;
    const font = Math.min(size, (w - size * (icon ? 2.75 : 1)) / Math.max(1, Array.from(label).length));
    return (
      boxS(x - w / 2, y - h / 2, w, h, size * 0.45, fill, border, 1.4) +
      (icon ? pathS(icon, x - w / 2 + size * 0.48, y - size * 0.53, size * 1.1, fg, 1.6) : '') +
      textS(x + (icon ? size * 0.65 : 0), y + font * 0.35, label, font, fg, 'middle')
    );
  }
  function renderLesson(c, d, rows) {
    const w = c.settings.walk,
      current = U.lessonView(c, w);
    if (!current?.show) return '';
    const { lesson, step, state } = current;
    const r = U.lessonTarget(c, w, step, rows);
    let cover = '',
      outline = '',
      pointer = '';
    const scale = Math.min(d.w / 1000, d.h / 600);
    const margin = 8 * scale;
    const hint = U.playerText?.(c, step) || step.text || step.name;
    let prompt = hint;
    if (step.capsuleId) {
      const m = U.mappingFor(c);
      const controls = (m?.rows || []).filter(
        (v) => v.targets.includes(step.capsuleId) && v.platform === (c.settings.input || 'touch')
      );
      if (controls.length && controls[0].platform !== 'touch')
        prompt += '   ' + controls.map((v) => U.describeInput(m, v)).join(' / ');
    }
    const W = d.w,
      H = d.h;
    let y = H * 0.7;
    if (r) {
      const a = r.a;
      const x = a.x - a.w / 2 - margin,
        top = a.y - a.h / 2 - margin;
      if (step.mask)
        cover = `<path fill="#000d1dcc" fill-rule="evenodd" d="M0 0H${W}V${H}H0ZM${x} ${top}h${a.w + 2 * margin}v${a.h + 2 * margin}h${-a.w - 2 * margin}Z"/>`;
      outline = boxS(x, top, a.w + 2 * margin, a.h + 2 * margin, margin, '#7df6ff14', '#76f6ff', 2.5 * scale);
      const above = a.y > H * 0.5,
        sign = above ? -1 : 1;
      const ax = limit(a.x, margin * 2, W - margin * 2),
        ay = a.y + sign * (a.h / 2 + margin * 2);
      if (step.arrow)
        pointer = `<path d="M${ax} ${ay}l${-margin} ${sign * margin * 1.35}h${margin * 2}Z" fill="#76f6ff"/>`;
      y = limit(ay + sign * 54 * scale, d.top + 32 * scale, H - d.bottom - 32 * scale);
    }
    return groupS(
      'data-teaching="true" pointer-events="none"',
      cover +
        outline +
        pointer +
        tag(
          state.index + 1 + '/' + lesson.steps.length + '  ' + prompt,
          W / 2,
          y,
          W - d.left - d.right,
          19 * scale * (U.access(c).fontScale ?? 1),
          '#092538f5',
          '#76f6ff'
        )
    );
  }
  function visualFeedback(c, d, rows) {
    const current = c.feedback;
    if (!current) return '';
    const a = U.access(c),
      scale = Math.min(d.w / 1100, d.h / 650),
      size = 19 * scale * (a.fontScale ?? 1);
    const notice = current.messages
      .slice(0, 4)
      .map((t, i) =>
        tag(
          t.text + (t.count > 1 ? ' × ' + t.count : ''),
          d.w * 0.5,
          d.h * 0.29 + i * size * 2.4,
          d.w * 0.8,
          size,
          '#021c2fe8',
          t.color || '#76dcd5',
          '#d8f7ff',
          t.important ? 'warning' : 'diamond'
        )
      );
    const subtitles = current.captions
      .slice(0, 3)
      .map((t, i) =>
        tag(
          t.text,
          d.w / 2,
          d.h - d.bottom - (1.8 + i * 2.44) * size,
          d.w * 0.9,
          size,
          '#040810ec',
          '#536779',
          '#fff',
          'sound'
        )
      );
    const body =
      current.screen.map(edgeGlow).join('') + renderLesson(c, d, rows) + notice.join('') + subtitles.join('');
    return body ? groupS('data-feedback="true" pointer-events="none"', body) : '';
  }
  function masked(a, i, content) {
    if (a.mask == null || a.mask >= 1) return content;
    return `<defs><clipPath id="ui-reveal-${i}"><rect x="${-a.w / 2}" y="${-a.h / 2}" width="${a.w * a.mask}" height="${a.h}"/></clipPath></defs><g clip-path="url(#ui-reveal-${i})">${content}</g>`;
  }
  Object.assign(U, { vision, backdrop, visualFeedback, accessibleScene, masked });
});
