'use strict';
(() => {
  const E = window.EC,
    { esc } = K,
    { button, select, input, toolrow, note, empty, fmt, qty, parts } = E.labUI;
  const h = 36;
  const bound = (value, n) => Math.max(0, Math.min(n - 1, value));
  const tag = (y, x) => y + ',' + x;
  const attr = (k, v) => ' ' + k + '="' + esc(v) + '"';
  parts.push((L) => {
    const {
      v,
      id,
      current,
      data,
      content,
      host,
      context,
      open,
      commit,
      showInspector,
      guard,
      center,
      keyboard,
      fields,
      actions,
      hooks,
      views
    } = L;
    const grid = () => content.querySelector('[data-position="0"] .ec-grid');
    const formula = () => content.querySelector('[data-ec-formula]');
    const defaults = () => ({
      a: [0, 0],
      b: [0, 0],
      extra: new Set(),
      filters: [],
      folded: new Set(),
      range: false
    });
    let g = defaults(),
      main = null,
      drag = null,
      clipboard = '',
      editing = false;
    const reset = () => {
      g = defaults();
      main = null;
      drag = null;
      editing = false;
    };
    const options = () => g;
    const range = () => [
      Math.min(g.a[0], g.b[0]),
      Math.min(g.a[1], g.b[1]),
      Math.max(g.a[0], g.b[0]),
      Math.max(g.a[1], g.b[1])
    ];
    const isSelected = (y, x) => {
      const [r, c, b, d] = range();
      return (y >= r && y <= b && x >= c && x <= d) || g.extra.has(tag(y, x));
    };
    const coords = (el) => [+el.dataset.r, +el.dataset.c];
    function selected() {
      if (!main?.rows.length || !main.cols.length) return [];
      const [top, left, bottom, right] = range(),
        out = [];
      const add = (y, x) => {
        const row = main.rows[y],
          col = main.cols[x];
        if (row?.id && col) out.push({ rowId: row.id, columnId: col.id, index: out.length });
      };
      for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) add(y, x);
      for (const pair of g.extra) {
        const [y, x] = pair.split(',').map(Number);
        if (y < top || y > bottom || x < left || x > right) add(y, x);
      }
      return out;
    }
    function model(tableId, side) {
      const ctx = context(),
        t = ctx.grid(),
        table = data('ecTables', tableId);
      const cols = (t.columns.get(tableId) || []).filter((a) => !a.hidden);
      const opts = side ? {} : g;
      const rows = E.filterRows(v.sc, tableId, opts, ctx);
      const names = cols.map((c) => E.definition(v.sc.m, c));
      return { ctx, t, table, rows, cols, names, side };
    }
    function cell(y = g.b[0], x = g.b[1], a = main) {
      const row = a?.rows[y],
        col = a?.cols[x];
      if (!row?.id || !col) return;
      const result = a.t.safe(row.id, col.id);
      const expr =
        result.formula ??
        result.cell?.formula ??
        (result.error && !result.cell?.original ? col.formula : undefined);
      const raw =
        expr !== undefined
          ? '=' + v.sc.readable(expr)
          : (result.cell?.original ?? result.cell?.value ?? result.value ?? '');
      return { ...result, row, col, raw: Array.isArray(raw) ? raw.join('~') : String(raw), expr };
    }
    function compact(a) {
      let caption = '选择单元格';
      if (a) {
        const [y, x] = g.b;
        caption = K.output.columnName(x) + (y + 1);
      }
      return caption;
    }
    function status() {
      const a = cell(),
        [r, c, b, d] = range(),
        n = (b - r + 1) * (d - c + 1) + g.extra.size;
      return (
        (a ? a.error || a.source + ' · ' + qty(a.value, a.unit, a.def.digits) : '') +
        (n > 1 ? '　已选 ' + n + ' 格' : '')
      );
    }
    function updateInfo() {
      const f = formula();
      if (!f) return;
      const a = cell();
      f.value = a?.raw || '';
      f.disabled = !a;
      content.querySelector('.ec-ref').textContent = compact(a);
      content.querySelector('.ec-cell-info').textContent = status();
      for (const el of grid().querySelectorAll('[data-cell]')) {
        const [y, x] = coords(el);
        el.setAttribute('aria-selected', isSelected(y, x));
        el.classList.toggle('ec-cursor', y === g.b[0] && x === g.b[1]);
        const grip = el.querySelector('.ec-grip');
        if (grip) grip.remove();
        if (y === g.b[0] && x === g.b[1])
          el.insertAdjacentHTML('beforeend', '<span class="ec-grip" aria-hidden="true"></span>');
      }
    }
    function cellHtml(a, y, x) {
      const value = cell(y, x, a),
        { col } = value,
        def = a.names[x];
      const focus = !a.side && y === g.b[0] && x === g.b[1];
      const warn =
        value.error || (!a.side && g.audit?.duplicates.has(E.token(value.row.id, col.id)) ? '重复键' : '');
      let display = value.error
        ? value.cell?.original
          ? '保留原文'
          : '未验证'
        : def.type === 'capsule'
          ? v.sc.m.items.get(value.value)?.title
          : fmt(value.value, def.digits);
      const isText = typeof value.value !== 'number' && !value.error;
      const title = value.error || [value.source, value.raw].filter(Boolean).join(' · ');
      return (
        '<td role="gridcell" data-cell data-r="' +
        y +
        '" data-c="' +
        x +
        '" class="' +
        (focus ? 'ec-cursor ' : '') +
        (isText ? 'ec-text ' : '') +
        (warn ? 'ec-cell-warn' : '') +
        '"' +
        attr('title', warn || title) +
        attr('aria-label', col.name + ' ' + display) +
        ' aria-selected="' +
        (!a.side && isSelected(y, x)) +
        '">' +
        (value.expr !== undefined
          ? '<span class="ec-fx" aria-label="公式">ƒ</span>'
          : value.local && value.source !== '配置值'
            ? '<span class="ec-override" aria-label="覆盖"></span>'
            : '') +
        '<span class="ec-cell-value">' +
        esc(display) +
        '</span>' +
        (focus ? '<span class="ec-grip" aria-hidden="true"></span>' : '') +
        '</td>'
      );
    }
    function body(a, offset, height) {
      const n = a.rows.length,
        start = Math.max(0, Math.min(n - 1, Math.floor(offset / h) - 6)),
        end = Math.min(n, start + Math.ceil(height / h) + 14);
      const spacer = (count) =>
        count > 0
          ? '<tr class="ec-spacer" aria-hidden="true" style="height:' +
            count * h +
            'px"><td colspan="' +
            (a.cols.length + 1) +
            '"></td></tr>'
          : '';
      let out = spacer(start);
      for (let y = start; y < end; y++) {
        const r = a.rows[y];
        if (r.groupKey !== undefined) {
          out +=
            '<tr><th colspan="' +
            (a.cols.length + 1) +
            '">' +
            button(
              'fold',
              (g.folded.has(r.groupKey) ? '展开 ' : '收起 ') + r.groupKey + '（' + r.count + '）',
              r.groupKey,
              'ec-link'
            ) +
            '</th></tr>';
          continue;
        }
        const title = r.objectId
          ? a.t.objects.get(r.objectId)?.name || r.name || E.display(v.sc.m, 'ecRows', r)
          : r.name ||
            (r.capsuleId || r.targetModelId || r.planId ? E.display(v.sc.m, 'ecRows', r) : String(y + 1));
        out +=
          '<tr aria-rowindex="' +
          (y + 2) +
          '"><th scope="row" data-r="' +
          y +
          '"' +
          attr('title', title + ' · 业务顺序 ' + r.order) +
          '>' +
          esc(title) +
          '</th>' +
          a.cols.map((c, x) => cellHtml(a, y, x)).join('') +
          '</tr>';
      }
      return spacer(0) + out + spacer(n - end);
    }
    const attached = new Map();
    function sheet(a, part) {
      const key = 'grid' + a.table.id + '-' + part;
      attached.set(key, a);
      const rowWidth = a.table.mode === 'config' && !a.rows.some((r) => r.name) ? 54 : 128;
      const width = (c) => Math.min(620, Math.max(82, c.width || 144));
      return (
        '<div class="ec-grid' +
        (a.table.freeze === false ? '' : ' ec-frozen') +
        '" tabindex="0" data-keep="' +
        esc(key) +
        '" aria-label="' +
        esc(a.table.name) +
        '"><table role="grid" aria-rowcount="' +
        (a.rows.length + 1) +
        '" style="--ec-index-width:' +
        rowWidth +
        'px;width:' +
        (rowWidth + a.cols.reduce((n, c) => n + width(c), 0)) +
        'px"><colgroup><col style="width:' +
        rowWidth +
        'px">' +
        a.cols.map((c) => '<col style="width:' + width(c) + 'px">').join('') +
        '</colgroup><thead><tr><th title="选择整表" data-all>行</th>' +
        a.cols
          .map(
            (c, x) =>
              '<th scope="col" data-c="' +
              x +
              '" title="' +
              esc(c.name) +
              (c.formula ? ' · 整列公式' : '') +
              '"><span>' +
              esc(c.name) +
              '</span> <small>' +
              esc(E.unitName(a.names[x])) +
              '</small>' +
              (g.sort === c.id && !a.side ? (g.desc ? ' ↓' : ' ↑') : '') +
              (a.side
                ? ''
                : '<span class="ec-col-resize" data-resize="' + x + '" title="拖动调整列宽"></span>') +
              '</th>'
          )
          .join('') +
        '</tr></thead><tbody>' +
        body(a, 0, 720) +
        '</tbody></table></div>'
      );
    }
    function bindSheets() {
      const mounted = new Set();
      for (const el of content.querySelectorAll('.ec-grid')) {
        const key = el.dataset.keep,
          a = attached.get(key);
        if (!a) continue;
        mounted.add(key);
        const freeze = () => {
          const cells = el.querySelectorAll('thead th');
          if (!cells[1]) return;
          const fixed = cells[0].offsetWidth + cells[1].offsetWidth;
          el.classList.toggle('ec-thaw', fixed + Math.min(144, cells[2]?.offsetWidth || 0) > el.clientWidth);
        };
        freeze();
        el.watchSize = new ResizeObserver(freeze);
        el.watchSize.observe(el);
        let page = -1;
        const render = () => {
          const index = Math.floor(el.scrollTop / h);
          if (page === index || el.querySelector('.ec-editing')) return;
          page = index;
          el.querySelector('tbody').innerHTML = body(a, el.scrollTop, el.clientHeight || 640);
        };
        render();
        el.onscroll = render;
        el.refreshRows = render;
      }
      for (const key of attached.keys()) if (!mounted.has(key)) attached.delete(key);
    }
    const controls = (a) =>
      toolrow(
        select('table', '当前数值表', E.forms.pairs(v.d.ecTables), a.table.id) +
          button('new-row', '加行') +
          button('new-col', '加列') +
          button('batch', '批量') +
          button('filter', '筛选排序') +
          button('files', '表格文件') +
          button('settings', '表设置', 'ecTables') +
          button('check-table', '检查') +
          button('new', '新建表', 'ecTables')
      );
    views.ecTables = (tableId, side = false, part = 'main') => {
      if (!tableId)
        return empty(
          '用数值表管理一组数据',
          '可以从水深和耗氧倍率开始，也可以让采购表与装备表共用胶囊属性。',
          button('new', '新建数值表', 'ecTables', 'ec-primary')
        );
      const a = model(tableId, side);
      if (!side) {
        if (main?.table.id && main.table.id !== tableId) {
          reset();
          return views.ecTables(tableId);
        }
        main = a;
        for (const p of [g.a, g.b]) {
          p[0] = bound(p[0], a.rows.length);
          p[1] = bound(p[1], a.cols.length);
        }
      }
      const head = side ? '' : controls(a);
      if (!a.cols.length || !a.rows.length) {
        const hidden = (a.t.columns.get(tableId) || []).length > 0 && !a.cols.length,
          filtered = (a.t.rows.get(tableId) || []).length > 0 && !a.rows.length;
        return (
          head +
          empty(
            hidden
              ? '所有列已隐藏'
              : filtered
                ? '没有符合条件的行'
                : !a.cols.length
                  ? '先加一列'
                  : '添加第一行',
            a.table.name + ' · ' + E.tableModes[a.table.mode],
            side
              ? ''
              : button(
                  hidden ? 'filter' : filtered ? 'clear-filter' : !a.cols.length ? 'new-col' : 'new-row',
                  hidden ? '显示列' : filtered ? '清除筛选' : !a.cols.length ? '添加列' : '添加行',
                  '',
                  'ec-primary'
                )
          )
        );
      }
      const focus = cell(),
        disabled = focus ? '' : 'disabled';
      return (
        head +
        (side
          ? ''
          : '<div class="ec-formula-line"><span class="ec-ref">' +
            compact(focus) +
            '</span><input data-ec-formula aria-label="单元格内容" spellcheck="false" ' +
            disabled +
            ' value="' +
            esc(focus?.raw || '') +
            '">' +
            button('cell-save', '写入', '', '', disabled) +
            button('inspect', '详情', '', 'ec-mobile') +
            '</div>') +
        sheet(a, part) +
        (side
          ? ''
          : '<div class="ec-grid-foot"><span class="ec-cell-info" role="status">' +
            esc(status()) +
            '</span><span class="ec-fill"></span>' +
            button('range', g.range ? '结束扩选' : '扩选', '', 'ec-link', 'aria-pressed="' + g.range + '"') +
            button('copy-region', '复制', '', 'ec-link') +
            '<span>' +
            a.rows.length +
            ' 行</span></div>')
      );
    };
    function reveal(y, x) {
      const el = grid();
      if (!el) return;
      const top = y * h,
        bot = (y + 2) * h;
      if (top < el.scrollTop) el.scrollTop = top;
      if (bot > el.scrollTop + el.clientHeight) el.scrollTop = bot - el.clientHeight;
      el.refreshRows?.();
      const td = el.querySelector('[data-r="' + y + '"][data-c="' + x + '"]');
      if (td) {
        const rect = td.getBoundingClientRect(),
          container = el.getBoundingClientRect();
        if (rect.right > container.right) el.scrollLeft += rect.right - container.right;
        else {
          const fixed = el.classList.contains('ec-frozen')
            ? el.querySelector('thead th').offsetWidth +
              (x > 0 && !el.classList.contains('ec-thaw')
                ? el.querySelector('thead th:nth-child(2)').offsetWidth
                : 0)
            : 0;
          if (rect.left < container.left + fixed) el.scrollLeft += rect.left - container.left - fixed;
        }
      }
    }
    function choose(y, x, extend = false, extra = false, scroll = false) {
      if (!main) return;
      y = bound(y, main.rows.length);
      x = bound(x, main.cols.length);
      if (!main.rows[y]?.id || !main.cols[x]) return;
      if (extra) {
        const prev = range();
        for (let r = prev[0]; r <= prev[2]; r++)
          for (let c = prev[1]; c <= prev[3]; c++) g.extra.add(tag(r, c));
        g.extra.delete(tag(y, x));
      } else if (!extend) g.extra.clear();
      if (!extend) g.a = [y, x];
      g.b = [y, x];
      if (scroll) reveal(y, x);
      updateInfo();
      if (!drag) {
        L.state.panel = null;
        showInspector(true);
      }
    }
    function focusCell(y = g.b[0], x = g.b[1], extend = false) {
      grid()?.focus({ preventScroll: true });
      choose(y, x, extend, false, true);
    }
    function preview(requests, force = false) {
      const plan = E.planEdits(v.sc, requests);
      if (plan.issues.length || plan.changes.length > 1 || force || plan.affected || plan.duplicate) {
        open('preview', { plan });
        return false;
      }
      if (!plan.changes.length) {
        updateInfo();
        return true;
      }
      apply(plan);
      return true;
    }
    function apply(plan) {
      const count = plan.changes.length;
      commit(
        (s, d) => {
          if (plan.additions) d.ecRows.push(...plan.additions);
          E.applyEdits(s, plan);
        },
        '已修改 ' + count + ' 处数值',
        { level: plan.changes.some((a) => a.binding?.objectId) }
      );
      g.audit = null;
    }
    function edit(value, dy = 0, dx = 0) {
      const a = cell();
      if (!a) return;
      if (a.raw !== value) {
        if (!preview([{ rowId: a.row.id, columnId: a.col.id, input: value === '' ? null : value }])) return;
      } else if (editing || grid()?.querySelector('.ec-editing')) center();
      editing = false;
      let y = g.b[0] + dy,
        x = g.b[1] + dx;
      if (x >= main.cols.length && y < main.rows.length - 1) {
        x = 0;
        y++;
      } else if (x < 0 && y > 0) {
        x = main.cols.length - 1;
        y--;
      }
      focusCell(y, x);
    }
    function startEdit(initial) {
      const td = grid()?.querySelector('.ec-cursor'),
        a = cell();
      if (!td || !a) return;
      editing = true;
      td.innerHTML = '<input class="ec-editing" aria-label="编辑单元格" spellcheck="false">';
      const input = td.firstElementChild;
      input.value = initial ?? a.raw;
      input.focus({ preventScroll: true });
      if (initial === undefined) input.select();
      input.oninput = () => {
        if (formula()) formula().value = input.value;
      };
      input.onblur = () => {
        if (input.isConnected && editing) {
          editing = false;
          guard(() => edit(input.value));
        }
      };
    }
    function copySelection() {
      const [r, c, b, d] = range(),
        matrix = [];
      for (let y = r; y <= b; y++) {
        if (!main.rows[y].id) continue;
        const row = [];
        for (let x = c; x <= d; x++) {
          const a = cell(y, x);
          row.push(a?.expr !== undefined ? '=' + a.expr : a?.raw || '');
        }
        matrix.push(row);
      }
      const text = E.delimited(matrix);
      clipboard = text;
      return text;
    }
    // Explicit at(column,row) references are fixed. Relative references follow the column's definition or name.
    function translatedInput(value) {
      if (!value.startsWith('=')) return value;
      return value.replace(/(\bat\s*\(\s*)?\[(prev|col|next):([^\]]+)\]/gi, (token, fixed, tag, key) => {
        const from = data('ecColumns', key);
        if (fixed || !from || from.tableId === main.table.id) return token;
        const matches = (main.t.columns.get(main.table.id) || []).filter((col) =>
          from.definitionId ? col.definitionId === from.definitionId : col.name === from.name
        );
        E.check(
          matches.length === 1,
          '跨表引用「' + from.name + '」没有唯一对应列，请选择同名列或同一数值定义'
        );
        return '[' + tag + ':' + matches[0].id + ']';
      });
    }
    function paste(text) {
      const matrix = E.parseDelimited(text),
        req = [],
        [r, c, b, d] = range();
      if (!matrix.length) return;
      const repeat = matrix.length === 1 && matrix[0].length === 1;
      const count = repeat ? b - r + 1 : matrix.length;
      for (let dy = 0; dy < count; dy++) {
        const row = main.rows[r + dy],
          values = matrix[repeat ? 0 : dy];
        for (let dx = 0; dx < (repeat ? d - c + 1 : values.length); dx++) {
          const col = main.cols[c + dx];
          E.check(row?.id && col, '粘贴区域超出当前表格，请先增加行列或展开分组');
          const val = values[repeat ? 0 : dx];
          req.push({ rowId: row.id, columnId: col.id, input: val === '' ? null : translatedInput(val) });
        }
      }
      preview(req, true);
    }
    Object.assign(actions, {
      'cell-save': () => edit(formula().value),
      range: () => {
        g.range = !g.range;
        center();
      },
      'copy-region': async () => {
        const text = copySelection();
        try {
          await navigator.clipboard.writeText(text);
          host.toast('已复制选区');
        } catch {
          host.toast('已复制到数值表，可用「批量」里的粘贴');
        }
      },
      'paste-region': () => {
        E.check(clipboard, '请先复制表格区域');
        paste(clipboard);
      },
      fold: (key) => {
        g.folded.has(key) ? g.folded.delete(key) : g.folded.add(key);
        g.a = [0, 0];
        g.b = [0, 0];
        center();
      },
      'clear-filter': () => {
        reset();
        L.close();
        L.redraw();
      },
      'check-table': () => {
        g.audit = E.auditTables(v.sc);
        open('audit');
        center();
      },
      'apply-grid': () => apply(L.state.panel.plan)
    });
    fields.table = (el) => L.go('ecTables', el.value);
    content.addEventListener('copy', (e) => {
      if (!grid()?.contains(e.target) || e.target.matches('input,textarea')) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', copySelection());
    });
    content.addEventListener('paste', (e) => {
      if (!grid()?.contains(e.target) || e.target.matches('input,textarea')) return;
      e.preventDefault();
      guard(() => paste(e.clipboardData.getData('text/plain')));
    });
    content.addEventListener('dblclick', (e) => {
      if (grid()?.contains(e.target) && e.target.closest('[data-cell]')) startEdit();
    });
    content.addEventListener('pointerdown', (e) => {
      const el = grid();
      if (!el?.contains(e.target) || e.button !== 0 || e.target.closest('input,button')) return;
      const td = e.target.closest('td,th');
      if (!td) return;
      if (e.target.hasAttribute('data-resize')) {
        e.preventDefault();
        const col = main.cols[+td.dataset.c],
          handle = e.target,
          base = td.clientWidth;
        let width = base;
        handle.setPointerCapture(e.pointerId);
        handle.onpointermove = (ev) => {
          width = Math.round(Math.max(82, Math.min(620, base + ev.clientX - e.clientX)));
          el.querySelectorAll('col')[+td.dataset.c + 1].style.width = width + 'px';
        };
        handle.onpointerup = () => {
          guard(() =>
            commit((s, d) => (d.ecColumns.find((r) => r.id === col.id).width = width), '已调整列宽')
          );
        };
        handle.onpointercancel = () => center();
        return;
      }
      const [y, x] = coords(td);
      const touch = e.pointerType === 'touch';
      if (!touch) {
        e.preventDefault();
        el.focus({ preventScroll: true });
      }
      if (td.hasAttribute('data-cell')) {
        const fill = e.target.classList.contains('ec-grip'),
          first = cell();
        if (!fill) choose(y, x, e.shiftKey || g.range, e.metaKey || e.ctrlKey);
        if (!touch || fill) {
          drag = { fill, first, id: e.pointerId };
          td.setPointerCapture(e.pointerId);
        }
      } else if (!touch) markHeaders(td, y, x);
    });
    function markHeaders(td, y, x) {
      const all = td.hasAttribute('data-all');
      if (!Number.isFinite(y) && !Number.isFinite(x) && !all) return;
      g.extra.clear();
      g.a = [Number.isFinite(y) ? y : 0, Number.isFinite(x) ? x : 0];
      g.b = [Number.isFinite(y) ? y : main.rows.length - 1, Number.isFinite(x) ? x : main.cols.length - 1];
      updateInfo();
      L.state.panel = null;
      showInspector();
    }
    content.addEventListener('click', (e) => {
      if (!grid()?.contains(e.target) || e.pointerType !== 'touch') return;
      const td = e.target.closest('th,td');
      if (!td || e.target.closest('button,input')) return;
      if (td.hasAttribute('data-cell')) {
        grid().focus({ preventScroll: true });
        updateInfo();
      } else markHeaders(td, ...coords(td));
    });
    content.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const td = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-cell]');
      if (td && grid()?.contains(td)) choose(...coords(td), true);
    });
    const finish = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const { fill, first } = drag;
      drag = null;
      if (fill && first && e.type === 'pointerup')
        guard(() =>
          preview(
            selected()
              .filter((a) => a.rowId !== first.row.id || a.columnId !== first.col.id)
              .map((r) => ({ ...r, input: first.expr !== undefined ? '=' + first.expr : first.raw })),
            true
          )
        );
      else showInspector();
    };
    content.addEventListener('pointerup', finish);
    content.addEventListener('pointercancel', finish);
    content.addEventListener('input', (e) => {
      if (!e.target.matches('[data-ec-formula]')) return;
      const target = content.querySelector('.ec-cell-info'),
        a = cell();
      if (!a) return;
      try {
        const raw = e.target.value;
        const proposed = E.parseInput(v.sc, context(), a.def || E.definition(v.sc.m, a.col), raw);
        if (proposed?.formula !== undefined) {
          const i = main.t.positions.get(a.row.id),
            rows = main.t.rows.get(a.row.tableId);
          const value = context().typedExpression(a.def || a.col, proposed.formula, (key) => {
            if (key === 'index') return E.quantity(i + 1);
            if (key === 'first' || key === 'last')
              return E.quantity(key === 'first' ? i === 0 : i === rows.length - 1);
            const ref = /^(col|next|prev):(.+)$/.exec(key);
            if (ref) return main.t.read(rows[i + { col: 0, next: 1, prev: -1 }[ref[1]]]?.id, ref[2]).quantity;
          });
          target.textContent = '试算 ' + qty(value, a.unit);
        } else target.textContent = '待写入 ' + qty(proposed?.value ?? proposed?.itemId, a.unit);
      } catch (err) {
        target.textContent = err.message;
      }
    });
    keyboard.push((e) => {
      if (v.view !== 'ecTables' || !main) return false;
      if (e.target.matches('[data-ec-formula],.ec-editing')) {
        if (!['Escape', 'Enter', 'Tab'].includes(e.key)) return false;
        e.preventDefault();
        editing = false;
        if (e.key === 'Escape') {
          center();
          focusCell();
        } else
          guard(() =>
            edit(
              e.target.value,
              e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : 0,
              e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0
            )
          );
        return true;
      }
      if (e.target !== grid() || e.metaKey || e.ctrlKey || e.altKey) return false;
      const move = {
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        Tab: [0, e.shiftKey ? -1 : 1]
      };
      const delta = move[e.key];
      if (delta) focusCell(g.b[0] + delta[0], g.b[1] + delta[1], e.key !== 'Tab' && e.shiftKey);
      else if (['Enter', 'F2'].includes(e.key)) startEdit();
      else if (['Delete', 'Backspace'].includes(e.key))
        guard(() =>
          preview(
            selected().map((a) => ({ ...a, input: null })),
            true
          )
        );
      else if (e.key.length === 1) startEdit(e.key);
      else return false;
      e.preventDefault();
      return true;
    });
    hooks.push({
      reset,
      invalidate: () => {
        g.audit = null;
        editing = false;
        drag = null;
      },
      mounted: bindSheets,
      switch: (view, key) => {
        if (view === 'ecTables' && key && key !== main?.table.id) reset();
      },
      locate(k, key, r) {
        if (!['ecRows', 'ecColumns', 'ecCells'].includes(k)) return false;
        const row = k === 'ecRows' ? r : data('ecRows', r.rowId),
          col = k === 'ecColumns' ? r : data('ecColumns', r.columnId);
        reset();
        L.go('ecTables', row?.tableId || col?.tableId);
        focusCell(
          main.rows.findIndex((a) => a.id === row?.id),
          main.cols.findIndex((a) => a.id === col?.id)
        );
        return true;
      }
    });
    L.grid = {
      paste,
      options,
      main: () => main,
      cell,
      selected,
      preview,
      focusCell,
      range,
      reset,
      bindSheets
    };
  });
})();
