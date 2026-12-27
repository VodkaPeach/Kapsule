'use strict';
(() => {
  const B = window.SB,
    {
      btn,
      ib,
      primary,
      on,
      field,
      area,
      select,
      check,
      row,
      note,
      section,
      pairs,
      form,
      heading,
      literal,
      parseValue
    } = B,
    { $ } = K;
  function install(e) {
    const { ui, actions: A, changes: C, edit, toast } = e,
      root = $('#sb-right');
    const caps = () => [['', '未关联'], ...pairs(e.s.items)];
    const states = () => pairs(e.sc.states);
    const nameField = (r) => field('name', '名称', r.name, 'text', '', 'required');
    const notes = (r) => area('notes', '备注', r.notes);
    const danger = (cmd, label, v = '') => btn(cmd, label, 'remove', v, 'danger');
    const ref = (r, label = '关联对象') =>
      (r.capsuleRef ? btn('showPending', '待解析 · ' + r.capsuleRef.name, 'link') : '') +
      row(
        select('capsuleId', label, caps(), r.capsuleId || ''),
        ib('promote', 'capsule', '将局部内容新建为胶囊')
      );
    function target() {
      if (ui.detail === 'plan') return ['behaviorPlans', e.plan];
      if (ui.detail === 'machine') return ['machines', e.machine];
      if (ui.detail === 'input') return ['behaviorInputs', e.sc.inputMap.get(ui.inputId)];
      if (e.nodes.length) return ['states', e.nodes[0]];
      if (e.edges.length) return ['transitions', e.edges[0]];
      if (e.mark) return ['behaviorMarks', e.mark];
      return ['behaviorPlans', e.plan];
    }
    function plan() {
      const p = e.plan;
      if (!p)
        return (
          '<div class="sb-pad">' +
          note('在胶囊库中选择巡游鱼、机关或其他对象，可以直接为它新建方案。') +
          btn('tab', '打开胶囊库', 'capsule', 'caps') +
          '</div>'
        );
      const uses = e.linked
        .map((b) =>
          b.capsuleRef
            ? row(
                btn('showPending', '待解析 · ' + b.capsuleRef.name, 'link'),
                ib('unlink', 'close', '解除关联', b.id)
              )
            : row(
                btn('subject', e.caps.get(b.capsuleId).title, 'capsule', b.capsuleId, 'ld-truncate'),
                b.primary ? '<small>默认</small>' : btn('default', '设为默认', '', b.id),
                ib('unlink', 'close', '解除关联', b.id)
              )
        )
        .join('');
      return (
        section(
          '方案信息',
          nameField(p) +
            select('mainId', '主要入口', [['', '未设置'], ...pairs(e.machines)], p.mainId || '') +
            notes(p) +
            row(btn('settings', '行为设置', 'sliders'), btn('settings', '版本与派生', 'layers', 'versions')) +
            btn('settings', '行为组合与通道', 'layers', 'behaviorBindings') +
            row(btn('copyPlan', '复制方案', 'copy'), btn('newMachine', '新建状态图', 'add'))
        ) +
        section(
          '行为主体 · ' + e.linked.length,
          (uses || note('可以先设计规则，稍后再关联主体。')) + btn('attach', '关联胶囊', 'link')
        ) +
        section(
          '文件与协作',
          row(btn('export', '导出方案', 'json'), btn('task', 'AI 任务', 'event')) +
            row(btn('import', '导入 JSON'), btn('sample', '沉船示例'))
        ) +
        '<div class="sb-pad">' +
        danger('deletePlan', '移除方案') +
        '</div>'
      );
    }
    function subject() {
      const subject = e.caps.get(ui.subject);
      if (!subject) return plan();
      const owned = e.d.behaviorBindings.filter((b) => b.capsuleId === ui.subject);
      const others = e.d.behaviorPlans.filter((p) => !owned.some((b) => b.planId === p.id));
      return (
        section(
          subject.title,
          note('同一方案的修改会作用于所有关联主体。') +
            owned
              .map((b) =>
                row(
                  btn(
                    'boundPlan',
                    B.find(e.d.behaviorPlans, b.planId).name,
                    'route',
                    b.planId,
                    'ld-truncate ' + on(ui.planId === b.planId)
                  ),
                  b.primary ? '<small>默认</small>' : btn('default', '设为默认', '', b.id),
                  ib('unlink', 'close', '解除关联', b.id)
                )
              )
              .join('') +
            (others.length
              ? row(select('available', '未关联方案', pairs(others), ui.planId), btn('linkPlan', '关联', 'link'))
              : '') +
            row(primary('newPlan', '新建方案', 'add'), btn('locateCap', '源胶囊', 'pin', ui.subject))
        ) +
        section(
          '行为引用',
          B.usage(e.d, ui.subject).length
            ? btn('inputRefs', '查找所有引用', 'link', ui.subject)
            : note('尚未在方案中引用。')
        )
      );
    }
    function levelDetails(o) {
      const L = window.LD,
        item = e.caps.get(o.capsuleId),
        level = e.s.levelDesign;
      const patrol = level.patrols.find((a) => a.objectId === o.id);
      const route = B.find(level.routes, patrol?.routeId);
      const ranges = L.rangeList(o, item).map((a) => a.name || a.id);
      const attrs = L.attrsFor(o, item).map((a) => {
        const value = L.attrValue(o, a),
          own = Object.hasOwn(o.attrs || {}, a.key);
        const text = a.type === 'capsule' ? e.caps.get(value)?.title || value : B.fmt(value);
        return note(a.key + ' · ' + text + (a.unit ? ' ' + a.unit : '') + (own ? '（本实例）' : '（继承）'));
      });
      if (!route && !ranges.length && !attrs.length) return '';
      return section(
        '关卡配置',
        (route ? note('巡逻路线 · ' + route.name) : '') +
          (ranges.length ? note('作用范围 · ' + ranges.join('、')) : '') +
          attrs.join('')
      );
    }
    function instance() {
      const o = e.instance;
      if (!o) return subject();
      const { local, plan: p, machine: m, values, inherited } = B.effective(e.s, o);
      const available = e.d.behaviorBindings
        .filter((b) => b.capsuleId === o.capsuleId)
        .map((b) => B.find(e.d.behaviorPlans, b.planId));
      const controls = available.length
        ? select(
            'instancePlan',
            '使用方案',
            [['', '继承 · ' + B.find(e.d.behaviorPlans, inherited)?.name], ...pairs(available)],
            local?.planId || ''
          ) +
          (m
            ? select(
                'instanceInitial',
                '初始状态',
                [
                  ['', '继承 · ' + (B.find(e.d.states, m.initialId)?.name || '未设置')],
                  ...pairs(e.d.states.filter((n) => n.machineId === m.id))
                ],
                local?.initialId || ''
              )
            : '')
        : '';
      const inputs = e.d.behaviorInputs.filter((i) => i.planId === p?.id && i.kind !== 'event');
      return (
        section(
          o.name || e.caps.get(ui.subject).title,
          controls +
            (p
              ? note(
                  '生效方案 · ' +
                    B.activePlans(e.s, o)
                      .map((p) => p.name)
                      .join('、')
                ) + btn('instanceCombination', '调整本实例组合', 'sliders')
              : note('这枚胶囊还没有关联方案。')) +
            row(
              btn('details', '管理主体方案', 'link', 'subject'),
              ui.origin === 'level' ? btn('return', '返回关卡', 'back') : ''
            )
        ) +
        (p ? e.jointPanel(o, local) : '') +
        (inputs.length
          ? section(
              '实例参数',
              inputs
                .map((i) => {
                  if (i.scope === 'attribute')
                    return note(
                      i.name +
                        ' · ' +
                        B.fmt(values.get(i.id)) +
                        '（' +
                        (B.attribute(e.s, i, o).source || '缺少属性') +
                        '）'
                    );
                  if (['public', 'shared'].includes(i.scope)) return note(i.name + ' · ' + B.scopes[i.scope]);
                  const own = local?.values?.some((a) => a.inputId === i.id);
                  return row(
                    literal('instanceValue', i.name, i, values.get(i.id), i.id),
                    own ? ib('inherit', 'reset', '恢复继承', i.id) : '<small>继承</small>'
                  );
                })
                .join('')
            )
          : '') +
        section(
          '本实例覆盖',
          local ? btn('resetInstance', '恢复全部继承', 'reset') : note('当前全部继承胶囊方案。')
        ) +
        levelDetails(o) +
        note('单步推演使用本实例的初始状态和参数。位置和路线请在关卡中修改。')
      );
    }
    function machine(m) {
      return (
        section(
          B.chartNames[B.chartType(m)],
          nameField(m) +
            field('folder', '目录', m.folder) +
            check('favorite', '收藏此图', m.favorite) +
            (e.view
              ? e.view.options()
              : select('initialId', '初始状态', [['', '未设置'], ...states()], m.initialId)) +
            (['tree', 'rules'].includes(m.kind)
              ? select('sampling', '更新方式', Object.entries(B.sampling), m.sampling || 'reactive') +
                (m.sampling === 'interval'
                  ? field('interval', '每隔（秒）', m.interval ?? 1, 'number', '', 'min="0.000001"')
                  : '')
              : '') +
            (e.plan.mainId === m.id ? note('这是方案的主要入口。') : btn('setMain', '设为主要入口', 'pin')) +
            row(btn('reorder', '前移', 'up', '-1'), btn('reorder', '后移', 'down', '1')) +
            notes(m)
        ) +
        e.ports(m) +
        (!e.view
          ? section(
              '画布标记',
              row(
                btn('addMark', '注释', 'text', 'note'),
                btn('addMark', '分区', 'region', 'zone'),
                btn('addMark', '书签', 'bookmark', 'bookmark')
              )
            )
          : '') +
        '<div class="sb-pad">' +
        btn('cloneChart', '复制为独立图', 'copy') +
        danger('deleteMachine', '移除' + B.chartNames[B.chartType(m)]) +
        '</div>'
      );
    }
    function input(a) {
      return (
        section(
          B.inputLabels[a.kind],
          nameField(a) +
            (a.kind === 'event'
              ? note('触发来源 · ' + B.topics[a.topic || 'custom']) +
                btn('settings', '事件参数', 'sliders', 'behaviorEventFields')
              : note(B.scopes[a.scope || 'parameter'] + (a.unit ? ' · ' + a.unit : '')) +
                (a.scope === 'attribute'
                  ? note('读取属性 · ' + (a.attrKey || '未指定'))
                  : literal('defaultValue', '默认值', a, a.value))) +
            btn('inputEdit', a.kind === 'event' ? '编辑事件' : '编辑参数与范围', 'sliders', a.id) +
            ref(a, '来源胶囊') +
            notes(a) +
            btn('inputRefs', '查找引用', 'link', a.id)
        ) +
        '<div class="sb-pad">' +
        danger('deleteInput', '移除' + B.inputLabels[a.kind], a.id) +
        '</div>'
      );
    }
    function state(n) {
      const sc = e.sc,
        initial = n.id === e.machine.initialId;
      const next = (sc.outgoing.get(n.id) || [])
        .map((t) =>
          B.entry(
            'inspectLine',
            t.id,
            B.trigger(sc, t) + ' → ' + sc.stateMap.get(t.to).name,
            window.LD.icon('arrow'),
            String(t.priority ?? 50)
          )
        )
        .join('');
      return (
        section(
          '基本信息',
          nameField(n) +
            row(
              check('initial', '初始', initial),
              check('final', '结束', n.final),
              check('draft', '待完善', n.draft)
            ) +
            ref(n) +
            area('description', '设计说明', n.description)
        ) +
        section(
          '转换 · ' + (sc.outgoing.get(n.id)?.length || 0),
          next + row(btn('connectFrom', '添加转换', 'line', n.id), btn('timer', '超时转换', 'clock', n.id))
        ) +
        ['enter', 'during', 'exit', 'interrupt'].map((when) => e.steps(n.id, when)).join('') +
        e.nested(n) +
        section(
          '显示与引用',
          row(check('locked', '锁定位置', n.locked), check('expanded', '详细显示', n.expanded)) + notes(n),
          false
        ) +
        config()
      );
    }
    function edge(t) {
      const bends = t.bends || [];
      return (
        section(
          '转换规则',
          select('from', '起始状态', states(), t.from, t.id) +
            select('to', '目标状态', states(), t.to, t.id) +
            e.edgeFields(t) +
            row(check('draft', '待完善', t.draft), btn('quick', '展开编辑', 'sliders', t.id))
        ) +
        section(
          '条件与随机',
          btn('settings', '管理条件组', 'sliders', 'behaviorConditions') +
            btn('edgeChance', '概率与冷却', 'clock', t.id),
          false
        ) +
        e.steps(t.id, 'effect') +
        section(
          '关联与连线',
          ref(t, '条件引用') +
            field('curve', '曲线偏移', t.curve || 0, 'number') +
            row(btn('tool', '添加折点', 'point', 'bend'), btn('clearBends', '清除折点', 'reset')) +
            bends
              .map(([x, y], i) =>
                row(
                  field('bendX', 'X', x, 'number', i),
                  field('bendY', 'Y', y, 'number', i),
                  ib('dropBend', 'close', '移除折点', i)
                )
              )
              .join('') +
            notes(t),
          false
        ) +
        config()
      );
    }
    function config() {
      const [k] = target();
      return (
        section(
          '配置',
          row(
            btn('copyProps', '复制配置', 'copy'),
            ...(ui.props?.kind === k ? [btn('applyProps', '粘贴配置')] : []),
            btn('defaults', '恢复默认', 'reset')
          ) + note('来自「' + e.plan.name + ' / ' + e.machine.name + '」。调整方案会更新所有使用方。'),
          false
        ) +
        '<div class="sb-pad">' +
        row(btn('duplicate', '创建副本', 'copy'), danger('remove', '移除')) +
        '</div>'
      );
    }
    function batch() {
      const list = e.nodes.length ? e.nodes : e.edges;
      const control = (name, label, type = 'bool') => {
        const values = new Set(list.map((a) => (type === 'bool' ? !!a[name] : (a[name] ?? 50))));
        if (type === 'bool')
          return select(
            'batch',
            label,
            [
              ['', '不同取值'],
              ['true', '是'],
              ['false', '否']
            ],
            values.size > 1 ? '' : String([...values][0]),
            name
          );
        return field(
          'batchNumber',
          label,
          values.size > 1 ? '' : [...values][0],
          'number',
          name,
          'placeholder="不同取值"'
        );
      };
      return (
        section(
          '批量编辑 · ' + list.length + ' 项',
          control('draft', '待完善') +
            (e.nodes.length
              ? control('locked', '锁定位置') + control('final', '结束状态') + control('expanded', '详细显示')
              : control('priority', '优先级', 'number') +
                e.eventField('batchEvent', '改为事件', '') +
                select('batchTarget', '改为目标', [['', '保持不变'], ...states()], '') +
                select('batchCondition', '改为条件', [['', '保持不变'], ...B.conditionKinds], '')) +
            row(btn('duplicate', '复制', 'copy'), danger('remove', '移除'))
        ) +
        (e.nodes.length
          ? section(
              '整理选区',
              row(btn('arrange', '左对齐', '', 'alignx'), btn('arrange', '顶对齐', '', 'aligny')) +
                row(btn('arrange', '水平等距', '', 'spacex'), btn('arrange', '垂直等距', '', 'spacey')) +
                btn('addMark', '创建分区', 'region', 'zone')
            )
          : '')
      );
    }
    function mark(m) {
      return section(
        '画布标记',
        nameField(m) +
          notes(m) +
          field('color', '颜色', m.color || '#2563eb', 'color') +
          (m.kind !== 'bookmark'
            ? row(
                field('w', '宽度', m.w || 210, 'number', '', 'min="50"'),
                field('h', '高度', m.h || 92, 'number', '', 'min="35"')
              )
            : '') +
          (m.kind === 'zone'
            ? row(check('collapsed', '折叠分区', m.collapsed), note((m.members?.length || 0) + ' 个状态'))
            : '') +
          danger('remove', '移除标记')
      );
    }
    function inspector() {
      let [k, r] = target();
      const many = !ui.detail && (e.nodes.length > 1 || e.edges.length > 1);
      const kind = ui.detail === 'subject' || ui.detail === 'instance' ? ui.detail : k;
      const custom = e.view && !ui.detail;
      const label = custom
        ? B.labels[e.chartKind] || B.chartNames[B.chartType(e.machine)]
        : many
          ? '多选'
          : { subject: '行为主体', instance: '实例配置' }[kind] || B.labels[k];
      let html = custom
        ? e.view.inspector(e.chartItem)
        : kind === 'instance'
          ? instance()
          : kind === 'subject'
            ? subject()
            : !r
              ? plan()
              : many
                ? batch()
                : (
                    {
                      behaviorPlans: plan,
                      machines: machine,
                      behaviorInputs: input,
                      states: state,
                      transitions: edge,
                      behaviorMarks: mark
                    }[k] || plan
                  )(r);
      const path = !e.plan
        ? ''
        : row(
            btn('details', '方案', 'layers', 'plan', 'sb-plain ' + on(!custom && kind === 'behaviorPlans')),
            e.machine ? btn('details', '图', 'route', 'machine', 'sb-plain ' + on(kind === 'machines')) : '',
            e.instance
              ? btn('details', '实例', 'pin', 'instance', 'sb-plain ' + on(kind === 'instance'))
              : ui.subject
                ? btn('details', '主体', 'capsule', 'subject', 'sb-plain ' + on(kind === 'subject'))
                : '',
            e.chosen || e.view
              ? btn('auto', e.view && !e.chartItem ? '编辑' : '选中项', '', '', 'sb-plain ' + on(!ui.detail))
              : ''
          );
      const title = heading(
        label,
        (e.plan ? ib('filter', 'search', '搜索属性') : '') + ib('dismiss', 'close', '完成', '', 'sb-mini')
      );
      const header =
        '<div class="sb-pad sb-fixed">' +
        title +
        path +
        (ui.filterOpen ? field('filter', '筛选', ui.filter, 'search') : '') +
        '</div>';
      const originKind = custom ? e.chartKind : k,
        original = custom ? e.chartItem : r;
      if (original?.baseId && !many && !['instance', 'subject'].includes(kind))
        html = e.originBar(originKind, original) + html;
      if (e.plan && e.linked.length > 1 && !['instance', 'subject'].includes(kind))
        html = '<p class="sb-shared">共用方案 · ' + e.linked.length + ' 个主体</p>' + html;
      e.replace(root, header + '<div class="sb-scroll" data-scroll>' + html + '</div>', e.identity());
      filter();
    }
    function filter() {
      const q = ui.filterOpen && ui.filter.trim();
      for (const el of root.querySelectorAll('details')) {
        el.hidden = !!q && !el.innerText.includes(q) && !el.textContent.includes(q);
        if (q && !el.hidden) el.open = true;
      }
    }
    root.oninput = (ev) => {
      if (ev.target.name === 'filter') {
        ui.filter = ev.target.value;
        filter();
      }
    };
    const update = (fn) => {
      const [k, r] = target();
      if (!r) return;
      return edit((d) => fn(B.find(d[k], r.id), d, k));
    };
    for (const key of [
      'notes',
      'name',
      'favorite',
      'folder',
      'primary',
      'description',
      'draft',
      'locked',
      'expanded',
      'final',
      'seconds',
      'priority',
      'order',
      'capsuleId',
      'initialId',
      'mainId',
      'sampling',
      'interval',
      'linkId',
      'child',
      'entryId',
      'history',
      'result',
      'retain',
      'folded',
      'curve',
      'w',
      'h',
      'color',
      'collapsed'
    ])
      C[key] = (v) =>
        update((r, d, k) => {
          if (key === 'name') {
            v = v.trim();
            if (!v) throw Error('请填写名称');
            if (k === 'behaviorInputs' && e.sc.inputs.some((i) => i.id !== r.id && i.name === v))
              throw Error('此名称已被占用');
          }
          if (key === 'linkId' || (key === 'child' && !v)) {
            if (key === 'linkId') {
              delete r.chartRef;
              delete r.child;
            }
            delete r.entryId;
            delete r.history;
            for (const t of d.transitions) if (t.to === r.id) delete t.entryId;
          }
          r[key] = v;
        });
    const changeInstance = (fn) =>
      edit((d, s) => {
        const local = B.effective(s, e.instance).local || {};
        B.override(s, e.instance, fn(local));
      });
    const changeMany = (k, v) =>
      edit((d) => {
        for (const n of d.states) if (ui.ids.has(n.id)) n[k] = v;
        for (const t of d.transitions) if (ui.lines.has(t.id)) t[k] = v;
      });
    Object.assign(C, {
      defaultValue: (v) => update((i) => (i.value = parseValue(i, v))),
      initial: (v) => edit((d) => (B.find(d.machines, ui.machineId).initialId = v ? e.nodes[0].id : '')),
      instancePlan: (v) => {
        const a = B.effective(e.s, e.instance);
        const commit = () => {
          const samePlan = a.plan?.id === (v || a.inherited);
          changeInstance((r) => ({ ...(samePlan ? r : { walk: r.walk }), planId: v }));
          const effective = B.effective(e.s, e.instance);
          ui.planId = effective.plan?.id;
          ui.machineId = effective.machine?.id;
          e.draw();
        };
        if ((v || a.inherited) !== a.plan?.id && (a.local?.values?.length || a.local?.initialId)) {
          root.querySelector('[name=instancePlan]').value = a.local.planId || '';
          form(
            '切换实例方案',
            note('会清除本实例在原方案中的参数和初始状态覆盖。可一次撤销。'),
            commit,
            '切换方案'
          );
        } else commit();
      },
      instanceInitial: (v) => changeInstance((r) => ({ ...r, initialId: v })),
      instanceValue: (v, id) =>
        changeInstance((r) => ({
          ...r,
          values: [
            ...(r.values || []).filter((a) => a.inputId !== id),
            { inputId: id, value: parseValue(B.find(e.d.behaviorInputs, id), v) }
          ]
        })),
      batch: (v, k) => {
        if (v) changeMany(k, v === 'true');
      },
      batchNumber: (v, k) => changeMany(k, v),
      batchTarget: (v) => {
        if (v) changeMany('to', v);
      },
      batchCondition: (v) => {
        if (v) e.edgeEdit((t) => e.changeCondition(t, v));
      },
      batchEvent: (v) => {
        if (v)
          e.edgeEdit((t, d) => {
            t.trigger = 'event';
            delete t.seconds;
            delete t.secondsId;
            t.eventId = B.event(d, ui.planId, v);
          });
      },
      bendX: (v, i) => update((r) => (r.bends[i][0] = v)),
      bendY: (v, i) => update((r) => (r.bends[i][1] = v))
    });
    const props = (k, r) => {
      const keys =
        k === 'states'
          ? ['final', 'draft', 'description', 'expanded', 'capsuleId', 'notes']
          : [
              'trigger',
              'eventId',
              'condition',
              'inputId',
              'op',
              'compareId',
              'value',
              'priority',
              'seconds',
              'secondsId',
              'draft',
              'capsuleId',
              'description',
              'notes'
            ];
      return Object.fromEntries(keys.map((key) => [key, r[key]]));
    };
    Object.assign(A, {
      auto: () => {
        ui.detail = '';
        e.render();
      },
      filter: () => {
        ui.filterOpen = !ui.filterOpen;
        ui.filter = '';
        e.render();
        root.querySelector('[name=filter]')?.focus();
      },
      promote: () => {
        const [k, r] = target();
        e.capsuleForm(
          '新建胶囊并引用',
          (d, id) => {
            B.find(d[k], r.id).capsuleId = id;
          },
          r.name || r.description || ''
        );
      },
      boundPlan: (id) => {
        e.goto(id);
        A.details('subject');
      },
      linkPlan: () => A.bindPlan(root.querySelector('[name=available]').value),
      inherit: (id) => changeInstance((r) => ({ ...r, values: r.values.filter((a) => a.inputId !== id) })),
      resetInstance: () => {
        changeInstance(() => ({}));
        ui.planId = B.defaultPlan(e.d, ui.subject);
        ui.machineId = '';
        e.draw();
      },
      setMain: () => edit((d) => (B.find(d.behaviorPlans, ui.planId).mainId = ui.machineId)),
      deleteInput: (id) => e.remove({ behaviorInputs: new Set([id]) }),
      deletePlan: () => e.remove({ behaviorPlans: new Set([ui.planId]) }),
      deleteMachine: () => e.remove({ machines: new Set([ui.machineId]) }),
      reorder: (delta) =>
        edit((d) => {
          const list = B.ordered(d.machines.filter((m) => m.planId === ui.planId)),
            i = list.findIndex((r) => r.id === ui.machineId);
          list.splice(Math.min(list.length - 1, Math.max(0, i + Number(delta))), 0, list.splice(i, 1)[0]);
          list.forEach((m, j) => (m.order = j));
        }),
      timer: (id) => {
        form(
          '添加超时转换',
          field('seconds', '等待秒数', 5, 'number', '', 'min="0" required') +
            select('to', '目标状态', states(), e.sc.states.find((n) => n.id !== id)?.id),
          (v) => {
            edit((d) => {
              const t = B.transition(d, e.sc.stateMap.get(id), e.sc.stateMap.get(v.to), {
                trigger: 'timeout',
                seconds: +v.seconds
              });
              ui.ids.clear();
              ui.lines = new Set([t.id]);
              ui.detail = '';
            });
          },
          '添加'
        );
      },
      connectFrom: (id) => {
        e.tool('connect');
        ui.from = id;
        e.render();
      },
      clearBends: () =>
        update((r) => {
          delete r.bends;
          delete r.curve;
        }),
      dropBend: (i) => update((r) => r.bends.splice(+i, 1)),
      copyProps: () => {
        const [kind, r] = target();
        ui.props = { kind, planId: ui.planId, data: props(kind, r) };
        e.render();
        toast('已复制当前配置');
      },
      applyProps: () => {
        if (ui.props.planId !== ui.planId && ui.props.kind === 'transitions')
          return toast('跨方案请使用连同依赖一起复制');
        update((r, d, k) => {
          for (const [key, v] of Object.entries(ui.props.data))
            if (v === undefined) delete r[key];
            else r[key] = v;
        });
      },
      defaults: () =>
        form(
          '恢复默认配置',
          note('将清除所选项的自定义规则、关联和备注，保留名称、位置、步骤及转换端点。'),
          () => {
            update((r, d, k) => {
              for (const key of Object.keys(props(k, r))) delete r[key];
              if (k === 'transitions') Object.assign(r, { trigger: 'event', priority: 50, condition: 'always' });
            });
          },
          '恢复默认'
        )
    });
    e.inspector = inspector;
  }
  B.modules.push(install);
})();
