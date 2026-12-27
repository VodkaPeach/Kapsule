'use strict';
(() => {
  const L = window.LD,
    { esc, $ } = K;
  const {
    btn,
    ib,
    check,
    field,
    select,
    row,
    note,
    pairs,
    primary,
    section,
    divider,
    dismiss,
    form,
    request,
    bind,
    dialog,
    on
  } = L;
  const displays = [
    ['icon', '图标'],
    ['shape', '几何形状'],
    ['image', '自定义图片'],
    ['capsule', '胶囊原样']
  ];
  const shapes = [
    ['ellipse', '椭圆'],
    ['rect', '矩形'],
    ['capsule', '胶囊形'],
    ['diamond', '菱形']
  ];
  const labels = [
    ['auto', '随缩放'],
    ['always', '常显'],
    ['selected', '选中时'],
    ['never', '隐藏']
  ];
  const attrsFor = (o, item) => [
    ...(item?.attrs || []),
    ...Object.keys(o.attrs || {})
      .filter((k) => !item?.attrs.some((a) => a.key === k))
      .map((key) => ({ key, value: '', local: true }))
  ];
  const baseFields = [
    'w',
    'h',
    'angle',
    'shape',
    'glyph',
    'display',
    'label',
    'color',
    'footprint',
    'imageId',
    'use',
    'speed',
    ...Object.keys(L.roles)
  ];
  function validValue(a, v) {
    if (!a || !a.type || a.type === 'text') return true;
    if (['integer', 'decimal', 'quantity'].includes(a.type))
      return v.trim() !== '' && Number.isFinite(Number(v)) && (a.type !== 'integer' || Number.isInteger(+v));
    if (a.type === 'boolean') return ['true', 'false'].includes(v);
    if (a.type === 'enum') return a.options?.includes(v);
    if (a.type === 'range')
      return /^-?\d+(\.\d+)?\s*~\s*-?\d+(\.\d+)?$/.test(v) && +v.split('~')[0] <= +v.split('~')[1];
    return true;
  }
  function attrField(k, a, v, items) {
    const name = (a.key || '未命名属性') + (a.unit ? ' (' + a.unit + ')' : '');
    if (a.type === 'capsule') return select(k, name, [['', '无'], ...pairs(items)], v, a.key);
    if (a.type === 'boolean')
      return select(
        k,
        name,
        [
          ['true', '是'],
          ['false', '否']
        ],
        v,
        a.key
      );
    if (a.type === 'enum' && Array.isArray(a.options)) return select(k, name, a.options, v, a.key);
    return field(k, name, v, 'text', '', a.key);
  }
  function install(e) {
    const { actions, changes, ui, host } = e,
      right = $('#ld-right');
    const selected = () => e.picked(true)[0];
    const itemOf = (o) => e.sc.items.get(o?.capsuleId);
    function update(fn, message) {
      const objects = e.editable();
      if (!objects.length) return host.toast('请先解锁所选内容');
      e.edit(() => objects.forEach((o) => fn(o, e.sc.map.get(o.id))), message);
    }
    function newItem(o) {
      form(
        o ? '从绘图元素创建胶囊' : '新建胶囊',
        field('title', '胶囊名', o ? e.sc.name(o) : '', 'text', 'required') +
          select('group', '分组', [['', '未分组'], ...pairs(e.sc.s.groups)], '') +
          field('tags', '标签', ''),
        (v) => {
          if (!v.title.trim()) return '请填写胶囊名';
          const item = {
            id: L.id(),
            title: v.title.trim(),
            tags: window.KapsuleProjects.parseTags(v.tags),
            groupId: v.group || null,
            attrs: [],
            summary: '',
            notes: ''
          };
          e.edit(
            (d, s) => {
              s.items.push(item);
              if (o) o.capsuleId = item.id;
              ui.filter = '';
              ui.search = '';
              ui.tab = 'library';
            },
            o ? '已建立关联' : '已加入胶囊库'
          );
          if (!o && e.sc.level) actions.cap(item.id);
        },
        o ? '创建并关联' : '新建胶囊'
      );
    }
    function confirmShared(item, patch, source, after) {
      const next = { ...item, ...patch },
        s = e.sc.s;
      const { rows, names } = L.usage(s, item.id);
      const { values, style, global } = L.sharedFields(item, next);
      const affected = rows.filter(
        (o) =>
          global.length ||
          Object.keys(values).some((k) => !Object.hasOwn(o.attrs || {}, k)) ||
          Object.keys(style).some((k) => L.affects?.(o, k, item, next) ?? !Object.hasOwn(o, k))
      );
      const list = affected
        .map((o) => e.sc.name(o) + ' · ' + e.sc.d.floors.find((f) => f.id === o.floorId)?.name)
        .join('、');
      const message = [
        source,
        '「' +
          item.title +
          '」' +
          rows.length +
          ' 个关卡实例中，' +
          affected.length +
          ' 个会更新。其余保留局部覆盖。',
        names.length ? '涉及关卡 · ' + names.join('、') : '',
        list,
        patch.attrs
          ? '关系画布上的 ' +
            s.instances.filter((i) => i.capsuleId === item.id).length +
            ' 个画布实例也将沿用新属性。'
          : ''
      ]
        .filter(Boolean)
        .join('\n');
      if (!confirm(message)) return false;
      e.edit(() => {
        Object.assign(item, patch);
        after?.();
      }, '已更新胶囊默认值');
      return true;
    }
    function editDefaults(id) {
      const item = e.sc.items.get(id);
      const a = L.def(item, e.sc.groups.get(item.groupId)?.color);
      const text = item.attrs.map((attr, i) => attrField('v' + i, attr, attr.value, e.sc.s.items)).join('');
      const body =
        section('基础属性', text || note('在实例属性中可为胶囊添加基础属性。')) +
        section(
          '关卡表现',
          row(
            field('w', '宽', a.w, 'number', 'required min="0.0001"'),
            field('h', '高', a.h, 'number', 'required min="0.0001"')
          ) +
            row(
              field('angle', '朝向', a.angle, 'number', 'required'),
              field('color', '颜色', a.color, 'color')
            ) +
            row(
              select('display', '外观', displays, a.display),
              select('glyph', '图标', Object.entries(L.glyphs), a.glyph)
            ) +
            row(select('shape', '占地', shapes, a.shape), select('label', '名称', labels, a.label)) +
            check('footprint', '显示实际占地', a.footprint) +
            select('use', '空间用途', L.uses, a.use) +
            field('speed', '移动速度倍率', a.speed, 'number', 'min="0.0001" required') +
            row(...Object.entries(L.roles).map(([k, v]) => check(k, v, a[k])))
        );
      const f = form(
        '胶囊默认值 · ' + item.title,
        body,
        (data) => {
          const attrs = item.attrs.map((attr, i) => ({ ...attr, value: data['v' + i] }));
          const bad = attrs.find((a) => !validValue(a, a.value));
          if (bad) return '请检查「' + bad.key + '」的值';
          const appearance = { ...item.appearance };
          for (const k of baseFields) {
            if (k === 'imageId') continue;
            const value =
              typeof a[k] === 'boolean'
                ? f.elements[k].checked
                : typeof a[k] === 'number'
                  ? Number(data[k])
                  : data[k];
            if (a[k] !== value) appearance[k] = value;
          }
          const patch = {};
          if (JSON.stringify(item.attrs) !== JSON.stringify(attrs)) patch.attrs = attrs;
          if (JSON.stringify(item.appearance || {}) !== JSON.stringify(appearance))
            patch.appearance = appearance;
          if (!Object.keys(patch).length) return;
          if (!confirmShared(item, patch, '更新胶囊默认值？')) return '尚未更新';
        },
        '核对影响并更新'
      );
      for (const el of f.querySelectorAll('[data-bind][type=checkbox]')) el.name = el.dataset.bind;
    }
    function uses(id) {
      const sc = e.sc,
        item = sc.items.get(id),
        floors = new Set(sc.floors.map((f) => f.id));
      const rows = sc.d.objects.filter(
        (o) => o.capsuleId === id && o.kind === 'instance' && floors.has(o.floorId)
      );
      const d = dialog(
        item.title + ' · ' + rows.length + ' 个关卡实例',
        note('关系画布使用 ' + sc.s.instances.filter((n) => n.capsuleId === id).length + ' 次') +
          row(
            btn('source', '源胶囊', 'link'),
            btn('defaults', '编辑胶囊默认值', 'sliders'),
            btn('rangeDefaults', '默认作用范围', 'eye')
          ) +
          sc.floors
            .map((f) =>
              section(
                f.name,
                rows
                  .filter((o) => o.floorId === f.id)
                  .map((o) =>
                    btn(
                      'go',
                      sc.name(o) + (L.placed(o) ? ' · ' + L.fmt(o.x) + ', ' + L.fmt(o.y) : ' · 待布置'),
                      'pin',
                      o.id,
                      'ld-wide-btn'
                    )
                  )
                  .join('') || note('这一层还没有放置。')
              )
            )
            .join('')
      );
      bind(
        d,
        {
          go: (key) => {
            d.close();
            e.locate(key);
          },
          rangeDefaults: () => {
            d.close();
            actions.rangeDefaults(id);
          },
          defaults: () => {
            d.close();
            editDefaults(id);
          },
          source: () => {
            d.close();
            host.locate(id);
          }
        },
        {}
      );
    }
    function addAttr(shared) {
      const o = selected(),
        item = itemOf(o);
      const body =
        field('key', '属性名', '', 'text', 'required') +
        (shared
          ? select('type', '类型', Object.entries(L.attrTypes), 'text') +
            field('unit', '单位或枚举选项', '') +
            note('枚举选项用逗号分隔。布尔填 true 或 false，区间填 1~3，公式保留原文。')
          : '') +
        field('value', '值', '') +
        (shared ? select('ref', '引用胶囊', [['', '无'], ...pairs(e.sc.s.items)], '') : '');
      form(
        shared ? '添加胶囊基础属性' : '添加局部属性',
        body,
        (d) => {
          const key = d.key.trim();
          if (!L.safeId(key) || attrsFor(o, item).some((a) => a.key === key)) return '请使用未占用的属性名';
          if (!shared) {
            changes.attr(d.value, key);
            return;
          }
          const a = { key, type: d.type, value: d.type === 'capsule' ? d.ref : d.value };
          if (a.type === 'enum')
            a.options = d.unit
              .split(/[,，]/)
              .map((s) => s.trim())
              .filter(Boolean);
          if (a.type === 'quantity') a.unit = d.unit;
          if (!validValue(a, a.value)) return '属性值与类型不符';
          if (!confirmShared(item, { attrs: [...item.attrs, a] }, '添加基础属性「' + key + '」？'))
            return '尚未添加';
        },
        '添加属性'
      );
    }
    function inspector(o) {
      const sc = e.sc,
        r = sc.raw.get(o.id),
        item = itemOf(o),
        instance = o.kind === 'instance',
        locked = sc.locked(o),
        unit = sc.level.unit;
      const overridden = (k) => Object.hasOwn(r, k);
      const reset = (k, name) =>
        instance && baseFields.includes(k) && overridden(k)
          ? ib('inherit', 'reset', '恢复继承 · ' + name, k, 'ld-inherit')
          : '';
      const val = (k, hint, type = 'number', extra = '') =>
        row(field('prop', hint, o[k] ?? '', type, extra, k), reset(k, hint));
      const choice = (k, hint, list) => row(select('prop', hint, list, o[k] ?? '', k), reset(k, hint));
      const tick = (k, hint) => row(check('prop', hint, o[k], k), reset(k, hint));
      const positive = 'min="0.000001" required';
      const hasSize = instance && ['w', 'h', 'angle'].some(overridden);
      const title = instance
        ? row(
            L.symbol(o.glyph, o.color),
            btn('source', item.title, 'link', item.id, 'ld-truncate', '定位源胶囊'),
            btn('uses', '本关放置', 'list', item.id)
          ) + row(btn('behavior', window.SB.effective(sc.s, r).plan?.name || '配置行为', 'route', o.id, 'ld-truncate', '状态与行为 · 查看生效方案和实例覆盖'), btn('behaviorBeside', '并排查看', '', o.id, '', '在另一侧查看生效的行为方案'))
        : '';
      const props =
        '<div class="ld-alias">' +
        val('name', instance ? '实例别名' : o.kind === 'text' ? '文本' : '名称', 'text') +
        '</div>';
      const pos = section(
        '位置与占地',
        (!L.placed(o) ? primary('locate', '点选放置位置', 'pin', o.id) : row(val('x', 'X'), val('y', 'Y'))) +
          row(val('w', '宽', 'number', positive), val('h', '高', 'number', positive)) +
          row(
            val('angle', '朝向 °'),
            btn('rotate', '+90°'),
            ib('flip', 'left', '水平翻转', 'flipX'),
            ib('flip', 'up', '垂直翻转', 'flipY')
          ) +
          (o.kind === 'area' ? check('toggle', '仅调整区域边界', ui.edgeOnly, 'edgeOnly') : '') +
          (o.points
            ? row(
                btn('vertices', ui.vertices ? '结束顶点编辑' : '编辑顶点', 'polygon'),
                ui.vertices ? btn('addVertex', '加点', 'add') + btn('delVertex', '删点', 'minus') : ''
              )
            : ''),
        true,
        unit + (instance ? ' · ' + (hasSize ? '局部覆盖' : '继承') : '')
      );
      const attrs = attrsFor(r, instance ? item : null);
      const values = section(
        '属性与覆盖',
        attrs
          .map((a) => {
            const local = Object.hasOwn(r.attrs || {}, a.key);
            return row(
              attrField('attr', a, L.attrValue(r, a), sc.s.items),
              local
                ? ib(
                    'resetAttr',
                    a.local ? 'remove' : 'reset',
                    (a.local ? '移除局部属性' : '恢复继承') + ' · ' + a.key,
                    a.key,
                    'ld-inherit'
                  )
                : '<small>继承</small>'
            );
          })
          .join('') +
          row(btn('attr', '局部属性', 'add'), instance ? btn('sharedAttr', '基础属性', 'add') : '') +
          (instance ? btn('defaults', '编辑胶囊默认值', 'sliders', item.id) : ''),
        !!attrs.length || instance,
        attrs.some((a) => Object.hasOwn(r.attrs || {}, a.key)) ? '局部覆盖' : ''
      );
      const isImage = ['image', 'background'].includes(o.kind);
      const media =
        isImage || (instance && o.display === 'image')
          ? row(
              btn('replaceImage', o.imageId ? '替换图片' : '选择图片', 'tiles'),
              isImage ? btn('crop', '裁剪', 'region') : reset('imageId', '图片')
            ) +
            (o.kind === 'background'
              ? row(btn('calibrate', '两点校准', 'measure'), btn('lock', '锁定底图', 'lock'))
              : '') +
            (!sc.media.get(o.imageId)?.data ? note('未附图片，请重新选择文件。') : '')
          : '';
      const style = section(
        isImage ? '图片' : '外观与名称',
        (instance
          ? choice('display', '外观', displays) +
            (o.display === 'icon' ? choice('glyph', '图标', Object.entries(L.glyphs)) : '') +
            choice('shape', '占地形状', shapes) +
            tick('footprint', '显示实际占地')
          : '') +
          media +
          (!isImage
            ? choice('label', '名称', labels) +
              row(
                val('color', instance ? '颜色' : '描边', 'color'),
                !instance && !L.open(o) ? field('prop', '填充', o.fill || o.color, 'color', '', 'fill') : ''
              )
            : '') +
          (!instance && !isImage
            ? row(
                field('prop', '线宽', o.thickness || 0.1, 'number', positive, 'thickness'),
                check('prop', '虚线', o.dashed, 'dashed')
              ) +
              (!L.open(o)
                ? field(
                    'prop',
                    '填充不透明度',
                    o.fillOpacity ?? 0.23,
                    'number',
                    'min="0" max="1"',
                    'fillOpacity'
                  )
                : '')
            : '') +
          field('prop', '不透明度', o.opacity ?? 1, 'number', 'min="0" max="1"', 'opacity') +
          (instance ? btn('adopt', '将表现设为胶囊默认值', 'check') : ''),
        isImage
      );
      const spatial = section(
        '空间特性',
        select('prop', '用途', L.uses, o.use || '普通', 'use') +
          reset('use', '用途') +
          '<div class="ld-grid">' +
          Object.entries(L.roles)
            .map(([k, v]) => tick(k, v))
            .join('') +
          '</div>' +
          row(
            field('prop', '速度倍率', o.speed ?? 1, 'number', positive, 'speed'),
            reset('speed', '速度倍率')
          ) +
          row(
            btn('copyProps', '复制特性', 'copy'),
            ui.props ? btn('pasteProps', '粘贴特性') : '',
            btn('resetProps', '恢复默认', 'reset')
          ),
        false,
        o.use || '普通'
      );
      const except = L.descendants(sc.all, new Set([o.id]));
      const local = section(
        '空间归属与备注',
        choice('areaId', '所属区域', [
          ['', '未归属'],
          ...pairs(sc.all.filter((a) => a.kind === 'area' && !except.has(a.id)))
        ]) +
          choice('layerId', '图层', pairs(sc.layers)) +
          select('moveFloor', '移至空间层', pairs(sc.floors), ui.floorId) +
          (!instance
            ? choice('capsuleId', '关联胶囊', [['', '不关联'], ...pairs(sc.s.items)]) +
              btn('linkNew', '创建并关联胶囊', 'add')
            : '') +
          `<label class="ld-field"><span>局部备注</span><textarea data-bind="prop" data-key="notes">${esc(o.notes)}</textarea></label>`,
        false,
        sc.layerMap.get(o.layerId).name
      );
      return `<div class="ld-scroll"><div class="ld-padded">${title}${locked ? row(note('已锁定'), btn('lock', '解锁', 'unlock')) : ''}</div><fieldset ${locked ? 'disabled' : ''}>${props}${pos}${values}${style}${spatial}${e.extraParts?.(o) || ''}${local}</fieldset></div>`;
    }
    e.right = () => {
      const sc = e.sc,
        sel = e.picked(),
        single = sel.length === 1 ? sel[0] : null,
        l = sc.level;
      const extra = l && e.viewRight?.();
      if (extra) {
        L.preserve(right, extra);
        return;
      }
      const heading = divider(
        single ? L.kinds[single.kind] : sel.length ? '选中 ' + sel.length + ' 项' : '关卡设置',
        row(
          sel.length ? btn('levelTask', 'AI 任务') : '',
          sel.length ? ib('menu', 'more', '更多操作') : '',
          dismiss()
        )
      );
      const body = !l
        ? note('先新建关卡。')
        : single
          ? inspector(single)
          : sel.length
            ? e.multiPanel()
            : `<div class="ld-scroll ld-padded">
        <strong>${esc(l.name)}</strong>${note((l.view === 'top' ? '俯视' : '侧视') + ' · ' + sc.floors.length + ' 个空间层 · 每格 ' + l.grid + ' ' + l.unit + (l.unit === '米' && l.meters === 1 ? '' : '（' + L.fmt(l.grid * l.meters, 5) + ' 米）'))}
        ${note(l.notes || '')}${row(btn('settings', '关卡设置', 'sliders'), btn('manage', '管理关卡', 'list'))}
        ${row(btn('levelTask', 'AI 任务', 'json'), btn('outputs', '交付资料', 'download'))}
        ${section('空间层', row(btn('floorEdit', sc.floor.name, 'layers', sc.floor.id), ib('newFloor', 'add', '新增空间层')) + check('toggle', '叠加其他空间层', ui.overlay, 'overlay') + row(btn('background', '添加底图', 'add'), btn('image', '添加图片', 'tiles')))}
        ${section('绘制范围', note(l.boundary ? l.boundary.length + ' 个边界顶点' : '无限画布') + row(btn('tool', '矩形', 'rect', 'boundary'), btn('tool', '多边形', 'polygon', 'boundaryPath')) + (l.boundary ? check('toggle', '只看边界内', ui.clip, 'clip') : '') + check('toggle', '显示网格', ui.grid, 'grid') + check('toggle', '开启吸附', ui.snap, 'snap'))}
        ${e.idleParts?.() || ''}
        ${note('将胶囊拖到画布，或选绘图工具。按 ? 查看快捷键。')}</div>`;
      const footer = sel.length
        ? row(
            btn('duplicate', single?.kind === 'instance' ? '复制实例' : '复制所选', 'copy'),
            btn('remove', '从关卡移除', 'remove', '', 'danger')
          )
        : '';
      L.preserve(right, heading + body + footer);
    };

    Object.assign(actions, {
      uses,
      defaults: editDefaults,
      newItem: () => newItem(),
      linkNew: () => newItem(selected()),
      source: host.locate,
      attr: () => addAttr(false),
      sharedAttr: () => addAttr(true),
      rotate: () =>
        update((o, v) => {
          o.angle = (v.angle + 90) % 360;
        }),
      flip: (k) =>
        update((o) => {
          o[k] = !o[k];
        }),
      inherit: (k) =>
        update((o) => {
          if (baseFields.includes(k)) delete o[k];
        }, '已恢复继承'),
      behaviorBeside: key => {
        const o = e.sc.raw.get(key);
        if (o?.capsuleId) e.host.behavior(o.capsuleId, key, true);
      },
      behavior: (key) => {
        const o = e.sc.raw.get(key);
        if (o?.capsuleId) e.host.behavior(o.capsuleId, key);
      },
      resetAttr: (k) =>
        update((o) => {
          delete o.attrs[k];
        }, '已移除局部覆盖'),
      adopt: () => {
        const o = e.picked()[0],
          item = itemOf(o),
          appearance = { ...item.appearance };
        for (const k of baseFields) appearance[k] = o[k];
        confirmShared(item, { appearance }, '将当前实例的表现设为胶囊默认值？', () => {
          for (const k of baseFields) delete selected()[k];
        });
      },
      lock: () => {
        const o = selected(),
          l = e.sc.layerMap.get(o.layerId);
        e.edit(() => {
          if (l.locked) l.locked = false;
          else o.locked = !o.locked;
        });
      },
      copyProps: () => {
        const o = e.picked()[0];
        ui.props = Object.fromEntries(
          ['speed', 'use', ...Object.keys(L.roles)].map((k) => [k, o[k] ?? L.defaults[k]])
        );
        e.right();
      },
      pasteProps: () => update((o) => Object.assign(o, ui.props)),
      resetProps: () =>
        update((o) => {
          for (const k of ['speed', 'use', ...Object.keys(L.roles)]) delete o[k];
        })
    });
    Object.assign(changes, {
      prop: (v, k) =>
        update((o, a) => {
          o[k] = v;
          if (o.kind === 'background' && ['w', 'h'].includes(k)) {
            const other = k === 'w' ? 'h' : 'w';
            o[other] = (a[other] * v) / a[k];
          }
        }),
      attr: (v, k) => {
        const attr = itemOf(selected())?.attrs.find((a) => a.key === k);
        if (!validValue(attr, v)) {
          host.toast('属性值与类型不符');
          e.right();
          return;
        }
        update((o) => {
          o.attrs = { ...o.attrs, [k]: v };
        });
      }
    });
    Object.assign(e, { update, confirmShared });
  }
  L.modules.push(install);
  Object.assign(L, { attrField, validValue, attrsFor, baseFields });
})();
