'use strict';
(() => {
  const { ui, esc, button, select, update, redraw } = K;
  const mouse = [
    '鼠标左键',
    '鼠标右键',
    '中键',
    '滚轮上',
    '滚轮下',
    '侧键1',
    '侧键2',
    '水平移动',
    '垂直移动',
    '自由移动',
    '左键拖动',
    '右键拖动'
  ];
  const banks = [
    [
      0,
      [
        'Esc:1.8 F1 F2 F3 F4:1.4 F5 F6 F7 F8:1.4 F9 F10 F11 F12:1.4',
        '~ 1 2 3 4 5 6 7 8 9 0 - = ⌫:2',
        'Tab:1.5 Q W E R T Y U I O P [ ] ∖:1.5',
        'Caps:1.8 A S D F G H J K L ; ’ Enter:2.2',
        '左Shift:2.3 Z X C V B N M , . / 右Shift:2.7',
        '左Ctrl:1.25 左Win:1.25 左Alt:1.25 Space:6.25 右Alt:1.25 右Win:1.25 ☰:1.25 右Ctrl:1.25'
      ]
    ],
    [15.4, ['Prt Scr Pau', 'Ins Home Pg↑', 'Del End Pg↓', '', '_ ↑', '← ↓ →']],
    [18.8, ['', 'Num / × −', '7 8 9 +:1:2', '4 5 6', '1 2 3 ↵:1:2', '0:2 .']]
  ];
  const { rect, circle, text, extras, color } = window.UID.readerModule(() => {
    const { esc } = K;
    const rect = (x, y, w, h, r = 6, cls = '') =>
      `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
    const circle = (x, y, r, cls = '') => `<circle cx="${x}" cy="${y}" r="${r}" class="${cls}"/>`;
    const text = (x, y, label, size = 14) =>
      `<text x="${x}" y="${y}" style="font-size:${size}px">${esc(label)}</text>`;
    const extras = (c, platform) =>
      c.scheme.extras?.[platform === 'gamepad' ? c.settings.model : platform] || [];
    const color = (c, id) =>
      c.controls.colors?.[id] || c.state.groups.find((g) => g.id === c.item(id)?.groupId)?.color || '#64748b';
    Object.assign(K, { rect, circle, text, extras, color });
    return { rect, circle, text, extras, color };
  });
  function keyboard(c, layout = c.settings.layout || '104 键') {
    const keys = [],
      compact = layout === '75%',
      focus = layout === 'WASD';
    const cols = { '104 键': 22.8, '87 键': 18.4, '75%': 16, '60%': 15, WASD: 6 }[layout];
    for (const [bank, [start, lines]] of banks.entries()) {
      if ((start >= cols && !compact) || (compact && bank === 2)) continue;
      lines.forEach((line, row) => {
        if ((layout === '60%' || focus) && row === 0) return;
        let col = start;
        for (const token of line.split(' ')) {
          if (!token) continue;
          const [label, w = '1', h = '1'] = token.split(':');
          let x = col,
            y = row,
            width = +w;
          col += width;
          if (label === '_') continue;
          if (focus && col > 6) continue;
          if (compact) {
            if (bank === 1) {
              const side = ['Del', 'Home', 'Pg↑', 'Pg↓', 'End'];
              if (side.includes(label)) {
                x = 15;
                y = side.indexOf(label);
              } else if ('←↓→↑'.includes(label)) {
                x = label === '↑' ? 14 : 13 + '←↓→'.indexOf(label);
              } else continue;
            } else if (row === 5 && x >= 12) continue;
            else if (row === 4 && label === '右Shift') width = 1.7;
            else if (row === 0 && label === 'F12') width = 1;
          }
          keys.push({
            key: (bank === 2 ? '小键盘' : '') + label,
            label,
            x: x * 42,
            y: y * 44,
            w: width * 42 - 4,
            h: h * 44 - 4
          });
        }
      });
    }
    const width = cols * 42,
      base = 278;
    const slots = keys.map(({ key, label, x, y, w, h }) => ({
      key,
      label,
      x: x + w / 2,
      y: y + h / 2,
      shape: rect(x, y, w, h),
      small: w < 60
    }));
    const mx = width / 2;
    const m = [...mouse, ...extras(c, 'keyboard')];
    const sides = m.filter((_, i) => i >= 5);
    const total = Math.max(455, base + Math.ceil(sides.length / 2) * 37 + 15);
    const shell = rect(-9, -9, width + 14, 276, 14, 'shell') + rect(mx - 55, base, 110, 171, 48, 'shell');
    m.forEach((key, i) => {
      let x = mx + (i % 2 ? 27 : -27),
        y = base + 38,
        w = 48,
        h = 65,
        label = ['左', '右', '中', '滚↑', '滚↓'][i];
      if (i >= 2 && i < 5) {
        x = mx;
        y = base + 89 + 23 * (i - 2);
        w = 47;
        h = 21;
      }
      if (i >= 5) {
        x = mx + (i % 2 ? -109 : 109);
        y = base + 20 + Math.floor((i - 5) / 2) * 37;
        w = 94;
        h = 31;
        label = key;
      }
      slots.push({ key, label, x, y, shape: rect(x - w / 2, y - h / 2, w, h, 9), small: true });
    });
    return { width: Math.max(width, 320), height: total, slots, shell };
  }
  const priorInputs = K.inputs;
  K.inputs = (c, p) => (p === 'keyboard' ? keyboard(c, '104 键').slots.map((s) => s.key) : priorInputs(c, p));
  const visible = (c, p) => (p === 'keyboard' ? keyboard(c).slots.map((s) => s.key) : K.inputs(c, p));
  const diagram = (c, p, { width, height, slots, shell }) => {
    const { settings: s } = c;
    const detailed = s.density === '详细',
      compact = s.density === '精简';
    const keyboard = p === 'keyboard';
    const padding = compact || (keyboard && !detailed && !s.layout?.includes('WASD')) ? 14 : 180;
    const notes = [[], []];
    // Route leaders beneath the keys so a line never crosses a key label.
    let body = '',
      leaders = '';
    for (const slot of slots) {
      const { x, y, key, shape, label } = slot;
      const rows = c.rows.filter((r) => r.platform === p && r.keys.some((k) => K.physical(p, k) === key));
      if (!rows.length && s.boundOnly) continue;
      const titles = rows.map((r) => K.describe(c, r));
      const ink = rows.length ? color(c, rows[0].targets[0]) : '';
      const suffix = rows.length > 1 ? ' +' + (rows.length - 1) : '';
      const short = Array.from(titles[0] || '')
        .slice(0, slot.small ? 2 : 4)
        .join('');
      body += `<g data-key="${esc(key)}" style="--binding:${esc(ink || 'var(--accent)')}">${shape}${text(x, y - (rows.length ? 6 : 0), label, label.length > 3 ? 12 : 16)}
        ${rows.length ? text(x, y + 8, short + suffix, 11) : ''}</g>`;
      if (rows.length && !compact && (!keyboard || detailed || y > 265))
        notes[+(x > width / 2)].push({ x, y, key, ink, rows, short: titles[0] + suffix });
    }
    const step = detailed ? 54 : 36;
    const size = Math.max(height, ...notes.map((side) => side.length * step));
    notes.forEach((side, i) => {
      side.sort((a, b) => a.y - b.y);
      let last = -step / 2;
      side.forEach(({ x, y, key, ink, rows, short }, j) => {
        const pos = c.scheme.labels?.[p]?.[key] || {};
        const yy = (last = Math.min(Math.max(last + step, y), size - (side.length - j - 0.5) * step));
        const ty = Math.min(size, Math.max(0, yy + (pos.y || 0)));
        const inner = keyboard && !detailed && width > 600;
        const tx =
          (inner ? (i ? width - 84 : 84) : i ? width + 94 : -94) + Math.max(-15, Math.min(15, pos.x || 0));
        const end = tx + (i ? -69 : 69);
        const truncate = (v, n) =>
          Array.from(v).length > n
            ? Array.from(v)
                .slice(0, n - 1)
                .join('') + '…'
            : v;
        leaders += `<path d="M${x} ${y} L${inner ? end : i ? width + 10 : -10} ${ty} H${end}" stroke="${esc(ink)}"/>`;
        body += `<g data-key="${esc(key)}" class="callout">
          ${rect(tx - 68, ty - (detailed ? 22 : 16), 136, detailed ? 44 : 32, 16)}
          ${text(tx, ty - (detailed ? 8 : 0), truncate(short, 9), 15)}
          ${detailed ? text(tx, ty + 10, truncate(K.summary(c, rows[0]), 12), 11) : ''}</g>`;
      });
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-padding} -25 ${width + padding * 2} ${size + 50}">${shell}<g fill="none" opacity=".7" stroke-width="1.5" pointer-events="none">${leaders}</g>${body}</svg>`;
  };
  K.physical = (p, k) => k;
  K.devices.keyboard = (c) => diagram(c, 'keyboard', keyboard(c));
  const controls = (c, p) => {
    const s = c.settings;
    return (
      (p === 'keyboard'
        ? select('layout', ['104 键', '87 键', '75%', '60%', 'WASD'], s.layout || '104 键', '布局')
        : '') +
      select('density', ['精简', '标准', '详细'], s.density || '标准', '标注密度') +
      button('boundOnly', s.boundOnly ? '显示全部' : '仅已绑定') +
      button('extend', p === 'keyboard' ? '＋ 侧键' : '＋ 背键', p)
    );
  };
  K.panels.push((c) => {
    const p = ui.view;
    const detail = K.$('#resource-detail');
    if (ui.selected)
      detail.insertAdjacentHTML(
        'beforeend',
        '<section><label>三端颜色 <input type="color" data-change="color" value="' +
          color(c, ui.selected) +
          '"></label>' +
          button('resetColor', '沿用分组颜色') +
          '</section>'
      );
    if (!['keyboard', 'gamepad'].includes(p)) return;
    const device = K.$('.device small');
    if (device) device.textContent = p === 'keyboard' ? (ui.layout || '104 键') + ' · 五键鼠标' : ui.model;
    const slots = K.visible(c, p);
    const missing = c.rows.filter((r) => r.platform === p && r.keys.some((k) => !slots.includes(k)));
    detail.insertAdjacentHTML(
      'afterbegin',
      '<details id="device-options" ' +
        (ui.foldDevice ? '' : 'open') +
        '><summary>设备与标注</summary>' +
        controls(c, p) +
        '</details>' +
        select(
          'slot',
          [['', '选择输入位…'], ...K.inputs(c, p).map((k) => [k, K.label(c, p, k)])],
          ui.key,
          '输入位'
        ) +
        (missing.length
          ? '<div class="save-error">当前布局缺位 · ' +
            missing.map((r) => esc(K.position(c, r))).join('、') +
            '</div>'
          : '') +
        (ui.key ? button('adjust', '调整引导线') + button('resetLabel', '自动排布') : '')
    );
    const panel = K.$('#device-options');
    panel.ontoggle = () => {
      if (panel.isConnected) ui.foldDevice = !panel.open;
    };
  });
  Object.assign(K.changes, {
    slot: (key) => K.show(ui.view, ui.selected, key),
    layout: (v) => {
      ui.layout = v;
      redraw();
    },
    density: (v) => {
      ui.density = v;
      redraw();
    },
    color: (color) =>
      update((c) => {
        (c.controls.colors ??= {})[ui.selected] = color;
      })
  });
  Object.assign(K.actions, {
    boundOnly() {
      ui.boundOnly = !ui.boundOnly;
      redraw();
    },
    resetColor() {
      update((c) => {
        delete c.controls.colors?.[ui.selected];
      });
    },
    extend(p) {
      const c = K.ctx;
      const name = prompt(
        '输入位名称',
        (p === 'keyboard' ? '侧键' : '背键') + (extras(c, p).length + (p === 'keyboard' ? 3 : 1))
      )?.trim();
      if (!name) return;
      if (K.inputs(c, p).includes(name)) return K.toast('输入位已存在');
      update(() => {
        ((c.scheme.extras ??= {})[p === 'keyboard' ? p : ui.model] ??= []).push(name);
      });
      K.show(p, ui.selected, name);
    },
    adjust() {
      const p = ui.view,
        k = ui.key;
      const offset = K.ctx.scheme.labels?.[p]?.[k] || { x: 0, y: 0 };
      K.form(
        '引导线偏移',
        K.number('x', '水平', offset.x, -15) + K.number('y', '垂直', offset.y, -500),
        (d) =>
          update((c) => {
            ((c.scheme.labels ??= {})[p] ??= {})[k] = { x: Math.min(15, +d.x), y: +d.y };
          })
      );
    },
    resetLabel() {
      update((c) => {
        delete c.scheme.labels?.[ui.view]?.[ui.key];
      });
    }
  });
  Object.assign(K, { diagram, rect, circle, text, keyboard, extras, visible, color });
})();
