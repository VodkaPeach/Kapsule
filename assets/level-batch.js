'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const { btn, ib, select, field, row, pairs, note, primary, section, divider, form, bind, dialog, hook } = L;
  const commonFields = {
    name: '名称或实例别名',
    notes: '局部备注',
    w: '宽',
    h: '高',
    angle: '朝向 °',
    color: '颜色',
    use: '空间用途',
    speed: '地形速度倍率',
    ...L.roles
  };
  const components = (L.components = {
    spatial: ['空间特性', (o) => !!(o.use && o.use !== '普通') || Object.keys(L.roles).some((k) => o[k])],
    image: ['图片', (o) => !!o.imageId],
    attrs: ['属性', (o, i) => !!(i?.attrs.length || Object.keys(o.attrs || {}).length)],
    appearance: ['自定义表现', (o, i) => !!i?.appearance],
    group: ['编组', (o) => !!o.bundle]
  });
  const overridden = (o) =>
    Object.keys(o.attrs || {}).length > 0 ||
    Object.keys(L.defaults).some((key) => Object.hasOwn(o, key)) ||
    L.hasOverrides?.(o);
  function filtered(sc, scope) {
    const { objects, layers } = L.inside(sc.d, sc.level.id);
    const layerMap = L.byId(layers),
      region = scope.areaId && L.descendants(objects, new Set([scope.areaId]));
    const list = [];
    for (const raw of objects) {
      const o = sc.data(raw),
        item = sc.items.get(o.capsuleId);
      if (
        (scope.capsuleId && scope.capsuleId !== o.capsuleId) ||
        (scope.groupId && scope.groupId !== item?.groupId) ||
        (scope.tag && !item?.tags.includes(scope.tag)) ||
        (region && !region.has(raw.id)) ||
        (scope.floorId && scope.floorId !== o.floorId) ||
        (scope.layerId && scope.layerId !== o.layerId) ||
        (scope.kind && scope.kind !== o.kind) ||
        (scope.component && !components[scope.component]?.[1](o, item, sc)) ||
        (scope.query &&
          ![o.name, item?.title, o.notes].join(' ').toLowerCase().includes(scope.query.toLowerCase()))
      )
        continue;
      if (scope.override && (o.kind !== 'instance' || (scope.override === 'yes') !== !!overridden(raw)))
        continue;
      if (scope.attribute) {
        const a = item?.attrs.find((a) => a.key === scope.attribute);
        const v = raw.attrs?.[scope.attribute] ?? a?.value ?? o[scope.attribute];
        if (v == null || (scope.value !== '' && scope.value != null && String(v) !== scope.value)) continue;
      }
      list.push({ raw, o, item, locked: raw.locked || layerMap.get(o.layerId)?.locked });
    }
    return list;
  }
  function replacement(sc, objects, item) {
    const changes = [];
    const props = new Map(item.attrs.map((a) => [a.key, a]));
    for (const o of objects) {
      if (o.kind !== 'instance' || o.capsuleId === item.id) continue;
      const src = sc.items.get(o.capsuleId);
      const next = structuredClone(o),
        lost = [];
      next.capsuleId = item.id;
      if (!Object.hasOwn(next, 'angle')) next.angle = sc.data(o).angle;
      for (const key of Object.keys(next.attrs || {})) {
        const a = src?.attrs.find((a) => a.key === key),
          b = props.get(key);
        if (
          a &&
          (!b ||
            (a.type || 'text') !== (b.type || 'text') ||
            a.unit !== b.unit ||
            !L.validValue(b, o.attrs[key]))
        ) {
          lost.push('覆盖 · ' + key);
          delete next.attrs[key];
        }
      }
      for (const a of src.attrs)
        if (!props.has(a.key) && !Object.hasOwn(o.attrs || {}, a.key)) lost.push('继承 · ' + a.key);
      L.checkReplacement?.(o, next, src, item, lost);
      changes.push({ o, next, lost });
    }
    return changes;
  }
  function install(e) {
    const { ui, actions } = e;
    const info = (a, n) => note(n + ' 项 · ' + new Set(a.map((o) => o.floorId)).size + ' 个空间层');
    function common(rows) {
      const fields = Object.entries(commonFields);
      const attrs = rows.map((o) => L.attrsFor(o, e.sc.items.get(o.capsuleId)));
      const shared = (attrs[0] || []).filter((a) =>
        attrs.every((list) =>
          list.some((x) => x.key === a.key && (x.type || 'text') === (a.type || 'text') && a.unit === x.unit)
        )
      );
      for (const a of shared) fields.push(['attr/' + a.key, '属性 · ' + a.key]);
      const desc = (key) => {
        const local = key.startsWith('attr/'),
          k = local ? key.slice(5) : key;
        const a = local && shared.find((a) => a.key === k);
        const values = new Set(
          rows.map((o) =>
            local
              ? (o.attrs?.[k] ?? e.sc.items.get(o.capsuleId)?.attrs.find((a) => a.key === k)?.value)
              : e.sc.data(o)[k]
          )
        );
        const mix = values.size > 1;
        const value = mix ? '' : [...values][0];
        const canReset = rows.every((o) => o.kind === 'instance') && (local || Object.hasOwn(L.defaults, key));
        return { mix, value, a, k, local, canReset };
      };
      return { fields, desc };
    }
    const selected = () => e.editable();
    function batchDialog(rows, first) {
      if (!rows.length) return e.toast('没有可编辑的对象');
      const { fields, desc } = common(rows);
      const f = form(
        '批量编辑',
        info(rows, rows.length) +
          select('property', '共同属性', fields, first || fields[0][0]) +
          '<div id="ld-batch-field"></div>',
        (v) => {
          const { k, local, a, canReset } = desc(v.property);
          const reset = canReset && v.reset;
          let value = v.value;
          if (!reset) {
            if (local) {
              if (!L.validValue(a, value)) return '属性值与类型不符';
            } else if (k in L.roles) value = value === 'true';
            else if (['w', 'h', 'angle', 'speed'].includes(k)) {
              value = +value;
              if (!L.num(value) || (k !== 'angle' && value <= 0)) return '请填写有效数值';
            }
          }
          e.edit(
            () => {
              for (const o of rows) {
                if (local) {
                  if (reset) {
                    if (o.attrs) delete o.attrs[k];
                  } else o.attrs = { ...o.attrs, [k]: value };
                } else if (reset) delete o[k];
                else o[k] = value;
              }
            },
            '已更新 ' + rows.length + ' 项，可整批撤销'
          );
        },
        '应用到所选'
      );
      const refresh = () => {
        const { k, a, local, mix, value, canReset } = desc(f.elements.property.value);
        const input = local
          ? L.attrField('value', a, value ?? '', e.sc.s.items)
          : k === 'use'
            ? select('value', '用途', L.uses, value)
            : k in L.roles
              ? select(
                  'value',
                  '设置',
                  [
                    ['true', '阻挡'],
                    ['false', '不阻挡']
                  ],
                  String(value)
                )
              : field(
                  'value',
                  '新值',
                  value ?? '',
                  k === 'color' ? 'color' : ['name', 'notes'].includes(k) ? 'text' : 'number',
                  k === 'name' || k === 'notes' ? '' : 'required'
                );
        f.querySelector('#ld-batch-field').innerHTML =
          note(mix ? '当前为混合值，各项设置不同。' : '当前值 · ' + (value ?? '未设置')) +
          input +
          (canReset ? '<label class="ld-check"><input type="checkbox" name="reset">恢复继承</label>' : '');
        const restore = f.elements.namedItem('reset');
        if (restore)
          restore.onchange = () => {
            f.elements.value.disabled = restore.checked;
          };
      };
      f.elements.property.onchange = refresh;
      refresh();
    }
    function replaceDialog(rows) {
      const options = e.sc.s.items;
      if (!rows.some((o) => o.kind === 'instance')) return e.toast('请选择未锁定的关卡实例');
      const target = options.find((i) => rows.every((o) => o.capsuleId !== i.id)) || options[0];
      const f = form(
        '替换所选实例的源胶囊',
        select('target', '目标胶囊', pairs(options), target.id) + '<div id="ld-replace-report"></div>',
        (v) => {
          const changed = replacement(e.sc, rows, e.sc.items.get(v.target));
          if (!changed.length) return '所选实例已使用这枚胶囊';
          if (!v.confirm) return '请核对差异并确认';
          e.edit(
            () => {
              for (const { o, next } of changed) {
                for (const k of Object.keys(o)) if (!(k in next)) delete o[k];
                Object.assign(o, next);
              }
            },
            '已替换 ' + changed.length + ' 个实例，位置和朝向保留'
          );
        },
        '替换所选实例'
      );
      const refresh = () => {
        const result = replacement(e.sc, rows, e.sc.items.get(f.elements.target.value));
        const lost = result.filter((r) => r.lost.length);
        f.querySelector('#ld-replace-report').innerHTML =
          info(
            result.map((r) => r.o),
            result.length
          ) +
          note('保留位置、朝向、所属区域和兼容的局部设置。未覆盖的属性与占地将随目标胶囊变化。') +
          (lost.length
            ? section(
                lost.length + ' 个实例会失去以下设置',
                lost.map(({ o, lost }) => note(e.sc.name(o) + ' · ' + lost.join('、'))).join('')
              )
            : note('未发现不兼容的覆盖。')) +
          '<label class="ld-check"><input type="checkbox" name="confirm" required>已核对差异，确认替换</label>';
      };
      f.elements.target.onchange = refresh;
      refresh();
    }
    function filterDialog() {
      const sc = e.sc,
        { objects, layers } = L.inside(sc.d, ui.levelId),
        floor = L.byId(sc.floors);
      const root = dialog('筛选本关内容', '', 'ld-wide'),
        body = root.querySelector('.ld-content');
      let condition = { ...ui.lastFilter },
        match = [],
        chosen = new Set(),
        saved = '';
      const choices = (k, label, list) => select(k, label, [['', '全部'], ...list], condition[k] || '');
      const getSaved = () => sc.d.filters.filter((r) => r.levelId === ui.levelId);
      const render = () => {
        const available = getSaved();
        const tags = [...new Set(sc.s.items.flatMap((i) => i.tags))].sort();
        body.innerHTML =
          row(
            select('saved', '常用条件', [['', '自定义'], ...pairs(available)], saved),
            btn('saveFilter', '保存条件', 'bookmark'),
            saved ? ib('deleteFilter', 'remove', '删除这套筛选条件') : '',
            btn('clearFilter', '清空', 'reset')
          ) +
          '<form class="ld-filters">' +
          field('query', '名称或备注', condition.query || '') +
          choices('kind', '类型', Object.entries(L.kinds)) +
          choices('capsuleId', '胶囊', pairs(sc.s.items)) +
          choices('groupId', '胶囊分组', pairs(sc.s.groups)) +
          choices(
            'tag',
            '标签',
            tags.map((x) => [x, x])
          ) +
          choices('areaId', '所属区域', pairs(objects.filter((o) => o.kind === 'area'))) +
          choices('floorId', '空间层', pairs(sc.floors)) +
          choices(
            'layerId',
            '图层',
            layers.map((l) => [l.id, floor.get(l.floorId).name + ' · ' + l.name])
          ) +
          choices(
            'component',
            '组件',
            Object.entries(components).map(([k, [label]]) => [k, label])
          ) +
          choices('override', '实例覆盖', [
            ['yes', '有局部覆盖'],
            ['no', '全部继承']
          ]) +
          field('attribute', '属性名', condition.attribute || '') +
          field('value', '属性值', condition.value || '') +
          '</form>' +
          '<div class="ld-batch-actions"></div><div class="ld-batch-list"></div>';
        const f = body.querySelector('form');
        f.onsubmit = (ev) => ev.preventDefault();
        f.oninput = () => {
          condition = Object.fromEntries(new FormData(f));
          ui.lastFilter = { ...condition };
          refresh();
        };
        refresh();
      };
      const controls = () => {
        body.querySelector('.ld-batch-actions').innerHTML = row(
          note(match.length + ' 项匹配 · 已选 ' + chosen.size),
          btn('selectMatches', chosen.size ? '清空选择' : '全选'),
          btn('showMatches', '在本层选中', 'multi'),
          primary('batch', '批量编辑', 'sliders'),
          btn('replace', '替换胶囊', 'capsule')
        );
      };
      let limit = 0;
      const more = () => {
        const list = body.querySelector('.ld-batch-list');
        list.querySelector('[data-ld=more]')?.remove();
        const part = match.slice(limit, limit + 120);
        limit += part.length;
        list.insertAdjacentHTML(
          'beforeend',
          part
            .map(({ raw, locked }) =>
              row(
                '<label class="ld-check"><input type="checkbox" data-bind="pick" data-key="' +
                  esc(raw.id) +
                  '" ' +
                  (locked ? 'disabled' : chosen.has(raw.id) ? 'checked' : '') +
                  '>' +
                  esc(sc.name(raw)) +
                  '</label>',
                note(floor.get(raw.floorId).name + ' · ' + (locked ? '锁定' : L.kinds[raw.kind])),
                ib('locate', 'pin', '定位', raw.id)
              )
            )
            .join('') + (limit < match.length ? btn('more', '继续显示') : '')
        );
      };
      const refresh = () => {
        match = filtered(sc, condition);
        chosen = new Set(match.filter((r) => !r.locked).map((r) => r.raw.id));
        limit = 0;
        body.querySelector('.ld-batch-list').innerHTML = '';
        more();
        controls();
      };
      const get = () => match.filter((a) => chosen.has(a.raw.id) && !a.locked).map((a) => a.raw);
      bind(
        body,
        {
          more,
          locate: (id) => {
            root.close();
            e.locate(id);
          },
          saveFilter: () =>
            L.request('保存筛选条件', '名称', '', (name) => {
              const r = { ...condition, name, id: L.id(), levelId: ui.levelId };
              e.edit((d) => d.filters.push(r), '已保存筛选', false);
              saved = r.id;
              render();
            }),
          deleteFilter: () => {
            e.edit(
              (d) => {
                d.filters = d.filters.filter((r) => r.id !== saved);
              },
              '已删除筛选',
              false
            );
            saved = '';
            render();
          },
          clearFilter: () => {
            condition = ui.lastFilter = {};
            saved = '';
            render();
          },
          selectMatches: () => {
            if (chosen.size) {
              chosen.clear();
              for (const el of body.querySelectorAll('[data-bind=pick]')) el.checked = false;
              controls();
            } else refresh();
          },
          showMatches: () => {
            const rows = get().filter((o) => o.floorId === ui.floorId);
            if (!rows.length) return e.toast('本层没有未锁定的匹配项');
            root.close();
            e.go(
              ui.levelId,
              ui.floorId,
              rows.map((r) => r.id),
              true
            );
          },
          batch: () => {
            const rows = get();
            root.close();
            batchDialog(rows);
          },
          replace: () => {
            const rows = get();
            root.close();
            replaceDialog(rows);
          }
        },
        {
          saved: (id) => {
            saved = id;
            const { name, levelId, id: key, ...options } = getSaved().find((x) => x.id === id) || {};
            condition = ui.lastFilter = options;
            render();
          },
          pick: (v, id) => {
            if (v) chosen.add(id);
            else chosen.delete(id);
            controls();
          }
        }
      );
      render();
    }
    actions.filterObjects = filterDialog;
    actions.batchEdit = (k) => batchDialog(selected(), k);
    actions.replace = () => replaceDialog(selected());
    hook(
      e,
      'batchExtras',
      () => {
        const rows = selected();
        if (!rows.length) return note('选中内容已锁定。');
        const { fields, desc } = common(rows);
        return section(
          '共同属性',
          fields
            .filter(([key]) => key.startsWith('attr/') || ['w', 'h', 'angle'].includes(key))
            .map(([key, label]) => {
              const { mix, value } = desc(key);
              return btn(
                'batchEdit',
                label + ' · ' + (mix ? '混合值' : (value ?? '未设置')),
                'sliders',
                key,
                'ld-wide-btn'
              );
            })
            .join('') + row(btn('batchEdit', '批量编辑', 'sliders'), btn('replace', '替换胶囊', 'capsule')),
          true,
          rows.length + ' 项可编辑'
        );
      },
      'html'
    );
    hook(e, 'treeExtras', () => btn('filterObjects', '筛选与批量编辑', 'search'), 'html');
  }
  Object.assign(L, { components, filtered, replacement });
  L.modules.push(install);
})();
