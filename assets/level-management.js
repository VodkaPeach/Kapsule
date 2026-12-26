'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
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
    form,
    request,
    bind,
    dialog,
    on
  } = L;
  const labelUnit = (v) => v || '米';
  const fields = (sc, l) =>
    field('name', '关卡名', l.name, 'text', 'required') +
    row(
      select(
        'view',
        '视角',
        [
          ['top', '俯视'],
          ['side', '侧视']
        ],
        l.view
      ),
      field('unit', '关卡单位', l.unit, 'text', 'required list="ld-units"')
    ) +
    '<datalist id="ld-units"><option>米</option><option>格</option><option>像素</option></datalist>' +
    field('meters', '每单位米数', l.meters, 'number', 'min="0.0000001" max="1000000000000" required') +
    row(
      field('grid', '每格单位数', l.grid, 'number', 'min="0.0001" max="1000000" required'),
      field('major', '主网格间隔', l.major, 'number', 'min="1" max="1000" required')
    ) +
    select('capsuleId', '关联胶囊', [['', '不关联'], ...pairs(sc.s.items)], l.capsuleId || '') +
    row(field('folder', '目录', l.folder || ''), field('category', '分类', l.category || '')) +
    row(field('status', '设计状态', l.status || '草图'), field('tags', '标签', (l.tags || []).join(' '))) +
    `<label class="ld-field"><span>关卡说明</span><textarea name="notes" rows="2">${esc(l.notes)}</textarea></label>`;
  function install(e) {
    const { actions, changes, ui } = e;
    const openEditor = (original, capId) => {
      const l = original || { ...L.levelDefaults(), name: '关卡 ' + (e.sc.d.levels.length + 1) };
      const snaps = { grid: '网格', edge: '边缘', center: '中心', point: '端点', angle: '角度' };
      const body =
        fields(e.sc, l) +
        section(
          '吸附与显示',
          row(
            ...Object.entries(snaps).map(
              ([k, v]) =>
                `<label class="ld-check"><input name="snap-${k}" type="checkbox" ${ui.snaps[k] ? 'checked' : ''}>${v}</label>`
            )
          ) +
            row(
              ...[
                ['clip', '只看边界内'],
                ['overlay', '叠加其他空间层']
              ].map(
                ([k, v]) =>
                  `<label class="ld-check"><input name="${k}" type="checkbox" ${ui[k] ? 'checked' : ''}>${v}</label>`
              )
            ),
          false
        ) +
        (original?.boundary
          ? section(
              '关卡边界',
              note('逐行填写 X 和 Y，以逗号分隔。清空可移除边界并保留原图。') +
                `<textarea name="bounds" aria-label="边界顶点">${esc(l.boundary.map((p) => p.join(',')).join('\n'))}</textarea>`,
              false
            )
          : '');
      const f = form(
        original ? '关卡设置' : '新建关卡',
        body,
        (data) => {
          const props = {};
          for (const key of ['name', 'unit', 'folder', 'category', 'status', 'notes', 'capsuleId'])
            props[key] = data[key].trim();
          for (const key of ['meters', 'major', 'grid']) props[key] = Number(data[key]);
          if (!props.name || !props.unit || !Number.isInteger(props.major))
            return '请填写关卡名和单位，主网格间隔应为整数';
          props.view = data.view;
          props.tags = window.KapsuleProjects.parseTags(data.tags);
          if (data.bounds != null) {
            props.boundary = data.bounds.trim()
              ? data.bounds
                  .trim()
                  .split('\n')
                  .map((s) =>
                    s
                      .trim()
                      .split(/[,，\s]+/)
                      .map(Number)
                  )
              : null;
            if (props.boundary && !L.validPoints(props.boundary, 3)) return '边界至少需要三个有效顶点';
          }
          for (const key in snaps) ui.snaps[key] = !!data['snap-' + key];
          ui.clip = !!data.clip;
          ui.overlay = !!data.overlay;
          let next;
          e.edit(
            (d) => {
              if (original) Object.assign(original, props, { updated: Date.now() });
              else next = L.addLevel(d, props);
            },
            '',
            false
          );
          if (next) {
            e.go(next.id);
            if (typeof capId === 'string' && capId) actions.cap(capId);
          }
        },
        original ? '保存设置' : '创建关卡'
      );
      f.elements.name.select();
    };
    function manage() {
      const d = dialog('关卡管理', '<div id="ld-manage"></div>', 'ld-wide'),
        body = d.querySelector('#ld-manage');
      let tiles = true,
        q = '',
        type = '',
        fav = false;
      const selected = new Set(),
        find = (id) => e.sc.d.levels.find((l) => l.id === id);
      function render() {
        const data = e.sc.d;
        const choices = [
          ...new Set(
            data.levels.flatMap((l) => [l.folder, l.category, l.status, ...(l.tags || [])]).filter(Boolean)
          )
        ];
        const list = data.levels.filter((l) => {
          const words = [l.name, l.folder, l.category, l.status, l.notes, ...(l.tags || [])];
          return (
            (!type || words.includes(type)) &&
            (!fav || l.favorite) &&
            words.join(' ').toLowerCase().includes(q.toLowerCase())
          );
        });
        body.innerHTML = `<div class="ld-row ld-wrap"><input id="ld-level-search" type="search" class="field-input" placeholder="搜索关卡、目录或标签" value="${esc(q)}">${select('type', '关卡筛选', [['', '所有分类和状态'], ...choices], type, '', true)}${ib('fav', 'star', '只看收藏', '', on(fav))}${ib('layout', tiles ? 'list' : 'tiles', '列表或缩略图')}${primary('create', '新建关卡', 'add')}${data.kits.length ? btn('kitLevel', '从模板新建', 'tiles') : ''}${e.sc.level ? btn('versions', '关卡快照', 'copy') : ''}${btn('sample', '沉船样本', 'map')}${btn('batch', '导出所选 ' + selected.size, 'json', '', '', '', selected.size ? '' : 'disabled')}</div>
        <div class="ld-manage ${tiles ? 'ld-mosaic' : ''}">${
          list
            .map((l) => {
              const { floors, objects } = L.inside(data, l.id),
                sc = L.scene(e.sc.s, l.id);
              const info = [l.folder, l.category, l.status, ...(l.tags || []).map((t) => '#' + t)]
                .filter(Boolean)
                .join(' · ');
              const date = l.updated ? new Date(l.updated).toLocaleString('zh-CN') : '';
              return `<article draggable="true" data-level="${esc(l.id)}" class="${on(l.id === ui.levelId)}">
            ${row(check('pick', l.name, selected.has(l.id), l.id), ib('star', 'star', '收藏关卡', l.id, l.favorite ? 'ld-fav' : ''))}
            <button class="ld-open" data-ld="open" data-val="${esc(l.id)}">${tiles ? L.boardSVG(sc, { w: 380, h: 208 }) : ''}
              <span>${esc(info)}</span>${note((l.view === 'top' ? '俯视' : '侧视') + ' · ' + floors.length + ' 层 · ' + objects.filter((o) => o.kind === 'instance').length + ' 个实例')}${note(l.notes || '')}${note(date)}</button>
            ${row(btn('open', '打开', '', l.id, 'ld-primary'), ib('settings', 'sliders', '修改关卡设置', l.id), btn('copy', '复制', '', l.id), ib('up', 'up', '向前移动', l.id), ib('down', 'down', '向后移动', l.id), ib('remove', 'remove', '删除关卡', l.id, 'danger'))}
          </article>`;
            })
            .join('') || note('没有匹配的关卡。')
        }</div>`;
        const search = body.querySelector('#ld-level-search');
        search.oninput = () => {
          q = search.value;
          render();
          body.querySelector('#ld-level-search').focus();
        };
      }
      function reorder(id, index) {
        const levels = e.sc.d.levels;
        const i = levels.findIndex((l) => l.id === id);
        if (i < 0 || index < 0 || index >= levels.length || i === index) return;
        e.edit(() => levels.splice(index, 0, ...levels.splice(i, 1)), '', false);
        render();
      }
      const jump = (id, delta) => reorder(id, e.sc.d.levels.indexOf(find(id)) + delta);
      body.ondragstart = (ev) =>
        ev.dataTransfer.setData('application/x-level', ev.target.closest('article').dataset.level);
      body.ondragover = (ev) => ev.preventDefault();
      body.ondrop = (ev) => {
        ev.preventDefault();
        const t = ev.target.closest('article');
        if (t)
          reorder(ev.dataTransfer.getData('application/x-level'), e.sc.d.levels.indexOf(find(t.dataset.level)));
      };
      bind(
        body,
        {
          layout: () => {
            tiles = !tiles;
            render();
          },
          fav: () => {
            fav = !fav;
            render();
          },
          open: (id) => {
            d.close();
            e.go(id);
          },
          star: (id) => {
            e.edit(
              () => {
                const l = find(id);
                l.favorite = !l.favorite;
              },
              '',
              false
            );
            render();
          },
          up: (id) => jump(id, -1),
          down: (id) => jump(id, 1),
          create: () => {
            d.close();
            actions.newLevel();
          },
          settings: (id) => {
            d.close();
            openEditor(find(id));
          },
          sample: () => {
            d.close();
            actions.sample();
          },
          kitLevel: () => {
            d.close();
            actions.kitLevel();
          },
          versions: () => {
            d.close();
            actions.versions();
          },
          batch: () => {
            d.close();
            e.host.exportData([...selected]);
          },
          copy: (id) => {
            const l = find(id);
            form(
              '复制关卡',
              field('name', '新关卡名称', l.name + ' 副本', 'text', 'required') +
                select(
                  'mode',
                  '复制内容',
                  [
                    ['full', '完整关卡'],
                    ['layout', '仅布局'],
                    ['terrain', '仅地形']
                  ],
                  'full'
                ) +
                note('沿用胶囊和图片，副本中的实例与区域可独立编辑。'),
              (data) => {
                if (!data.name.trim()) return '请填写名称';
                let next;
                e.edit(
                  (d, s) => {
                    next = L.copyLevel(d, l, data.name.trim(), data.mode, s.behavior);
                  },
                  '',
                  false
                );
                d.close();
                e.go(next.id);
              },
              '创建副本'
            );
          },
          remove: (id) => {
            const level = find(id),
              info = L.inside(e.sc.d, id);
            if (
              !confirm(
                '删除「' +
                  level.name +
                  '」和其中 ' +
                  info.floors.length +
                  ' 个空间层、' +
                  info.objects.length +
                  ' 个对象？胶囊保留。'
              )
            )
              return;
            const targets = {levels: new Set([id]), objects: new Set(info.objects.map(o => o.id))};
            window.PG.protect(e.sc.s, targets, (apply) => {
              e.edit((data) => { apply(); L.removeLevel(data, level); }, '已删除关卡，可撤销', false);
              selected.delete(id);
              render();
            });
          }
        },
        {
          type: (v) => {
            type = v;
            render();
          },
          pick: (v, id) => {
            if (v) selected.add(id);
            else selected.delete(id);
            render();
          }
        }
      );
      render();
    }
    function floorDialog(f) {
      const l = e.sc.level;
      if (!l) return;
      const choices = [['save', f ? '保存' : '添加空间层']];
      if (f && e.sc.floors.length > 1) choices.push(['remove', '删除空间层']);
      form(
        f ? '编辑空间层' : '新增空间层',
        field('name', '空间层名', f?.name || '空间层 ' + (e.sc.floors.length + 1), 'text', 'required') +
          field('height', '高度（' + l.unit + '）', f?.height ?? 0, 'number', 'required'),
        ({ name, height }, action) => {
          if (action === 'remove') {
            const count = e.sc.d.objects.filter((o) => o.floorId === f.id).length;
            if (!confirm('删除空间层「' + f.name + '」和其中 ' + count + ' 个对象？')) return '已保留空间层';
            const objects = new Set(e.sc.d.objects.filter(r => r.floorId === f.id).map(r => r.id));
            window.PG.protect(e.sc.s, {objects}, (apply) => e.edit((d) => {
              apply();
              L.clean(d, {
                layers: new Set(d.layers.filter((r) => r.floorId === f.id).map((r) => r.id)),
                objects
              });
              d.floors = d.floors.filter((r) => r !== f);
              for (const k of ['layers', 'objects']) d[k] = d[k].filter((r) => r.floorId !== f.id);
              L.removeFloorExtra?.(d, f);
            }));
            return;
          }
          if (!name.trim() || !L.num(+height)) return '请填写名称和有效的高度';
          let next;
          e.edit((d) => {
            if (f) Object.assign(f, { name: name.trim(), height: +height });
            else next = L.addFloor(d, l.id, name.trim(), +height);
          });
          if (next) e.go(l.id, next.id);
        },
        choices
      );
    }
    function layerDialog(l) {
      const sc = e.sc,
        others = sc.layers.filter((a) => a !== l),
        content = sc.all.filter((o) => o.layerId === l?.id);
      const choices = [['save', l ? '保存' : '新建图层']];
      if (l && others.length) choices.push(['remove', '删除图层']);
      form(
        l ? '图层设置' : '新建图层',
        field('name', '图层名', l?.name || '新图层', 'text', 'required') +
          field('group', '图层组', l?.group || '') +
          field('opacity', '透明度 %', (l?.opacity ?? 1) * 100, 'number', 'required min="0" max="100"') +
          (l && others.length && content.length
            ? select(
                'target',
                '删除时转移 ' + content.length + ' 项到',
                [...pairs(others), ['@remove', '一并删除内容']],
                others[0].id
              )
            : ''),
        (data, action) => {
          if (action === 'remove') {
            const purge = data.target === '@remove';
            if (purge && !confirm('一并删除图层内 ' + content.length + ' 项内容？')) return '图层未删除';
            const objects = new Set(purge ? content.map(o => o.id) : []);
            window.PG.protect(e.sc.s, {objects}, (apply) => e.edit((d) => {
              apply();
              d.layers = d.layers.filter((a) => a !== l);
              L.clean(d, { layers: new Set([l.id]) });
              if (purge) e.erase(d, new Set(content.map((o) => o.id)));
              else for (const o of content) o.layerId = data.target;
            }));
            return;
          }
          if (!data.name.trim()) return '请填写图层名';
          const props = { name: data.name.trim(), group: data.group.trim(), opacity: +data.opacity / 100 };
          e.edit((d) => {
            if (l) Object.assign(l, props);
            else {
              ui.layerId = L.id();
              d.layers.push({
                id: ui.layerId,
                floorId: ui.floorId,
                order: (sc.layers[0].order || 0) - 1,
                ...props
              });
            }
          });
        },
        choices
      );
    }
    function order(id, index) {
      const a = e.sc.layers.slice(),
        i = a.findIndex((r) => r.id === id);
      if (i < 0 || index < 0 || index >= a.length || i === index) return;
      a.splice(index, 0, ...a.splice(i, 1));
      e.edit(() =>
        a.forEach((l, i) => {
          l.order = i;
        })
      );
    }
    const switches = (o, prefix) =>
      ib(prefix + 'Hide', o.hidden ? 'off' : 'eye', o.hidden ? '显示' : '隐藏', o.id, on(o.hidden)) +
      ib(prefix + 'Lock', o.locked ? 'lock' : 'unlock', o.locked ? '解锁' : '锁定', o.id, on(o.locked));
    e.layerPanel = () => {
      const sc = e.sc;
      if (!sc.level) return note('先新建关卡。');
      return (
        '<div class="ld-scroll ld-padded">' +
        divider(sc.floor.name, ib('newLayer', 'add', '新建图层')) +
        select('layer', '当前绘制图层', [['', '按内容自动选择'], ...pairs(sc.layers)], ui.layerId) +
        row(check('toggle', '叠加其他空间层', ui.overlay, 'overlay')) +
        sc.layers
          .map(
            (
              l,
              i
            ) => `${l.group && sc.layers[i - 1]?.group !== l.group ? divider(l.group, ib('layerGroup', 'eye', '切换图层组显隐', l.group)) : ''}<div class="ld-layer ${on(ui.layerId === l.id)}" draggable="true" data-layer="${esc(l.id)}">
          ${row(btn('layer', l.name, '', l.id, 'ld-truncate'), switches(l, 'layer'), ib('solo', 'focus', '单独显示图层', l.id, on(ui.solo === l.id)))}
          ${row('<small>' + sc.all.filter((o) => o.layerId === l.id).length + ' 项 · ' + L.fmt((l.opacity ?? 1) * 100) + '%</small>', ib('up', 'up', '上移图层', l.id), ib('down', 'down', '下移图层', l.id), ib('layerEdit', 'sliders', '图层设置', l.id))}
        </div>`
          )
          .join('') +
        (e.layerExtras?.() || '') +
        '</div>'
      );
    };
    e.tree = () => {
      const sc = e.sc;
      if (!sc.level) return note('先新建关卡。');
      const children = new Map();
      for (const o of sc.all) {
        const id = o.areaId || '';
        if (!children.has(id)) children.set(id, []);
        children.get(id).push(o);
      }
      const tree = (o, depth) =>
        `<div class="ld-tree ${on(ui.selected.has(o.id))}" style="padding-left:${Math.min(depth, 4) * 10}px" draggable="true" data-tree="${esc(o.id)}">${btn('locate', sc.name(o), o.kind === 'area' ? 'region' : !L.placed(o) ? 'pin' : '', o.id, 'ld-truncate', L.placed(o) ? sc.name(o) : '待布置 · ' + sc.name(o))}${ib('rename', 'text', '改名', o.id)}${switches(o, 'tree')}</div>` +
        (children.get(o.id) || []).map((a) => tree(a, depth + 1)).join('');
      const roots = children.get('') || [],
        missing = sc.all.filter((o) => !L.placed(o));
      return (
        '<div class="ld-scroll ld-padded">' +
        divider('空间层', ib('newFloor', 'add', '新增空间层')) +
        sc.floors
          .map((f) =>
            row(
              btn(
                'floor',
                f.name + ' · ' + f.height + ' ' + sc.level.unit,
                'layers',
                f.id,
                'ld-truncate ' + on(f === sc.floor)
              ),
              ib('floorEdit', 'sliders', '编辑空间层', f.id)
            )
          )
          .join('') +
        (e.treeExtras?.() || '') +
        (missing.length
          ? section('待布置', missing.map((o) => btn('locate', sc.name(o), 'pin', o.id)).join(''))
          : '') +
        section(
          '区域',
          roots
            .filter((o) => o.kind === 'area')
            .map((o) => tree(o, 0))
            .join('') || note('用区域工具划定房间范围。')
        ) +
        '<div data-tree="">' +
        section(
          '未归属',
          roots
            .filter((o) => o.kind !== 'area')
            .map((o) => tree(o, 0))
            .join('') || note('拖到这里可脱离区域。')
        ) +
        '</div></div>'
      );
    };
    const root = K.$('#ld-left');
    root.ondragover = (ev) => {
      if (ev.target.closest('[data-tree],[data-layer]')) ev.preventDefault();
    };
    root.ondrop = (ev) => {
      const data = ev.dataTransfer.getData('application/x-kapsule');
      if (!data) return;
      ev.preventDefault();
      const { object, layer } = JSON.parse(data),
        sc = e.sc;
      const t = ev.target.closest('[data-tree],[data-layer]')?.dataset;
      if (!t) return;
      if (layer && t.layer)
        return order(
          layer,
          sc.layers.findIndex((l) => l.id === t.layer)
        );
      if (object && t.tree != null) {
        const o = sc.raw.get(object),
          dest = sc.raw.get(t.tree);
        if (
          !o ||
          sc.locked(o) ||
          (t.tree && dest?.kind !== 'area') ||
          L.descendants(sc.all, new Set([o.id])).has(t.tree)
        )
          return;
        e.edit(() => {
          o.areaId = t.tree;
        });
      }
    };
    Object.assign(actions, {
      newLevel: (id) => openEditor(null, id),
      settings: () => openEditor(e.sc.level),
      manage,
      newFloor: () => floorDialog(),
      floorEdit: (id) => floorDialog(e.sc.floors.find((f) => f.id === id)),
      floor: changes.floor,
      newLayer: () => layerDialog(),
      layerEdit: (id) => layerDialog(e.sc.layerMap.get(id)),
      layer: (id) => {
        ui.layerId = ui.layerId === id ? '' : id;
        e.render();
      },
      solo: (id) => {
        ui.solo = ui.solo === id ? '' : id;
        e.render();
      },
      layerGroup: (name) => {
        const ls = e.sc.layers.filter((l) => l.group === name),
          hide = ls.some((l) => !l.hidden);
        e.edit(() =>
          ls.forEach((l) => {
            l.hidden = hide;
          })
        );
      },
      up: (id) => order(id, e.sc.layers.indexOf(e.sc.layerMap.get(id)) - 1),
      down: (id) => order(id, e.sc.layers.indexOf(e.sc.layerMap.get(id)) + 1),
      rename: (id) => {
        const o = e.sc.raw.get(id);
        if (!e.sc.locked(o))
          request('修改名称', '名称', e.sc.name(o), (v) =>
            e.edit(() => {
              o.name = v;
            })
          );
      }
    });
    for (const k of ['layer', 'tree'])
      for (const [cmd, key] of [
        ['Hide', 'hidden'],
        ['Lock', 'locked']
      ])
        actions[k + cmd] = (id) => {
          const target = (k === 'layer' ? e.sc.layerMap : e.sc.raw).get(id);
          e.edit(() => {
            target[key] = !target[key];
          });
        };
    changes.layer = (v) => {
      ui.layerId = v;
      e.render();
    };
  }
  L.modules.push(install);
})();
