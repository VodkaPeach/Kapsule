'use strict';
(() => {
  const { ui, esc, choice, number, select, rect, circle, redraw } = K;
  const { models, advanced } = window.UID.readerModule(() => {
    const models = {
      Xbox: {},
      PlayStation: {
        A: '×',
        B: '○',
        X: '□',
        Y: '△',
        LB: 'L1',
        RB: 'R1',
        LT: 'L2',
        RT: 'R2',
        View: '创建',
        Menu: '选项',
        Home: 'PS'
      },
      'Switch Pro': {
        A: 'B',
        B: 'A',
        X: 'Y',
        Y: 'X',
        LT: 'ZL',
        RT: 'ZR',
        LB: 'L',
        RB: 'R',
        View: '−',
        Menu: '+'
      }
    };
    const basic = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'LS', 'RS', '十字键', 'View', 'Menu', 'Home'];
    const dirs = ['上', '右', '下', '左', '左上', '右上', '右下', '左下'];
    const advanced = ['LS', 'RS', '十字键', 'LT', 'RT'].flatMap((k) => {
      const parts = k.endsWith('T')
        ? ['半按', '全按', '阈值']
        : k === '十字键'
          ? dirs
          : ['水平轴', '垂直轴', '按下', '幅度', '快拨', ...dirs];
      return parts.map((part) => k + '·' + part);
    });
    const inputs = K.inputs || (() => []);
    K.inputs = (c, p) => (p === 'gamepad' ? [...basic, ...K.extras(c, p), ...advanced] : inputs(c, p));
    K.physical = (p, k) => (p === 'gamepad' && advanced.includes(k) ? k.split('·')[0] : k);
    K.label = (c, p, k) => {
      if (p !== 'gamepad') return k;
      const base = K.physical(p, k);
      const labels = models[c.settings.model] || models.Xbox;
      return (Object.hasOwn(labels, base) ? labels[base] : base) + k.slice(base.length);
    };
    return { models, advanced };
  });
  K.pad = (c) => {
    const slots = [];
    const pad = (key, x, y, r = 22, w, h) => {
      let shape = w ? rect(x - w / 2, y - h / 2, w, h, 9) : circle(x, y, r);
      if (key === 'LS' || key === 'RS')
        shape = circle(x, y, r, 'shell') + circle(x, y, r - 5) + circle(x, y, r - 13);
      if (key === '十字键')
        shape =
          '<path transform="translate(' +
          x +
          ' ' +
          y +
          ')" d="M-14 -42h28v28h28v28h-28v28h-28v-28h-28v-28h28Z"/>';
      slots.push({
        key,
        x,
        y,
        label: key === '十字键' ? '' : K.label(c, 'gamepad', key),
        shape,
        small: key !== 'LS' && key !== 'RS'
      });
    };
    const ps = c.settings.model === 'PlayStation';
    const shoulders = c.settings.shoulders !== false;
    for (const [x, side] of [
      [144, 'L'],
      [416, 'R']
    ]) {
      pad(side + 'T', x, shoulders ? 22 : 60, 0, 84, 39);
      pad(side + 'B', x, shoulders ? 68 : 100, 0, 92, 36);
    }
    pad('A', 427, 224);
    pad('B', 475, 176);
    pad('X', 379, 176);
    pad('Y', 427, 128);
    pad('LS', ps ? 200 : 128, ps ? 261 : 179, 43);
    pad('RS', 356, 261, 43);
    pad('十字键', ps ? 128 : 200, ps ? 179 : 261, 35);
    pad('View', 222, 165, 0, 42, 30);
    pad('Menu', 331, 165, 0, 42, 30);
    pad('Home', 277, 136, 21);
    const back = K.extras(c, 'gamepad');
    back.forEach((key, i) => pad(key, i % 2 ? 365 : 195, 445 + 44 * Math.floor(i / 2), 0, 148, 38));
    const shell =
      '<path class="shell" d="M154 95 Q58 75 36 234 L12 360 Q7 424 58 412 Q80 409 161 301 Q280 333 399 301 Q480 409 502 412 Q553 424 548 360 L524 234 Q502 75 406 95 Q280 117 154 95Z"/>';
    return { width: 560, height: 419 + Math.ceil(back.length / 2) * 44, slots, shell };
  };
  K.devices.gamepad = (c) => K.diagram(c, 'gamepad', K.pad(c));
  K.panels.push((c) => {
    if (ui.view !== 'gamepad') return;
    const bar = K.$('#map-bar');
    bar.insertAdjacentHTML(
      'beforeend',
      select('model', Object.keys(models), ui.model, '型号') +
        select(
          'layer',
          [
            ['scene', '平台通用'],
            ['model', '仅此型号']
          ],
          ui.layer,
          '编辑'
        )
    );
    K.$('#device-options').insertAdjacentHTML(
      'beforeend',
      K.button('shoulders', ui.shoulders === false ? '展开肩键' : '收拢肩键')
    );
    K.$('#resource-detail').insertAdjacentHTML(
      'afterbegin',
      '<details><summary>摇杆、方向与扳机</summary>' +
        select(
          'slot',
          [['', '选择高级输入…'], ...advanced.map((k) => [k, K.label(c, 'gamepad', k)])],
          ui.key,
          '输入位'
        ) +
        '</details>'
    );
  });
  K.actions.shoulders = () => {
    ui.shoulders = ui.shoulders === false;
    redraw();
  };
  K.changes.model = (model) => {
    ui.model = model;
    redraw();
  };
  K.changes.layer = (layer) => {
    ui.layer = layer;
    redraw();
  };
  const modes = ['单输入', '组合输入', '顺序输入', '按键拖动'];
  function keys(c, r) {
    return [...new Set([...K.inputs(c, r.platform), ...r.keys])].map((k) => [k, K.label(c, r.platform, k)]);
  }
  K.editFields = (c, r) => {
    const extra =
      r.platform === 'gamepad'
        ? '<details><summary>高级输入参数</summary>' +
          number('threshold', '扳机阈值或摇杆幅度（0–100%）', r.threshold, 0) +
          choice('directions', '方向细分', ['整体', '双轴', '四向', '八向'], r.directions) +
          '</details>'
        : '';
    return (
      choice('mode', '输入结构', modes, r.mode) +
      choice('key', '起始输入位', keys(c, r), r.keys[0]) +
      '<div class="members"><div data-members></div><button type="button" class="text-btn" data-add>＋ 添加成员</button> <button type="button" class="text-btn" data-clear>清空后续</button></div>' +
      extra
    );
  };
  K.setupInputs = (f, c, r) => {
    const list = f.querySelector('[data-members]');
    const add = (k) => {
      const row = document.createElement('div');
      row.className = 'member-row';
      row.innerHTML =
        choice('member', '后续输入', keys(c, r), k) + '<button type="button" class="text-btn">移除</button>';
      row.querySelector('button').onclick = () => row.remove();
      list.append(row);
    };
    r.keys.slice(1).forEach(add);
    const mode = f.elements.mode;
    mode.onchange = () => {
      f.querySelector('.members').hidden = mode.value === '单输入';
    };
    mode.onchange();
    f.querySelector('[data-add]').onclick = () => add();
    f.querySelector('[data-clear]').onclick = () => list.replaceChildren();
    if (f.elements.threshold) f.elements.threshold.max = 100;
  };
  K.readInput = (value, d, fd) => {
    let parts = d.mode === '单输入' ? [d.key] : [d.key, ...fd.getAll('member')];
    if (d.mode === '组合输入') parts = [...new Set(parts)].sort();
    if (['组合输入', '顺序输入'].includes(d.mode) && parts.length < 2) return '请添加至少两个输入位';
    if (!parts.every(Boolean)) return '请选择输入位';
    value.keys = parts;
    value.mode = d.mode;
    if (d.threshold) value.threshold = Number(d.threshold);
    else delete value.threshold;
    if (d.directions) value.directions = d.directions;
  };
  K.position = (c, r) => {
    const sep = r.mode === '顺序输入' ? ' → ' : r.mode === '按键拖动' ? ' 拖动至 ' : ' + ';
    return (
      r.keys.map((k) => K.label(c, r.platform, k)).join(sep) +
      (r.mode === '按键拖动' && r.keys.length === 1 ? ' 拖动' : '') +
      (r.threshold != null ? ' ≥ ' + r.threshold + '%' : '') +
      (r.directions && r.directions !== '整体' ? ' · ' + r.directions : '')
    );
  };
})();
