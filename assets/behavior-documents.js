'use strict';
(() => {
  const B = window.SB;
  const value = (v) =>
    v == null
      ? ''
      : typeof v === 'object'
        ? JSON.stringify(v)
        : typeof v === 'boolean'
          ? v
            ? '是'
            : '否'
          : String(v);
  const join = (...values) =>
    values
      .filter((v) => v !== null && v !== undefined && v !== '')
      .map(value)
      .join(' · ');
  const seconds = (n) => (n == null ? '' : n + ' 秒');
  const brief = (r, omit = [], format = value) =>
    Object.entries(r)
      .filter(
        ([k]) =>
          !['id', 'baseId', 'ownFields', 'planId', 'machineId', 'notes', 'name', 'order', ...omit].includes(k)
      )
      .map(([k, v]) => (B.taskLabels?.[k] || B.fieldNames?.[k] || k) + ' ' + format(v, k))
      .join('，');
  const schedule = (a, b) => (b.priority ?? 50) - (a.priority ?? 50) || B.byOrder(a, b);
  function tableView(d, m, items) {
    const names = new Map([...d.behaviorInputs, ...d.machines, ...items].map((a) => [a.id, a.name || a.title]));
    const rows = B.rows(d, 'behaviorRows', m.id),
      columns = B.rows(d, 'behaviorColumns', m.id);
    const cells = new Map(rows.map((r) => [r.id, new Map()]));
    for (const c of d.behaviorCells) if (c.machineId === m.id) cells.get(c.rowId)?.set(c.columnId, c);
    const read = (r, c) => B.cellText(cells.get(r.id)?.get(c.id), names);
    return { rows, columns, read };
  }
  function deliverySections(a) {
    const d = a.behavior,
      own = B.owners(d);
    const idx = Object.fromEntries(
      [...B.collections, 'items'].map((k) => [k, B.byId(k === 'items' ? a.items : d[k])])
    );
    const lookup = (k, id) => {
      const r = idx[k]?.get(id);
      return r?.name || r?.title || id || '';
    };
    const chart = (id) => lookup('machines', id),
      plan = (id) => lookup('behaviorPlans', id),
      state = (id) => lookup('states', id),
      input = (id) => lookup('behaviorInputs', id),
      cap = (id) => lookup('items', id);
    const refs = new Map();
    for (const k of [...B.collections, 'items'])
      for (const [id, r] of idx[k]) if (r.name || r.title) refs.set(id, r.name || r.title);
    const short = (r, skip) =>
      brief(r, skip, (v, k) => {
        const values = {
          role: { in: '输入', out: '输出' },
          op: B.operators,
          kind: { ...B.valueKinds, ...B.senseKinds, ...B.operations },
          operator: B.predicateKinds,
          scope: B.scopes
        };
        if (typeof v === 'string')
          return values[k]?.[v] || ((k.endsWith('Id') || k === 'parent') && refs.get(v)) || v;
        if (Array.isArray(v)) return v.map((a) => refs.get(a) || value(a)).join('、');
        return value(v);
      });
    const sections = new Map();
    function add(title, k, r, name, detail, owner = own.plan(k, r), machine = own.chart(k, r)) {
      if (!sections.has(title)) sections.set(title, []);
      sections.get(title).push({
        k,
        id: r.id || '',
        plan: plan(owner),
        chart: chart(machine),
        name: name || B.labels[k] || '',
        detail: join(detail, r.notes && '备注 · ' + r.notes),
        planId: owner,
        machineId: machine
      });
    }
    add(
      '概述',
      'summary',
      {},
      a.name,
      join(
        d.behaviorPlans.length + ' 份方案',
        d.machines.length + ' 张图',
        d.states.length + ' 个状态',
        d.transitions.length + ' 条转换',
        a.reuse === 'linked' ? '保留继承与覆盖' : '使用生效值'
      )
    );
    add(
      '概述',
      'summary',
      {},
      '执行次序',
      '先比较转换优先级，同级先检查深层状态，再按顺序执行。行为树按子节点次序执行，规则表按命中策略取结果。计时单位为秒。'
    );
    for (const text of a.notices) add('概述', 'summary', {}, '依赖与限制', text);
    for (const p of d.behaviorPlans)
      add(
        '方案与主体',
        'behaviorPlans',
        p,
        p.name,
        join(
          '入口 · ' + (chart(p.mainId) || p.chartRef?.name || '待设'),
          p.baseId ? '继承 ' + plan(p.baseId) : '',
          short(p, ['mainId', 'chartRef'])
        )
      );
    for (const r of d.behaviorBindings)
      add(
        '方案与主体',
        'behaviorBindings',
        r,
        cap(r.capsuleId) || r.capsuleRef?.name,
        join(r.primary ? '默认方案' : '可选方案', r.capsuleId)
      );
    for (const r of a.lineage)
      add(
        '复用与覆盖',
        'lineage',
        r,
        plan(r.planId),
        (a.reuse === 'linked' ? '继承自' : '生效内容来自') + ' · ' + r.parentName
      );
    for (const k of B.inheritedKinds)
      for (const r of d[k])
        if (r.ownFields?.length)
          add(
            '复用与覆盖',
            k,
            r,
            r.name || B.labels[k],
            '覆盖 ' + r.ownFields.map((f) => B.fieldNames?.[f] || B.taskLabels?.[f] || f).join('、')
          );
    for (const m of d.machines) {
      const kind = B.chartType(m),
        sc = B.scene(d, m.id);
      add(
        '图表与入口',
        'machines',
        m,
        m.name,
        join(
          B.chartNames[kind],
          kind === 'state' ? '初始状态 · ' + (state(m.initialId) || m.chartRef?.name || '待设') : '',
          kind === 'rules' ? B.ruleModes[m.policy || 'first'] : '',
          kind === 'sequence' ? (m.timing === 'exact' ? '精确时序' : '按次序') : ''
        )
      );
      for (const r of sc.states)
        add(
          '状态与子行为',
          'states',
          r,
          r.name,
          join(
            m.initialId === r.id ? '初始状态' : '',
            r.final ? '结束状态' : '',
            r.linkId ? (r.child ? '子状态 ' : '子图 ') + chart(r.linkId) : '',
            r.history &&
              '恢复 ' + ({ deep: '全部子状态', shallow: '上级状态', none: '初始状态' }[r.history] || r.history),
            cap(r.capsuleId),
            r.description,
            r.draft ? '待完善' : ''
          )
        );
      for (const r of sc.transitions.slice().sort(schedule))
        add(
          '转换表',
          'transitions',
          r,
          state(r.from) + ' → ' + state(r.to),
          join(
            B.trigger(sc, r),
            B.condition(sc, r),
            '优先级 ' + (r.priority ?? 50),
            '顺序 ' + (r.order ?? 0),
            r.entryId && '入口 ' + state(r.entryId),
            r.cooldown && '冷却 ' + seconds(r.cooldown),
            r.description
          )
        );
      for (const r of sc.steps) {
        const t = idx.transitions.get(r.transitionId);
        const at = t ? state(t.from) + ' → ' + state(t.to) : state(r.stateId);
        add(
          '执行步骤',
          'behaviorSteps',
          r,
          join(at, B.phases[r.when], r.order),
          join(
            B.operations[r.kind] || r.kind,
            cap(r.capsuleId),
            r.text,
            chart(r.targetId),
            input(r.inputId),
            short(r, ['kind', 'text', 'when', 'stateId', 'transitionId', 'capsuleId', 'targetId', 'inputId'])
          )
        );
      }
      if (kind === 'tree')
        for (const r of B.rows(d, 'behaviorNodes', m.id))
          add(
            '行为树',
            'behaviorNodes',
            r,
            r.name,
            join(
              B.palette[r.nodeType]?.[0],
              r.parentId ? '父节点 ' + lookup('behaviorNodes', r.parentId) : '根节点',
              '顺序 ' + r.order,
              chart(r.targetId),
              short(r, ['parentId', 'nodeType', 'targetId', 'x', 'y', 'folded'])
            )
          );
      if (kind === 'rules') {
        const { rows, columns, read } = tableView(d, m, a.items);
        for (const r of rows) {
          const show = (c) => c.name + ' ' + read(r, c);
          add(
            '条件与输出',
            'behaviorRows',
            r,
            r.name,
            join(
              '顺序 ' + r.order,
              r.enabled === false ? '停用' : '',
              r.fallback ? '默认行' : '',
              r.priority != null ? '优先级 ' + r.priority : '',
              columns
                .filter((c) => c.role === 'in')
                .map(show)
                .join('，') +
                ' → ' +
                columns
                  .filter((c) => c.role !== 'in')
                  .map(show)
                  .join('，')
            )
          );
        }
      }
      if (kind === 'sequence') {
        const { rows } = B.timeline(d, m.id);
        for (const r of rows)
          add(
            '时序消息',
            'behaviorMessages',
            r,
            r.name,
            join(
              B.messageTypes[r.kind],
              [lookup('behaviorActors', r.fromId), lookup('behaviorActors', r.toId)].filter(Boolean).join(' → '),
              seconds(r.start) + ' 至 ' + seconds(r.end),
              input(r.eventId),
              r.text
            )
          );
      }
    }
    for (const r of d.behaviorInputs)
      add(
        r.kind === 'event' ? '事件与参数' : '参数与变量',
        'behaviorInputs',
        r,
        r.name,
        r.kind === 'event'
          ? join(
              '事件',
              B.topics?.[r.topic] || r.topic,
              r.sharedKey && '公共事件标识 ' + r.sharedKey,
              r.capsuleId && cap(r.capsuleId)
            )
          : join(
              B.scopes[r.scope || 'parameter'],
              B.valueKinds[r.kind],
              r.value !== undefined ? '默认值 ' + value(r.value) : '',
              r.unit,
              r.attrKey && '属性 ' + cap(r.capsuleId) + ' / ' + r.attrKey,
              r.sharedKey && '共享名称 ' + r.sharedKey,
              r.choices
            )
      );
    for (const r of d.behaviorEventFields)
      add(
        '事件与参数',
        'behaviorEventFields',
        r,
        join(input(r.eventId), r.name),
        join(B.valueKinds[r.kind], r.required ? '必填' : '可选', value(r.value))
      );
    for (const [k, title] of Object.entries({
      behaviorConditions: '命名条件',
      behaviorChannels: '通道与中断',
      behaviorSenses: '感知与记忆',
      behaviorTargets: '目标选择',
      behaviorTeams: '协作与共享',
      behaviorRandoms: '随机决策',
      behaviorPorts: '调用与返回',
      behaviorArgs: '调用与返回',
      behaviorObjects: '场景对象',
      behaviorSignals: '场景输入',
      behaviorScenes: '独立场景',
      behaviorCases: '验证用例',
      behaviorExpectations: '预期结果'
    }))
      for (const r of d[k]) add(title, k, r, r.name || lookup('behaviorPorts', r.portId), short(r));
    for (const r of a.items)
      add(
        '关联胶囊',
        'items',
        r,
        r.title,
        join(
          r.groupId && a.groups.find((g) => g.id === r.groupId)?.name,
          ...(r.engineRefs || []).map((v) => v.engine + ' · ' + v.key),
          ...r.attrs.map((v) => v.key + ' ' + value(v.value))
        )
      );
    for (const r of a.dependencies.levels)
      add(
        '关卡依赖',
        'level',
        r,
        r.name || r.objectId,
        join(
          '实例 ' + r.objectId,
          r.levelId && '关卡 ' + r.levelId,
          r.routeId && '路线 ' + r.routeId,
          r.patrolId && '巡逻 ' + r.patrolId,
          r.links.length + ' 条联动'
        )
      );
    for (const k of ['behaviorLinks', 'behaviorOverrides'])
      for (const r of d[k]) add('关卡依赖', k, r, r.key || r.objectId, short(r));
    for (const r of a.checks)
      add(
        '检查报告',
        'checks',
        r,
        join(r.level, r.basis, r.category),
        join(r.message, r.review === 'confirm' ? '已确认' : r.review === 'ignore' ? '已忽略' : '')
      );
    for (const r of a.reports)
      for (const x of r.samples)
        add(
          '验证报告',
          'behaviorResults',
          r,
          r.name + ' / ' + x.name,
          join(
            B.verdicts[x.status],
            '种子 ' + x.seed,
            x.first && '首次差异 ' + seconds(x.first.time),
            x.first?.reason
          )
        );
    for (const r of a.records)
      for (const evt of r.events)
        add('推演记录', 'behaviorRecords', r, join(r.name, seconds(evt.time)), join(evt.kind, evt.text));
    for (const r of a.tasks) add('待实现清单', r.kind, r, lookup(r.kind, r.id) || B.labels[r.kind], r.reason);
    if (!a.tasks.length) add('待实现清单', 'summary', {}, '无待接入项', '仅限本次交付范围。');
    return [...sections].map(([title, rows]) => ({ title, rows }));
  }
  const tableHeader = ['方案', '图表', '对象', '说明', '标识'];
  const cells = (r) => [r.plan, r.chart, r.name, r.detail, r.id].map(value);
  function behaviorSheet(a, sections = deliverySections(a)) {
    const rows = [['章节', ...tableHeader]];
    for (const s of sections)
      for (const r of s.rows) {
        const row = [s.title, ...cells(r)];
        // Excel accepts at most 32,767 UTF-16 units per cell. Keep long text readable across continuation rows.
        const chunks = row.map((text) => text.match(/[\s\S]{1,16000}/gu) || ['']);
        for (let i = 0; i < Math.max(...chunks.map((c) => c.length)); i++)
          rows.push(chunks.map((c, j) => c[i] ?? (j === 0 ? '续行' : j === 5 ? row[5] : '')));
      }
    return rows;
  }
  function behaviorCsv(rows) {
    const escape = (text) => {
      const s = value(text);
      const clean = /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(s) || /^[\t\r\n]/.test(s) ? "'" + s : s;
      return '"' + clean.replaceAll('"', '""') + '"';
    };
    return '\uFEFF' + rows.map((row) => row.map(escape).join(',')).join('\r\n') + '\r\n';
  }
  const md = (v) =>
    value(v)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replace(/([\\|\x60*_[\]!])/g, '\\$1')
      .replace(/\r\n?|\n/g, '<br>');
  function behaviorMarkdown(a, sections = deliverySections(a)) {
    const out = [
      '# ' + md(a.name),
      '',
      '## 目录',
      '',
      ...sections.map((s, i) => i + 1 + '. [' + s.title + '](#part-' + (i + 1) + ')')
    ];
    const n = a.density === 'detail' ? 5 : 4;
    for (const [i, s] of sections.entries()) {
      out.push(
        '',
        '<a id="part-' + (i + 1) + '"></a>',
        '',
        '## ' + s.title,
        '',
        '| ' + tableHeader.slice(0, n).join(' | ') + ' |',
        '|' + ' --- |'.repeat(n)
      );
      for (const r of s.rows) out.push('| ' + cells(r).slice(0, n).map(md).join(' | ') + ' |');
    }
    return out.join('\n') + '\n';
  }
  Object.assign(B, { tableView, deliverySections, behaviorSheet, behaviorCsv, behaviorMarkdown });
})();
