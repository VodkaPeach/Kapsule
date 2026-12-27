'use strict';
(() => {
  const { ui, esc, uid, button, select, choice, number, field, update, redraw, rect, circle, text } = K;
  const types = ['圆形', '方形', '矩形', '自定义形状', '开关', '滑条'];
  const screen = { w: 975, h: 450, id: '19.5:9' };
  const U = window.UID;
  const nodes = U.controlNodes;
  const T = (K.touch = {
    types,
    nodes,
    screen: (c) => screen,
    project: (n) => ({ ...n }),
    store: (n, data) => Object.assign(n, data),
    guides: () => '',
    overlay: () => '',
    background: () => '',
    parts: () => '',
    keys: (n) => [n.id]
  });
  const coords = (svg, e) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const clamp = (v, max) => Math.max(0, Math.min(max, v));
  function create(type, x, y) {
    const wide = ['矩形', '滑条', '开关'].includes(type);
    return {
      id: uid(),
      type,
      x,
      y,
      w: wide ? 150 : 80,
      h: wide ? 50 : 80,
      angle: 0,
      alpha: 90,
      radius: 10,
      hitW: wide ? 150 : 80,
      hitH: wide ? 50 : 80,
      dx: 0,
      dy: 0,
      line: '#ffffff',
      font: 16,
      label: '',
      group: '',
      points: '0,-40 40,0 0,40 -40,0'
    };
  }
  function add(type, pt, id) {
    const c = K.ctx;
    const { w, h } = T.screen(c);
    const n = create(
      type,
      Math.round(pt?.x ?? (w / 2 + nodes(c).length * 16) % w),
      Math.round(pt?.y ?? h / 2)
    );
    if (T.wheel(n)) {
      n.w = n.hitW = type.endsWith('栏') ? 360 : 180;
      n.h = n.hitH = type.endsWith('栏') ? 70 : 180;
      n.noText = true;
    }
    n.ref = { ...T.screen(c) };
    update(() => {
      U.add(c.layout, n, T.scope(c));
      if (type === '双摇杆') {
        n.x = w * 0.2;
        n.group = uid();
        U.add(c.layout, { ...n, id: uid(), x: w * 0.8 }, T.scope(c));
      }
      if (id)
        c.scheme.bindings.push({
          id: uid(),
          scene: c.scene,
          platform: 'touch',
          base: { keys: [n.id], targets: [id], trigger: '单击' },
          changes: {}
        });
    });
    ui.multi = [n.id];
    K.show('touch', id || ui.selected, n.id);
  }
  const inputs = K.inputs;
  K.inputs = (c, p) =>
    p === 'touch'
      ? nodes(c)
          .filter((n) => !n.hud)
          .flatMap(T.keys)
      : inputs(c, p);
  const { viewId, owner, name, shape, node } = window.UID.readerModule(() => {
    const { esc, touch: T, rect, circle, label } = K;
    const U = window.UID;
    const nodes = U.controlNodes;
    const viewId = (c,n) => U.viewId(c.layout,n);
    const owner = (c, key) => nodes(c).find((n) => n.hud ? viewId(c,n) === key : T.keys(n).includes(key));
    const name = (n, i) => n.label || n.type + ' ' + (i + 1);
    K.label = (c, p, k) => {
      if (p !== 'touch') return label(c, p, k);
      const n = owner(c, k);
      return n
        ? name(n, nodes(c).indexOf(n)) + (k === n.id ? '' : ' · 扇区 ' + k.split('/').pop())
        : '缺失控件';
    };
    function shape(n, hit = false) {
      const w = hit ? n.hitW : n.w,
        h = hit ? n.hitH : n.h;
      if (T.customShape?.(n, hit)) return T.customShape(n, hit);
      if (n.type === '圆形') return `<ellipse rx="${w / 2}" ry="${h / 2}"/>`;
      if (n.type === '自定义形状' && !hit)
        return `<polygon points="${esc(n.points)}" transform="scale(${w / 80} ${h / 80})"/>`;
      return rect(-w / 2, -h / 2, w, h, n.type === '开关' ? h / 2 : n.radius);
    }
    function node(c, n) {
      if (n.hidden) return '';
      const mapped = n.hud ? [] : c.rows.filter((r) => r.platform === 'touch' && r.keys.includes(n.id));
      const ink = n.color || (mapped.length ? K.color(c, mapped[0].targets[0]) : '#64748b');
      const title = n.label || (mapped.length ? K.describe(c, mapped[0]) : n.type);
      const limit = Math.max(1, Math.floor(n.w / n.font));
      const caption = T.wheel(n)
        ? `y="${n.h / 2 + n.font * 0.85}" style="fill:#24344c;stroke:white;stroke-width:3;paint-order:stroke;font-size:${n.font}px"`
        : `y="0" style="fill:white;font-size:${n.font}px"`;
      const key = n.hud ? '' : ' data-key="' + esc(n.id) + '"';
      const mark =
        n.type === '开关'
          ? circle(n.w / 2 - n.h / 2, 0, n.h * 0.33)
          : n.type === '滑条'
            ? rect(-n.w * 0.4, 7, n.w * 0.6, 5)
            : '';
      return `<g data-node="${esc(n.id)}" ${n.locked ? 'data-locked="true"' : ''} transform="translate(${n.x} ${n.y}) rotate(${n.angle})">
        <g${key} opacity="${n.alpha / 100}" style="--binding:${ink}">
          <g fill="${ink}" stroke="${n.line}" stroke-width="2">${shape(n)}${mark}</g>
          ${T.parts(c, n)}
          ${n.noText ? '' : `<text ${caption}>${esc(title.length > limit ? title.slice(0, limit) + '…' : title)}</text>`}
        </g>
        ${c.settings.hit && !n.hud ? `<g pointer-events="none" transform="translate(${n.dx} ${n.dy})" fill="#22c55e22" stroke="#16a34a" stroke-dasharray="6 3">${shape(n, true)}</g>` : ''}
      </g>`;
    }
    Object.assign(T, { node, shape });
    U.controlLabel = K.label;
    return { viewId, owner, name, shape, node };
  });
  function draw(c, device = T.screen(c)) {
    const { w, h } = device;
    const all = nodes(c).map((n, i) => ({ ...T.project(n, device, false, c), order: i }))
      .sort((a, b) => (a.z ?? a.order) - (b.z ?? b.order));
    return `<svg xmlns="http://www.w3.org/2000/svg" data-screen="1" viewBox="-6 -6 ${w + 12} ${h + 12}">
      ${rect(0, 0, w, h, device.round ?? 34, 'shell')}${T.background(c, device)}
      ${T.guides(c, device)}${all.map((n,i) => U.clipSVG(n,'touch-clip-'+i,node(c,n))).join('')}
      <g data-overlay="1">${T.overlay(c, all, device)}</g>
      ${c.settings.editing && c.settings.view === 'touch' ? T.frames(c, all) : ''}
      ${!all.length && c.settings.editing ? text(w / 2, h / 2, '拖入动作或道具，或添加控件', 20) : ''}
      </svg>`;
  }
  K.devices.touch = draw;
  function selected(c, n = owner(c, ui.key)) {
    const key = viewId(c,n);
    const ids = ui.multi?.includes(key) ? ui.multi : [key];
    const groups = new Set(
      nodes(c)
        .filter((x) => ids.includes(viewId(c,x)) && x.group)
        .map((x) => x.group)
    );
    return nodes(c).filter((x) => ids.includes(viewId(c,x)) || groups.has(x.group));
  }
  function align(mode) {
    const c = K.ctx,
      device = T.screen(c);
    const list = selected(c).filter(n => { const v = U.project(c.layout, n); return !v.locked && !v.hidden; });
    if (list.length < 2) return K.toast('请按 Shift 多选未锁定控件');
    if (mode.startsWith('space') && list.length < 3) return K.toast('等距排列需要至少三个未锁定的控件');
    const axis = mode.endsWith('X') ? 'x' : 'y';
    if (T.blocked(c, list, [axis])) return;
    const sorted = list.map((n) => [n, T.project(n, device)[axis]]).sort((a, b) => a[1] - b[1]);
    const start = sorted[0][1],
      end = sorted.at(-1)[1];
    update(() =>
      sorted.forEach(([n], i) =>
        T.store(
          n,
          {
            [axis]: mode.startsWith('space')
              ? start + ((end - start) * i) / (sorted.length - 1)
              : (start + end) / 2
          },
          device,
          c
        )
      )
    );
  }
  const controls = (c) =>
    select('addNode', [['', '＋ 添加控件'], ...types], '', '') +
    button('hits', ui.hit ? '关闭触控范围' : '触控范围') +
    button('snap', ui.snap ? '关闭吸附' : '开启吸附');
  function toolbar(c) {
    if (ui.view !== 'touch') return;
    K.$('#map-bar').insertAdjacentHTML('beforeend', controls(c));
    const n = owner(c, ui.key);
    const d = K.$('#resource-detail');
    const choices = nodes(c).map(n => U.project(c.layout, n)).map((x, i) => [
      viewId(c,x),
      (x.locked ? '锁定 · ' : '') + (x.hidden ? '隐藏 · ' : '') + name(x, i)
    ]);
    d.insertAdjacentHTML('afterbegin', select('node', [['', '选择控件…'], ...choices], viewId(c,n), '图层'));
    if (!n) return;
    const group = selected(c);
    const a = T.project(n, T.screen(c));
    const size = [a.w, a.h].map((v) => Number(v.toFixed(2))).join(' × ');
    d.insertAdjacentHTML(
      'afterbegin',
      '<section class="node-tools"><h3>控件 · ' +
        esc(name(n, nodes(c).indexOf(n))) +
        (group.length > 1 ? '（已选 ' + group.length + '）' : '') +
        '</h3><div class="touch-size"><output>' +
        size +
        '</output>' +
        '<button class="text-btn" data-do="ratio" aria-pressed="' +
        !!a.ratio +
        '" ' +
        (a.locked ? 'disabled' : '') +
        '>锁定比例</button></div>' +
        (a.locked
          ? '<p class="section-note">已锁定。解锁后可移动或调整大小。</p>'
          : '<p class="section-note">Shift 拖角等比例，Alt / ⌥ 从中心缩放。<br>Shift 拖动沿单轴移动，Esc 取消拖动。</p>') +
        button('style', '位置与样式') +
        button('toggleNode', a.locked ? '解锁' : '锁定', 'locked') +
        button('toggleNode', a.hidden ? '显示' : '隐藏', 'hidden') +
        button('order', '上移一层', '1') +
        button('order', '下移一层', '-1') +
        button('deleteNode', '删除控件', '', 'danger') +
        '<details><summary>Shift 多选与对齐</summary>' +
        button('group', '组合', '1') +
        button('group', '解组') +
        ['alignX', 'alignY', 'spaceX', 'spaceY']
          .map((v, i) => button('align', ['对齐 X', '对齐 Y', '水平等距', '垂直等距'][i], v))
          .join('') +
        '</details></section>'
    );
  }
  const labels = {
    x: '中心 X',
    y: '中心 Y',
    w: '宽度',
    h: '高度',
    angle: '旋转 °',
    alpha: '透明度 %',
    radius: '圆角',
    font: '字号',
    hitW: '触控宽度',
    hitH: '触控高度',
    dx: '触控偏移 X',
    dy: '触控偏移 Y'
  };
  function style() {
    const c = K.ctx,
      n = owner(c, ui.key),
      device = T.screen(c),
      a = T.project(n, device, T.scope(c) === 'base');
    if (U.project(c.layout, n).locked) return K.toast('请先解锁');
    const fields = Object.entries(labels).filter(
      ([k]) => !n.hud || !['hitW', 'hitH', 'dx', 'dy'].includes(k)
    );
    const f = K.form(
      '位置、样式与触控范围 · ' + U.range[T.scope(c)],
      choice('type', '类型', [...new Set([n.type, ...(n.hud ? T.hudTypes : types)])], n.type) +
        field('label', '显示名称', a.label) +
        '<div class="form-grid">' +
        fields
          .map(([k, t]) =>
            number(
              k,
              t,
              Math.round(a[k] * 100) / 100,
              ['x', 'y', 'angle', 'dx', 'dy'].includes(k) ? -10000 : ['alpha', 'radius'].includes(k) ? 0 : 1
            )
          )
          .join('') +
        `<label>填色<input type="color" name="color" value="${a.color || '#64748b'}"></label><label>描边<input type="color" name="line" value="${a.line}"></label></div>
      <label><input type="checkbox" name="inherit" ${a.color ? '' : 'checked'}> 沿用映射配色</label>
      <label><input type="checkbox" name="noText" ${a.noText ? 'checked' : ''}> 隐藏名称</label>
      <label><input type="checkbox" name="ratio" ${a.ratio ? 'checked' : ''}> 保持宽高比</label>` +
        field('points', '自定义形状顶点（相对中心，以 80 为基准）', n.points) +
        (T.extraFields?.(c, a) || ''),
      (d) => {
        if (d.type === '自定义形状' && !/^(?:-?[\d.]+,-?[\d.]+\s*){3,}$/.test(d.points))
          return '请至少填写三个坐标点';
        if (
          T.wheel(n) &&
          !T.wheel({ type: d.type }) &&
          c.scheme.bindings.some((b) =>
            K.variants(b).some((v) => v.keys.some((k) => k.startsWith(n.id + '/')))
          )
        )
          return '请先解除轮盘分区绑定';
        if (d.type !== n.type && !T.allowType?.(c, n, d.type) && !confirm('切换类型将保留兼容绑定，继续吗？'))
          return '未修改';
        const attrs = Object.fromEntries(fields.map(([k]) => [k, +d[k]]));
        if (d.ratio) {
          if (sizeDriver === 'h') attrs.w = (attrs.h * a.w) / a.h;
          else attrs.h = (attrs.w * a.h) / a.w;
        }
        const patch = {};
        for (const [key, value] of Object.entries(attrs)) {
          if (value !== Math.round(a[key] * 100) / 100) patch[key] = value;
        }
        const style = { label: d.label, noText: !!d.noText, ratio: !!d.ratio, color: d.inherit ? '' : d.color, line: d.line };
        if (n.hud) style.sample = d.sample;
        for (const [key, value] of Object.entries(style))
          if (value !== (a[key] ?? (typeof value === 'boolean' ? false : ''))) patch[key] = value;
        if (T.scope(c) !== 'base' && (n.type !== d.type || (n.points || '') !== d.points))
          return '控件类型和形状顶点由通用布局管理';
        if (T.scope(c) !== 'base' && T.blocked(c, [n], Object.keys(patch))) return '请切换布局编辑范围后再调整';
        update(() => {
          if (T.scope(c) === 'base') Object.assign(n, { type: d.type, points: d.points });
          T.store(n, patch, device, c);
        });
      }
    );
    let sizeDriver = 'w';
    const syncSize = () => {
      if (!f.elements.ratio.checked) return;
      const value = f.elements[sizeDriver].valueAsNumber;
      if (!(value > 0)) return;
      const other = sizeDriver === 'w' ? 'h' : 'w';
      f.elements[other].value = Number(((value * a[other]) / a[sizeDriver]).toFixed(4));
    };
    for (const key of ['w', 'h']) {
      f.elements[key].oninput = () => {
        sizeDriver = key;
        syncSize();
      };
    }
    f.elements.ratio.onchange = syncSize;
    for (const [k] of fields) f.elements[k].required = true;
    f.elements.alpha.max = 100;
    f.elements.color.oninput = () => {
      f.elements.inherit.checked = false;
    };
  }
  function deleteNode() {
    const c = K.ctx,
      n = owner(c, ui.key);
    if (U.project(c.layout, n).locked) return K.toast('请先解锁');
    const ids = T.keys(n);
    const affected = n.hud ? [] : c.scheme.bindings.filter(
      (b) => b.platform === 'touch' && K.variants(b).some((v) => v.keys.some((k) => ids.includes(k)))
    );
    if (!confirm('删除此控件及 ' + affected.length + ' 条关联映射和覆盖？')) return;
    update(() => {
      U.remove(c.layout, n);
      c.scheme.bindings = c.scheme.bindings.filter((b) => !affected.includes(b));
      ui.key = '';
      ui.multi = [];
    });
  }
  K.changes.addNode = (type) => {
    if (type) add(type);
  };
  K.changes.node = (id) => {
    ui.multi = [id];
    K.show('touch', ui.selected, id);
  };
  Object.assign(K.actions, {
    style,
    deleteNode,
    align,
    hits() {
      ui.hit = !ui.hit;
      redraw();
    },
    snap() {
      ui.snap = !ui.snap;
      redraw();
    },
    ratio() {
      const n = owner(K.ctx, ui.key);
      const c = K.ctx;
      if (n && !U.project(c.layout, n).locked && !T.blocked(c, [n], ['ratio']))
        update(() => T.store(n, { ratio: !U.project(c.layout, n).ratio }, T.screen(c), c));
    },
    toggleNode(k) {
      const n = owner(K.ctx, ui.key);
      const c = K.ctx;
      if (T.blocked(c, [n], [k])) return;
      update(() => T.store(n, { [k]: !U.project(c.layout, n)[k] }, T.screen(c), c));
    },
    group(on) {
      const group = on ? uid() : '';
      update((c) => selected(c).forEach((n) => (n.group = group)));
    },
    order(dir) {
      update((c) => {
        U.reorder(c.layout, owner(c, ui.key), Number(dir), T.scope(c));
      });
    }
  });
  const stage = K.$('#device-viewport');
  stage.addEventListener('drop', (e) => {
    const svg = e.target.closest('[data-screen]');
    const id = e.dataTransfer.getData('application/x-kapsule');
    const role = K.role(K.ctx.state, K.ctx.item(id));
    if (!role || !svg || e.target.closest('[data-key]')) return;
    e.preventDefault();
    e.stopPropagation();
    add(role === 'action' ? '圆形' : '方形', coords(svg, e), id);
  });
  K.panels.push(toolbar);
  Object.assign(T, { coords, owner, viewId, name, create, add, draw, node, shape, selected });
})();
