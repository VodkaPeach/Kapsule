'use strict';
(() => {
  const P = window.PG;
  // Longest-path layers with alternating barycentre sweeps. Break cycles for display only.
  function arrange(a, nodes, kind = 'right', options = {}) {
    const byId = P.byId(nodes),
      before = new Map(),
      after = new Map(),
      depth = new Map(),
      degree = new Map();
    for (const n of nodes) {
      before.set(n.id, []);
      after.set(n.id, []);
      depth.set(n.id, 0);
    }
    for (const n of nodes) {
      const unique = new Set();
      for (const p of a.paths(n.id))
        for (const c of a.conditions(p.id)) {
          if (c.kind !== 'item' || !byId.has(c.targetId) || unique.has(c.targetId)) continue;
          unique.add(c.targetId);
          before.get(n.id).push(c.targetId);
          after.get(c.targetId).push(n.id);
        }
      degree.set(n.id, unique.size);
    }
    const queue = nodes.filter((n) => !degree.get(n.id)).map((n) => n.id),
      seen = new Set();
    let start = 0;
    while (seen.size < nodes.length) {
      if (!queue.length || seen.size === queue.length) {
        while (seen.has(nodes[start].id)) start++;
        queue.push(nodes[start].id);
      }
      const id = queue[seen.size];
      seen.add(id);
      for (const child of after.get(id)) {
        if (seen.has(child)) continue;
        depth.set(child, Math.max(depth.get(child), depth.get(id) + 1));
        degree.set(child, degree.get(child) - 1);
        if (!degree.get(child)) queue.push(child);
      }
    }
    const lanes = [];
    for (const id of queue) (lanes[depth.get(id)] ??= []).push(id);
    const rank = new Map();
    const order = (lane) => lane.forEach((id, i) => rank.set(id, i));
    lanes.forEach(order);
    if (kind === 'mesh') {
      for (let pass = 0; pass < 4; pass++) {
        const lookup = pass % 2 ? after : before;
        for (const layer of pass % 2 ? lanes.slice().reverse() : lanes) {
          const avg = (id) =>
            lookup.get(id).length
              ? lookup.get(id).reduce((s, v) => s + rank.get(v), 0) / lookup.get(id).length
              : rank.get(id);
          const position = new Map(layer.map((k) => [k, avg(k)]));
          layer.sort((x, y) => position.get(x) - position.get(y));
          order(layer);
        }
      }
    }
    const origin = nodes.reduce((v, n) => [Math.min(v[0], n.x), Math.min(v[1], n.y)], [Infinity, Infinity]);
    const fixed = (n) => n.locked || (options.keep && n.manual) || kind === 'free';
    const bins = new Map();
    function occupy(x, y, save) {
      let used = false;
      for (let i = Math.floor(x / 216); i <= Math.floor((x + 215) / 216); i++)
        for (let j = Math.floor(y / 130); j <= Math.floor((y + 129) / 130); j++) {
          const k = i + ',' + j;
          if (save) {
            if (!bins.has(k)) bins.set(k, []);
            bins.get(k).push({ x, y });
          } else if (bins.get(k)?.some((v) => Math.abs(v.x - x) < 216 && Math.abs(v.y - y) < 130))
            used = true;
        }
      return used;
    }
    for (const n of [...(options.avoid || []), ...nodes.filter(fixed)]) occupy(n.x, n.y, true);
    const widest = Math.max(0, ...lanes.map((l) => l.length));
    const positions = new Map();
    let ring = 0;
    lanes.forEach((layer, i) => {
      if (kind === 'radial' && (i || layer.length > 1))
        ring = Math.max(ring + 280, (layer.length * 250) / (2 * Math.PI));
      layer.forEach((id, j) => {
        const n = byId.get(id);
        if (fixed(n)) {
          positions.set(id, { x: n.x, y: n.y });
          return;
        }
        const dy = j + (widest - layer.length) / 2;
        let x = origin[0] + i * (kind === 'mesh' ? 320 : 282),
          y = origin[1] + dy * 166;
        if (kind === 'down') {
          x = origin[0] + dy * 258;
          y = origin[1] + i * 194;
        }
        if (kind === 'radial') {
          const theta = (Math.PI * 2 * j) / layer.length - Math.PI / 2;
          x = origin[0] + ring * Math.cos(theta);
          y = origin[1] + ring * Math.sin(theta);
        }
        x = Math.round(x);
        y = Math.round(y);
        while (occupy(x, y, false)) {
          if (kind === 'down') x += 258;
          else y += 166;
        }
        occupy(x, y, true);
        positions.set(id, { x, y });
      });
    });
    return nodes.map((n) => ({ ...n, ...positions.get(n.id) }));
  }
  P.arrange = arrange;
  P.modules.push((e) => {
    const { btn, ib, check, input, row, memo, note, select, esc, heading, pairs, form, bind, dialog } = P.ui;
    const { ui, actions } = e;
    function layout() {
      if (!e.nodes.length) return e.toast('请先添加成长项');
      const zones = e.a.zones(ui.graphId);
      const scopes = [
        ['all', '整张成长图'],
        ...(ui.selected.size > 1 ? [['selection', '选区 · ' + ui.selected.size + ' 项']] : []),
        ...zones.map((z) => ['zone-' + z.id, '分区 · ' + z.name])
      ];
      let plan = [];
      const f = form(
        '整理成长图',
        row(
          select(
            'direction',
            '布局',
            [
              ['right', '从左到右'],
              ['down', '自上而下'],
              ['mesh', '分层网状'],
              ['radial', '放射状'],
              ['free', '自由布局']
            ],
            'right'
          ),
          select('scope', '整理范围', scopes, ui.selected.size > 1 ? 'selection' : 'all')
        ) +
          check('keep', '同时保留手动移动过的成长项') +
          '<div class="pg-preview-layout"></div>' +
          note('锁定项保留原位。只整理位置，前置关系和互斥组保持不变。'),
        () => {
          if (!plan.length) return '此范围暂无成长项';
          if (!plan.some((n) => n.x !== e.a.growthItems.get(n.id).x || n.y !== e.a.growthItems.get(n.id).y))
            return;
          e.edit(() => {
            for (const r of plan) {
              const n = e.a.growthItems.get(r.id);
              if (r.x !== n.x || r.y !== n.y) Object.assign(n, { x: r.x, y: r.y, manual: false });
            }
          });
          e.fit(false);
        },
        '应用布局'
      );
      f.closest('dialog').classList.add('pg-group-dialog');
      const draw = () => {
        const v = Object.fromEntries(new FormData(f));
        const rows =
          v.scope === 'selection'
            ? e.nodes.filter((n) => ui.selected.has(n.id))
            : v.scope === 'all'
              ? e.nodes
              : e.a.zoneNodes(v.scope.slice(5));
        const ids = new Set(rows.map((n) => n.id));
        plan = arrange(e.a, rows, v.direction, {
          keep: v.keep,
          avoid: e.nodes.filter((n) => !ids.has(n.id))
        });
        const box = P.bounds(plan),
          m = P.byId(plan);
        const lines = P.lines(e.a, plan)
          .filter((l) => m.has(l.from.id))
          .map((l) => {
            const a = m.get(l.from.id),
              b = l.to;
            return `<path d="M${a.x + 101} ${a.y + 51}L${b.x + 101} ${b.y + 51}" stroke="var(--accent)" stroke-width="4"/>`;
          })
          .join('');
        const changed = plan.filter(
          (n) => n.x !== e.a.growthItems.get(n.id).x || n.y !== e.a.growthItems.get(n.id).y
        );
        f.querySelector('.pg-preview-layout').innerHTML =
          `<svg class="pg-mini" viewBox="${box.x - 12} ${box.y - 12} ${box.w + 24} ${box.h + 24}">${lines}${plan
            .map(
              (n) =>
                `<g transform="translate(${n.x} ${n.y})"><rect width="202" height="102" rx="12" stroke="${n.locked ? '#ca8a04' : 'var(--accent)'}" stroke-width="4" fill="var(--bg-panel)"/><text x="101" y="59" text-anchor="middle" font-size="21" fill="currentColor">${esc(n.name.slice(0, 9))}</text></g>`
            )
            .join('')}</svg>` + note(plan.length + ' 项中将移动 ' + changed.length + ' 项。');
      };
      f.onchange = draw;
      draw();
    }
    function setGroup(k, key = '') {
      const a = e.a,
        g = a[k].get(key),
        zone = k === 'growthZones',
        kind = P.labels[k];
      const members = g
        ? zone
          ? a.zoneNodes(key)
          : a.members(key)
        : e.nodes.filter((n) => ui.selected.has(n.id));
      const selected = new Set(members.map((n) => n.id));
      const editing = !!g;
      const r = g || P.create(k, { name: '', graphId: ui.graphId });
      const f = form(
        (editing ? '编辑' : '新建') + kind,
        input('name', kind + '名称', r.name, 'text', '', 'required') +
          (zone
            ? row(input('color', '分区颜色', r.color, 'color'), check('collapsed', '折叠分区', r.collapsed))
            : input('max', '最多可取得几项', r.max, 'number', '', 'required step=1 min=1')) +
          memo('notes', '备注', r.notes, 2) +
          (zone
            ? note('每项可放在一个分区。重新分区只改变显示，保留所有规则。')
            : note('实际取得才占名额。达到上限后，未选择的其他成长项将被锁定。')) +
          heading('包含的成长项') +
          '<div class="pg-picks">' +
          e.nodes.map((n) => check('members', n.name, selected.has(n.id), n.id)).join('') +
          '</div><div class="pg-choice-impact"></div>',
        (v, action, data) => {
          if (!P.valid(v.name)) return '请填写名称';
          const ids = new Set(data.getAll('members'));
          if (!ids.size) return '至少选择一个成长项';
          if (!zone && (!Number.isSafeInteger(+v.max) || +v.max < 1)) return '请填写正整数上限';
          e.edit((d) => {
            r.name = v.name.trim();
            r.notes = v.notes.trim();
            if (zone) {
              r.color = v.color;
              r.collapsed = !!v.collapsed;
            } else r.max = Number(v.max);
            if (!editing) d[k].push(r);
            for (const n of e.nodes) {
              if (zone) {
                if (ids.has(n.id)) n.zoneId = r.id;
                else if (n.zoneId === r.id) n.zoneId = '';
              } else if (ids.has(n.id) || n.limitIds?.includes(r.id)) {
                const next = new Set(n.limitIds || []);
                if (ids.has(n.id)) next.add(r.id);
                else next.delete(r.id);
                n.limitIds = [...next];
              }
            }
          });
        },
        editing ? '保存' : '创建'
      );
      if (!zone) {
        const impact = () => {
          const picked = new FormData(f).getAll('members');
          f.querySelector('.pg-choice-impact').innerHTML = picked
            .map((id) => {
              const next = [...P.trace(a, [id], true)].filter((v) => v !== id);
              return note(
                a.caption('growthItems', id) +
                  ' · ' +
                  (next.length
                    ? '关联后续 ' + next.map((k) => a.caption('growthItems', k)).join('、')
                    : '无后续')
              );
            })
            .join('');
        };
        f.onchange = impact;
        impact();
      }
    }
    function removeGroup(id, b) {
      const k = b.dataset.kind,
        g = e.a[k].get(id),
        zone = k === 'growthZones';
      const nodes = zone ? e.a.zoneNodes(id) : e.a.members(id);
      form(
        '移除' + P.labels[k],
        note(
          '「' + g.name + '」中的成长项全部保留。' + (zone ? '分区标记将移除。' : '这组选择上限将解除。'),
          'pg-warning'
        ) + note(nodes.map((n) => n.name).join('、')),
        () =>
          e.edit((d) => {
            d[k] = d[k].filter((r) => r.id !== id);
            for (const n of nodes)
              if (zone) n.zoneId = '';
              else n.limitIds = n.limitIds.filter((v) => v !== id);
          }),
        '确认移除'
      );
    }
    function groups(kind, item) {
      const zone = kind === 'growthZones',
        action = zone ? 'zone' : 'limit';
      const list = e.d[kind].filter(
        (g) =>
          g.graphId === ui.graphId && (!item || (zone ? item.zoneId === g.id : item.limitIds?.includes(g.id)))
      );
      const facts = e.currentFacts?.() || {};
      return (
        heading(P.labels[kind], ib(action, '新建' + P.labels[kind], 'add')) +
        list
          .map((g) => {
            const members = zone ? e.a.zoneNodes(g.id) : e.a.members(g.id);
            const count = zone
              ? members.length + ' 项'
              : members.filter((n) => facts.levels?.[n.id] > 0).length + '/' + g.max + ' 已选';
            return (
              '<div class="pg-group-line">' +
              row(
                btn(action, g.name, '', g.id, 'pg-wide pg-flat'),
                zone
                  ? ib('fold', g.collapsed ? '展开' : '折叠', g.collapsed ? 'add' : 'minus', g.id)
                  : ib('impact', '查看选择影响', 'link', g.id),
                ib(
                  'removeGroup',
                  '移除' + P.labels[kind],
                  'remove',
                  g.id,
                  'pg-danger',
                  'data-kind="' + kind + '"'
                )
              ) +
              note(count + (g.notes ? ' · ' + g.notes : '')) +
              '</div>'
            );
          })
          .join('')
      );
    }
    function impact(id) {
      const a = e.a,
        g = a.growthLimits.get(id),
        members = a.members(id);
      const d = dialog(
        '选择影响 · ' + g.name,
        note('最多取得 ' + g.max + ' 项。下列后续还可能有其他取得途径。') +
          members
            .map((n) => {
              const affected = [...P.trace(a, [n.id], true)].filter((k) => k !== n.id);
              return (
                heading(n.name) +
                note(
                  '同组其他项 ' +
                    (members
                      .filter((m) => m.id !== n.id)
                      .map((m) => m.name)
                      .join('、') || '无')
                ) +
                (affected.length
                  ? affected
                      .map((k) => btn('go', a.caption('growthItems', k), 'focus', k, 'pg-wide'))
                      .join('')
                  : note('无后续依赖'))
              );
            })
            .join('')
      );
      bind(d, {
        go: (k) => {
          d.close();
          e.jump(k);
        }
      });
    }
    const tools = () => row(btn('zone', '划分区域', 'layers'), btn('limit', '设置互斥', 'link'));
    const multi = e.multiPanel;
    e.multiPanel = () => multi() + tools() + btn('layout', '整理选区', 'grid', '', 'pg-wide');
    e.graphPanel = () => groups('growthLimits') + groups('growthZones');
    e.sections.push((n) => groups('growthLimits', n) + groups('growthZones', n));
    e.copyWarning = (source) => {
      const limits = source.growthLimits;
      if (!limits.length) return '';
      const same = limits.every((x) => x.graphId === ui.graphId && e.a.growthLimits.has(x.id));
      return (
        note(
          (same ? '副本默认加入原互斥组。' : '跨图复制会新建互斥组。') +
            limits.map((x) => x.name + '（最多 ' + x.max + ' 项）').join('、')
        ) + (same ? check('copyGroups', '为副本新建独立的分区与互斥组') : '')
      );
    };
    e.top.push(() => (ui.view === 'graph' ? btn('layout', '整理', 'grid', '', '', '整理') : ''));
    Object.assign(actions, {
      layout,
      zone: (id) => setGroup('growthZones', id),
      limit: (id) => setGroup('growthLimits', id),
      removeGroup,
      impact,
      fold: (id) =>
        e.edit(() => {
          const zone = e.a.growthZones.get(id);
          zone.collapsed = !zone.collapsed;
          ui.revealed = '';
        })
    });
    e.hidden = (n) => n.zoneId && ui.revealed !== n.zoneId && e.a.growthZones.get(n.zoneId)?.collapsed;
    const bars = new Map();
    function moveStart(ev, z) {
      if (ev.button !== 0 || !ev.target.closest('[data-pg=zone]')) return;
      const nodes = e.a.zoneNodes(z.id).filter((n) => !n.locked);
      if (!nodes.length) return;
      const startX = ev.clientX,
        startY = ev.clientY;
      const el = ev.currentTarget;
      let moved = false;
      const move = (event) => {
        const dx = event.clientX - startX,
          dy = event.clientY - startY;
        if (!moved && Math.hypot(dx, dy) < 5) return;
        if (!moved) el.setPointerCapture(ev.pointerId);
        moved = true;
        ui.dragged = new Map(
          nodes.map((n) => [
            n.id,
            { x: n.x + Math.round(dx / e.pose().z), y: n.y + Math.round(dy / e.pose().z) }
          ])
        );
        e.invalidate();
      };
      const finish = (event) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        if (!moved) return;
        const values = ui.dragged;
        ui.dragged = null;
        if (event.type === 'pointerup' && values)
          e.edit(() => {
            for (const n of nodes) Object.assign(n, values.get(n.id), { manual: true });
          });
        e.invalidate();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    }
    e.syncs.push(() => {
      for (const el of bars.values()) el.remove();
      bars.clear();
      for (const z of e.a.zones(ui.graphId)) {
        const el = document.createElement('div');
        el.className = 'pg-zone-bar pg-row';
        el.innerHTML =
          btn('zone', z.name, 'layers', z.id, 'pg-flat', '拖动分区或点击编辑') +
          ib('fold', z.collapsed ? '展开分区' : '折叠分区', z.collapsed ? 'add' : 'minus', z.id);
        el.style.borderColor = z.color;
        el.onpointerdown = (ev) => moveStart(ev, z);
        bars.set(z.id, el);
        e.board.append(el);
      }
    });
    e.paintUnderlay = (g, p) => {
      for (const z of e.a.zones(ui.graphId)) {
        const members = e.a.zoneNodes(z.id),
          bar = bars.get(z.id);
        bar.hidden = !members.length || p.z < 0.29;
        if (!members.length) continue;
        const box = P.bounds(ui.dragged ? members.map((n) => ui.dragged.get(n.id) || n) : members);
        const [x, y] = e.screen(box.x - 14, box.y - 14);
        bar.style.transform = 'translate(' + x + 'px,' + (y - 30) + 'px)';
        if (e.hidden(members[0])) continue;
        const w = (box.w + 28) * p.z,
          h = (box.h + 28) * p.z;
        g.fillStyle = z.color + '0f';
        g.strokeStyle = z.color + '99';
        g.lineWidth = 1.2;
        g.beginPath();
        g.roundRect(x, y, w, h, 12);
        g.fill();
        g.stroke();
      }
    };
  });
})();
