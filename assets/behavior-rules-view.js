'use strict';
(() => {
  const B = window.SB,
    {
      btn,
      ib,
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
      primary,
      fill,
      focusItem,
      dragChart,
      zoomBar
    } = B,
    { esc, $ } = K;
  const R = 'behaviorRows',
    D = 'behaviorColumns',
    pageSize = 100;
  const labels = { in: '输入', out: '输出' };
  const caption = (v) => B.showValue(v) || '未填写';
  const policy = (m) =>
    select('rulePolicy', '匹配方式', Object.entries(B.ruleModes), m.policy || 'first', '', true);
  const roles = Object.entries(labels);
  const expressionHelp =
    '* 表示任意输入，数值可填 [0, 10) 或 ≥5。用 @参数名 取值，用 = 开头写公式，例如 =[距离] <= 10。';
  const blank = (c) => (c.role === 'in' ? '*' : '');
  function choices(c, env) {
    switch (c.itemType) {
      case 'flag':
        return [
          ['是', '是'],
          ['否', '否']
        ];
      case 'enum':
        return B.enums(c).map((v) => [v, v]);
      case 'capsule':
        return pairs(env.items);
      case 'behavior':
        return pairs(env.machines);
    }
    return null;
  }
  function install(e) {
    const { ui, actions: A, changes: C, edit, host, toast } = e;
    const table = (id = ui.machineId) => B.tableData(e.d, id);
    const env = () => ({
      items: e.s.items,
      inputs: e.chartTargets(),
      machines: e.machines.filter((m) => m.kind !== 'sequence')
    });
    const names = () =>
      new Map([...e.sc.inputs, ...e.s.items, ...e.machines].map((a) => [a.id, a.title || a.name]));
    const selected = () => (e.v.kind === R ? e.v.ids : new Set());
    const selectedRows = () => table().rules.filter((a) => selected().has(a.id));
    function typed(key, c, value, id = '', compact = false, assume = false) {
      const list = choices(c, env()),
        label = c.name;
      const free = assume ? '未提供' : c.role === 'in' ? '任意' : '未填写';
      if (list && (!value || !['=', '@'].includes(String(value)[0]) || assume))
        return select(key, label, [['', free], ...list], value ?? '', id, compact);
      return field(
        key,
        compact ? '' : label,
        value ?? '',
        assume && c.itemType === 'number' ? 'number' : 'text',
        id,
        'aria-label="' + esc(label) + '" placeholder="' + (assume ? '' : blank(c)) + '" autocomplete="off"'
      );
    }
    function findRows(t, v) {
      const lookup = names(),
        q = v.query?.trim().toLowerCase(),
        all = t.rules;
      let list = all.filter(
        (a) =>
          (!v.group || a.group === v.group) &&
          (!v.enabled || (v.enabled === 'on') === (a.enabled !== false)) &&
          (!q ||
            [a.name, a.notes, a.group, a.result, ...t.cols.map((c) => B.cellText(t.get(a, c), lookup))]
              .join(' ')
              .toLowerCase()
              .includes(q))
      );
      if (v.sort) {
        const col = B.find(t.cols, v.sort);
        const key = (a) =>
          col ? B.cellText(t.get(a, col), lookup) : v.sort === 'priority' ? (a.priority ?? 50) : a[v.sort] || '';
        list.sort(
          (a, b) =>
            String(key(a)).localeCompare(String(key(b)), 'zh-CN', { numeric: true }) * (v.desc ? -1 : 1) ||
            B.byOrder(a, b)
        );
      }
      if (v.byGroup) list.sort((a, b) => (a.group || '').localeCompare(b.group || '', 'zh-CN'));
      return list;
    }
    const formal = (v) => !v.sort && !v.byGroup && !v.group && !v.enabled && !v.query;
    function filterBar(t, v) {
      const groups = [...new Set(t.rules.map((a) => a.group).filter(Boolean))];
      return (
        '<div class="sb-rule-bar" data-scroll>' +
        field(
          'ruleSearch',
          '',
          v.query || '',
          'search',
          '',
          'placeholder="搜索规则或内容" aria-label="搜索规则"'
        ) +
        select(
          'ruleOrder',
          '查看顺序',
          [
            ['', '匹配顺序'],
            ['name', '按名称查看'],
            ['notes', '按备注查看'],
            ['priority', '按优先级查看'],
            ...t.cols.map((c) => [c.id, '按' + c.name + '查看'])
          ],
          v.sort || '',
          '',
          true
        ) +
        (v.sort ? ib('ruleDesc', v.desc ? 'down' : 'up', v.desc ? '降序' : '升序') : '') +
        select(
          'ruleEnabled',
          '筛选状态',
          [
            ['', '全部状态'],
            ['on', '已启用'],
            ['off', '已停用']
          ],
          v.enabled || '',
          '',
          true
        ) +
        (groups.length
          ? select(
              'ruleGroup',
              '筛选分组',
              [['', '全部分组'], ...groups.map((a) => [a, a])],
              v.group || '',
              '',
              true
            ) + btn('ruleGroups', '分组查看', 'layers', '', on(v.byGroup))
          : '') +
        (!formal(v) ? btn('ruleReset', '恢复匹配顺序', 'reset') : '') +
        fill +
        ib('ruleColumns', 'sliders', '管理列') +
        zoomBar(v.zoom) +
        '</div>'
      );
    }
    function grid(t, m, v, ref) {
      const available = [...t.inputs, ...t.outputs]
        .filter((c) => !c.hidden)
        .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
      const list = findRows(t, v),
        lookup = names(),
        ord = new Map(t.rules.map((r, i) => [r.id, i + 1]));
      const issues = new Map();
      const raw = ref ? [] : e.checkCache.get(m.id) || [];
      for (const a of raw) if (a.focusKind === R) issues.set(a.focusId, a.message);
      const hits = new Set(v.trial?.results.map((a) => a.id));
      const page = Math.max(0, Math.min(Math.ceil(list.length / pageSize) - 1, v.page || 0)),
        visible = list.slice(page * pageSize, (page + 1) * pageSize);
      const rowIds = v.kind === R ? v.ids : new Set();
      const headers = [],
        widths = ['<col style="width:176px">'],
        offsets = new Map();
      let left = 176;
      for (const c of available) {
        const w = Math.max(98, Math.min(560, c.width || 140));
        widths.push('<col style="width:' + w + 'px">');
        if (c.pinned) {
          offsets.set(c.id, 'class="sb-sticky" style="left:' + left + 'px"');
          left += w;
        }
        const title = labels[c.role] + ' · ' + c.name;
        headers.push(
          '<th ' +
            (offsets.get(c.id) || '') +
            ' ' +
            (ref ? '' : dragChart(D, c.id)) +
            '>' +
            (ref ? esc(title) : btn('ruleColumn', title, c.pinned ? 'pin' : '', c.id, 'sb-plain', title)) +
            '</th>'
        );
      }
      widths.push('<col style="width:92px"><col style="width:170px">');
      let group;
      const body = visible
        .map((r) => {
          const cells = available.map((c) => {
            const a = t.get(r, c);
            const text = a ? B.cellText(a, lookup) : blank(c);
            const value = a ? a.capsuleId || a.targetId || text : '';
            const key = JSON.stringify([r.id, c.id]);
            const inner =
              r.fallback && c.role === 'in'
                ? '<small>默认</small>'
                : ref
                  ? esc(text)
                  : typed('ruleCell', c, value, key, true) +
                    ib('ruleExpr', 'more', '编辑「' + r.name + '」的' + c.name, key, 'sb-plain');
            return '<td ' + (offsets.get(c.id) || '') + '><div class="sb-cell">' + inner + '</div></td>';
          });
          const warn = issues.get(r.id);
          const line =
            v.byGroup && group !== (r.group || '')
              ? '<tr class="sb-group-row"><th colspan="' +
                (3 + available.length) +
                '">' +
                esc((group = r.group || '') || '未分组') +
                '</th></tr>'
              : '';
          const active = rowIds.has(r.id);
          const head =
            (ref
              ? ''
              : check('ruleTick', '', active, r.id).replace(
                  '<input',
                  '<input aria-label="选择 ' + esc(r.name) + '"'
                )) +
            btn(
              ref ? 'refPick' : 'chartPick',
              ord.get(r.id) + ' · ' + r.name,
              warn ? 'inspect' : r.fallback ? 'star' : '',
              r.id,
              'sb-plain ' + (warn ? 'sb-warning' : ''),
              warn || r.name,
              focusItem(R, r.id)
            );
          const tail = ref
            ? [r.priority ?? 50, esc(r.notes || '')]
            : [
                field('rulePriority', '', r.priority ?? 50, 'number', r.id, 'aria-label="优先级" required'),
                field('ruleNotes', '', r.notes, 'text', r.id, 'aria-label="备注"')
              ];
          return (
            line +
            '<tr class="' +
            on(active) +
            ' ' +
            (hits.has(r.id) ? 'sb-hit ' : '') +
            (r.enabled === false ? 'sb-off' : '') +
            '" ' +
            (!ref && formal(v) ? dragChart(R, r.id) : '') +
            '><th><div class="sb-cell">' +
            head +
            '</div></th>' +
            cells.join('') +
            '<td>' +
            tail[0] +
            '</td><td>' +
            tail[1] +
            '</td></tr>'
          );
        })
        .join('');
      return (
        B.scroller(
          '<table class="sb-rule-grid" style="zoom:' +
            v.zoom +
            ';width:' +
            (438 + available.reduce((n, c) => n + Math.max(98, Math.min(560, c.width || 140)), 0)) +
            'px"><colgroup>' +
            widths.join('') +
            '</colgroup><thead><tr><th>' +
            (ref
              ? '规则'
              : btn('rulesSelect', '规则 · ' + list.length, 'multi', '', 'sb-plain', '选择所有筛选结果')) +
            '</th>' +
            headers.join('') +
            '<th>优先级</th><th>备注</th></tr></thead><tbody>' +
            body +
            '</tbody></table>' +
            (body
              ? ''
              : note(t.rules.length ? '没有符合筛选条件的规则。' : '添加第一条规则，空白输入按任意值匹配。'))
        ) +
        (list.length > pageSize
          ? '<div class="sb-rule-batch">' +
            ib(ref ? 'refPage' : 'rulePage', 'back', '上一页', String(Math.max(0, page - 1))) +
            '第 ' +
            (page + 1) +
            ' / ' +
            Math.ceil(list.length / pageSize) +
            ' 页' +
            ib(
              ref ? 'refPage' : 'rulePage',
              'right',
              '下一页',
              String(Math.min(Math.ceil(list.length / pageSize) - 1, page + 1))
            ) +
            '</div>'
          : '')
      );
    }
    function html(m, v, ref) {
      const t = table(m.id);
      if (!t.cols.length)
        return (
          '<div class="sb-chart-empty"><b>用一组条件确定结果</b>' +
          (ref
            ? ''
            : note('先添加输入和输出列，再逐行填写规则。') +
              row(primary('ruleColumn', '输入列', 'add', 'in'), btn('ruleColumn', '输出列', 'add', 'out'))) +
          '</div>'
        );
      const n = selected().size;
      return (
        (ref
          ? ''
          : filterBar(t, v) +
            (n
              ? '<div class="sb-rule-batch" data-scroll><strong>' +
                n +
                ' 行</strong>' +
                btn('rulesCopy', '复制', 'copy') +
                btn('rulesFill', '填充', 'sliders') +
                btn('rulesEnabled', '启用', '', 'on') +
                btn('rulesEnabled', '停用', '', 'off') +
                ib('itemRemove', 'remove', '移除所选规则', '', 'danger', focusItem(R, '')) +
                btn('clearRules', '取消选择') +
                '</div>'
              : '')) + grid(t, m, v, ref)
      );
    }
    function controls() {
      return (
        btn('ruleNew', '规则', 'add') +
        btn('ruleColumn', '列', 'add') +
        policy(e.machine) +
        ib('rulePaste', 'list', '从表格粘贴') +
        ib('ruleClipboard', 'copy', '复制为表格')
      );
    }
    const options = () => policy(e.machine) + note('拖动行调整匹配顺序。按名称、备注或列查看只改变显示顺序。');
    function inspector(r) {
      if (!r)
        return (
          section('匹配规则', options() + row(btn('ruleNew', '规则', 'add'), btn('ruleColumn', '列', 'add'))) +
          section('单元格写法', note(expressionHelp))
        );
      const t = table(),
        lookup = names();
      return (
        section(
          '规则行',
          field('chart-name', '名称', r.name) +
            row(
              check('chart-enabled', '启用', r.enabled !== false),
              check('chart-fallback', '默认结果', r.fallback)
            ) +
            (r.fallback
              ? note('没有其他行命中时采用这一行。')
              : select(
                  'chart-join',
                  '输入条件',
                  [
                    ['all', '全部满足'],
                    ['any', '任一满足']
                  ],
                  r.join || 'all'
                )) +
            row(
              field('chart-priority', '优先级', r.priority ?? 50, 'number'),
              field('chart-weight', '权重', r.weight ?? 1, 'number', '', 'min="0"')
            ) +
            field('chart-group', '分组', r.group) +
            field('chart-result', '返回值', r.result, 'text', '', 'placeholder="默认使用行名"') +
            area('chart-notes', '备注', r.notes) +
            (formal(e.v) ? e.itemActions(r) : btn('ruleReset', '恢复匹配顺序后改序', 'reset'))
        ) +
        section(
          '条件与输出',
          t.cols
            .map((c) =>
              btn(
                'ruleExpr',
                c.name + ' · ' + B.cellText(t.get(r, c), lookup),
                '',
                JSON.stringify([r.id, c.id]),
                'sb-plain ld-wide-btn'
              )
            )
            .join('')
        )
      );
    }
    function palette() {
      return section(
        '规则表',
        row(btn('ruleColumn', '输入', 'add', 'in'), btn('ruleColumn', '输出', 'add', 'out')) +
          row(btn('ruleNew', '规则', 'add'), btn('ruleNew', '默认结果', 'add', 'fallback')) +
          btn('rulePaste', '从电子表格粘贴', 'list')
      );
    }
    const outline = (has) =>
      section(
        '规则列',
        table()
          .cols.filter((c) => has(c.name))
          .map((c) => btn('ruleColumn', c.name, c.hidden ? 'eye' : 'sliders', c.id, 'sb-plain ld-wide-btn'))
          .join('')
      ) +
      section(
        '匹配顺序',
        table()
          .rules.filter((r) => has(r.name, r.notes, r.group))
          .map((r) =>
            btn(
              'chartPick',
              r.name,
              'list',
              r.id,
              'sb-plain ld-wide-btn ' + on(selected().has(r.id)),
              '',
              focusItem(R, r.id)
            )
          )
          .join('')
      );
    function column(id) {
      const c = B.find(e.d.behaviorColumns, id);
      const f = form(
        c ? '编辑列' : '添加列',
        field('name', '列名', c?.name, 'text', '', 'required') +
          row(
            select('role', '用途', roles, c?.role || id || 'in'),
            select('type', '类型', Object.entries(B.columnTypes), c?.itemType || 'flag')
          ) +
          field('choices', '枚举值，逗号分隔', c?.choices) +
          select('input', '关联参数', [['', '不关联'], ...pairs(e.chartTargets())], c?.inputId || '') +
          row(
            field('width', '列宽（像素）', c?.width || 140, 'number', '', 'min="98" max="560" required'),
            check('pinned', '冻结', c?.pinned),
            check('hidden', '隐藏', c?.hidden)
          ) +
          (c ? note('更改类型前请先清空这一列。隐藏列仍会参与匹配。') : ''),
        (v, cmd) => {
          if (cmd === 'remove') {
            setTimeout(() => e.remove({ [D]: new Set([id]) }), 0);
            return;
          }
          if (!v.name.trim()) return '请填写列名';
          if (table().cols.some((a) => a.id !== id && a.name === v.name.trim())) return '列名已存在';
          if (v.type === 'behavior' && v.role !== 'out') return '行为选择用于输出列';
          if (v.type === 'enum' && !B.enums(v).length) return '请填写可选的枚举值';
          if (c && v.type !== c.itemType && e.d.behaviorCells.some((a) => a.columnId === id))
            return '此列仍有数据，请先清空或新建列';
          if (v.input && e.sc.inputMap.get(v.input)?.kind !== v.type) return '关联参数的类型与列不符';
          edit((d) => {
            const col = c ? B.find(d.behaviorColumns, id) : B.column(d, ui.machineId, v.name.trim());
            Object.assign(col, {
              name: v.name.trim(),
              role: v.role,
              itemType: v.type,
              choices: v.choices,
              inputId: v.input,
              width: +v.width,
              pinned: !!v.pinned,
              hidden: !!v.hidden
            });
          });
        },
        c
          ? [
              ['ok', '保存'],
              ['remove', '移除列…']
            ]
          : '添加'
      );
      const show = () => {
        const type = f.elements.type.value;
        f.elements.choices.closest('label').hidden = type !== 'enum';
        const input = f.elements.input;
        for (const opt of input.options)
          opt.disabled = !!opt.value && e.sc.inputMap.get(opt.value)?.kind !== type;
        if (input.selectedOptions[0]?.disabled) input.value = '';
        input.closest('label').hidden = !['flag', 'number'].includes(type);
      };
      f.elements.type.onchange = show;
      show();
    }
    function addRule(kind) {
      form(
        '添加规则',
        field('name', '名称', '', 'text', '', 'required') +
          check('fallback', '未命中其他规则时采用', kind === 'fallback'),
        (v) => {
          if (!v.name.trim()) return '请填写规则名';
          let id;
          if (
            edit((d) => {
              id = B.rule(d, ui.machineId, v.name.trim(), { fallback: !!v.fallback }).id;
            })
          ) {
            host.dismiss();
            reset();
            e.v.page = Math.floor((table().rules.length - 1) / pageSize);
            e.pickChart(R, id, false, true);
          }
        },
        '添加'
      );
    }
    function write(r, c, text) {
      const cell = B.readCell(text, c, env());
      return edit((d) => B.writeCell(d, r, c.id, cell));
    }
    function expr(key) {
      const [r, id] = JSON.parse(key),
        c = B.find(e.d.behaviorColumns, id),
        a = table().get({ id: r }, c);
      form(
        c.name + ' · ' + B.find(e.d.behaviorRows, r).name,
        field('value', '匹配值、参数或公式', a ? B.cellText(a, names()) : '') + note(expressionHelp),
        (v) => {
          try {
            if (!write(r, c, v.value)) return '请检查输入值';
          } catch (err) {
            return err.message;
          }
        },
        '保存'
      );
    }
    function reset() {
      Object.assign(e.v, { query: '', sort: '', desc: false, group: '', enabled: '', byGroup: false, page: 0 });
      e.render();
    }
    function ruleFill() {
      const { cols } = table();
      form(
        '填充 ' + selected().size + ' 行',
        select('col', '列', pairs(cols), cols[0]?.id) +
          field('value', '新值', '', 'text', '', 'placeholder="留空可清除"') +
          note(expressionHelp),
        (v) => {
          try {
            const c = B.find(cols, v.col),
              value = B.readCell(v.value, c, env());
            edit((d) => {
              for (const id of selected()) B.writeCell(d, id, c.id, value);
            });
          } catch (err) {
            return err.message;
          }
        },
        '填充'
      );
    }
    const asTable = (rows, t) => {
      const lookup = names();
      return rows
        .map((r) =>
          [
            r.name,
            ...t.cols.map((c) => (t.get(r, c) ? B.cellText(t.get(r, c), lookup) : '')),
            r.priority ?? 50,
            r.notes || ''
          ]
            .map((v) => String(v).replace(/[\t\r\n]+/g, ' '))
            .join('\t')
        )
        .join('\n');
    };
    function paste(text = '', anchor = '') {
      const t = table(),
        cols = t.cols;
      if (!cols.length) return toast('请先新建输入和输出列');
      const [rowId, colId] = anchor ? JSON.parse(anchor) : [],
        start = cols.findIndex((c) => c.id === colId),
        at = t.rules.findIndex((r) => r.id === rowId);
      const preview = (v) => {
        const rows = v
          .replace(/\r/g, '')
          .replace(/\n+$/, '')
          .split('\n')
          .map((line) => line.split('\t'));
        if (!v.trim()) throw Error('粘贴用制表符分隔的行');
        if (at >= 0 && at + rows.length > t.rules.length)
          throw Error('粘贴超出现有规则行，请先添加行或选择从表格粘贴');
        return rows.map((a, i) => {
          const name = at >= 0 ? t.rules[at + i].name : a.shift()?.trim();
          if (!name || a.length > (at >= 0 ? cols.length - start : cols.length + 2))
            throw Error('请检查第 ' + (i + 1) + ' 行的名称和列数');
          const cells = a.slice(0, cols.length).map((value, j) => {
            const c = cols[Math.max(0, start) + j];
            try {
              return [c.id, B.readCell(value, c, env())];
            } catch (err) {
              throw Error('第 ' + (i + 1) + ' 行，' + c.name + ' · ' + err.message);
            }
          });
          const priority = Number(a[cols.length] || 50);
          if (!Number.isFinite(priority)) throw Error('请检查优先级');
          return { name, cells, priority, notes: a[cols.length + 1] || '' };
        });
      };
      if (at >= 0 && !formal(e.v)) return toast('请先恢复匹配顺序再粘贴');
      const f = form(
        at < 0 ? '从表格追加规则' : '粘贴到「' + t.rules[at].name + '」',
        note(
          (at >= 0 ? '从此列向右填写 · ' : '每行依次填写 · 名称、') +
            cols
              .slice(Math.max(0, start))
              .map((c) => c.name)
              .join('、') +
            (at < 0 ? '、优先级、备注。后两列可省略。' : '')
        ) +
          area('data', '表格内容', text) +
          '<div data-preview></div>',
        (v) => {
          try {
            const rows = preview(v.data);
            edit(
              (d) => {
                rows.forEach(({ name, cells, priority, notes }, i) => {
                  const r = at >= 0 ? t.rules[at + i] : B.rule(d, ui.machineId, name, { priority, notes });
                  for (const [id, value] of cells) B.writeCell(d, r.id, id, value);
                });
              },
              '已' + (at >= 0 ? '更新' : '追加') + rows.length + ' 行'
            );
          } catch (err) {
            return err.message;
          }
        },
        at >= 0 ? '覆盖所选区域' : '追加规则'
      );
      const update = () => {
        const el = f.querySelector('[data-preview]');
        try {
          const list = preview(f.elements.data.value);
          el.textContent =
            list.length +
            ' 行 · ' +
            list
              .slice(0, 5)
              .map((a) => a.name)
              .join('、');
        } catch (err) {
          el.textContent = err.message;
        }
      };
      f.elements.data.oninput = update;
      update();
    }
    function propose(v, c) {
      const val = v.inputs?.get(c.id) ?? e.sc.inputMap.get(c.inputId)?.value ?? c.literal;
      return c.itemType === 'flag' && typeof val === 'boolean' ? B.showValue(val) : val;
    }
    function trial() {
      const t = table(),
        v = e.v;
      const inputs = new Map(v.inputs || []);
      for (const c of t.inputs)
        if (!inputs.has(c.id) && !c.inputId && c.literal !== undefined) inputs.set(c.id, c.literal);
      v.trial = B.decide(e.d, ui.machineId, inputs, { seed: v.seed || 1 });
      ui.bottom = 'run';
      e.render();
    }
    function debug(tab) {
      const t = table(),
        v = e.v,
        a = v.trial,
        n = names();
      const inputs =
        '<div class="sb-trial-inputs">' +
        t.inputs.map((c) => typed('ruleInput', c, propose(v, c), c.id, false, true)).join('') +
        (e.machine.policy === 'weighted' ? field('ruleSeed', '随机种子', v.seed || 1, 'number') : '') +
        primary('ruleTry', '试算', 'play') +
        '</div>';
      const hits = a?.results
        .map(
          (r) =>
            '<div class="sb-result">' +
            btn(
              'chartPick',
              (a.defaulted ? '默认 · ' : '命中 · ') + r.name,
              'check',
              r.id,
              'sb-plain',
              '',
              focusItem(R, r.id)
            ) +
            r.outputs
              .map(
                (o) =>
                  '<span>' +
                  esc(o.name) +
                  ' <strong>' +
                  esc(n.get(o.value) ?? caption(o.value)) +
                  '</strong></span>'
              )
              .join('') +
            '</div>'
        )
        .join('');
      const details = a?.log
        .map(
          (r) =>
            '<div class="sb-result">' +
            btn('chartPick', r.name, r.ok ? 'check' : 'point', r.id, 'sb-plain', '', focusItem(R, r.id)) +
            r.results
              .map(
                (c) =>
                  '<span>' +
                  esc(
                    c.name +
                      ' ' +
                      B.fmt(c.value) +
                      ' · ' +
                      c.test +
                      ' ' +
                      (c.ok ? '✓' : c.ok === false ? '×' : '?')
                  ) +
                  '</span>'
              )
              .join('') +
            '</div>'
        )
        .join('');
      return (
        (tab === 'log' ? '' : inputs) +
        (a
          ? (a.error ? note(a.error) : hits || note('没有命中规则。')) + (tab === 'inputs' ? '' : details)
          : note('只计算结果，不执行所选行为。'))
      );
    }
    Object.assign(A, {
      ruleNew: addRule,
      ruleColumn: column,
      ruleExpr: expr,
      ruleReset: reset,
      ruleTry: trial,
      rulePaste: () => paste(),
      ruleColumns: () =>
        form(
          '管理列',
          note('勾选要显示的列。隐藏列仍会参与匹配。') +
            table()
              .cols.map((c, i) => check('col' + i, labels[c.role] + ' · ' + c.name, !c.hidden))
              .join(''),
          (v) => edit((d) => B.rows(d, D, ui.machineId).forEach((c, i) => (c.hidden = !v['col' + i]))),
          '应用'
        ),
      ruleDesc: () => {
        e.v.desc = !e.v.desc;
        e.render();
      },
      ruleGroups: () => {
        e.v.byGroup = !e.v.byGroup;
        e.render();
      },
      rulePage: (p) => {
        e.v.page = Number(p);
        e.render();
      },
      refPage: (p) => {
        ui.split.v.page = Number(p);
        e.render();
      },
      rulesSelect: () => {
        const ids = findRows(table(), e.v).map((r) => r.id);
        if (ids.every((id) => selected().has(id))) return A.clearRules();
        Object.assign(e.v, { id: ids[0], kind: R, ids: new Set(ids) });
        ui.detail = '';
        e.draw();
      },
      clearRules: () => {
        Object.assign(e.v, { ids: new Set(), id: '', kind: '' });
        e.draw();
      },
      rulesCopy: () => edit((d) => B.copyRules(d, ui.machineId, selected())),
      rulesFill: ruleFill,
      rulesEnabled: (k) =>
        edit((d) => {
          for (const r of d.behaviorRows) if (selected().has(r.id)) r.enabled = k === 'on';
        }),
      ruleClipboard: () => {
        const t = table(),
          list = selectedRows();
        const f = form(
          '复制为表格',
          area('data', '名称、各列、优先级与备注', asTable(list.length ? list : t.rules, t)) +
            note('可直接粘贴到电子表格，或通过「从表格粘贴」追加到另一张相同结构的表。'),
          () => {},
          '完成'
        );
        f.elements.data.select();
      }
    });
    for (const [key, name] of Object.entries({
      ruleOrder: 'sort',
      ruleEnabled: 'enabled',
      ruleGroup: 'group',
      ruleSearch: 'query'
    }))
      C[key] = (v) => {
        e.v[name] = v;
        e.v.page = 0;
        e.render();
      };
    Object.assign(C, {
      rulePolicy: (v) => edit((d) => (B.find(d.machines, ui.machineId).policy = v)),
      ruleTick: (_, id) => e.pickChart(R, id, true),
      ruleCell: (v, key, el) => {
        const [r, c] = JSON.parse(key);
        try {
          if (!write(r, B.find(e.d.behaviorColumns, c), v)) throw Error('未修改此单元格');
        } catch (err) {
          toast(err.message);
          $('#sb-chart')._markup = null;
          e.render();
        }
      },
      rulePriority: (v, id) => edit((d) => (B.find(d.behaviorRows, id).priority = v)),
      ruleNotes: (v, id) => edit((d) => (B.find(d.behaviorRows, id).notes = v)),
      ruleSeed: (v) => {
        e.v.seed = v;
        e.v.trial = null;
        e.render();
      },
      ruleInput: (v, id) => {
        const c = B.find(e.d.behaviorColumns, id),
          inputs = (e.v.inputs ??= new Map());
        if (v === '') inputs.delete(id);
        else inputs.set(id, c.itemType === 'flag' ? v === '是' : v);
        e.v.trial = null;
        e.render();
      }
    });
    $('#sb-chart').addEventListener('input', (ev) => {
      if (ev.target.name === 'ruleSearch') C.ruleSearch(ev.target.value);
    });
    $('#sb-chart').addEventListener('paste', (ev) => {
      const text = ev.clipboardData.getData('text/plain');
      if (ev.target.name === 'ruleCell' && /[\t\n]/.test(text)) {
        ev.preventDefault();
        paste(text, ev.target.dataset.key);
      }
    });
    e.views.rules = {
      html,
      controls,
      palette,
      outline,
      options,
      debug,
      label: '试算',
      inspector: (r) =>
        e.chartKind === D && r ? section('规则列', btn('ruleColumn', r.name, 'sliders', r.id)) : inspector(r),
      runButton: () => btn('bottom', '试算', 'play', 'run', ui.bottom === 'run' ? 'is-on' : 'ld-primary'),
      status: () =>
        table().rules.length +
        ' 条规则 · ' +
        (formal(e.v) ? B.ruleModes[e.machine.policy || 'first'] : '临时查看，匹配顺序不变'),
      key: (ev, key, mod) => {
        if (mod && key === 'c' && selected().size) {
          ev.preventDefault();
          A.ruleClipboard();
        }
      }
    };
  }
  B.modules.push(install);
})();
