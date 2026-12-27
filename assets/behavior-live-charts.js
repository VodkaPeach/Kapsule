'use strict';
(() => {
  const B = window.SB,
    { labLine: line, labNumber: show, labList: list, note, btn, ib, heading, check, pairs, labSolo: solo } = B,
    { esc } = K;
  const legend = { covered: '已覆盖', uncovered: '未覆盖', unreachable: '结构不可达' };
  const label = (cov, k, id) => cov?.get(k, id)?.status || '';
  const xy = (r) => 'translate(' + r.x + ',' + r.y + ')';
  const points = (a) => a.map(([x, y]) => x + ',' + y).join(' ');
  function item(k, id, title, cov, body, live = false) {
    const side = label(cov, k, id);
    return (
      '<g role="button" tabindex="0" class="sb-live-node ' +
      side +
      (live ? ' current' : '') +
      '" data-sb="designItem" data-val="' +
      esc(k + '|' + id) +
      '" aria-label="' +
      esc(title) +
      '"><title>' +
      esc(title + (side ? ' · ' + legend[side] : '')) +
      '</title>' +
      body +
      '</g>'
    );
  }
  function svg(box, body) {
    const h = box.h + 54,
      w = box.w + 54;
    return (
      '<svg class="sb-live-chart" viewBox="' +
      [box.x - 27, box.y - 27, w, h].join(' ') +
      '" style="min-width:' +
      Math.round(w * 0.95) +
      'px;min-height:' +
      Math.round(h * 0.95) +
      'px" role="group" aria-label="推演路径"><defs><marker id="sb-live-arrow" markerWidth="9" markerHeight="7" refX="8" refY="3.5" orient="auto"><path d="M0 0 9 3.5 0 7Z"/></marker></defs>' +
      body +
      '</svg>'
    );
  }
  function graph(sim, m, r, trail, cov) {
    const sc = sim.chart(m.id);
    const g = B.geometry(sc, { density: 'small', labels: 'trigger', showNotes: false, caps: sim.caps }, true);
    const path = new Map(r?.path.map((a) => [a.at, a]) || []);
    const last = trail.findLast((e) => e.kind === 'transition' && sc.edgeMap.has(e.edge));
    const lines = g.lines.map(({ t, points: p, label: title, box }) => {
      const tag = box
        ? '<g transform="' +
          xy(box) +
          '"><rect width="' +
          box.w +
          '" height="' +
          box.h +
          '" rx="4"/><text x="' +
          box.w / 2 +
          '" y="' +
          (box.h / 2 + 4) +
          '">' +
          esc(B.short(title, Math.max(4, Math.floor(box.w / 12)))) +
          '</text></g>'
        : '';
      return item(
        'transitions',
        t.id,
        title,
        cov,
        '<polyline points="' + points(p) + '" marker-end="url(#sb-live-arrow)"/>' + tag,
        last?.edge === t.id
      );
    });
    const nodes = g.nodes.map(({ x, y, w, h, n }) => {
      const here = path.get(n.id),
        action = here
          ? '已停留 ' + show(sim.q.time - here.entered) + ' 秒'
          : legend[label(cov, 'states', n.id)] || '';
      return item(
        'states',
        n.id,
        n.name,
        cov,
        '<g transform="' +
          xy({ x, y }) +
          '"><rect width="' +
          w +
          '" height="' +
          h +
          '" rx="8"/><text class="sb-live-title" x="' +
          w / 2 +
          '" y="' +
          (action ? 19 : 28) +
          '">' +
          esc(B.short(n.name, 9)) +
          '</text>' +
          (action ? '<text x="' + w / 2 + '" y="36">' + esc(action) + '</text>' : '') +
          '</g>',
        !!here
      );
    });
    return svg(g.box, lines.join('') + nodes.join(''));
  }
  function tree(sim, m, trail, cov) {
    const layout = B.treeLayout(sim.d, m),
      nodes = [],
      lines = [],
      rects = [],
      last = new Map();
    for (const a of trail)
      if (a.kind === 'interrupt' && a.interrupted) {
        for (const e of last.values())
          if (e.status === 'running' || e.kind === 'nodeStart')
            last.set(e.nodeId, { ...e, status: 'interrupted' });
      } else if (a.machineId === m.id && a.nodeId) last.set(a.nodeId, a);
    const latest = trail.findLast((e) => e.machineId === m.id && e.nodeId);
    for (const { n } of layout.ordered) {
      const pos = layout.positions.get(n.id),
        parent = layout.positions.get(n.parentId),
        e = last.get(n.id);
      rects.push({ ...pos, w: 170, h: 66 });
      if (parent) {
        const a =
          m.direction === 'right'
            ? [
                [parent.x + 170, parent.y + 33],
                [pos.x, pos.y + 33]
              ]
            : [
                [parent.x + 85, parent.y + 66],
                [pos.x + 85, pos.y]
              ];
        lines.push('<polyline points="' + points(a) + '"/>');
      }
      const status =
        e?.status === 'interrupted'
          ? '已中断'
          : e?.kind === 'nodeStart'
            ? '执行中'
            : B.statuses[e?.status] || '未执行';
      const extra =
        e?.ready > sim.q.time
          ? '冷却 ' + show(e.ready - sim.q.time) + ' 秒'
          : n.nodeType === 'repeat'
            ? (e?.index || 0) + ' / ' + (n.count || 2) + ' 次'
            : n.nodeType === 'sequence' && e
              ? '进度 ' + Math.min(e.index + 1, layout.t.below(n.id).length) + ' / ' + layout.t.below(n.id).length
              : legend[label(cov, 'behaviorNodes', n.id)] || B.palette[n.nodeType]?.[0];
      nodes.push(
        item(
          'behaviorNodes',
          n.id,
          n.name + ' · ' + status,
          cov,
          '<g transform="' +
            xy(pos) +
            '" class="' +
            (e?.status || '') +
            '"><rect width="170" height="66" rx="8"/><text class="sb-live-title" x="85" y="23">' +
            esc(B.short(n.name, 11)) +
            '</text><text x="85" y="47">' +
            esc(status + (extra ? ' · ' + extra : '')) +
            '</text></g>',
          latest?.nodeId === n.id || e?.status === 'running' || e?.kind === 'nodeStart'
        )
      );
    }
    return svg(B.bounds(rects), lines.join('') + nodes.join(''));
  }
  function rules(sim, m, trail, cov) {
    const hit = trail.findLast((e) => e.kind === 'rules' && e.machineId === m.id)?.decision;
    return (
      '<table class="sb-lab-table"><thead><tr><th>规则</th><th>优先级</th><th>输入及条件</th><th>判断</th></tr></thead><tbody>' +
      B.rows(sim.d, 'behaviorRows', m.id)
        .map((a) => {
          const row = hit?.log.find((e) => e.id === a.id);
          const yes = hit?.hits.includes(a.id);
          const result = yes
            ? '命中'
            : row?.ok === false
              ? '不成立'
              : hit?.hits.length
                ? '被优先级排除'
                : '尚未判断';
          const state = label(cov, 'behaviorRows', a.id);
          return (
            '<tr class="' +
            (yes ? 'current ' : '') +
            state +
            '"><td>' +
            btn('designItem', a.name, '', 'behaviorRows|' + a.id, 'sb-plain') +
            (state ? note(legend[state]) : '') +
            '</td><td>' +
            (a.priority ?? 50) +
            '</td><td>' +
            (row?.results
              ?.map((v) =>
                esc(
                  v.name +
                    ' ' +
                    B.fmt(v.value) +
                    ' · ' +
                    v.test +
                    ' · ' +
                    (v.ok === true ? '成立' : v.ok === false ? '不成立' : '缺少数据')
                )
              )
              .join('<br>') || '—') +
            '</td><td>' +
            result +
            '</td></tr>'
          );
        })
        .join('') +
      '</tbody></table>'
    );
  }
  function messages(sim, m) {
    const who = (id) => sim.actor(id)?.name || '外部';
    const actual = sim.log.filter((e) => e.kind === 'event' || e.kind === 'emit');
    const expected = m ? B.timeline(sim.d, m.id).rows.filter((a) => a.eventId) : [];
    const queue = sim.q.timers.filter((t) => t.task.row?.eventId || t.task.message?.eventId);
    const waits = sim.q.actors.flatMap((o) =>
      o.runs.flatMap((r) =>
        r.waiting.map((w) => o.name + ' · ' + (sim.map.behaviorSteps.get(w.stepId)?.text || '等待返回'))
      )
    );
    return (
      '<div class="sb-stream">' +
      heading('实际消息 · ' + show(sim.q.time) + ' 秒') +
      list(
        actual.slice(-250),
        (a) =>
          line(
            who(a.sender || a.source || a.actor) +
              ' → ' +
              (a.kind === 'emit' ? a.recipients.map(who).join('、') || '无人接收' : who(a.actor)),
            sim.map.behaviorInputs.get(a.eventId)?.name || a.text,
            btn('seekEntry', show(a.time) + ' s', '', a.op, 'sb-plain')
          ),
        '还没有收发消息。'
      ) +
      (queue.length || waits.length
        ? heading('等待中') +
          queue
            .map((t) => line(t.task.row?.name || who(t.task.actor), show(t.due - sim.q.time) + ' 秒后'))
            .join('') +
          waits.map(note).join('')
        : '') +
      (expected.length
        ? heading('设计时序 · ' + m.name) +
          expected
            .map((a) => {
              const match = actual.find(
                (e) => e.kind === 'event' && e.eventId === a.eventId && e.time >= a.start && e.time <= a.end
              );
              return line(
                show(a.start) + ' 秒 · ' + a.name,
                match ? '如期收到' : sim.q.time <= a.end ? '等待中' : '未如期收到',
                ib('designItem', 'right', '定位消息', 'behaviorMessages|' + a.id)
              );
            })
            .join('')
        : '') +
      '</div>'
    );
  }
  function charts(l) {
    const { o, r } = l.active(),
      sim = l.sim;
    if (!o || !r) return [];
    return sim.d.machines.filter((m) => m.planId === r.id);
  }
  function chartId(l, trail, r) {
    if (l.focusChart && !l.follow) return l.focusChart;
    const e = trail.findLast((a) => a.machineId || a.edge || a.state);
    if (l.follow && e?.machineId && ['node', 'nodeStart', 'rules', 'call'].includes(e.kind)) return e.machineId;
    return r?.path.at(-1)?.machineId || r?.main;
  }
  function chartView(l) {
    if (!['debug', 'verify'].includes(l.tab) || !l.sim || (l.tab === 'verify' && !l.overlay)) return;
    const { o, r } = l.active(),
      sim = l.sim;
    if (!o || !r) return;
    const trail = sim.log.filter((e) => e.actor === o.id && e.plan === r.id);
    const id = chartId(l, trail, r),
      m = sim.map.machines.get(id),
      cov = l.overlay;
    if (id === 'scene') return;
    const type = B.chartType(m);
    if (!m && id !== 'messages') return;
    const body =
      id === 'messages' || type === 'sequence'
        ? messages(sim, m)
        : type === 'rules'
          ? rules(sim, m, trail, cov)
          : type === 'tree'
            ? tree(sim, m, trail, cov)
            : graph(sim, m, r, trail, cov);
    l.liveMachine = m;
    return '<div class="sb-live-view">' + body + '</div>';
  }
  function chartTools(l) {
    if (!['debug', 'verify'].includes(l.tab) || !l.sim || (l.tab === 'verify' && !l.overlay)) return;
    const { o, r } = l.active(),
      sim = l.sim;
    if (!o || !r) return;
    const id = chartId(
      l,
      sim.log.filter((e) => e.actor === o.id && e.plan === r.id),
      r
    );
    const data = [
      ['scene', '测试现场'],
      ...pairs(charts(l).map((a) => ({ ...a, name: B.chartNames[B.chartType(a)] + ' · ' + a.name }))),
      ['messages', '实际消息']
    ];
    return (
      solo('liveChart', '查看图表', data, id) +
      check('follow', '跟随执行', l.follow) +
      B.fill +
      (l.overlay ? btn('leaveCover', '退出覆盖图', 'close') : btn('send', '注入事件', 'event'))
    );
  }
  function itemPanel(l, val) {
    const i = val.indexOf('|'),
      k = val.slice(0, i),
      id = val.slice(i + 1),
      sim = l.sim;
    const a = sim.map[k].get(id),
      m = sim.map.machines.get(a.machineId);
    const name = a.name || sim.map.states.get(a.from)?.name + ' → ' + sim.map.states.get(a.to)?.name;
    const events = sim.log.filter(
      (e) => e.actor === l.actorId && [e.edge, e.state, e.nodeId, ...(e.decision?.hits || [])].includes(id)
    );
    const cov = l.overlay?.get(k, id);
    B.labSheet(
      name,
      () =>
        heading(m.name, btn('jump', '定位设计图', 'focus')) +
        (k === 'transitions'
          ? line('触发', B.trigger(sim.chart(m.id), a)) +
            line('条件', B.condition(sim.chart(m.id), a)) +
            line('优先级', a.priority ?? 50)
          : note(a.description || a.notes || B.labels[k])) +
        (cov
          ? heading(legend[cov.status]) +
            cov.cases
              .map((c) =>
                line(B.find(l.coverDesign.behaviorCases, c)?.name || c, '', btn('test', '查看用例', '', c))
              )
              .join('')
          : '') +
        heading('最近记录') +
        list(
          events.slice(-15).reverse(),
          (e) => line(e.text, '', btn('seek', info(e), '', e.op, 'sb-plain')),
          '还未执行到此处。'
        ),
      {
        jump: (_, d) => {
          if (!B.find(l.e.d[k], id)) throw Error('当前设计已移除此项');
          d.close();
          l.confirmChange(() => {
            l.root.close();
            l.e.locate(m.id, id, k);
          });
        },
        seek: (op, d) => {
          d.close();
          l.actions.seekEntry(op);
        },
        test: (c, d) => {
          d.close();
          l.caseId = c;
          l.verifyPage = 'cases';
          l.actions.tab('verify');
        }
      }
    );
  }
  const info = (e) => show(e.time) + ' s · ' + e.op;
  Object.assign(B, {
    chartView,
    chartTools,
    designItem: itemPanel,
    coverageLabels: legend,
    liveGraph: graph,
    liveTree: tree,
    liveRules: rules,
    liveMessages: messages
  });
})();
