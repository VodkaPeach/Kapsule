'use strict';
(() => {
  const E = window.EC,
    S = E.studyUI,
    B = E.labUI,
    U = E.experimentUI,
    { esc } = K;
  const { choose, submit, field, note, header, button, check, line, details, raw, pairs } = B;
  const actions = {
    read: '补充读取',
    write: '允许修改',
    add: '允许新增',
    remove: '允许删除',
    protect: '始终保护'
  };
  const labels = {
    ...S.titles,
    formula: '公式',
    name: '名称',
    unit: '单位',
    type: '类型',
    step: '步长',
    min: '下限公式',
    max: '上限公式',
    seed: '随机种子',
    lower: '下限',
    upper: '上限',
    enabled: '启用',
    condition: '执行条件',
    quantity: '数量',
    weight: '权重',
    runs: '独立实验次数',
    rounds: '连续局数',
    duration: '持续时间',
    order: '顺序',
    target: '目标值',
    tolerance: '允许误差',
    chance: '概率',
    values: '候选值'
  };
  const fieldName = (k) => labels[k] || k;
  const textarea = (name, title, value, rows = 4, attr = '') =>
    B.label(
      title,
      '<textarea name="' +
        name +
        '" rows="' +
        rows +
        '" spellcheck="false" ' +
        attr +
        '>' +
        esc(value || '') +
        '</textarea>'
    );
  const scopeToken = (q) =>
    q.studyId ? E.token('ecStudies', q.studyId) : q.batchId ? E.token('ecBatches', q.batchId) : '';
  function objectName(m, k, id) {
    const row = m[k]?.get(id);
    if (!row) return id;
    const plan = row.planId && m.ecPlans.get(row.planId);
    return (plan && k === 'ecAdjustments' ? plan.name + ' · ' : '') + E.display(m, k, row);
  }
  const permissionName = (m, r) =>
    r.action === 'add'
      ? E.labels[r.k]
      : objectName(m, r.k, r.id) + (r.field ? ' · ' + fieldName(r.field) : '');
  const isAnalysis = (kind) => kind === 'review' || kind === 'explain';
  function defaultTask(v, st) {
    const { study, ctx } = st.setup;
    const q = {
      kind: study ? 'tune' : 'review',
      name: study?.name || '经济检查',
      brief: ctx
        ? ctx.goals.map((a) => a.name).join('，') + '。请说明理由和验证方法。'
        : '请分析资源的来源、去向和可能的短缺。',
      studyId: study?.id,
      permissions: []
    };
    if (ctx && ctx.axes.length === 1 && !ctx.axes[0].locked) {
      const a = ctx.axes[0];
      const target = v.d.ecAdjustments.find(
        (r) =>
          r.planId === ctx.planId &&
          E.identifier(r) === E.identifier(E.targetOf(a.row)) &&
          Number.isFinite(r.value)
      );
      if (target) q.permissions.push({ action: 'write', k: 'ecAdjustments', id: target.id, field: 'value' });
    }
    return q;
  }
  function followup(task, material) {
    const { name, brief, kind, studyId, batchId, read } = task.origin;
    const permissions = read.map((a) => ({ ...a, action: 'read' }));
    for (const [action, rows] of Object.entries(task.policy))
      for (const r of rows) permissions.push(action === 'add' ? { action, k: r } : { action, ...r });
    return { kind, name: name + ' · 复核', brief, studyId, batchId, permissions, material };
  }
  function author(v, p) {
    const { q } = p,
      kind = p.k || 'ecDefinitions',
      action = p.action || 'read',
      m = v.sc.m;
    const root = [
      ['', '手选资料或从空表开始'],
      ...v.d.ecStudies.map((r) => [E.token('ecStudies', r.id), '参数实验 · ' + r.name]),
      ...v.d.ecBatches.map((r) => [E.token('ecBatches', r.id), '独立实验 · ' + r.name])
    ];
    const permissionList = q.permissions
      .map(
        (r, i) =>
          '<div class="ec-request-rule"><div>' +
          esc(actions[r.action]) +
          '<br><strong>' +
          esc(permissionName(m, r)) +
          '</strong></div>' +
          button('request-drop-rule', '移除', i, 'ec-link') +
          '</div>'
      )
      .join('');
    const allow = isAnalysis(q.kind) ? [['read', '补充读取']] : Object.entries(actions);
    const obj = v.d[kind].map((r) => [r.id, objectName(m, kind, r.id)]);
    const fields = E.schema[kind].fields.filter((k) => !E.privateFields.has(k)).map((k) => [k, fieldName(k)]);
    if (action === 'protect') fields.unshift(['', '整项']);
    const kinds = E.collections.filter((k) => action === 'add' || v.d[k].length).map((k) => [k, E.labels[k]]);
    const scope =
      choose('action', '操作', allow, action) +
      choose('class', '对象类别', kinds, kind) +
      (action === 'add'
        ? ''
        : obj.length
          ? choose('subject', '对象', obj, p.subject)
          : note('此类暂无对象。')) +
      (['write', 'protect'].includes(action) ? choose('prop', '指定字段', fields, p.prop) : '') +
      line(button('request-add-rule', '加入范围'));
    const attachment = q.material ? check('attach', '附上当前选择的试算摘要', true) : '';
    return submit(
      'requestSave',
      field('name', '任务名称', q.name, 'required autofocus') +
        choose('kind', '任务类型', E.taskKinds, q.kind) +
        textarea('brief', '要求', q.brief, 4, 'required') +
        choose('scope', '读取范围', root, scopeToken(q)) +
        note('自动带上必要依赖和验证目标，排除私人备注与图片。') +
        header('额外权限') +
        (permissionList || note('默认只读。')) +
        details('补充资料或权限', scope, p.more || (!q.studyId && !q.batchId)) +
        attachment +
        note('资料只在本机生成。检查后由你选择复制或下载。'),
      '生成资料'
    );
  }
  function readAuthor(p, f) {
    const { q } = p,
      scope = f.get('scope');
    q.name = raw(f, 'name');
    q.kind = raw(f, 'kind');
    q.brief = raw(f, 'brief');
    delete q.studyId;
    delete q.batchId;
    if (scope) {
      const [k, id] = JSON.parse(scope);
      q[k === 'ecStudies' ? 'studyId' : 'batchId'] = id;
    }
    p.action = f.get('action');
    p.k = f.get('class');
    p.prop = f.get('prop');
    p.subject = f.get('subject');
  }
  function config(q) {
    const { kind, name, brief, studyId, batchId, permissions } = q;
    const cfg = {
      kind,
      name,
      brief,
      studyId,
      batchId,
      read: [],
      write: [],
      protect: [],
      add: [],
      remove: []
    };
    for (const { action, k, id, field } of permissions) {
      if (action === 'add') {
        if (!cfg.add.includes(k)) cfg.add.push(k);
        continue;
      }
      if (!cfg.read.some((a) => a.k === k && a.id === id)) cfg.read.push({ k, id });
      if (action !== 'read') cfg[action].push({ k, id, ...(field ? { field } : {}) });
    }
    return cfg;
  }
  function bindAuthor(L, api) {
    const { v, panels, actions, forms, right, state, open } = L;
    const { current, store, select } = api;
    actions['study-request'] = () => {
      const st = current(),
        q = defaultTask(v, st);
      if (st.archive && ['results', 'compare'].includes(st.tab) && st.row)
        q.material = E.studyMaterial(st.ctx, st.archive.rows, st.row);
      open('request-new', { q });
    };
    actions['request-next'] = () => {
      const st = current();
      open('request-new', { q: followup(st.request, st.proof ? E.trialMaterial(st.proof) : null) });
    };
    panels['request-new'] = (p) => ({ title: '准备 AI 任务', html: author(v, p) });
    const update = (fn) => {
      const p = state.panel,
        f = right.querySelector('[data-lab-form=requestSave]');
      readAuthor(p, new FormData(f));
      p.more = f.querySelector('details').open;
      fn(p);
      f.outerHTML = author(v, p);
    };
    right.addEventListener('change', (e) => {
      const el = e.target;
      if (
        !el.closest('[data-lab-form=requestSave]') ||
        !['kind', 'scope', 'action', 'class'].includes(el.name)
      )
        return;
      update((p) => {
        if (el.name === 'scope') p.q.permissions = [];
        if (el.name === 'kind' && isAnalysis(p.q.kind)) {
          p.q.permissions = p.q.permissions.filter((a) => a.action === 'read');
          p.action = 'read';
        }
        if (el.name === 'class') {
          p.subject = null;
          p.prop = null;
        }
      });
      right
        .querySelector('[data-lab-form=requestSave] [name="' + el.name + '"]')
        ?.focus({ preventScroll: true });
    });
    actions['request-add-rule'] = () =>
      update((p) => {
        const { action, k, subject: id, prop: field, q } = p;
        E.check(action === 'add' || id, '请指定对象');
        E.check(action !== 'write' || field, '请指定可修改的字段');
        const r = { action, k, ...(id ? { id } : {}), ...(field ? { field } : {}) };
        if (!q.permissions.some((t) => JSON.stringify(t) === JSON.stringify(r))) q.permissions.push(r);
        p.more = false;
      });
    actions['request-drop-rule'] = (key) => update((p) => p.q.permissions.splice(Number(key), 1));
    forms.requestSave = async (f, el) => {
      const p = state.panel;
      readAuthor(p, f);
      const q = p.q;
      if (!v.s.exchange) window.WorkspaceIO.rememberSource();
      let task = E.createAITask(v.s, config(q));
      if (f.has('attach') && q.material) task = E.withMaterial(task, q.material);
      const button = el.querySelector('[type=submit]');
      button.disabled = true;
      try {
        if ((await store(task, null)) && state.panel === p) select(task);
      } finally {
        button.disabled = false;
      }
    };
  }
  Object.assign(S, {
    objectName,
    fieldName,
    permissionName,
    permissionActions: actions,
    textarea,
    bindAuthor
  });
})();
