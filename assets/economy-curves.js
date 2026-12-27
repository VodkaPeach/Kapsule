'use strict';
(() => {
  const E = window.EC,
    { register, check, clean } = E;
  const curveSources = { points: '手工控制点', table: '数值表', formula: '数学公式', reference: '参考曲线' };
  const interpolations = {
    exact: '仅指定点',
    step: '保持上一档',
    linear: '线性',
    smooth: '平滑',
    bezier: '贝塞尔'
  };
  const boundaries = { hold: '保持端点', extend: '继续外推', default: '指定默认值', error: '超出范围时提示' };
  const shapes = {
    linear: '线性',
    step: '阶梯',
    exponential: '指数',
    log: '对数',
    power: '幂函数',
    sigmoid: 'S 形',
    out: '先快后慢',
    in: '先慢后快'
  };
  register(
    'ecCurves',
    '数值曲线',
    'name origin',
    {
      name: 'text',
      origin: Object.keys(curveSources),
      input: 'text',
      output: 'text',
      description: 'text',
      inputUnit: 'text',
      unit: 'text',
      tableId: '@ecTables',
      xId: '@ecColumns',
      yId: '@ecColumns',
      formula: 'expr',
      lower: 'number',
      upper: 'number',
      interpolation: Object.keys(interpolations),
      boundary: Object.keys(boundaries),
      fallback: 'number',
      increasing: 'bool',
      nonnegative: 'bool'
    },
    {
      checkRow(a, req) {
        if (a.origin === 'table')
          req(a.tableId && a.xId && a.yId && a.xId !== a.yId, '请选择来源表和两列数据');
        else req(!a.tableId && !a.xId && !a.yId, '仅表格曲线可指定来源表');
        if (a.lower !== undefined && a.upper !== undefined) req(a.lower < a.upper, '输入下限须小于上限');
      },
      checkLinks(a, m, req) {
        if (a.origin === 'table')
          for (const key of ['xId', 'yId'])
            req(m.ecColumns.get(a[key]).tableId === a.tableId, '曲线的列不属于所选数值表');
      }
    }
  );
  register(
    'ecPoints',
    '控制点',
    'curveId at amount',
    {
      curveId: '@ecCurves',
      at: 'number',
      amount: 'number',
      inX: 'number',
      inY: 'number',
      outX: 'number',
      outY: 'number'
    },
    {
      display: (m, r) => (m.ecCurves.get(r.curveId)?.name || '曲线') + ' (' + r.at + ', ' + r.amount + ')',
      checkLinks(r, m, req) {
        req(m.ecCurves.get(r.curveId).origin !== 'table', '表格曲线直接引用源数据');
      }
    }
  );
  function preset(shape, from = 0, to = 100, min = 0, max = 1, steps = 10) {
    check(
      Object.hasOwn(shapes, shape) && [from, to, min, max].every(Number.isFinite) && from < to,
      '预设范围无效'
    );
    check(Number.isSafeInteger(steps) && steps > 0 && steps <= 10000, '分段数须在 1 到 10,000 之间');
    return Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps,
        e = Math.E,
        f = {
          linear: t,
          step: t,
          exponential: (Math.exp(t) - 1) / (e - 1),
          log: Math.log1p((e - 1) * t),
          power: t ** 3,
          sigmoid: t * t * (3 - 2 * t),
          out: 1 - (1 - t) ** 2,
          in: t * t
        }[shape];
      return { at: clean(from + (to - from) * t), amount: clean(min + (max - min) * f) };
    });
  }
  function bezier(a, b, x) {
    const dx = b.at - a.at,
      dy = b.amount - a.amount;
    const u = a.outX ?? a.at + dx / 3,
      v = b.inX ?? b.at - dx / 3;
    check(a.at <= u && u <= v && v <= b.at, '贝塞尔控制柄横坐标须沿输入方向排列');
    const interpolate = (p, q, r, s, t) =>
      p * (1 - t) ** 3 + 3 * q * t * (1 - t) ** 2 + 3 * r * t * t * (1 - t) + s * t ** 3;
    let lo = 0,
      hi = 1;
    for (let i = 0; i < 52; i++) {
      const mid = (lo + hi) / 2;
      if (interpolate(a.at, u, v, b.at, mid) < x) lo = mid;
      else hi = mid;
    }
    return interpolate(
      a.amount,
      a.outY ?? a.amount + dy / 3,
      b.inY ?? b.amount - dy / 3,
      b.amount,
      (lo + hi) / 2
    );
  }
  const slope = (l, r) => (r.amount - l.amount) / (r.at - l.at);
  function interpolate(p, x, mode = 'linear') {
    check(p.length, '曲线还没有控制点');
    let lo = 0,
      hi = p.length;
    while (lo < hi) {
      const i = (lo + hi) >> 1;
      if (p[i].at <= x) lo = i + 1;
      else hi = i;
    }
    if (p[lo - 1]?.at === x) return p[lo - 1].amount;
    check(mode !== 'exact', '此输入没有指定点');
    if (p.length === 1 || mode === 'step') return p[Math.max(0, lo - 1)].amount;
    const i = Math.max(0, Math.min(p.length - 2, lo - 1)),
      a = p[i],
      b = p[i + 1],
      dx = b.at - a.at,
      t = (x - a.at) / dx;
    if (mode === 'linear' || t < 0 || t > 1) return a.amount + t * (b.amount - a.amount);
    if (mode === 'bezier') return bezier(a, b, x);
    const l = slope(p[i - 1] || a, b) * dx,
      r = slope(a, p[i + 2] || b) * dx;
    return a.amount + (b.amount - a.amount) * (3 - 2 * t) * t * t + t * (1 - t) * ((1 - t) * l - t * r);
  }
  function curveContext(sc, c) {
    const { m, d } = sc,
      cache = new Map(),
      busy = new Set();
    function points(a) {
      const list =
        a.origin === 'table'
          ? (c.grid().rows.get(a.tableId) || []).map((row) => {
              const x = c.grid().read(row.id, a.xId),
                y = c.grid().read(row.id, a.yId);
              return {
                id: row.id,
                at: E.convert(sc, x.value, x.unit, a.inputUnit),
                amount: E.convert(sc, y.value, y.unit, a.unit),
                rowId: row.id
              };
            })
          : d.ecPoints.filter((p) => p.curveId === a.id);
      list.sort((a, b) => a.at - b.at);
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        check(Number.isFinite(p.at) && Number.isFinite(p.amount), '控制点输入和输出须为有限数值');
        check(!i || list[i - 1].at < p.at, '控制点输入重复 · ' + p.at);
        if (a.increasing && i) check(p.amount >= list[i - 1].amount, '控制点不满足递增约束 · ' + p.at);
        if (a.nonnegative) check(p.amount >= 0, '控制点低于零 · ' + p.at);
      }
      return list;
    }
    function prepare(id) {
      if (cache.has(id)) return cache.get(id);
      const a = m.ecCurves.get(id);
      check(a, '曲线引用已失效');
      const p = points(a),
        formula = a.origin === 'formula';
      const min = a.lower ?? (formula ? 0 : p[0]?.at),
        max = a.upper ?? (formula ? 100 : p.at(-1)?.at);
      check(Number.isFinite(min) && Number.isFinite(max) && min <= max, '请补充曲线控制点或有效范围');
      const u = sc.unit(a.unit);
      sc.unit(a.inputUnit);
      function evaluate(x) {
        if (!formula) return interpolate(p, x, a.interpolation);
        const exact = p.find((v) => v.at === x);
        if (exact) return exact.amount;
        const q = c.formula(a.formula, (key) =>
          key === 'x' ? E.quantity(x) : key === 'input' ? E.asQuantity(sc, x, a.inputUnit) : undefined
        );
        if (!q.dims.size) return E.numeric(q);
        check(E.same(q.dims, u.dims), '曲线公式输出单位不兼容');
        return E.numeric(q) / u.scale;
      }
      function at(x) {
        check(Number.isFinite(x), '请输入有限数值');
        let y;
        if (x < min || x > max) {
          const boundary = a.boundary || 'hold';
          check(boundary !== 'error', '输入超出曲线范围 ' + min + ' ～ ' + max);
          if (boundary === 'default') {
            check(a.fallback !== undefined, '缺少范围外默认值');
            y = a.fallback;
          } else if (boundary === 'hold') x = Math.max(min, Math.min(max, x));
          else if (!formula) {
            const edge = x < min ? min : max;
            const step = Math.max((max - min) * 1e-6, Number.EPSILON * Math.max(1, Math.abs(edge)) * 16);
            const inner = x < min ? Math.min(max, min + step) : Math.max(min, max - step);
            y = evaluate(edge);
            if (inner !== edge && a.interpolation !== 'step' && a.interpolation !== 'exact') {
              const partner = x < min ? p.find((v) => v.at > edge) : p.findLast((v) => v.at < edge);
              const adjacent =
                a.interpolation && a.interpolation !== 'linear' ? inner : (partner?.at ?? inner);
              y += ((evaluate(adjacent) - y) / (adjacent - edge)) * (x - edge);
            }
          }
        }
        if (y === undefined) y = evaluate(x);
        check(Number.isFinite(y), '曲线输出超出范围');
        check(!a.nonnegative || y >= 0, '曲线低于零 · ' + x);
        if (a.increasing && x >= min && x <= max && x > min && a.interpolation !== 'exact') {
          const prev = evaluate(Math.max(min, x - Math.max(1e-8, (max - min) * 1e-6)));
          check(y + 1e-12 >= prev, '曲线不满足递增约束 · ' + x);
        }
        return clean(y);
      }
      const curve = { a, p, min, max, at };
      cache.set(id, curve);
      return curve;
    }
    function guarded(id, fn) {
      check(!busy.has(id) && busy.size < 100, '曲线循环引用或依赖过深');
      busy.add(id);
      try {
        return fn(prepare(id));
      } finally {
        busy.delete(id);
      }
    }
    function sample(id, q, literal) {
      return guarded(id, ({ a, at }) => {
        check(a.origin !== 'reference', '参考曲线只用于对照');
        const x = E.argument(sc, { unit: a.inputUnit }, q, literal);
        return E.asQuantity(sc, at(x), a.unit);
      });
    }
    const value = (id, x) => guarded(id, (curve) => curve.at(x));
    function series(id, count = 120) {
      check(Number.isInteger(count) && count > 0 && count <= 100000, '采样段数应为 1 至 100,000');
      const { a, min, max, p } = prepare(id);
      const xs =
        a.interpolation === 'exact' && a.origin !== 'formula'
          ? p.filter((r) => r.at >= min && r.at <= max).map((r) => r.at)
          : Array.from(
              new Set([
                ...Array.from({ length: count + 1 }, (_, i) => clean(min + ((max - min) * i) / count)),
                ...p.filter((r) => r.at >= min && r.at <= max).map((r) => r.at)
              ])
            ).sort((a, b) => a - b);
      const warnings = new Set();
      let prev = null,
        j = 0;
      const samples = xs.map((x) => {
        try {
          const y = value(id, x);
          if (a.interpolation === 'smooth' || a.interpolation === 'bezier') {
            while (j + 1 < p.length && p[j + 1].at < x) j++;
            if (
              p[j + 1] &&
              (y < Math.min(p[j].amount, p[j + 1].amount) - 1e-9 ||
                y > Math.max(p[j].amount, p[j + 1].amount) + 1e-9)
            )
              warnings.add('插值过冲 · ' + p[j].at + ' ～ ' + p[j + 1].at);
          }
          if (a.increasing && prev !== null && y < prev) warnings.add('不满足递增约束 · ' + x);
          prev = y;
          return { x, y };
        } catch (e) {
          warnings.add(e.message);
          return { x, error: e.message };
        }
      });
      return { samples, warnings: [...warnings] };
    }
    return { prepare, value, sample, series };
  }
  function compareCurves(sc, ids, x, target = [], steps = 128, c = E.context(sc)) {
    const curves = c.curve(),
      primary = curves.prepare(ids[0]),
      rows = [];
    const read = (a, x) => curves.value(a.id, E.convert(sc, x, primary.a.inputUnit, a.inputUnit));
    for (const id of ids) {
      const { a } = curves.prepare(id),
        data = curves.series(id, steps);
      const row = { ...data, a, crossings: [], outside: [], thresholds: [] };
      try {
        row.y = read(a, x);
        const prev = data.samples.findLast(
          (p) => p.x < E.convert(sc, x, primary.a.inputUnit, a.inputUnit) && p.y !== undefined
        )?.y;
        if (prev !== undefined && prev !== 0) row.growth = clean((100 * (row.y - prev)) / Math.abs(prev));
        if (rows[0]?.y !== undefined) {
          const b = rows[0].y;
          const y = E.convert(sc, row.y, a.unit, primary.a.unit);
          row.diff = clean(y - b);
          if (b !== 0) row.percent = clean((100 * row.diff) / Math.abs(b));
        }
      } catch (e) {
        row.error = e.message;
      }
      let old;
      for (const { x: at, y } of rows[0]?.samples || data.samples) {
        try {
          if (y === undefined) {
            old = null;
            continue;
          }
          const n = E.convert(sc, read(a, at), a.unit, primary.a.unit);
          if (target.length && (n < target[0] || n > target.at(-1))) row.outside.push(at);
          const diffs = [n - y, ...target.map((t) => n - t)];
          diffs.forEach((v, i) => {
            if (i === 0 && !rows.length) return;
            if ((v === 0 && old?.diffs[i] !== 0) || (old && v * old.diffs[i] < 0)) {
              let lo = old?.at ?? at,
                hi = at;
              if (v !== 0)
                for (let j = 0; j < 32; j++) {
                  const mid = (lo + hi) / 2,
                    diff =
                      E.convert(sc, read(a, mid), a.unit, primary.a.unit) -
                      (i ? target[i - 1] : read(primary.a, mid));
                  if (diff * v > 0) hi = mid;
                  else lo = mid;
                }
              const value = clean(v === 0 ? at : (lo + hi) / 2);
              if (i === 0) row.crossings.push(value);
              else row.thresholds.push({ x: value, target: target[i - 1] });
            }
          });
          old = { at, diffs };
        } catch {
          old = null;
        }
      }
      rows.push(row);
    }
    return rows;
  }
  Object.assign(E, { curveSources, interpolations, boundaries, shapes, preset, curveContext, compareCurves });
})();
