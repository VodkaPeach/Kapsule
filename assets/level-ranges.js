'use strict';
window.LD.readerModule(() => {
  const L = window.LD;
  function rangePath(shape, c) {
    const outline = L.path(shape.points.map(c.screen), true);
    return new Path2D(outline + (shape.inner ? L.path(shape.inner.map(c.screen), true) : ''));
  }
  function paintRanges(g, c, world, objects, mode = 'actual', mask = null) {
    if (mode === 'off') return;
    for (const o of objects) {
      if (!L.placed(o)) continue;
      for (const r of o.ranges || []) {
        if (r.disabled || (mask && !mask(r, o))) continue;
        const info = L.rangeGeometry(o, r);
        if (!L.intersects(c.view, L.around(info.center, info.radius))) continue;
        const path = rangePath(info, c),
          color = r.color || o.color;
        g.save();
        g.lineWidth = 1.35;
        g.strokeStyle = g.fillStyle = color;
        if (mode !== 'actual') {
          g.setLineDash([5, 4]);
          g.globalAlpha = 0.9;
          g.stroke(path);
          g.setLineDash([]);
          if (mode === 'ideal') {
            g.globalAlpha = r.opacity ?? 0.18;
            g.fill(path, 'evenodd');
          }
        }
        if (mode !== 'ideal') {
          const vis = L.visibility(
            world,
            info.center,
            info.radius,
            r.block,
            o.id,
            info.radius * c.z < 80 ? 48 : 96
          );
          if (vis?.length === 0) {
            g.restore();
            continue;
          }
          if (vis) {
            g.save();
            g.clip(path, 'evenodd');
            const cut = new Path2D(L.path(vis.map(c.screen), true));
            g.globalAlpha = 0.84;
            g.stroke(cut);
            g.restore();
            g.clip(cut);
          }
          g.globalAlpha = r.opacity ?? 0.18;
          g.fill(path, 'evenodd');
          g.globalAlpha = 0.8;
          g.stroke(path);
        }
        g.restore();
      }
    }
  }
  Object.assign(L, { rangePath, paintRanges });
});

(() => {
  const L = window.LD,
    { esc } = K;
  const { btn, ib, select, field, row, note, section, primary, form, bind, dialog, check, hook } = L;
  const rangeViews = { off: '隐藏范围', actual: '有效范围', ideal: '理论范围', both: '理论 + 有效' };
  const scopeViews = { selected: '选中对象', all: '本层叠加' };
  const pairsText = (ps) => (ps || []).map((p) => p.join(', ')).join('\n');
  const textarea = (key, label, value, extra = '') =>
    `<label class="ld-field ld-wide"><span>${esc(label)}</span><textarea name="${key}" aria-label="${esc(label)}" ${extra}>${esc(value || '')}</textarea></label>`;
  const positions = (str) =>
    str
      .trim()
      .split(/[;\n；]+/)
      .filter((s) => s.trim())
      .map((s) =>
        s
          .trim()
          .split(/[,，\s]+/)
          .map(Number)
      );
  const number = (key, label, v, extra = '') => field(key, label, v, 'number', extra);
  const numberKeys = (v, keys) => {
    for (const k of keys.split(' '))
      if (k in v) {
        if (v[k] === '') delete v[k];
        else v[k] = Number(v[k]);
      }
    return v;
  };
  const { rangePath, paintRanges } = L;
  function editRange(current, title, apply) {
    const a = current || {
      id: L.id(),
      name: '警戒视野',
      purpose: '视觉',
      shape: 'sector',
      follow: true,
      color: '#d15b2e',
      opacity: 0.22,
      block: 'sight'
    };
    const content =
      row(field('name', '名称', a.name, 'text', 'required'), field('purpose', '用途', a.purpose || '')) +
      row(
        select('shape', '形状', Object.entries(L.rangeShapes), a.shape),
        select('block', '遮挡规则', Object.entries(L.rangeBlocks), a.block || 'none')
      ) +
      '<div class="ld-range-shape"></div>' +
      row(
        number('dx', '相对 X', a.dx || 0, 'required'),
        number('dy', '相对 Y', a.dy || 0, 'required'),
        number('angle', '偏转 °', a.angle || 0, 'required')
      ) +
      row(
        field('color', '颜色', a.color || '#d15b2e', 'color'),
        number('opacity', '不透明度 %', L.round((a.opacity ?? 0.2) * 100, 3), 'min="0" max="100" required'),
        check('follow', '跟随朝向', a.follow !== false)
      ) +
      note('直线可达按玩家移动阻挡判断。忽略障碍适合听觉等范围。');
    const f = form(
      title,
      content,
      (v, cmd) => {
        if (cmd === 'delete') return apply(null);
        numberKeys(v, 'dx dy angle opacity arc radius inner w h');
        v.name = v.name.trim();
        v.opacity /= 100;
        v.follow = !!v.follow;
        v.id = a.id;
        if (v.points !== undefined) v.points = positions(v.points);
        try {
          L.checkRange(v);
        } catch (err) {
          return err.message;
        }
        return apply(v);
      },
      current
        ? [
            ['save', '保存'],
            ['delete', '移除范围']
          ]
        : [['add', '添加范围']]
    );
    const shape = f.elements.shape;
    function render() {
      const kind = shape.value,
        strict = 'min="0.0001" required';
      f.querySelector('.ld-range-shape').innerHTML =
        kind === 'polygon'
          ? textarea(
              'points',
              '相对顶点 · 每行一组 X, Y',
              pairsText(
                a.points || [
                  [-2, -2],
                  [3, -1],
                  [2, 2],
                  [-2, 2]
                ]
              ),
              'required'
            )
          : ['rect', 'capsule'].includes(kind)
            ? row(number('w', '宽', a.w || 8, strict), number('h', '高', a.h || 4, strict))
            : row(
                number('radius', kind === 'ring' ? '外半径' : '半径', a.radius || 10, strict),
                kind === 'ring'
                  ? number('inner', '内半径', a.inner ?? 3, 'min="0" required')
                  : kind === 'sector'
                    ? number('arc', '张角 °', a.arc || 90, strict + ' max="360"')
                    : ''
              );
    }
    shape.onchange = render;
    render();
  }
  function install(e) {
    const { ui, actions, changes } = e;
    const current = () => e.picked(true)[0];
    const item = () => (current()?.kind === 'instance' ? e.sc.items.get(current().capsuleId) : null);
    const list = () => L.rangeList(current(), item());
    const change = (o, key, value) => {
      const next = (o.ranges || []).filter((a) => a.id !== key);
      if (value) next.push(value);
      if (next.length) o.ranges = next;
      else delete o.ranges;
    };
    const options = () =>
      row(
        select('rangeView', '显示范围', Object.entries(rangeViews), ui.rangeView || 'both'),
        select('rangeScope', '对象', Object.entries(scopeViews), ui.rangeScope || 'selected')
      );
    function shared(item, key, v, finish) {
      const appearance = { ...item.appearance };
      change(appearance, key, v);
      return e.confirmShared(item, { appearance }, '更新「' + item.title + '」的默认作用范围？', finish);
    }
    function defaults(id) {
      const i = e.sc.items.get(id);
      const root = dialog('默认作用范围 · ' + i.title, ''),
        body = root.querySelector('.ld-content');
      const render = () => {
        const ranges = i.appearance?.ranges || [];
        body.innerHTML =
          row(primary('add', '添加范围', 'add'), note('修改前会列出受影响的关卡实例。')) +
          ranges
            .map((a) =>
              row(
                btn('edit', a.name, 'eye', a.id, 'ld-wide-btn'),
                note(L.rangeShapes[a.shape] + ' · ' + L.rangeBlocks[a.block || 'none'])
              )
            )
            .join('');
      };
      const open = (key) =>
        editRange(
          i.appearance?.ranges?.find((a) => a.id === key),
          '胶囊默认范围',
          (v) => {
            if (!shared(i, key, v)) return '尚未更改';
            render();
          }
        );
      bind(body, { edit: open, add: () => open('') }, {});
      render();
    }
    function local(key) {
      const o = current(),
        inherited = item()?.appearance?.ranges?.find((a) => a.id === key);
      const range = list().find((a) => a.id === key);
      editRange(range, (range ? '编辑' : '添加') + '范围 · 仅本次放置', (v) => {
        const next = v || (inherited ? { id: key, disabled: true } : null);
        if (v && ui.rangeView === 'off') ui.rangeView = 'both';
        e.edit(() => change(o, key, next), v ? '已更新所选对象的范围' : '已从本次放置移除');
      });
    }
    Object.assign(actions, {
      rangeDefaults: defaults,
      editRange: local,
      inheritRange: (key) => e.edit(() => change(current(), key, null), '已恢复胶囊默认范围'),
      adoptRange: (key) => {
        const r = list().find((a) => a.id === key),
          o = current();
        shared(item(), key, structuredClone(r), () => change(o, key, null));
      },
      copyRanges: () => {
        ui.rangeCopy = structuredClone(list());
        e.render();
        e.toast('已复制作用范围');
      },
      pasteRanges: () => {
        const o = current(),
          next = structuredClone(ui.rangeCopy);
        if (list().length && !confirm('用已复制的范围替换本次放置的 ' + list().length + ' 个范围？')) return;
        for (const a of item()?.appearance?.ranges || [])
          if (!next.some((r) => r.id === a.id)) next.push({ id: a.id, disabled: true });
        e.edit(() => {
          o.ranges = next;
        }, '已粘贴为局部范围');
      },
      restoreRanges: () =>
        e.edit(() => {
          delete current().ranges;
        }, '已恢复默认范围')
    });
    for (const k of ['rangeView', 'rangeScope'])
      changes[k] = (v) => {
        ui[k] = v;
        e.render();
      };
    hook(
      e,
      'extraParts',
      (o) => {
        if (!['instance', 'area', 'room', 'pin', 'rect', 'ellipse', 'polygon'].includes(o.kind)) return '';
        const raw = e.sc.raw.get(o.id),
          i = item(),
          local = L.byId(raw.ranges || []);
        const a = o.ranges || [],
          base = L.byId(i?.appearance?.ranges || []);
        const content = a
          .map((r) => {
            const own = local.has(r.id);
            return (
              '<div class="ld-range-row">' +
              row(
                btn('editRange', r.name, 'eye', r.id, 'ld-truncate'),
                note(own ? '局部' : '继承'),
                own ? ib('inheritRange', 'reset', base.has(r.id) ? '恢复继承' : '移除局部范围', r.id) : ''
              ) +
              row(
                note(
                  [
                    L.rangeShapes[r.shape],
                    r.radius ? L.fmt(r.radius) + ' ' + e.sc.level.unit : '',
                    L.rangeBlocks[r.block || 'none']
                  ]
                    .filter(Boolean)
                    .join(' · ')
                ),
                own && i ? btn('adoptRange', '设为默认', 'link', r.id) : ''
              ) +
              '</div>'
            );
          })
          .join('');
        const disabled = [...local.values()]
          .filter((r) => r.disabled && base.has(r.id))
          .map((r) => btn('inheritRange', '恢复 ' + base.get(r.id).name, 'reset', r.id))
          .join('');
        return section(
          '作用范围',
          content +
            disabled +
            row(
              btn('editRange', '添加范围', 'add'),
              a.length ? ib('copyRanges', 'copy', '复制范围') : '',
              ui.rangeCopy ? ib('pasteRanges', 'copy', '粘贴范围') : '',
              local.size ? ib('restoreRanges', 'reset', '全部恢复默认') : ''
            ) +
            (i ? btn('rangeDefaults', '胶囊默认范围', 'capsule', i.id) : '') +
            (a.length ? options() : ''),
          !!a.length,
          String(a.length)
        );
      },
      'html'
    );
    hook(e, 'afterSync', () => {
      const sc = e.sc;
      e.dynamic = { sc, ranges: sc.visible.filter((o) => o.ranges?.length), world: null };
    });
    e.world = () => (e.dynamic.world ??= L.space(e.sc));
    e.rangeControls = options;
    hook(e, 'paintExtra', (g, c, opt) => {
      if (!e.sc.level || opt.readOnly || ui.rangeView === 'off') return;
      const rows = ui.rangeScope === 'all' ? e.dynamic.ranges : e.picked().filter((o) => o.ranges?.length);
      if (!rows.length) return;
      paintRanges(
        g,
        c,
        e.world(),
        rows.filter((o) => !ui.solo || o.layerId === ui.solo),
        ui.rangeView || 'both'
      );
    });
    L.components.ranges = ['作用范围', (o) => !!o.ranges?.length];
    L.hasOverrides = (o) => !!o.ranges?.length;
    hook(L, 'checkReplacement', (o, next, src, dest, loss) => {
      const srcRanges = L.rangeList(o, src),
        nextRanges = L.byId(L.rangeList(next, dest));
      for (const a of srcRanges) if (!nextRanges.has(a.id)) loss.push('继承范围 · ' + a.name);
    });
  }
  Object.assign(L, {
    textarea,
    positions,
    pairsText,
    number,
    numberKeys,
    rangeViews,
    scopeViews
  });
  L.modules.push(install);
})();
