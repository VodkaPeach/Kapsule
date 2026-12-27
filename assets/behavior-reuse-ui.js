'use strict';
(() => {
  const B = window.SB,
    { btn, ib, num, select, field, area, row, check, heading, note, dialog, section, form, ask, choose } = B,
    { esc } = K;
  const labels = {
    name: '名称',
    value: '数值',
    unit: '单位',
    kind: '类型',
    scope: '范围',
    capsuleId: '胶囊',
    x: '横坐标',
    y: '纵坐标',
    from: '起点',
    to: '终点',
    eventId: '事件',
    seconds: '秒数',
    priority: '优先级',
    weight: '权重',
    order: '顺序',
    test: '条件',
    condition: '判断方式',
    operator: '逻辑',
    op: '比较',
    inputId: '参数',
    compareId: '比较参数',
    secondsId: '计时来源',
    initialId: '初始状态',
    ruleId: '条件组',
    text: '步骤说明',
    description: '说明',
    notes: '备注',
    mainId: '主图',
    baseId: '继承自',
    ownFields: '覆盖字段',
    expression: '表达式',
    linkId: '关联图表',
    tag: '标签',
    gain: '积累',
    decay: '衰减',
    high: '上限',
    low: '下限',
    levelName: '指标',
    rangeId: '作用范围',
    attrKey: '属性名',
    targetId: '调用目标',
    literal: '字面值',
    delay: '延迟',
    parentId: '父节点',
    nodeType: '节点类型',
    result: '结果',
    machineId: '所属图表',
    planId: '行为方案',
    trigger: '触发方式',
    when: '执行时机',
    stateId: '所属状态',
    transitionId: '所属转换',
    parent: '上级',
    sharedKey: '共享名称',
    compare: '比较',
    choices: '枚举值',
    mode: '模式',
    duration: '持续秒数',
    columnId: '规则列',
    rowId: '规则行',
    nodeId: '行为树节点',
    portId: '输入输出',
    stepId: '步骤',
    entryId: '指定入口',
    policy: '匹配策略',
    strategy: '选择策略',
    flags: '开关',
    fromId: '发起者',
    toId: '接收者',
    execution: '完成方式',
    enabled: '启用',
    required: '必填',
    ttl: '有效期',
    confidence: '可信度',
    weightExpr: '动态权重',
    targetCapsuleId: '感知对象',
    slot: '互斥组',
    cooldown: '冷却秒数',
    chance: '概率',
    repeat: '允许重复',
    interrupt: '中断',
    delaySeconds: '延迟秒数',
    sources: '候选来源',
    weights: '评分系数',
    hold: '保持时间',
    margin: '切换分差',
    pursue: '丢失后追踪',
    history: '恢复方式',
    retain: '保留进度',
    child: '子状态',
    final: '结束状态',
    draft: '待完善'
  };
  B.fieldNames = labels;
  const caption = (x) => x?.name || x?.title || x?.text || B.operations[x?.kind] || x?.id || '未设置';
  const text = (v) =>
    v == null ? '未设置' : typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : B.valueText(v);
  function display(e, k, f, v, source = e.d) {
    const type = B.references[k]?.[f];
    const lookup = type === 'items' ? e.s.items : source[type];
    if (lookup && v)
      return caption(B.find(lookup, v) || B.find(e.d[type] || [], v) || { name: e.caps.get(v)?.title || v });
    if (v != null) {
      const dictionary = {
        trigger: Object.fromEntries(B.triggers),
        condition: Object.fromEntries(B.conditionKinds),
        when: B.phases,
        operator: B.predicateKinds,
        op: B.operators,
        scope: B.scopes,
        kind: k === 'behaviorSteps' ? B.operations : k === 'behaviorSenses' ? B.senseKinds : B.inputLabels,
        interrupt: B.interrupts,
        strategy: B.targetStrategies
      };
      if (dictionary[f] && Object.hasOwn(dictionary[f], v)) return dictionary[f][v];
    }
    if (f === 'ownFields') return (v || []).map((key) => labels[key] || key).join('、') || '无';
    return text(v);
  }
  const fieldDiff = (name, old, current) =>
    '<div class="sb-diff-field"><span>' +
    esc(name) +
    '</span><del>' +
    esc(old) +
    '</del><ins>' +
    esc(current) +
    '</ins></div>';
  function impactRows(entries, changes) {
    return entries
      .map((a) => {
        const protectedCount = a.protectedInstances.length;
        return (
          '<div class="sb-use"><b>' +
          esc(a.plan.name) +
          '</b><small>' +
          esc(a.direct ? '直接使用' : a.plan.baseId ? '派生方案' : '调用方') +
          '</small>' +
          note(
            (a.capsules.join('、') || '未关联主体') +
              ' · ' +
              a.changedInstances.length +
              ' 个实例' +
              (changes ? ' · ' + (a.affected ? a.edits.length + ' 项变化' : '保持现状') : '') +
              (protectedCount ? ' · ' + protectedCount + ' 个实例保留覆盖' : '')
          ) +
          (a.changedInstances.length ? note(a.changedInstances.map((o) => o.name || o.id).join('、')) : '') +
          '</div>'
        );
      })
      .join('');
  }
  function showSource(e, k, id, done) {
    const r = B.find(e.d[k], id),
      origin = B.origin(e.d, k, r);
    if (!origin) return e.toast('这一项由当前方案定义');
    const fields = origin.own;
    const html = fields
      .map(
        (key, i) =>
          check('restore' + i, labels[key] || key, true) +
          fieldDiff('父方案 → 当前', display(e, k, key, origin.base[key]), display(e, k, key, r[key]))
      )
      .join('');
    const box = form(
      '继承自「' + origin.plan.name + '」',
      note('当前项 · ' + caption(r)) +
        (fields.length
          ? note('勾选要恢复的字段。恢复后采用左侧的值，并跟随父方案更新。') + html
          : note('全部字段均继承。直接编辑即可为当前方案建立覆盖。')) +
        btn('parent', '前往父方案', 'back'),
      (v) => {
        const selected = fields.filter((key, i) => v['restore' + i]);
        if (!selected.length && fields.length) return '请选择要恢复的字段';
        if (selected.length) e.edit((d) => B.restoreFields(d, k, id, selected), '已恢复继承');
        done?.();
      },
      fields.length ? '恢复勾选项' : '关闭'
    );
    box.querySelector('[data-sb=parent]').onclick = () => {
      box.closest('dialog').close();
      document.querySelector('.sb-config[open]')?.close();
      const m = B.owners(e.d).chart(k, origin.parent);
      if (m && k !== 'machines') e.locate(m, origin.parent.id, k);
      else {
        e.goto(origin.plan.id, m, true);
        if (k === 'behaviorInputs') e.actions.input(origin.parent.id);
        else if (B.configKinds.includes(k)) e.openConfig(k, origin.parent.id);
      }
    };
  }
  function combinationPanel(e) {
    const rows = e.linked
      .map((b) => {
        const cap = e.caps.get(b.capsuleId);
        const plans = B.activePlans(e.s, { capsuleId: b.capsuleId });
        return (
          '<div class="sb-config-row"><button type="button" data-sb="combine" data-val="' +
          esc(b.capsuleId) +
          '" class="sb-config-item"><b>' +
          esc(cap?.title || b.capsuleRef?.name) +
          '</b><small>' +
          esc('默认组合 · ' + (plans.map((p) => p.name).join('、') || '全部停用')) +
          '</small></button>' +
          ib('combine', 'sliders', '调整组合', b.capsuleId) +
          '</div>'
        );
      })
      .join('');
    return (
      heading('行为组合', btn('priority', '优先级与中断', 'sliders')) +
      note('同一组互斥行为只启用一项。独立行为可与其他方案同时启用。') +
      (rows || note('请先在方案属性中关联主体。')) +
      heading('并行检查') +
      e.linked
        .map((b) => {
          const plans = B.activePlans(e.s, { capsuleId: b.capsuleId }),
            conflicts = B.writeConflicts(
              e.d,
              plans.map((p) => p.id)
            );
          const res = B.contend(
            e.d,
            plans.map((p) => ({ planId: p.id, at: B.find(e.d.machines, p.mainId)?.initialId }))
          );
          return note(
            e.caps.get(b.capsuleId)?.title +
              ' · ' +
              (res.losers
                .map((v) => v.reason)
                .concat(conflicts.map((a) => '可能同时写入「' + a.name + '」'))
                .join('、') || '初始状态未发现通道或变量冲突')
          );
        })
        .join('')
    );
  }
  function combine(e, cap, done, o) {
    const d = e.d,
      links = d.behaviorBindings.filter((b) => b.capsuleId === cap),
      local = o && B.effective(e.s, o).local;
    const active = B.activePlans(e.s, o || { capsuleId: cap }).map((p) => p.id);
    const html = links
      .map((a, i) => {
        const p = B.find(d.behaviorPlans, a.planId);
        return section(
          p.name,
          check('enabled' + i, '启用', active.includes(p.id)) +
            (o
              ? note(a.combination === 'parallel' ? '独立行为' : '互斥组 · ' + (a.slot || '主行为'))
              : row(
                  choose(
                    'combination' + i,
                    '组合方式',
                    { choice: '互斥择一', parallel: '独立并行' },
                    a.combination || 'choice'
                  ),
                  field('slot' + i, '互斥组名', a.slot || '主行为')
                ))
        );
      })
      .join('');
    form(
      o ? '本实例的组合' : e.caps.get(cap)?.title + ' · 默认组合',
      note('每个互斥组最多勾选一项。') + html,
      (v) => {
        const slots = new Set(),
          enabled = [];
        for (const [i, b] of links.entries()) {
          const combination = v['combination' + i] || b.combination || 'choice',
            group = (v['slot' + i] || b.slot || '主行为').trim();
          if (!v['enabled' + i]) continue;
          if (combination === 'choice') {
            if (slots.has(group)) return '「' + group + '」只能启用一个方案';
            slots.add(group);
          }
          enabled.push(b.planId);
        }
        e.edit((next, s) => {
          if (o) {
            const chosen = enabled.includes(local?.planId) ? local.planId : enabled[0];
            const fields = chosen === B.effective(s, o).plan?.id ? { ...local } : { walk: local?.walk };
            B.override(s, o, { ...fields, planId: chosen, plans: enabled });
          } else {
            const first =
              links.find((b) => enabled.includes(b.planId) && b.primary) ||
              links.find((b) => enabled.includes(b.planId)) ||
              links[0];
            for (const [i, b] of links.entries())
              Object.assign(B.find(next.behaviorBindings, b.id), {
                combination: v['combination' + i],
                slot: v['slot' + i].trim() || '主行为',
                enabled: enabled.includes(b.planId),
                primary: b.id === first.id
              });
          }
        });
        done?.();
      },
      '保存组合'
    );
  }
  function removeConfig(e, k, id, done) {
    const r = B.find(e.d[k], id),
      refs = [];
    for (const type of B.collections)
      for (const a of e.d[type])
        for (const [f, target] of Object.entries(B.references[type]))
          if (target === k && a[f] === id && f !== 'baseId' && !(k === 'behaviorConditions' && f === 'parentId'))
            refs.push({ type, id: a.id, f, a });
    const choices = B.planRows(e.d, k, r.planId).filter((a) => a.id !== id && (!r.kind || a.kind === r.kind));
    form(
      '移除「' + r.name + '」',
      note(
        (refs.length
          ? refs.length +
            ' 处引用 · ' +
            refs
              .slice(0, 6)
              .map((a) => B.labels[a.type] + ' ' + caption(a.a))
              .join('、')
          : '没有直接引用') + (k === 'behaviorConditions' ? '。组内子条件会一并移除。' : '')
      ) +
        (refs.length
          ? select('replacement', '如何处理引用', B.maybe(choices, '解除引用，保留为待完善内容'), '')
          : ''),
      (v) => {
        if (
          !e.edit((d) => {
            if (v.replacement) for (const a of refs) B.find(d[a.type], a.id)[a.f] = v.replacement;
            B.remove(d, { [k]: new Set([id]) });
          })
        )
          return '替换会造成无效引用，请选择另一项';
        done();
      },
      '确认移除'
    );
  }
  function previewDiff(e, title, changes, past, oldLabel = '上个版本', newLabel = '当前方案') {
    let mode = 'side',
      filter = '',
      only = true;
    const root = dialog(title, '', 'sb-wide sb-diff'),
      body = root.querySelector('.ld-content');
    const paint = () => {
      const categories = [...new Set(changes.map((a) => a.category))];
      const filtered = changes.filter((a) => !filter || a.category === filter);
      const entries = filtered
        .map((c) => {
          const fields = only
            ? c.fields
            : [...new Set([...Object.keys(c.from || {}), ...Object.keys(c.to || {})])].filter((f) => f !== 'id');
          const target = c.to || c.from,
            rows = c.to ? e.d : past;
          const name = (k, id) => B.find(rows[k] || [], id)?.name || B.find(e.d[k] || [], id)?.name || '未指定';
          const title =
            c.k === 'transitions'
              ? name('states', target.from) + ' → ' + name('states', target.to)
              : c.k === 'behaviorCells'
                ? name('behaviorRows', target.rowId) + ' / ' + name('behaviorColumns', target.columnId)
                : c.k === 'behaviorArgs'
                  ? name('behaviorPorts', target.portId)
                  : caption(target);
          const label = B.labels[c.k] + ' · ' + title;
          const values = fields
            .map((key) => {
              const left = display(e, c.k, key, c.from?.[key], past),
                right = display(e, c.k, key, c.to?.[key]);
              return mode === 'list'
                ? note((labels[key] || key) + ' · ' + left + ' → ' + right)
                : fieldDiff(labels[key] || key, left, right);
            })
            .join('');
          return (
            '<div class="sb-use"><b>' +
            esc(label) +
            '</b><small>' +
            esc(c.op + ' · ' + c.category) +
            '</small>' +
            (values || note('继承来源变化')) +
            '</div>'
          );
        })
        .join('');
      body.innerHTML =
        row(
          btn('mode', '并排', '', 'side', B.on(mode === 'side')),
          btn('mode', '叠加', '', 'overlay', B.on(mode === 'overlay')),
          btn('mode', '清单', '', 'list', B.on(mode === 'list')),
          select('filter', '变化类别', [['', '全部类别'], ...categories.map((v) => [v, v])], filter)
        ) +
        row(
          check('only', '仅看差异', only),
          note(oldLabel + ' → ' + newLabel + ' · ' + filtered.length + ' 项')
        ) +
        '<div class="sb-diff-list" data-view="' +
        mode +
        '">' +
        (entries || note('没有差异。')) +
        '</div>';
    };
    root.onclick = (ev) => {
      const b = ev.target.closest('[data-sb=mode]');
      if (b) {
        mode = b.dataset.val;
        paint();
      }
    };
    root.onchange = (ev) => {
      if (ev.target.name === 'filter') filter = ev.target.value;
      else only = ev.target.checked;
      paint();
    };
    paint();
  }
  function parentChanges(e) {
    const current = B.family(e.d, e.plan.id),
      source = {};
    for (const [k, rows] of Object.entries(current))
      source[k] = rows
        .filter((r) => r.baseId)
        .map((r) => {
          const a = B.origin(e.d, k, r);
          return { ...a.base, baseId: r.baseId };
        });
    return B.differenceGroups(source, current);
  }
  const storedRow = (v, lib) =>
    '<div class="sb-config-row"><div class="sb-config-item"><b>' +
    esc(v.name) +
    '</b><small>' +
    esc(
      new Date(v.time).toLocaleString('zh-CN') +
        ' · ' +
        (v.data.states || []).length +
        ' 个状态 · ' +
        (v.data.items || []).length +
        ' 枚胶囊'
    ) +
    '</small>' +
    (v.notes ? note(v.notes) : '') +
    '</div>' +
    (lib
      ? btn('insert', '引入', 'add', v.id) + ib('replaceLocal', 'reset', '用本方案更新个人库', v.id)
      : btn('compare', '对照', 'layers', v.id) + btn('restore', '恢复', 'reset', v.id)) +
    ib('erase', 'remove', '删除' + v.name, v.id) +
    '</div>';
  function versionPanel(e, k) {
    if (k === 'library') {
      let versions;
      try {
        versions = B.personal();
      } catch {
        return note('浏览器不允许访问本机存储。');
      }
      return (
        heading('个人行为库', e.plan ? btn('saveLocal', '存入个人库', 'add', '', 'ld-primary') : '') +
        note('仅保存在此设备的当前浏览器中。引入后独立维护，更新个人库不会改动已引入的方案。') +
        (versions.map((v) => storedRow(v, true)).join('') || note('选择一个工程方案后即可存入。'))
      );
    }
    const p = e.plan,
      versions = B.planRows(e.d, 'behaviorVersions', p.id).reverse(),
      dep = B.dependencyList(e.d, p.id);
    return (
      heading('工程行为库', btn('derive', '派生方案', 'add') + btn('clone', '独立副本', 'copy')) +
      (dep.parents.length
        ? row(
            btn('source', '父方案 · ' + dep.parents[0].name, 'back', dep.parents[0].id),
            btn('diffBase', '对照父方案', 'layers'),
            btn('detach', '转为独立方案', 'link')
          )
        : note('派生方案继承后续修改。独立副本自行维护。')) +
      (dep.derived.length ? row(...dep.derived.map((a) => btn('source', a.name, 'layers', a.id))) : '') +
      section(
        '使用方与依赖',
        impactRows(B.impact(e.s, p.id)) +
          dep.charts.map((a) => note(a.m.name + ' · ' + a.calls.length + ' 处调用')).join('') +
          note('命名条件 · ' + (dep.conditions.map((a) => a.name).join('、') || '无')),
        false
      ) +
      heading('方案快照 · ' + versions.length, btn('save', '保存快照', 'add', '', 'ld-primary')) +
      (versions.map((v) => storedRow(v, false)).join('') ||
        note('快照保留本方案和当时的依赖。恢复前自动备份，可单独比较逻辑与布局。'))
    );
  }
  function restore(e, version, lib, root, done) {
    const data = B.expandBlueprint(version.data),
      items = B.dependenciesOf(e.s, data),
      deps = lib ? items : items.filter((a) => a.fields.length);
    const maps = deps
      .map(({ item, now, fields }, i) => {
        const status = lib
          ? ''
          : now
            ? '（' +
              fields
                .map((f) => ({ title: '名称', attrs: '属性', tags: '标签', ranges: '范围', groupId: '分组' })[f])
                .join('、') +
              '有变化）'
            : '（已移除）';
        return select(
          'use' + i,
          item.title + status,
          B.maybe(e.s.items, '从存档新建胶囊'),
          !lib && now ? now.id : ''
        );
      })
      .join('');
    const parent = version.planId && B.find(e.d.behaviorPlans, version.planId)?.baseId;
    const info = lib
      ? '默认独立引入。也可以为每枚胶囊选择要复用的工程对象。'
      : '恢复前自动备份本方案。保留其他方案和当前胶囊内容，已变化的依赖可另建副本。';
    const f = form(
      (lib ? '引入' : '恢复') + '「' + version.name + '」',
      note(info) +
        (!lib ? choose('mode', '恢复到', { current: '当前方案', copy: '独立副本' }, 'current') : '') +
        field('name', lib ? '新方案名称' : '新建副本时使用的名称', version.name + (lib ? '' : ' 副本')) +
        (parent && !lib ? check('independent', '按快照内容独立恢复，不再跟随父方案', false) : '') +
        (maps ? section('胶囊依赖 · ' + deps.length, maps) : ''),
      (v) => {
        let p;
        const links = new Map(deps.map(({ item }, i) => [item.id, v['use' + i]]));
        const opt = { copy: v.mode === 'copy', name: v.name.trim(), links, independent: !!v.independent };
        const ok = e.edit(
          (d, s) => {
            const result = lib ? B.insertBlueprint(s, version.data, opt) : B.restoreVersion(s, version, opt);
            p = result.plan || result;
            window.KapsuleProjects.normalize(s);
          },
          lib ? '已独立引入' : opt.copy ? '已建立独立副本' : '已恢复，原内容已备份'
        );
        if (!ok) return '请核对所选依赖是否匹配';
        if (lib || opt.copy) {
          root?.close();
          e.actions.choosePlan(p.id);
        } else done();
      },
      lib ? '引入方案' : '恢复方案'
    );
    f.closest('dialog').classList.add('sb-wide');
  }
  function install(e) {
    const { actions: A } = e;
    B.openPersonal = entry => restore(e,entry,true);
    B.openVersion = (v, action) => {
      if (action === 'restore') return restore(e,v,false,null,()=>e.draw());
      const diff = B.versionDiff(e.s,v);
      previewDiff(e,v.name + ' · 版本对照',diff.changes,B.expandBlueprint(v.data),v.name);
    };
    function originBar(k, r) {
      const n = r.ownFields?.length || 0;
      return (
        '<div class="sb-origin">' +
        btn(
          'origin',
          n ? '已覆盖 ' + n + ' 项 · 对照与恢复' : '继承自父方案 · 查看来源',
          'layers',
          r.id,
          'sb-plain',
          '',
          'data-kind="' + esc(k) + '"'
        ) +
        '</div>'
      );
    }
    function versionAction(cmd, id, root, done) {
      const plan = e.plan,
        lib = !!root.querySelector('[data-val=library].is-on');
      const v = id ? B.find(lib ? B.personal() : e.d.behaviorVersions, id) : null;
      if (cmd === 'priority')
        form(
          '方案优先级与中断',
          num('priority', '优先级', plan.priority ?? 50, null) +
            choose('interrupt', '被抢占时', B.interrupts, plan.interrupt || 'wait') +
            select(
              'interruptPlanId',
              '允许抢占的行为',
              B.maybe(
                e.d.behaviorPlans.filter((a) => a.id !== plan.id),
                '不限行为'
              ),
              plan.interruptPlanId || ''
            ) +
            select(
              'interruptEventId',
              '允许抢占的事件',
              B.maybe(e.chartEvents(), '不限事件'),
              plan.interruptEventId || ''
            ) +
            choose('resume', '恢复方式', B.resumeModes, plan.resume || 'decide') +
            select(
              'resumeRuleId',
              '恢复前检查',
              B.maybe(
                B.planRows(e.d, 'behaviorConditions', plan.id).filter((a) => !a.parentId),
                '检查原目标是否有效'
              ),
              plan.resumeRuleId || ''
            ) +
            select(
              'followId',
              '指定后续行为',
              B.maybe(e.d.behaviorPlans.filter((a) => a.id !== plan.id)),
              plan.followId || ''
            ),
          (v) => {
            e.edit((d) =>
              Object.assign(B.find(d.behaviorPlans, plan.id), {
                ...v,
                priority: +v.priority,
                interrupt: v.interrupt
              })
            );
            done();
          }
        );
      if (cmd === 'source') {
        root.close();
        A.choosePlan(id);
      }
      if (cmd === 'diffBase') previewDiff(e, '对照父方案', parentChanges(e), e.d, '继承内容', '当前方案');
      if (cmd === 'detach')
        form(
          '转为独立方案',
          note('保留全部生效内容。后续不再跟随父方案。'),
          () => {
            e.edit((d) => B.independent(d, plan.id));
            done();
          },
          '转为独立方案'
        );
      if (['derive', 'clone'].includes(cmd))
        ask(
          cmd === 'derive' ? '派生方案' : '独立副本',
          '名称',
          plan.name + (cmd === 'derive' ? ' 派生' : ' 副本'),
          (name) => {
            let result;
            if (
              e.edit(
                (d) => (result = cmd === 'derive' ? B.derive(d, plan.id, name) : B.copyPlan(d, plan.id, name))
              )
            ) {
              root.close();
              A.choosePlan(result.id);
            }
          },
          '创建'
        );
      if (cmd === 'compare') {
        B.openVersion(v, 'compare');
      }
      if (['restore', 'insert'].includes(cmd)) restore(e, v, lib, root, done);
      if (['save', 'saveLocal', 'replaceLocal'].includes(cmd)) {
        if (!plan) return e.toast('请先选择工程方案');
        form(
          lib ? (id ? '更新个人库' : '存入个人库') : '保存方案快照',
          field('name', '名称', v?.name || plan.name, 'text', '', 'required') +
            area('notes', '备注', v?.notes) +
            (lib ? note('保存在本机，包含必要胶囊、参数及引用的子行为。') : ''),
          (data) => {
            if (!data.name.trim()) return '请填写名称';
            try {
              if (lib) B.keepPersonal(e.s, plan.id, data.name.trim(), data.notes, id || undefined);
              else e.edit((d, s) => B.saveVersion(s, plan.id, data.name.trim(), data.notes));
            } catch (err) {
              return '未能写入本机存储 · ' + err.message;
            }
            done();
          },
          '保存'
        );
      }
      if (cmd === 'erase')
        form(
          '删除「' + v.name + '」',
          note(lib ? '只从个人库移除。无法撤销。' : '只删除这份方案快照。'),
          () => {
            if (lib) B.removePersonal(id);
            else e.edit((d) => B.remove(d, { behaviorVersions: new Set([id]) }));
            done();
          },
          '删除'
        );
    }
    function approveChange(current, next, commit) {
      const p = e.plan,
        d = current.behavior;
      if (!p || !B.find(next.behavior.behaviorPlans, p.id)) return false;
      if (
        e.linked.length <= 1 &&
        !d.behaviorPlans.some((a) => a.baseId === p.id) &&
        !d.behaviorSteps.some((a) => a.runPlanId === p.id)
      )
        return false;
      const entries = B.impact(current, p.id, next.behavior);
      if (
        !entries[0]?.edits.length ||
        entries.every((a) => a.edits.every((c) => B.sceneKinds.includes(c.k) || B.testKinds.includes(c.k)))
      )
        return false;
      if (
        entries.every(
          (a) =>
            !a.edits.length ||
            a.edits.every(
              (c) =>
                c.op === '修改' &&
                c.fields.length &&
                c.fields.every((f) =>
                  [
                    'x',
                    'y',
                    'bends',
                    'curve',
                    'width',
                    'height',
                    'zoom',
                    'locked',
                    'folded',
                    'expanded',
                    'favorite'
                  ].includes(f)
                )
            )
        )
      )
        return false;
      const direct = entries[0];
      const copyAllowed = !direct.edits.some((c) => c.k === 'behaviorPlans' && !c.to);
      const open = () => {
        const panel = document.querySelector('.sb-config[open]');
        const f = form(
          '确认共享修改',
          note('「' + p.name + '」有其他使用方。可以一起更新，或只把改动保存到新的独立副本。') +
            impactRows(entries, true) +
            btn('changes', '逐项对照', 'layers'),
          (_, cmd) => {
            if (e.host.get().behavior !== d && !B.equal(e.host.get().behavior, d))
              return '设计已变化，请重新核对';
            if (cmd === 'shared') commit();
            else {
              const local = { ...current, behavior: structuredClone(d) };
              const source = B.family(next.behavior, p.id);
              const resolve = B.cloneRows(local.behavior, source);
              const copy = B.find(local.behavior.behaviorPlans, resolve('behaviorPlans', p.id));
              copy.name += ' 副本';
              B.validate(local);
              panel?.close();
              e.host.commit(local);
              e.sync();
              A.choosePlan(copy.id);
            }
          },
          copyAllowed
            ? [
                ['shared', '更新共享内容'],
                ['copy', '另存独立副本']
              ]
            : '更新共享内容'
        );
        f.closest('dialog').classList.add('sb-wide', 'sb-shared-approval');
        f.querySelector('[data-sb=changes]').onclick = () =>
          previewDiff(e, '修改前后', B.differenceGroups(d, next.behavior), d, '修改前', '修改后');
        f.closest('dialog').addEventListener('close', () => {
          for (const el of e.area.querySelectorAll('[id]')) if (el._markup) el._markup = null;
          e.draw();
          panel?.refresh?.();
        });
      };
      queueMicrotask(open);
      return true;
    }
    Object.assign(e, {
      approveChange,
      originBar,
      versionAction,
      versionPanel: (k) => versionPanel(e, k),
      combinationPanel: () => combinationPanel(e),
      combine: (cap, done) => combine(e, cap, done),
      showSource: (k, id, done) => showSource(e, k, id, done),
      removeConfig: (k, id, done) => removeConfig(e, k, id, done)
    });
    A.origin = (id, b) => showSource(e, b.dataset.kind, id);
    const deletePlan = A.deletePlan;
    A.deletePlan = () => {
      const p = e.plan,
        uses = B.impact(e.s, p.id);
      if (!e.linked.length && uses.length === 1) return deletePlan();
      const alternatives = e.d.behaviorPlans.filter((a) => a.id !== p.id);
      form(
        '移除「' + p.name + '」',
        impactRows(uses) +
          note('派生方案保留当前内容，解除直接继承。移除的初始状态和参数覆盖不会转用到另一个方案。') +
          select('replacement', '主体和调用方', B.maybe(alternatives, '解除引用'), ''),
        (v) => {
          e.edit((d) => {
            if (v.replacement) {
              for (const b of d.behaviorBindings)
                if (
                  b.planId === p.id &&
                  !d.behaviorBindings.some(
                    (r) => r.planId === v.replacement && B.subjectKey(b) === B.subjectKey(r)
                  )
                )
                  b.planId = v.replacement;
              for (const step of d.behaviorSteps) if (step.runPlanId === p.id) step.runPlanId = v.replacement;
              for (const o of d.behaviorOverrides) {
                if (o.planId === p.id) o.planId = v.replacement;
                if (o.plans) o.plans = [...new Set(o.plans.map((id) => (id === p.id ? v.replacement : id)))];
              }
            }
            B.remove(d, { behaviorPlans: new Set([p.id]) });
            B.restoreDefaults(d);
          }, '方案已移除');
        },
        '确认移除'
      );
    };
    A.instanceCombination = () => combine(e, e.instance.capsuleId, null, e.instance);
  }
  Object.assign(B, { impactRows, previewDiff });
  B.modules.push(install);
})();
