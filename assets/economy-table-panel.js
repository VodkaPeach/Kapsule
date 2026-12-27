'use strict';
(() => {
  const E = window.EC,
    { esc } = K;
  const {
    button,
    select,
    line,
    nav,
    field,
    choose,
    raw,
    optional,
    number,
    check,
    duo,
    note,
    details,
    submit,
    pairs,
    blank,
    uid,
    fmt,
    qty,
    parts
  } = E.labUI;
  const commands = (k, key, extra = '') =>
    line(
      extra +
        button('trace', '查看依赖', key, 'ec-link', 'data-k="' + k + '"') +
        button('remove', '删除' + E.labels[k], key, 'ec-danger', 'data-k="' + k + '"')
    );
  const checklist = (rows, name, keys = [], title = 'name') =>
    '<div class="ec-picks">' +
    rows.map((r) => check(name, r[title], keys.includes(r.id), r.id)).join('') +
    '</div>';
  const sel = (rows, title = '选择列') => blank(pairs(rows), title);
  function previewHtml(p) {
    const plan = p.plan;
    const sequence = plan.changes.map((a) => ({
      name: a.label,
      old: a.old,
      next: a.next,
      source: a.current.source || '新值'
    }));
    const start = (p.page || 0) * 60;
    const actions = line(
      button(
        'apply-grid',
        '应用修改',
        '',
        'ec-primary',
        plan.issues.length || (!sequence.length && !plan.additions?.length) ? 'disabled' : ''
      ) + button('close', '取消')
    );
    return {
      title: '核对修改',
      html:
        '<h2>' +
        sequence.length +
        ' 处修改' +
        (plan.additions?.length ? '，新增 ' + plan.additions.length + ' 行' : '') +
        '</h2>' +
        note(
          '合并 ' +
            plan.duplicate +
            ' 处重复来源，另有 ' +
            plan.affected +
            ' 个实例继承新值。' +
            (plan.unchanged ? '已跳过 ' + plan.unchanged + ' 个相同值。' : '')
        ) +
        (plan.issues.length
          ? '<p class="ec-warn">' +
            esc(plan.issues.length + ' 处冲突或错误，请修正后再应用。') +
            '</p>' +
            plan.issues.slice(0, 12).map(note).join('')
          : '') +
        (plan.missing?.length
          ? details('跳过 ' + plan.missing.length + ' 个空值', plan.missing.slice(0, 40).map(note).join(''))
          : '') +
        actions +
        sequence
          .slice(start, start + 60)
          .map(
            (a) =>
              '<div class="ec-before"><b>' +
              esc(a.name) +
              '</b> <small>' +
              esc(a.source) +
              '</small><p>' +
              esc(fmt(a.old)) +
              ' → ' +
              esc(fmt(a.next)) +
              (typeof a.old === 'number' && a.old !== 0 && typeof a.next === 'number'
                ? '　' + esc(fmt((100 * (a.next - a.old)) / Math.abs(a.old), 2)) + '%'
                : '') +
              '</p></div>'
          )
          .join('') +
        (sequence.length > 60
          ? line(
              button('preview-page', '上一页', -1, '', start ? '' : 'disabled') +
                button('preview-page', '下一页', 1, '', start + 60 < sequence.length ? '' : 'disabled')
            )
          : '')
    };
  }
  parts.push((L) => {
    const {
      v,
      host,
      current,
      data,
      id,
      context,
      open,
      commit,
      center,
      grid,
      state,
      fields,
      forms,
      panels,
      actions
    } = L;
    const table = () => current('ecTables'),
      t = () => context().grid();
    const columns = (key = id('ecTables')) => t().columns.get(key) || [];
    const rows = (key = id('ecTables')) => t().rows.get(key) || [];
    const filterState = () => grid.options();
    const colsAllowed = () =>
      v.d.ecDefinitions.filter(
        (r) =>
          table()?.mode !== 'attributes' ||
          r.role === 'attribute' ||
          v.d.ecBindings.some((b) => b.definitionId === r.id)
      );
    const objectNames = () =>
      v.s.levelDesign.objects
        .filter((o) => o.capsuleId && v.sc.m.items.has(o.capsuleId))
        .map((o) => [
          o.id,
          (o.name || v.sc.m.items.get(o.capsuleId).title) +
            ' · ' +
            (v.s.levelDesign.floors.find((f) => f.id === o.floorId)?.name || o.id)
        ]);
    function cellDetails() {
      const a = grid.cell();
      const name = table()?.name;
      if (!name)
        return {
          title: '数值表',
          html:
            note('独立配置表可直接填写。胶囊属性表与参数对照表读取原有定义。') +
            button('new', '新建数值表', 'ecTables')
        };
      const short = line(
        button('new-row', '加行') + button('new-col', '加列') + button('settings', '表设置', 'ecTables')
      );
      if (!a)
        return {
          title: name,
          html: short + note(E.tableModes[table().mode]) + button('filter', '筛选与显示列')
        };
      const label = E.display(v.sc.m, 'ecRows', a.row);
      const def = a.def || E.definition(v.sc.m, a.col),
        target = a.binding?.id || a.col.definitionId;
      const ref = a.binding ? 'ecBindings' : 'ecDefinitions';
      return {
        title: '单元格',
        html:
          '<h2>' +
          esc(label + ' · ' + a.col.name) +
          '</h2>' +
          (a.error
            ? '<p class="ec-warn">' + esc(a.error) + '</p>'
            : '<p class="ec-reading">' + esc(qty(a.value, a.unit, def.digits)) + '</p>') +
          note((a.source || '未验证') + ' · 业务顺序 ' + a.row.order) +
          (a.expr !== undefined
            ? '<code class="ec-equation">' + esc(v.sc.readable(a.expr)) + '</code>'
            : '') +
          (a.cell?.original ? note('外部原文 ' + a.cell.original) : '') +
          (target ? line(nav(ref, target, a.binding ? '打开属性关联' : '打开数值定义')) : '') +
          line(
            button('batch', '批量调整') +
              button('restore', '恢复继承') +
              button(
                'trace',
                '查看依赖',
                a.cell?.id || a.col.id,
                '',
                'data-k="' + (a.cell ? 'ecCells' : 'ecColumns') + '"'
              )
          ) +
          line(
            button('edit-row', '行设置', a.row.id) +
              button('edit-col', '列设置', a.col.id) +
              button('sort', '升序', a.col.id) +
              button('sort-desc', '降序', a.col.id)
          ) +
          details(
            '整列公式与查表',
            note('以 = 开头输入单格公式。整列公式在「列设置」里修改。排序只改变显示。') +
              line(button('new', '新建查表规则', 'ecQueries') + button('new', '从表创建曲线', 'ecCurves'))
          ) +
          (table().mode === 'attributes'
            ? line(button('new', '新建属性模板', 'ecTemplates') + button('batch-bind', '批量关联属性'))
            : '') +
          details(
            '表格操作',
            short +
              line(
                button('files', '表格文件') +
                  button('filter', '筛选与显示列') +
                  button('copy', '复制数值表', 'ecTables')
              )
          )
      };
    }
    panels.ecTables = (p) => {
      if (!p.name) return cellDetails();
      const a = data('ecTables', p.key) || {};
      return {
        title: p.fresh ? '新建数值表' : '表设置',
        html:
          submit(
            'table',
            field('name', '表名', a.name, 'required autofocus') +
              (a.id ? note(E.tableModes[a.mode]) : choose('mode', '数据来源', E.tableModes, 'config')) +
              field('description', '说明', a.description) +
              check('freeze', '冻结表头和首列', a.freeze !== false) +
              (p.fresh ? number('count', '起始行数，仅独立配置表', 5, 'min="0" max="100000"') : ''),
            p.fresh ? '创建数值表' : '保存修改'
          ) + (a.id ? commands('ecTables', a.id, button('copy', '创建副本', 'ecTables')) : '')
      };
    };
    forms.table = (f) => {
      const p = state.panel,
        tableId = p.key || uid(),
        a = {
          ...(data('ecTables', p.key) || {}),
          id: tableId,
          name: raw(f, 'name'),
          mode: raw(f, 'mode') || data('ecTables', p.key)?.mode,
          freeze: f.has('freeze')
        };
      optional(a, f, 'description');
      const n = Number(f.get('count') || 0);
      E.check(Number.isSafeInteger(n) && n >= 0 && n <= 100000, '行数须为 0 至 100,000 之间的整数');
      commit(
        (s, d) => {
          if (p.fresh) {
            d.ecTables.push(a);
            if (a.mode === 'config')
              for (let i = 1; i <= n; i++) d.ecRows.push({ id: uid(), tableId, order: i });
            state.ids.ecTables = a.id;
            v.view = 'ecTables';
            grid.reset();
          } else
            Object.assign(
              d.ecTables.find((r) => r.id === a.id),
              a,
              { description: a.description || '' }
            );
        },
        p.fresh ? '已创建数值表' : '已保存表设置'
      );
      if (p.fresh) open('column', { fresh: true });
    };
    function expressionFields(col) {
      const symbols = [...v.sc.symbols].filter(
        ([k]) => /^(curve|query|subject):/.test(k) || columns().some((a) => k.endsWith(':' + a.id))
      );
      const list = [
        ['', '插入引用'],
        ['[index]', '当前行序号'],
        ['[first]', '是否第一行'],
        ['[last]', '是否最后一行'],
        ...symbols.map(([key, title]) => [key, title]),
        ...[...v.sc.entries].map(([k, a]) => [k, a.name])
      ];
      return (
        field(
          'formula',
          '整列公式',
          v.sc.readable(col.formula ?? ''),
          'spellcheck="false" data-lab-expression'
        ) +
        select('insert-col', '插入引用', list, '') +
        note('上一行和下一行按业务顺序引用。单格可改写，也可恢复继承。')
      );
    }
    panels.column = (p) => {
      const a = data('ecColumns', p.key) || {},
        config = table().mode === 'config',
        defs = colsAllowed();
      return {
        title: a.id ? '列设置' : '添加列',
        html:
          submit(
            'column',
            field('name', '列名', a.name, 'autofocus ' + (config ? 'required' : '')) +
              (config
                ? duo(choose('type', '类型', E.types, a.type || 'number'), field('unit', '单位', a.unit)) +
                  details(
                    '取值与限制',
                    field('options', '枚举值，用逗号分隔', a.options?.join('，')) +
                      duo(
                        field('min', '最小值', v.sc.readable(a.min ?? '')),
                        field('max', '最大值', v.sc.readable(a.max ?? ''))
                      ) +
                      duo(
                        number('step', '步长', a.step, 'min="0"'),
                        number('digits', '显示小数位', a.digits, 'min="0" max="10"')
                      ) +
                      duo(
                        choose('rounding', '计算取整', E.rounding, a.rounding || 'none'),
                        number('precision', '计算小数位', a.precision, 'min="0" max="10"')
                      )
                  ) +
                  expressionFields(a)
                : choose('definitionId', '已有定义', sel(defs, '选择数值定义'), a.definitionId) +
                  (defs.length ? '' : note('请先在经济模型中创建数值定义或关联胶囊属性。'))) +
              duo(
                number('order', '显示顺序', a.order ?? (columns().at(-1)?.order || columns().length) + 1),
                number('width', '列宽', a.width ?? 144, 'min="82" max="620"')
              ) +
              check('unique', '提示重复键', a.unique) +
              check('hidden', '隐藏列', a.hidden),
            a.id ? '保存列设置' : '添加列'
          ) + (a.id ? commands('ecColumns', a.id) : '')
      };
    };
    fields['insert-col'] = (el) => {
      if (!el.value) return;
      const input = el.closest('form').elements.formula;
      let text = el.value.startsWith('[') ? el.value : v.sc.readable('[' + el.value + ']');
      if (/^(query|curve):/.test(el.value))
        text = (el.value.startsWith('curve:') ? 'sample' : 'lookup') + '(' + text + ', 0)';
      input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
      input.focus();
      el.value = '';
    };
    forms.column = (f) => {
      const key = state.panel.key,
        a = {
          ...(data('ecColumns', key) || {}),
          id: key || uid(),
          tableId: id('ecTables'),
          name: raw(f, 'name'),
          unique: f.has('unique'),
          hidden: f.has('hidden')
        };
      optional(a, f, 'unit type definitionId rounding');
      optional(a, f, 'step width digits precision order', true);
      if (table().mode !== 'config') {
        E.check(a.definitionId, '请选择已有定义');
        a.name ||= data('ecDefinitions', a.definitionId).name;
      }
      for (const key of ['formula', 'min', 'max']) {
        if (raw(f, key)) a[key] = v.sc.bind(raw(f, key));
        else delete a[key];
      }
      if (a.type === 'enum')
        a.options = raw(f, 'options')
          .split(/[,，]/)
          .map((a) => a.trim())
          .filter(Boolean);
      else delete a.options;
      commit(
        (s, d) => {
          if (!key) d.ecColumns.push(a);
          else d.ecColumns[d.ecColumns.findIndex((c) => c.id === key)] = a;
        },
        key ? '已保存列设置' : '已添加列'
      );
    };
    panels.row = (p) => {
      const a = data('ecRows', p.key) || {},
        mode = table().mode;
      const sources = [
        ['', '工程基础'],
        ...v.d.ecModels.map((r) => ['m:' + r.id, r.name + ' · 模型']),
        ...v.d.ecPlans.map((r) => ['p:' + r.id, r.name + ' · 方案'])
      ];
      return {
        title: a.id ? '行设置' : '添加行',
        html:
          submit(
            'row',
            field('name', '行名', a.name, 'autofocus') +
              (mode === 'attributes'
                ? choose('objectId', '关联关卡实例', blank(objectNames(), '基础属性'), a.objectId) +
                  choose(
                    'capsuleId',
                    '胶囊',
                    blank(pairs(v.s.items, 'title'), '沿用实例的胶囊'),
                    a.capsuleId
                  ) +
                  note('选择实例时只修改该实例的覆盖。')
                : mode === 'parameters'
                  ? choose(
                      'source',
                      '取值范围',
                      sources,
                      a.targetModelId ? 'm:' + a.targetModelId : a.planId ? 'p:' + a.planId : ''
                    )
                  : '') +
              number('order', '业务顺序', a.order ?? (rows().at(-1)?.order || 0) + 1, 'required') +
              (!a.id && mode === 'config' ? number('count', '连续添加行数', 1, 'min="1" max="100000"') : ''),
            a.id ? '保存行设置' : '添加行'
          ) + (a.id ? commands('ecRows', a.id) : '')
      };
    };
    forms.row = (f) => {
      const key = state.panel.key,
        tableId = id('ecTables'),
        mode = table().mode,
        order = +f.get('order'),
        count = +(f.get('count') || 1);
      E.check(Number.isInteger(count) && count > 0 && count <= 100000, '行数须为 1 至 100,000 之间的整数');
      const r = { tableId, order };
      optional(r, f, 'name objectId capsuleId');
      if (mode === 'attributes') {
        if (r.objectId) r.capsuleId = t().objects.get(r.objectId).capsuleId;
        E.check(r.capsuleId, '请选择胶囊或关卡实例');
      }
      const source = raw(f, 'source');
      if (source) r[source.startsWith('m:') ? 'targetModelId' : 'planId'] = source.slice(2);
      commit(
        (s, d) => {
          if (key) d.ecRows[d.ecRows.findIndex((a) => a.id === key)] = { ...r, id: key };
          else for (let i = 0; i < count; i++) d.ecRows.push({ ...r, id: uid(), order: order + i });
        },
        key ? '已保存行设置' : '已添加 ' + count + ' 行'
      );
    };
    panels.batch = () => ({
      title: '批量修改',
      html:
        note('已选择 ' + grid.selected().length + ' 格。相同胶囊的同一属性只改一次。') +
        submit(
          'batch',
          choose('operation', '批量操作', E.operationsForCells, 'set') +
            field('value', '数值、首项或以 = 开头的公式', grid.cell()?.raw || '', 'autofocus') +
            number('increment', '公差或公比', 1),
          '预览修改'
        ) +
        line(button('paste-region', '粘贴已复制选区')) +
        submit(
          'paste',
          '<label class="ec-field">粘贴电子表格区域<textarea name="clipboard" rows="3" required></textarea></label>',
          '预览粘贴',
          false
        )
    });
    forms.batch = (f) => {
      const operation = raw(f, 'operation'),
        input = f.get('value'),
        increment = +f.get('increment');
      grid.preview(
        grid.selected().map((a) => ({ ...a, input, operation, increment })),
        true
      );
    };
    forms.paste = (f) => grid.paste(f.get('clipboard'));
    panels.preview = previewHtml;
    panels.audit = () => {
      const audit = filterState().audit,
        issues = audit?.issues || [];
      return {
        title: '数值表和曲线检查',
        html: issues.length
          ? note('显示前 ' + issues.length + ' 处问题。') +
            issues
              .map((r) =>
                nav(
                  r.curveId ? 'ecCurves' : r.rowId ? 'ecRows' : 'ecTables',
                  r.curveId || r.rowId || r.tableId,
                  r.message,
                  'ec-warn ec-link'
                )
              )
              .join('')
          : note('未发现缺失值、重复键、公式错误或曲线异常。')
      };
    };
    panels.filter = () => {
      const g = filterState(),
        keys = sel(columns(), '不限制');
      const tests = {
        contains: '包含',
        eq: '等于',
        ne: '不等于',
        lt: '小于',
        le: '不大于',
        gt: '大于',
        ge: '不小于',
        missing: '未验证'
      };
      return {
        title: '筛选和显示顺序',
        html:
          submit(
            'filter',
            field('search', '搜索行名或值', g.search, 'autofocus') +
              [0, 1, 2]
                .map((i) => {
                  const f = g.filters[i] || {};
                  return details(
                    '条件 ' + (i + 1),
                    duo(choose('col' + i, '列', keys, f.id), choose('op' + i, '比较', tests, f.op)) +
                      field('val' + i, '比较值', f.value),
                    !!f.id || !i
                  );
                })
                .join('') +
              duo(
                choose('sort', '排序', sel(columns(), '业务顺序'), g.sort),
                choose('dir', '方向', { asc: '升序', desc: '降序' }, g.desc ? 'desc' : 'asc')
              ) +
              choose('group', '分组', sel(columns(), '不分组'), g.group) +
              details(
                '显示列',
                checklist(
                  columns(),
                  'visible',
                  columns()
                    .filter((a) => !a.hidden)
                    .map((a) => a.id)
                )
              ),
            '应用筛选'
          ) + button('clear-filter', '清除筛选和排序')
      };
    };
    forms.filter = (f) => {
      const g = filterState(),
        visible = new Set(f.getAll('visible'));
      Object.assign(g, {
        search: raw(f, 'search'),
        sort: raw(f, 'sort'),
        desc: f.get('dir') === 'desc',
        group: raw(f, 'group'),
        folded: new Set(),
        filters: [0, 1, 2]
          .map((i) => ({ id: raw(f, 'col' + i), op: f.get('op' + i), value: f.get('val' + i) }))
          .filter((a) => a.id),
        a: [0, 0],
        b: [0, 0],
        extra: new Set()
      });
      if (columns().some((c) => !!c.hidden === visible.has(c.id)))
        commit((s, d) => {
          for (const a of d.ecColumns) if (a.tableId === id('ecTables')) a.hidden = !visible.has(a.id);
        }, '已更新显示列');
      else {
        L.close();
        L.redraw();
      }
    };
    Object.assign(actions, {
      'new-row': () => open('row', { fresh: true }),
      'new-col': () => open('column', { fresh: true }),
      'edit-row': (key) => open('row', { key }),
      'edit-col': (key) => open('column', { key }),
      'preview-page': (offset) => {
        state.panel.page = (state.panel.page || 0) + Number(offset);
        L.showInspector(true);
      },
      filter: () => open('filter'),
      batch: () => open('batch'),
      restore: () =>
        grid.preview(
          grid.selected().map((a) => ({ ...a, input: null })),
          true
        ),
      sort: (key) => sort(key, false),
      'sort-desc': (key) => sort(key, true),
      'batch-bind': () => open('ecTemplates', { fresh: true, bind: true })
    });
    function sort(key, desc) {
      const g = filterState(),
        row = grid.cell()?.row.id;
      Object.assign(g, { sort: key, desc });
      center();
      grid.focusCell(
        grid.main().rows.findIndex((a) => a.id === row),
        grid.main().cols.findIndex((c) => c.id === key)
      );
    }
    panels.ecTemplates = (p) => {
      const r = data('ecTemplates', p.key) || {};
      const linked = r.capsuleIds || [];
      return {
        title: p.bind ? '批量关联已有属性' : p.fresh ? '新建属性模板' : '属性模板',
        html:
          submit(
            'template',
            (p.bind ? '' : field('name', '模板名称', r.name, 'autofocus required')) +
              '<h4>数值定义</h4>' +
              checklist(v.d.ecDefinitions, 'definitionIds', r.definitionIds || []) +
              '<h4>同时应用到胶囊</h4>' +
              checklist(v.s.items, 'capsuleIds', linked, 'title') +
              (p.bind
                ? ''
                : choose('sync', '新增使用方', { linked: '持续关联', copy: '应用副本' }, 'linked')) +
              note('已有关联与个别取值会保留。取消持续关联不会删除已有属性。外部使用的同名属性请先核对。'),
            '预览关联'
          ) + (r.id ? commands('ecTemplates', r.id) : '')
      };
    };
    forms.template = (f) => {
      const p = state.panel,
        old = data('ecTemplates', p.key),
        caps = f.getAll('capsuleIds'),
        defs = f.getAll('definitionIds');
      E.check(defs.length, '请选择数值定义');
      const r = {
          id: p.key || uid(),
          name: raw(f, 'name'),
          definitionIds: defs,
          capsuleIds: (old?.capsuleIds || []).filter((key) => caps.includes(key))
        },
        linked = f.get('sync') === 'linked';
      const apply = (s, d) => {
        E.bindTemplates(s, r, caps, linked);
        if (!p.bind) {
          if (old) d.ecTemplates[d.ecTemplates.findIndex((a) => a.id === r.id)] = r;
          else d.ecTemplates.push(r);
        }
      };
      const count = E.bindTemplates(
        { items: structuredClone(v.s.items), economy: structuredClone(v.d) },
        structuredClone(r),
        caps,
        linked
      );
      if (
        !confirm('选中 ' + caps.length + ' 枚胶囊，新增 ' + count + ' 处属性关联，已有取值保持不变。继续？')
      )
        return;
      commit(apply, '已新增 ' + count + ' 处属性关联');
    };
    panels.ecQueries = (p) => {
      const q = data('ecQueries', p.key) || {},
        tableId = p.tableId || q.tableId || id('ecTables'),
        choices = sel(columns(tableId));
      return {
        title: '查表规则',
        html:
          submit(
            'query',
            field('name', '规则名称', p.nameInput || q.name, 'required autofocus') +
              select('query-table', '来源表', pairs(v.d.ecTables), tableId) +
              choose('match', '匹配方式', E.matches, q.match || 'exact') +
              choose('keyId', '查询键或下限列', choices, q.keyId) +
              choose('columnId', '结果列', choices, q.columnId) +
              choose('key2Id', '第二个键或分类列', choices, q.key2Id) +
              choose('endId', '区间上限列', choices, q.endId) +
              check('leftOpen', '排除下限', q.leftOpen) +
              check('rightClosed', '包含上限', q.rightClosed) +
              field('fallback', '未命中时的默认值', q.fallback),
            '保存查表规则'
          ) +
          (q.id
            ? '<code class="ec-equation">' +
              esc(v.sc.readable('lookup([query:' + q.id + '], 输入)')) +
              '</code>' +
              commands('ecQueries', q.id)
            : '')
      };
    };
    fields['query-table'] = (el) => {
      state.panel.tableId = el.value;
      state.panel.nameInput = el.closest('form').elements.name.value;
      L.showInspector();
    };
    forms.query = (f) => {
      const p = state.panel,
        old = data('ecQueries', p.key);
      const a = {
        id: p.key || uid(),
        tableId: p.tableId || old?.tableId || id('ecTables'),
        leftOpen: f.has('leftOpen'),
        rightClosed: f.has('rightClosed')
      };
      optional(a, f, 'name match keyId columnId');
      if (['pair', 'band'].includes(a.match)) optional(a, f, 'key2Id');
      if (['interval', 'band'].includes(a.match)) optional(a, f, 'endId');
      if (raw(f, 'fallback'))
        a.fallback = context().readTyped(
          E.definition(v.sc.m, data('ecColumns', a.columnId)),
          raw(f, 'fallback')
        );
      commit((s, d) => {
        if (!old) d.ecQueries.push(a);
        else d.ecQueries[d.ecQueries.findIndex((r) => r.id === a.id)] = a;
      }, '已保存查表规则');
    };
    panels.ecSubjects = (p) => {
      const r = data('ecSubjects', p.key) || {},
        bind = data('ecBindings', r.bindingId);
      const bindings = v.d.ecBindings.map((a) => [
        a.id,
        E.display(v.sc.m, 'ecBindings', a) + (a.objectId ? ' · ' + a.objectId : '')
      ]);
      const model = v.sc.model,
        choice = v.d.ecAssignments.find((a) => a.modelId === model?.id && a.subjectId === r.id);
      const local = bindings.filter(([key]) => data('ecBindings', key).definitionId === bind?.definitionId);
      return {
        title: r.name || '新建情境取值',
        html:
          note('例如用「当前装备容量」引用标准瓶的容量，在深潜模型中改用备用瓶。两者须关联同一数值定义。') +
          (bindings.length
            ? submit(
                'subject',
                field('name', '公式中使用的名称', r.name, 'required autofocus') +
                  choose('bindingId', '默认取值对象', bindings, r.bindingId) +
                  (r.id && model
                    ? choose(
                        'override',
                        '模型「' + model.name + '」',
                        blank(local, '继承默认取值对象'),
                        choice?.bindingId
                      )
                    : '')
              )
            : note('请先在经济模型中将胶囊属性关联到数值定义。')) +
          (r.id ? commands('ecSubjects', r.id) : '')
      };
    };
    forms.subject = (f) => {
      const key = state.panel.key || uid(),
        name = raw(f, 'name'),
        bindingId = raw(f, 'bindingId'),
        other = raw(f, 'override');
      commit((s, d) => {
        const a = d.ecSubjects.find((r) => r.id === key);
        if (a) Object.assign(a, { name, bindingId });
        else d.ecSubjects.push({ id: key, name, bindingId });
        if (f.has('override')) {
          const i = d.ecAssignments.findIndex((r) => r.subjectId === key && r.modelId === v.modelId);
          if (i >= 0 && !other) d.ecAssignments.splice(i, 1);
          else if (i >= 0) d.ecAssignments[i].bindingId = other;
          else if (other)
            d.ecAssignments.push({ id: uid(), modelId: v.modelId, subjectId: key, bindingId: other });
        }
      }, '已更新情境取值');
    };
    panels.files = () => ({
      title: '表格文件',
      html:
        '<h4>导入到「' +
        esc(table().name) +
        '」</h4>' +
        '<label class="ec-field">选择 CSV、TSV 或 XLSX<input type="file" data-lab-field="file" accept=".csv,.tsv,.xlsx"></label>' +
        note('导入前可以选择工作表和列，空值会跳过。') +
        '<h4>导出全部行列</h4>' +
        line(['csv', 'tsv', 'xlsx'].map((ext) => button('download-sheet', ext.toUpperCase(), ext)).join('')) +
        note('导出按业务顺序排列的当前读数。公式、关联和覆盖请通过工作区 JSON 交换。')
    });
    actions.files = () => open('files');
    actions['download-sheet'] = (ext) =>
      K.archive.download(table().name + '.' + ext, E.exportTable(v.sc, table().id, ext));
    fields.file = async (el, e) => {
      if (e.type !== 'change' || !el.files.length) return;
      const original = state.panel,
        sheets = await E.readSheets(el.files[0]);
      const data = await sheets[0].read();
      if (state.panel !== original) return;
      open('sheet-map', { sheets, rows: data, index: 0, header: true });
    };
    panels['sheet-map'] = (p) => {
      const mapping = E.mapping(v.sc, table().id, p.rows, p.header);
      const choices = sel(columns(), '跳过此列');
      return {
        title: '映射工作表',
        html:
          select(
            'sheet-index',
            '工作表',
            p.sheets.map((a, i) => [String(i), a.name]),
            String(p.index)
          ) +
          select('sheet-header', '表头', { yes: '首行为表头', no: '首行为数据' }, p.header ? 'yes' : 'no') +
          submit(
            'sheet',
            choose(
              'mode',
              '写入位置',
              { replace: '从第一行逐行回填', append: '追加新行', key: '按键列匹配' },
              'replace'
            ) +
              choose('keyId', '匹配用的键列', choices, '') +
              choose(
                'formulas',
                '外部公式',
                {
                  original: '保留原文，不参与计算',
                  result: '使用文件中的已有结果',
                  convert: '转换可识别的公式'
                },
                'original'
              ) +
              mapping
                .map((a) =>
                  duo(
                    choose('col' + a.index, a.name || '未命名列', choices, a.columnId),
                    field('unit' + a.index, '来源单位', a.unit)
                  )
                )
                .join('') +
              note('共 ' + p.rows.filter(Boolean).length + ' 行，按原始业务顺序写入。'),
            '预览回填'
          )
      };
    };
    fields['sheet-index'] = async (el) => {
      const p = state.panel,
        index = Number(el.value),
        rows = await p.sheets[index].read();
      if (p === state.panel) {
        Object.assign(p, { index, rows });
        L.showInspector();
      }
    };
    fields['sheet-header'] = (el) => {
      state.panel.header = el.value === 'yes';
      L.showInspector();
    };
    forms.sheet = (f) => {
      const p = state.panel,
        map = E.mapping(v.sc, table().id, p.rows, p.header);
      for (const a of map) {
        a.columnId = raw(f, 'col' + a.index);
        a.unit = raw(f, 'unit' + a.index);
      }
      const plan = E.sheetPreview(v.sc, table().id, p.rows, map, {
        header: p.header,
        mode: f.get('mode'),
        keyId: f.get('keyId'),
        formulas: f.get('formulas')
      });
      open('preview', { plan });
    };
  });
})();
