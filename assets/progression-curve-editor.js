'use strict';
(() => {
  const P = window.PG;
  const {
    esc,
    btn,
    ib,
    row,
    note,
    heading,
    input,
    select,
    check,
    memo,
    pairs,
    form,
    chunks,
    numeric,
    readMap,
    mapText,
    constraints,
    readLimits
  } = P.ui;
  const fmt = P.fmt;
  const functions = {
    linear: 'base + step × i',
    geometric: 'base × rateⁱ',
    power: 'base + step × i ^ exponent',
    exponential: 'base + step × (exp(rate × i) − 1)',
    logarithm: 'base + step × ln(1 + rate × i)',
    sigmoid: 'base + step / (1 + exp(−rate × (i − 中点)))',
    formula: '自定义公式',
    table: '每一级对应一个数值',
    keys: '在相邻关键点间插值',
    segments: '每一段从 i = 0 开始'
  };
  const keyText = (points) => (points || []).map((p) => p.level + '\t' + p.value).join('\n');
  const segmentText = (rows) =>
    (rows || [])
      .map((r) =>
        [
          r.from,
          r.to,
          r.kind === 'formula'
            ? r.formula
            : {
                linear: 'base+step*i',
                geometric: 'base*pow(rate,i)',
                power: 'base+step*pow(i,exponent)',
                exponential: 'base+step*(exp(rate*i)-1)',
                logarithm: 'base+step*log(1+rate*i)',
                sigmoid: 'base+step/(1+exp(-rate*(i-' + (r.to - r.from) / 2 + ')))'
              }[r.kind]?.replace(/base|step|rate|exponent/g, (k) =>
                r[k] === undefined ? k : '(' + r[k] + ')'
              )
        ].join('\t')
      )
      .join('\n');
  function values(text, start) {
    const nums = [];
    for (const line of chunks(text)) {
      const cells = line.split(/[\s,，]+/);
      if (cells.length === 2 && Number(cells[0]) === start + nums.length) cells.shift();
      if (cells.length !== 1 || !Number.isFinite(+cells[0]))
        throw Error('每行填一个数，或从起始级连续粘贴「等级、数值」两列 · ' + line);
      nums.push(+cells[0]);
    }
    return nums;
  }
  function segments(text) {
    return chunks(text).map((line) => {
      const m = line.match(/^(\d+)[\s,，]+(\d+)[\s,，]+(.+)$/);
      if (!m) throw Error('请分列填写起始级、结束级和公式 · ' + line);
      return { from: +m[1], to: +m[2], kind: 'formula', formula: m[3] };
    });
  }
  function flags(text) {
    const labels = {};
    for (const line of chunks(text)) {
      const match = line.match(/^(\d+)[\s=＝:：,，]+(.+)/);
      if (!match) throw Error('请填写等级和解锁名称 · ' + line);
      labels[+match[1]] = match[2];
    }
    return labels;
  }
  function parseCurve(v, source) {
    const c = {
      ...source,
      name: v.name.trim(),
      kind: v.kind,
      start: +v.start,
      count: +v.count,
      base: +v.base,
      step: +v.step,
      rate: +v.rate,
      exponent: +v.exponent,
      interpolation: v.interpolation,
      params: readMap(v.params),
      overrides: readMap(v.overrides, 'levels')
    };
    readLimits(v, c);
    delete c.markers;
    if (v.markers.trim()) c.markers = flags(v.markers);
    for (const k of ['values', 'segments', 'points', 'formula']) delete c[k];
    if (c.kind === 'keys')
      c.points = Object.entries(readMap(v.points, 'levels'))
        .map(([level, value]) => ({ level: +level, value }))
        .sort((a, b) => a.level - b.level);
    if (c.kind === 'table') {
      c.values = values(v.values, c.start);
      if (!c.values.length) throw Error('请填写逐级数值');
      c.count = c.values.length;
    }
    if (c.kind === 'segments')
      c.segments =
        source.kind === 'segments' && v.segments === segmentText(source.segments)
          ? source.segments
          : segments(v.segments);
    if (c.kind === 'formula') c.formula = v.formula.trim();
    P.validateCurve(c);
    return c;
  }
  const tone = (i) => ['var(--accent)', 'var(--warning-ink)', '#249f8d', '#c35b88', '#8b79dd'][i % 5];
  // Draw from the same evaluated rows used by the table. A missing value breaks the line.
  function plot(set, w = 640, h = 230, marks = {}, interactive = false) {
    const width = Math.max(260, Math.floor(w)),
      left = 62,
      right = width - 18,
      top = 19,
      bottom = h - 29;
    const main = set[0],
      count = main.rows.length;
    let min = 0,
      max = 0;
    const scaled = new Set(set.map((c) => c.curve.unit || '')).size > 1;
    for (const seq of set) {
      seq.divisor = scaled ? Math.max(1e-12, ...seq.rows.map((r) => Math.abs(r.value || 0))) / 100 : 1;
      for (const r of seq.rows)
        if (!r.error) {
          min = Math.min(min, r.value / seq.divisor);
          max = Math.max(max, r.value / seq.divisor);
        }
    }
    if (max === min) max += 1;
    const span = max - min;
    const x = (i) => (count === 1 ? (left + right) / 2 : left + (i * (right - left)) / (count - 1));
    const y = (v, i = 0) => bottom - ((v / set[i].divisor - min) / span) * (bottom - top);
    const label = (v) =>
      (Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 0.001) ? v.toExponential(1) : fmt(v, { display: 2 })) +
      (scaled ? '%' : '');
    const tickCount = width < 410 ? 2 : 5;
    let html = '';
    for (let i = 0; i <= 4; i++) {
      const v = min + (span * i) / 4,
        cy = bottom - ((bottom - top) * i) / 4;
      html += `<line class="pg-gridline" x1="${left}" x2="${right}" y1="${cy}" y2="${cy}"/><text x="${left - 8}" y="${cy + 4}" text-anchor="end">${label(v)}</text>`;
    }
    const ticks = new Set(
      Array.from({ length: tickCount + 1 }, (_, i) => Math.round(((count - 1) * i) / tickCount))
    );
    for (const i of ticks)
      html += `<text x="${x(i)}" y="${bottom + 19}" text-anchor="middle">${main.rows[i].level}</text>`;
    for (const [k, name] of Object.entries(marks)) {
      const pos = +k - main.rows[0].level;
      if (pos < 0 || pos >= count) continue;
      html += `<line class="pg-keyline" x1="${x(pos)}" x2="${x(pos)}" y1="${top}" y2="${bottom}"><title>${esc(k + ' 级 · ' + name)}</title></line>`;
    }
    const path = (rows, i) =>
      rows
        .map((r, j) =>
          r.error
            ? ''
            : (j && !rows[j - 1].error ? 'L' : 'M') + x(j).toFixed(2) + ' ' + y(r.value, i).toFixed(2)
        )
        .join('');
    for (let i = set.length - 1; i >= 0; i--) {
      const seq = set[i];
      html += `<path data-line="${i}" d="${path(seq.rows, i)}" stroke="${tone(i)}" fill="none" stroke-width="${i ? 1.8 : 2.5}" ${i ? 'stroke-dasharray="' + (3 + i * 2) + ' 4"' : ''} stroke-linejoin="round"/>`;
    }
    const keypoints = new Set((main.curve.points || []).map((k) => k.level));
    main.rows.forEach((r, i) => {
      if (r.error) return;
      const key = main.curve.kind === 'keys' && keypoints.has(r.level);
      const flag = key || Object.hasOwn(main.curve.overrides, r.level) || Object.hasOwn(marks, r.level);
      if (count > 100 && !flag && i % Math.ceil(count / 48) !== 0) return;
      const title =
        r.level + ' 级 · ' + fmt(r.value, main.curve) + (main.curve.unit || '') + ' · ' + r.source;
      const edit = interactive && !scaled && (flag || count <= 50);
      html += `<circle cx="${x(i)}" cy="${y(r.value)}" r="${flag ? 5 : count < 36 ? 3 : 1.8}" fill="${flag ? 'var(--warning-ink)' : 'var(--accent)'}" data-dot="${r.level}" ${edit ? 'data-adjust="1"' : ''}><title>${esc(title)}</title></circle>`;
    });
    return {
      html:
        `<svg class="pg-plot" viewBox="0 0 ${width} ${h}" role="img" aria-label="${esc(main.curve.name)} · 等级曲线">${html}</svg>` +
        (scaled ? note('各线单位不同，按各自最大绝对值归一到 100%。表内保留原值。') : ''),
      at: (y) => (min + ((bottom - y) * span) / (bottom - top)) * main.divisor,
      path,
      y,
      scaled
    };
  }
  const ranges = (levels) => {
    const out = [];
    for (const level of levels) {
      const r = out.at(-1);
      if (r && r[1] === level - 1) r[1] = level;
      else out.push([level, level]);
    }
    return out.map(([from, to]) => (from === to ? String(from) : from + '–' + to)).join('、');
  };
  function impactHtml(impact) {
    return impact
      .map((r) => {
        const changed = r.changes.map((c) => c.level);
        return (
          '<section class="pg-section">' +
          heading(r.label + ' · ' + P.labels[r.k]) +
          (changed.length
            ? note(ranges(changed) + ' 级改变') +
              note(
                r.changes
                  .slice(0, 4)
                  .map((c) => c.level + ' 级 ' + c.from + ' → ' + c.to)
                  .join('，') + (changed.length > 4 ? '…' : '')
              )
            : note('数值不变')) +
          (r.protected.length ? note(ranges(r.protected) + ' 级已独立配置，保留原值。') : '') +
          (r.unit
            ? note('单位由「' + (r.unit[0] || '未指定') + '」变为「' + (r.unit[1] || '未指定') + '」。')
            : '') +
          (r.errors.length ? note(r.errors[0], 'pg-warning') : '') +
          '</section>'
        );
      })
      .join('');
  }
  Object.assign(P.ui, { plot, ranges, impactHtml });
  P.modules.push((e) => {
    const { ui, actions, fields } = e;
    const curve = () => e.a.growthCurves.get(ui.curve) || e.d.growthCurves[0];
    const go = (id) => {
      ui.curve = id;
      ui.curvePage = 0;
      ui.view = 'curves';
      ui.tab = 'levels';
      ui.search = '';
      ui.overlay = [];
      ui.benefit = '';
      ui.income = 0;
      ui.curveQuery = '';
      e.host.dismiss();
      e.render();
      e.other.scrollTop = 0;
    };
    function commit(next, before, activate = true) {
      const save = () => {
        const err = e.saveDefinition('growthCurves', next);
        if (err) return err;
        if (activate && e.graph && !before) go(next.id);
      };
      if (!before) return save();
      const impact = P.curveImpact(e.a, before.id, next);
      if (!impact.length) return save();
      const old = P.series(before, { from: next.start, count: next.count }),
        proposed = P.series(next);
      const chart = plot(
        [
          { curve: next, rows: proposed },
          { curve: before, rows: old }
        ],
        430,
        165
      );
      form(
        '核对共享曲线 · ' + next.name,
        chart.html +
          note('实线为修改后，虚线为当前值。共 ' + impact.length + ' 处引用。') +
          impactHtml(impact),
        save,
        '更新共享曲线'
      );
    }
    function edit(id, duplicate = false) {
      const old = e.a.growthCurves.get(id);
      const source = old ? structuredClone(old) : P.create('growthCurves', { name: '' });
      if (duplicate) {
        source.id = P.id();
        source.name += ' 副本';
      }
      const usage = old && !duplicate ? e.a.curveUsers(id).length : 0;
      const hint =
        'i 从 0 开始，level 或 等级 表示当前等级。可用 + − * /、min、max、pow、sqrt、log、exp、abs、floor、ceil 和 round。';
      const f = form(
        old && !duplicate ? '编辑成长曲线' : '新建成长曲线',
        input('name', '曲线名称', source.name, 'text', '', 'required') +
          select('kind', '计算方式', Object.entries(P.curveKinds), source.kind) +
          row(
            numeric('start', '起始级', source.start, 0, '', true),
            numeric('count', '预览级数', source.count, 1, 10000, true)
          ) +
          '<div class="pg-eqn"></div>' +
          '<div data-method="linear geometric power exponential logarithm sigmoid formula segments" class="pg-params">' +
          row(numeric('base', '基础值 base', source.base), numeric('step', '步长 step', source.step)) +
          row(
            numeric('rate', '倍率 rate', source.rate),
            numeric('exponent', '幂次 exponent', source.exponent)
          ) +
          '</div>' +
          '<div data-method="formula">' +
          input('formula', '公式', source.formula || 'base + step * i') +
          '</div>' +
          '<div data-method="segments">' +
          memo(
            'segments',
            '每行填起始级、结束级和公式',
            segmentText(source.segments) || '1\t5\tbase + step * i\n6\t10\t15 + i * 3',
            4
          ) +
          note('每一段独立计算，起止级均计入。') +
          '</div>' +
          '<div data-method="table">' +
          memo('values', '逐级数值 · 可粘贴一列数值或等级和数值两列', source.values?.join('\n') || '', 6) +
          note('级数由粘贴行数决定。') +
          '</div>' +
          '<div data-method="keys">' +
          memo('points', '关键点 · 每行填等级和数值', keyText(source.points) || '1\t5\n5\t15\n10\t30', 4) +
          select('interpolation', '插值方式', Object.entries(P.interpolation), source.interpolation) +
          '</div>' +
          '<div data-method="formula segments">' +
          note(hint) +
          memo('params', '公式变量 · 每行如 速度 = 2', mapText(source.params), 2) +
          '</div>' +
          '<div class="pg-test-chart" role="status"></div>' +
          constraints(source) +
          memo('markers', '关键解锁 · 每行如 5 深海认证', mapText(source.markers), 2) +
          memo('overrides', '单级覆盖 · 每行如 5 = 30，删除该行即恢复公式', mapText(source.overrides), 3),
        (v) => {
          try {
            const next = parseCurve(v, source);
            const invalid = P.series(next, { variables: ui.variables }).find((r) => r.error);
            if (invalid) return invalid.error;
            return commit(next, duplicate ? null : old);
          } catch (err) {
            return err.message;
          }
        },
        usage ? '核对影响' : '保存曲线'
      );
      function update() {
        const method = f.elements.kind.value;
        f.querySelector('.pg-eqn').innerHTML = note(functions[method]);
        for (const part of f.querySelectorAll('[data-method]'))
          part.hidden = !part.dataset.method.split(' ').includes(method);
        f.elements.count.closest('label').hidden = method === 'table';
        for (const [field, kinds] of Object.entries({
          exponent: ['power'],
          rate: ['geometric', 'exponential', 'logarithm', 'sigmoid'],
          step: ['linear', 'power', 'exponential', 'logarithm', 'sigmoid']
        })) {
          f.elements[field].closest('label').hidden = !['formula', 'segments', ...kinds].includes(method);
        }
        const target = f.querySelector('.pg-test-chart'),
          v = Object.fromEntries(new FormData(f));
        try {
          const next = parseCurve({ ...v, name: v.name || '预览' }, source),
            rows = P.series(next, { variables: ui.variables }),
            missing = rows.find((r) => r.error);
          target.innerHTML =
            plot(
              [
                { curve: next, rows },
                ...(old ? [{ curve: old, rows: P.series(old, { from: next.start, count: next.count }) }] : [])
              ],
              Math.max(275, target.clientWidth),
              150
            ).html +
            (missing
              ? note(missing.error, 'pg-warning')
              : note(
                  rows[0].level +
                    '–' +
                    rows.at(-1).level +
                    ' 级 · 累计 ' +
                    fmt(rows.at(-1).sum, next) +
                    next.unit +
                    (old ? ' · 虚线为原曲线' : '')
                ));
        } catch (err) {
          target.innerHTML = note(err.message, 'pg-warning');
        }
      }
      f.oninput = update;
      f.onchange = update;
      update();
    }
    function adjust(c, level, value, restore = false) {
      const next = structuredClone(c);
      if (restore) {
        delete next.overrides[level];
        return next;
      }
      if (c.kind === 'keys' && !Object.hasOwn(c.overrides, level) && c.points.some((p) => p.level === level))
        next.points.find((p) => p.level === level).value = value;
      else if (c.kind === 'table' && !Object.hasOwn(c.overrides, level)) next.values[level - c.start] = value;
      else next.overrides[level] = value;
      return next;
    }
    const markers = (c) => {
      const out = { ...c.markers };
      for (const { item } of e.a.curveUsers(c.id))
        if (item)
          for (const t of e.a.tiers(item.id))
            if (t.breakpoint) out[t.level] ??= t.notes || item.name + '突破';
      return out;
    };
    function compare() {
      const c = curve(),
        others = e.d.growthCurves.filter((t) => t !== c);
      const f = form(
        '叠加曲线',
        note('实线为「' + c.name + '」。选择其他曲线作为虚线对照。') +
          (others.map((t) => check('compare', t.name, ui.overlay?.includes(t.id), t.id)).join('') ||
            note('暂时没有其他曲线。')) +
          select('benefit', '计算边际收益', [['', '当前曲线'], ...pairs(others)], ui.benefit || '') +
          note('边际收益为相邻两级的收益差。可选择对应的属性增长曲线。'),
        (v, action, data) => {
          ui.overlay = data.getAll('compare');
          ui.benefit = v.benefit;
          e.render();
        },
        '查看对照'
      );
      return f;
    }
    function paste() {
      const c = curve();
      form(
        '批量覆盖等级数值',
        numeric('from', '起始级', c.start, c.start, c.start + c.count - 1, true) +
          memo('values', '逐行粘贴数值，或粘贴等级和数值两列', '', 7) +
          note('只覆盖粘贴范围。清除单级覆盖即可恢复原公式。'),
        (v) => {
          const next = structuredClone(c);
          try {
            const rows = values(v.values, +v.from);
            if (!rows.length || +v.from + rows.length > c.start + c.count) return '请检查起始级和粘贴行数';
            rows.forEach((num, i) => (next.overrides[+v.from + i] = num));
            return commit(next, c, false);
          } catch (err) {
            return err.message;
          }
        },
        '应用覆盖'
      );
    }
    function dragPlot(root, c, set, chart) {
      const svg = root.querySelector('.pg-plot'),
        line = svg.querySelector('[data-line="0"]');
      const status = root.querySelector('.pg-pointer');
      let drag = null;
      const coords = (ev) =>
        new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
      svg.onpointerdown = (ev) => {
        const el = ev.target.closest('[data-adjust]');
        if (!el || ev.button !== 0 || drag) return;
        const level = +el.dataset.dot;
        drag = { el, level, id: ev.pointerId, start: coords(ev).y, base: set[0].rows[level - c.start].value };
        svg.setPointerCapture(ev.pointerId);
        ev.preventDefault();
      };
      svg.onpointermove = (ev) => {
        if (drag?.id !== ev.pointerId) return;
        const delta = coords(ev).y - drag.start;
        if (Math.abs(delta) < 2 && !drag.draft) return;
        const value = P.precise(drag.base + chart.at(drag.start + delta) - chart.at(drag.start), {
          ...c,
          precision: Math.min(c.precision, c.display)
        });
        drag.draft = adjust(c, drag.level, value);
        const rows = P.series(drag.draft);
        line.setAttribute('d', chart.path(rows, 0));
        for (const dot of svg.querySelectorAll('[data-dot]'))
          dot.setAttribute('cy', chart.y(rows[+dot.dataset.dot - c.start].value));
        status.textContent = drag.level + ' 级 · ' + fmt(drag.base, c) + ' → ' + fmt(value, c) + c.unit;
      };
      svg.onpointerup = (ev) => {
        if (drag?.id !== ev.pointerId) return;
        const { draft, level } = drag;
        drag = null;
        if (draft) {
          e.render();
          const error = commit(draft, c, false);
          if (error) e.toast(error);
        } else {
          ui.curvePage = Math.floor((level - c.start) / 100);
          ui.curveQuery = '';
          e.render();
          const cell = e.other.querySelector('[data-key="' + level + '"][data-field="curveValue"]');
          cell?.focus();
          cell?.select();
        }
      };
      svg.onpointercancel = () => {
        drag = null;
        e.render();
      };
    }
    const amount = (r, c) => (r.error ? '—' : fmt(r.value, c) + c.unit);
    function renderCurve() {
      const c = curve(),
        root = e.other;
      width = root.clientWidth;
      if (!c) {
        root.innerHTML =
          '<div class="pg-curve-empty">' +
          heading('工程还没有成长曲线') +
          note('可用公式、表格或关键点定义升级需要的经验、材料和奖励。') +
          btn('curveEdit', '新建曲线', 'add', '', 'pg-primary') +
          '</div>';
        return;
      }
      const thisId = c.id;
      ui.curve = thisId;
      const income = ui.income || 0,
        benefit = e.a.growthCurves.get(ui.benefit);
      const rows = P.series(c, { income, benefit, variables: ui.variables }),
        end = rows.at(-1);
      const set = [
        { curve: c, rows },
        ...e.d.growthCurves
          .filter((t) => t.id !== thisId && ui.overlay?.includes(t.id))
          .map((t) => ({
            curve: t,
            rows: P.series(t, { from: c.start, count: c.count, variables: ui.variables })
          }))
      ];
      const marks = markers(c);
      const chart = plot(
        set,
        Math.max(260, root.clientWidth - (root.clientWidth < 500 ? 36 : 56)),
        root.clientWidth < 500 ? 184 : 225,
        marks,
        true
      );
      const legend = set
        .map(
          ({ curve: t }, i) =>
            `<span style="--line:${tone(i)}">${esc(t.name + (t.unit ? ' / ' + t.unit : ''))}</span>`
        )
        .join('');
      const category = ui.curveQuery || '';
      const subset = rows.filter(
        (r) =>
          !category ||
          (category === 'marks'
            ? marks[r.level]
            : category === 'errors'
              ? r.error || r.anomaly
              : Object.hasOwn(c.overrides, r.level))
      );
      const pages = Math.max(1, Math.ceil(subset.length / 100));
      ui.curvePage = Math.max(0, Math.min(pages - 1, ui.curvePage || 0));
      const page = ui.curvePage * 100;
      const rate = (v) => (v === null || v === undefined ? '—' : fmt(v * 100, { display: 1 }) + '%');
      const pager =
        pages === 1
          ? ''
          : row(
              ib('curvePage', '上页', 'back', '-1'),
              note(ui.curvePage + 1 + ' / ' + pages),
              btn('curvePage', '下页', '', '1')
            );
      const table = subset
        .slice(page, page + 100)
        .map((r) => {
          const alert = r.error || r.anomaly,
            own = Object.hasOwn(c.overrides, r.level);
          const mark = marks[r.level];
          const cell = r.error
            ? note(r.error, 'pg-warning')
            : `<input type="number" step="any" required data-field="curveValue" data-key="${r.level}" aria-label="第 ${r.level} 级数值" value="${r.value}" title="${esc(r.source + ' · 原值 ' + r.raw)}">`;
          return `<tr data-level="${r.level}" class="${mark ? 'is-key' : ''}"><th>${r.level}${mark ? ' ◆' : ''}</th><td>${cell}</td>
       ${set
         .slice(1)
         .map(({ rows: list, curve: t }) => '<td>' + esc(amount(list[r.level - c.start], t)) + '</td>')
         .join('')}
       <td>${fmt(r.sum, c)}</td><td>${fmt(r.delta, c)}</td><td class="${alert ? 'pg-warning' : ''}">${rate(r.rate)}${alert ? ' !' : ''}</td>
       <td>${fmt(r.marginal, benefit || c)}</td><td>${r.runs ?? '—'}</td>
       <td>${own ? btn('inheritValue', '恢复继承', 'undo', r.level, 'pg-flat') : esc(r.source || '检查公式')}</td><td>${esc(mark || '')}</td></tr>`;
        })
        .join('');
      root.innerHTML = `<section class="pg-curve">
       <div class="pg-curve-controls"><select aria-label="当前成长曲线" data-field="curve">${P.ui.options(pairs(e.d.growthCurves), c.id)}</select>
        ${btn('curveEdit', '编辑', 'sliders', c.id, 'pg-primary')}${ib('curveEdit', '新建曲线', 'add')}
        ${btn('overlay', '对照', 'layers')}${btn('pasteCurve', '粘贴数值', 'list')}
       </div>
       <div class="pg-curve-totals"><div><small>累计 · ${c.start}–${end.level} 级</small><strong>${fmt(end.sum, c)}${esc(c.unit)}</strong></div>
       <div><small>第 ${end.level} 级</small><strong>${fmt(end.value, c)}${esc(c.unit)}</strong></div>
       ${input('curveIncome', '每局收入' + (c.unit ? ' / ' + c.unit : ''), income || '', 'number', '', 'min="0" step="any" placeholder="输入后估算"')}
       <div><small>预计局数</small><strong>${end.runs ?? '—'}</strong></div></div>
       ${income > 0 ? note('每局固定获得 ' + income + c.unit + '，从 0 开始。累计需求 ÷ 每局收入，向上取整。') : ''}
       <div class="pg-chart-legend">${legend}</div>
       ${chart.html}<div class="pg-pointer" role="status">${note(chart.scaled ? '取消对照后可拖动单级数值。' : c.count > 50 ? '在下表编辑单级数值，◆ 标记关键解锁。' : '拖动圆点调整数值，◆ 标记关键解锁。')}</div>
       <div class="pg-curve-controls"><strong>逐级数值</strong>
        <select aria-label="筛选等级" data-field="curveQuery">${P.ui.options(
          [
            ['', '全部 ' + rows.length + ' 级'],
            ['marks', '关键解锁'],
            ['own', '单级覆盖'],
            ['errors', '跳变或错误']
          ],
          category
        )}</select>
        ${pager}
       </div>
       <div class="pg-values-scroll"><table class="pg-values"><thead><tr><th>等级</th><th>本级${esc(c.unit ? ' / ' + c.unit : '')}</th>${set
         .slice(1)
         .map((t) => '<th>' + esc(t.curve.name) + '</th>')
         .join(
           ''
         )}<th>累计</th><th>增量</th><th>增长率</th><th>边际收益</th><th>局数</th><th>来源</th><th>关键解锁</th></tr></thead><tbody>${table}</tbody></table></div>
       ${!subset.length ? note('没有符合筛选的等级。') : ''}
       ${note('数值下降、为负或增幅超过 50% 时标出 ! 。边际收益按「' + (benefit || c).name + '」相邻级差计算。')}
       </section>`;
      dragPlot(root, c, set, chart);
    }
    const previous = e.renderInspector;
    e.renderInspector = () => {
      if (ui.view !== 'curves') return previous?.();
      const c = curve();
      const top = heading('成长曲线', ib('dismiss', '收起侧栏', 'close', '', 'pg-mobile'));
      if (!c) {
        e.right.innerHTML = top + btn('curveEdit', '新建曲线', 'add');
        return true;
      }
      const references = e.a.curveUsers(c.id);
      const marks = markers(c);
      e.right.innerHTML =
        top +
        heading(c.name, ib('curveEdit', '编辑曲线', 'sliders', c.id)) +
        note(
          P.curveKinds[c.kind] +
            ' · ' +
            (c.kind === 'keys'
              ? P.interpolation[c.interpolation]
              : c.kind === 'formula'
                ? c.formula
                : functions[c.kind])
        ) +
        note(
          c.start +
            '–' +
            (c.start + c.count - 1) +
            ' 级 · ' +
            P.rounds[c.round] +
            ' · 计算 ' +
            c.precision +
            ' 位，显示 ' +
            c.display +
            ' 位'
        ) +
        row(
          btn('curveCopy', '独立副本', 'copy', c.id),
          btn('curveDelete', '移除', 'remove', c.id, 'pg-danger')
        ) +
        heading('引用 · ' + references.length) +
        (references
          .map(
            ({ k, r, item }) =>
              btn(
                item ? 'jump' : 'track',
                (item?.name || r.name || e.a.caption('growthTracks', r.trackId)) + ' · ' + P.labels[k],
                'link',
                item?.id || r.trackId || r.id,
                'pg-wide pg-flat'
              ) + (r.parameters || r.overrides ? note('含独立参数或单级覆盖') : '')
          )
          .join('') || note('可在等级体系、成长效果或资源成本里选用此曲线。')) +
        (Object.keys(marks).length
          ? heading('关键解锁') +
            Object.entries(marks)
              .map(([l, v]) => note(l + ' 级 · ' + v))
              .join('')
          : '') +
        heading('等级与效果') +
        btn('levels', '查看等级与规则', 'list', '', 'pg-wide') +
        btn('statTest', '试算属性叠加', 'sliders', '', 'pg-wide');
      return true;
    };
    e.views.curves = '成长曲线';
    e.view.curves = renderCurve;
    Object.assign(actions, {
      curveView: go,
      curveEdit: (id) => edit(id),
      curveCopy: (id) => edit(id, true),
      curveDelete: (id) => e.removeDefinition('growthCurves', e.a.growthCurves.get(id)),
      overlay: compare,
      pasteCurve: paste,
      curvePage: (n) => {
        ui.curvePage += +n;
        e.render();
      },
      inheritValue: (level) => {
        const c = curve();
        const err = commit(adjust(c, +level, null, true), c, false);
        if (err) e.toast(err);
      }
    });
    Object.assign(fields, {
      curve: go,
      curveIncome: (v) => {
        ui.income = v;
        e.render();
      },
      curveQuery: (v) => {
        ui.curveQuery = v;
        ui.curvePage = 0;
        e.render();
      },
      curveValue: (v, level, el) => {
        const c = curve(),
          old = P.curvePoint(c, +level);
        el.value = old.value;
        if (v === old.value) return;
        const err = commit(adjust(c, +level, v), c, false);
        if (err) e.toast(err);
      }
    });
    let width = 0;
    const observer = new ResizeObserver(() => {
      if (
        ui.view !== 'curves' ||
        !e.active() ||
        width === e.other.clientWidth ||
        e.other.querySelector('input:focus,select:focus')
      )
        return;
      width = e.other.clientWidth;
      renderCurve();
    });
    observer.observe(e.other);
  });
})();
