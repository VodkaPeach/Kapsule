'use strict';
window.SB.readerModule(() => {
  // Expressions are data. Resolve only explicit inputs and pure functions; never evaluate JavaScript.
  const B = window.SB;
  function parseFormula(source) {
    const tokens = [],
      s = source.trim();
    if (!s || s.length > 4096) throw Error('请填写不超过 4096 字的表达式');
    const re =
      /\s*(?:(\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(\[[^\]]+\])|("(?:[^"\\]|\\.)*")|([\p{L}_][\p{L}\p{N}_.]*)|(>=|<=|==|!=|&&|\|\||[-+*/%()<>!,=]))/uy;
    while (re.lastIndex < s.length) {
      const at = re.lastIndex,
        m = re.exec(s);
      if (!m || tokens.length >= 512) throw Error('请检查表达式第 ' + (at + 1) + ' 字');
      const [, num, ref, str, word, op] = m;
      if (num || str) tokens.push({ value: num ? Number(num) : JSON.parse(str) });
      else if (ref) tokens.push({ key: ref.slice(1, -1) });
      else if (word && ['true', 'false', '是', '否'].includes(word))
        tokens.push({ value: ['true', '是'].includes(word) });
      else if (word && ['AND', 'OR', 'NOT'].includes(word.toUpperCase()))
        tokens.push({ op: { AND: '&&', OR: '||', NOT: '!' }[word.toUpperCase()] });
      else tokens.push(word ? { key: word } : { op });
    }
    const ranks = {
      '||': 1,
      '&&': 2,
      '=': 3,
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
      '%': 6
    };
    let index = 0;
    function accept(op) {
      if (tokens[index]?.op !== op) return false;
      index++;
      return true;
    }
    function end() {
      if (!accept(')')) throw Error('缺少右括号');
    }
    function expr(min = 0) {
      let a = tokens[index++];
      if (!a) throw Error('缺少比较值');
      if (a.op === '(') {
        a = expr();
        end();
      } else if (['!', '-', '+'].includes(a.op)) a = { unary: a.op, arg: expr(7) };
      else if (a.key && accept('(')) {
        const args = [];
        if (!accept(')')) {
          do {
            args.push(expr());
          } while (accept(','));
          end();
        }
        a = { fn: a.key, args };
      } else if (a.op) throw Error('请检查运算符 ' + a.op);
      while ((ranks[tokens[index]?.op] || 0) > min) {
        const op = tokens[index++].op;
        a = { op, left: a, right: expr(ranks[op]) };
      }
      return a;
    }
    const root = expr();
    if (index !== tokens.length) throw Error('多余的运算内容');
    return root;
  }
  const numeric = (v) => {
    if (!Number.isFinite(v)) throw Error('需要有限数值');
    return v;
  };
  const flag = (v) => {
    if (typeof v !== 'boolean') throw Error('需要布尔值');
    return v;
  };
  const functions = {
    min: (...vs) => Math.min(...vs.map(numeric)),
    max: (...vs) => Math.max(...vs.map(numeric)),
    abs: (v) => Math.abs(numeric(v)),
    round: (v) => Math.round(numeric(v)),
    floor: (v) => Math.floor(numeric(v)),
    ceil: (v) => Math.ceil(numeric(v)),
    clamp: (v, low, high) => Math.max(numeric(low), Math.min(numeric(high), numeric(v))),
    contains: (vs, v) => {
      if (typeof vs !== 'string' && !Array.isArray(vs)) throw Error('需要文本或集合');
      return vs.includes(v);
    },
    between: (v, a, b) => numeric(v) >= numeric(a) && v <= numeric(b),
    distance: (a, b, c, d) => Math.hypot(numeric(a) - numeric(c), numeric(b) - numeric(d))
  };
  function calculate(ast, values, custom = {}) {
    const get = (k) => (values instanceof Map ? values.get(k) : Object.hasOwn(values, k) ? values[k] : undefined);
    function read(n) {
      if (Object.hasOwn(n, 'value')) return n.value;
      if (n.key) {
        const v = get(n.key);
        if (v == null) throw Error('缺少「' + n.key + '」');
        return v;
      }
      if (n.fn) {
        if (n.fn === 'exists') return n.args[0]?.key ? get(n.args[0].key) != null : read(n.args[0]) != null;
        if (n.fn === 'if') return read(n.args[flag(read(n.args[0])) ? 1 : 2]);
        const fn = Object.hasOwn(custom, n.fn)
          ? custom[n.fn]
          : Object.hasOwn(functions, n.fn)
            ? functions[n.fn]
            : null;
        if (!fn) throw Error('未知函数 ' + n.fn);
        return fn(...n.args.map(read));
      }
      if (n.unary) {
        const v = read(n.arg);
        return n.unary === '!' ? !flag(v) : numeric(v) * (n.unary === '-' ? -1 : 1);
      }
      const a = read(n.left);
      if (n.op === '&&') return flag(a) && flag(read(n.right));
      if (n.op === '||') return flag(a) || flag(read(n.right));
      const b = read(n.right);
      if (n.op === '=' || n.op === '==') return a === b;
      if (n.op === '!=') return a !== b;
      numeric(a);
      numeric(b);
      switch (n.op) {
        case '>':
          return a > b;
        case '<':
          return a < b;
        case '>=':
          return a >= b;
        case '<=':
          return a <= b;
        case '+':
          return numeric(a + b);
        case '-':
          return numeric(a - b);
        case '*':
          return numeric(a * b);
        case '/':
        case '%':
          if (!b) throw Error('除数不能为零');
          return numeric(n.op === '/' ? a / b : a % b);
      }
      throw Error('无法计算');
    }
    const value = read(ast);
    if (typeof value === 'number') numeric(value);
    if (value == null) throw Error('缺少结果');
    return value;
  }
  const cache = new Map();
  const formula = (text, values, custom) => {
    try {
      if (!cache.has(text)) {
        if (cache.size >= 500) cache.clear();
        cache.set(text, parseFormula(text));
      }
      return { value: calculate(cache.get(text), values, custom) };
    } catch (err) {
      return { error: err.message };
    }
  };
  const compare = (a, op, b) =>
    a == null || b == null
      ? undefined
      : {
          eq: () => a === b,
          ne: () => a !== b,
          lt: () => a < b,
          lte: () => a <= b,
          gt: () => a > b,
          gte: () => a >= b
        }[op || 'eq']?.();
  const random = (seed = 1) => {
    let x = 2166136261;
    for (const c of String(seed)) x = Math.imul(x ^ c.charCodeAt(0), 16777619);
    return () => {
      x = (Math.imul(1664525, x) + 1013904223) >>> 0;
      return x / 4294967296;
    };
  };
  const pickWeighted = (list, random, weight = (r) => r.weight ?? 1) => {
    const total = list.reduce((n, r) => n + weight(r), 0);
    if (!(total > 0)) return;
    let point = random() * total;
    for (const r of list) if ((point -= weight(r)) < 0) return r;
  };
  Object.assign(B, { parseFormula, calculate, formula, compare, random, pickWeighted });
});
