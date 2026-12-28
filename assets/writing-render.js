'use strict';
(() => {
  const G = window.GW,
    { check, track, valid } = G;
  // Render immutable source text. Values are never parsed again as markup or as another expression.
  function tokens(text) {
    const out = [];
    let at = 0;
    for (const m of text.matchAll(/\{\{|\}\}|\{([^{}\r\n]+)\}|[{}]/g)) {
      const i = m.index;
      if (at < i) out.push({ literal: text.slice(at, i) });
      out.push(m[1] ? { name: m[1] } : m[0].length === 2 ? { literal: m[0][0] } : { invalid: m[0] });
      at = i + m[0].length;
    }
    if (at < text.length) out.push({ literal: text.slice(at) });
    return out;
  }
  function fits(b, n) {
    return b.equals
      ? String(n) === b.equals
      : typeof n === 'number' &&
          (b.min == null || (b.openMin ? n > b.min : n >= b.min)) &&
          (b.max == null || (b.openMax ? n < b.max : n <= b.max));
  }
  const show = (n) => Number((n * 100).toPrecision(12)) + '%';
  function renderCopy(p, root, env = {}, idx = G.index(p.writing), parts) {
    const signals = [],
      trace = [],
      deps = new Map(),
      stack = new Set(),
      memo = new Map(),
      already = new Set(),
      allVariables = new Map(),
      gestures = new Map();
    const signal = (level, message, hold = false) => {
      if (!already.has(message)) {
        signals.push({ level, message, hold });
        already.add(message);
      }
    };
    const block = (s) => signal('block', s, true),
      warn = (s) => signal('warn', s),
      missing = (s) => signal('info', s, true);
    let budget = 1024,
      remaining = 250000;
    const current = new Map();
    function render(r, slots = {}) {
      const addr = track(r);
      check(!stack.has(addr), '文案循环引用');
      check(stack.size < 32 && budget-- > 0, '文案依赖过多或嵌套过深');
      const key = JSON.stringify([addr, slots]);
      if (memo.has(key)) return memo.get(key);
      stack.add(addr);
      const variables =
        G.localizedVariables?.(idx, r) ||
        new Map(G.related(idx, 'variables', r.entryId).map((v) => [v.name, v]));
      const labels = G.tokenMap?.(idx, r);
      const values = new Map(),
        resolving = new Set(),
        definitions = new Map(),
        triggers = [];
      const title = idx.entries.get(r.entryId)?.title || r.entryId;
      const envHere =
        r === root
          ? env
          : {
              ...env,
              values: Object.fromEntries(
                Object.entries(env.values || {}).filter(([k]) => idx.variables.has(k))
              )
            };
      function reference(id, variant = 'default', provided = {}) {
        check(valid(id) && idx.entries.get(id) && !idx.entries.get(id).archived, '文案引用缺失或已归档');
        const k = G.slot(id, r.lang, variant);
        check(!stack.has(k), '文案循环引用');
        const ref = idx.formal(id, r.lang, variant);
        if (!ref) {
          missing('引用文案还没有正式稿 · ' + idx.entries.get(id).title + ' · ' + r.lang);
          return '〔缺正式稿〕';
        }
        check(ref.text.trim(), '引用的正式稿为空');
        const locale = G.translationState?.(p, ref, idx);
        if (locale?.stale || locale?.provisional)
          missing('引用的译文需要复核 · ' + idx.entries.get(id).title);
        const requirement = G.ruleNotes?.(p, ref, idx).find((a) => a.level === 'block');
        if (requirement) missing('引用内容不符合写作规范 · ' + requirement.message);
        deps.set(k, ref);
        return render(ref, provided);
      }
      function resolve(name) {
        if (values.has(name)) return values.get(name);
        check(!resolving.has(name), '变量循环引用 · ' + name);
        const v = variables.get(name);
        check(v, '变量未声明 · ' + name);
        check(resolving.size < 32, '变量引用过深');
        resolving.add(name);
        const { example, ...definition } = v;
        definitions.set(v.id, definition);
        allVariables.set(v.id, definition);
        let raw = null,
          displayed,
          display = '〔' + name + '〕',
          simulated = false,
          source = G.variableTypes[v.type];
        function number(n) {
          const a = resolve(n);
          check(G.numeric.includes(a.type), '需要数值变量 · ' + n);
          simulated ||= a.simulated;
          return a.raw;
        }
        if (v.type === 'name' || v.type === 'text') display = reference(v.ref, v.variant);
        else if (v.type === 'key' || v.type === 'action') {
          const inputs = G.mappedInputs(p, v, envHere);
          const modes = inputs.map((i) => [i.platform, i.trigger, i.mode, i.template]);
          triggers.push([v.id, modes]);
          gestures.set(v.id, inputs);
          source = inputs.map((i) => i.source).join('、');
          display = inputs
            .map((i) => {
              const k = i.platform === 'touch' ? reference(v.touch) : i.input;
              check(k, '缺少有效映射');
              const icon = '〔' + k + '〕';
              const label = v.style === 'icon' ? icon : v.style === 'both' ? icon + ' ' + k : k;
              if (v.type === 'key') return label;
              check(i.template, '缺少「' + i.trigger + '」的表达模板');
              const template = idx.formal(i.template, r.lang);
              if (template)
                check(
                  tokens(template.text).some((t) => t.name === '按键'),
                  '操作表达必须包含 {按键}'
                );
              return reference(i.template, 'default', { 按键: label, 时长: i.duration ?? null });
            })
            .join(v.separator);
        } else if (v.type === 'switch') {
          const available = [],
            entries = [];
          let fallback;
          check(v.branches.length, '尚未设置条件分支');
          for (const b of v.branches) {
            const text = reference(b.entryId);
            if (b.otherwise) {
              fallback = text;
              continue;
            }
            const a = resolve(b.when || v.from);
            check(b.equals ? a.type === 'state' : G.numeric.includes(a.type), '分支与取值类型不兼容');
            simulated ||= a.simulated;
            entries.push([b, a]);
            if (a.raw == null) continue;
            if (fits(b, a.raw)) available.push({ priority: b.priority, text });
            if (a.displayed != null && fits(b, a.raw) !== fits(b, a.displayed)) {
              const val = a.format === 'percent' ? show(a.raw) : String(a.raw);
              warn(
                a.name +
                  ' 实际为 ' +
                  val +
                  '，显示为 ' +
                  a.display +
                  '，取整跨过分支边界，请增加小数位或调整提示'
              );
            }
          }
          available.sort((a, b) => a.priority - b.priority);
          if (available.length > 1) {
            if (available[0].priority === available[1].priority)
              block('条件冲突 · ' + name + ' 同时命中相同优先级的分支');
            else warn('多个分支同时成立 · ' + name + ' 已按优先级选择');
          }
          if (available.length) display = available[0].text;
          else if (entries.some(([, a]) => a.raw == null)) signal('info', '缺少分支预览输入 · ' + name);
          else if (fallback != null) display = fallback;
          else block('缺失分支 · ' + name + ' 没有命中条件，请补充分支或默认文案');
          checkBranches(entries, !!fallback, name, warn);
        } else {
          if (v.type === 'ratio') {
            const a = number(v.from),
              b = number(v.over);
            check(b !== 0, '比例的分母为零');
            if (a != null && b != null) raw = a / b;
          } else {
            ({ raw, simulated, source } = G.readValue(p, v, envHere));
            if (v.timing === 'simulation') missing('只声明了模拟值，交付前需绑定实际来源 · ' + name);
            if (v.type === 'external') missing('未登记的外部文本待核验 · ' + name);
            if (v.type === 'input') check(v.timing === 'runtime', '玩家输入必须绑定运行时字段');
          }
          if (raw == null) signal('info', '缺少预览输入 · ' + name, !simulated);
          if (G.numeric.includes(v.type)) {
            const other = v.format === 'range' ? number(v.upper) : null;
            if (raw != null && (v.format !== 'range' || other != null)) {
              const fmt = (G.localizedFormat || G.formatValue)(raw, v, other, r.lang);
              display = fmt.text;
              displayed = fmt.displayed;
              numericChecks(r.text, v, raw, displayed, display, warn);
            }
          } else if (raw != null) {
            display =
              v.type === 'input'
                ? [...raw.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '')]
                    .slice(0, v.limit)
                    .join('')
                : raw;
            check(display.length <= 10000, '预览输入过长');
          }
        }
        const result = {
          id: v.id,
          name: v.name,
          entryId: r.entryId,
          type: v.type,
          format: v.format,
          raw,
          displayed,
          display,
          source,
          simulated
        };
        values.set(name, result);
        trace.push(result);
        resolving.delete(name);
        return result;
      }
      let text = '';
      for (const t of tokens(r.text)) {
        let part = t.literal;
        if (t.invalid) {
          block('正文中的花括号不配对，请用 {{ 或 }} 显示字面括号');
          part = t.invalid;
        }
        if (t.name) {
          try {
            if (['按键', '时长'].includes(t.name)) {
              if (!Object.hasOwn(slots, t.name)) {
                if (root === r) missing('操作模板需要在实际映射中使用 · ' + t.name);
                else block('操作表达缺少输入 · ' + t.name);
                part = '{' + t.name + '}';
              } else {
                check(slots[t.name] != null, '映射未配置' + t.name);
                part = String(slots[t.name]);
              }
            } else {
              const variable = labels?.get(t.name) || labels?.get(t.name.split('|')[0]);
              if (variable && (variable.locale || t.name.includes('|')))
                part = G.inflect(variable, t.name, resolve, r.lang);
              else {
                const item = resolve(t.name);
                check(item.type !== 'state', '状态变量仅可用于选择条件文案');
                part = item.display;
              }
            }
          } catch (e) {
            block(t.name + ' · ' + e.message.replace(/^文案 · /, ''));
            part = '〔' + t.name + '〕';
          }
        }
        remaining -= part.length;
        check(remaining >= 0, '动态文案展开过长');
        // Let typesetting distinguish template emphasis from literal values, including nested names.
        if (parts && r === root) {
          if (t.literal != null) parts.push({ literal: part });
          else if (values.get(t.name)?.type === 'key') parts.push({ text: part, kind: 'key' });
          else parts.push({ text: part });
        }
        text += part;
      }
      for (const v of variables.values()) {
        if (v.required && !definitions.has(v.id)) block('缺少必需变量 · ' + v.name);
        if (!v.literal || !r.text.includes(v.literal)) continue;
        try {
          const a = resolve(v.name);
          if (a.simulated) {
            warn('固定值 ' + v.literal + ' 只对照了模拟值，请核对实际来源');
            continue;
          }
          triggers.push([v.id, a.display]);
          if (v.literal !== a.display)
            warn('固定值 ' + v.literal + ' 与配置 ' + a.display + ' 不一致，请核对 ' + v.name);
        } catch (e) {
          block(v.name + ' · ' + e.message);
        }
      }
      const variant = G.related(idx, 'variants', r.entryId).find((v) => v.key === r.variant);
      if (variant?.limit && [...text].length > variant.limit) {
        const message = variant.name + ' 超过 ' + variant.limit + ' 字';
        if (variant.required) block(message);
        else warn(message);
      }
      const signature =
        definitions.size || variant
          ? window.WorkspaceIO.canonical([[...definitions.values()], triggers, variant || null])
          : '';
      current.set(addr, signature);
      if (r !== root) {
        const approved = idx.approvals.get(addr);
        if ((approved?.expression || '') !== signature)
          missing('引用文案的表达或触发方式已变，需复核 · ' + title);
      }
      stack.delete(addr);
      memo.set(key, text);
      return text;
    }
    let text = '';
    try {
      text = render(root);
    } catch (e) {
      block(e.message);
    }
    const signature = current.get(track(root)) || '';
    return {
      text,
      trace,
      signals,
      signature,
      variables: [...allVariables.values()],
      mappings: [...gestures].map(([id, rows]) => ({ id, rows })),
      dependencies: [...deps.values()]
    };
  }
  function numericChecks(text, v, raw, displayed, display, warn) {
    const label = v.name + ' · ',
      at = text.indexOf('{' + v.name + '}');
    if (raw !== 0 && displayed === 0)
      warn(
        label +
          (v.format === 'countdown'
            ? '倒计时仍在继续'
            : raw > 0 && v.format === 'percent'
              ? '正向变化'
              : '非零数值') +
          ' ' +
          raw +
          ' 显示为 ' +
          display +
          '，请核对精度和取整方式'
      );
    if (at >= 0) {
      const before = text.slice(Math.max(0, at - 10), at);
      if ((raw < 0 && /增加|提高|提升|上升/.test(before)) || (raw > 0 && /降低|减少|下降/.test(before)))
        warn(label + '增减措辞与数值方向可能相反，请核对正负号');
      if (['attribute', 'economy'].includes(v.timing) && /最终|实际生效/.test(text))
        warn(label + '请确认基础值能否表示最终效果');
      if (v.once && /永久|始终/.test(text)) warn(label + '一次性效果被描述为永久');
    }
  }
  function checkBranches(entries, fallback, name, warn) {
    const groups = new Map();
    for (const [b, a] of entries) {
      if (!groups.has(a.id)) groups.set(a.id, []);
      groups.get(a.id).push(b);
    }
    for (const rows of groups.values()) {
      const points = rows
        .flatMap((b) => (b.equals ? [b.equals] : [b.min, b.max].filter(Number.isFinite)))
        .sort((a, b) => a - b);
      const examples = points.flatMap((n, i) =>
        typeof n === 'number' && i ? [n, (n + points[i - 1]) / 2] : [n]
      );
      if (examples.some((n) => rows.filter((b) => fits(b, n)).length > 1))
        warn('分支条件可能重叠 · ' + name + ' 请核对优先级');
      if (!fallback && examples.some((n) => !rows.some((b) => fits(b, n))))
        warn('分支区间有缺口 · ' + name + ' 请核对边界');
    }
  }
  Object.assign(G, { tokens, renderCopy });
})();
