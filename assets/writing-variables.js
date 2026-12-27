'use strict';
(() => {
  const G = window.GW,
    { check, valid, recordFields: fields } = G;
  const variableTypes = {
    name: '玩家显示名',
    text: '通用文案',
    number: '数值',
    stock: '资源',
    time: '时间',
    ratio: '比例',
    key: '单独按键',
    action: '完整操作提示',
    input: '玩家输入',
    state: '运行状态',
    switch: '条件文案',
    external: '未登记的外部文本'
  };
  const formats = {
    decimal: '数字',
    percent: '百分比',
    compact: '大数缩写',
    clock: '时刻',
    duration: '时长',
    countdown: '倒计时',
    range: '区间',
    lower: '下限',
    upper: '上限'
  };
  const timings = {
    simulation: '预览模拟',
    runtime: '运行时',
    record: '指定记录',
    attribute: '胶囊属性',
    economy: '数值推演'
  };
  const policies = { first: '首选映射', all: '全部可用', pick: '指定映射', follow: '跟随设备' };
  const platforms = { keyboard: '键鼠', gamepad: '手柄', touch: '触屏' };
  const rounding = { round: '四舍五入', ceil: '向上取整', floor: '向下取整' };
  const numeric = ['number', 'stock', 'time', 'ratio'];
  const nameOK = (v) => valid(v) && v === v.trim() && !/[{}]/u.test(v) && !['按键', '时长'].includes(v);
  const slotDefaults = { id: '', entryId: '', name: '', type: 'number', required: false };
  const numericDefaults = {
    format: 'decimal',
    digits: 0,
    round: 'round',
    group: false,
    signed: false,
    unit: '',
    factor: 1,
    upper: '',
    once: false,
    literal: ''
  };
  const mappingDefaults = {
    plan: '',
    scene: '',
    platform: 'keyboard',
    model: 'Xbox',
    action: '',
    strategy: 'first',
    binding: '',
    priority: [],
    style: 'text',
    touch: '',
    templates: [],
    separator: ' 或 '
  };
  const timedDefaults = {
    timing: 'simulation',
    field: '',
    object: '',
    modelId: '',
    planId: '',
    record: '',
    example: ''
  };
  function branch(v) {
    const row = fields(v, {
      entryId: '',
      priority: 0,
      otherwise: false,
      openMin: false,
      openMax: false,
      equals: '',
      when: ''
    });
    check(valid(row.entryId), '请选择分支文案');
    for (const k of ['min', 'max'])
      if (v[k] != null && v[k] !== '') {
        check(Number.isFinite(v[k]), '分支边界无效');
        row[k] = v[k];
      }
    check(
      row.min == null ||
        row.max == null ||
        row.min < row.max ||
        (row.min === row.max && !row.openMin && !row.openMax),
      '分支没有有效区间'
    );
    check(row.otherwise || row.equals || row.min != null || row.max != null, '请设置区间、状态或默认分支');
    return row;
  }
  function normalize(input) {
    const v = fields(input, slotDefaults);
    check(
      valid(v.id) && valid(v.entryId) && nameOK(v.name) && Object.hasOwn(variableTypes, v.type),
      '变量名、所属条目或类型无效。按键和时长是操作模板预留位置'
    );
    if (numeric.includes(v.type)) {
      Object.assign(
        v,
        fields(input, { ...numericDefaults, format: v.type === 'ratio' ? 'percent' : 'decimal' })
      );
      check(
        Object.hasOwn(formats, v.format) &&
          Object.hasOwn(rounding, v.round) &&
          Number.isInteger(v.digits) &&
          v.digits >= 0 &&
          v.digits <= 10 &&
          v.factor > 0,
        '数字格式或换算系数无效'
      );
      check(!/[{}]/.test(v.unit), '单位不能包含占位符');
    }
    if (['number', 'stock', 'time', 'state', 'external', 'input'].includes(v.type)) {
      Object.assign(v, fields(input, timedDefaults));
      check(Object.hasOwn(timings, v.timing), '取值时机无效');
      if (v.type === 'input') {
        Object.assign(v, fields(input, { limit: 32 }));
        check(Number.isInteger(v.limit) && v.limit > 0 && v.limit <= 10000, '请输入玩家输入的长度上限');
      }
    }
    if (v.type === 'ratio') Object.assign(v, fields(input, { from: '', over: '' }));
    if (['text', 'name'].includes(v.type)) Object.assign(v, fields(input, { ref: '', variant: 'default' }));
    if (['key', 'action'].includes(v.type)) {
      Object.assign(v, fields(input, mappingDefaults));
      check(
        Object.hasOwn(policies, v.strategy) &&
          Object.hasOwn(platforms, v.platform) &&
          ['text', 'icon', 'both'].includes(v.style) &&
          v.priority.every(valid),
        '操作提示的映射或展示方式无效'
      );
      v.templates =
        v.type === 'key' ? [] : v.templates.map((t) => fields(t, { trigger: '', entryId: '', platform: '' }));
      const keys = new Set();
      for (const a of v.templates) {
        const k = JSON.stringify([a.platform, a.trigger]);
        check(
          valid(a.trigger) &&
            valid(a.entryId) &&
            (!a.platform || Object.hasOwn(platforms, a.platform)) &&
            !keys.has(k),
          '触发方式重复或未指定操作表达'
        );
        keys.add(k);
      }
    }
    if (v.type === 'switch') {
      Object.assign(v, fields(input, { from: '', branches: [] }));
      v.branches = v.branches.map(branch);
      check(v.branches.filter((b) => b.otherwise).length <= 1, '只能设置一个默认分支');
    }
    return v;
  }
  const variable = G.material('variables', '文案变量', {
    normalize,
    known: (v, idx) =>
      G.related(idx, 'variables', v.entryId).some((x) => x.id !== v.id && x.name === v.name)
        ? '同一条目内变量名重复'
        : G.localeVariableConflict?.(v, idx) || ''
  });
  const expression = G.material('variants', '表达版本', {
    normalize(v) {
      const obj = fields(v, {
        id: '',
        entryId: '',
        key: '',
        name: '',
        device: '',
        media: '',
        limit: 0,
        required: false
      });
      check(
        valid(obj.key) && valid(obj.name) && Number.isInteger(obj.limit) && obj.limit >= 0,
        '表达名、标识或字数要求无效'
      );
      return obj;
    },
    known: (v, idx) =>
      G.related(idx, 'variants', v.entryId).some((x) => x.id !== v.id && x.key === v.key)
        ? '表达版本重复'
        : ''
  });
  function formatValue(raw, v = {}, other, lang = 'zh-CN') {
    const mode = v.format || 'decimal',
      digits = v.digits || 0;
    const scale = (v.factor || 1) * (mode === 'percent' ? 100 : 1);
    const locale = (() => {
      try {
        return Intl.getCanonicalLocales(lang)[0] || 'zh-CN';
      } catch {
        return 'zh-CN';
      }
    })();
    const cn = /^zh\b/.test(locale);
    function one(num) {
      check(Number.isFinite(num) && Number.isFinite(num * scale), '缺少有效数值');
      const abs = Math.abs(num * scale);
      const [div, suffix] =
        mode !== 'compact'
          ? [1, '']
          : cn
            ? abs >= 1e8
              ? [1e8, '亿']
              : abs >= 1e4
                ? [1e4, '万']
                : [1, '']
            : abs >= 1e9
              ? [1e9, 'B']
              : abs >= 1e6
                ? [1e6, 'M']
                : abs >= 1e3
                  ? [1e3, 'K']
                  : [1, ''];
      const shift = 10 ** digits,
        scaled = ((num * scale) / div) * shift;
      const n =
        (v.round === 'ceil'
          ? Math.ceil(scaled)
          : v.round === 'floor'
            ? Math.floor(scaled)
            : Math.sign(scaled) * Math.round(Math.abs(scaled) + Math.abs(scaled) * Number.EPSILON)) / shift ||
        0;
      check(Number.isFinite(n), '数值超出显示范围');
      let text;
      if (['clock', 'duration', 'countdown'].includes(mode)) {
        const s = Math.abs(n),
          h = Math.floor(s / 3600),
          m = Math.floor((s % 3600) / 60),
          sec = +(s % 60).toFixed(digits),
          pad = (x) => String(x).padStart(2, '0');
        const label = (a, b) => (cn ? a : b);
        text =
          mode === 'duration'
            ? [
                h && h + label(' 小时', ' h'),
                m && m + label(' 分', ' min'),
                (sec || (!m && !h)) && sec + label(' 秒', ' s')
              ]
                .filter(Boolean)
                .join(' ')
            : (h || mode === 'clock' ? pad(h) + ':' : '') +
              pad(m) +
              ':' +
              sec.toFixed(digits).padStart(digits ? 3 + digits : 2, '0');
        if (n < 0) text = '−' + text;
      } else
        text =
          n.toLocaleString(locale, {
            useGrouping: !!v.group,
            minimumFractionDigits: digits,
            maximumFractionDigits: digits
          }) +
          suffix +
          (mode === 'percent' ? '%' : '');
      return { text: (v.signed && n > 0 ? '+' : '') + text, displayed: (n * div) / scale };
    }
    const a = one(raw);
    if (mode === 'range') {
      check(other >= raw, '区间上限低于下限');
      a.text += '–' + one(other).text;
    }
    if (mode === 'lower') a.text = '≥ ' + a.text;
    if (mode === 'upper') a.text = '≤ ' + a.text;
    a.text += v.unit || '';
    return a;
  }
  function mappedInputs(p, v, env) {
    check(typeof K !== 'undefined' && p.controls?.plans?.some((x) => x.id === v.plan), '控制方案已失效');
    const { scene = v.scene, model = v.model, platform = v.platform } = env;
    const ctx = K.context(p, { plan: v.plan, scene, model, layer: 'scene' });
    check(ctx.scene === scene, '操作场景已失效');
    const rank = (r) => {
      const i = v.priority.indexOf(r.id);
      return i < 0 ? Infinity : i;
    };
    const rows = ctx.rows
      .filter(
        (r) =>
          r.platform === platform &&
          r.targets.includes(v.action) &&
          (v.strategy !== 'pick' || v.binding === r.id)
      )
      .sort((a, b) => rank(a) - rank(b));
    check(rows.length && ctx.item(v.action), '没有有效映射');
    return (v.strategy === 'all' ? rows : rows.slice(0, 1)).map((r) => {
      const input = platform === 'touch' ? '' : K.position(ctx, r);
      const trigger = r.trigger || '单击';
      const template =
        v.templates.find((t) => t.platform === platform && t.trigger === trigger) ||
        v.templates.find((t) => !t.platform && t.trigger === trigger);
      return {
        input,
        trigger,
        template: template?.entryId || '',
        platform,
        mode: r.mode || '',
        duration: r.duration,
        keys: [...r.keys],
        binding: r.id,
        source: r.source
      };
    });
  }
  function readValue(p, v, env) {
    const values = env.values || {};
    const override = Object.hasOwn(values, v.name) || Object.hasOwn(values, v.id);
    const simulated = override || !['attribute', 'economy'].includes(v.timing);
    let raw = override ? (Object.hasOwn(values, v.id) ? values[v.id] : values[v.name]) : v.example;
    let source = timings[v.timing];
    if (v.timing === 'runtime' || v.timing === 'record')
      check(valid(v.field) && (v.timing !== 'record' || valid(v.record)), '请指定运行时字段或取值记录');
    if (v.timing === 'attribute') {
      const obj = p.items.find((i) => i.id === v.object);
      const attrs = obj?.attrs.filter((a) => a.key === v.field);
      check(attrs?.length === 1, '胶囊属性已失效或不唯一');
      if (!override) raw = attrs[0].value;
      source = obj.title + ' · ' + v.field;
    }
    if (v.timing === 'economy') {
      const E = window.EC;
      check(E && v.modelId && p.economy?.ecModels.some((x) => x.id === v.modelId), '数值模型已失效');
      const sc = E.scene(p, v.modelId, v.planId);
      check(sc.entries.has(v.field), '数值引用已失效');
      const result = E.context(sc).resolve(v.field);
      if (!override) raw = result.value;
      source = result.name + ' · ' + result.source;
    }
    if (raw == null || String(raw).trim() === '') return { raw: null, source, simulated };
    if (numeric.includes(v.type)) {
      check(['number', 'string'].includes(typeof raw) && Number.isFinite(Number(raw)), '来源应提供数值');
      raw = Number(raw);
    } else raw = String(raw);
    return { raw, source, simulated };
  }
  Object.assign(G, {
    variableTypes,
    formats,
    timings,
    policies,
    platforms,
    rounding,
    numeric,
    nameOK,
    variable,
    expression,
    formatValue,
    mappedInputs,
    readValue
  });
})();
