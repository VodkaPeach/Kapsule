'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { esc, touch: T } = K;
  const {
    numS,
    textS,
    lineS,
    boxS,
    ringS,
    pathS,
    repeat,
    groupS,
    at,
    baseFill,
    edgeFill,
    teal,
    itemArt,
    makeMap,
    makeCompass
  } = U.art;
  const cap = (x, a, b) => Math.max(a, Math.min(x, b));
  const centered = (w, h, text, font, color) =>
    textS(w / 2, h / 2 + font * 0.34, text, font, color, 'middle');
  function meter(n, c, percent, current, total, name) {
    const { w, h, font } = n;
    const heart = n.type === '血条';
    const suffix = n.display && !n.sample.includes('/') ? '' : '/' + total;
    const end = w - suffix.length * font * 0.5 - 12;
    const pad = n.type === '横条' ? Math.min(w * 0.32, (name.length + 1) * font * 0.82) : h * 1.1;
    const bar = Math.max(0, end - pad - current.length * font * 0.68 - 12);
    return (
      (n.type === '横条'
        ? textS(8, h / 2 + font * 0.32, name.slice(0, 4), font * 0.82, c)
        : heart
          ? pathS('heart', h * 0.23, h * 0.21, h * 0.58, c, 1.25, c)
          : numS(h * 0.55, h / 2 + font * 0.39, 'O₂', font * 1.2, c, 'middle')) +
      boxS(pad, h * 0.37, bar, h * 0.26, 2, '#dcf9ff36') +
      boxS(pad, h * 0.37, bar * percent, h * 0.26, 2, c) +
      repeat(9, (i) =>
        lineS(pad + ((i + 1) * bar) / 10, h * 0.37, pad + ((i + 1) * bar) / 10, h * 0.63, '#071b26a8', 1.5)
      ) +
      numS(end, h / 2 + font * 0.39, current, font * 1.15, '#fff', 'end') +
      numS(w - 12, h / 2 + font * 0.34, suffix, font * 0.83, '#c4dce4', 'end')
    );
  }
  function shortcut(n, mapping) {
    const count = n.sectors || 6,
      slot = n.w / count,
      size = Math.max(1, Math.min(slot - 5, n.h * 0.82));
    const art = { 补氧瓶: 'bottle', 医疗包: 'med', 探照灯: 'lamp', 维修工具: 'tool', 声呐: 'sonar' };
    return repeat(count, (i) => {
      const key = n.id + '/' + (i + 1);
      const row = mapping.rows.find((r) => r.platform === 'touch' && r.keys.includes(key));
      const title = row ? mapping.item(row.targets[0])?.title || '缺失' : '';
      const color = i ? (n.line ? n.line + 'a0' : '#c6e8ec9c') : n.color || teal;
      return at(
        slot * i + (slot - size) / 2,
        (n.h - size) / 2,
        boxS(0, 0, size, size, n.radius, i ? 'url(#glass)' : '#133e4ee6', color, i ? 1.4 : 2.3) +
          (Object.hasOwn(art, title)
            ? itemArt(art[title], size * 0.14, size * 0.12, size * 0.72)
            : centered(size, size, title.slice(0, 3), Math.min(15, size / 4), '#fffc')) +
          boxS(-1, -3, 17, 17, 4, i ? '#1d3644' : teal, color) +
          numS(7, 10, i + 1, 13, i ? '#d7f4fa' : '#092d3d', 'middle') +
          (i ? '' : lineS(size * 0.3, size + 5, size * 0.7, size + 5, color, 2.5))
      );
    });
  }
  function slotContent(n, c) {
    const { sample: s, w, h } = n;
    const images = { 补氧瓶: 'bottle', 医疗包: 'med', 探照灯: 'lamp', 维修工具: 'tool', 声呐: 'sonar' };
    if (h < 56 || (!Object.hasOwn(images, s) && s !== '遗物'))
      return centered(w, h, s, Math.min(14, n.font), c);
    const size = h * 0.44;
    const item =
      s === '遗物'
        ? ringS(w / 2, h * 0.4, size * 0.46, '#433827', c, 1.6) +
          pathS('compass', w / 2 - size * 0.39, h * 0.4 - size * 0.39, size * 0.78, c, 1.6)
        : itemArt(images[s], w / 2 - size * 0.5, h * 0.18, size);
    return item + textS(w / 2, h * 0.86, s, n.font, c, 'middle');
  }
  function artwork(n, mapping, index) {
    const { w, h, font: f, type } = n;
    const name = n.label || mapping.item(n.capsuleId)?.title || type;
    const c = n.color || teal;
    const [current = '0', total = '100'] = String(n.sample || '0').split('/');
    const ratio = cap(
      n.fillRatio ??
        n.display?.renderRatio ??
        n.display?.ratio ??
        (parseFloat(current) || 0) / (parseFloat(total) || 100),
      0,
      1
    );
    const inline = (a, b, inner) => groupS(`transform="scale(${w / a} ${h / b})"`, inner);
    const outline = n.line || edgeFill;
    const gradient = 'hud-grad-' + index;
    const start = n.gradient
      ? `<defs><linearGradient id="${gradient}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="${n.tint || '#13344c'}"/></linearGradient></defs>`
      : '';
    const fill = n.gradient ? 'url(#' + gradient + ')' : c;
    const plate = (bg = baseFill) =>
      boxS(0, 0, w, h, n.radius, n.gradient ? fill : bg, outline, n.stroke ?? 1, 'stroke-opacity=".5"');
    if (!n.hud && n.icon)
      return n.assetId && mapping.controls.media?.[n.icon]
        ? U.imageArt(n, mapping.controls.media[n.icon], index)
        : '';
    if (n.graphic === 'slots' && n.type === '道具栏') return shortcut(n, mapping);
    if (n.graphic === 'stick' && n.type === '固定摇杆')
      return inline(
        138,
        138,
        ringS(69, 69, 66, n.color || '#0e273851', outline, 1.6) +
          ringS(69, 69, 47, 'none', '#ffffff45') +
          ringS(69, 69, 27, '#e4f7fa4d', '#f6ffffdd', 1.7) +
          repeat(4, (i) =>
            groupS(
              'transform="rotate(' + i * 90 + ' 69 69)"',
              '<path d="m63 16 6-7 6 7" fill="none" stroke="#c7e9f0" stroke-width="1.5"/>'
            )
          )
      );
    if (['hand', 'bag'].includes(n.graphic) && n.type === '圆形')
      return inline(
        90,
        90,
        ringS(45, 45, 43, n.color || '#0b2631b3', outline, 2) +
          ringS(45, 45, 37, '#a5eeff14', '#b0e5eb99') +
          pathS(n.graphic, 24, 24, 42, 'white', 1.45, '#e7f6fb33')
      );
    if (!n.hud) return '';
    const url = n.icon && mapping.controls.media?.[n.icon];
    const custom = () => {
      if (n.dataMissing && !n.sample?.trim().replace('—', '')) return plate() + centered(w, h, '—', f, c);
      if (n.print && U.textual.has(type) && !['目标标记', '物品格'].includes(type))
        return U.copyArt(n, mapping, index, plate, c);
      switch (type) {
        case '地图':
          if (n.worldError) return plate() + centered(w, h, '地图来源缺失', Math.min(f, w / 7), c);
          if (n.map) return U.mapArt(n, mapping, index);
          return inline(172, 172, makeMap(outline, n.stroke ?? 1.5, fill));
        case '罗盘':
          return inline(358, 45, makeCompass());
        case '氧气条':
        case '血条':
        case '横条':
        case '体力':
        case '能量':
          return plate() + meter(n, c, ratio, current, total, name);
        case '进度条':
          return (
            plate() +
            textS(15, h * 0.45, name, f, '#fceac2') +
            numS(w - 14, h * 0.45, Math.round(ratio * 100) + '%', f, c, 'end') +
            boxS(15, h * 0.64, w - 30, 8, 3, '#ffffff30') +
            boxS(15, h * 0.64, (w - 30) * ratio, 8, 3, c)
          );
        case '深度计':
          return (
            plate() +
            pathS('depth', 9, h / 2 - 12, 23, c) +
            numS(w * 0.32, h / 2 + f * 0.27, current, f * 1.14) +
            textS(w - 12, h / 2 + f * 0.27, 'm', f * 0.85, 'white', 'end') +
            repeat(23, (i) =>
              lineS(9 + (i * (w - 18)) / 22, h - 5, 9 + (i * (w - 18)) / 22, h - (i % 4 ? 8 : 12), '#bcdbe8')
            )
          );
        case '数字':
          return plate() + centered(w, h, current, f * 1.2, c);
        case '图标加文字':
          return (
            plate() +
            (!url ? pathS('cap', 10, h / 2 - 12, 24, c) : '') +
            textS(42, h / 2 + f * 0.3, name, f, 'white')
          );
        case '环形仪表': {
          const r = Math.max(1, Math.min(w, h) / 2 - 8);
          return (
            ringS(w / 2, h / 2, r + 6, baseFill, edgeFill) +
            ringS(w / 2, h / 2, r, 'none', '#d6f9ff33', 5) +
            ringS(
              w / 2,
              h / 2,
              r,
              'none',
              fill,
              6,
              `pathLength="100" stroke-dasharray="${100 * ratio} 100" transform="rotate(-90 ${w / 2} ${h / 2})"`
            ) +
            textS(w / 2, h * 0.39, name.slice(0, 5), f * 0.78, c, 'middle') +
            numS(w / 2, h * 0.66, current, f * 1.25, undefined, 'middle')
          );
        }
        case '分段指示器': {
          const count = cap(Math.floor(Number(total) || 8), 2, 32);
          return (
            plate() +
            repeat(count, (i) =>
              boxS(
                6 + (i * (w - 9)) / count,
                6,
                (w - 9) / count - 3,
                h - 12,
                2,
                i < count * ratio ? fill : '#d6f9ff33'
              )
            )
          );
        }
        case '目标标记':
          return inline(
            128,
            66,
            boxS(2, 0, 124, 32, 5, '#071d27ca', '#ffd79397') +
              textS(64, 22, n.sample || name, f, c, 'middle') +
              '<path d="m64 40 11 11-11 11-11-11z" stroke="#fff4d1" fill="#a66f2da0" stroke-width="2"/><circle cx="64" cy="51" r="3" fill="white"/>'
          );
        case '提示':
          return (
            plate() +
            pathS('warning', 14, h / 2 - 12, 24, c) +
            textS(48, h / 2 + f * 0.35, n.sample || name, f, c)
          );
        case '文字':
          return centered(w, h, n.sample || name, f, fill);
        case '线条':
          return lineS(0, h / 2, w, h / 2, fill, h);
        case '圆形图案':
          return `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${outline}" stroke-width="${n.stroke ?? 1}"/>`;
        case '按钮':
          return plate('#163e53') + centered(w, h, n.sample || name, f, c);
        case '物品格':
          return (
            plate('#0d233bd6') +
            numS(6, Math.min(h - 2, 16), n.slotIndex || '', Math.min(12, f), '#a3c6d6') +
            (n.print ? U.printArt(n, mapping, index, c) : !url && n.sample ? slotContent(n, c) : '')
          );
        case '容器':
        case '矩形面板':
          return plate(fill);
        case '图片':
          return url ? '' : plate() + centered(w, h, n.icon ? '缺少图片' : '选择图片', f, c);
        default:
          return plate() + centered(w, h, n.sample || name, f, c);
      }
    };
    const small = type !== '图片';
    return (
      start +
      custom() +
      (n.edge ? U.direction(n) : '') +
      (n.display?.delta
        ? numS(
            w,
            -6,
            (n.display.delta > 0 ? '+' : '') + U.fmt(n.display.delta),
            f,
            n.display.delta > 0 ? '#52edaa' : '#ff837b',
            'end'
          )
        : '') +
      (url
        ? n.assetId || n.imageMode
          ? U.imageArt(n, url, index, small)
          : `<image href="${esc(url)}" x="${small ? 8 : 0}" y="${small ? h * 0.16 : 0}" width="${small ? h * 0.68 : w}" height="${small ? h * 0.68 : h}" preserveAspectRatio="xMidYMid meet"/>`
        : '')
    );
  }
  function graphic(n, mapping, index, wire) {
    const { w, h } = n;
    const name = n.label || mapping.item(n.capsuleId)?.title || n.type;
    const rect = boxS(-w / 2, -h / 2, w, h, 0, 'transparent');
    if (wire)
      return (
        rect +
        boxS(-w / 2, -h / 2, w, h, 0, '#112b40bf', '#e2f2fb', 1) +
        textS(0, 5, name, Math.min(18, w / Math.max(1, name.length)), '#fff', 'middle')
      );
    const oldHUD =
      !n.print && n.hud && n.stroke == null && mapping.layout?.sheet?.legacy && T.hudTypes.includes(n.type);
    const shape = oldHUD ? '' : artwork(n, mapping, index);
    const font = { mono: 'monospace', serif: 'serif', sans: 'sans-serif' };
    const inner = shape
      ? at(-w / 2, -h / 2, shape)
      : T.node(mapping, { ...n, x: 0, y: 0, angle: 0, alpha: 100, line: n.line || '#ffffff' });
    return (
      rect +
      groupS(
        `font-family="${U.fontName(mapping, n) || (Object.hasOwn(font, n.family) ? font[n.family] : 'inherit')}" opacity="${n.alpha / 100}"${n.shadow ? ' style="filter:drop-shadow(0 3px 3px #0009)"' : ''}`,
        inner
      )
    );
  }
  function previewFigure(ctx, svg) {
    const state = ctx.result,
      design = state.uiDesign;
    const changes = design.uiLayouts.filter((r) => ctx.included.uiLayouts.has(r.id));
    const selection = changes.find((r) => r.gameId) || changes[0];
    const gameId = selection?.gameId || design.gameScenes.find((g) => ctx.included.gameScenes.has(g.id))?.id;
    const sheets = design.uiPlans.filter(
      (s) => ctx.included.uiPlans.has(s.id) || changes.some((r) => r.uiId === s.id || r.planId === s.sourceId)
    );
    return (sheets.length ? sheets : design.uiPlans)
      .slice(0, 3)
      .map((sheet) => {
        const settings = {
          sheet: sheet.id,
          game: gameId,
          device: selection?.deviceId,
          plan: selection?.planId || sheet.recommendedId || sheet.sourceId
        };
        const c = U.context(state, settings),
          d = U.screen(c);
        const m = c.scheme
          ? K.context(state, { ...settings, scene: c.scene })
          : { controls: {}, rows: [], item: (id) => U.find(state.items, id) };
        const image = c.scheme ? T.background(m, d) : '';
        const layers = U.ordered(c)
          .map((n, i) => {
            const a = U.project(c, n);
            return a.hidden
              ? ''
              : groupS(`transform="translate(${a.x} ${a.y}) rotate(${a.angle})"`, graphic(a, m, i, false));
          })
          .join('');
        return (
          '<p>' +
          esc(sheet.name) +
          ' · ' +
          esc(c.game?.name || '通用') +
          ' · ' +
          d.w +
          ' × ' +
          d.h +
          '</p>' +
          svg([0, 0, d.w, d.h], U.art.defs() + boxS(0, 0, d.w, d.h, 0, '#102637') + image + layers)
        );
      })
      .join('');
  }
  Object.assign(U, { graphic, previewFigure });
});
