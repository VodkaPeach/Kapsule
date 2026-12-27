'use strict';
(() => {
  const E = window.EC;
  // This function runs inside the downloaded file. Treat all project strings as text.
  function readReport(root, book) {
    const el = (tag, props = {}, ...children) => {
      const node = document.createElement(tag);
      for (const [k, value] of Object.entries(props)) {
        if (k.startsWith('on')) node.addEventListener(k.slice(2), value);
        else node.setAttribute(k, value);
      }
      node.append(...children.flat().filter((v) => v != null));
      return node;
    };
    const box = (...items) => el('div', { class: 'row' }, ...items);
    const hint = (text) => el('p', { class: 'note' }, text);
    const heading = (text) => el('h2', {}, text);
    const button = (name, click, extra = {}) =>
      el('button', { type: 'button', onclick: click, ...extra }, name);
    const choose = (key, name, items, value, change) =>
      el(
        'label',
        {},
        name,
        el(
          'select',
          { id: key, 'aria-label': name, onchange: (e) => change(+e.target.value) },
          items.map((r, i) =>
            el('option', { value: i, ...(value === i ? { selected: 'selected' } : {}) }, r.name)
          )
        )
      );
    const format = (v, unit = '') =>
      v == null
        ? '—'
        : (typeof v === 'number'
            ? v.toLocaleString('zh-CN', { maximumFractionDigits: 8 })
            : Array.isArray(v)
              ? v.join('～')
              : String(v)) + unit;
    const table = (labels, rows) =>
      el(
        'div',
        { class: 'sheet', tabindex: 0 },
        el(
          'table',
          {},
          el(
            'thead',
            {},
            el(
              'tr',
              {},
              labels.map((name) => el('th', { scope: 'col' }, name))
            )
          ),
          el(
            'tbody',
            {},
            rows.map((r) =>
              el(
                'tr',
                {},
                r.map((v) =>
                  el(
                    'td',
                    typeof v === 'number' ||
                      /^[+−-]?[\d,.]+\s*(?:$|[%金币件米秒]|～|[A-Za-z])/.test(String(v))
                      ? { class: 'measure' }
                      : {},
                    format(v)
                  )
                )
              )
            )
          )
        )
      );
    const figure = (data, alt) => {
      const picture = el('img', { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data), alt });
      const wrapper = el('div', { class: 'graphic' }, picture);
      return el(
        'figure',
        {},
        button('放大图纸', (e) => {
          const large = wrapper.classList.toggle('large');
          e.target.textContent = large ? '适应宽度' : '放大图纸';
        }),
        wrapper
      );
    };
    const facts = (items) =>
      el(
        'dl',
        {},
        items.map(([label, v]) => el('div', {}, el('dt', {}, label), el('dd', {}, v)))
      );
    const nav = root.querySelector('nav'),
      main = root.querySelector('main');
    const tabs = [],
      add = (key, name, available, draw) => {
        if (available) tabs.push({ key, name, draw });
      };
    const present = (nodes) => main.replaceChildren(...nodes.filter(Boolean));
    const selected = {
      model: 0,
      table: 0,
      curve: 0,
      left: 0,
      right: Math.min(1, book.plans.length - 1),
      record: 0,
      analysis: 0
    };
    add('model', '模型', book.models.length, () => {
      const m = book.models[selected.model];
      const pane = el('section');
      function describe(stock) {
        const rules = stock ? m.rules.filter((r) => r.moves.some((q) => q.stockId === stock.id)) : m.rules;
        const moves = (r, direction) =>
          r.moves
            .filter((a) => a.side === direction)
            .map((a) => a.name + (a.amount ? ' × ' + a.amount : ''))
            .join('，');
        pane.replaceChildren(
          heading(stock ? stock.name + ' · 关联操作' : '全部经济规则'),
          rules.length
            ? table(
                ['操作', '类型', '投入', '产出', '条件'],
                rules.map((r) => [
                  r.name,
                  r.kind,
                  moves(r, 'out') || '—',
                  moves(r, 'in') || '—',
                  r.enabled ? r.condition || '—' : '已停用'
                ])
              )
            : hint('没有关联的规则。')
        );
      }
      describe();
      const filters = el(
        'div',
        { class: 'row filters' },
        button('全部库存', () => describe()),
        m.stocks.map((a) => button(a.name, () => describe(a)))
      );
      present([
        box(
          choose('model', '经济模型', book.models, selected.model, (i) => {
            selected.model = i;
            render();
          }),
          hint('数值方案 · ' + book.plan)
        ),
        m.notes && hint(m.notes),
        m.issues.length && hint(m.issues.join('。')),
        m.net != null &&
          facts([
            ['收入', format(m.income, m.unit)],
            ['支出', format(m.expense, m.unit)],
            ['净收益', format(m.net, m.unit)],
            ['期末钱包', format(m.wallet, m.unit)]
          ]),
        ...m.images.map((image, i) => figure(image, m.name + ' · 资源流向 ' + (i + 1))),
        heading('库存与收支'),
        filters,
        pane,
        table(
          ['库存', '资源', '初值', '上限', '期末'],
          m.stocks.map((r) => [
            r.name,
            r.resource,
            format(r.initial, r.unit),
            r.capacity || '—',
            format(r.final, r.unit)
          ])
        )
      ]);
    });
    const tables = [...book.tables];
    if (book.definitions.length)
      tables.push({
        name: '数值定义与属性',
        columns: ['用途', '读数', '取值来源', '公式或原因'].map((name) => ({ name })),
        rows: book.definitions.map((r) => ({
          name: r.name,
          values: [r.role, format(r.value, r.unit), r.source, r.error || r.formula]
        }))
      });
    function finder(head, rows) {
      let index = 0;
      const search = el('input', {
          type: 'search',
          placeholder: '查找名称或数值',
          'aria-label': '查找名称或数值'
        }),
        result = el('div', { id: 'found' }),
        count = hint('');
      const prev = button('上一页', () => {
          index--;
          show();
        }),
        next = button('下一页', () => {
          index++;
          show();
        });
      function show() {
        const q = search.value.toLowerCase().trim(),
          list = q ? rows.filter((r) => r.some((v) => format(v).toLowerCase().includes(q))) : rows,
          start = index * 50;
        count.textContent = list.length
          ? '第 ' + (start + 1) + '–' + Math.min(list.length, start + 50) + ' 行，共 ' + list.length + ' 行'
          : '没有匹配的读数';
        prev.disabled = index === 0;
        next.disabled = start + 50 >= list.length;
        result.replaceChildren(table(head, list.slice(start, start + 50)));
      }
      search.addEventListener('input', () => {
        index = 0;
        show();
      });
      show();
      return el('section', {}, box(search, count, prev, next), result);
    }
    add('table', '数据', tables.length, () => {
      const t = tables[selected.table];
      present([
        box(
          choose('table', '查询数据', tables, selected.table, (i) => {
            selected.table = i;
            render();
          })
        ),
        t.notes && hint(t.notes),
        finder(
          ['名称', ...t.columns.map((a) => a.name + (a.unit ? ' (' + a.unit + ')' : ''))],
          t.rows.map((r) => [r.name, ...r.values])
        )
      ]);
    });
    add('curve', '曲线', book.curves.length, () => {
      const c = book.curves[selected.curve];
      present([
        box(
          choose('curve', '数值曲线', book.curves, selected.curve, (i) => {
            selected.curve = i;
            render();
          })
        ),
        c.formula && hint(c.formula),
        c.warnings.length && hint(c.warnings.join('。')),
        c.image && figure(c.image, c.name),
        finder(
          ['输入 ' + c.inputUnit, '输出 ' + c.unit],
          c.samples.map((p) => [p.x, p.error || p.y])
        )
      ]);
    });
    add('plans', '方案对照', book.plans.length > 1, () => {
      const a = book.plans[selected.left],
        b = book.plans[selected.right];
      const values = new Map();
      for (const [side, p] of [
        ['a', a],
        ['b', b]
      ])
        for (const r of p.changes) {
          if (!values.has(r.key)) values.set(r.key, { name: r.name, a: r.before, b: r.before });
          values.get(r.key)[side] = r.after;
        }
      present([
        box(
          choose('left', '方案 A', book.plans, selected.left, (i) => {
            selected.left = i;
            render();
          }),
          choose('right', '方案 B', book.plans, selected.right, (i) => {
            selected.right = i;
            render();
          })
        ),
        heading('参数变化'),
        table(
          ['调整对象', a.name, b.name],
          [...values.values()].map((r) => [r.name, r.a, r.b])
        ),
        a.results.length && heading('相同模型与随机条件下的单局净收益'),
        a.results.length &&
          table(
            ['模型', a.name, b.name, 'B 减 A'],
            a.results.map((r, i) => {
              const q = b.results[i];
              return [
                r.name,
                r.issue || format(r.net, r.unit),
                q.issue || format(q.net, q.unit),
                r.net != null && q.net != null ? format(q.net - r.net, q.unit) : '—'
              ];
            })
          )
      ]);
    });
    add('analysis', '分析', book.analysis.length, () => {
      const a = book.analysis[selected.analysis];
      present([
        box(
          choose('analysis', '实验记录', book.analysis, selected.analysis, (i) => {
            selected.analysis = i;
            render();
          })
        ),
        ...a.sections.flatMap((g) => [heading(g.name), g.notes && hint(g.notes), table(g.columns, g.rows)]),
        ...a.images.map((p) => figure(p.image, p.name))
      ]);
    });
    add('replay', '回放', book.replays.length, () => {
      const r = book.replays[selected.record],
        last = r.events.length - 1,
        pane = el('section', { id: 'frame', 'aria-live': 'polite' });
      const slider = el('input', {
        type: 'range',
        min: 0,
        max: last,
        value: Math.min(r.index || 0, last),
        'aria-label': '回放位置'
      });
      const prev = button('上一步', () => move(-1)),
        next = button('下一步', () => move(1));
      function move(n = 0) {
        slider.value = String(Math.max(0, Math.min(+slider.value + n, last)));
        const i = +slider.value,
          e = r.events[i];
        prev.disabled = i === 0;
        next.disabled = i === last;
        pane.replaceChildren(
          heading(i + 1 + ' / ' + r.events.length + '　' + e.name),
          hint('第 ' + e.round + ' 局 · ' + format(e.at, '秒') + (e.reason ? ' · ' + e.reason : '')),
          facts([
            ['钱包', format(e.wallet, r.unit)],
            ['净收益', format(e.net, r.unit)]
          ]),
          e.changes.length
            ? table(
                ['库存', '操作前', '操作后', '变化'],
                e.changes.map((a) => [
                  a.name,
                  format(a.before, a.unit),
                  format(a.after, a.unit),
                  format(a.after - a.before, a.unit)
                ])
              )
            : hint('这一步没有库存变化。')
        );
      }
      slider.addEventListener('input', () => move());
      move();
      present([
        box(
          choose('replay', '推演记录', book.replays, selected.record, (i) => {
            selected.record = i;
            render();
          }),
          hint('种子 ' + r.seed)
        ),
        box(prev, slider, next),
        pane
      ]);
    });
    let active = tabs[0];
    function render() {
      if (!active) return present([hint('这份报告没有可查阅的内容。')]);
      for (const b of nav.children) b.setAttribute('aria-pressed', String(b.dataset.view === active.key));
      active.draw();
    }
    for (const t of tabs)
      nav.append(
        button(
          t.name,
          () => {
            active = t;
            render();
          },
          { 'data-view': t.key }
        )
      );
    render();
  }
  function css(embedded = false) {
    const paper = embedded ? '.paper' : 'body';
    return `
${embedded ? ':host' : ':root'}{color-scheme:light dark;--bg:#f5f7f7;--paper:#fff;--ink:#16333b;--sub:#536972;--edge:#d8e2e1;--accent:#007467;--tint:#e7f5f0}
${embedded ? ':host([data-theme=dark])' : '@media(prefers-color-scheme:dark){:root'}{--bg:#13191e;--paper:#1c252c;--ink:#eaf2f5;--sub:#b1bec9;--edge:#374752;--accent:#77dac4;--tint:#213e3c}${embedded ? '' : '}'}
*{box-sizing:border-box}${paper}{margin:0 auto;padding:32px 28px 80px;max-width:1216px;font:15px/1.5 system-ui,sans-serif;color:var(--ink);background:var(--bg);font-variant-numeric:tabular-nums}
h1{font-size:clamp(23px,3vw,34px);margin:6px 0 20px;overflow-wrap:anywhere}h2{font-size:19px;margin:24px 0 12px}header>b{font-size:14px;color:var(--accent);letter-spacing:.08em}
nav,.row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.row{margin:0 0 16px}nav{gap:4px;margin-bottom:22px;border-bottom:1px solid var(--edge)}
button,input,select{font:inherit;min-height:38px;max-width:100%;min-width:0;color:inherit;border-radius:6px;padding:6px 12px;background:var(--paper);border:1px solid var(--edge)}
select{appearance:none;display:block;padding-right:32px;background-image:linear-gradient(45deg,transparent 50%,var(--sub) 50%),linear-gradient(135deg,var(--sub) 50%,transparent 50%);background-position:calc(100% - 15px) 50%,calc(100% - 10px) 50%;background-size:5px 5px;background-repeat:no-repeat;margin-top:4px;min-width:0;color:var(--ink)}label,.note,dt{color:var(--sub);font-size:14px}label{max-width:100%}input[type=range]{accent-color:var(--accent);flex:1;padding:0}
button{cursor:pointer}button:hover{color:var(--accent);background:var(--tint)}button:disabled{opacity:.55;cursor:default}
nav button{font-weight:600;padding:10px 14px;border-radius:0;background:transparent;border:0;border-bottom:3px solid transparent;color:var(--sub)}button[aria-pressed=true]{border-color:var(--accent);color:var(--accent)}
.note{margin:5px 0 9px;overflow-wrap:anywhere}.sheet{overflow:auto;max-height:65vh;border:1px solid var(--edge);margin-bottom:17px;border-radius:8px}
table{width:100%;border-collapse:collapse;background:var(--paper)}td,th{padding:10px 15px;border-bottom:1px solid var(--edge);min-width:6em;max-width:36em;text-align:left;overflow-wrap:anywhere}
td.measure{white-space:nowrap;max-width:none}tr:last-child td{border:0}th{background:var(--tint);position:sticky;top:0;white-space:nowrap}tr:hover{background:var(--tint)}
dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:14px;border-block:1px solid var(--edge);padding:16px 0;margin:16px 0}
dd{font-size:23px;font-weight:630;margin:2px 0 0}figure{margin:18px 0;position:relative}figure button{position:absolute;right:8px;top:8px;z-index:1;opacity:.88;font-size:13px;min-height:32px}
.graphic{overflow:auto;border-radius:8px;border:1px solid var(--edge);background:white;padding-top:26px}.graphic img{display:block;width:100%;max-height:70vh}
.graphic.large img{width:1540px;max-height:none}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
${embedded ? '@container' : '@media'}(max-width:650px){${paper}{padding:20px 14px 44px}nav{gap:0}nav button{padding:7px 9px}button,select,input{min-height:42px}dd{font-size:19px}td,th{padding:10px;min-width:5.4em}.filters{max-height:170px;overflow:auto}.graphic{padding-top:40px}.row{gap:7px}}
@media print{nav,button,input,select{display:none}.sheet{overflow:visible;max-height:none}figure,tr{break-inside:avoid}${paper}{background:white;color:#112b33;padding:0}}
`;
  }
  function readerData(book) {
    const image = (page) =>
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1800 1200" width="1800" height="1200">' +
      page +
      '</svg>';
    const data = {
      ...book,
      models: book.models.map((m) => ({
        ...m,
        images: m.stocks.length || m.rules.length ? E.modelPlates(book, m).map(image) : []
      })),
      curves: book.curves.map((c) => ({
        ...c,
        image: c.samples.some((r) => Number.isFinite(r.y)) ? image(E.curvePlate(book, c)) : null
      })),
      analysis: book.analysis.map((a) => ({
        name: a.name,
        sections: E.analysisSections(book, a),
        images: Object.keys(a.charts || {})
          .filter((k) => a.charts[k].length)
          .map((k) => ({ name: book.metrics[k], image: image(E.statPlate(book, a, k)) }))
      }))
    };
    return data;
  }
  function offlineEconomy(book) {
    const json = JSON.stringify(readerData(book))
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026');
    const title = E.escapeDelivery(book.name);
    return (
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; connect-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\">" +
      '<title>' +
      title +
      '</title><style>' +
      css() +
      '</style></head><body><header><b>数值推演　/　离线报告</b><h1>' +
      title +
      '</h1></header>' +
      '<nav aria-label="报告章节"></nav><main></main><noscript>请允许此离线文件运行本地脚本。</noscript>' +
      '<script id="book" type="application/json">' +
      json +
      '</script><script>(' +
      readReport.toString() +
      ')(document,JSON.parse(document.getElementById("book").textContent))</script></body></html>'
    );
  }
  // Use the same reader locally, without evaluating a document or inheriting the editor's styles.
  const readers = new WeakMap();
  function mountDeliveryReport(view, book) {
    const saved = readers.get(book);
    const theme = document.documentElement.dataset.theme || 'light';
    if (saved) {
      saved.dataset.theme = theme;
      view.replaceWith(saved);
      return;
    }
    readers.set(book, view);
    const root = view.attachShadow({ mode: 'open' });
    const styles = document.createElement('style');
    styles.textContent = css(true);
    view.dataset.theme = theme;
    root.innerHTML =
      '<div class="paper"><header><b>数值推演　/　离线报告</b><h1></h1></header><nav aria-label="报告章节"></nav><main></main></div>';
    root.append(styles);
    root.querySelector('h1').textContent = book.name;
    root.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') e.stopPropagation();
    });
    readReport(root, book);
  }
  Object.assign(E, { offlineEconomy, readerData, mountDeliveryReport });
})();
