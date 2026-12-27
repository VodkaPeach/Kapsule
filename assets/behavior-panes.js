'use strict';
(() => {
  const B = window.SB,
    { btn, ib, on, select, check, form, note, pairs, fill, row } = B,
    { esc, $ } = K;
  const chartIcon = (m) => ({ state: 'route', tree: 'layers', rules: 'list', sequence: 'clock' })[B.chartType(m)];
  const drag = (k, id) => 'draggable="true" data-sb-move="' + k + '" data-id="' + esc(id) + '"';
  const focus = (k, id) => 'data-kind="' + esc(k) + '" data-object="' + esc(id) + '"';
  const blank = () => ({ ids: new Set(), kind: '', id: '', x: 0, y: 0, zoom: 1 });
  const zoomBar = (z, cmd = 'chartZoom') =>
    '<div class="sb-seg sb-scale">' +
    btn(cmd, '−', '', '0.8', '', '缩小') +
    btn(cmd, Math.round(z * 100) + '%', '', '1', '', '实际大小') +
    btn(cmd, '+', '', '1.25', '', '放大') +
    '</div>';
  const scroller = (body) => '<div class="sb-chart-scroll" data-scroll tabindex="0">' + body + '</div>';
  const sheet = (content, w, h, z) =>
    scroller(
      '<div class="sb-sheet-wrap" style="width:' +
        w * z +
        'px;height:' +
        h * z +
        'px"><div class="sb-sheet" style="width:' +
        w +
        'px;height:' +
        h +
        'px;transform:scale(' +
        z +
        ')">' +
        content +
        '</div></div>'
    );
  function stateSheet(e, m, v) {
    const sc = B.scene(e.d, m.id),
      map = new Map();
    if (!sc.states.length) return note('图中还没有状态。');
    const left = Math.min(...sc.states.map((a) => a.x)) - 24,
      top = Math.min(...sc.states.map((a) => a.y)) - 24;
    let w = 0,
      h = 0;
    const cards = sc.states.map((n) => {
      const x = n.x - left,
        y = n.y - top;
      w = Math.max(w, x + 210);
      h = Math.max(h, y + 106);
      map.set(n.id, [x + 90, y + 34]);
      return (
        '<button type="button" data-sb="refPick" data-val="' +
        esc(n.id) +
        '" ' +
        focus('states', n.id) +
        ' class="sb-card ' +
        on(v.id === n.id) +
        '" style="left:' +
        x +
        'px;top:' +
        y +
        'px"><small>' +
        esc(n.id === m.initialId ? '初始状态' : n.final ? '结束状态' : '状态') +
        '</small><strong>' +
        esc(n.name) +
        '</strong><small>' +
        esc(n.description || n.notes || '') +
        '</small></button>'
      );
    });
    const paths = sc.transitions.map((t) => {
      const [x, y] = map.get(t.from),
        [a, b] = map.get(t.to);
      if (x === a && y === b) return '';
      return (
        '<path d="M' +
        x +
        ',' +
        y +
        ' L' +
        a +
        ',' +
        b +
        '"/><text x="' +
        (x + a) / 2 +
        '" y="' +
        ((y + b) / 2 - 6) +
        '">' +
        esc(B.trigger(sc, t)) +
        '</text>'
      );
    });
    return sheet(
      '<svg class="sb-wire" width="' + w + '" height="' + h + '">' + paths.join('') + '</svg>' + cards.join(''),
      w,
      h,
      v.zoom
    );
  }
  function install(e) {
    const { ui, actions: A, changes: C, host } = e,
      root = $('#sb-chart'),
      ref = $('#sb-reference'),
      tabs = $('#sb-tabs'),
      panes = $('#sb-panes');
    e.views = {};
    e.moves = {};
    const current = (id) => B.find(e.machines, id);
    const state = (id) => {
      if (!ui.chartViews.has(id)) ui.chartViews.set(id, blank());
      return ui.chartViews.get(id);
    };
    const scroll = (el) => el.querySelector('.sb-chart-scroll');
    function rememberChart() {
      if (!e.machine) return;
      const v = state(ui.machineId),
        box = scroll(root);
      if (e.view && box) {
        v.x = box.scrollLeft;
        v.y = box.scrollTop;
      } else if (!e.view) {
        v.selection = [[...ui.ids], [...ui.lines], ui.mark];
        v.view = ui.view;
      }
      if (ui.run?.log.length)
        ui.lastTrace = {
          planId: ui.planId,
          machineId: ui.machineId,
          name: e.machine.name,
          steps: B.traceOf(e.sc, ui.run)
        };
    }
    function resetCharts() {
      sheetCache = null;
      for (const [id, v] of ui.chartViews) {
        v.result = null;
        v.trial = null;
        v.model = null;
        if (e.d.machines.find((m) => m.id === id)?.kind !== 'rules') v.inputs = new Map();
        else if (v.inputs)
          for (const [key] of v.inputs) if (!e.d.behaviorColumns.some((c) => c.id === key)) v.inputs.delete(key);
      }
    }
    function syncChart() {
      e.v = state(ui.machineId);
      if (ui.split && !current(ui.split.id)) ui.split = null;
      const known = B.byId(e.d.machines);
      ui.tabs = ui.tabs.filter((id) => known.has(id));
      ui.pins = ui.pins.filter((id) => ui.tabs.includes(id));
      if (ui.machineId && !ui.tabs.includes(ui.machineId) && ui.closedTab !== ui.machineId)
        ui.tabs.push(ui.machineId);
      const v = e.v;
      e.chartKind = v.kind;
      e.chartItem = e.view && e.d[v.kind]?.find?.((r) => r.id === v.id && r.machineId === ui.machineId);
      if (!e.chartItem) e.chartKind = '';
      if (e.view) {
        if (v.ids.size) {
          const visible = new Set(
            (e.d[v.kind] || []).filter((r) => r.machineId === ui.machineId).map((r) => r.id)
          );
          v.ids = new Set([...v.ids].filter((id) => visible.has(id)));
        }
        e.view.sync?.();
      }
    }
    // Keep the large, mostly static drawing in place when only the viewport or selection changed.
    let sheetCache;
    function drawChart() {
      const v = e.v,
        changed = root._scope !== ui.machineId,
        table = e.machine.kind === 'rules';
      const key = JSON.stringify([
        v.query,
        v.sort,
        v.desc,
        v.group,
        v.enabled,
        v.byGroup,
        v.page,
        v.compare,
        table ? v.ids.size : 0
      ]);
      if (
        !changed &&
        root._markup != null &&
        sheetCache?.design === e.d &&
        sheetCache.key === key &&
        sheetCache.result === v.result &&
        sheetCache.trial === v.trial &&
        sheetCache.trace === ui.lastTrace
      ) {
        const { elements, ids, content } = sheetCache;
        for (const id of new Set([...ids, ...v.ids])) {
          const el = elements.get(id);
          if (!el) continue;
          const active = v.ids.has(id);
          el.classList.toggle('is-on', active);
          const checkbox = table && el.querySelector('[name=ruleTick]');
          if (checkbox) checkbox.checked = active;
        }
        sheetCache.ids = new Set(v.ids);
        if (content && v.zoom !== sheetCache.zoom) {
          if (table) content.style.zoom = v.zoom;
          else {
            content.style.transform = 'scale(' + v.zoom + ')';
            content.parentElement.style.width = parseFloat(content.style.width) * v.zoom + 'px';
            content.parentElement.style.height = parseFloat(content.style.height) * v.zoom + 'px';
          }
          sheetCache.zoom = v.zoom;
        }
        return;
      }
      root._markup = null;
      e.replace(root, e.view.html(e.machine, v, false), ui.machineId);
      const elements = new Map();
      for (const el of root.querySelectorAll('[data-object]')) {
        const target = el.closest('.sb-card,.sb-time-item,tr');
        if (target) elements.set(el.dataset.object, target);
      }
      sheetCache = {
        design: e.d,
        key,
        result: v.result,
        trial: v.trial,
        trace: ui.lastTrace,
        ids: new Set(v.ids),
        zoom: v.zoom,
        elements,
        content: root.querySelector('.sb-sheet,.sb-rule-grid')
      };
      if (changed) {
        const box = scroll(root);
        if (box) {
          box.scrollLeft = v.x;
          box.scrollTop = v.y;
        }
      }
    }
    function openTab(id) {
      const m = B.find(e.d.machines, id);
      if (!m) return;
      ui.closedTab = '';
      if (id !== ui.machineId) {
        e.goto(m.planId, id, true);
        if (!e.view) {
          ui.view = e.v.view || 'graph';
          e.select(...(e.v.selection || []));
        }
      } else e.render();
    }
    function pickChart(k, id, multi = false, locate = false, reveal = false) {
      if (!e.view) return;
      const v = e.v;
      if (k === 'behaviorCells') {
        const cell = B.find(e.d.behaviorCells, id);
        k = 'behaviorRows';
        id = cell?.rowId;
        v.col = cell?.columnId;
      }
      if (k === 'behaviorPorts') {
        A.details('machine');
        return;
      }
      if (k === 'behaviorArgs') {
        const a = B.find(e.d.behaviorArgs, id);
        if (a?.nodeId) {
          id = a.nodeId;
          k = 'behaviorNodes';
        } else return;
      }
      if (!id || !B.chartRows.includes(k) || !B.find(e.d[k], id)) return;
      if (!multi || v.kind !== k) v.ids = new Set();
      if (v.ids.has(id)) {
        v.ids.delete(id);
        id = [...v.ids].at(-1) || '';
      } else v.ids.add(id);
      v.id = id;
      v.kind = k;
      ui.detail = '';
      ui.filter = '';
      if (ui.split?.link && ui.split.id === ui.machineId)
        Object.assign(ui.split.v, { id, kind: k, ids: new Set(v.ids) });
      if (reveal) host.reveal('right');
      e.draw();
      if (locate || ui.split?.link) locateIn(locate ? root : ref, id);
    }
    function locateIn(panel, id) {
      const el = [...panel.querySelectorAll('[data-object]')].find((a) => a.dataset.object === id);
      if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    function panesView() {
      tabs.hidden = !e.machine;
      if (!e.machine) {
        ref.hidden = true;
        return;
      }
      const charts = B.byId(e.d.machines);
      const content = ui.tabs
        .map((id) => {
          const m = charts.get(id),
            pinned = ui.pins.includes(id),
            active = id === ui.machineId;
          return (
            '<div class="sb-tab ' +
            on(active) +
            '" ' +
            drag('tabs', id) +
            '>' +
            btn(
              'switchChart',
              B.short(m.name, 16),
              pinned ? 'star' : chartIcon(m),
              id,
              'sb-plain',
              B.chartNames[B.chartType(m)] + ' · ' + m.name
            ) +
            (pinned ? '' : ib('closeTab', 'close', '关闭 ' + m.name, id, 'sb-plain')) +
            '</div>'
          );
        })
        .join('');
      const changed = tabs._scope !== ui.machineId;
      e.replace(
        tabs,
        (ui.trail.length ? ib('chartBack', 'back', '返回上一个位置') : '') +
          '<div class="sb-tab-strip" data-scroll>' +
          content +
          '</div>' +
          ib('newMachine', 'add', '新建图表') +
          fill +
          ib('splitMenu', 'tiles', '分屏对照', '', on(ui.split)) +
          ib('tabMenu', 'more', '标签和图表'),
        ui.machineId
      );
      if (changed) tabs.querySelector('.sb-tab.is-on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const split = ui.split;
      ref.hidden = !split;
      panes.classList.toggle('sb-vertical', split?.direction === 'down');
      panes.classList.toggle('sb-flip', !!split?.flip);
      if (!split) return;
      const m = current(split.id),
        v = split.v,
        view = e.views[B.chartType(m)];
      if (split.link && m.id === ui.machineId && !e.view) v.id = [...ui.ids][0];
      const head =
        '<div class="sb-ref-head" data-scroll>' +
        select('reference', '对照图表', pairs(e.machines), m.id, '', true) +
        zoomBar(v.zoom, 'refZoom') +
        (split.readonly ? ib('splitMenu', 'lock', '仅供对照') : btn('swapPanel', '在此编辑', 'point')) +
        ib('closeSplit', 'close', '退出分屏') +
        '</div>';
      e.replace(ref, head + (view ? view.html(m, v, true) : stateSheet(e, m, v)), m.id);
      if (split.link && m.id === ui.machineId && !e.view && v.id) locateIn(ref, v.id);
    }
    function chooseSplit() {
      const old = ui.split;
      form(
        '分屏对照',
        select(
          'chart',
          '对照图表',
          pairs(e.machines),
          old?.id || e.machines.find((m) => m.id !== ui.machineId)?.id || ui.machineId
        ) +
          select(
            'direction',
            '排列',
            [
              ['right', '左右'],
              ['down', '上下']
            ],
            old?.direction || (B.mini() ? 'down' : 'right')
          ) +
          check('readonly', '对照侧只读', old?.readonly ?? true) +
          check('link', '关联定位同一图表中的选中项', old?.link) +
          check('follow', '同步观察位置', old?.follow),
        (values, cmd) => {
          if (cmd === 'close') return A.closeSplit();
          rememberChart();
          const original = old?.original || {
            id: ui.machineId,
            v: structuredClone(e.v),
            pose: structuredClone(e.pose())
          };
          ui.split = {
            original,
            id: values.chart,
            direction: values.direction,
            flip: old?.flip,
            link: !!values.link,
            follow: !!values.follow,
            readonly: !!values.readonly,
            v: old?.id === values.chart ? old.v : structuredClone(state(values.chart))
          };
          e.draw();
        },
        old
          ? [
              ['ok', '应用'],
              ['close', '退出分屏']
            ]
          : '分屏'
      );
    }
    const zoom = (v, k) => {
      const el = scroll(v === e.v ? root : ref);
      const src = el?.querySelector('.sb-sheet');
      const center = el
        ? [(el.scrollLeft + el.clientWidth / 2) / v.zoom, (el.scrollTop + el.clientHeight / 2) / v.zoom]
        : null;
      v.zoom =
        k === 'fit' && src
          ? Math.min(
              1,
              Math.max(0.1, Math.min(el.clientWidth / src.clientWidth, el.clientHeight / src.clientHeight))
            )
          : k === '1' || k === 'fit'
            ? 1
            : Math.min(2.5, Math.max(0.1, v.zoom * Number(k)));
      e.render();
      const dst = scroll(v === e.v ? root : ref);
      if (center && dst) {
        dst.scrollLeft = k === 'fit' ? 0 : center[0] * v.zoom - dst.clientWidth / 2;
        dst.scrollTop = k === 'fit' ? 0 : center[1] * v.zoom - dst.clientHeight / 2;
      }
    };
    function closeTab(id) {
      if (ui.pins.includes(id)) return;
      const pos = ui.tabs.indexOf(id);
      ui.tabs = ui.tabs.filter((a) => a !== id);
      if (ui.machineId === id) {
        ui.closedTab = id;
        const next = ui.tabs[pos] || ui.tabs.at(-1);
        if (next) return openTab(next);
      }
      e.render();
    }
    e.moves.tabs = (id, to, before) => {
      const list = ui.tabs.filter((x) => x !== id);
      list.splice(list.indexOf(to) + Number(!before), 0, id);
      ui.tabs = list;
      e.render();
    };
    Object.assign(A, {
      switchChart: openTab,
      closeTab,
      chartBack: e.back,
      splitMenu: chooseSplit,
      tabMenu: () => {
        const pinned = ui.pins.includes(ui.machineId);
        form(
          '标签和图表',
          select('chart', '打开图表', pairs(e.machines), ui.machineId) +
            check('pin', '固定当前标签「' + e.machine.name + '」', pinned) +
            select(
              'move',
              '当前标签位置',
              ui.tabs.map((id, i) => [id, '第 ' + (i + 1) + ' 位']),
              ui.machineId
            ),
          (v) => {
            if (!ui.tabs.includes(ui.machineId)) ui.tabs.push(ui.machineId);
            ui.pins = ui.pins.filter((id) => id !== ui.machineId);
            if (v.pin) ui.pins.push(ui.machineId);
            if (v.move && v.move !== ui.machineId)
              e.moves.tabs(ui.machineId, v.move, ui.tabs.indexOf(v.move) < ui.tabs.indexOf(ui.machineId));
            openTab(v.chart);
          },
          '应用'
        );
      },
      closeSplit: () => {
        const { original } = ui.split;
        ui.split = null;
        if (current(original.id)) {
          if (ui.machineId !== original.id) openTab(original.id);
          ui.chartViews.set(original.id, original.v);
          ui.poses.set(original.id, original.pose);
          if (!e.view) e.select(...(original.v.selection || []));
          else e.draw();
          const el = scroll(root);
          if (el) {
            el.scrollLeft = original.v.x;
            el.scrollTop = original.v.y;
          }
        } else e.draw();
      },
      swapPanel: () => {
        const sp = ui.split;
        if (!sp || sp.readonly) return;
        rememberChart();
        const prev = structuredClone(e.v),
          id = ui.machineId,
          next = sp.id;
        const v = sp.v,
          el = scroll(ref);
        if (el) {
          v.x = el.scrollLeft;
          v.y = el.scrollTop;
        }
        Object.assign(sp, { id: ui.machineId, v: prev, flip: !sp.flip });
        if (id !== next) openTab(next);
        ui.chartViews.set(next, v);
        ui.detail = '';
        if (!e.view) e.select(v.id ? [v.id] : v.selection?.[0] || []);
        else e.draw();
        const box = scroll(root);
        if (box) {
          box.scrollLeft = v.x;
          box.scrollTop = v.y;
        }
      },
      refPick: (id, b) => {
        const sp = ui.split;
        const k = b.dataset.kind;
        Object.assign(sp.v, { id, kind: k, ids: new Set([id]) });
        if (sp.link && sp.id === ui.machineId) {
          if (e.view) pickChart(k, id, false, true);
          else {
            e.select([id]);
            e.fit([id]);
          }
        } else e.render();
      },
      chartZoom: (k) => zoom(e.v, k),
      refZoom: (k) => zoom(ui.split.v, k),
      resetView: () => {
        Object.assign(e.v, { result: null, inputs: new Map(), trial: null });
        e.render();
      },
      cloneChart: () =>
        B.ask(
          '复制为独立图',
          '图名',
          e.machine.name + ' 副本',
          (name) => {
            let id;
            if (
              e.edit((d) => {
                id = B.cloneChart(d, ui.machineId, name).m.id;
              })
            )
              openTab(id);
          },
          '复制'
        ),
      chartPick: (id, b, ev) =>
        pickChart(
          b.dataset.kind,
          id,
          ev.shiftKey || ev.metaKey || ev.ctrlKey || ui.multi,
          !!b.closest('#sb-left,#sb-bottom'),
          B.mini() && b.closest('#sb-left')
        ),
      itemRemove: (id, b) => e.remove({ [b.dataset.kind || e.chartKind]: new Set(id ? [id] : e.v.ids) }),
      itemMove: (dir) => {
        const r = e.chartItem,
          k = e.chartKind,
          list = B.rows(e.d, k, ui.machineId).filter((n) => (n.parentId || '') === (r.parentId || '')),
          to = list[list.indexOf(r) + Number(dir)];
        if (to) e.moves[k](r.id, to.id, Number(dir) < 0);
      }
    });
    C.reference = (id) => {
      ui.split.id = id;
      ui.split.v = structuredClone(state(id));
      e.render();
    };
    let dragging, hot;
    function clear() {
      if (hot) delete hot.dataset.drop;
      hot = null;
    }
    for (const type of ['dragstart', 'dragover', 'dragleave', 'drop', 'dragend'])
      e.area.addEventListener(type, (ev) => {
        const b = ev.target.closest('[data-sb-move]');
        if (type === 'dragstart' && b) {
          dragging = { k: b.dataset.sbMove, id: b.dataset.id };
          ev.dataTransfer.setData('text/plain', b.innerText);
          ev.dataTransfer.effectAllowed = 'move';
          return;
        }
        if (!dragging) return;
        if (type === 'dragend') {
          clear();
          dragging = null;
          return;
        }
        if (type === 'dragleave') {
          if (!b?.contains(ev.relatedTarget)) clear();
          return;
        }
        if (!b || b.dataset.sbMove !== dragging.k || b.dataset.id === dragging.id) return;
        ev.preventDefault();
        const k = dragging.k;
        const rect = b.getBoundingClientRect(),
          horizontal =
            k === 'tabs' ||
            k === 'behaviorActors' ||
            k === 'behaviorColumns' ||
            (k === 'behaviorNodes' && e.machine.direction !== 'right' && b.closest('#sb-chart'));
        const p = horizontal ? (ev.clientX - rect.left) / rect.width : (ev.clientY - rect.top) / rect.height;
        const inside = k === 'behaviorNodes' && p > 0.3 && p < 0.7;
        if (type === 'dragover') {
          clear();
          hot = b;
          b.dataset.drop = inside
            ? 'inside'
            : horizontal
              ? p < 0.5
                ? 'left'
                : 'right'
              : p < 0.5
                ? 'top'
                : 'bottom';
        }
        if (type === 'drop') {
          const id = dragging.id;
          clear();
          dragging = null;
          e.moves[k]?.(id, b.dataset.id, p < 0.5, inside);
        }
      });
    let synced;
    panes.addEventListener(
      'scroll',
      (ev) => {
        if (!ui.split?.follow || !ev.target.matches('.sb-chart-scroll') || ev.target === synced) return;
        const src = ev.target,
          dst = scroll(ref.contains(src) ? root : ref);
        if (!dst) return;
        synced = dst;
        dst.scrollLeft =
          (src.scrollLeft / Math.max(1, src.scrollWidth - src.clientWidth)) * (dst.scrollWidth - dst.clientWidth);
        dst.scrollTop =
          (src.scrollTop / Math.max(1, src.scrollHeight - src.clientHeight)) *
          (dst.scrollHeight - dst.clientHeight);
        requestAnimationFrame(() => {
          synced = null;
        });
      },
      true
    );
    e.followPose = (p) => {
      if (!ui.split?.follow || e.view) return;
      const dest = scroll(ref);
      if (!dest) return;
      const box = e.geo().box;
      dest.scrollLeft = ((p.x - box.x) / Math.max(1, box.w)) * dest.scrollWidth - dest.clientWidth / 2;
      dest.scrollTop = ((p.y - box.y) / Math.max(1, box.h)) * dest.scrollHeight - dest.clientHeight / 2;
    };
    const itemActions = (r) =>
      row(
        ib('itemMove', 'up', '前移', '-1'),
        ib('itemMove', 'down', '后移', '1'),
        fill,
        ib('itemRemove', 'remove', '移除' + B.labels[e.chartKind], r.id, 'danger', focus(e.chartKind, r.id))
      );
    const setItem = (fn) => e.edit((d) => fn(B.find(d[e.chartKind], e.chartItem.id), d));
    for (const key of [
      'name',
      'notes',
      'capsuleId',
      'result',
      'draft',
      'protected',
      'seconds',
      'count',
      'weight',
      'threshold',
      'mode',
      'op',
      'test',
      'parentId',
      'eventId',
      'targetId',
      'inputId',
      'fromId',
      'toId',
      'kind',
      'delay',
      'duration',
      'reaction',
      'ruleId',
      'weightExpr',
      'cooldown',
      'randomId',
      'enabled',
      'fallback',
      'priority',
      'group',
      'join',
      'required'
    ]) {
      C['chart-' + key] = (v) =>
        setItem((r, d) => {
          if (key === 'name' && !v.trim()) throw Error('请填写名称');
          if (key === 'capsuleId') delete r.capsuleRef;
          if (key === 'parentId') return B.graft(d, r.id, v);
          if (key === 'targetId' && v !== r.targetId) e.clearArgs(d, 'nodeId', r.id);
          if (key === 'inputId' && e.chartKind === 'behaviorNodes') {
            r.literal = e.sc.inputMap.get(v)?.value ?? 0;
            delete r.test;
            r.op = 'eq';
          }
          r[key] = key === 'name' ? v.trim() : v;
        });
    }
    for (const k of ['behaviorMessages', 'behaviorActors', 'behaviorRows', 'behaviorColumns'])
      e.moves[k] = (id, to, before) => e.edit((d) => B.move(d, k, id, to, before));
    e.chartTypes = () => pairs(e.machines.filter((m) => m.kind !== 'sequence' && m.id !== ui.machineId));
    e.chartTargets = () => e.sc.inputs.filter((i) => i.kind !== 'event');
    e.chartEvents = () => e.sc.inputs.filter((i) => i.kind === 'event');
    Object.assign(e, {
      panes: panesView,
      syncChart,
      rememberChart,
      drawChart,
      resetCharts,
      pickChart,
      openTab,
      itemActions,
      setItem
    });
  }
  Object.assign(B, { chartIcon, dragChart: drag, focusItem: focus, zoomBar, scroller, sheet });
  B.modules.push(install);
})();
