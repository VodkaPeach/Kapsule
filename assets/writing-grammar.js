'use strict';
(() => {
  const G = window.GW,
    { valid, check } = G;
  const grammars = {
    '': '无',
    plural: '数量形式',
    gender: '性别',
    address: '称谓',
    polite: '敬语',
    select: '自定义条件'
  };
  const localizedFormats = {
    '': '沿用变量',
    date: '日期',
    time: '时刻',
    datetime: '日期和时间',
    currency: '货币',
    unit: '本地化单位'
  };
  const pluralRules = new Map();
  function rules(lang) {
    if (!pluralRules.has(lang)) pluralRules.set(lang, new Intl.PluralRules(lang));
    return pluralRules.get(lang);
  }
  function keys(kind, lang, choices = []) {
    if (kind === 'plural') return rules(lang).resolvedOptions().pluralCategories;
    if (choices.length) return G.strings([...choices, 'other']);
    if (kind === 'gender') return ['male', 'female', 'other'];
    if (kind === 'polite') return ['formal', 'other'];
    return ['other'];
  }
  const defs = {
    id: '',
    entryId: '',
    variableId: '',
    lang: '',
    alias: '',
    grammar: '',
    choices: [],
    format: '',
    unit: '',
    currency: ''
  };
  function parseForm(raw) {
    const a = G.recordFields(raw, defs);
    check(
      valid(a.lang) &&
        valid(a.variableId) &&
        (!a.alias || (G.nameOK(a.alias) && !a.alias.includes('|'))) &&
        Object.hasOwn(grammars, a.grammar) &&
        Object.hasOwn(localizedFormats, a.format),
      '语法或变量标签无效'
    );
    check(
      a.choices.every((v) => valid(v) && !/[:|{}]/u.test(v)) && new Set(a.choices).size === a.choices.length,
      '分支名称重复或无效'
    );
    check(!/[{}]/.test(a.unit), '单位不能包含变量');
    if (a.format === 'currency') check(/^[A-Z]{3}$/.test(a.currency), '请使用三个字母的货币代码');
    if (a.format === 'unit') check(valid(a.unit), '请输入本地化单位');
    if (a.grammar === 'select') check(a.choices.length, '请指定自定义分支');
    try {
      keys(a.grammar, a.lang, a.choices);
      Intl.getCanonicalLocales(a.lang);
    } catch {
      throw Error('请检查语言和地区代码');
    }
    return a;
  }
  const languageForm = G.material('languageForms', '语言表达', {
    normalize: parseForm,
    copy: null,
    known(a, idx) {
      const other = G.related(idx, 'languageForms', a.entryId).filter(
        (v) => v.lang === a.lang && a.id !== v.id
      );
      if (other.some((v) => v.variableId === a.variableId || (a.alias && v.alias === a.alias)))
        return '同一语言的变量或标签重复';
      if (G.related(idx, 'variables', a.entryId).some((v) => v.id !== a.variableId && v.name === a.alias))
        return '标签与其他变量重复';
      const v = idx.variables.get(a.variableId);
      if (!v || v.entryId !== a.entryId) return '未找到对应的文案变量';
      if ((a.grammar === 'plural' || a.format) && !G.numeric.includes(v.type))
        return '数量、货币或时间格式需要数值变量';
      return '';
    }
  });
  function forms(idx, r) {
    return G.related(idx, 'languageForms', r.entryId).filter((a) => a.lang === r.lang);
  }
  function localizedVariables(idx, r) {
    const labels = new Map(forms(idx, r).map((a) => [a.variableId, a]));
    const variables = new Map();
    for (const v of G.related(idx, 'variables', r.entryId)) {
      const a = labels.get(v.id);
      const local = a
        ? {
            ...v,
            locale: {
              alias: a.alias,
              format: a.format,
              currency: a.currency,
              unit: a.unit,
              grammar: a.grammar,
              choices: a.choices
            }
          }
        : v;
      variables.set(v.name, local);
    }
    return variables;
  }
  function tokenMap(idx, r) {
    const map = new Map();
    for (const v of localizedVariables(idx, r).values()) {
      map.set(v.name, v);
      if (v.locale?.alias) map.set(v.locale.alias, v);
    }
    return map;
  }
  function localizedFormat(raw, v, other, lang) {
    const a = v.locale;
    if (!a?.format) return G.formatValue(raw, v, other, lang);
    const value = raw * (v.factor || 1);
    const normalized = { displayed: raw };
    if (a.format === 'unit') return G.formatValue(raw, { ...v, unit: a.unit }, other, lang);
    if (a.format === 'currency')
      return {
        ...normalized,
        text: new Intl.NumberFormat(lang, { style: 'currency', currency: a.currency }).format(value)
      };
    const date = a.format !== 'time',
      time = a.format !== 'date';
    return {
      ...normalized,
      text: new Intl.DateTimeFormat(lang, {
        timeZone: 'UTC',
        ...(date ? { dateStyle: 'medium' } : {}),
        ...(time ? { timeStyle: 'short' } : {})
      }).format(new Date(value * 1000))
    };
  }
  // Forms use literal branches. Data from a player or the engine never becomes syntax.
  function inflect(v, label, resolve, lang) {
    const [name, kind, ...options] = label.split('|');
    const value = resolve(v.name);
    if (!kind && name === label) {
      check(value.type !== 'state', '状态变量仅可用于选择条件文案或语法分支');
      return value.display;
    }
    check(
      kind && Object.hasOwn(grammars, kind) && (!v.locale?.grammar || v.locale.grammar === kind),
      '语法分支类型不匹配'
    );
    const branches = new Map();
    for (const pair of options) {
      const i = pair.indexOf(':'),
        key = pair.slice(0, i).trim();
      check(i > 0 && key && pair.slice(i + 1).length, '分支请用「名称:文字」');
      check(!branches.has(key), '语法分支重复 · ' + key);
      branches.set(key, pair.slice(i + 1));
    }
    const missing = keys(kind, lang, v.locale?.choices).filter((k) => !branches.has(k));
    check(!missing.length, '缺少语法分支 · ' + missing.join('、'));
    if (kind === 'plural') check(G.numeric.includes(v.type), '数量形式需要数值');
    const key =
      kind === 'plural' && value.raw != null
        ? rules(lang).select(value.displayed ?? value.raw)
        : String(value.raw);
    return branches.get(key) ?? branches.get('other');
  }
  function slots(idx, r) {
    const map = tokenMap(idx, r),
      plain = new Map(),
      forms = new Map();
    for (const t of G.tokens(r.text)) {
      if (!t.name) continue;
      const [key, kind] = t.name.split('|');
      const v = map.get(key);
      if (v) (kind ? forms : plain).set(v.id, v);
      else if (['按键', '时长'].includes(key)) plain.set(key, { name: key });
    }
    return { plain, forms };
  }
  function transferTokens(idx, r, target) {
    const source = tokenMap(idx, r);
    const dest = localizedVariables(idx, { ...target, lang: r.lang });
    return G.tokens(r.text)
      .map((t) => {
        if (!t.name) return t.invalid || t.literal.replaceAll('{', '{{').replaceAll('}', '}}');
        const [key, ...rest] = t.name.split('|');
        const v = source.get(key),
          local = dest.get(v?.name);
        return '{' + [local?.locale?.alias || local?.name || key, ...rest].join('|') + '}';
      })
      .join('');
  }
  function localeVariableConflict(v, idx) {
    for (const row of G.related(idx, 'languageForms', v.entryId)) {
      if (row.variableId !== v.id && row.alias === v.name) return '与其他语言的变量标签重复';
      if (row.variableId === v.id && (row.grammar === 'plural' || row.format) && !G.numeric.includes(v.type))
        return '请先移除对应语言的数量或数字格式';
    }
    return '';
  }
  G.features.push({
    remove(t, collection, id) {
      if (collection !== 'variables') return;
      const v = t.idx.variables.get(id);
      if (!v) return;
      for (const row of G.related(t.idx, 'languageForms', v.entryId))
        if (row.variableId === id) t.remove('languageForms', row.id);
    },
    issues(p, r, idx, out) {
      const state = G.translationState(p, r, idx),
        list = forms(idx, r);
      if (!state?.source && !list.length) return;
      const used = slots(idx, r);
      const add = (message) => out.push({ level: 'block', topic: 'variables', message });
      if (state?.source) {
        const from = slots(idx, state.source);
        for (const [id, v] of from.plain) if (!used.plain.has(id)) add('译文缺少原文变量 · ' + v.name);
        for (const [id, v] of from.forms)
          if (!used.forms.has(id) && !used.plain.has(id)) add('译文缺少原文语法变量 · ' + v.name);
      }
      for (const a of list)
        if (a.grammar && used.plain.has(a.variableId) && !used.forms.has(a.variableId))
          add('缺少语法分支 · ' + (a.alias || idx.variables.get(a.variableId).name));
    },
    task(p, request, packet) {
      const idx = G.index(p.writing);
      for (const t of packet.targets) {
        for (const v of t.variables || []) {
          const local = localizedVariables(idx, t).get(v.name)?.locale;
          if (!local) continue;
          if (local.alias) v.label = local.alias;
          if (local.grammar) {
            v.grammar = local.grammar;
            v.branches = keys(local.grammar, t.lang, local.choices);
          }
        }
      }
      if (packet.targets.some((t) => t.variables?.some((v) => v.grammar)))
        packet.rules.push(
          '有语法分支的变量用 {标签|类型|分支:文字|other:文字}，保留各必需分支和原文中直接显示的变量。'
        );
    },
    fork(t, src, dest) {
      for (const a of G.related(t.idx, 'languageForms', src)) {
        const old = t.idx.variables.get(a.variableId);
        const copy = G.related(t.idx, 'variables', dest).find((x) => x.name === old?.name);
        if (copy) languageForm(t, { ...a, id: G.id('form'), entryId: dest, variableId: copy.id });
      }
    }
  });
  function textFlow(node, l, lang) {
    if (l.dir) node.dir = l.dir;
    node.style.lineBreak = /^(zh|ja|ko)\b/.test(lang) ? 'strict' : 'auto';
    node.style.unicodeBidi = 'isolate';
  }
  Object.assign(G, {
    localeVariableConflict,
    grammars,
    grammarKeys: keys,
    localizedFormats,
    languageForm,
    localizedVariables,
    tokenMap,
    transferTokens,
    localizedFormat,
    inflect,
    textFlow
  });
})();
