'use strict';
window.LD.readerModule(() => {
  const L = window.LD;
  function scalarInput(value) {
    const s = String(value).trim();
    if (['true', '是', '真'].includes(s)) return true;
    if (['false', '否', '假'].includes(s)) return false;
    return s !== '' && Number.isFinite(+s) ? +s : s;
  }
  // Only arithmetic and named values. Neither code nor property access is interpreted.
  function arithmetic(text, resolve) {
    const source = String(text).trim();
    if (!source || source.length > 512) throw Error('公式为空或过长');
    let i = 0;
    const skip = () => {
      while (i < source.length && /\s/.test(source[i])) i++;
    };
    const eat = (c) => {
      skip();
      if (source[i] !== c) return false;
      i++;
      return true;
    };
    const reject = (message) => {
      throw Error(message + ' · 第 ' + (i + 1) + ' 个字符');
    };
    function value() {
      if (eat('+')) return value();
      if (eat('-')) return -value();
      if (eat('(')) {
        const n = expression();
        if (!eat(')')) reject('缺少右括号');
        return n;
      }
      const literal = source.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
      if (literal) {
        i += literal[0].length;
        return Number(literal[0]);
      }
      const name = source.slice(i).match(/^(?:\[([^\]\r\n]+)\]|[\p{L}_][\p{L}\p{N}_]*)/u);
      if (!name) reject('请输入数值或名称');
      const k = name[1] || name[0];
      const v = resolve(k);
      if (v == null || v === '' || !Number.isFinite(Number(v))) reject('找不到数值「' + k + '」');
      i += name[0].length;
      return Number(v);
    }
    function term() {
      let v = value();
      for (;;)
        if (eat('*')) v *= value();
        else if (eat('/')) {
          const n = value();
          if (!n) reject('不能除以零');
          v /= n;
        } else return v;
    }
    function expression() {
      let v = term();
      for (;;)
        if (eat('+')) v += term();
        else if (eat('-')) v -= term();
        else return v;
    }
    const n = expression();
    skip();
    if (i !== source.length || !Number.isFinite(n)) reject('公式无效');
    return n;
  }
  function compare(a, cmp = 'eq', b) {
    if (a == null) return false;
    if (cmp === 'eq' || cmp === 'ne') return (a === b) === (cmp === 'eq');
    if (!Number.isFinite(+a) || !Number.isFinite(+b)) return false;
    return { gt: +a > +b, gte: +a >= +b, lt: +a < +b, lte: +a <= +b }[cmp] ?? false;
  }
  const walkValue = (q, k) =>
    k === '时间' ? q.t : (q.resources.get(k) ?? q.states.get(k) ?? q.attributes.get(k));
  // A pending subexpression cannot override a known false AND or a known true OR.
  function evaluateCondition(c, q, answers = new Map(), path = '0') {
    if (!c) return true;
    if (c.op === 'not') {
      const v = evaluateCondition(c.args[0], q, answers, path + '.0');
      return typeof v === 'boolean' ? !v : v;
    }
    if (c.op === 'all' || c.op === 'any') {
      const any = c.op === 'any';
      let unknown;
      for (let i = 0; i < c.args.length; i++) {
        const x = evaluateCondition(c.args[i], q, answers, path + '.' + i);
        if (x === any) return any;
        if (typeof x !== 'boolean') unknown ??= x;
      }
      return unknown ?? !any;
    }
    if (c.op === 'text') return answers.get(path) ?? { path, text: c.text };
    if (c.op === 'area') return q.regions.has(c.objectId);
    const a =
      c.op === 'resource'
        ? q.resources.get(c.key)
        : c.op === 'attribute'
          ? q.attributes.get(c.key)
          : c.op === 'item'
            ? q.items.get(c.itemId) || 0
            : c.op === 'door'
              ? q.doors.get(c.objectId) || 'open'
              : c.op === 'time'
                ? q.t
                : q.states.get(c.key);
    return compare(a, c.cmp, c.value);
  }
  function eventMatches(a, b) {
    if (a.type !== b.type) return false;
    for (const k of ['key', 'objectId', 'capsuleId', 'itemId', 'routeId', 'pointId'])
      if (a[k] && a[k] !== b[k]) return false;
    return true;
  }
  function affected(t, objects, items, actor) {
    if (!t) return [];
    if (t.kind === 'participant') return actor ? [actor] : [];
    if (!['area', 'capsule', 'tag'].includes(t.kind)) return t.ref ? [t.ref] : [];
    const area = t.kind === 'area' && objects.get(t.ref);
    return [...objects.values()]
      .filter((o) => {
        if (o.kind !== 'instance') return false;
        if (t.kind === 'capsule') return t.ref === o.capsuleId;
        if (t.kind === 'tag')
          return !!(items.get(o.capsuleId)?.tags?.includes(t.tag) || o.tags?.includes(t.tag));
        if (!area || area.floorId !== o.floorId || (t.capsuleId && o.capsuleId !== t.capsuleId)) return false;
        return L.placed(area) && L.placed(o) ? L.hit(area, L.xy(o)) : o.areaId === t.ref;
      })
      .map((o) => o.id);
  }
  const nearestWithin = (o, p) =>
    L.hit(o, p)
      ? 0
      : Math.min(...L.edges(L.envelope(o), !L.open(o)).map(([a, b]) => L.dist(p, L.nearest(p, a, b))));
  const template = (sc, p) => {
    const anchor = sc.map.get(p?.objectId);
    const point = L.placed(anchor || {})
      ? L.xy(anchor)
      : p && L.placed(p)
        ? L.xy(p)
        : sc.visible.length
          ? L.xy(L.boundAll(sc.visible))
          : [0, 0];
    const scale = sc.level.meters || 1;
    return {
      id: '',
      name: '临时玩家',
      levelId: sc.level.id,
      floorId: sc.floor.id,
      w: 0.7 / scale,
      h: 0.7 / scale,
      shape: 'circle',
      sight: 14 / scale,
      arc: 160,
      reach: 2.2 / scale,
      hearing: 6 / scale,
      modes: [{ id: 'walk', name: '移动', speed: 3 / scale }],
      remember: true,
      hear: true,
      showGoals: true,
      ...structuredClone(p || {}),
      x: point[0],
      y: point[1]
    };
  };
  Object.assign(L, {
    scalarInput,
    arithmetic,
    compare,
    walkValue,
    evaluateCondition,
    eventMatches,
    affected,
    nearestWithin,
    player: template
  });
});
