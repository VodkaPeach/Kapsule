'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const { btn, ib, select, field, row, pairs, note, primary, section, divider, form, bind, dialog, hook } = L;
  function install(e) {
    const { ui, actions } = e;
    const wrap = document.createElement('div');
    wrap.id = 'ld-mini';
    K.$('#ld-overlay').append(wrap);
    const map = document.createElement('canvas');
    map.setAttribute('aria-label', '小地图，点击或拖动跳转');
    const base = document.createElement('canvas');
    const tools = document.createElement('div');
    wrap.append(map, tools);
    let target, owner, theme, drag;
    const collapsed = () => ui.mapHidden ?? (L.compact() || e.stage.clientWidth < 640);
    function refresh() {
      wrap.hidden = !e.sc.level || ui.view !== 'plane' || e.hideTools?.() || false;
      if (wrap.hidden) return;
      const hide = collapsed();
      map.hidden = hide;
      wrap.classList.toggle('ld-collapsed', hide);
      wrap.style.setProperty('--map-size', (ui.mapSize || 150) + 'px');
      wrap.style.opacity = (ui.mapOpacity || 90) / 100;
      tools.innerHTML = hide
        ? ib('mapToggle', 'map', '展开小地图')
        : ib('nav', 'bookmark', '书签与小地图设置') + ib('mapToggle', 'minus', '收起小地图');
    }
    function draw(g, c, opt) {
      if (wrap.hidden || map.hidden || ui.view !== 'plane') return;
      const w = map.clientWidth,
        h = map.clientHeight;
      if (w < 1 || h < 1) return;
      if (owner !== e.sc || base.width !== w || base.height !== h || theme !== opt.t) {
        owner = e.sc;
        theme = opt.t;
        map.width = base.width = w;
        map.height = base.height = h;
        const geo = owner.visible.filter((o) => !['text', 'dimension', 'note'].includes(o.kind));
        const b = base.getContext('2d'),
          t = opt.t;
        b.fillStyle = t.paper;
        b.fillRect(0, 0, w, h);
        target = L.camera(L.fit(geo, w, h, 7, e.sc.level.grid), w, h);
        for (const o of geo) {
          const p = target.screen([o.x, o.y]);
          b.strokeStyle = b.fillStyle = o.color || t.edge;
          if (o.kind === 'instance') {
            b.fillRect(p[0] - 1, p[1] - 1, 2, 2);
            continue;
          }
          if (o.w * target.z < 1 && o.h * target.z < 1) continue;
          const path = new Path2D(L.path(L.vertices(o).map(target.screen), !L.open(o)));
          b.lineWidth = L.clamp(target.z * (o.thickness || 0.3), 0.6, 2);
          b.stroke(path);
        }
      }
      const ctx = map.getContext('2d');
      ctx.drawImage(base, 0, 0);
      const [l, t] = target.screen([c.view.l, c.view.t]),
        [r, b] = target.screen([c.view.r, c.view.b]);
      const x = L.clamp(l, 1, w - 2),
        y = L.clamp(t, 1, h - 2),
        dx = L.clamp(r, 1, w - 1) - x,
        dy = L.clamp(b, 1, h - 1) - y;
      ctx.fillStyle = opt.t.blue + '1c';
      ctx.strokeStyle = opt.t.blue;
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, y, dx, dy);
      ctx.strokeRect(x, y, dx, dy);
    }
    const at = (ev) => {
      const b = map.getBoundingClientRect();
      return target.world([ev.clientX - b.left, ev.clientY - b.top]);
    };
    map.onpointerdown = (ev) => {
      if (!target) return;
      ev.preventDefault();
      map.setPointerCapture(ev.pointerId);
      e.rememberPosition();
      const [x, y] = at(ev),
        c = e.camera();
      const within = x >= c.view.l && x <= c.view.r && y >= c.view.t && y <= c.view.b;
      drag = { id: ev.pointerId, x: within ? c.x - x : 0, y: within ? c.y - y : 0, start: [x, y], c };
    };
    map.onpointermove = (ev) => {
      if (drag?.id !== ev.pointerId) return;
      const [x, y] = at(ev);
      drag.moved = true;
      e.setPose({ x: x + drag.x, y: y + drag.y, z: drag.c.z });
    };
    map.onpointerup = (ev) => {
      if (ev.pointerId !== drag?.id) return;
      if (!drag.moved) {
        const [x, y] = at(ev);
        e.setPose({ x, y, z: drag.c.z });
      }
      drag = null;
      e.render();
    };
    map.onpointercancel = () => {
      if (drag) {
        const { x, y, z } = drag.c;
        e.setPose({ x, y, z });
        ui.pastViews.pop();
        drag = null;
      }
    };
    const sites = () => e.sc.d.bookmarks.filter((r) => r.levelId === ui.levelId);
    function navigation() {
      const root = dialog('关卡导航', ''),
        body = root.querySelector('.ld-content');
      const render = () => {
        body.innerHTML =
          (e.navExtra?.() || '') +
          row(btn('fit', '适应本层', 'fit'), btn('back', '上个位置', 'back'), btn('find', '查找', 'search')) +
          row(
            btn('filter', '筛选与批量编辑', 'sliders'),
            btn('versions', '关卡快照', 'copy'),
            btn('bars', '快捷栏', 'grid')
          ) +
          section(
            '空间书签',
            primary('save', '记住这里', 'bookmark') +
              sites()
                .map((r) =>
                  row(
                    btn('jump', r.name, 'pin', r.id, 'ld-wide-btn'),
                    ib('forget', 'remove', '删除书签', r.id, 'danger')
                  )
                )
                .join('')
          ) +
          section(
            '小地图',
            row(
              btn('toggleMap', collapsed() ? '展开小地图' : '收起小地图', 'map'),
              select(
                'size',
                '宽度',
                [
                  [110, '110 px'],
                  [150, '150 px'],
                  [210, '210 px'],
                  [280, '280 px']
                ].map(([a, b]) => [String(a), b]),
                String(ui.mapSize || 150)
              )
            ) + field('opacity', '不透明度 %', ui.mapOpacity || 90, 'number', 'min="15" max="100"')
          ) +
          row(
            btn('settings', '关卡设置', 'sliders'),
            btn('outputs', '导出图纸', 'map'),
            btn('levelTask', 'AI 任务', 'json'),
            btn('newFloor', '空间层', 'add')
          );
      };
      const exit = (key) => () => {
        root.close();
        actions[key]();
      };
      bind(
        body,
        {
          quick: (key) => {
            root.close();
            actions[key]?.();
          },
          find: exit('find'),
          back: exit('back'),
          settings: exit('settings'),
          outputs: exit('outputs'),
          levelTask: exit('levelTask'),
          newFloor: exit('newFloor'),
          filter: exit('filterObjects'),
          bars: exit('bars'),
          versions: exit('versions'),
          fit: () => {
            root.close();
            e.rememberPosition();
            e.fit([]);
            e.render();
          },
          save: () =>
            L.request('保存书签', '名称', e.sc.floor.name + ' ' + (sites().length + 1), (name) => {
              const { x, y, z } = e.camera();
              e.edit(
                (d) =>
                  d.bookmarks.push({ id: L.id(), levelId: ui.levelId, floorId: ui.floorId, name, x, y, z }),
                '已保存书签',
                false
              );
              render();
            }),
          jump: (id) => {
            const r = sites().find((a) => a.id === id);
            root.close();
            e.go(r.levelId, r.floorId, [], true);
            e.setPose({ x: r.x, y: r.y, z: r.z });
          },
          forget: (id) => {
            e.edit(
              (d) => {
                d.bookmarks = d.bookmarks.filter((a) => a.id !== id);
              },
              '已移除书签',
              false
            );
            render();
          },
          toggleMap: () => {
            actions.mapToggle();
            render();
          }
        },
        {
          size: (v) => {
            ui.mapSize = +v;
            ui.mapHidden = false;
            refresh();
            e.invalidate();
          },
          opacity: (v) => {
            ui.mapOpacity = v;
            refresh();
          }
        }
      );
      render();
    }
    function find() {
      const sc = e.sc,
        d = sc.d,
        floors = L.byId(d.floors),
        levels = L.byId(d.levels);
      const rows = d.levels.map((r) => ({
        name: r.name,
        tag: '关卡',
        run: () => e.go(r.id, undefined, [], true)
      }));
      for (const o of d.objects) {
        const f = floors.get(o.floorId);
        if (!f) continue;
        const primary = sc.name(o),
          def = sc.items.get(o.capsuleId);
        rows.push({
          name: primary,
          extra: [def?.title, ...(def?.tags || []), o.notes].join(' '),
          tag: levels.get(f.levelId).name + ' · ' + f.name + ' · ' + L.kinds[o.kind],
          run: () => e.locate(o.id)
        });
      }
      for (const p of d.passages)
        rows.push({
          name: p.name,
          tag: '通路 · ' + levels.get(p.levelId).name,
          run: () => {
            e.go(p.levelId, undefined, [], true);
            e.switchView('topology', p.id);
          }
        });
      for (const p of d.portals)
        rows.push({
          name: p.name,
          tag: '出入口 · ' + levels.get(p.levelId).name,
          run: () => {
            e.go(p.levelId, p.floorId, [], true);
            e.setPose({ x: p.x, y: p.y, z: e.camera().z });
          }
        });
      e.searchExtra?.(rows);
      const root = dialog(
        '查找关卡内容',
        '<input type="search" class="field-input" aria-label="查找关卡内容" placeholder="关卡、区域、实例或通路"><div class="ld-results"></div>'
      );
      const search = root.querySelector('input'),
        body = root.querySelector('.ld-results');
      const render = () => {
        const q = search.value.trim().toLowerCase().split(/\s+/),
          list = [];
        for (const [i, r] of rows.entries()) {
          const phrase = [r.name, r.extra, r.tag].join(' ').toLowerCase();
          if (q.every((term) => phrase.includes(term)))
            list.push(btn('jump', r.name + ' · ' + r.tag, 'pin', i, 'ld-wide-btn'));
          if (list.length >= 80) break;
        }
        body.innerHTML = list.join('') || note('没有匹配的内容。');
      };
      bind(
        root,
        {
          jump: (i) => {
            root.close();
            rows[+i].run();
          }
        },
        {}
      );
      search.oninput = render;
      search.onkeydown = (ev) => {
        if (ev.key === 'Enter' && !ev.isComposing) {
          ev.preventDefault();
          body.querySelector('button')?.click();
        }
      };
      render();
      search.focus();
    }
    const schemes = () => e.sc.d.schemes.filter((r) => r.floorId === ui.floorId);
    function save() {
      L.request('保存图层显示方案', '方案名', e.sc.floor.name + ' ' + (schemes().length + 1), (name) => {
        const states = e.sc.layers.map((l) => ({
          id: l.id,
          hidden: ui.solo ? ui.solo !== l.id : !!l.hidden,
          opacity: l.opacity ?? 1
        }));
        e.edit(
          (d) => d.schemes.push({ id: L.id(), name, levelId: ui.levelId, floorId: ui.floorId, states }),
          '已保存图层显示方案',
          false
        );
      });
    }
    hook(
      e,
      'layerExtras',
      () =>
        section(
          '显示方案',
          btn('newScheme', '保存当前显示', 'add') +
            schemes()
              .map((a) =>
                row(
                  btn('scheme', a.name, 'layers', a.id),
                  ib('removeScheme', 'remove', '删除方案', a.id, 'danger')
                )
              )
              .join(''),
          true
        ),
      'html'
    );
    Object.assign(actions, {
      find,
      nav: navigation,
      newScheme: save,
      mapToggle: () => {
        ui.mapHidden = !collapsed();
        refresh();
        e.invalidate();
      },
      removeScheme: (id) =>
        e.edit(
          (d) => {
            d.schemes = d.schemes.filter((r) => r.id !== id);
          },
          '已移除方案',
          false
        ),
      scheme: (id) => {
        const a = schemes().find((r) => r.id === id);
        ui.solo = '';
        e.edit(
          () =>
            a.states.forEach((r) => {
              const l = e.sc.layerMap.get(r.id);
              if (l) {
                l.hidden = r.hidden;
                l.opacity = r.opacity;
              }
            }),
          '已应用图层显示方案'
        );
      }
    });
    e.modes = () =>
      ib('find', 'search', '查找关卡内容 · ⌘ / Ctrl + K') +
      ib('filterObjects', 'sliders', '筛选与批量编辑') +
      ib('nav', 'bookmark', '关卡导航与书签');
    hook(e, 'renderExtra', refresh);
    hook(e, 'paintExtra', draw);
    hook(e, 'resetExtra', () => {
      owner = target = null;
      wrap.hidden = true;
    });
    new ResizeObserver(() => {
      if (e.active() && e.sc) {
        refresh();
        e.invalidate();
      }
    }).observe(e.stage);
  }
  L.modules.push(install);
})();
