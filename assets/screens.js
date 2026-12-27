'use strict';
(() => {
  const { ui, choice, number, button, select, update, rect, circle, touch: T } = K;
  const U = window.UID;
  const { base, presets, sizeKey: identity } = U;
  const anchors = ['左上', '中上', '右上', '左中', '中心', '右中', '左下', '中下', '右下'];
  const screen = c => U.screen(c.layout);
  const anchor = (d, i) => U.anchor(U.viewport(d, {}), i);
  function scope(c) {
    const s = c.settings.deviceOverride ? 'device' : c.settings.editScope;
    if (!s || (s === 'scene' || s === 'combo') && !c.layout.game) return 'base';
    return s;
  }
  function project(n, d, clean = false, c = K.ctx) {
    const result = U.project(c.layout, n, d, clean);
    result.id = U.viewId(c.layout,n);
    return result;
  }
  function store(n, data, d, c) {
    U.edit(c.layout, n, data, scope(c), d);
  }
  const localLayout = (c, n) => n && U.values(c.layout, n, 'device', screen(c));
  function blocked(c, nodes, keys) {
    for (const n of nodes) {
      const masked = U.mask(c.layout, n, keys, scope(c));
      if (!masked) continue;
      K.toast('该属性由「' + U.range[masked] + '」覆盖，请切换编辑范围或恢复继承');
      return true;
    }
    return false;
  }
  function setScope(value) {
    ui.editScope = value;
    ui.deviceOverride = value === 'device';
  }
  function preview(id) {
    ui.device = id;
    ui.rotated = false;
    K.redraw();
  }
  Object.assign(K.changes, {
    editScope(id) { setScope(id); K.redraw(); },
    interfacePlan(id) { ui.sheet = id; ui.key = ''; K.redraw(); },
    interfaceDevice: preview,
    linkGame(id) {
      if (!id) return;
      update(c => {
        ui.scene = U.link(c.state, U.find(c.state.uiDesign.gameScenes, id), c.scheme);
        ui.game = '';
        setScope('scene');
      });
    }
  });
  function interfaceOptions(c) {
    const { sheet, design, game } = c.layout, s = scope(c);
    const free = design.gameScenes.filter(g => !U.localId(g, c.scheme.id));
    const opts = U.scopes.filter(k => game || !['combo', 'scene'].includes(k)).map(k => [k, U.range[k]]);
    const list = rows => rows.map(r => [r.id, r.name]);
    return (sheet ? select('interfacePlan', list(design.uiPlans), sheet.id, '界面方案') : '') +
      (free.length ? select('linkGame', [['', '接入游戏场景…'], ...list(free)], '', '游戏场景') : '') +
      (game && !c.scene ? '<p class="section-note">' + K.esc(game.name) + ' 尚未接入此方案，沿用通用操作。</p>' : '') +
      select('interfaceDevice', [['', '控制方案屏幕'], ...list(design.uiDevices), ...Object.keys(U.presets)], ui.device, '预览设备') +
      select('editScope', opts, s, '布局编辑范围');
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
    if (project(n, d).locked || scope(c) !== 'base') return K.toast('请解锁并切回通用布局');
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
          store(n, { anchor: i, scale: v.scale === '比例缩放', x: ax + Number(v.x), y: ay + Number(v.y) }, d, c);
        });
      }
    );
    f.elements.anchor.onchange = () => {
      const [ax, ay] = anchor(d, anchors.indexOf(f.elements.anchor.value));
      f.elements.x.value = a.x - ax;
      f.elements.y.value = a.y - ay;
    };
  }
  const { guides } = window.UID.readerModule(() => {
    const { rect, circle } = K;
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
    K.touch.guides = guides;
    return { guides };
  });
  Object.assign(T, { scope, project, store, blocked, localLayout, screen, guides, base, identity, presets });
  Object.assign(K.actions, {
    configure,
    pin,
    turn() {
      if (ui.device || ui.rotated) {
        ui.rotated = !ui.rotated;
        return K.redraw();
      }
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
      if (k === 'deviceOverride') setScope(ui.deviceOverride ? 'base' : 'device');
      else if (k === 'baseLayout') setScope('base');
      else ui[k] = !ui[k];
      K.redraw();
    },
    restoreNode() {
      update((c) => {
        U.clear(c.layout, T.owner(c, ui.key), 'device');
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
              T.draw(K.context(c.state, { ...ui, device: id, rotated: false, editing: false }), { ...base, id, w, h }) +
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
    ui.device = '';
    ui.rotated = false;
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
    K.$('.device small').textContent = (c.layout.device?.name || d.id) + ' · ' + d.w + ' × ' + d.h;
    K.$('#resource-detail').insertAdjacentHTML(
      'afterbegin',
      '<section>' +
        interfaceOptions(c) +
        (ui.device ? '' : select('screen', [...Object.keys(presets), '自定义'], d.id, '方案屏幕')) +
        button('turn', '横竖切换') +
        (ui.device ? '' : button('configure', '安全区与开孔')) +
        button('toggleGuide', '网格与中心线', 'guides') +
        button('compareScreen', '并排预览') +
        '<div class="touch-scope" role="group" aria-label="编辑范围">' +
        ['通用布局', '仅此设备']
          .map((label, i) => {
            const active = scope(c) === (i ? 'device' : 'base');
            const target = i || ui.deviceOverride ? 'deviceOverride' : 'baseLayout';
            const attrs = active ? 'disabled' : 'data-do="toggleGuide" data-value="' + target + '"';
            return `<button class="text-btn" aria-pressed="${active}" ${attrs}>${label}</button>`;
          })
          .join('') +
        '</div>' +
        (current && scope(c) === 'base' ? button('pin', '锚点适配') : '') +
        (local ? button('restoreNode', '恢复设备继承') : '') +
        (local && !ui.deviceOverride
          ? '<p class="section-note">此控件有设备覆盖。切到「仅此设备」可调整当前显示的布局。</p>'
          : '') +
        '</section>'
    );
  });
})();
