'use strict';
(() => {
  const P = window.PG,
    {
      btn,
      ib,
      heading,
      note,
      row,
      select,
      input,
      numeric,
      check,
      pairs,
      form,
      dialog,
      bind,
      esc,
      stepForm,
      walkDynamic: dynamic,
      walkChoices: choices,
      walkRequired: required,
      walkNone: none,
      walkMembers: members,
      walkGuards: guards,
      walkOutcomes: outcomes,
      walkTarget: target
    } = P.ui;
  const parent = {
    growthProfiles: 'growthSeeds',
    growthPlans: 'growthSteps',
    growthRespecs: 'growthRefunds'
  };
  const groups = [
    'growthProfiles',
    'growthPlans',
    'growthSubjects',
    'growthOutcomes',
    'growthSettlements',
    'growthRetentions',
    'growthRespecs',
    'growthResets',
    'growthRuns'
  ];
  const named = groups.filter((k) => !['growthRetentions', 'growthSettlements', 'growthRuns'].includes(k));
  const pick = (key, label, d, value) => select(key, label, Object.entries(d), value);
  const ratio = (r, label) =>
    ['ratio', 'fixed', 'convert'].includes(r.mode)
      ? numeric(
          'amount',
          r.mode === 'ratio' ? label + '比例（%）' : r.mode === 'convert' ? '每单位转换数量' : label + '数量',
          r.amount ?? 1,
          0,
          r.mode === 'ratio' ? 100 : ''
        )
      : '';
  const gate = (a, r) => required('requirePathId', '使用该途径的前置条件', guards(a), r.requirePathId);
  function optionsFor(a, k, r) {
    const effectOptions = choices(a, 'growthEffects').filter(([id]) => !a.growthEffects.get(id).pending);
    const resources = effectOptions.filter(([id]) => a.growthEffects.get(id).kind === 'resource');
    const chips = (items, key, selected = []) =>
      '<div class="pg-picks">' +
      items.map(([id, label]) => check(key, label, selected.includes(id), id)).join('') +
      '</div>';
    if (k === 'growthSubjects')
      return (
        pick('kind', '对象类型', { actor: '角色', object: '装备' }, r.kind) +
        select('capsuleId', '关联胶囊', none(choices(a, 'items'), '不关联'), r.capsuleId)
      );
    if (k === 'growthProfiles')
      return (
        row(
          select('actorId', '当前角色', none(pairs(members(a, 'actor')), '默认角色'), r.actorId),
          select('objectId', '当前装备', none(pairs(members(a, 'object')), '默认装备'), r.objectId)
        ) +
        check('startRun', '从局内开始', !!r.startRun) +
        (a.d.growthSubjects.length
          ? heading('参与本局的成员') +
            note('未勾选时，所有角色和装备都可带入。') +
            chips(pairs(a.d.growthSubjects), 'members', r.members)
          : '')
      );
    if (k === 'growthPlans')
      return select('profileId', '走查起点', none(pairs(a.d.growthProfiles), '从零开始'), r.profileId);
    if (k === 'growthRetentions')
      return (
        pick('kind', '对象', { balance: '资源', holding: '装备', ability: '能力' }, r.kind) +
        target(a, k, r) +
        select('retention', '本局新增内容', Object.entries(P.retention).slice(1), r.retention)
      );
    if (k === 'growthSettlements')
      return (
        row(
          required('outcome', '结局', outcomes(a), r.outcome),
          pick('source', '来源', P.sources, r.source)
        ) +
        pick('target', '适用范围', P.settlementTargets, r.target) +
        target(a, k, r) +
        pick('mode', r.source === 'spent' ? '返还方式' : '结算方式', P.settlementModes, r.mode) +
        ratio(r, r.source === 'spent' ? '返还' : '保留') +
        (['effect', 'convert'].includes(r.mode)
          ? required(
              'effectId',
              r.mode === 'convert' ? '目标资源取自' : '执行成长效果',
              r.mode === 'convert' ? resources : effectOptions,
              r.effectId
            )
          : '') +
        note('具体效果优先，其次为指定对象、所属成长图和通用规则。')
      );
    if (k === 'growthRespecs' || k === 'growthRefunds')
      return (
        (k === 'growthRespecs'
          ? pick('gate', '洗点条件', P.gates, r.gate) +
            (r.gate === 'fee'
              ? row(target(a, k, r), numeric('fee', '额外费用', r.fee, 0))
              : r.gate === 'require'
                ? gate(a, r)
                : '') +
            pick('depend', '后续依赖', P.depend, r.depend)
          : target(a, k, r)) +
        pick('refund', '退款方式', P.refunds, r.refund) +
        ratio({ ...r, mode: r.refund }, '退款') +
        note('每笔退款以当时实付为上限，免费授予无退款。')
      );
    if (k === 'growthResets')
      return (
        pick('scope', '重置范围', P.scopes, r.scope) +
        target(a, k, r) +
        select('requirePathId', '触发条件', none(guards(a), '随时可用'), r.requirePathId || '') +
        select('effectId', '重置奖励', none(effectOptions, '无额外奖励'), r.effectId || '') +
        select('convertId', '将退回等级转换为资源', none(resources, '不转换'), r.convertId || '') +
        (r.convertId ? numeric('amount', '每级转换数量', r.amount ?? 1, 0) : '') +
        heading('保留清单') +
        chips(choices(a, 'growthItems'), 'keepIds', r.keepIds)
      );
    return '';
  }
  function title(a, k, r) {
    if (r.pending) return '待解析 · ' + r.pending.name;
    if (k === 'growthRetentions') return a.caption('items', r.capsuleId) + ' · ' + P.retention[r.retention];
    if (k === 'growthSettlements') {
      const t = P.walkTarget(k, r);
      return [
        a.outcome(r.outcome),
        P.sources[r.source],
        t ? a.caption(t[1], r[t[0]]) : '全部',
        P.settlementModes[r.mode] +
          (['fixed', 'ratio'].includes(r.mode) ? ' ' + r.amount + (r.mode === 'ratio' ? '%' : '') : '')
      ].join(' · ');
    }
    if (k === 'growthRefunds')
      return [
        a.caption('items', r.capsuleId),
        P.refunds[r.refund],
        ...(['fixed', 'ratio'].includes(r.refund) ? [r.amount + (r.refund === 'ratio' ? '%' : '')] : [])
      ].join(' · ');
    if (k === 'growthSeeds')
      return (
        { base: '局外', carry: '带入', run: '局内' }[r.scope] +
        ' · ' +
        (r.subjectId ? a.subjectName(r.subjectId) + ' · ' : '') +
        P.walkTitle(a, r)
      );
    if (k === 'growthSteps') return P.walkTitle(a, r);
    return r.name;
  }
  function edit(e, k, original, ownerId, done) {
    const a = e.a.root || e.a,
      r = original || P.create(k),
      parentField = P.owners[k]?.[0];
    const save = (values) => {
      const next = P.create(k, { id: r.id, ...values });
      if (parentField) next[parentField] = ownerId;
      if (k === 'growthProfiles') next.startRun = !!values.startRun;
      if (original?.notes) next.notes = original.notes;
      const error = e.saveDefinition(k, next);
      if (error) return error;
      done?.(next);
    };
    if (k === 'growthSeeds' || k === 'growthSteps')
      return stepForm(a, { seed: k === 'growthSeeds', values: r }, save);
    const top = named.includes(k)
      ? input('name', '名称', r.name || '', 'text', '', 'required autofocus')
      : '';
    const parts = (values) => optionsFor(a, k, { ...r, ...values });
    return dynamic(
      (original ? '编辑' : '新增') + P.labels[k],
      top,
      parts,
      ['gate', 'refund', 'scope', 'target', 'source', 'mode', 'convertId'],
      save
    );
  }
  P.modules.push((e) => {
    function manage(first = 'growthProfiles', onClose, initialId = '') {
      let k = first,
        index = initialId;
      const d = dialog('走查设计', '', 'pg-sim-manager'),
        root = d.querySelector('.pg-content');
      d.addEventListener('close', () => onClose?.());
      function draw() {
        const a = e.a.root || e.a,
          list = e.d[k],
          sub = parent[k];
        if (!a[k].has(index)) index = list[0]?.id || '';
        const active = a[k].get(index),
          rows = sub && active ? e.d[sub].filter((v) => v[P.owners[sub][0]] === index) : [];
        const tab = select(
          'walkCategory',
          '管理内容',
          groups.map((key) => [key, P.labels[key] + '（' + e.d[key].length + '）']),
          k
        );
        const bar = row(
          tab,
          k === 'growthRuns' ? '' : btn('new', '新增' + P.labels[k], 'add', '', 'pg-primary')
        );
        const variant = (r) =>
          k === 'growthRuns'
            ? r.log.length + ' 步 · ' + new Date(r.created).toLocaleDateString()
            : k === 'growthSubjects'
              ? P.holders[r.kind]
              : sub
                ? e.d[sub].filter((v) => v[P.owners[sub][0]] === r.id).length + ' 项'
                : '';
        const controls = (r) =>
          row(
            k === 'growthRuns' ? btn('read', '查看记录', 'list', r.id) : ib('edit', '编辑', 'sliders', r.id),
            k === 'growthRuns' ? '' : ib('copy', '复制', 'copy', r.id),
            ib('remove', '移除', 'remove', r.id, 'pg-danger')
          );
        const detail =
          sub && active
            ? '<section class="pg-section">' +
              heading(active.name, btn('add', '添加' + P.labels[sub], 'add')) +
              (rows.length
                ? rows
                    .map(
                      (r, i) =>
                        '<div class="pg-sim-row">' +
                        btn('child', i + 1 + ' · ' + title(a, sub, r), '', r.id, 'pg-wide pg-flat') +
                        row(
                          i ? ib('up', '上移', 'up', r.id) : '',
                          i !== rows.length - 1 ? ib('down', '下移', 'down', r.id) : '',
                          ib('drop', '移除' + P.labels[sub], 'remove', r.id, 'pg-danger')
                        ) +
                        '</div>'
                    )
                    .join('')
                : note(
                    {
                      growthSeeds: '添加装备、余额、经验或已取得的成长项。',
                      growthSteps: '按计划顺序添加操作。执行方案时会在付款和选择前暂停。',
                      growthRefunds: '未单独指定的资源按洗点规则退款。'
                    }[sub]
                  )) +
              '</section>'
            : '';
        root.innerHTML =
          bar +
          (list.length
            ? '<div class="pg-sim-list">' +
              list
                .map(
                  (r) =>
                    '<div class="pg-sim-row">' +
                    btn(
                      'pick',
                      title(a, k, r),
                      '',
                      r.id,
                      'pg-wide pg-flat',
                      '',
                      sub ? 'aria-pressed="' + (r.id === index) + '"' : ''
                    ) +
                    '<span class="pg-note">' +
                    esc(variant(r)) +
                    '</span>' +
                    controls(r) +
                    '</div>'
                )
                .join('') +
              '</div>'
            : note(
                k === 'growthRuns'
                  ? '在走查中保存记录后，可从这里查看当时的结果。'
                  : '还没有' + P.labels[k] + '。'
              )) +
          detail;
      }
      function after(value) {
        if (value) index = value.id;
        draw();
      }
      function remove(key, id) {
        const r = e.a[key].get(id),
          f = e.removeDefinition(key, r);
        if (f?.closest('dialog')) f.closest('dialog').addEventListener('close', () => draw());
      }
      function move(id, by) {
        const sub = parent[k];
        const error = e.revise((d) => {
          const list = d[sub],
            rows = list.filter((r) => r[P.owners[sub][0]] === index);
          const i = rows.findIndex((r) => r.id === id),
            j = i + by;
          if (!rows[j]) return '顺序未变化';
          const l = list.indexOf(rows[i]),
            r = list.indexOf(rows[j]);
          [list[l], list[r]] = [list[r], list[l]];
        }, false);
        if (error) e.toast(error);
        else draw();
      }
      function clone(id) {
        const r = structuredClone(e.a[k].get(id));
        r.id = P.id();
        if (r.name) r.name += ' 副本';
        if (!r.name) return edit(e, k, r, '', after);
        const error = e.revise((d) => {
          d[k].push(r);
          const sub = parent[k];
          if (sub) {
            const field = P.owners[sub][0];
            for (const t of d[sub].filter((t) => t[field] === id))
              d[sub].push({ ...structuredClone(t), id: P.id(), [field]: r.id });
          }
        }, false);
        if (error) e.toast(error);
        else after(r);
      }
      bind(
        root,
        {
          pick: (id) => {
            if (parent[k]) {
              index = id;
              draw();
            } else if (k === 'growthRuns') e.showWalkRecord(id);
            else edit(e, k, e.a[k].get(id), '', after);
          },
          new: () => edit(e, k, null, '', after),
          edit: (id) => edit(e, k, e.a[k].get(id), '', after),
          copy: clone,
          remove: (id) => remove(k, id),
          read: (id) => e.showWalkRecord(id),
          add: () => edit(e, parent[k], null, index, () => draw()),
          child: (id) => edit(e, parent[k], e.a[parent[k]].get(id), index, () => draw()),
          drop: (id) => remove(parent[k], id),
          up: (id) => move(id, -1),
          down: (id) => move(id, 1)
        },
        {
          walkCategory: (value) => {
            k = value;
            index = '';
            draw();
          }
        }
      );
      draw();
      return d;
    }
    e.manageWalk = manage;
    e.actions.walkDesign = (k) => manage(k || undefined);
  });
})();
