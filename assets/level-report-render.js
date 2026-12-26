'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const { fmt, note, btn } = L;
  const mapModes = {
    path: '实际轨迹',
    heat: '停留热力图',
    exposure: '暴露热力图',
    uses: '交互位置',
    events: '事件位置',
    resources: '资源变化'
  };
  const degrees = { coverage: '同时覆盖的视野数', speed: '移动速度（米/秒）', interactions: '近 5 秒交互次数' };
  const colors = ['#2666d9', '#c67a24', '#8d58cd', '#00867d'];
  const metric = (n, unit = '') => (n == null ? '未配置' : fmt(n, 2) + unit);
  const seconds = (n) => metric(n, ' 秒');
  const lines = (rows, fn) => (rows.length ? rows.map(fn).join('、') : '未配置');
  const exit = (v) => (v.exited ? '已撤离' : v.exitDefined ? '未撤离' : '未配置');
  function facts(v) {
    return [
      ['总耗时', seconds(v.time)],
      ['移动距离', metric(v.distance, ' 米')],
      ['进入视野', metric(v.entries, ' 次')],
      ['累计暴露', seconds(v.exposure)],
      ['最长多重暴露', seconds(v.multi)],
      ['连续安全最长', seconds(v.safe)],
      ['移动', seconds(v.moving)],
      ['等待', seconds(v.waiting)],
      ['交互', seconds(v.interacting)],
      ['通行', seconds(v.transit)],
      ['危险区域', metric(v.danger, ' 次')],
      ['撤离', exit(v)]
    ];
  }
  const deltaText = (v, k) => lines(v[k], (a) => a.name + ' ' + metric(a.start) + ' → ' + metric(a.value));
  const goalText = (v) =>
    v.goals.length ? lines(v.goals, (a) => a.name) : v.goalDefined ? '未达成' : '未配置';
  const shortcutText = (v) =>
    lines(
      v.passages.filter((a) => a.shortcut),
      (a) => a.name + ' · ' + a.count + ' 次' + (a.open ? ' · 开启' : ' · 关闭')
    );
  const summary = (label, value) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>';
  function overview(run) {
    const v = run.result;
    const details = [
      ['资源', deltaText(v, 'resources')],
      ['目标', goalText(v)],
      ['物品', v.items.length ? deltaText(v, 'items') : '未携带'],
      ['捷径', shortcutText(v)],
      [
        '访问区域',
        v.visits.length
          ? lines(v.visits, (a) => a.name + ' × ' + a.count) + '，重复进入 ' + v.repeats + ' 次'
          : '未记录'
      ],
      [
        '通过',
        v.passages.some((a) => a.count)
          ? lines(
              v.passages.filter((a) => a.count),
              (a) => a.name + ' × ' + a.count
            )
          : '未经过已标注通路'
      ],
      [
        '视野来源',
        v.sensors.length
          ? lines(v.sensors, (a) => a.name + ' ' + a.count + ' 次，共 ' + seconds(a.seconds))
          : v.exposure == null
            ? '未配置'
            : '未进入'
      ],
      ['事件与交互', '触发 ' + v.events + ' 次，交互 ' + v.interactions + ' 次'],
      ['状态', lines(v.states, (a) => a.name + ' ' + L.resultText(a.value))],
      ['生成', v.spawns.length ? lines(v.spawns, (a) => a.name + ' × ' + a.count) : '未生成']
    ];
    return (
      (v.blocked || v.pending ? note(v.blocked || '待确认 · ' + v.pending) : '') +
      '<dl class="ld-measures">' +
      facts(v)
        .map((a) => summary(...a))
        .join('') +
      '</dl><dl class="ld-stat-list">' +
      details.map((a) => summary(...a)).join('') +
      '</dl>' +
      note(
        '时间按走查帧估算。多道视野同时覆盖只计一次暴露，连续安全排除视野和危险区域。通路按经过门和拓扑切换计数。'
      )
    );
  }
  function table(head, rows) {
    return (
      '<div class="ld-stat-scroll"><table class="ld-stat"><thead><tr>' +
      head.map((a) => '<th scope="col">' + esc(a) + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows
        .map(
          (row) =>
            '<tr>' +
            row
              .map((a, i) => (i ? '<td>' + esc(a) + '</td>' : '<th scope="row">' + esc(a) + '</th>'))
              .join('') +
            '</tr>'
        )
        .join('') +
      '</tbody></table></div>'
    );
  }
  function compareRuns(runs) {
    if (runs.length < 2) return note('选择另一条记录，比较走法、模型和种子。');
    const columns = runs.map((r) => [
      ['方案', r.journey?.name || '自由走查'],
      ['玩家', r.model.name],
      ['种子', L.seedText(r.seed)],
      ...facts(r.result),
      ['资源', deltaText(r.result, 'resources')],
      ['目标', goalText(r.result)],
      ['捷径', shortcutText(r.result)],
      ['交互次数', r.result.interactions],
      ['事件次数', r.result.events],
      ['重复经过', r.result.repeats],
      ['阻塞或待确认', r.result.blocked || r.result.pending || '无']
    ]);
    return table(
      ['项目', ...runs.map((r, i) => String.fromCharCode(65 + i) + ' · ' + r.name)],
      columns[0].map(([k], i) => [k, ...columns.map((a) => String(a[i][1]))])
    );
  }
  function curves(run, p) {
    const rows = L.rhythm(run),
      beatRows = L.beatTimes(run);
    const metrics = [...Object.entries(degrees), ...run.result.resources.map((a, i) => ['res' + i, a.name])];
    const metric = metrics.some(([id]) => id === p.metric) ? p.metric : metrics[0][0];
    const label = metrics.find(([id]) => id === metric)[1];
    const values = rows
      .map((r) => [r.t, metric.startsWith('res') ? r.resources[Number(metric.slice(3))] : r[metric]])
      .filter((a) => Number.isFinite(a[1]));
    const expected = run.journey?.curve || [];
    let body =
      '<div class="ld-toolbar">' +
      L.select('reportMetric', '推演曲线', metrics, metric) +
      (expected.length ? L.check('reportSubject', '叠加主观预期（0–10）', p.subject) : note('未填写主观曲线')) +
      '</div>';
    if (values.length) {
      const t = Math.max(0.01, run.result.time, p.subject ? expected.at(-1)?.[0] || 0 : 0);
      const [lo, hi] = values.reduce(([a, b], [, y]) => [Math.min(a, y), Math.max(b, y)], [0, 1]);
      const y = (v) => 100 - ((v - lo) * 80) / (hi - lo);
      const x = (v) => 48 + (v * 606) / t;
      const trace = (list, vert, cls) =>
        '<polyline class="' +
        cls +
        '" fill="none" stroke-width="2" vector-effect="non-scaling-stroke" points="' +
        list.map(([a, b]) => x(a).toFixed(2) + ',' + vert(b).toFixed(2)).join(' ') +
        '"/>';
      const text = (x, y, value, align = 'middle') =>
        '<text x="' + x + '" y="' + y + '" text-anchor="' + align + '">' + esc(String(value)) + '</text>';
      const ghost = p.subject && expected.length > 0;
      body +=
        '<div class="ld-stat-scroll"><svg class="ld-rhythm-chart" viewBox="0 0 704 133" role="img" aria-label="' +
        esc(label + '随时间变化') +
        '">' +
        [0, 1, 2]
          .map(
            (i) =>
              '<path d="M48 ' +
              (20 + 40 * i) +
              'h606" stroke="var(--border-default)" />' +
              text(41, 24 + 40 * i, fmt(hi - ((hi - lo) * i) / 2, 1), 'end') +
              (ghost ? text(661, 24 + i * 40, 10 - i * 5, 'start') : '')
          )
          .join('') +
        [0, 1, 2, 3, 4].map((i) => text(x((i * t) / 4), 121, fmt((i * t) / 4, 1) + 's')).join('') +
        trace(values, y, 'ld-simulated') +
        (ghost ? trace(expected, (v) => 100 - 8 * v, 'ld-expected') : '') +
        '<line x1="' +
        x(run.result.frames[p.index].t) +
        '" x2="' +
        x(run.result.frames[p.index].t) +
        '" y1="12" y2="101" stroke="var(--ink-muted)" /></svg></div>' +
        '<p class="ld-note"><span class="ld-series">实线 · ' +
        esc(label) +
        '（左轴）</span>' +
        (ghost ? '　<span class="ld-forecast">虚线 · 主观预期（右轴）</span>' : '') +
        '</p>';
    } else body += note('本次未配置此指标。');
    if (beatRows.length)
      body += table(
        ['段落', '玩法', '预计', '实际', '主观强度', '目的'],
        beatRows.map(({ beat: b, seconds: n }) => [
          b.name,
          b.play || '—',
          seconds(b.seconds),
          n == null ? '未验证' : seconds(n),
          metricText(b.intensity),
          b.purpose || '—'
        ])
      );
    return body;
  }
  const metricText = (x) => (x == null ? '—' : String(x));
  const markerTypes = {
    uses: ['interact'],
    events: ['rule', 'door', 'goal', 'spawn', 'signal', 'escape', 'passage', 'portal', 'blocked', 'question'],
    resources: ['resource', 'empty', 'item']
  };
  function ledger(run, p) {
    const log = run.result.log;
    const kinds = markerTypes[p.map];
    const rows = log.flatMap((a, i) =>
      !kinds || kinds.includes(a.type)
        ? [btn('reportEvent', fmt(a.t, 2) + ' 秒 · ' + a.text, 'pin', i, 'ld-log-entry ' + L.on(i === p.log))]
        : []
    );
    return rows.length
      ? '<div class="ld-report-log">' + rows.join('') + '</div>'
      : note('这次走查没有对应的事件。');
  }
  const historicalFloor = (r, current) => r.floors.find((f) => f.live === current)?.id;
  function heat(g, c, frames, floor, until, grid, exposed) {
    const bins = new Map();
    let max = 0;
    for (let i = 0; i < until; i++) {
      const a = frames[i];
      if (a.floorId !== floor || (exposed && !a.exposure.length)) continue;
      const key = a.p.map((v) => Math.round(v / grid)).join(',');
      const bin = bins.get(key) || { p: a.p, time: 0 };
      bin.time += frames[i + 1].t - a.t;
      max = Math.max(max, bin.time);
      bins.set(key, bin);
    }
    if (!max) return;
    const radius = L.clamp(c.z * grid * 1.7, 8, 85);
    for (const { p, time } of bins.values()) {
      const [x, y] = c.screen(p),
        paint = g.createRadialGradient(x, y, 0, x, y, radius);
      const tone = exposed ? '235,61,25' : '235,117,15';
      paint.addColorStop(0, 'rgba(' + tone + ',' + (0.3 + 0.65 * Math.sqrt(time / max)) + ')');
      paint.addColorStop(1, 'rgba(' + tone + ',0)');
      g.fillStyle = paint;
      g.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    }
  }
  function paintReport(g, c, opt, sc, p, runs) {
    const markers = markerTypes[p.map];
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [n, r] of runs.entries()) {
      const floor = historicalFloor(r, sc.floor.id);
      if (!floor) continue;
      const frames = r.result.frames,
        until = n ? frames.length - 1 : p.index;
      const heatmap = !n && ['heat', 'exposure'].includes(p.map);
      if (heatmap) heat(g, c, frames, floor, until, sc.level.grid, p.map === 'exposure');
      const color = n ? colors[n] : opt.t.blue;
      for (const base of [true, false]) {
        g.lineWidth = base ? 5 : 2.6;
        g.globalAlpha = heatmap ? 0.48 : n ? 0.78 : 1;
        g.strokeStyle = base ? opt.t.paper : color;
        g.setLineDash(n ? [6, 5] : []);
        g.beginPath();
        for (let i = 0; i <= until; i++) {
          const a = frames[i],
            b = frames[i - 1];
          if (a.floorId !== floor) continue;
          const pos = c.screen(a.p);
          if (
            !b ||
            b.floorId !== floor ||
            a.transit !== b.transit ||
            (a.distance === b.distance && L.dist(a.p, b.p) > 0)
          )
            g.moveTo(...pos);
          else g.lineTo(...pos);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
      g.setLineDash([]);
      if (!n) {
        for (let i = 0; i < until; i++) {
          const a = frames[i],
            b = frames[i + 1];
          if (
            a.floorId !== floor ||
            b.floorId !== floor ||
            a.transit !== b.transit ||
            a.distance === b.distance
          )
            continue;
          const delta = p.map === 'resources' ? a.resources[p.resource || 0] - b.resources[p.resource || 0] : 0;
          if (delta || (a.exposure.length && p.map === 'path')) {
            g.strokeStyle = delta ? (delta > 0 ? '#ce7023' : opt.t.focus) : '#dd492d';
            g.lineWidth = 3;
            g.beginPath();
            g.moveTo(...c.screen(a.p));
            g.lineTo(...c.screen(b.p));
            g.stroke();
          }
        }
        const dot = (a, r, color) => {
          const [x, y] = c.screen(a.p);
          g.fillStyle = color;
          g.strokeStyle = opt.t.paper;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(x, y, r, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        };
        if (markers)
          for (const a of r.result.log)
            if (a.floorId === floor && a.t <= frames[until].t && markers.includes(a.type))
              dot(a, 5, p.map === 'resources' ? opt.t.focus : '#c26e20');
        if (frames[0].floorId === floor) dot(frames[0], 4, opt.t.focus);
        if (frames[until].floorId === floor) dot(frames[until], 6, color);
        const selected = r.result.log[p.log];
        if (selected?.floorId === floor) dot(selected, 8, '#dc492d');
      }
    }
    g.restore();
  }
  Object.assign(L, {
    reportMapModes: mapModes,
    reportColors: colors,
    overview,
    compareRuns,
    curves,
    ledger,
    paintReport,
    historicalFloor
  });
})();
