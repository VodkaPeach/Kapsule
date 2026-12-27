'use strict';
(() => {
  const { ui, esc, touch: T, button, choice, number, select, field, update, rect, circle, text, uid } = K;
  const { wheel, gesture, parts, point, path, stages, zones, kinds } = window.UID.readerModule(() => {
    const { esc, touch: T, rect } = K;
    const wheels = ['方向轮盘', '技能轮盘', '放射菜单', '扇形组', '道具栏', '技能栏'];
    const sticks = ['固定摇杆', '浮动摇杆', '双摇杆', '方向键'];
    const gestures = ['透明点击', '滑动区', '拖拽区', '多指手势', '全屏手势'];
    T.types.push(...sticks, ...wheels, '动态交互按钮', ...gestures);
    const zones = ['控件内', '全屏', '左半屏', '右半屏', '矩形', '圆形', '多边形', '排除其他控件'];
    const stages = ['按下', '拖动', '瞄准', '取消', '释放'];
    const kinds = [
      '单击',
      '双击',
      '长按',
      '定向滑动',
      '自由滑动',
      '拖动',
      '松开',
      '双指缩放',
      '双指旋转',
      '双指点击',
      '自定义路径'
    ];
    const wheel = (n) => wheels.includes(n.type);
    const gesture = (n) => gestures.includes(n.type);
    const parts = (n) => Array.from({ length: n.sectors || 6 }, (_, i) => n.id + '/' + (i + 1));
    T.keys = (n) => [n.id, ...(wheel(n) ? parts(n) : [])];
    window.UID.controlKeys = T.keys;
    const point = (angle, r) => [Math.cos(angle) * r, Math.sin(angle) * r];
    const path = (points) => points.map((p) => p.join(',')).join(' ');
    function sector(n, i) {
      const bar = n.type.endsWith('栏');
      const count = n.sectors || 6;
      if (bar) {
        const w = n.w / count;
        return { x: -n.w / 2 + w * (i + 0.5), y: 0, shape: rect(-n.w / 2 + i * w, -n.h / 2, w - 2, n.h, 4) };
      }
      const fan = n.type === '扇形组';
      const angle = (fan ? Math.PI : 2 * Math.PI) / count;
      const a = i * angle - (fan ? Math.PI : Math.PI / 2);
      const rx = n.w / 2,
        ry = n.h / 2;
      const edge = (t) => [Math.cos(t) * rx, Math.sin(t) * ry];
      const [x, y] = edge(a + angle / 2);
      return {
        x: x * 0.68,
        y: y * 0.68,
        shape: `<path d="M0 0 L${edge(a)} A${rx} ${ry} 0 0 1 ${edge(a + angle)}Z"/>`
      };
    }
    T.customShape = (n, hit) => {
      if (hit) return;
      if (wheel(n)) return '<g fill="transparent" stroke="none">' + rect(-n.w / 2, -n.h / 2, n.w, n.h) + '</g>';
      if (gesture(n))
        return '<g fill-opacity=".12" stroke-dasharray="4 4">' + rect(-n.w / 2, -n.h / 2, n.w, n.h) + '</g>';
      if (n.type === '方向键')
        return `<path transform="scale(${n.w / 80} ${n.h / 80})" d="M-12 -40h24v28h28v24h-28v28h-24v-28h-28v-24h28Z"/>`;
      if (sticks.includes(n.type))
        return `<ellipse rx="${n.w / 2}" ry="${n.h / 2}"/><ellipse fill="#142a55" fill-opacity=".45" rx="${n.w * 0.27}" ry="${n.h * 0.27}"/>`;
    };
    T.parts = (c, n) => {
      if (!wheel(n)) return '';
      return parts(n)
        .map((k, i) => {
          const { x, y, shape } = sector(n, i);
          const r = c.rows.find((r) => r.keys.includes(k));
          const title = r ? K.describe(c, r) : String(i + 1);
          return `<g data-key="${esc(k)}" fill="${r ? K.color(c, r.targets[0]) : '#475569'}" stroke="#fff">${shape}
          <text x="${x}" y="${y}" style="fill:white;font-size:12px">${esc(title.slice(0, 4))}</text></g>`;
        })
        .join('');
    };
    Object.assign(T, { wheel, gesture });
    return { wheel, gesture, parts, point, path, stages, zones, kinds };
  });
  function zone(n, d, key, all) {
    const type = n[key] || (n.type === '全屏手势' ? '全屏' : '控件内');
    const [x, y, w, h] = n[key + 'Rect'] || [n.x - n.hitW / 2, n.y - n.hitH / 2, n.hitW, n.hitH];
    switch (type) {
      case '全屏':
        return rect(0, 0, d.w, d.h);
      case '左半屏':
        return rect(0, 0, d.w / 2, d.h);
      case '右半屏':
        return rect(d.w / 2, 0, d.w / 2, d.h);
      case '圆形':
        return circle(x + w / 2, y + h / 2, w / 2);
      case '多边形':
        return '<polygon points="' + esc(n[key + 'Points']) + '"/>';
      case '矩形':
        return rect(x, y, w, h);
      case '排除其他控件': {
        const mask = 'cut-' + key + '-' + esc(n.id) + '-' + d.w;
        const holes = all
          .filter((v) => !v.hidden && !v.hud && v.id !== n.id && !gesture(v))
          .map(
            (v) =>
              `<g transform="translate(${v.x} ${v.y}) rotate(${v.angle}) translate(${v.dx} ${v.dy})">${T.shape(v, true)}</g>`
          )
          .join('');
        return `<mask id="${mask}"><g fill="white">${rect(0, 0, d.w, d.h)}</g><g fill="black">${holes}</g></mask><g mask="url(#${mask})">${rect(0, 0, d.w, d.h)}</g>`;
      }
      default:
        return `<g transform="translate(${n.x} ${n.y}) rotate(${n.angle}) translate(${n.dx} ${n.dy})">${T.shape(n, true)}</g>`;
    }
  }
  T.overlay = (c, all, d) => {
    const s = c.settings;
    return all
      .filter((n) => !n.hidden && (s.hit || (s.editing && T.keys(n).includes(s.key))))
      .map((n) => {
        let out = '';
        if (gesture(n)) {
          out =
            '<g fill="#14b8a622" stroke="#14b8a6">' +
            zone(n, d, 'start', all) +
            '</g><g fill="#6366f115" stroke="#6366f1" stroke-dasharray="6 3">' +
            zone(n, d, 'end', all) +
            '</g>';
          const points = n.trace || [
            [n.x, n.y],
            [n.x + 60, n.y - 70]
          ];
          const [x, y] = points.at(-1),
            [a, b] = points.at(-2);
          out +=
            `<g fill="#0d9488" stroke="#0d9488"><polyline fill="none" stroke-width="4" points="${path(points)}"/>${circle(...points[0], 6)}
          <path transform="translate(${x} ${y}) rotate(${(Math.atan2(y - b, x - a) * 180) / Math.PI})" d="M5 0l-16 -8v16Z"/></g>` +
            text(x, y - 17, (n.kind || '滑动') + ' · ' + (n.fingers || 1) + ' 指');
        }
        if (wheel(n)) {
          const stage = s.phase || '按下';
          const [x, y] = point(((n.direction ?? -45) * Math.PI) / 180, n.distance || 96);
          out = `<g transform="translate(${n.x} ${n.y})" fill="none" stroke="#38bdf8">${circle(0, 0, n.distance || 96)}
          <g stroke="#ef4444">${circle(0, 0, n.cancel || 18)}</g>
          ${stage === '按下' || stage === '取消' ? '' : '<path stroke-width="4" d="M0 0L' + x + ' ' + y + '"/>' + circle(x, y, 7)}
          ${text(0, -n.h / 2 - 14, stage + ' · ' + (n.direction ?? -45) + '° / ' + (n.distance || 96))}</g>`;
        }
        return '<g pointer-events="none">' + out + '</g>';
      })
      .join('');
  };
  const parse = (s) =>
    s
      .trim()
      .split(/\s+/)
      .map((p) => p.split(',').map(Number));
  const valid = (pts) => pts.every((p) => p.length === 2 && p.every(Number.isFinite));
  K.actions.gesture = () => {
    const c = K.ctx,
      n = T.owner(c, ui.key);
    if (n.locked) return K.toast('请先解锁');
    if (wheel(n)) {
      const f = K.form(
        '轮盘分区与范围',
        number('sectors', '分区数量', n.sectors || 6, 2, 1) +
          number('distance', '瞄准距离', n.distance || 96) +
          number('direction', '方向 °', n.direction ?? -45, -360) +
          number('cancel', '取消区半径', n.cancel || 18),
        (d) => {
          const affected = parts(n).slice(+d.sectors);
          if (
            c.scheme.bindings.some((b) => K.variants(b).some((v) => v.keys.some((k) => affected.includes(k))))
          )
            return '请先解除被裁减扇区的绑定';
          update(() => {
            for (const k in d) n[k] = +d[k];
          });
        }
      );
      f.elements.sectors.max = 16;
      f.elements.sectors.required = true;
      return;
    }
    K.form(
      '手势区域与轨迹',
      choice('kind', '手势', kinds, n.kind) +
        number('fingers', '手指数', n.fingers || 1, 1, 1) +
        ['start', 'end']
          .map(
            (k, i) =>
              choice(
                k,
                i ? '后续移动区' : '起始区',
                zones,
                n[k] || (n.type === '全屏手势' ? '全屏' : '控件内')
              ) +
              field(
                k + 'Rect',
                '矩形或圆形范围 · X,Y,宽,高',
                (n[k + 'Rect'] || [10, 10, 200, 180]).join(',')
              ) +
              field(k + 'Points', '多边形坐标', n[k + 'Points'] || '10,10 210,10 110,150')
          )
          .join('') +
        field(
          'trace',
          '起点、途经点和终点',
          path(
            n.trace || [
              [n.x, n.y],
              [n.x + 60, n.y - 70]
            ]
          )
        ),
      (d) => {
        const data = { kind: d.kind, fingers: +d.fingers, trace: parse(d.trace) };
        if (!valid(data.trace) || data.trace.length < 2) return '至少填写两个有效坐标';
        for (const k of ['start', 'end']) {
          data[k] = d[k];
          data[k + 'Rect'] = d[k + 'Rect'].split(',').map(Number);
          data[k + 'Points'] = d[k + 'Points'];
          if (
            data[k + 'Rect'].length !== 4 ||
            !data[k + 'Rect'].every(Number.isFinite) ||
            data[k + 'Rect'].slice(2).some((v) => v <= 0)
          )
            return '范围格式错误';
          const pts = parse(d[k + 'Points']);
          if (pts.length < 3 || !valid(pts)) return '多边形至少需要三个点';
        }
        update(() => Object.assign(n, data));
      }
    );
  };
  K.actions.scatter = () => {
    const c = K.ctx,
      d = T.screen(c);
    K.form(
      '从胶囊批量布局',
      choice('pattern', '排列', ['行', '列', '网格', '环形', '扇形']) +
        '<label>选择多个胶囊<select name="items" multiple>' +
        K.options(c.items.map((i) => [i.id, c.title(i.id)])) +
        '</select></label>' +
        number('gap', '间距或半径', 95),
      (v, _, fd) => {
        const ids = fd.getAll('items'),
          cols = Math.ceil(Math.sqrt(ids.length));
        if (!ids.length) return '请选择胶囊';
        const group = uid();
        update(() =>
          ids.forEach((id, i) => {
            const gap = +v.gap,
              offset = (i - (ids.length - 1) / 2) * gap;
            let x = offset,
              y = 0;
            if (v.pattern === '列') {
              x = 0;
              y = offset;
            }
            if (v.pattern === '网格') {
              x = ((i % cols) - (cols - 1) / 2) * gap;
              y = (Math.floor(i / cols) - (Math.ceil(ids.length / cols) - 1) / 2) * gap;
            }
            if (v.pattern === '环形' || v.pattern === '扇形')
              [x, y] = point(
                v.pattern === '环形'
                  ? (Math.PI * 2 * i) / ids.length
                  : Math.PI + (Math.PI * i) / Math.max(1, ids.length - 1),
                gap
              );
            const n = T.create(
              K.role(c.state, c.item(id)) === 'action' ? '圆形' : '方形',
              x + d.w / 2,
              y + d.h / 2
            );
            n.ref = { ...d };
            n.group = group;
            window.UID.add(c.layout, n, T.scope(c));
            c.scheme.bindings.push({
              id: uid(),
              scene: c.scene,
              platform: 'touch',
              base: { keys: [n.id], targets: [id], trigger: '单击' },
              changes: {}
            });
          })
        );
      }
    );
  };
  K.changes.phase = (phase) => {
    ui.phase = phase;
    K.redraw();
  };
  K.changes.sector = (k) => {
    if (k) K.show('touch', ui.selected, k);
  };
  K.panels.push((c) => {
    if (ui.view !== 'touch') return;
    K.$('#map-bar').insertAdjacentHTML('beforeend', button('scatter', '批量布局'));
    const n = T.owner(c, ui.key);
    if (!n || (!wheel(n) && !gesture(n))) return;
    K.$('#resource-detail').insertAdjacentHTML(
      'afterbegin',
      button('gesture', wheel(n) ? '分区与范围' : '手势区域与轨迹') +
        (wheel(n)
          ? select(
              'sector',
              [[n.id, '整体'], ...parts(n).map((k, i) => [k, '扇区 ' + (i + 1)])],
              ui.key,
              '绑定部位'
            ) + select('phase', stages, ui.phase, '静态阶段')
          : '')
    );
  });
  Object.assign(T, { wheel, gesture, zone });
})();
