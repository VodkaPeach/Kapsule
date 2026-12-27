'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { check, find, plain } = U;
  U.register('uiDisplays', '显示数据', ['sources'], ['format', 'states']);
  U.register(
    'uiPreviews',
    '界面预览条件',
    [],
    [
      'modelId',
      'step',
      'eventId',
      'overrides',
      'player',
      'equipment',
      'flags',
      'event',
      'elapsed',
      'world',
      'page',
      'stack',
      'language',
      'themeId',
      'access',
      'input',
      'scenario'
    ]
  );
  U.refs.displayId = 'uiDisplays';
  U.refs.themeId = 'uiThemes';
  const channels = {
    current: '当前值',
    max: '最大值',
    time: '剩余时间',
    threshold: '告警阈值',
    input: '输入提示',
    text: '显示文字'
  };
  const sources = {
    sample: '图层示例',
    literal: '手填',
    stock: '库存持有量',
    capacity: '库存容量',
    definition: '参数或计算结果',
    binding: '数值属性',
    attribute: '胶囊属性',
    input: '生效操作',
    title: '胶囊名称'
  };
  const formats = {
    number: '数字',
    fraction: '当前值和上限',
    percent: '百分比',
    clock: '分秒',
    short: '缩写',
    segments: '分段',
    text: '文字'
  };
  const num = (v) => (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v);
  const is = (v) => v !== undefined && v !== null && v !== '';
  const preview = (c) => c.settings.preview || find(c.design.uiPreviews, c.settings.previewId) || {};
  const entry = (s, id) => find(s.items, id);
  const resource = (s, stock) => find(s.economy?.ecResources, stock.resourceId)?.capsuleId;
  function inventory(s, ref, p = {}) {
    const subject = p[ref.subject];
    const owner = subject?.capsuleId;
    const stockId = subject?.stockId || ref.stockId;
    return (s.economy?.ecStocks || []).filter(
      (v) =>
        (!stockId || stockId === v.id) &&
        (!ref.modelId || ref.modelId === v.modelId) &&
        (!ref.capsuleId || ref.capsuleId === resource(s, v)) &&
        (!owner || owner === v.ownerId)
    );
  }
  // The economy workspace owns all calculation and units. Its trial is read-only.
  function reading(c, modelId) {
    const E = window.EC,
      s = c.state,
      p = preview(c);
    const models = s.economy?.ecModels || [];
    const id = modelId || p.modelId || (models.length === 1 ? models[0].id : undefined);
    check(E && s.economy, '未接入数值推演');
    check(!id || find(models, id), '数值模型已不存在');
    check(id || !models.length, '请选择具体数值模型');
    if (c.readings?.has(id)) return c.readings.get(id);
    const sc = E.scene(s, id);
    let balances = new Map(),
      variables = new Map(),
      source = '设计值',
      temporary = new Map(),
      run;
    if (p.step != null && p.modelId === id) {
      const last = c.trial?.(id);
      if (p.scenario === 'trial') {
        check(last?.run, '当前试算已结束，请重新试算或改用设计值');
        run = last.run;
        temporary = last.temporary || temporary;
      } else run = E.simulate(sc);
      const step = run.events[p.step];
      check(step && (p.eventId ?? '') === (step.id ?? ''), '推演步骤已变化，请重新选择');
      ({ balances, variables } = run.frame(p.step));
      source = (last?.run === run ? '本次试算 · ' : '推演 · ') + step.name;
    }
    const result = { sc, context: E.context(sc, balances, variables, temporary), source };
    (c.readings ??= new Map()).set(id, result);
    return result;
  }
  function readSource(c, ref, a = {}, key = 'current') {
    try {
      const p = preview(c),
        s = c.state;
      const subject = ref.subject && ref.subject !== 'fixed' ? p[ref.subject] : null;
      if (ref.subject && ref.subject !== 'fixed')
        check(subject, '尚未指定' + (ref.subject === 'equipment' ? '当前装备' : '当前玩家'));
      const capsuleId = subject?.capsuleId || ref.capsuleId || a.capsuleId;
      const item = entry(s, capsuleId);
      let value,
        origin = sources[ref.kind],
        unit = '';
      switch (ref.kind) {
        case 'sample':
          value = String(a.sample ?? '').split('/')[key === 'max' ? 1 : 0];
          break;
        case 'literal':
          value = ref.value;
          break;
        case 'title':
          value = item?.title;
          break;
        case 'attribute': {
          check(item, '找不到来源胶囊');
          const attrs = item.attrs?.filter((v) => v.key === ref.key) || [];
          check(
            attrs.length === 1,
            attrs.length ? '胶囊属性重名，请先区分' : '胶囊缺少属性「' + ref.key + '」'
          );
          const objectId = subject?.objectId || ref.objectId;
          const o = objectId && find(s.levelDesign?.objects, objectId);
          check(!objectId || (o && o.capsuleId === item.id), '关卡实例不匹配');
          value = o ? window.LD.attrValue(o, attrs[0]) : attrs[0].value;
          origin = (o?.name || item.title) + ' · ' + ref.key;
          break;
        }
        case 'stock':
        case 'capacity': {
          check(ref.capsuleId || ref.stockId || subject?.stockId, '请选择库存或资源胶囊');
          const rows = inventory(s, ref, p);
          check(rows.length === 1, rows.length ? '该资源有多个库存，请指定一个库存' : '找不到指定库存');
          const stock = rows[0],
            { sc, context, source } = reading(c, stock.modelId);
          origin = stock.name + ' · ' + source;
          unit = sc.stockUnit(stock);
          if (ref.kind === 'capacity') {
            value = window.EC.limits(sc, context, stock).max;
            check(Number.isFinite(value), '库存未设置有限容量');
          } else value = context.resolve('stock:' + stock.id).value;
          break;
        }
        case 'binding':
        case 'definition': {
          const { context, source } = reading(c, ref.modelId);
          const result = context.resolve(
            ref.kind === 'binding' ? 'attr:' + ref.bindingId : 'def:' + ref.definitionId
          );
          value = result.value;
          unit = result.unit;
          origin = result.name + ' · ' + source;
          break;
        }
        case 'input': {
          const platform = c.settings.input || p.input || 'touch';
          const m = c.mapping || U.mappingFor?.(c);
          const actions =
            m?.rows.filter((r) => r.platform === platform && r.targets.includes(capsuleId)) || [];
          check(actions.length, '当前场景和输入方式没有生效映射');
          value = actions.map((r) => U.describeInput?.(m, r) || r.keys.join(' + ')).join(' / ');
          origin = (m.scheme.name || '') + ' · ' + (c.game?.name || '通用');
          break;
        }
        default:
          throw Error('未知取值方式');
      }
      check(is(value) && ['number', 'string', 'boolean'].includes(typeof value), '尚无可用值');
      return { value: num(value), origin, unit };
    } catch (e) {
      return { error: e.message };
    }
  }
  function formatValue(v, f = {}, max) {
    if (!is(v)) return '—';
    if (typeof v !== 'number' || f.kind === 'text') return String(v);
    const precision = f.precision ?? 0;
    const scale = 10 ** precision;
    const fixed = (n) => {
      const fn = f.round === 'down' ? Math.floor : f.round === 'up' ? Math.ceil : Math.round;
      return (fn(n * scale) / scale).toFixed(precision);
    };
    const unit = f.unit || '';
    switch (f.kind) {
      case 'clock': {
        const t = Math.max(0, Math.floor(v));
        return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0') + unit;
      }
      case 'short': {
        const [q, tag] = Math.abs(v) >= 1e8 ? [1e8, '亿'] : Math.abs(v) >= 1e4 ? [1e4, '万'] : [1, ''];
        return fixed(v / q) + tag + unit;
      }
      case 'percent':
        return max > 0 ? fixed((v / max) * 100) + '%' + unit : '—';
      case 'segments':
        return max > 0
          ? Math.min(f.segments || 8, Math.max(0, Math.floor((v / max) * (f.segments || 8)))) +
              '/' +
              (f.segments || 8)
          : '—';
      case 'fraction':
        return max > 0 ? fixed(v) + '/' + fixed(max) + unit : '—';
      default:
        return fixed(v) + unit;
    }
  }
  function displayResult(c, display, a = {}) {
    const p = preview(c);
    const local = p.overrides?.find((o) => o.displayId === display.id)?.values || {};
    const errors = [],
      readings = {},
      raw = {};
    for (const [key, ref] of Object.entries(display.sources)) {
      const r =
        Object.hasOwn(local, key) && is(local[key])
          ? { value: num(local[key]), origin: '预览改值' }
          : c.readback && ['stock', 'capacity', 'definition', 'binding', 'attribute'].includes(ref.kind)
            ? find(c.readback.values, display.id)?.readings[key] || { error: '交付时未记录此读数' }
            : readSource(c, ref, a, key);
      if (r.error) errors.push(channels[key] + ' · ' + r.error);
      else raw[key] = r.value;
      readings[key] = r;
    }
    const format = display.format || {};
    const max = num(raw.max);
    if (format.kind !== 'text' && raw.current != null && !Number.isFinite(raw.current))
      errors.push('当前值不是有效数字');
    if (['percent', 'segments', 'fraction'].includes(format.kind) && !(Number.isFinite(max) && max > 0))
      errors.push('比例缺少大于零的最大值');
    if (Number.isFinite(local.percent) && max > 0) {
      raw.current = (local.percent / 100) * max;
      readings.current = { value: raw.current, origin: '预览比例' };
    }
    const ratio = Number.isFinite(raw.current) && max > 0 ? raw.current / max : null;
    const channel = format.channel || 'current';
    const text = formatValue(raw[channel], format, max);
    return { ...raw, ratio, raw, readings, errors, text, format };
  }
  function applyValues(c, r) {
    const { a } = r,
      display = find(c.design.uiDisplays, a.displayId);
    if (!display) return;
    const result = displayResult(c, display, a);
    a.display = result;
    a.sample = result.text;
    if (result.errors.length && !is(result.raw.current)) a.dataMissing = true;
    U.applyStates?.(c, r, display);
  }
  function validatePreview(p) {
    if (p.step != null) check(p.modelId && Number.isInteger(p.step) && p.step >= 0, '预览步骤无效');
    if (p.overrides)
      check(
        Array.isArray(p.overrides) &&
          p.overrides.every(
            (v) =>
              v.displayId &&
              plain(v.values) &&
              Object.entries(v.values).every(([k, x]) =>
                k === 'percent'
                  ? Number.isFinite(x)
                  : Object.hasOwn(channels, k) && ['string', 'number', 'boolean'].includes(typeof x)
              )
          ),
        '临时改值无效'
      );
    if (p.flags) check(Array.isArray(p.flags) && p.flags.every((s) => typeof s === 'string'), '预览状态无效');
    check(p.elapsed == null || (Number.isFinite(p.elapsed) && p.elapsed >= 0), '预览时长无效');
  }
  U.validators.push((state) => {
    for (const p of state.uiDesign.uiPreviews) validatePreview(p);
    const ids = new Set(state.uiDesign.uiDisplays.map((d) => d.id));
    for (const display of state.uiDesign.uiDisplays) {
      check(plain(display.sources) && Object.keys(display.sources).length, '缺少显示来源');
      for (const [k, v] of Object.entries(display.sources)) {
        check(Object.hasOwn(channels, k) && plain(v) && Object.hasOwn(sources, v.kind), '显示来源类型无效');
        if (v.kind === 'literal')
          check(['number', 'string', 'boolean'].includes(typeof v.value), '手填内容无效');
        if (v.subject) check(['player', 'equipment', 'fixed'].includes(v.subject), '显示对象无效');
      }
      const f = display.format || {};
      check(!f.kind || Object.hasOwn(formats, f.kind), '数值格式无效');
      check(!f.channel || Object.hasOwn(channels, f.channel), '显示通道无效');
      for (const [k, max] of Object.entries({ precision: 8, segments: 128, smooth: 600, delay: 600 }))
        if (f[k] != null)
          check(
            Number.isFinite(f[k]) &&
              f[k] >= 0 &&
              f[k] <= max &&
              (!['precision', 'segments'].includes(k) || Number.isInteger(f[k])),
            '数值格式参数超出范围'
          );
    }
    const checkRef = (kind, id) => {
      if (kind === 'uiDisplays') check(ids.has(id), '显示数据不存在');
    };
    U.references(U.allNodes(state), checkRef);
    U.references(state.uiDesign.uiLayouts, checkRef);
    for (const k of Object.keys(U.records)) U.references(state.uiDesign[k], checkRef);
  });
  U.inspectors.push((c, rows, add) => {
    for (const r of rows)
      if (r.a.display)
        for (const error of r.a.display.errors)
          add('数据', r, (r.a.label || r.a.type) + ' · ' + error, '未验证');
  });
  U.presenters.push(applyValues);
  Object.assign(U, {
    channels,
    sources,
    formats,
    preview,
    inventory,
    reading,
    readSource,
    formatValue,
    displayResult,
    validatePreview
  });
});
