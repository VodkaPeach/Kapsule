'use strict';
(() => {
  const { ui, esc, uid, button, select, choice, number, field, update, redraw, rect, circle, text } = K;
  const types = ['圆形', '方形', '矩形', '自定义形状', '开关', '滑条'];
  const screen = { w: 975, h: 450, id: '19.5:9' };
  const nodes = (c) => c.scheme.nodes || [];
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
      (c.scheme.nodes ??= []).push(n);
      if (type === '双摇杆') {
        n.x = w * 0.2;
        n.group = uid();
        c.scheme.nodes.push({ ...n, id: uid(), x: w * 0.8 });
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
  const inputs = K.inputs,
    label = K.label;
  K.inputs = (c, p) =>
    p === 'touch'
      ? nodes(c)
          .filter((n) => !n.hud)
          .flatMap(T.keys)
      : inputs(c, p);
  const owner = (c, key) => nodes(c).find((n) => T.keys(n).includes(key));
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
    const mapped = c.rows.filter((r) => r.platform === 'touch' && r.keys.includes(n.id));
    const active = c.settings.editing && (n.id === c.settings.key || c.settings.multi?.includes(n.id));
    const ink = n.color || (mapped.length ? K.color(c, mapped[0].targets[0]) : '#64748b');
    const title = n.label || (mapped.length ? K.describe(c, mapped[0]) : n.type);
    const limit = Math.max(1, Math.floor(n.w / n.font));
    const key = n.hud ? '' : ' data-key="' + esc(n.id) + '"';
    const mark =
      n.type === '开关'
        ? circle(n.w / 2 - n.h / 2, 0, n.h * 0.33)
        : n.type === '滑条'
          ? rect(-n.w * 0.4, 7, n.w * 0.6, 5)
          : '';
    return `<g data-node="${esc(n.id)}" transform="translate(${n.x} ${n.y}) rotate(${n.angle})">
      <g${key} opacity="${n.alpha / 100}" style="--binding:${ink}">
        <g fill="${ink}" stroke="${n.line}" stroke-width="2">${shape(n)}${mark}</g>
        ${T.parts(c, n)}
        ${n.noText ? '' : `<text style="fill:white;font-size:${n.font}px" y="0">${esc(title.length > limit ? title.slice(0, limit) + '…' : title)}</text>`}
      </g>
      ${c.settings.hit && !n.hud ? `<g pointer-events="none" transform="translate(${n.dx} ${n.dy})" fill="#22c55e22" stroke="#16a34a" stroke-dasharray="6 3">${shape(n, true)}</g>` : ''}
      ${
        active
          ? `<g class="selection" fill="none" stroke="#2563eb">${rect(-n.w / 2, -n.h / 2, n.w, n.h, 0)}
        ${n.locked ? '' : [-1, 1].flatMap((x) => [-1, 1].map((y) => `<rect data-resize="1" fill="white" width="12" height="12" x="${(x * n.w) / 2 - 6}" y="${(y * n.h) / 2 - 6}"/>`)).join('')}</g>`
          : ''
      }
    </g>`;
  }
  function draw(c, device = T.screen(c)) {
    const { w, h } = device;
    const all = nodes(c).map((n) => T.project(n, device));
    return `<svg xmlns="http://www.w3.org/2000/svg" data-screen="1" viewBox="-6 -6 ${w + 12} ${h + 12}">
      ${rect(0, 0, w, h, device.round ?? 34, 'shell')}${T.background(c, device)}
      ${T.guides(c, device)}${all.map((n) => node(c, n)).join('')}${T.overlay(c, all, device)}
      ${!all.length && c.settings.editing ? text(w / 2, h / 2, '拖入动作或道具，或添加控件', 20) : ''}
      </svg>`;
  }
  K.devices.touch = draw;
  function selected(c) {
    const n = owner(c, ui.key);
    const ids = ui.multi?.includes(n?.id) ? ui.multi : [n?.id];
    return nodes(c).filter((x) => ids.includes(x.id) || (n?.group && x.group === n.group));
  }
  function align(mode) {
    const c = K.ctx,
      device = T.screen(c);
    const list = selected(c).filter((n) => !n.locked);
    if (list.length < 2) return K.toast('请按 Shift 多选未锁定控件');
    const axis = mode.endsWith('X') ? 'x' : 'y';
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
    button('snap', ui.snap ? '吸附开' : '吸附关');
  function toolbar(c) {
    if (ui.view !== 'touch') return;
    K.$('#map-bar').insertAdjacentHTML('beforeend', controls(c));
    const n = owner(c, ui.key);
    const d = K.$('#resource-detail');
    const choices = nodes(c).map((x, i) => [x.id, (x.hidden ? '隐藏 · ' : '') + name(x, i)]);
    d.insertAdjacentHTML('afterbegin', select('node', [['', '选择控件…'], ...choices], n?.id, '图层'));
    if (!n) return;
    const group = selected(c);
    d.insertAdjacentHTML(
      'afterbegin',
      '<section class="node-tools"><h3>' +
        esc(name(n, nodes(c).indexOf(n))) +
        ' · 选中 ' +
        group.length +
        '</h3>' +
        button('style', '位置与样式') +
        button('toggleNode', n.locked ? '解锁' : '锁定', 'locked') +
        button('toggleNode', n.hidden ? '显示' : '隐藏', 'hidden') +
        button('order', '上移', '1') +
        button('order', '下移', '-1') +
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
      a = T.project(n, device);
    if (n.locked) return K.toast('请先解锁');
    const fields = Object.entries(labels).filter(
      ([k]) => !n.hud || !['hitW', 'hitH', 'dx', 'dy'].includes(k)
    );
    const f = K.form(
      '位置、样式与触控范围',
      choice('type', '类型', n.hud ? T.hudTypes : types, n.type) +
        field('label', '显示名称', n.label) +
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
        `<label>填色<input type="color" name="color" value="${n.color || '#64748b'}"></label><label>描边<input type="color" name="line" value="${n.line}"></label></div>
      <label><input type="checkbox" name="inherit" ${n.color ? '' : 'checked'}> 沿用映射配色</label>
      <label><input type="checkbox" name="noText" ${n.noText ? 'checked' : ''}> 隐藏名称</label>
      <label><input type="checkbox" name="ratio" ${n.ratio ? 'checked' : ''}> 保持宽高比</label>` +
        field('points', '自定义形状顶点（相对中心，以 80 为基准）', n.points) +
        (T.extraFields?.(c, n) || ''),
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
        if (d.ratio) attrs.h = (attrs.w * a.h) / a.w;
        update(() => {
          Object.assign(n, {
            type: d.type,
            label: d.label,
            noText: !!d.noText,
            ratio: !!d.ratio,
            color: d.inherit ? '' : d.color,
            line: d.line,
            points: d.points
          });
          T.store(n, attrs, device, c);
          T.afterStyle?.(c, n, d);
        });
      }
    );
    for (const [k] of fields) f.elements[k].required = true;
    f.elements.alpha.max = 100;
    f.elements.color.oninput = () => {
      f.elements.inherit.checked = false;
    };
  }
  function deleteNode() {
    const c = K.ctx,
      n = owner(c, ui.key);
    if (n.locked) return K.toast('请先解锁');
    const ids = T.keys(n);
    const affected = c.scheme.bindings.filter(
      (b) => b.platform === 'touch' && K.variants(b).some((v) => v.keys.some((k) => ids.includes(k)))
    );
    if (!confirm('删除此控件及 ' + affected.length + ' 条关联映射和覆盖？')) return;
    update(() => {
      c.scheme.nodes = nodes(c).filter((x) => x !== n);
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
    toggleNode(k) {
      const n = owner(K.ctx, ui.key);
      update(() => {
        n[k] = !n[k];
      });
    },
    group(on) {
      const group = on ? uid() : '';
      update((c) => selected(c).forEach((n) => (n.group = group)));
    },
    order(dir) {
      update((c) => {
        const list = nodes(c),
          i = list.indexOf(owner(c, ui.key));
        list.splice(clamp(i + Number(dir), list.length - 1), 0, ...list.splice(i, 1));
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
  let dragged = false;
  K.touchClick = (e) => {
    const el = e.target.closest('[data-node]');
    if (dragged) {
      dragged = false;
      return true;
    }
    if (!el) return false;
    const id = el.dataset.node;
    if (e.shiftKey) {
      const list = new Set(ui.multi || []);
      if (list.has(id)) list.delete(id);
      else list.add(id);
      ui.multi = [...list];
      ui.key = ui.multi.at(-1) || '';
      redraw();
      return true;
    }
    ui.multi = [id];
    if (!e.target.closest('[data-key]')) {
      K.show('touch', null, id);
      return true;
    }
    return false;
  };
  stage.addEventListener('pointerdown', (e) => {
    dragged = false;
    const el = e.target.closest('[data-node]');
    if (e.button !== 0 || !el || ui.view !== 'touch' || e.shiftKey) return;
    const c = K.ctx,
      device = T.screen(c),
      n = owner(c, el.dataset.node);
    if (n.locked) {
      el.setPointerCapture(e.pointerId);
      return;
    }
    const svg = el.ownerSVGElement,
      start = coords(svg, e),
      a = T.project(n, device);
    const resize = e.target.dataset.resize;
    const moving = nodes(c).filter(
      (v) =>
        !v.locked &&
        (n === v || (n.group && v.group === n.group) || (ui.multi?.includes(n.id) && ui.multi.includes(v.id)))
    );
    const entries = moving.map((v) => [
      v,
      T.project(v, device),
      Array.from(svg.querySelectorAll('[data-node]')).find((g) => g.dataset.node === v.id)
    ]);
    const snap = (x, k, max) => {
      if (!ui.snap) return Math.round(x);
      const stops = [
        max / 2,
        ...nodes(c)
          .filter((v) => !moving.includes(v))
          .map((v) => T.project(v, device)[k])
      ];
      return stops.find((v) => Math.abs(v - x) < 6) ?? Math.round(x / 10) * 10;
    };
    let dx, dy, w, h;
    el.setPointerCapture(e.pointerId);
    el.onpointermove = (ev) => {
      const pt = coords(svg, ev);
      if (Math.hypot(pt.x - start.x, pt.y - start.y) < 2 && !dragged) return;
      dragged = true;
      dx = snap(a.x + pt.x - start.x, 'x', device.w) - a.x;
      dy = snap(a.y + pt.y - start.y, 'y', device.h) - a.y;
      const theta = (a.angle * Math.PI) / 180;
      w = Math.max(
        8,
        Math.round(Math.abs((pt.x - a.x) * Math.cos(theta) + (pt.y - a.y) * Math.sin(theta)) * 2)
      );
      h = a.ratio
        ? (w * a.h) / a.w
        : Math.max(
            8,
            Math.round(Math.abs((pt.y - a.y) * Math.cos(theta) - (pt.x - a.x) * Math.sin(theta)) * 2)
          );
      for (const [v, b, g] of entries)
        if (g) {
          if (!resize) g.setAttribute('transform', `translate(${b.x + dx} ${b.y + dy}) rotate(${b.angle})`);
          else if (v === n)
            g.setAttribute(
              'transform',
              `translate(${b.x} ${b.y}) rotate(${b.angle}) scale(${w / b.w} ${h / b.h})`
            );
        }
    };
    el.onpointercancel = () => {
      dragged = false;
      redraw();
    };
    el.onpointerup = () => {
      el.onpointermove = null;
      if (!dragged) return;
      ui.key = n.id;
      update(() => {
        if (resize) T.store(n, { w, h }, device, c);
        else for (const [v, b] of entries) T.store(v, { x: b.x + dx, y: b.y + dy }, device, c);
      });
    };
  });
  K.panels.push(toolbar);
  Object.assign(T, { coords, owner, name, create, add, draw, shape, selected });
})();
