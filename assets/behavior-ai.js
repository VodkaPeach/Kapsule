'use strict';
(() => {
  const B = window.SB,
    X = window.WorkspaceIO,
    { btn, primary, ib, heading, select, check, section, area, dialog, row, note, fill } = B;
  const names = {
    values: '实例参数',
    name: '名称',
    description: '说明',
    text: '步骤文字',
    trigger: '触发方式',
    eventId: '触发事件',
    condition: '条件',
    inputId: '参数或事件',
    op: '比较方式',
    compareId: '对比参数',
    value: '取值',
    seconds: '计时秒数',
    priority: '优先级',
    order: '顺序',
    draft: '待完善',
    final: '结束状态',
    from: '起点',
    to: '目标',
    initialId: '初始状态',
    kind: '步骤类型',
    capsuleId: '引用胶囊',
    x: '横坐标',
    y: '纵坐标',
    curve: '曲率',
    bends: '折点',
    group: '分组',
    caption: '标题',
    choices: '枚举值',
    nodeType: '节点类型',
    parentId: '父节点',
    count: '次数',
    threshold: '成功阈值',
    weight: '权重',
    targetId: '调用目标',
    literal: '固定值',
    low: '下限',
    high: '上限',
    mode: '执行方式',
    reaction: '反应时间',
    delay: '延迟',
    duration: '时长',
    policy: '匹配方式',
    result: '返回结果',
    entryId: '子状态入口',
    history: '恢复方式',
    child: '子状态',
    retain: '保持进度',
    enabled: '启用',
    fallback: '默认行',
    fromId: '发送方',
    toId: '接收方',
    actorId: '参与者',
    role: '输入或输出',
    required: '必填',
    test: '判断规则',
    boundary: '区间边界',
    join: '条件组合',
    formula: '公式',
    timing: '时序模式',
    amount: '数量',
    itemType: '列类型',
    width: '宽度',
    hidden: '隐藏',
    direction: '排列方向',
    folded: '折叠',
    pinned: '冻结'
  };
  const kinds = { edit: '修改已有内容', new: '新建独立方案', analysis: '只做分析' };
  const statuses = { open: '未完成', applied: '已应用', cancelled: '已取消' };
  function install(e) {
    const { ui, actions: A, host } = e;
    const project = host.project;
    function save(a, status) {
      try {
        B.saveTask(project(), a, status);
        return true;
      } catch {
        return false;
      }
    }
    function task(defaultKind) {
      const d = dialog(
        'AI 任务',
        '<nav class="sb-tabs">' +
          btn('compose', '准备任务') +
          btn('records', '本机记录') +
          '</nav><div class="sb-task-body"></div><div role="alert"></div>',
        'sb-wide'
      );
      const $ = (s) => d.querySelector(s),
        body = $('.sb-task-body'),
        warn = $('[role=alert]');
      const report = (v) => (warn.textContent = v);
      let draft,
        items = [];
      const tab = (k) => {
        for (const b of d.querySelectorAll('.sb-tabs button')) b.classList.toggle('is-on', b.dataset.sb === k);
        report('');
      };
      function compose() {
        tab('compose');
        const selection = e.view ? e.v.ids.size : ui.ids.size + ui.lines.size;
        const local = e.instance && B.effective(e.s, e.instance);
        const asInstance = local?.plan?.id === e.plan?.id && e.instance;
        const instance = asInstance ? [['instance', '仅此实例 · ' + (e.instance.name || e.instance.id)]] : [];
        const scopes = [
          ...instance,
          ...(selection ? [['selection', '选中内容 · ' + selection + ' 项']] : []),
          ...(e.machine ? [['machines', '当前图']] : []),
          ['behaviorPlans', '当前方案']
        ];
        const choices = Object.entries(kinds).filter(([k]) => e.plan || k === 'new');
        const previously = $('textarea[name=goal]')?.value || '';
        body.innerHTML =
          area('goal', '任务目标', previously) +
          row(
            select('kind', '任务类型', choices, defaultKind || choices[0][0]),
            select('scope', '可改范围', scopes, scopes[0][0])
          ) +
          '<div data-rights>' +
          section(
            '可改字段',
            Object.entries(B.taskFields)
              .map(
                ([k, fields]) =>
                  '<div class="sb-field-group">' +
                  check('category', { text: '文字', rules: '规则', layout: '布局' }[k], k !== 'layout', k) +
                  '<div>' +
                  fields.map((f) => check('allowed', names[f] || f, k !== 'layout', f)).join('') +
                  '</div></div>'
              )
              .join(''),
            false
          ) +
          '</div>' +
          (asInstance
            ? '<div data-instance>' +
              section(
                '本实例可改内容',
                (local.machine ? check('initial', '初始状态', false) : '') +
                  e.sc.inputs
                    .filter((i) => i.kind !== 'event')
                    .map((i) => check('local', i.name + ' · ' + B.fmt(local.values.get(i.id)), false, i.id))
                    .join('') +
                  note('仅附选中的生效值。共享方案、其他实例和未选参数只读。')
              ) +
              '</div>'
            : '') +
          '<div data-deps>' +
          row(check('checks', '附检查结果', true), check('defaults', '附参数默认值', true)) +
          note('附当前方案与只读依赖，省略属性、备注、图片和历史。') +
          '</div>' +
          note('预览后可复制或下载，不会自动发送。任务记录仅保存在本机。') +
          row(fill, primary('prepare', '预览任务', 'eye'));
        const changed = () => {
          const k = $('[name=kind]').value;
          const instance = k === 'edit' && $('[name=scope]').value === 'instance';
          $('[name=scope]').closest('label').hidden = k !== 'edit';
          $('[data-rights]').hidden = k !== 'edit' || instance;
          $('[data-deps]').hidden = k === 'new' || instance;
          if ($('[data-instance]')) $('[data-instance]').hidden = !instance;
        };
        $('[name=scope]').onchange = $('[name=kind]').onchange = changed;
        for (const group of d.querySelectorAll('.sb-field-group')) {
          const all = group.querySelector('[name=category]'),
            fields = [...group.querySelectorAll('[name=allowed]')];
          all.onchange = () => fields.forEach((f) => (f.checked = all.checked));
          for (const f of fields)
            f.onchange = () => {
              all.checked = fields.every((s) => s.checked);
              all.indeterminate = !all.checked && fields.some((s) => s.checked);
            };
        }
        changed();
        $('[name=goal]').focus();
      }
      function prepare() {
        try {
          draft = B.task(e.s, {
            goal: $('[name=goal]').value,
            source: X.currentSource(),
            planId: ui.planId,
            machineId: ui.machineId,
            objectId: e.instance?.id,
            inputIds: [...d.querySelectorAll('[name=local]:checked')].map((el) => el.dataset.key),
            allowInitial: $('[name=initial]')?.checked,
            ids: [...(e.view ? e.v.ids : ui.ids)],
            edgeIds: [...ui.lines],
            kind: $('[name=kind]').value,
            scope: $('[name=scope]').value,
            includeChecks: $('[name=checks]').checked,
            includeInputs: $('[name=defaults]').checked,
            allowedFields: [...d.querySelectorAll('[name=allowed]:checked')].map((el) => el.dataset.key)
          });
        } catch (err) {
          report(err.message);
          return;
        }
        const { record: a, text } = draft;
        report('');
        let preview = $('.sb-task-preview');
        if (!preview) {
          preview = document.createElement('div');
          preview.className = 'sb-task-preview';
          body.append(preview);
        }
        for (const el of body.children) el.hidden = el !== preview;
        preview.innerHTML =
          heading(kinds[a.kind] + ' · ' + X.ui.bytes(text), btn('revise', '调整范围', 'back')) +
          (a.scope === 'instance' && a.kind === 'edit'
            ? note('仅接受选中的实例覆盖。共享方案、其他实例和胶囊不可改。')
            : a.kind === 'edit'
              ? note('可改 ' + a.rights.length + ' 项，保护 ' + a.protected.length + ' 项。保留所有范围外内容。')
              : '') +
          '<textarea aria-label="任务正文" readonly></textarea>' +
          row(
            btn('copyTask', '复制', 'copy'),
            btn('downloadTask', '下载', 'download'),
            fill,
            primary('keep', '保存任务', 'check')
          );
        const field = preview.querySelector('textarea');
        field.value = text;
        field.oncopy = keep;
      }
      function keep() {
        const a = draft.record;
        if (!save(a)) {
          report('本机空间不足或禁止存储。请清理记录后重试。');
          return false;
        }
        X.rememberSource();
        report('任务已保存在本机。');
        return true;
      }
      function records() {
        tab('records');
        items = B.records(project());
        body.innerHTML =
          items
            .map((a, i) => {
              const open = a.status === 'open',
                analysis = a.kind === 'analysis';
              return (
                '<div class="sb-report">' +
                heading(a.goal, ib('deleteTask', 'remove', '删除本机记录', i)) +
                note([statuses[a.status], kinds[a.kind], new Date(a.time).toLocaleString()].join(' · ')) +
                (a.rights.length
                  ? section(
                      '原始范围 · ' + a.rights.length + ' 项',
                      a.rights
                        .map((r) =>
                          note(
                            B.labels[r.k] +
                              ' · ' +
                              (B.find(e.d[r.k], r.id)?.name || r.id) +
                              ' · ' +
                              r.fields
                                .map((f) => names[f] || f)
                                .concat(
                                  (r.inputIds || []).map((id) => B.find(e.d.behaviorInputs, id)?.name || id)
                                )
                                .join('、')
                          )
                        )
                        .join(''),
                      false
                    )
                  : '') +
                (open
                  ? row(
                      analysis
                        ? btn('finishReport', '标记已读', 'check', i)
                        : primary('receive', '接收回传', 'json', i),
                      btn('cancelTask', '取消任务', 'close', i)
                    )
                  : '') +
                '</div>'
              );
            })
            .join('') || note('这个工程还没有本机任务记录。');
      }
      const actions = {
        compose,
        records,
        prepare,
        revise: () => {
          $('.sb-task-preview').remove();
          for (const el of body.children) el.hidden = false;
          $('[name=kind]').onchange();
        },
        keep: () => {
          if (keep()) records();
        },
        copyTask: async () => {
          if (!keep()) return;
          try {
            await navigator.clipboard.writeText(draft.text);
            report('已复制并保存在本机。');
          } catch {
            $('.sb-task-preview textarea').select();
            report('已选中正文，请手动复制。');
          }
        },
        downloadTask: () => {
          if (keep())
            K.archive.download(
              '行为任务-' + draft.record.id + '.txt',
              new Blob([draft.text], { type: 'text/plain' })
            );
        },
        cancelTask: (a) => {
          if (save(a, 'cancelled')) records();
          else report('无法保存本机记录');
        },
        finishReport: (a) => {
          if (save(a, 'applied')) records();
          else report('无法保存本机记录');
        },
        deleteTask: (a, b) => {
          if (!b.dataset.sure) {
            b.dataset.sure = '1';
            b.classList.remove('ld-square');
            b.textContent = '确认删除';
            return;
          }
          try {
            B.deleteTask(a.id);
            records();
          } catch {
            report('无法删除本机记录');
          }
        },
        receive: (a) => {
          d.close();
          X.openImport({ behaviorTask: a });
        }
      };
      d.onclick = (ev) => {
        const b = ev.target.closest('[data-sb]');
        if (b) actions[b.dataset.sb]?.(items[b.dataset.val], b);
      };
      compose();
    }
    e.checkTask = (a) =>
      X.check(
        B.records(project()).some((v) => v.id === a.id && v.status === 'open' && v.source === a.source),
        '本机任务已删除或结束，请重新准备任务'
      );
    e.completeTask = (a) => {
      if (!save(a, 'applied')) host.toast('已导入。无法更新本机任务状态，请手动核对。');
    };
    A.task = task;
  }
  B.modules.push(install);
})();
