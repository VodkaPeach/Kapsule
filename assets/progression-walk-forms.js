'use strict';
(() => {
  const P = window.PG,
    { btn, ib, heading, note, row, select, input, numeric, check, pairs, form, dialog, bind, esc } = P.ui;
  const opts = (o, keys) => keys.map((k) => [k, o[k]]);
  const none = (list, label = '不指定') => [['', label], ...list];
  const required = (k, label, list, v) =>
    select(k, label, list, v || '', '', 'required') +
    (list.length ? '' : note('还没有可选的' + label + '。', 'pg-warning'));
  const flag = (k, label, value) =>
    select(
      k,
      label,
      [
        ['yes', '是'],
        ['no', '否']
      ],
      value === false ? 'no' : 'yes'
    );
  const retain = (label, v, base = '随取得来源') =>
    select('retention', label, [['', base], ...Object.entries(P.retention).slice(1)], v || '');
  const numberKeys = ['amount', 'fee'];
  function read(f) {
    const data = new FormData(f),
      r = Object.fromEntries(data);
    for (const k of numberKeys) if (k in r) r[k] = Number(r[k]);
    for (const k of ['name', 'key', 'notes']) if (k in r) r[k] = r[k].trim();
    if ('truth' in r) {
      r.value = r.truth === 'yes';
      delete r.truth;
    }
    for (const k of ['members', 'keepIds']) if (f.querySelector('[name=' + k + ']')) r[k] = data.getAll(k);
    return r;
  }
  function dynamic(title, top, render, watch, accept, label = '保存') {
    const f = form(
      title,
      top + '<div class="pg-sim-fields"></div>',
      () => {
        try {
          return accept(read(f), f);
        } catch (err) {
          return err.message;
        }
      },
      label
    );
    const box = f.querySelector('.pg-sim-fields');
    function refresh() {
      const v = read(f);
      box.innerHTML = render(v);
    }
    f.addEventListener('change', (ev) => {
      if (watch.includes(ev.target.name)) refresh();
    });
    refresh();
    return f;
  }
  function choices(a, kind) {
    return [...a[kind].values()].map((r) => {
      let label = a.caption(kind, r.id);
      if (kind === 'growthItems') label = a.caption('growthGraphs', r.graphId) + ' / ' + r.name;
      if (kind === 'growthPaths')
        label = a.caption('growthItems', r.itemId) + ' / ' + r.name + (r.at ? ' · ' + r.at + ' 级' : '');
      if (kind === 'growthEffects')
        label =
          a.caption('growthItems', r.itemId) +
          ' / ' +
          P.effects[r.kind] +
          ' · ' +
          (a.caption('items', r.capsuleId) || r.key || r.pending?.name || r.notes || '效果');
      return [r.id, label];
    });
  }
  const outcomes = (a) => [...Object.entries(P.outcomes), ...pairs(a.d.growthOutcomes)];
  const members = (a, kind) => a.d.growthSubjects.filter((r) => !kind || r.kind === kind);
  const guards = (a) => choices(a, 'growthPaths').filter(([id]) => !a.growthPaths.get(id).at);
  const pathChoices = (a) =>
    choices(a, 'growthPaths').filter(([id]) => a.growthPaths.get(id).purpose !== 'active');
  function target(a, k, v) {
    const ref = P.walkTarget(k, v);
    if (!ref) return '';
    const [field, kind] = ref;
    let list = choices(a, kind);
    if (kind === 'growthPaths') list = pathChoices(a);
    if (kind === 'growthSubjects' && ['actor', 'object'].includes(v.scope)) list = pairs(members(a, v.scope));
    const name = kind === 'items' ? '胶囊' : P.labels[kind];
    return required(field, name, list, v[field]);
  }
  const money = [
    'balance',
    'holding',
    'attribute',
    'counter',
    'number',
    'playerLevel',
    'experience',
    'grantItem',
    'rank',
    'xp'
  ];
  const boolean = [...P.booleans, 'ability'];
  function stepFields(a, r, config, data = {}) {
    const { seed = false, quick = false } = config,
      k = seed ? 'growthSeeds' : 'growthSteps',
      kind = data.kind || r.kind;
    const v = r.kind === kind ? { ...r, ...data } : { amount: 1, ...data };
    let html = '';
    if (seed) {
      const stages = [
        ['base', '局外起点'],
        ['run', '开局后设置']
      ];
      if (['balance', 'holding', 'ability'].includes(kind)) stages.push(['carry', '出发带入']);
      html += select('scope', '设置时机', stages, v.scope || 'base');
    }
    if (kind === 'respec') {
      v.scope = v.scope || 'level';
      html += select('scope', '退回范围', Object.entries(P.scopes), v.scope);
    }
    html += target(a, k, v);
    if (seed && ['grantItem', 'rank', 'xp'].includes(kind)) {
      const targetId = v.targetId || a.d[kind === 'grantItem' ? 'growthItems' : 'growthTracks'][0]?.id;
      const n = a.growthItems.get(targetId);
      const owner = kind === 'grantItem' && n ? P.config(a, n).owner : a.growthTracks.get(targetId)?.owner;
      if (owner && owner !== 'global')
        html += select(
          'subjectId',
          '进度归属',
          none(pairs(members(a, owner)), '起点当前' + (owner === 'actor' ? '角色' : '装备')),
          v.subjectId || ''
        );
    }
    if (Object.hasOwn(P.keys, kind) || kind === 'event') {
      const keys = [
        ...new Set(a.d.growthConditions.filter((c) => c.kind === kind && c.key).map((c) => c.key))
      ];
      const list = 'pg-key-' + P.id();
      html +=
        input(
          'key',
          kind === 'manual' ? '判断内容' : kind === 'event' ? '事件名称' : P.keys[kind] + '名称',
          v.key || keys[0] || '',
          'text',
          '',
          'required list="' + list + '"'
        ) +
        '<datalist id="' +
        list +
        '">' +
        keys.map((s) => '<option value="' + esc(s) + '"></option>').join('') +
        '</datalist>';
    }
    if (boolean.includes(kind))
      html += flag('truth', kind === 'quest' ? '已完成' : kind === 'ability' ? '已携带' : '满足', v.value);
    if (kind === 'enum') html += input('value', '枚举值', v.value || '', 'text', '', 'required');
    if (money.includes(kind) || ['gainXp', 'advance', 'discount'].includes(kind)) {
      const action =
        !seed && money.includes(kind)
          ? select(
              'operation',
              '操作',
              [
                ['set', '设为'],
                ['add', '增加'],
                ['sub', '减少']
              ],
              v.operation || 'set'
            )
          : '';
      html += row(
        action,
        numeric(
          'amount',
          {
            discount: '折后实付（%）',
            gainXp: '增加经验',
            advance: '提升等级',
            xp: '累计经验',
            rank: '等级',
            grantItem: '成长项等级'
          }[kind] || '数值',
          v.amount ?? 1,
          ['attribute', 'number'].includes(kind) ? '' : 0,
          kind === 'discount' ? 100 : '',
          ['playerLevel', 'grantItem', 'rank', 'advance'].includes(kind)
        )
      );
    }
    if (kind === 'start' && !quick)
      html +=
        select('profileId', '出发配置', none(pairs(a.d.growthProfiles), '沿用起点'), v.profileId || '') +
        note('配置中未指定带入时，携带全部资源、装备与能力。');
    if (kind === 'end') html += required('outcome', '结局', outcomes(a), v.outcome);
    if (kind === 'swap') html += required('pathId', '新路线', pathChoices(a), v.pathId);
    if (['respec', 'swap'].includes(kind))
      html += select(
        'ruleId',
        '洗点规则',
        none(pairs(a.d.growthRespecs), '免费 · 有依赖时阻止 · 全额退还'),
        v.ruleId || ''
      );
    if (
      !seed &&
      ['balance', 'holding', 'gainXp', 'advance', 'grantItem', ...Object.keys(P.keys)].includes(kind)
    )
      html += retain('本局新增内容', v.retention, '沿用保留规则');
    if (kind === 'event') html += note('指定一次局内事件，累计次数增加 1。');
    if (kind === 'grantItem')
      html += note(seed ? '按已有进度起步，不补发历史奖励。' : '直接授予会跳过前置和支付，记录为手动干预。');
    return html;
  }
  function stepForm(a, config, accept) {
    const { seed = false, values: r = {}, kinds, title, label } = config;
    const list = kinds ? opts(P.operations, kinds) : Object.entries(seed ? P.openings : P.operations);
    const top = select('kind', seed ? '起点内容' : '操作内容', list, r.kind || list[0][0]);
    const f = dynamic(
      title || (seed ? '编辑起点内容' : '编辑走查步骤'),
      top,
      (data) => stepFields(a, r, config, data),
      ['kind', 'scope', ...(seed ? ['targetId'] : [])],
      (v) => {
        P.checkAction(a, v, seed);
        return accept(v);
      },
      label
    );
    return f;
  }
  Object.assign(P.ui, {
    walkRead: read,
    walkDynamic: dynamic,
    walkChoices: choices,
    walkRequired: required,
    walkNone: none,
    walkRetention: retain,
    walkMembers: members,
    walkGuards: guards,
    walkPaths: pathChoices,
    walkOutcomes: outcomes,
    walkTarget: target,
    stepForm
  });
  P.modules.push((e) => {
    const base = e.ruleFields,
      mount = e.mountRule,
      parse = e.readRule;
    e.ruleFields = (k, kind, r) => {
      const html = base(k, kind, r);
      if (k !== 'growthEffects') return html;
      const policy = r?.policy || (e.item && P.config(e.a, e.item).upgrade === 'repeat' ? 'each' : 'first');
      return (
        html +
        (r?.pendingGate ? note('再次领取条件待解析 · ' + r.pendingGate.name, 'pg-warning') : '') +
        '<div class="pg-sim-fields" data-awards>' +
        select('policy', '领取时机', Object.entries(P.policies), policy) +
        select(
          'requirePathId',
          '再次领取须满足的前置',
          none(guards(e.a), '请选择条件来源'),
          r?.requirePathId || ''
        ) +
        retain('本局新增奖励', r?.retention) +
        '</div>'
      );
    };
    e.mountRule = (f, k, kind) => {
      mount(f, k, kind);
      if (k !== 'growthEffects') return;
      const { duration, policy, requirePathId } = f.elements;
      const change = () => {
        const live = duration.value === 'while';
        f.querySelector('[data-awards]').hidden = live;
        requirePathId.closest('label').hidden = policy.value !== 'condition';
        requirePathId.required = !live && policy.value === 'condition';
      };
      if (['raise', 'resource', 'advance', 'experience'].includes(kind)) {
        duration.querySelector('[value=while]').disabled = true;
        duration.value = 'once';
      }
      duration.addEventListener('change', change);
      policy.addEventListener('change', change);
      change();
    };
    e.readRule = (k, props, v, data, original) => {
      const error = parse(k, props, v, data, original);
      if (error || k !== 'growthEffects') return error;
      if (v.duration !== 'while') {
        props.policy = v.policy;
        props.retention = v.retention;
        if (v.policy === 'condition') {
          if (!v.requirePathId) return '请选择再次领取所需的前置条件';
          props.requirePathId = v.requirePathId;
        }
      }
    };
  });
})();
