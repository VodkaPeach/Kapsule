'use strict';
(() => {
  const E = window.EC,
    { check } = E;
  const builtins = new Map([
    ['', ['', 1]],
    ['倍', ['', 1]],
    ['%', ['', 0.01]],
    ['秒', ['秒', 1]],
    ['分钟', ['秒', 60]],
    ['分', ['秒', 60]],
    ['小时', ['秒', 3600]],
    ['毫秒', ['秒', 0.001]],
    ['米', ['米', 1]],
    ['厘米', ['米', 0.01]],
    ['千米', ['米', 1000]],
    ['千克', ['千克', 1]],
    ['克', ['千克', 0.001]],
    ['升', ['升', 1]],
    ['毫升', ['升', 0.001]],
    ...['点', '金币', '钻石', '件', '个', '份', '次', '局', '格', '级', '枚', '体力', '经验'].map((u) => [
      u,
      [u, 1]
    ])
  ]);
  const dim = (a, b, sign = 1) => {
    const out = new Map(a);
    for (const [key, n] of b) {
      const v = (out.get(key) || 0) + n * sign;
      if (v === 0) out.delete(key);
      else out.set(key, v);
    }
    return out;
  };
  const same = (a, b) => a.size === b.size && [...a].every(([key, n]) => b.get(key) === n);
  const scalar = new Map();
  // Normalise binary floating-point noise before comparisons and explicit rounding.
  function clean(v) {
    if (Number.isSafeInteger(v)) return v;
    const rounded = Number(v.toPrecision(15));
    return Number.isFinite(rounded) ? rounded : v;
  }
  function unitLibrary(rows, metersPerCell) {
    const known = new Map(),
      custom = new Map(rows.map((r) => [r.name, r])),
      stack = new Set();
    function one(name) {
      if (known.has(name)) return known.get(name);
      check(!stack.has(name), '单位换算循环 · ' + name);
      let [base, factor] = builtins.get(name) || [];
      if (name === '格' && metersPerCell !== undefined) {
        check(Number.isFinite(metersPerCell) && metersPerCell > 0, '关卡比例已失效，请重新关联');
        base = '米';
        factor = metersPerCell;
      }
      const row = custom.get(name);
      if (row) {
        check(!builtins.has(name), '内置单位不能重复定义 · ' + name);
        if (row.base) {
          stack.add(name);
          try {
            const u = unit(row.base);
            const result = { dims: u.dims, scale: u.scale * (row.factor ?? 1) };
            check(Number.isFinite(result.scale) && result.scale > 0, '单位换算比例无效');
            known.set(name, result);
            return result;
          } finally {
            stack.delete(name);
          }
        }
        base = name;
        factor = 1;
      }
      check(base !== undefined, '未识别单位「' + name + '」，请在定义库中确认换算');
      const result = { dims: base ? new Map([[base, 1]]) : scalar, scale: factor };
      known.set(name, result);
      return result;
    }
    function unit(label = '') {
      const s = label.replace(/\s/g, '');
      if (!s) return one('');
      const parts = s.split(/([*/·])/);
      let dims = scalar,
        scale = 1;
      for (let i = 0; i < parts.length; i += 2) {
        check(parts[i], '单位格式无效 · ' + label);
        const q = one(parts[i]),
          inv = parts[i - 1] === '/';
        dims = dim(dims, q.dims, inv ? -1 : 1);
        scale *= inv ? 1 / q.scale : q.scale;
      }
      check(Number.isFinite(scale) && scale > 0, '换算超出范围');
      return { dims, scale };
    }
    return unit;
  }
  const unitName = (d) =>
    d.type === 'percent' ? '%' : d.type === 'duration' ? d.unit || '秒' : d.unit || '';
  const roundTo = (v, mode = 'round', digits = 0) => {
    if (mode === 'none') return v;
    const n = 10 ** digits;
    return Math[mode](clean(v * n)) / n;
  };
  const numeric = (q) => {
    check(typeof q.v === 'number' && Number.isFinite(q.v), '此处需要有限数值');
    return q.v;
  };
  const bool = (q) => {
    check(typeof q.v === 'boolean', '条件需要布尔值');
    return q.v;
  };
  function quantity(v, dims = scalar) {
    if (typeof v === 'number') {
      check(Number.isFinite(v), '公式结果超出范围');
      v = clean(v);
    }
    return { v, dims };
  }
  const numericLiteral = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
  const fns = {
    min: '最小值',
    max: '最大值',
    sum: '求和',
    avg: '平均值',
    clamp: '限制范围',
    round: '四舍五入',
    ceil: '向上取整',
    floor: '向下取整',
    trunc: '截断',
    abs: '绝对值',
    pow: '幂',
    log: '对数',
    if: '条件',
    sample: '采样',
    lookup: '查表',
    at: '指定行'
  };
  const precedence = {
    '||': 1,
    '&&': 2,
    '==': 3,
    '!=': 3,
    '>': 4,
    '<': 4,
    '>=': 4,
    '<=': 4,
    '+': 5,
    '-': 5,
    '*': 6,
    '/': 6,
    '^': 7
  };
  // Parse a bounded expression once. Identifiers are references, never executable source.
  function compile(input) {
    const s = String(input ?? '').trim();
    check(s && s.length <= 1024, '公式为空或过长');
    const tokens =
      /\s*(?:((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|(\[[^\[\]\r\n]+\])|([\p{L}_][\p{L}\p{N}_]*)|(<=|>=|==|!=|&&|\|\||[+*/^(),!><%-]))/uy;
    let t,
      count = 0;
    function read() {
      const p = tokens.lastIndex;
      if (p === s.length) {
        t = { text: '', pos: p };
        return;
      }
      const m = tokens.exec(s);
      check(m, '公式第 ' + (p + 1) + ' 个字符无法识别');
      check(++count <= 384, '公式过长，请拆成多个计算结果');
      t = { text: m[0].trim(), num: m[1], ref: m[2], word: m[3], pos: p };
    }
    const eat = (k) => {
      if (t.text !== k) return false;
      read();
      return true;
    };
    const close = () => check(eat(')'), '缺少右括号 · 第 ' + (t.pos + 1) + ' 个字符');
    function parse(min = 1) {
      const first = t;
      let left;
      if (eat('(')) {
        left = parse();
        close();
      } else if (['+', '-', '!'].includes(first.text)) {
        read();
        left = { op: 'u' + first.text, args: [parse(7)] };
      } else if (first.num) {
        read();
        const n = Number(first.num) * (eat('%') ? 0.01 : 1);
        check(Number.isFinite(n), '数值超出范围');
        left = { n };
      } else if (first.ref) {
        read();
        left = { ref: first.ref.slice(1, -1) };
      } else if (first.word) {
        read();
        if (eat('(')) {
          const op = Object.keys(fns).find((k) => k === first.word || fns[k] === first.word);
          check(op, '未知函数「' + first.word + '」');
          const args = [parse()];
          while (eat(',')) args.push(parse());
          close();
          left = { op, args };
        } else if (['true', 'false', '真', '假'].includes(first.word))
          left = { n: ['true', '真'].includes(first.word) };
        else left = { ref: first.word };
      } else throw Error('此处需要数值或引用 · 第 ' + (first.pos + 1) + ' 个字符');
      while ((precedence[t.text] || 0) >= min) {
        const op = t.text;
        read();
        left = { op, args: [left, parse(precedence[op] + (op === '^' ? 0 : 1))] };
      }
      return left;
    }
    read();
    const tree = parse();
    check(!t.text, '多余的公式内容 · 第 ' + (t.pos + 1) + ' 个字符');
    return tree;
  }
  function calculate(tree, resolve, custom) {
    function evaluate(t) {
      if ('n' in t) return quantity(t.n);
      if (t.ref) return resolve(t.ref);
      const { op, args } = t;
      if (['sample', 'lookup', 'at'].includes(op)) {
        check(custom, '此处不能读取表格或曲线');
        return custom(op, args, evaluate);
      }
      const one = evaluate(args[0]);
      if (op === 'if') {
        check(args.length === 3, '条件需要三个参数');
        return evaluate(args[bool(one) ? 1 : 2]);
      }
      if (op === '&&' || op === '||')
        return quantity(
          op === '&&' ? bool(one) && bool(evaluate(args[1])) : bool(one) || bool(evaluate(args[1]))
        );
      if (op === 'u!') return quantity(!bool(one));
      const all = [one, ...args.slice(1).map(evaluate)],
        two = all[1];
      function compatible() {
        check(
          all.every((q) => same(q.dims, one.dims)),
          '单位不兼容，请核对公式两侧'
        );
      }
      if (['==', '!=', '<=', '>=', '<', '>'].includes(op)) {
        if (!((one.v === 0 && !one.dims.size) || (two.v === 0 && !two.dims.size))) compatible();
        check(typeof one.v === typeof two.v && !Array.isArray(one.v), '比较的类型不一致');
        const a = one.v,
          b = two.v;
        if (op === '==' || op === '!=') return quantity((a === b) === (op === '=='));
        numeric(one);
        numeric(two);
        return quantity({ '<': a < b, '>': a > b, '>=': a >= b, '<=': a <= b }[op]);
      }
      const nums = all.map(numeric),
        [a, b, c] = nums;
      const q = (v) => quantity(v, one.dims);
      if (op === '*') return quantity(a * b, dim(one.dims, two.dims));
      if (op === '/') {
        check(b !== 0, '不能除以零');
        return quantity(a / b, dim(one.dims, two.dims, -1));
      }
      if (op === 'pow' || op === '^' || op === 'log') {
        check(
          ((op === 'log' && nums.length === 1) || nums.length === 2) && all.every((x) => !x.dims.size),
          '幂和对数需要无单位的数'
        );
        if (op !== 'log') return quantity(a ** b);
        check(
          a > 0 && (b === undefined || (b > 0 && b !== 1)),
          '对数超出范围，真数和底数必须为正，底数不能为 1'
        );
        return quantity(Math.log(a) / (b === undefined ? 1 : Math.log(b)));
      }
      if (['abs', 'ceil', 'trunc', 'floor', 'round', 'u-', 'u+'].includes(op)) {
        check(nums.length === 1, op + ' 只接受一个参数');
        return q(op === 'u-' ? -a : op === 'u+' ? a : Math[op](a));
      }
      compatible();
      if (op === 'clamp') {
        check(nums.length === 3 && b <= c, '限制范围需要数值、下限和上限');
        return q(Math.max(b, Math.min(c, a)));
      }
      if (op === '+' || op === '-') return q(op === '+' ? a + b : a - b);
      if (op === 'min' || op === 'max') return q(Math[op](...nums));
      return q(nums.reduce((x, y) => x + y, 0) / (op === 'avg' ? nums.length : 1));
    }
    return evaluate(tree);
  }
  Object.assign(E, {
    builtins,
    unitName,
    unitLibrary,
    roundTo,
    clean,
    fns,
    compile,
    calculate,
    quantity,
    numeric,
    bool,
    same,
    numericLiteral
  });
})();
