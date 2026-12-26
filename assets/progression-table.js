'use strict';
(() => {
  const P = window.PG;
  const { btn, ib, check, input, row, memo, note, select, esc, heading, pairs, form } = P.ui;
  const retention = {
    '': '随成长图',
    run: '局内临时',
    permanent: '立即保留',
    settle: '结算后保留',
    outcome: '按结局决定'
  };
  const arithmetic = {
    set: '设为',
    add: '加',
    sub: '减',
    mul: '乘',
    div: '除',
    percent: '增减百分比',
    fill: '向下填充'
  };
  function calculate(v, op, n) {
    if (op === 'div' && n === 0) throw Error('除数不能为零');
    const result = {
      set: () => n,
      add: () => v + n,
      sub: () => v - n,
      mul: () => v * n,
      div: () => v / n,
      percent: () => v * (1 + n / 100),
      fill: () => n
    }[op]();
    if (!Number.isFinite(result)) throw Error('计算结果无效');
    return Number(result.toPrecision(14));
  }
  function parseCells(text) {
    const list = [],
      row = [];
    let quoted = false,
      t = '';
    const cell = () => {
      row.push(t);
      t = '';
    };
    const end = () => {
      cell();
      list.push(row.splice(0));
    };
    const s = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '"' && (quoted || !t)) {
        if (quoted && s[i + 1] === '"') {
          t += '"';
          i++;
        } else quoted = !quoted;
      } else if (c === '\t' && !quoted) cell();
      else if (c === '\n' && !quoted) end();
      else t += c;
    }
    if (quoted) throw Error('粘贴内容的引号没有闭合');
    end();
    if (!s.length || list.some((r) => r.length !== list[0].length)) throw Error('请粘贴行列数一致的表格区域');
    return list;
  }
  function replaceRules(d, source, target, k, append = false) {
    const key = k === 'growthEffects' ? 'itemId' : 'pathId';
    const from = key === 'itemId' ? source.itemId : source.id,
      to = key === 'itemId' ? target.itemId : target.id;
    if (from === to) return;
    const rows = structuredClone(d[k].filter((r) => r[key] === from && !r.at));
    const ids = new Map(rows.map((r) => [r.id, P.id()]));
    if (!append) d[k] = d[k].filter((r) => r[key] !== to || r.at);
    for (const r of rows) {
      r.id = ids.get(r.id);
      r[key] = to;
      if (r.parentId) r.parentId = ids.get(r.parentId);
      d[k].push(r);
    }
  }
  Object.assign(P, { retention, arithmetic, calculate, parseCells, replaceRules });
  P.modules.push((e) => {
    const { ui, actions, fields, other } = e;
    e.views.table = '数据表';
    let model, all, columns;
    const pageSize = 100;
    const defaults = () => ({
      query: '',
      expanded: false,
      freeze: true,
      sort: '',
      reverse: false,
      show: null,
      page: 0
    });
    const conf = () => (ui.sheet ??= defaults());
    const pathName = (r) => r.n.name + (r.level ? ' · ' + r.level + ' 级' : '') + ' / ' + r.p.name;
    const opts = (values, v) => {
      if (Object.hasOwn(values, v)) return v;
      const key = Object.entries(values).find(([, label]) => v === label)?.[0];
      if (key === undefined) throw Error('未知选项「' + v + '」');
      return key;
    };
    const title = (v) => {
      if (!P.valid(v)) throw Error('名称不能为空');
      return v.trim();
    };
    const baseColumns = {
      name: { name: '成长项', read: (r) => r.n.name, set: (r, v) => (r.n.name = title(v)) },
      path: { name: '取得途径', read: (r) => r.p.name, set: (r, v) => (r.p.name = title(v)) },
      mode: {
        name: '取得方式',
        read: (r) => r.p.mode,
        choices: P.modes,
        set: (r, v) => (r.p.mode = opts(P.modes, v))
      },
      amount: {
        name: '首项成本',
        numeric: true,
        read: (r) => r.costs[0]?.amount ?? '',
        set: (r, v) => {
          if (!r.costs.length) throw Error('请先指定要消耗的胶囊');
          if (!Number.isFinite(+v) || +v <= 0) throw Error('成本需大于零');
          r.costs[0].amount = +v;
        }
      },
      resource: {
        name: '支付资源',
        read: (r) => r.costs.map((c) => e.targetTitle('growthCosts', c)).join('、') || '无',
        open: 'cost'
      },
      conditions: { name: '前置条件', read: (r) => P.summary(e.a, r.p.id), open: 'condition' },
      effects: {
        name: '共同效果',
        read: (r) => e.a.effects(r.n.id).map(e.effectText).join('、') || '无',
        open: 'effect'
      },
      retention: {
        name: '保留方式',
        read: (r) => r.n.retention || '',
        choices: retention,
        set: (r, v) => (r.n.retention = opts(retention, v))
      },
      notes: { name: '备注', read: (r) => r.n.notes, set: (r, v) => (r.n.notes = v) }
    };
    e.sheetColumns = baseColumns;
    e.sheetTools = [];
    e.sheetExpansions = [];
    const build = (a, n, p) => ({ n, p, costs: a.costs(p.id), a });
    const draftRow = (a, r) =>
      e.draftSheetRow?.(a, r) || build(a, a.growthItems.get(r.n.id), a.growthPaths.get(r.p.id));
    const sid = (r) => JSON.stringify([r.n.id, r.level ?? 0, r.p.id]);
    const checked = (r) => (conf().levels ? !!conf().checked?.has(sid(r)) : ui.selected.has(r.n.id));
    const selected = () => all.filter(checked);
    const display = (col, v) => col.choices?.[v] ?? String(v ?? '');
    function rows() {
      const c = conf(),
        a = e.a.root || e.a;
      const records = [];
      for (const n of e.nodes) {
        if (!e.filterNode(n)) continue;
        const paths = a.paths(n.id);
        for (const p of c.expanded ? paths : [paths.find((p) => p.id === ui.pathId) || paths[0]]) {
          const x = build(a, n, p);
          const items = e.sheetExpansions.reduce((list, fn) => list.flatMap(fn), [x]);
          for (const r of items)
            if (
              !c.query ||
              columns.some((k) =>
                display(baseColumns[k], baseColumns[k].read(r)).toLowerCase().includes(c.query.toLowerCase())
              )
            )
              records.push(r);
        }
      }
      if (c.sort && baseColumns[c.sort]) {
        const column = baseColumns[c.sort];
        const collator = new Intl.Collator('zh-CN', { numeric: true });
        const values = new Map(records.map((r) => [r, display(column, column.read(r))]));
        records.sort((r, t) => (c.reverse ? -1 : 1) * collator.compare(values.get(r), values.get(t)));
      }
      return records;
    }
    function preview(d, changes, label = '应用修改') {
      if (!changes.length) {
        e.render();
        return '内容没有变化';
      }
      d.growthGraphs.find((g) => g.id === ui.graphId).updated = Date.now();
      try {
        P.validate({ ...e.s, progression: d });
      } catch (err) {
        return err.message;
      }
      const body =
        note(changes.length + ' 处修改。确认后可整批撤销。') +
        '<div class="pg-diffs">' +
        changes
          .map(
            ([what, old, next, warn]) =>
              '<div><strong>' +
              esc(what) +
              '</strong>' +
              row('<del>' + esc(old || '空') + '</del><span>→</span><ins>' + esc(next || '空') + '</ins>') +
              (warn ? note(warn, 'pg-warning') : '') +
              '</div>'
          )
          .join('') +
        '</div>';
      // enterCell has restored the displayed value. Cancel must preserve any pending paste target.
      form('核对批量修改', body, () => e.edit((data) => Object.assign(data, d), false), label);
      return undefined;
    }
    function editCells(cells) {
      const d = structuredClone(e.d),
        a = P.index({ ...e.s, progression: d }),
        changes = [];
      const seen = new Map();
      for (const [r, key, text] of cells) {
        if (!r || !baseColumns[key]) return '粘贴区域超出可见行列，请缩小范围';
        const col = baseColumns[key],
          label = pathName(r) + ' · ' + col.name;
        if (!col.set) return '「' + col.name + '」包含引用，请打开规则编辑器修改';
        const target = draftRow(a, r);
        const old = col.read(target);
        const identify = [
          key,
          ['name', 'notes', 'retention'].includes(key) ? r.n.id : r.p.id,
          ['name', 'notes', 'retention'].includes(key) ? '' : (r.level ?? '')
        ].join('/');
        if (seen.has(identify) && seen.get(identify) !== text) return label + ' 重复修改同一字段，请统一填写';
        seen.set(identify, text);
        if (String(old) === text || display(col, old) === text) continue;
        const warn = e.sheetWarning?.(target, key) || '';
        try {
          if (!e.setSheetCell?.(target, key, text)) col.set(target, text);
        } catch (err) {
          return label + ' · ' + err.message;
        }
        const value = col.read(target);
        if (value !== old) changes.push([label, display(col, old), display(col, value), warn]);
      }
      return preview(d, changes);
    }
    function run(text, rowIndex, colIndex) {
      try {
        const matrix = parseCells(text);
        return editCells(
          matrix.flatMap((line, i) => line.map((v, j) => [all[rowIndex + i], columns[colIndex + j], v]))
        );
      } catch (error) {
        return error.message;
      }
    }
    function enterCell(el, clipboard) {
      const value = el.value,
        idx = +el.dataset.index,
        key = el.dataset.column,
        r = all[idx];
      if (!r) return;
      el.value = baseColumns[key].read(r);
      const error =
        clipboard === undefined ? editCells([[r, key, value]]) : run(clipboard, idx, columns.indexOf(key));
      if (error) e.toast(error);
    }
    function bulk() {
      const targets = selected();
      if (!targets.length) return e.toast('请先勾选要修改的成长项');
      const numeric = Object.entries(baseColumns)
        .filter(([, col]) => col.numeric)
        .map(([k, col]) => [k, col.name]);
      const kinds = [
        ...numeric,
        ['mode', '取得方式'],
        ['retention', '保留方式'],
        ['notes', '备注'],
        ['growthConditions', '整组前置条件'],
        ['growthCosts', '全部成本'],
        ['growthEffects', '全部效果']
      ];
      const f = form(
        '批量调整 · ' + targets.length + ' 行',
        select('column', '修改内容', kinds, 'amount') + '<div class="pg-rule-fields"></div>',
        (v) => {
          const k = v.column,
            col = baseColumns[k];
          if (!col) {
            if (conf().levels) return e.batchTiers(targets, k, v, preview);
            const d = structuredClone(e.d),
              src = e.a.growthPaths.get(v.source);
            const changes = [],
              seen = new Set();
            const explain = (a, p) =>
              k === 'growthConditions'
                ? P.summary(a, p.id)
                : k === 'growthCosts'
                  ? a
                      .costs(p.id)
                      .map((c) => a.caption('items', c.capsuleId) + ' × ' + c.amount)
                      .join('、')
                  : a.effects(p.itemId).map(e.effectText).join('、');
            for (const r of targets) {
              const id = k === 'growthEffects' ? r.n.id : r.p.id;
              if (seen.has(id) || src.id === r.p.id || (k === 'growthEffects' && src.itemId === id)) continue;
              seen.add(id);
              replaceRules(d, src, r.p, k, !!v.append);
              changes.push([pathName(r), explain(e.a, r.p), r.p]);
            }
            const a = P.index({ ...e.s, progression: d });
            for (const change of changes) {
              change[2] = explain(a, change[2]);
              if (!v.append) change[3] = '替换原有' + P.labels[k] + '，含独立设置。';
            }
            return preview(d, changes, '确认批量调整');
          }
          const cells = [];
          try {
            for (const r of targets) {
              const value = col.read(r);
              if (col.numeric && value === '') continue;
              let desired = v.value;
              if (v.op === 'fill') desired = col.read(targets[0]);
              else if (col.numeric) desired = calculate(Number(value), v.op, Number(v.value));
              cells.push([r, k, String(desired)]);
            }
          } catch (error) {
            return error.message;
          }
          if (!cells.length) return '本批没有可调整的数值。请先指定成本或等级。';
          return editCells(cells);
        },
        '预览修改'
      );
      const fill = () => {
        const k = f.elements.column.value,
          col = baseColumns[k],
          panel = f.querySelector('.pg-rule-fields');
        if (!col) {
          const paths = e.d.growthPaths
            .filter((p) => p.purpose !== 'active' && !p.at)
            .map((p) => [p.id, e.a.caption('growthItems', p.itemId) + ' / ' + p.name]);
          panel.innerHTML =
            select('source', '参考项与途径', paths, targets[0].p.id) +
            check('append', '保留原有规则，追加所选内容') +
            note('不勾选时会覆盖该类规则。先查看差异再决定。');
          return;
        }
        panel.innerHTML =
          select(
            'op',
            '操作',
            col.numeric
              ? Object.entries(arithmetic)
              : [
                  ['set', '设为'],
                  ['fill', '向下填充']
                ],
            col.numeric ? 'percent' : 'set'
          ) +
          (col.choices
            ? select('value', '新值', Object.entries(col.choices), col.read(targets[0]))
            : input(
                'value',
                col.numeric ? '数值' : '内容',
                col.numeric ? 10 : '',
                col.numeric ? 'number' : 'text',
                '',
                col.numeric ? 'required step="any"' : ''
              )) +
          note(
            col.numeric
              ? '百分比填 10 表示增加 10%，填 -10 表示减少 10%。跳过没有数值的行。'
              : '向下填充沿用第一条选中行的内容。'
          );
        f.elements.op.onchange = () => {
          f.elements.value.disabled = f.elements.op.value === 'fill';
        };
      };
      f.elements.column.onchange = fill;
      fill();
    }
    function cell(r, key, i) {
      const col = baseColumns[key],
        v = col.read(r);
      const label = esc(r.n.name + (r.level ? ' · ' + r.level + ' 级' : '') + ' · ' + col.name);
      const attributes = `data-cell="1" data-index="${i}" data-column="${key}" aria-label="${label}"`;
      if (!col.set || (col.numeric && v === ''))
        return btn(
          'cellRule',
          display(col, v) || '设置成本',
          '',
          i,
          'pg-wide pg-flat',
          display(col, v) || '设置成本',
          'data-column="' + key + '"'
        );
      if (col.choices)
        return `<select ${attributes}>${P.ui.options(Object.entries(col.choices), v)}</select>`;
      return `<input ${attributes} value="${esc(v ?? '')}" type="${col.numeric ? 'number' : 'text'}" step="any" title="${esc(v ?? '')}">`;
    }
    function table() {
      if (!e.graph) {
        ui.view = 'graph';
        e.render();
        return;
      }
      const c = conf();
      columns = (c.show || Object.keys(baseColumns)).filter((k) => baseColumns[k] && k !== 'level');
      if (c.levels) columns.splice(columns[0] === 'name' ? 1 : 0, 0, 'level');
      all = rows();
      c.page = Math.min(Math.max(0, c.page), Math.max(0, Math.ceil(all.length / pageSize) - 1));
      const start = c.page * pageSize;
      model = all.slice(start, start + pageSize);
      const selectedCount = selected().length;
      const tabs = columns
        .map(
          (k) =>
            '<th data-key="' +
            k +
            '">' +
            btn(
              'sort',
              baseColumns[k].name + (c.sort === k ? (c.reverse ? ' ↓' : ' ↑') : ''),
              '',
              k,
              'pg-flat'
            ) +
            '</th>'
        )
        .join('');
      const tr = model
        .map((r, j) => {
          const i = start + j;
          return `<tr data-id="${esc(r.n.id)}" data-level="${r.level || ''}" aria-selected="${checked(r)}"><td>
        ${check('sheetCheck', '', checked(r), r.n.id)}${ib('rowGraph', '在图中定位 ' + r.n.name, 'focus', i)}
        ${ib('rowEdit', '编辑 ' + pathName(r), 'sliders', i)}${e.rowTools?.(r, i) || ''}</td>
        ${columns.map((k) => '<td data-key="' + k + '">' + cell(r, k, i) + '</td>').join('')}</tr>`;
        })
        .join('');
      other.innerHTML = `<div class="pg-sheet-tools pg-row">
      <input type="search" data-field="sheetQuery" aria-label="筛选数据表" value="${esc(c.query)}" placeholder="筛选数据表">
      ${btn('bulkRows', '批量调整' + (selectedCount ? ' · ' + selectedCount : ''), 'sliders')}
      ${btn('pasteRows', '粘贴', 'copy') + ib('columns', '显示列与冻结列', 'list') + ib('filters', '更多筛选', 'search')}
      ${check('expandPaths', '逐途径', c.expanded)}${e.sheetTools.map((f) => f()).join('')}
      ${all.length > pageSize ? ib('page', '上一页', 'back', '-1') + ib('page', '下一页', 'right', '1') : ''}
      <span>${all.length ? start + 1 : 0}–${start + model.length} / ${all.length}</span></div>
      <div class="pg-sheet-scroll" tabindex="0"><table class="pg-sheet ${c.freeze ? 'is-frozen' : ''}"><thead><tr><th>${check('sheetAll', '全选', all.length && selectedCount === all.length)}</th>${tabs}</tr></thead><tbody>${tr}</tbody></table>
      ${!all.length ? note('没有匹配的成长项。清除筛选或添加成长项。') : ''}</div>`;
      const scroller = other.querySelector('.pg-sheet-scroll');
      scroller.scrollTo(c.x || 0, c.y || 0);
      scroller.onscroll = () => {
        c.x = scroller.scrollLeft;
        c.y = scroller.scrollTop;
      };
      other.querySelector('.pg-sheet-tools').scrollLeft = c.left || 0;
      other.querySelector('.pg-sheet-tools').onscroll = (event) => (c.left = event.target.scrollLeft);
      for (const input of other.querySelectorAll('input[name=sheetCheck]'))
        input.setAttribute(
          'aria-label',
          '选择 ' +
            e.a.caption('growthItems', input.value) +
            (input.closest('tr').dataset.level ? ' · ' + input.closest('tr').dataset.level + ' 级' : '')
        );
    }
    other.addEventListener('paste', (ev) => {
      if (!ev.target.dataset.cell) return;
      ev.preventDefault();
      enterCell(ev.target, ev.clipboardData.getData('text/plain'));
    });
    other.addEventListener('change', (ev) => {
      if (ev.target.dataset.cell) enterCell(ev.target);
    });
    other.addEventListener('keydown', (ev) => {
      if (ev.target.dataset.cell && ev.key === 'Enter' && !ev.isComposing) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.target.blur();
      }
    });
    const choose = (i) => {
      const r = all[i];
      ui.pathId = r.p.id;
      ui.level = r.level;
      ui.tierId = r.level ? r.n.id : '';
      e.focus([r.n.id]);
      return r;
    };
    e.sheetRow = (i) => all[i];
    e.view.table = table;
    Object.assign(actions, {
      bulkRows: bulk,
      sort: (k) => {
        const c = conf();
        c.reverse = c.sort === k ? !c.reverse : false;
        c.sort = k;
        c.page = 0;
        table();
      },
      rowGraph: (i) => {
        const r = choose(i);
        e.jump(r.n.id);
      },
      rowEdit: (i) => {
        choose(i);
        e.host.reveal('right');
      },
      cellRule: (i, b) => {
        const key = b.dataset.column,
          r = choose(i),
          slot = baseColumns[key].open || 'cost';
        if (baseColumns[key].edit) return baseColumns[key].edit(r);
        e.host.reveal('right');
        if (slot === 'condition' && e.a.conditions(r.p.id).length) return actions.groups(r.p.id);
        const target = slot === 'effect' ? e.a.effects(r.n.id)[0] : slot === 'cost' ? r.costs[0] : null;
        e.rule(slot, target);
      },
      pasteRows: () => {
        if (!all.length) return e.toast('请先添加成长项');
        form(
          '粘贴表格区域',
          row(
            select(
              'start',
              '起始行',
              all.map((r, i) => [String(i), pathName(r)]),
              String(
                Math.max(
                  0,
                  all.findIndex((r) => ui.selected.has(r.n.id))
                )
              )
            ),
            select(
              'column',
              '起始列',
              columns.map((k) => [k, baseColumns[k].name]),
              columns[0]
            )
          ) +
            memo('text', '从电子表格复制的单元格', '', 6) +
            note('每行一项，列之间用制表符分开。引用列请使用规则编辑器。'),
          (v) => run(v.text, +v.start, columns.indexOf(v.column)),
          '预览粘贴'
        );
      },
      columns: () =>
        form(
          '显示列与冻结列',
          check('freeze', '冻结左侧操作栏和第一列', conf().freeze) +
            Object.entries(baseColumns)
              .filter(([k]) => k !== 'level')
              .map(([k, col]) => check('shown', col.name, columns.includes(k), k))
              .join(''),
          (v, action, data) => {
            const next = data.getAll('shown');
            if (!next.length) return '至少保留一列';
            conf().show = next;
            conf().freeze = !!v.freeze;
            conf().x = 0;
            table();
          },
          '应用'
        ),
      page: (dir) => {
        conf().page += Number(dir);
        conf().y = 0;
        table();
      }
    });
    Object.assign(fields, {
      sheetQuery: (text) => {
        conf().query = text;
        conf().page = 0;
        table();
      },
      expandPaths: (on) => {
        conf().expanded = on;
        table();
      },
      sheetAll: (on) => {
        if (conf().levels) conf().checked = new Set(on ? all.map(sid) : []);
        e.focus(on ? all.map((r) => r.n.id) : []);
      },
      sheetCheck: (on, key, el) => {
        if (conf().levels) {
          const set = (conf().checked ??= new Set());
          const r = all[+el.closest('tr').querySelector('[data-pg=rowEdit]').dataset.value];
          if (on) set.add(sid(r));
          else set.delete(sid(r));
          e.focus(selected().map((row) => row.n.id));
          return;
        }
        const ids = new Set(ui.selected);
        if (on) ids.add(el.value);
        else ids.delete(el.value);
        e.focus(ids);
      }
    });
  });
})();
