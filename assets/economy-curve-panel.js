'use strict';
(() => {
  const E = window.EC,
    { esc } = K,
    {
      button,
      select,
      input,
      toolrow,
      line,
      nav,
      field,
      choose,
      raw,
      optional,
      number,
      check,
      duo,
      note,
      details,
      submit,
      pairs,
      blank,
      uid,
      fmt,
      qty,
      parts,
      empty
    } = E.labUI;
  const extent = (values) => {
    let lo = Infinity,
      hi = -Infinity;
    for (const v of values)
      if (Number.isFinite(v)) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    if (!Number.isFinite(lo)) return [0, 1];
    return lo === hi ? [lo - 1, hi + 1] : [lo, hi];
  };
  function axis(range, from, to, log = false) {
    const map = log ? Math.log10 : (x) => x,
      unmap = log ? (x) => 10 ** x : (x) => x;
    const [a, b] = range.map(map);
    E.check(Number.isFinite(a) && Number.isFinite(b), '对数坐标需要正数。请调整范围或切回线性坐标。');
    return {
      pos: (v) => from + ((map(v) - a) / (b - a)) * (to - from),
      read: (p) => unmap(a + ((p - from) / (to - from)) * (b - a))
    };
  }
  const num = (v) => +v.toFixed(2);
  function chart(w, h, series, opts = {}) {
    const left = 56,
      right = w - (opts.dual ? 52 : 22),
      top = 32,
      bottom = h - 44;
    const xr = opts.domain || extent(series.flatMap((a) => a.samples.map((p) => p.x)));
    const ys = [0, 1].map((axis) =>
      series.filter((a) => (a.axis || 0) === axis).flatMap((a) => a.samples.map((p) => p.y))
    );
    if (opts.target) ys[0].push(...opts.target);
    const yAxes = ys.map((values) => {
      const r = extent(values);
      if (opts.logY && r[0] <= 0 && values.every((n) => n > 0)) r[0] = Math.min(...values) / 2;
      if (!opts.logY) {
        const pad = (r[1] - r[0]) * 0.1;
        r[0] -= pad;
        r[1] += pad;
      }
      return axis(r, bottom, top, !!opts.logY && values.length > 0);
    });
    const x = axis(xr, left, right, opts.logX),
      y = yAxes[0];
    const l = (x1, y1, x2, y2, cls = 'ec-guide') =>
      '<path class="' + cls + '" d="M ' + x1 + ' ' + y1 + ' L ' + x2 + ' ' + y2 + '"/>';
    const txt = (x, y, value, anchor = 'middle') =>
      '<text x="' + x + '" y="' + y + '" text-anchor="' + anchor + '">' + esc(value) + '</text>';
    let svg =
      '<svg role="img" aria-label="' +
      esc(opts.title || '曲线图') +
      '" class="ec-plot" viewBox="0 0 ' +
      w +
      ' ' +
      h +
      '" width="' +
      w +
      '" height="' +
      h +
      '">';
    const nx = Math.max(2, Math.min(8, Math.floor((right - left) / 68))),
      ny = Math.max(2, Math.min(7, Math.floor((bottom - top) / 48)));
    const tick = (v) => (Math.abs(v) < 1e-10 ? '0' : String(+v.toPrecision(4)));
    for (let i = 0; i <= nx; i++) {
      const px = left + ((right - left) * i) / nx;
      svg += l(px, top, px, bottom) + txt(px, bottom + 17, tick(x.read(px)));
    }
    for (let i = 0; i <= ny; i++) {
      const py = bottom + ((top - bottom) * i) / ny;
      svg += l(left, py, right, py) + txt(left - 9, py + 4, tick(y.read(py)), 'end');
      if (opts.dual) svg += txt(right + 6, py + 4, tick(yAxes[1].read(py)), 'start');
    }
    svg += txt(left, 16, opts.yTitle || '', 'start') + txt((left + right) / 2, h - 6, opts.xTitle || '');
    if (opts.secondTitle) svg += txt(right, 16, opts.secondTitle, 'end');
    if (opts.target?.length === 2)
      svg +=
        '<rect class="ec-tolerance" x="' +
        left +
        '" y="' +
        y.pos(opts.target[1]) +
        '" width="' +
        (right - left) +
        '" height="' +
        Math.abs(y.pos(opts.target[0]) - y.pos(opts.target[1])) +
        '"/>';
    for (const v of opts.target || []) svg += l(left, y.pos(v), right, y.pos(v), 'ec-threshold');
    if (opts.at >= xr[0] && opts.at <= xr[1])
      svg += l(x.pos(opts.at), top, x.pos(opts.at), bottom, 'ec-read-line');
    for (const [i, a] of series.entries()) {
      const vertical = yAxes[a.axis || 0];
      let path = '',
        valid = false;
      for (const p of a.samples) {
        if (!Number.isFinite(p.y) || !Number.isFinite(p.x)) {
          valid = false;
          continue;
        }
        const px = num(x.pos(p.x)),
          py = num(vertical.pos(p.y));
        if (!Number.isFinite(px) || !Number.isFinite(py)) {
          valid = false;
          continue;
        }
        if (a.exact)
          svg += '<circle cx="' + px + '" cy="' + py + '" r="3" class="ec-dot ec-color-' + (i % 5) + '"/>';
        else path += !valid ? 'M' + px + ' ' + py : a.step ? 'H' + px + 'V' + py : 'L' + px + ' ' + py;
        valid = true;
      }
      svg +=
        '<path class="ec-line ec-color-' +
        (i % 5) +
        (a.reference ? ' ec-reference' : '') +
        '" d="' +
        path +
        '"/>';
    }
    for (const p of opts.points || []) {
      const px = num(x.pos(p.at)),
        py = num(y.pos(p.amount));
      if (!Number.isFinite(px) || !Number.isFinite(py) || px < left - 1 || px > right + 1) continue;
      if (opts.handles && opts.point === p.id) {
        for (const side of ['in', 'out'])
          if (p[side + 'X'] !== undefined && p[side + 'Y'] !== undefined) {
            const u = x.pos(p[side + 'X']),
              v = y.pos(p[side + 'Y']);
            svg +=
              l(px, py, u, v, 'ec-handle-line') +
              '<circle data-control="' +
              esc(p.id) +
              '" data-side="' +
              side +
              '" class="ec-handle" cx="' +
              u +
              '" cy="' +
              v +
              '" r="6"/>';
          }
      }
      svg +=
        '<g data-control="' +
        esc(p.id) +
        '" role="button" aria-label="' +
        esc((opts.xTitle || '输入') + ' ' + fmt(p.at) + '，' + fmt(p.amount)) +
        '" tabindex="0" class="ec-control' +
        (p.id === opts.point ? ' ec-active' : '') +
        '"><circle cx="' +
        px +
        '" cy="' +
        py +
        '" r="13" fill="transparent"/><circle cx="' +
        px +
        '" cy="' +
        py +
        '" r="5" class="ec-marker"/><title>' +
        esc(fmt(p.at) + ' → ' + fmt(p.amount)) +
        '</title></g>';
    }
    return { html: svg + '</svg>', x, y, left, right, top, bottom };
  }
  E.chart = chart;
  parts.push((L) => {
    const {
      v,
      id,
      current,
      data,
      open,
      host,
      content,
      context,
      commit,
      views,
      forms,
      panels,
      hooks,
      fields,
      actions,
      showInspector,
      center,
      state,
      guard
    } = L;
    const initial = () => ({ at: null, compare: [], target: [], point: null, scale: 'linear', axes: 'auto' });
    let g = initial(),
      drag = null;
    const reset = () => {
      g = initial();
      drag = null;
    };
    const active = () => current('ecCurves');
    const curve = (key = id('ecCurves')) => context().curve().prepare(key);
    const point = () => {
      try {
        const list = curve().p;
        return list.find((p) => p.id === g.point) || list[Math.floor(list.length / 2)];
      } catch {
        return null;
      }
    };
    const title = (s, u) => (s || '') + (u ? ' (' + u + ')' : '');
    const attach = new WeakMap();
    function plot(el, temp) {
      const key = el.dataset.chart,
        side = el.dataset.side === 'true',
        q = side ? initial() : g;
      const c = temp || context(),
        sc = c.sc;
      const box = el.getBoundingClientRect(),
        w = Math.max(270, Math.floor(box.width)),
        h = Math.max(214, Math.floor(box.height));
      try {
        const { a, p, min, max } = c.curve().prepare(key);
        const xs =
          q.at ?? p.find((r) => r.id === q.point)?.at ?? p[Math.floor(p.length / 2)]?.at ?? (min + max) / 2;
        const ids = [key, ...q.compare.filter((k) => k !== key && sc.m.ecCurves.has(k))];
        const values = E.compareCurves(
          sc,
          ids,
          xs,
          q.target,
          Math.min(400, Math.max(80, Math.floor(w / 3))),
          c
        );
        const normal = q.axes === 'normalize';
        let dual = '',
          baseRange;
        const unit = a.unit || '';
        const series = values.map((r, i) => {
          const row = r.a,
            same = E.same(sc.unit(unit).dims, sc.unit(row.unit).dims);
          const norm = extent(r.samples.map((s) => s.y));
          const axis = !normal && !same ? 1 : 0;
          if (axis) {
            dual ||= row.unit || '无单位';
            E.check(
              E.same(sc.unit(dual === '无单位' ? '' : dual).dims, sc.unit(row.unit).dims),
              '超过两种输出单位，请改用归一化'
            );
          }
          const convert = (y) =>
            normal
              ? ((y - norm[0]) / (norm[1] - norm[0])) * 100
              : E.convert(sc, y, row.unit, axis ? (dual === '无单位' ? '' : dual) : unit);
          if (!i) baseRange = convert;
          const samples = r.samples.map((s) => ({
            x: E.convert(sc, s.x, row.inputUnit, a.inputUnit),
            y: s.y === undefined ? undefined : convert(s.y)
          }));
          return {
            samples,
            axis,
            step: row.interpolation === 'step',
            exact: row.interpolation === 'exact',
            reference: row.origin === 'reference'
          };
        });
        const options = {
          title: a.name,
          at: xs,
          target: q.target.map(baseRange),
          dual: !!dual,
          secondTitle: dual,
          xTitle: title(a.input || '输入', a.inputUnit),
          yTitle: normal ? '归一化 (%)' : title(a.output || '输出', unit),
          logX: q.scale === 'logX',
          logY: q.scale === 'logY',
          point: point()?.id,
          handles: a.interpolation === 'bezier',
          points: side || normal || a.origin === 'reference' ? [] : p.slice(0, 2000)
        };
        const geometry = chart(w, h, series, options);
        el.innerHTML = geometry.html;
        attach.set(el, { ...geometry, a, p, w, h });
        const boxEl = el.closest('.ec-curve');
        const out = boxEl.querySelector('.ec-curve-values');
        if (out)
          out.innerHTML = values
            .map((r, i) => {
              const compare =
                i > 0 && r.diff !== undefined
                  ? '　差值 ' +
                    qty(r.diff, a.unit) +
                    (r.percent !== undefined ? ' (' + fmt(r.percent, 2) + '%)' : '')
                  : '';
              const growth = r.growth !== undefined ? '　较上一采样点 ' + fmt(r.growth, 2) + '%' : '';
              const crossings = r.crossings.length
                ? '　交点约在 ' +
                  r.crossings
                    .slice(0, 6)
                    .map((x) => fmt(x, 2))
                    .join('、')
                : '';
              const thresholds = r.thresholds.length
                ? '　达到目标边界 ' +
                  r.thresholds
                    .slice(0, 6)
                    .map((t) => fmt(t.x, 2))
                    .join('、')
                : '';
              const outside =
                r.outside.length && q.target.length === 2 ? '　' + r.outside.length + ' 处采样超出范围' : '';
              return (
                '<div class="ec-legend ec-color-' +
                (i % 5) +
                '"><strong>' +
                esc(r.a.name) +
                (r.a.origin === 'reference' ? '（参考）' : '') +
                '</strong><b>' +
                esc(qty(r.y, r.a.unit)) +
                '</b>' +
                '<small>' +
                esc((r.error || '') + compare + growth + crossings + thresholds + outside) +
                '</small></div>' +
                r.warnings
                  .slice(0, 3)
                  .map((message) => '<p class="ec-warn">' + esc(message) + '</p>')
                  .join('')
              );
            })
            .join('');
        const read = boxEl.querySelector('[data-lab-field=read-x]');
        if (read && document.activeElement !== read) read.value = String(E.clean(xs));
      } catch (e) {
        attach.delete(el);
        el.innerHTML = '<p class="ec-warn">' + esc(e.message) + '</p>';
        const out = el.closest('.ec-curve').querySelector('.ec-curve-values');
        if (out) out.textContent = '';
      }
    }
    const observer = new ResizeObserver((list) => {
      for (const { target } of list) {
        if (!target.isConnected || drag) continue;
        const last = attach.get(target);
        const box = target.getBoundingClientRect();
        if (
          last &&
          last.w === Math.max(270, Math.floor(box.width)) &&
          last.h === Math.max(214, Math.floor(box.height))
        )
          continue;
        plot(target);
      }
    });
    function mount() {
      observer.disconnect();
      for (const el of content.querySelectorAll('[data-chart]')) {
        observer.observe(el);
        plot(el);
      }
    }
    const activePlot = () => content.querySelector('[data-chart][data-side="false"]');
    function inspect() {
      const el = activePlot();
      if (el) plot(el);
      showInspector();
    }
    views.ecCurves = (key, side = false) => {
      const a = data('ecCurves', key);
      if (!a)
        return empty(
          '从控制点、表格或公式开始',
          '同一条数值曲线可以供多个公式取值。参考曲线只供对照。',
          button('new', '新建曲线', 'ecCurves', 'ec-primary')
        );
      const controls = side
        ? ''
        : toolrow(
            select('curve', '当前曲线', pairs(v.d.ecCurves), key) +
              button('compare', '叠加对照') +
              button('settings', '曲线设置', 'ecCurves') +
              (['points', 'formula'].includes(a.origin)
                ? button('add-point', a.origin === 'formula' ? '局部覆盖' : '添加点')
                : '') +
              (a.origin === 'table' ? nav('ecTables', a.tableId, '打开源表', '') : '') +
              button('sample-table', '采样为表') +
              button('new', '新建曲线', 'ecCurves') +
              button('copy', '复制', 'ecCurves')
          );
      return (
        controls +
        '<section class="ec-curve">' +
        (side
          ? ''
          : toolrow(
              '<span>' +
                esc(E.curveSources[a.origin]) +
                '</span>' +
                '<label class="ec-at">' +
                esc(a.input || '输入') +
                input('read-x', '读数位置', g.at ?? '', 'type="number" step="any"') +
                esc(a.inputUnit || '') +
                '</label>' +
                select(
                  'axis',
                  '坐标轴',
                  { linear: '线性坐标', logY: '纵轴对数', logX: '横轴对数' },
                  g.scale
                ) +
                button('inspect', '详情', '', 'ec-mobile')
            )) +
        '<div class="ec-chart-host" data-chart="' +
        esc(key) +
        '" data-side="' +
        side +
        '"></div><div class="ec-curve-values"></div></section>'
      );
    };
    fields.curve = (el) => L.go('ecCurves', el.value);
    fields.axis = (el) => {
      g.scale = el.value;
      inspect();
    };
    fields['read-x'] = (el) => {
      if (el.value && Number.isFinite(+el.value)) {
        if (g.at !== +el.value) {
          g.at = +el.value;
          plot(activePlot());
        }
      }
    };
    function settings(p) {
      const a = p.draft || data('ecCurves', p.key) || {};
      const tableId = a.tableId || id('ecTables'),
        origin = a.origin || (v.view === 'ecTables' && tableId ? 'table' : 'points');
      const columns = context().grid().columns.get(tableId) || [],
        cols = pairs(columns),
        fresh = p.fresh,
        units = (i) => (columns[i] ? E.unitName(E.definition(v.sc.m, columns[i])) : '');
      const base = origin === 'table' && p.fresh;
      const from =
        origin === 'table'
          ? select('curve-table', '来源表', pairs(v.d.ecTables), tableId) +
            duo(
              choose('xId', '输入列', cols, a.xId || cols[0]?.[0]),
              choose('yId', '输出列', cols, a.yId || cols[1]?.[0])
            ) +
            note('拖动控制点会修改来源表的数据。')
          : origin === 'formula'
            ? field('formula', '公式', v.sc.readable(a.formula ?? '1 + [x] / 100'), 'required') +
              note('[x] 是所填单位下的坐标数，[input] 带输入单位。点位覆盖只影响指定输入。')
            : fresh
              ? choose('shape', '控制点预设', E.shapes, 'linear') +
                duo(number('minY', '起始输出', 0), number('maxY', '结束输出', 1)) +
                number('count', '分段数', 5, 'min="1" max="10000"')
              : '';
      const readonly = a.id && origin === 'reference';
      return {
        title: fresh ? '新建数值曲线' : '曲线设置',
        html:
          submit(
            'curve',
            field('name', '曲线名称', a.name, 'autofocus required') +
              (fresh ? select('origin', '来源', E.curveSources, origin) : note(E.curveSources[origin])) +
              from +
              duo(
                field('input', '输入含义', a.input ?? (base ? cols[0]?.[1] : '')),
                field('inputUnit', '输入单位', a.inputUnit ?? (base ? units(0) : ''))
              ) +
              duo(
                field('output', '输出含义', a.output ?? (base ? cols[1]?.[1] : '')),
                field('unit', '输出单位', a.unit ?? (base ? units(1) : ''))
              ) +
              duo(
                number('lower', '输入下限', a.lower ?? (fresh && origin !== 'table' ? 0 : '')),
                number('upper', '输入上限', a.upper ?? (fresh && origin !== 'table' ? 100 : ''))
              ) +
              (origin !== 'formula'
                ? choose('interpolation', '点间取值', E.interpolations, a.interpolation || 'linear')
                : '') +
              choose('boundary', '超出范围', E.boundaries, a.boundary || 'hold') +
              number('fallback', '范围外默认值', a.fallback) +
              check('increasing', '要求单调递增', a.increasing) +
              check('nonnegative', '限制为非负值', a.nonnegative) +
              field('description', '说明', a.description),
            fresh ? '创建曲线' : '保存修改'
          ) +
          (readonly ? note('参考曲线的原始读数保持不变。') : '') +
          (a.id
            ? line(
                button('trace', '计算依赖', a.id, 'ec-link', 'data-k="ecCurves"') +
                  button('remove', '删除曲线', a.id, 'ec-danger', 'data-k="ecCurves"')
              )
            : '')
      };
    }
    function pointEditor(p) {
      const a = active(),
        current = p.fresh ? null : point();
      if (!a) return { title: '曲线来源', html: note('可以用现有表格建立曲线，保留来源联动。') };
      const from =
        a.origin === 'table'
          ? nav('ecTables', a.tableId, '查看「' + data('ecTables', a.tableId)?.name + '」')
          : a.origin === 'formula'
            ? '<code class="ec-equation">' + esc(v.sc.readable(a.formula)) + '</code>'
            : note(E.curveSources[a.origin]);
      let list = [];
      try {
        list = curve().p;
      } catch {
        list = v.d.ecPoints.filter((r) => r.curveId === a.id);
      }
      const selector =
        list.length && !p.fresh
          ? select(
              'point',
              '控制点',
              list.slice(0, 2000).map((r) => [r.id, qty(r.at, a.inputUnit) + ' → ' + qty(r.amount, a.unit)]),
              current?.id
            )
          : '';
      const readOnly = a.origin === 'reference',
        manual = a.origin !== 'table',
        canEdit = current || p.fresh;
      const edit =
        !readOnly && canEdit
          ? submit(
              'point',
              duo(
                number('at', a.input || '输入', current?.at ?? g.at ?? '', 'required'),
                number('amount', a.output || '输出', current?.amount ?? '', 'required')
              ) +
                (a.interpolation === 'bezier' && manual
                  ? details(
                      '贝塞尔控制柄',
                      duo(number('inX', '左柄 X', current?.inX), number('inY', '左柄 Y', current?.inY)) +
                        duo(number('outX', '右柄 X', current?.outX), number('outY', '右柄 Y', current?.outY)),
                      true
                    )
                  : ''),
              p.fresh ? '保存控制点' : manual ? '保存坐标' : '写回来源表',
              !!p.fresh
            )
          : '';
      return {
        title: p.fresh ? '添加控制点' : a.name,
        html:
          from +
          (a.description ? note(a.description) : '') +
          selector +
          edit +
          (readOnly ? note('此曲线只读，不参与数值计算。') : '') +
          (a.origin === 'table' && current ? nav('ecRows', current.id, '定位到表格行') : '') +
          (current && !readOnly && manual
            ? button('remove', '删除控制点', current.id, 'ec-danger', 'data-k="ecPoints"')
            : '') +
          line(
            button('settings', '曲线设置', 'ecCurves') +
              button('compare', '叠加对照') +
              button('sample-table', '采样为表')
          ) +
          (a.origin !== 'reference'
            ? '<code class="ec-equation">' +
              esc(v.sc.readable('sample([curve:' + a.id + '], 10)')) +
              '</code>'
            : '') +
          (list.length > 2000 ? note('当前只显示前 2,000 个拖动点。全部读数均参与计算。') : '')
      };
    }
    panels.ecCurves = (p) => (p.name ? settings(p) : pointEditor(p));
    panels.point = pointEditor;
    fields.origin = fields['curve-table'] = (el) => {
      const f = el.closest('form'),
        p = state.panel;
      const draft = {
        ...Object.fromEntries(new FormData(f)),
        origin: f.querySelector('[data-lab-field=origin]')?.value || active()?.origin,
        tableId: f.querySelector('[data-lab-field=curve-table]')?.value
      };
      if (el.dataset.labField === 'curve-table' || draft.origin === 'table')
        for (const key of ['input', 'inputUnit', 'output', 'unit', 'xId', 'yId', 'upper', 'lower'])
          delete draft[key];
      p.draft = draft;
      L.showInspector();
    };
    forms.curve = (f, form) => {
      const p = state.panel,
        key = p.key || uid(),
        old = data('ecCurves', p.key),
        origin = old?.origin || form.querySelector('[data-lab-field=origin]').value;
      const r = { id: key, origin, increasing: f.has('increasing'), nonnegative: f.has('nonnegative') };
      optional(r, f, 'name input inputUnit output unit description interpolation boundary xId yId');
      optional(r, f, 'lower upper fallback', true);
      if (origin === 'table') {
        r.tableId = form.querySelector('[data-lab-field=curve-table]').value;
        for (const [k, u] of [
          ['xId', 'inputUnit'],
          ['yId', 'unit']
        ]) {
          const col = data('ecColumns', r[k]);
          E.check(col, '请选择可用的输入列和输出列');
          r[u] ??= E.unitName(E.definition(v.sc.m, col));
        }
      }
      if (origin === 'formula') r.formula = v.sc.bind(raw(f, 'formula'));
      if (raw(f, 'shape') === 'step') r.interpolation = 'step';
      commit(
        (s, d) => {
          if (old) d.ecCurves[d.ecCurves.findIndex((a) => a.id === key)] = r;
          else {
            d.ecCurves.push(r);
            if (['points', 'reference'].includes(origin)) {
              const points = E.preset(
                raw(f, 'shape'),
                r.lower ?? 0,
                r.upper ?? 100,
                +f.get('minY'),
                +f.get('maxY'),
                +f.get('count')
              );
              for (const point of points) d.ecPoints.push({ id: uid(), curveId: key, ...point });
            }
          }
          E.validate(s);
          state.ids.ecCurves = key;
          v.view = 'ecCurves';
          reset();
        },
        old ? '已保存曲线' : '已创建曲线'
      );
    };
    function store(a, key, x, y, extra) {
      const source = a.origin === 'table';
      if (source) {
        const cols = [a.xId, a.yId],
          cells = cols.map((col) => context().grid().read(key, col));
        const plan = E.planEdits(
          v.sc,
          cells.flatMap((cell, i) => {
            const value = E.convert(v.sc, i ? y : x, i ? a.unit : a.inputUnit, cell.unit);
            return value === cell.value ? [] : [{ rowId: key, columnId: cols[i], input: value }];
          })
        );
        E.check(!plan.issues.length, plan.issues[0]);
        if (
          (plan.affected || plan.changes.some((r) => r.current.formula !== undefined || r.binding)) &&
          !confirm(
            '写回 ' +
              plan.changes.length +
              ' 个来源，另有 ' +
              plan.affected +
              ' 个实例继承新值。公式所在的单元格会改为局部取值。继续？'
          )
        ) {
          inspect();
          return;
        }
      }
      commit(
        (s, d) => {
          E.moveControl(s, a.id, key, x, y);
          const p = source
            ? null
            : d.ecPoints.find((r) => r.curveId === a.id && (key ? r.id === key : r.at === x));
          if (extra && p && !(extra instanceof FormData)) Object.assign(p, extra);
          if (p && extra instanceof FormData) optional(p, extra, 'inX inY outX outY', true);
          g.point = p?.id || key;
          g.at = x;
        },
        source ? '已更新来源表和曲线' : '已保存控制点',
        { level: source }
      );
    }
    forms.point = (f) =>
      store(active(), state.panel?.fresh ? null : point()?.id, +f.get('at'), +f.get('amount'), f);
    actions['add-point'] = () => open('point', { fresh: true });
    fields.point = (el) => {
      g.point = el.value;
      g.at = point()?.at;
      inspect();
    };
    actions.compare = () => open('compare');
    panels.compare = () => ({
      title: '曲线对照',
      html: submit(
        'compare',
        '<div class="ec-picks">' +
          v.d.ecCurves
            .filter((r) => r.id !== id('ecCurves'))
            .map((r) =>
              check(
                'ids',
                r.name + (r.origin === 'reference' ? '（参考）' : ''),
                g.compare.includes(r.id),
                r.id
              )
            )
            .join('') +
          '</div>' +
          choose('axes', '不同输出单位', { auto: '独立纵轴', normalize: '归一化到 0–100%' }, g.axes) +
          duo(number('lo', '目标值或下限', g.target[0]), number('hi', '目标上限', g.target[1])) +
          note('差值按主曲线的单位计算。交点和目标范围由采样估算。'),
        '更新对照'
      )
    });
    forms.compare = (f) => {
      const target = ['lo', 'hi'].filter((k) => raw(f, k)).map((k) => +f.get(k));
      E.check(target.length < 2 || target[0] <= target[1], '目标下限须小于或等于上限');
      Object.assign(g, { compare: f.getAll('ids'), target, axes: f.get('axes') });
      L.close();
      inspect();
    };
    actions['sample-table'] = () => open('sampling');
    panels.sampling = () => {
      let limits;
      try {
        limits = curve();
      } catch (e) {
        return { title: '采样为表', html: note(e.message) };
      }
      return {
        title: '采样为独立配置表',
        html: submit(
          'sampling',
          field('name', '表名', active().name + ' · 固定读数', 'required') +
            duo(number('from', '起点', limits.min), number('to', '终点', limits.max)) +
            number('steps', '等分段数', 10, 'min="1" max="100000" required') +
            note('新表只保存这次的读数。以后改动曲线、公式或来源表时，新表不会自动更新。可整批撤销。'),
          '创建固定表'
        )
      };
    };
    forms.sampling = (f) => {
      const part = E.freezeSamples(v.sc, id(), raw(f, 'name'), +f.get('from'), +f.get('to'), +f.get('steps'));
      commit((s, d) => {
        for (const [k, list] of Object.entries(part)) d[k] = d[k].concat(list);
        state.ids.ecTables = part.ecTables[0].id;
        v.view = 'ecTables';
        L.grid.reset();
      }, '已创建固定表');
    };
    function local(el, e) {
      const svg = el.querySelector('svg'),
        point = svg.createSVGPoint();
      point.x = e.clientX;
      point.y = e.clientY;
      return point.matrixTransform(svg.getScreenCTM().inverse());
    }
    content.addEventListener('pointerdown', (e) => {
      const el = activePlot();
      if (!el?.contains(e.target) || e.button !== 0 || !attach.has(el)) return;
      const ref = e.target.closest('[data-control]'),
        geometry = attach.get(el);
      if (!ref) {
        const x = geometry.x.read(local(el, e).x);
        g.at = +x.toFixed(4);
        plot(el);
        return;
      }
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const key = ref.dataset.control,
        p = geometry.p.find((p) => p.id === key);
      g.point = key;
      g.at = p.at;
      state.panel = null;
      drag = {
        key,
        p,
        side: ref.dataset.side,
        geometry,
        el,
        x: e.clientX,
        y: e.clientY,
        pointer: e.pointerId
      };
      showInspector(true);
      plot(el);
    });
    content.addEventListener('pointermove', (e) => {
      if (!drag || drag.pointer !== e.pointerId || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 3)
        return;
      const { geometry, el, p, side, key } = drag,
        loc = local(el, e);
      const at = +geometry.x.read(loc.x).toFixed(3),
        amount = +geometry.y.read(loc.y).toFixed(3);
      const lockX = geometry.a.origin === 'table' && !e.shiftKey;
      drag.next = side
        ? { x: p.at, y: p.amount, extra: { [side + 'X']: at, [side + 'Y']: amount } }
        : { x: lockX ? p.at : at, y: amount };
      g.at = drag.next.x;
      const group = [...el.querySelectorAll('[data-control]')].find(
        (el) => el.dataset.control === key && el.dataset.side === side
      );
      if (group) {
        const dx = geometry.x.pos(side ? at : drag.next.x) - geometry.x.pos(side ? p[side + 'X'] : p.at),
          dy = geometry.y.pos(amount) - geometry.y.pos(side ? p[side + 'Y'] : p.amount);
        group.setAttribute('transform', 'translate(' + dx + ' ' + dy + ')');
      }
      const output = el.closest('.ec-curve').querySelector('.ec-curve-values');
      if (output)
        output.textContent =
          qty(drag.next.x, geometry.a.inputUnit) +
          ' → ' +
          qty(drag.next.y, geometry.a.unit) +
          (lockX ? '　按住 Shift 同时调整横坐标' : '');
    });
    function finish(e) {
      if (!drag || drag.pointer !== e.pointerId) return;
      const { geometry, key, next } = drag;
      drag = null;
      if (e.type === 'pointerup' && next) guard(() => store(geometry.a, key, next.x, next.y, next.extra));
      if (activePlot()) plot(activePlot());
      if (!next && L.narrow()) host.reveal('right');
    }
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
      content.addEventListener(name, finish);
    L.keyboard.push((e) => {
      const control = e.target.closest('[data-control]');
      if (!control || !['Enter', ' '].includes(e.key)) return false;
      e.preventDefault();
      g.point = control.dataset.control;
      g.at = point()?.at;
      state.panel = null;
      inspect();
      host.reveal('right');
      return true;
    });
    hooks.push({
      reset,
      invalidate: () => {
        drag = null;
      },
      mounted: mount,
      suspend: () => observer.disconnect(),
      switch: (view, key) => {
        if (view === 'ecCurves' && key && key !== g.curveId) {
          reset();
          g.curveId = key;
        }
      },
      locate(k, key, r) {
        if (k !== 'ecPoints') return false;
        L.go('ecCurves', r.curveId);
        g.point = key;
        g.at = r.at;
        inspect();
        return true;
      }
    });
    L.refreshPlot = mount;
  });
})();
