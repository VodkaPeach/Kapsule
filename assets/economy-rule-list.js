'use strict';
(() => {
  const E = window.EC,
    U = E.ui,
    B = E.labUI,
    F = E.forms,
    { esc } = K;
  const { button, select, toolrow, line, field, note, choose, raw } = B;
  const phase = (v, r) =>
    [
      r.when && r.when !== 'always' ? E.when[r.when] : '',
      r.condition ? v.sc.readable(r.condition) : '',
      r.event ? '每局一次 · ' + r.event : ''
    ]
      .filter(Boolean)
      .join(' · ');
  const timing = (v, r) =>
    [
      r.trigger && r.trigger !== 'ordered' ? E.triggers[r.trigger] : '',
      r.listen,
      r.period !== undefined ? '每 ' + v.sc.readable(r.period) + ' 秒' : '',
      r.duration !== undefined ? v.sc.readable(r.duration) + ' 秒' : '',
      r.cycles !== undefined ? '重复 ' + r.cycles + ' 次' : '',
      r.parallel ? '并行 · ' + r.parallel : '',
      r.finish ? '执行完结束' : ''
    ]
      .filter(Boolean)
      .join(' · ');
  function effect(v, r) {
    const values = [];
    for (const f of ['recipeId', 'offerId', 'storeId', 'dropId', 'endingId', 'childId', 'sourceRuleId']) {
      if (r[f]) values.push(v.sc.m[E.schema.ecRules.refs[f]].get(r[f])?.name);
    }
    if (r.kind === 'assign')
      values.push(v.sc.m.ecDefinitions.get(r.variableId)?.name + ' ← ' + v.sc.readable(r.amount));
    if (r.kind === 'checkpoint') values.push(r.stageName, r.signal);
    if (r.times !== undefined) values.push('× ' + v.sc.readable(r.times));
    for (const [legs, side] of [
      [r.inputs, '−'],
      [r.outputs, '+']
    ])
      for (const a of legs || []) {
        const s = v.sc.m.ecStocks.get(a.stockId);
        if (!s) continue;
        values.push(
          s.name +
            ' ' +
            side +
            v.sc.readable(a.amount) +
            ' ' +
            v.sc.stockUnit(s) +
            (r.trigger === 'continuous' ? '/秒' : '')
        );
      }
    return values.filter(Boolean).join(' · ') || E.operations[r.kind];
  }
  function status(v, r) {
    const e = v.eventById.get(r.id);
    return r.draft
      ? '草稿'
      : r.enabled === false
        ? '停用'
        : !e?.index
          ? '未触发'
          : e.production && e.status === 'lost'
            ? '生产失败'
            : U.status[e.status];
  }
  function jump(v, id, caption, active) {
    const r = v.sc.m.ecRules.get(id);
    return r ? button('branch', caption + ' → ' + r.name, id, active ? 'ec-next used' : 'ec-next') : '';
  }
  U.order = (v) => {
    const rules = v.sc.rules;
    if (!rules.length) return U.empty(v);
    const rows = (ordered) =>
      rules
        .map((r, i) => {
          const inOrder = !r.trigger || r.trigger === 'ordered';
          if (inOrder !== ordered) return '';
          const e = v.eventById.get(r.id),
            branch = e?.branch;
          const gate = r.condition || r.passId || r.failId || r.kind === 'exit';
          const next =
            jump(v, r.passId, '成功', r.passId === branch) +
            jump(v, r.failId, '失败或跳过', r.failId === branch);
          const labels = [
            E.operations[r.kind],
            timing(v, r),
            phase(v, r),
            r.until ? '循环至 ' + v.sc.readable(r.until) : '',
            r.stopIf ? '结束于 ' + v.sc.readable(r.stopIf) : ''
          ]
            .filter(Boolean)
            .join(' · ');
          const body =
            '<span class="ec-index">' +
            (i + 1) +
            '</span><span class="ec-desc"><strong>' +
            esc(r.name) +
            '</strong><small>' +
            esc(labels) +
            '</small>' +
            (r.inputs?.length || r.outputs?.length
              ? '<small class="ec-rule-legs">' + esc(effect(v, r)) + '</small>'
              : '') +
            '</span>' +
            '<span class="' +
            (U.failed(e) ? 'ec-warn' : 'ec-note') +
            '">' +
            esc(status(v, r)) +
            (e?.index ? '<small>' + U.fmt(e.time) + ' 秒</small>' : '') +
            '</span>';
          return (
            '<div class="ec-process-node' +
            (r.parallel ? ' ec-parallel' : '') +
            (gate ? ' ec-gate' : '') +
            (r.finish ? ' ec-terminal' : '') +
            '" data-process="' +
            esc(r.id) +
            '">' +
            '<div class="ec-order-row">' +
            U.button('pick', '', {
              id: r.id,
              k: 'ecRules',
              pressed: U.selected(v, 'ecRules', r.id),
              html: body
            }) +
            U.tool('earlier', 'up', '提前执行 ' + r.name, { id: r.id, disabled: i === 0 }) +
            U.tool('later', 'down', '推后执行 ' + r.name, { id: r.id, disabled: i === rules.length - 1 }) +
            '</div>' +
            (next || r.childId
              ? '<div class="ec-next-row">' +
                next +
                (r.childId
                  ? B.nav('ecModels', r.childId, '展开 ' + v.sc.m.ecModels.get(r.childId).name)
                  : '') +
                '</div>'
              : '') +
            '</div>'
          );
        })
        .join('');
    const auto = rows(false);
    return (
      '<div class="ec-order"><div class="ec-head"><h3>执行流程</h3><span class="ec-fill"></span>' +
      button('go', '库存与经营', 'workshop') +
      U.button('new', '添加操作', { k: 'ecRules', icon: 'add' }) +
      '</div>' +
      '<div class="ec-process"><strong>开始</strong>' +
      rows(true) +
      '<strong>本次流程结束</strong></div>' +
      (auto ? '<section class="ec-event-flow"><h3>由时间、事件或手动触发</h3>' + auto + '</section>' : '') +
      '</div>'
    );
  };
  const empty = () => ({ q: '', kind: '', filter: '', selected: new Set(), page: 0, batch: false });
  const matching = (v, r, s) => {
    if (s.kind && s.kind !== r.kind) return false;
    const e = v.eventById.get(r.id);
    if (s.filter === 'issues' && !U.failed(e) && !r.draft) return false;
    if (s.filter === 'off' && r.enabled !== false) return false;
    if (s.filter === 'favorites' && !r.favorite) return false;
    if (s.filter === 'unused' && e.index) return false;
    return (
      !s.q ||
      [r.name, r.event, r.listen, E.operations[r.kind], phase(v, r), effect(v, r), ...(r.tags || [])]
        .join(' ')
        .toLocaleLowerCase()
        .includes(s.q.toLocaleLowerCase())
    );
  };
  const find = (v) => v.sc.rules.filter((r) => matching(v, r, v.ruleList));
  const chooseRow = (r, selected) =>
    '<label><input data-lab-field="rulePick" type="checkbox" value="' +
    esc(r.id) +
    '" aria-label="选择 ' +
    esc(r.name) +
    '" ' +
    (selected.has(r.id) ? 'checked' : '') +
    '></label>';
  function batch(s) {
    return (
      '<form class="ec-batch-rules" data-lab-form="ruleBatch">' +
      '<b>批量修改 ' +
      s.selected.size +
      ' 条规则</b>' +
      choose('enabled', '执行状态', [
        ['', '保持原状'],
        ['true', '启用'],
        ['false', '停用']
      ]) +
      choose('when', '执行阶段', F.blank(Object.entries(E.when), '保持原状')) +
      choose('onFailure', '失败后', F.blank(Object.entries(E.enums.onFailure), '保持原状')) +
      field('priority', '优先级', '', 'type="number" placeholder="保持原状"') +
      field('tag', '追加标签') +
      field('condition', '统一执行条件', '', 'placeholder="布尔公式"') +
      line(
        '<button type="submit" class="ec-btn ec-primary">应用到选中规则</button>' +
          button('rule-batch', '取消')
      ) +
      '</form>'
    );
  }
  function table(v) {
    const s = v.ruleList,
      rows = find(v),
      size = 80;
    const pages = Math.max(1, Math.ceil(rows.length / size));
    s.page = Math.max(0, Math.min(s.page, pages - 1));
    const slice = rows.slice(s.page * size, s.page * size + size);
    return (
      '<div class="ec-rule-count">' +
      button('rule-all', '全选结果') +
      button('rule-clear', '清除选择') +
      '<span>' +
      rows.length +
      ' 条 · 已选 ' +
      s.selected.size +
      '</span><span class="ec-fill"></span>' +
      button('rule-batch', '批量编辑', '', '', s.selected.size ? '' : 'disabled') +
      '</div>' +
      (s.batch && s.selected.size ? batch(s) : '') +
      '<div class="ec-rule-rows">' +
      slice
        .map((r) => {
          const e = v.eventById.get(r.id),
            issue = U.failed(e);
          return (
            '<div class="ec-rule-summary' +
            (s.selected.has(r.id) ? ' picked' : '') +
            '">' +
            chooseRow(r, s.selected) +
            U.button('pick', r.name, {
              k: 'ecRules',
              id: r.id,
              pressed: U.selected(v, 'ecRules', r.id),
              cls: 'ec-link',
              html:
                '<b>' +
                esc(r.name) +
                '</b><small>' +
                esc([(r.order ?? 0) + ' · ' + E.operations[r.kind], ...(r.tags || [])].join(' · ')) +
                '</small>'
            }) +
            '<div><span>' +
            esc(effect(v, r)) +
            '</span><small>' +
            esc([phase(v, r), timing(v, r)].filter(Boolean).join(' · ') || '按顺序') +
            '</small>' +
            (issue ? '<small class="ec-warn">' + esc(e.reason) + '</small>' : '') +
            '</div><span class="' +
            (issue ? 'ec-warn' : '') +
            '">' +
            esc(status(v, r)) +
            '</span>' +
            button(
              'rule-fav',
              r.favorite ? '★' : '☆',
              r.id,
              'ec-icon',
              'aria-label="' +
                esc((r.favorite ? '取消收藏 ' : '收藏 ') + r.name) +
                '" aria-pressed="' +
                !!r.favorite +
                '"'
            ) +
            '</div>'
          );
        })
        .join('') +
      (slice.length ? '' : note('没有符合条件的规则。')) +
      '</div>' +
      (pages > 1
        ? line(
            button('rule-page', '上一页', -1, '', s.page ? '' : 'disabled') +
              (s.page + 1) +
              ' / ' +
              pages +
              button('rule-page', '下一页', 1, '', s.page + 1 < pages ? '' : 'disabled')
          )
        : '')
    );
  }
  U.rules = (v) => {
    if (!v.ruleList || v.ruleList.modelId !== v.modelId) v.ruleList = { ...empty(), modelId: v.modelId };
    for (const id of v.ruleList.selected)
      if (v.sc.m.ecRules.get(id)?.modelId !== v.modelId) v.ruleList.selected.delete(id);
    const s = v.ruleList;
    return (
      '<section class="ec-rules">' +
      toolrow(
        B.input('ruleSearch', '搜索规则、库存或标签', s.q, 'type="search"') +
          select('ruleKind', '操作类型', F.blank(Object.entries(E.operations), '全部操作'), s.kind) +
          select(
            'ruleScope',
            '筛选规则',
            [
              ['', '全部规则'],
              ['issues', '有异常或草稿'],
              ['off', '已停用'],
              ['unused', '未触发'],
              ['favorites', '已收藏']
            ],
            s.filter
          ) +
          U.button('new', '添加规则', { k: 'ecRules', icon: 'add' })
      ) +
      '<div id="ec-rule-body">' +
      table(v) +
      '</div></section>'
    );
  };

  B.parts.push((L) => {
    const { v, content, actions, fields, forms, save, pick, discard, hooks } = L;
    const redraw = () => (content.querySelector('#ec-rule-body').innerHTML = table(v));
    const batchSave = (edit, message) => {
      if (!discard()) return;
      const ids = v.ruleList.selected;
      v.ruleList.batch = false;
      save(
        (s, d) => {
          for (const r of d.ecRules) if (r.modelId === v.modelId && ids.has(r.id)) edit(r);
        },
        v.sel,
        { message }
      );
    };
    hooks.push({
      reset() {
        v.ruleList = null;
      }
    });
    actions.branch = (id) => {
      pick('ecRules', id);
      content.querySelector('[data-process="' + CSS.escape(id) + '"]')?.scrollIntoView({ block: 'center' });
    };
    for (const [name, key] of [
      ['ruleSearch', 'q'],
      ['ruleKind', 'kind'],
      ['ruleScope', 'filter']
    ]) {
      fields[name] = (el) => {
        v.ruleList[key] = el.value;
        v.ruleList.page = 0;
        redraw();
      };
    }
    fields.rulePick = (el, ev) => {
      if (ev.type !== 'input') return;
      const s = v.ruleList.selected;
      if (el.checked) s.add(el.value);
      else s.delete(el.value);
      redraw();
      content
        .querySelector('[data-lab-field=rulePick][value="' + CSS.escape(el.value) + '"]')
        ?.focus({ preventScroll: true });
    };
    actions['rule-all'] = () => {
      for (const r of find(v)) v.ruleList.selected.add(r.id);
      redraw();
    };
    actions['rule-clear'] = () => {
      v.ruleList.selected.clear();
      v.ruleList.batch = false;
      redraw();
    };
    actions['rule-page'] = (delta) => {
      v.ruleList.page += +delta;
      redraw();
      content.scrollTop = 0;
    };
    actions['rule-batch'] = () => {
      v.ruleList.batch = !v.ruleList.batch;
      redraw();
    };
    actions['rule-fav'] = (id) => {
      if (!discard()) return;
      save(
        (s, d) => {
          const r = d.ecRules.find((a) => a.id === id);
          r.favorite = !r.favorite;
        },
        v.sel,
        { layout: true, silent: true }
      );
    };
    forms.ruleBatch = (f) => {
      E.check(
        [...f.values()].some((a) => String(a).trim()),
        '请选择要修改的内容'
      );
      const condition = raw(f, 'condition') ? v.sc.bind(raw(f, 'condition')) : undefined;
      batchSave(
        (r) => {
          if (raw(f, 'enabled')) r.enabled = raw(f, 'enabled') === 'true';
          if (raw(f, 'tag')) r.tags = [...new Set([...(r.tags || []), raw(f, 'tag')])];
          if (condition !== undefined) r.condition = condition;
          if (raw(f, 'priority')) r.priority = Number(f.get('priority'));
          for (const k of ['when', 'onFailure']) if (raw(f, k)) r[k] = raw(f, k);
        },
        '已修改 ' + v.ruleList.selected.size + ' 条规则，可一起撤销'
      );
    };
  });
})();
