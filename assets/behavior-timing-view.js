'use strict';
(() => {
  const B = window.SB,
    {
      btn,
      ib,
      on,
      field,
      area,
      select,
      row,
      note,
      section,
      pairs,
      form,
      primary,
      focusItem,
      dragChart,
      zoomBar
    } = B,
    { esc } = K;
  const M = 'behaviorMessages',
    P = 'behaviorActors',
    kinds = Object.entries(B.messageTypes);
  const modes = [
    ['order', '顺序模式'],
    ['exact', '精确时间']
  ];
  const clock = (t) => B.seconds(t) + ' 秒';
  const timeField = (name, label, v) => field(name, label, v ?? 0, 'number', '', 'min="0"');
  const lifeline = ['message', 'return', 'self'];
  const bar = (m) => select('timingMode', '时间模式', modes, m.timing || 'order', '', true);
  function install(e) {
    const { ui, actions: A, changes: C, edit, host } = e;
    const data = () => B.timeline(e.d, ui.machineId);
    const hasTrace = () => ui.lastTrace?.planId === ui.planId;
    const compare = (id) => B.compareTimeline(e.d, id, ui.lastTrace.steps);
    const delta = (a) => a.status + (a.diff ? ' ' + clock(Math.abs(a.diff)) : '');
    function html(m, v, ref) {
      const t = B.timeline(e.d, m.id),
        exact = m.timing === 'exact',
        trace = hasTrace() && !ref && v.compare && v.compare !== 'design',
        side = trace && v.compare === 'side';
      if (!t.actors.length && !t.rows.length)
        return (
          '<div class="sb-chart-empty"><b>设计交互时序</b>' +
          (ref ? '' : note('先添加参与者，再编排消息和等待时间。') + primary('actorNew', '添加参与者', 'add')) +
          '</div>'
        );
      const idx = new Map(t.actors.map((a, i) => [a.id, i])),
        changes = trace ? compare(m.id) : [],
        byId = new Map(changes.filter((a) => a.expected).map((a) => [a.expected.id, a]));
      const xpos = (id) => 166 + 184 * (idx.get(id) || 0);
      const column = Math.max(410, t.actors.length * 184 + 92),
        width = column + (side ? 208 : 0);
      const rows = [],
        lines = [],
        heads = [];
      let y = 82;
      const pick = (r, k, body, style, cls) =>
        '<button type="button" class="sb-time-item ' +
        cls +
        ' ' +
        on(v.id === r.id) +
        '" data-sb="' +
        (ref ? 'refPick' : 'chartPick') +
        '" data-val="' +
        esc(r.id) +
        '" ' +
        focusItem(k, r.id) +
        ' ' +
        (ref ? '' : dragChart(k, r.id)) +
        ' title="' +
        esc(r.name) +
        '" style="' +
        style +
        '">' +
        body +
        '</button>';
      for (const a of t.actors) {
        heads.push(
          pick(
            a,
            P,
            window.LD.icon(a.capsuleId ? 'capsule' : 'point') + esc(a.name),
            'left:' + (xpos(a.id) - 72) + 'px;top:19px;width:144px',
            'sb-time-actor'
          )
        );
      }
      if (side)
        heads.push(
          '<strong class="sb-time-side" style="top:20px;left:' +
            column +
            'px">实际 · ' +
            esc(ui.lastTrace.name) +
            '</strong>'
        );
      for (const r of t.rows) {
        const x = xpos(r.fromId),
          to = xpos(r.toId),
          l = Math.min(x, to),
          length = Math.abs(x - to),
          self = r.kind === 'self' || x === to,
          actual = byId.get(r.id);
        if (exact) y += Math.min(50, ((r.reaction || 0) + (r.delay || 0)) * 14);
        const mid = y + 26;
        rows.push(
          '<span class="sb-time-tick" style="top:' +
            (mid - 9) +
            'px">' +
            (exact ? clock(r.start) : '第 ' + (r.index + 1) + ' 项') +
            '</span>'
        );
        if (lifeline.includes(r.kind)) {
          if (self)
            lines.push('<path class="sb-arrow" d="M' + x + ' ' + mid + ' h56 v20 h-56 m7 -5 l-7 5 7 5"/>');
          else {
            const dir = x < to ? -1 : 1;
            lines.push(
              '<path class="sb-arrow" ' +
                (r.kind === 'return' ? 'stroke-dasharray="5 4"' : '') +
                ' d="M' +
                x +
                ' ' +
                mid +
                ' H' +
                to +
                '"/><path class="sb-arrow" d="M' +
                (to + dir * 8) +
                ' ' +
                (mid - 5) +
                ' L' +
                to +
                ' ' +
                mid +
                ' l' +
                dir * 8 +
                ' 5"/>'
            );
          }
          const anchor = self ? x + 20 : l + length / 2;
          rows.push(
            pick(
              r,
              M,
              esc(r.name),
              'left:' + (anchor - 76) + 'px;top:' + (y - 3) + 'px;width:152px',
              'sb-time-msg'
            )
          );
        } else {
          const indent = 86 + Math.min(r.depth, 5) * 18;
          rows.push(
            pick(
              r,
              M,
              '<strong>' +
                B.messageTypes[r.kind] +
                '</strong> ' +
                esc(r.name) +
                (r.kind === 'loop' ? ' × ' + (r.count || 1) : '') +
                (r.duration && exact ? ' · ' + clock(r.duration) : '') +
                (r.test ? ' · ' + esc(r.test) : ''),
              'left:' + indent + 'px;top:' + y + 'px;width:' + (column - indent - 20) + 'px',
              'sb-time-block sb-time-' + r.kind
            )
          );
        }
        if (actual)
          rows.push(
            '<div class="sb-time-diff ' +
              on(actual.status === '一致') +
              '" style="top:' +
              (side ? y : mid + 3) +
              'px;left:' +
              (side ? column : l + 12) +
              'px">' +
              esc(
                (side && actual.actual ? actual.actual.name + ' · ' + clock(actual.actual.time) + ' · ' : '') +
                  delta(actual)
              ) +
              '</div>'
          );
        if (!ref)
          rows.push(
            '<button class="sb-insert" type="button" data-sb="messageAfter" title="在「' +
              esc(r.name) +
              '」后插入" data-val="' +
              esc(r.id) +
              '" style="left:48px;top:' +
              (y + 57) +
              'px">+</button>'
          );
        y += 70 + (exact ? Math.min(75, (r.duration || 0) * 12) : 0);
      }
      for (const a of changes.filter((item) => !item.expected)) {
        rows.push(
          '<div class="sb-time-diff" style="left:' +
            (side ? column : 90) +
            'px;top:' +
            y +
            'px">' +
            esc('额外 · ' + a.actual.name + ' · ' + clock(a.actual.time)) +
            '</div>'
        );
        y += 40;
      }
      const height = y + 24;
      for (const a of t.actors)
        lines.unshift('<path stroke-dasharray="4 5" d="M' + xpos(a.id) + ' 48 V' + y + '"/>');
      return B.sheet(
        '<svg class="sb-wire" width="' +
          width +
          '" height="' +
          height +
          '">' +
          lines.join('') +
          '</svg>' +
          heads.join('') +
          rows.join(''),
        width,
        height,
        v.zoom
      );
    }
    const controls = () =>
      btn('actorNew', '参与者', 'add') +
      btn('messageNew', '消息', 'add') +
      bar(e.machine) +
      (hasTrace()
        ? select(
            'compareTime',
            '对照方式',
            [
              ['design', '设计时序'],
              ['side', '并排对照'],
              ['overlay', '叠加对照']
            ],
            e.v.compare || 'design',
            '',
            true
          )
        : '') +
      zoomBar(e.v.zoom) +
      ib('chartZoom', 'tiles', '显示全部时序', 'fit');
    const options = () =>
      bar(e.machine) + note('顺序模式保留已填写的时间。精确时间模式按延迟、反应时间与时长计算各项起止。');
    function palette(has) {
      return (
        section('参与者', btn('actorNew', '添加参与者', 'add')) +
        section(
          '消息与区段',
          kinds
            .filter(([, n]) => has(n))
            .map(([id, n]) => btn('messageNew', n, 'add', id, 'sb-plain'))
            .join('')
        )
      );
    }
    function outline(has) {
      const t = data(),
        show = (r, k) =>
          btn(
            'chartPick',
            r.name,
            k === P ? 'point' : 'clock',
            r.id,
            'ld-wide-btn sb-plain ' + on(e.v.id === r.id),
            '',
            focusItem(k, r.id)
          );
      return (
        section(
          '参与者',
          t.actors
            .filter((a) => has(a.name))
            .map((a) => show(a, P))
            .join('') + btn('actorNew', '参与者', 'add')
        ) +
        section(
          '设计时序',
          t.rows
            .filter((r) => has(r.name, r.notes))
            .map((r) => show(r, M))
            .join('') + btn('messageNew', '消息', 'add')
        )
      );
    }
    function links(type, r = {}, prefix = '') {
      const t = data(),
        actors = [['', '未指定'], ...pairs(t.actors)];
      return (
        (lifeline.includes(type) || type === 'wait'
          ? select(
              prefix + 'fromId',
              type === 'wait' || type === 'self' ? '参与者' : '发送方',
              actors,
              r.fromId ?? t.actors[0]?.id
            )
          : '') +
        (type === 'message' || type === 'return'
          ? select(prefix + 'toId', '接收方', actors, r.toId ?? t.actors[1]?.id)
          : '') +
        (lifeline.includes(type)
          ? select(
              prefix + 'eventId',
              '对照事件',
              [['', '按消息名称匹配'], ...pairs(e.chartEvents())],
              r.eventId || ''
            )
          : '') +
        (type === 'loop' ? field(prefix + 'count', '循环次数', r.count ?? 1, 'number', '', 'min="1"') : '') +
        (['branch', 'else', 'loop'].includes(type) ? field(prefix + 'test', '说明条件', r.test) : '')
      );
    }
    function inspector(r) {
      if (!r)
        return section(
          '设计时序',
          options() + row(btn('actorNew', '参与者', 'add'), btn('messageNew', '消息', 'add'))
        );
      if (e.chartKind === P)
        return section(
          '参与者',
          field('chart-name', '名称', r.name) +
            select('chart-capsuleId', '关联胶囊', [['', '未关联'], ...pairs(e.s.items)], r.capsuleId || '') +
            area('chart-notes', '备注', r.notes) +
            e.itemActions(r)
        );
      const a = B.find(data().rows, r.id);
      return (
        section(
          B.messageTypes[r.kind],
          field('chart-name', '名称', r.name) +
            select('timingKind', '类型', kinds, r.kind) +
            links(r.kind, r, 'chart-') +
            area('chart-notes', '备注', r.notes) +
            e.itemActions(r) +
            btn('messageAfter', '在下方插入', 'add', r.id)
        ) +
        (e.machine.timing === 'exact'
          ? section(
              '时间 · ' + clock(a.start) + ' 至 ' + clock(a.end),
              timeField('chart-delay', '间隔 / 延迟（秒）', r.delay) +
                timeField('chart-reaction', '反应时间（秒）', r.reaction) +
                timeField('chart-duration', '时长（秒）', r.duration)
            )
          : '')
      );
    }
    function actorNew() {
      form(
        '添加参与者',
        select('cap', '关联胶囊', [['', '不关联'], ...pairs(e.s.items)], '') +
          field('name', '名称', '', 'text', '', 'placeholder="可沿用胶囊名"'),
        (v) => {
          const name = v.name.trim() || e.caps.get(v.cap)?.title;
          if (!name) return '请填写名称或选择胶囊';
          let id;
          if (
            edit((d) => {
              id = B.actor(d, ui.machineId, name, v.cap).id;
            })
          ) {
            host.dismiss();
            e.pickChart(P, id, false, true);
          }
        },
        '添加'
      );
    }
    function messageNew(type = 'message', after = '') {
      const f = form(
        after ? '插入时序内容' : '添加时序内容',
        select('kind', '类型', kinds, type || 'message') +
          field('name', '名称', '', 'text', '', 'placeholder="可沿用事件名或类型名"') +
          '<div data-fields></div>' +
          (e.machine.timing === 'exact'
            ? row(timeField('delay', '间隔（秒）', 0), timeField('duration', '时长（秒）', 0))
            : ''),
        (v) => {
          const name = v.name.trim() || e.sc.inputMap.get(v.eventId)?.name || B.messageTypes[v.kind];
          let id;
          if (
            edit((d) => {
              const a = B.message(d, ui.machineId, name, v.kind);
              id = a.id;
              for (const key of ['fromId', 'toId', 'eventId', 'test']) if (v[key]) a[key] = v[key];
              for (const key of ['count', 'delay', 'duration']) if (v[key]) a[key] = Number(v[key]);
              if (after) B.move(d, M, a.id, after, false);
            })
          ) {
            host.dismiss();
            e.pickChart(M, id, false, true);
          }
        },
        '添加'
      );
      (f.elements.kind.onchange = () =>
        (f.querySelector('[data-fields]').innerHTML = links(f.elements.kind.value)))();
    }
    function debug() {
      if (!hasTrace())
        return (
          note('还没有实际记录。请先在同一方案的状态图中推演，再返回这里对照。') +
          row(
            ...e.machines
              .filter((m) => B.chartType(m) === 'state')
              .map((m) => btn('machine', m.name, 'route', m.id))
          )
        );
      const changes = compare(ui.machineId);
      return (
        row(
          '<strong>' + esc('实际记录 · ' + ui.lastTrace.name) + '</strong>',
          btn('compare', '并排', 'tiles', 'side', on(e.v.compare === 'side')),
          btn('compare', '叠加', 'layers', 'overlay', on(e.v.compare === 'overlay')),
          btn('compare', '仅设计', '', 'design', on(!e.v.compare || e.v.compare === 'design'))
        ) +
        changes
          .map(
            (a) =>
              '<div class="sb-result">' +
              (a.expected
                ? btn(
                    'chartPick',
                    a.expected.name,
                    'clock',
                    a.expected.id,
                    'sb-plain',
                    '',
                    focusItem(M, a.expected.id)
                  )
                : '<strong>' + esc(a.actual.name) + '</strong>') +
              (a.expected ? '<span>预期 ' + clock(a.expected.start) + '</span>' : '') +
              (a.actual ? '<span>实际 ' + clock(a.actual.time) + '</span>' : '') +
              '<strong>' +
              esc(delta(a)) +
              '</strong></div>'
          )
          .join('')
      );
    }
    Object.assign(A, {
      actorNew,
      messageNew: (type) => messageNew(type),
      messageAfter: (id) => messageNew('message', id),
      compare: (v) => C.compareTime(v)
    });
    Object.assign(C, {
      timingMode: (v) => edit((d) => (B.find(d.machines, ui.machineId).timing = v)),
      timingKind: (v) =>
        e.setItem((r) => {
          r.kind = v;
          if (!lifeline.includes(v)) delete r.eventId;
          if (!['message', 'return'].includes(v)) delete r.toId;
          if (!lifeline.includes(v) && v !== 'wait') delete r.fromId;
          if (v !== 'loop') delete r.count;
          if (!['loop', 'branch', 'else'].includes(v)) delete r.test;
        }),
      compareTime: (v) => {
        e.v.compare = v;
        e.render();
      }
    });
    e.views.sequence = {
      html,
      controls,
      inspector,
      palette,
      outline,
      options,
      label: '时序对照',
      debug,
      runButton: () => btn('bottom', '对照', 'clock', 'run', ui.bottom === 'run' ? 'is-on' : 'ld-primary'),
      status: () => {
        const t = data();
        return (
          t.actors.length +
          ' 位参与者 · ' +
          t.rows.length +
          ' 项' +
          (e.machine.timing === 'exact' ? ' · ' + clock(t.duration) : '')
        );
      }
    };
  }
  B.modules.push(install);
})();
