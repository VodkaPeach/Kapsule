'use strict';
(() => {
  const U = window.UID,
    { $, esc, touch: T, uid } = K;
  const sizes = ['w', 'h', 'font', 'hitW', 'hitH'];
  const limits = ['minW', 'minH', 'maxW', 'maxH', 'stroke', 'radius', 'limit'];
  function commands(E) {
    const { s, host, draw, refresh, redraw, row, main, fit, selected, pick, show, commit, setScope } = E;
    const toast = host.toast;
    function change(k, value) {
      s[k] = value;
      if (k === 'game') setScope(value ? 'scene' : 'base');
      if (k === 'sheet' || k === 'plan') s.selected = [];
      if (k === 'input' && value !== 'touch') s.selected = s.selected.filter((id) => row(id)?.n.hud);
      if (k === 'device') s.rotated = false;
      if (k === 'device' || k === 'plan') fit();
      if (k === 'scope') setScope(value);
      draw();
    }
    function issues() {
      const { c, rows, mapping, d } = E,
        found = [];
      const keys = new Set(rows.flatMap(({ n }) => (n.hud ? [] : T.keys(n))));
      const recommended = U.find(c.state.controls.plans, c.sheet.recommendedId);
      const title = (n) => n.label || n.type;
      if (c.game && !c.scene)
        found.push(c.game.name + ' 尚未接入「' + c.scheme.name + '」，当前沿用通用操作。');
      if (recommended && recommended !== c.scheme) {
        const counts = new Map();
        for (const { n } of rows) if (!n.hud) counts.set(n.type, (counts.get(n.type) || 0) + 1);
        for (const n of recommended.nodes || [])
          if (!n.hud) {
            const remaining = counts.get(n.type) || 0;
            if (!remaining) found.push('与推荐搭配相比，缺少' + title(n) + '（' + n.type + '）。');
            else counts.set(n.type, remaining - 1);
          }
      }
      for (const r of mapping.rows)
        if (r.platform === 'touch') {
          for (const k of r.keys)
            if (!keys.has(k)) found.push(K.describe(mapping, r) + ' 找不到控件或槽位 ' + k + '。');
          for (const id of r.targets)
            if (!K.role(c.state, mapping.item(id))) found.push('绑定目标不可用 · ' + mapping.title(id));
        }
      const bg = U.background(c, true);
      if (bg && !mapping.controls.media?.[bg.id])
        found.push('缺少底图 · ' + (mapping.controls.missing?.[bg.id] || bg.id));
      for (const { a } of rows) {
        if (!E.onScreen(a)) continue;
        if (a.icon && !mapping.controls.media?.[a.icon]) found.push(title(a) + ' 缺少图片。');
        const [left, top, right, bottom] = U.bounds(a);
        if (
          left < d.left - 0.01 ||
          right > d.w - d.right + 0.01 ||
          top < d.top - 0.01 ||
          bottom > d.h - d.bottom + 0.01
        )
          found.push(title(a) + ' 超出安全区。');
      }
      return found;
    }
    function canEdit(n, keys) {
      if (!n) return false;
      if (row(E.key(n))?.a.world && keys.some((k) => k === 'x' || k === 'y')) {
        toast('位置跟随目标，请到空间位置调整偏移');
        return false;
      }
      if (row(E.key(n))?.a.arranged && keys.some((k) => k === 'x' || k === 'y')) {
        toast('位置由父容器的自动布局决定');
        return false;
      }
      if (row(E.key(n))?.a.locked && !keys.includes('locked')) {
        toast('请先解锁图层或父容器');
        return false;
      }
      const masked = U.mask(E.c, n, keys, s.scope);
      if (masked) {
        s.masked = masked;
        toast('当前值由「' + U.range[masked] + '」覆盖');
        redraw();
        host.reveal('right');
        return false;
      }
      return true;
    }
    function apply(changes) {
      if (!changes.length || changes.some(([n, v]) => !canEdit(n, Object.keys(v)))) return false;
      commit((c) => {
        for (const [n, v] of changes) U.edit(c, n, v, s.scope);
      });
      return true;
    }
    function patch(key, value, n = main()) {
      if (!n) return;
      const a = row(E.key(n)).a;
      const change = { [key]: value };
      if (
        typeof value === 'number' &&
        (!Number.isFinite(value) ||
          (sizes.includes(key) && value <= 0) ||
          (limits.includes(key) && value < 0) ||
          (key === 'alpha' && (value < 0 || value > 100)))
      ) {
        toast('请核对数值范围');
        return redraw();
      }
      if (a.ratio && key === 'w') change.h = (value * a.h) / a.w;
      if (a.ratio && key === 'h') change.w = (value * a.w) / a.h;
      if (['anchor', 'relative', 'scale'].includes(key)) Object.assign(change, { x: a.x, y: a.y });
      apply([[n, change]]);
    }
    function insert(type, point, capsuleId) {
      const d = E.d,
        n = U.createNode(type, d);
      const { left, right, top, bottom, w, h } = d;
      const presets = {
        血条: [left + 16 + n.w / 2, top + 16 + n.h / 2, 0],
        氧气条: [left + 16 + n.w / 2, top + 72 + n.h / 2, 0],
        地图: [w - right - 16 - n.w / 2, top + 16 + n.h / 2, 2],
        道具栏: [w / 2, h - bottom - 16 - n.h / 2, 7],
        固定摇杆: [left + 24 + n.w / 2, h - bottom - 24 - n.h / 2, 6],
        圆形: [w - right - 48 - n.w / 2, h - bottom - 56 - n.h / 2, 8]
      };
      if (point) Object.assign(n, point);
      else if (Object.hasOwn(presets, type)) [n.x, n.y, n.anchor] = presets[type];
      if (capsuleId) n.capsuleId = capsuleId;
      if (!n.hud && s.page) {
        s.page = '';
        host.toast('已在游戏画面添加共享控件，可在页面设置中限定底层操作');
      }
      if (!n.hud) s.input = 'touch';
      Object.assign(s, { selected: [n.id], pending: null, mode: 'select', tab: 'layers' });
      host.dismiss();
      commit((c) => U.add(c, n, s.scope));
    }
    function place(type, capsuleId) {
      s.pending = { type, capsuleId };
      s.mode = 'select';
      host.dismiss();
      refresh();
    }
    function capsule(id, point) {
      const it = E.mapping.item(id);
      if (!it) return;
      const current = E.c;
      K.form(
        '展示「' + it.title + '」',
        K.choice(
          'format',
          '展示形式',
          [...U.forms, ...current.design.uiComponents.map((d) => ['component:' + d.id, '组件 · ' + d.name])],
          '横条'
        ),
        (data) => {
          if (E.c !== current) return '场景已更改，请重新选择';
          if (data.format.startsWith('component:')) {
            E.actions.placeComponent(data.format.slice(10), null, point, id);
            return;
          }
          if (point) insert(data.format, point, id);
          else place(data.format, id);
        },
        [['ok', point ? '放入画面' : '点选位置']]
      );
    }
    function duplicate() {
      const picked = selected();
      if (!picked.length) return;
      const ids = new Map(picked.map((r) => [r.id, uid()]));
      const groups = new Map(),
        placements = new Map();
      commit((c) => {
        for (const { n, a } of picked) {
          const copy = structuredClone(n);
          Object.assign(copy, {
            id: ids.get(E.key(n)),
            label: (a.label || n.type) + ' · 副本',
            locked: false,
            ref: { ...E.d }
          });
          for (const k of U.properties) if (k in a && !['locked', 'z', 'label'].includes(k)) copy[k] = a[k];
          copy.x += 16;
          copy.y += 16;
          delete copy.z;
          delete copy.overrides;
          if (copy.placementId) {
            if (!placements.has(copy.placementId)) placements.set(copy.placementId, uid());
            copy.placementId = placements.get(copy.placementId);
            copy.ownProps = [...new Set([...(copy.ownProps || []), 'label'])];
          }
          if (copy.parentId && ids.has(E.parentKey(n))) copy.parentId = ids.get(E.parentKey(n));
          if (copy.group) {
            if (!groups.has(copy.group)) groups.set(copy.group, uid());
            copy.group = groups.get(copy.group);
          }
          U.add(c, copy, s.scope);
        }
        s.selected = [...ids.values()];
      });
    }
    function remove() {
      const picked = selected();
      if (!picked.length || picked.some((r) => r.a.locked)) return toast('请选择未锁定的图层');
      const keys = new Set(picked.filter((r) => !r.n.hud).flatMap((r) => T.keys(r.n)));
      const bindings = E.c.scheme.bindings.filter(
        (b) => b.platform === 'touch' && K.variants(b).some((v) => v.keys.some((k) => keys.has(k)))
      );
      if (
        !confirm(
          '从全部场景删除 ' +
            picked.length +
            ' 个图层及 ' +
            bindings.length +
            ' 条关联映射？仅在此处隐藏可保留绑定。'
        )
      )
        return;
      commit((c) => {
        for (const { n } of picked) U.remove(c, n);
        c.scheme.bindings = c.scheme.bindings.filter((b) => !bindings.includes(b));
        s.selected = [];
      });
    }
    function align(mode) {
      const x = ['L', 'R', 'X', 'spaceX'].includes(mode),
        axis = x ? 'x' : 'y',
        size = x ? 'w' : 'h';
      const list = selected().map(({ a, n }) => {
        const [left, top, right, bottom] = U.bounds(a);
        return { n, a: { x: a.x, y: a.y, w: right - left, h: bottom - top } };
      });
      if (!list.length) return;
      const safe = U.viewport(E.d, {});
      const start = list.length === 1 ? safe[axis] : Math.min(...list.map((r) => r.a[axis] - r.a[size] / 2));
      const end =
        list.length === 1 ? start + safe[size] : Math.max(...list.map((r) => r.a[axis] + r.a[size] / 2));
      const space = (end - start - list.reduce((sum, r) => sum + r.a[size], 0)) / (list.length - 1);
      let p = start;
      apply(
        list
          .sort((a, b) => a.a[axis] - b.a[axis])
          .map(({ n, a }) => {
            const v = mode.startsWith('space')
              ? p + a[size] / 2
              : ['L', 'T'].includes(mode)
                ? start + a[size] / 2
                : ['R', 'B'].includes(mode)
                  ? end - a[size] / 2
                  : (start + end) / 2;
            p += a[size] + space;
            return [n, { [axis]: v }];
          })
      );
    }
    const actions = {
      example() {
        E.cancel();
        host.commit((live) => Object.assign(s, U.sample(live)));
        Object.assign(s, {
          input: 'touch',
          image: 'game',
          tab: 'layers',
          rotated: false,
          page: '',
          flowPick: '',
          wire: false,
          pending: null,
          mode: 'select'
        });
        host.dismiss();
        fit();
        draw();
      },
      mode(id) {
        s.mode = id;
        s.pending = null;
        refresh();
      },
      toggle(id) {
        s[id] = !s[id];
        refresh();
      },
      tab(id) {
        s.tab = id;
        redraw();
        $('#ui-left').scrollTop = 0;
      },
      cancel() {
        s.pending = null;
        refresh();
      },
      drawer(id) {
        host.reveal(id);
      },
      pick(id, e) {
        show([id], s.multi || e.shiftKey || e.metaKey || e.ctrlKey);
        if (!s.multi) host.reveal('right');
      },
      insert(id) {
        insert(id);
      },
      piece(id) {
        place(id);
      },
      capsule(id) {
        capsule(id);
      },
      hide(id) {
        const r = row(id);
        if (r) patch('hidden', !r.a.hidden, r.n);
      },
      lock(id) {
        const r = row(id);
        if (r) patch('locked', !r.a.locked, r.n);
      },
      rotate() {
        s.rotated = !s.rotated;
        fit();
        draw();
      },
      scope(id) {
        setScope(id);
        draw();
      },
      anchor(id) {
        patch('anchor', +id);
      },
      full() {
        E.area.classList.toggle('ui-full');
        fit();
        refresh();
      },
      player() {
        s.player = !s.player;
        if (!s.player && s.scroll) {
          delete s.scroll;
          E.adapt();
        }
        s.pending = null;
        fit();
        refresh();
      },
      fit,
      zoom(id) {
        E.zoom(Math.pow(1.18, +id));
      },
      mapping(id) {
        E.sync();
        const n = row(id || s.selected[0])?.n;
        K.ui.multi = n ? [E.key(n)] : [];
        K.show('touch', null, E.key(n) || '');
      },
      order(id) {
        if (!canEdit(main(), ['z'])) return;
        commit((c) => U.reorder(c, main(), Number(id), s.scope));
      },
      group() {
        const group = main()?.group ? '' : uid();
        if (group && selected().length < 2) return toast('请先多选需要组合的图层');
        if (selected().some((r) => r.a.locked)) return toast('请先解锁图层');
        commit(() => {
          for (const { n } of selected()) n.group = group;
        });
      },
      noIcon() {
        patch('icon', '');
      },
      revert(id) {
        commit((c) => U.clear(c, main(), s.scope, id));
      },
      locate(id) {
        host.locate(id);
      },
      align,
      duplicate,
      remove,
      checks() {
        const rows = issues();
        K.form(
          '当前画面检查',
          `<p>${esc(E.c.game?.name || '通用')} · ${esc(E.c.sheet.name)} · ${esc(E.c.scheme.name)} · ${E.d.w} × ${E.d.h}</p>` +
            (rows.length
              ? '<ul>' + rows.map((r) => '<li>' + esc(r) + '</li>').join('') + '</ul>'
              : '<p>未发现缺失的控件、图片、绑定目标或安全区越界。</p>') +
            '<p class="section-note">用组合检查核对不同场景的文字、遮挡和触控范围。实际触达需在设备上体验。</p>',
          (d, k) => {
            if (k === 'audit') E.actions.audit();
          },
          [
            ['audit', '组合检查'],
            ['ok', '完成']
          ]
        );
      }
    };
    const settings = {
      capsule(id) {
        const n = main();
        if (n)
          commit(() => {
            if (id) n.capsuleId = id;
            else delete n.capsuleId;
          });
      },
      format(type) {
        if (main()?.hud)
          commit(() => {
            main().type = type;
          });
      },
      parent(id) {
        const n = main(),
          parent = row(id)?.n;
        let depth = 0;
        for (let p = parent; p; p = p.parentId && U.find(U.nodeOwner(E.c, n).nodes, p.parentId))
          if (p === n || ++depth > 32) {
            toast('容器不能嵌套自身或超过 32 层');
            return draw();
          }
        commit((c) => U.parent(c, n, parent));
      }
    };
    Object.assign(E, { actions, settings, change, apply, patch, insert, place, capsule, issues, canEdit });
    U.management(E);
    function click(e) {
      const el = e.target.closest('[data-ui]');
      if (el && !el.disabled) actions[el.dataset.ui]?.(el.dataset.id, e);
    }
    function input(e) {
      const el = e.target,
        key = el.dataset.uiField,
        setting = el.dataset.uiSetting;
      if (key) {
        const v = el.type === 'number' ? el.valueAsNumber : el.type === 'checkbox' ? el.checked : el.value;
        patch(key, v);
      } else if (setting) {
        if (settings[setting]) settings[setting](el.value);
        else change(setting, el.value);
      }
    }
    for (const root of [E.area, $('#ui-tools')]) {
      root.addEventListener('click', click);
      root.addEventListener('change', input);
      root.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.matches('input[data-ui-field]')) {
          e.preventDefault();
          e.target.blur();
        }
      });
    }
    $('#ui-left').addEventListener('input', (e) => {
      if (e.target.id === 'ui-query') {
        s.search = e.target.value;
        $('#ui-catalogue').innerHTML = E.catalogue();
      }
    });
  }
  U.commands = commands;
})();
