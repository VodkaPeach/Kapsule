'use strict';
(() => {
  const { ui, choice, number, button, select, update, rect, circle, touch: T } = K;
  const base = { w: 975, h: 450, id: '19.5:9', left: 0, right: 0, top: 0, bottom: 0, cut: '无', round: 32 };
  const presets = {
    '19.5:9': [975, 450],
    '16:9': [800, 450],
    '20:9': [1000, 450],
    '4:3': [800, 600],
    '16:10': [960, 600]
  };
  const anchors = ['左上', '中上', '右上', '左中', '中心', '右中', '左下', '中下', '右下'];
  const screen = (c) => c.scheme.screen || base;
  const anchor = (d, i) => [
    d.left + ((d.w - d.left - d.right) * (i % 3)) / 2,
    d.top + ((d.h - d.top - d.bottom) * Math.floor(i / 3)) / 2
  ];
  const dim = ['w', 'h', 'hitW', 'hitH', 'dx', 'dy', 'font', 'radius'];
  const identity = (d) => d.w + 'x' + d.h;
  function project(n, d, clean = false) {
    const out = { ...n };
    const i = n.anchor ?? 4;
    const [x, y] = anchor(d, i),
      ref = n.ref || base;
    const [ox, oy] = anchor(ref, i);
    const scale = n.scale ? Math.min(d.w / ref.w, d.h / ref.h) : 1;
    out.x = x + (n.x - ox) * scale;
    out.y = y + (n.y - oy) * scale;
    for (const k of dim) out[k] = n[k] * scale;
    if (!clean) Object.assign(out, n.overrides?.[identity(d)]);
    return out;
  }
  function store(n, data, d, c) {
    if (c.settings.deviceOverride) {
      Object.assign(((n.overrides ??= {})[identity(d)] ??= {}), data);
      return;
    }
    const resolved = project(n, d, true);
    for (const k of ['x', 'y', ...dim]) n[k] = resolved[k];
    n.ref = { ...d };
    Object.assign(n, data);
  }
  const localLayout = (c, n) => n?.overrides?.[identity(screen(c))];
  function blocked(c, nodes, keys) {
    if (c.settings.deviceOverride) return false;
    const masked = nodes.some((n) => keys.some((key) => localLayout(c, n)?.[key] != null));
    if (masked) K.toast('选中控件有设备覆盖，请切换到「仅此设备」或恢复设备继承');
    return masked;
  }
  function configure() {
    const c = K.ctx,
      d = screen(c);
    const sizes = {
      w: '宽',
      h: '高',
      left: '左侧安全边距',
      right: '右侧安全边距',
      top: '上方安全边距',
      bottom: '下方安全边距',
      round: '圆角'
    };
    const f = K.form(
      '屏幕与安全区',
      '<div class="form-grid">' +
        Object.entries(sizes)
          .map(([k, t]) => number(k, t, d[k], k === 'w' || k === 'h' ? 120 : 0, 1))
          .join('') +
        choice('cut', '屏幕开孔', ['无', '刘海', '开孔', '灵动岛'], d.cut) +
        '</div>',
      (data) => {
        const next = { ...d, cut: data.cut };
        for (const k in sizes) next[k] = +data[k];
        if (next.left + next.right >= next.w || next.top + next.bottom >= next.h) return '安全边距超出屏幕';
        if (next.w !== d.w || next.h !== d.h) next.id = '自定义';
        update(() => {
          c.scheme.screen = next;
        });
      }
    );
    for (const k in sizes) f.elements[k].required = true;
  }
  function pin() {
    const c = K.ctx,
      d = screen(c),
      n = T.owner(c, ui.key);
    if (n.locked || ui.deviceOverride) return K.toast('请解锁并切回通用布局');
    const a = project(n, d, true);
    const [x, y] = anchor(d, n.anchor ?? 4);
    const f = K.form(
      '安全区锚点',
      choice('anchor', '九宫格', anchors, anchors[n.anchor ?? 4]) +
        choice('scale', '适配方式', ['固定尺寸', '比例缩放'], n.scale ? '比例缩放' : '固定尺寸') +
        number('x', '相对 X', a.x - x, -10000) +
        number('y', '相对 Y', a.y - y, -10000),
      (v) => {
        const i = anchors.indexOf(v.anchor);
        const [ax, ay] = anchor(d, i);
        update(() => {
          store(n, { x: ax + Number(v.x), y: ay + Number(v.y) }, d, c);
          n.anchor = i;
          n.scale = v.scale === '比例缩放';
        });
      }
    );
    f.elements.anchor.onchange = () => {
      const [ax, ay] = anchor(d, anchors.indexOf(f.elements.anchor.value));
      f.elements.x.value = a.x - ax;
      f.elements.y.value = a.y - ay;
    };
  }
  function guides(c, d) {
    const s = c.settings;
    let out = '';
    if (s.guides) {
      for (let x = 20; x < d.w; x += 20) out += '<path d="M' + x + ' 0v' + d.h + '"/>';
      for (let y = 20; y < d.h; y += 20) out += '<path d="M0 ' + y + 'h' + d.w + '"/>';
      out =
        '<g stroke-opacity=".3">' +
        out +
        '</g><path stroke="#0891b2" d="M' +
        d.w / 2 +
        ' 0v' +
        d.h +
        ' M0 ' +
        d.h / 2 +
        'h' +
        d.w +
        '"/>';
    }
    if (s.safe || s.guides)
      out +=
        '<g stroke="#e58f22" stroke-dasharray="6 4">' +
        rect(d.left, d.top, d.w - d.right - d.left, d.h - d.top - d.bottom, 4) +
        '</g>';
    const land = d.w > d.h;
    const cut =
      d.cut === '无'
        ? ''
        : d.cut === '开孔'
          ? circle(d.w / 2, 12, 8)
          : rect(d.w / 2 - 48, d.cut === '刘海' ? -5 : 7, 96, 22, 11);
    const transform = land ? 'transform="translate(0 ' + (d.h + d.w) / 2 + ') rotate(-90)"' : '';
    return (
      '<g pointer-events="none" fill="none">' +
      out +
      '<g fill="#111827" stroke="none"><g ' +
      transform +
      '>' +
      cut +
      '</g>' +
      rect(d.w / 2 - 45, d.h - 10, 90, 4, 2) +
      '</g></g>'
    );
  }
  Object.assign(T, { project, store, blocked, localLayout, screen, guides, base, identity, presets });
  Object.assign(K.actions, {
    configure,
    pin,
    turn() {
      update((c) => {
        const d = screen(c);
        c.scheme.screen = {
          ...d,
          w: d.h,
          h: d.w,
          top: d.left,
          bottom: d.right,
          left: d.bottom,
          right: d.top
        };
      });
    },
    toggleGuide(k) {
      ui[k] = !ui[k];
      K.redraw();
    },
    restoreNode() {
      update((c) => {
        delete T.owner(c, ui.key).overrides?.[identity(screen(c))];
      });
    },
    compareScreen() {
      const c = K.ctx;
      const f = K.form(
        '并排预览 · 长屏与平板',
        ['20:9', '4:3']
          .map((id) => {
            const [w, h] = presets[id];
            return (
              '<div><strong>' +
              id +
              '</strong>' +
              T.draw({ ...c, settings: { ...ui, editing: false } }, { ...screen(c), id, w, h }) +
              '</div>'
            );
          })
          .join(''),
        () => {},
        [['ok', '完成']]
      );
      f.parentElement.classList.add('screen-pair');
    }
  });
  K.changes.screen = (id) => {
    if (id === '自定义') {
      configure();
      return;
    }
    const [w, h] = presets[id];
    update((c) => {
      c.scheme.screen = { ...base, id, w, h };
    });
  };
  K.panels.push((c) => {
    if (ui.view !== 'touch') return;
    const d = screen(c);
    const current = T.owner(c, ui.key);
    const local = localLayout(c, current);
    K.$('.device small').textContent = d.id + ' · ' + d.w + ' × ' + d.h;
    K.$('#resource-detail').insertAdjacentHTML(
      'afterbegin',
      '<section>' +
        select('screen', [...Object.keys(presets), '自定义'], d.id, '预览屏幕') +
        button('turn', '横竖切换') +
        button('configure', '安全区与开孔') +
        button('toggleGuide', '网格与中心线', 'guides') +
        button('compareScreen', '并排预览') +
        '<div class="touch-scope" role="group" aria-label="编辑范围">' +
        ['通用布局', '仅此设备']
          .map((label, i) => {
            const active = Boolean(ui.deviceOverride) === Boolean(i);
            const attrs = active ? 'disabled' : 'data-do="toggleGuide" data-value="deviceOverride"';
            return `<button class="text-btn" aria-pressed="${active}" ${attrs}>${label}</button>`;
          })
          .join('') +
        '</div>' +
        (current && !ui.deviceOverride ? button('pin', '锚点适配') : '') +
        (local ? button('restoreNode', '恢复设备继承') : '') +
        (local && !ui.deviceOverride
          ? '<p class="section-note">此控件有设备覆盖。切到「仅此设备」可调整当前显示的布局。</p>'
          : '') +
        '</section>'
    );
  });
})();
