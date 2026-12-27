'use strict';
(() => {
  const P = window.PG;
  const style = `
    *{box-sizing:border-box}
    :root{color-scheme:light;--paper:#f6f8fa;--panel:#fff;--ink:#192a37;--soft:#526774;--line:#d6e0e6;--brand:#076f65;--tint:#e2f3ef;--warn:#9b5508;--hint:#fff5df;--gap:22px;--pad:15px;font:15px/1.6 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}
    :root.dark{color-scheme:dark;--paper:#10181f;--panel:#18232d;--ink:#e4ecf3;--soft:#adc0cc;--line:#324451;--brand:#70dbcb;--tint:#163d3d;--warn:#f8c67a;--hint:#392b1b}
    :root.compact{--pad:10px;--gap:15px}
    body{margin:0;color:var(--ink);background:var(--paper);overflow-wrap:anywhere}
    header{background:var(--panel);border-bottom:1px solid var(--line)}
    header>div,main{max-width:1340px;margin:auto;padding:0 32px}
    .top{display:flex;align-items:center;gap:14px;padding-block:18px 12px}
    .brand{color:var(--brand);flex-shrink:0;display:block}
    .title{flex:1;font-size:19px;line-height:1.4;font-weight:700;min-width:0}
    small,.muted{color:var(--soft)}
    small{font-size:13px}
    nav{display:flex;gap:24px}
    button,select,summary{cursor:pointer;touch-action:manipulation}
    button,select{background:var(--panel);border:1px solid var(--line);color:var(--ink);font:inherit;min-height:40px;max-width:100%;border-radius:7px;padding:6px 12px}
    button:disabled{opacity:.48;cursor:default}
    button:hover:not(:disabled),summary:hover{color:var(--brand);border-color:var(--brand)}
    :focus-visible{outline:3px solid var(--brand);outline-offset:2px}
    button.solid{background:var(--brand);color:var(--panel);border-color:var(--brand);font-weight:650}
    button.solid:hover:not(:disabled){color:var(--panel);filter:brightness(.91)}
    nav button{border:0;border-bottom:3px solid transparent;border-radius:0;font-weight:600;color:var(--soft);padding:10px 2px}
    nav button[aria-current=true]{color:var(--brand);border-color:currentColor}
    main{padding-block:28px 64px}
    .layout{display:grid;grid-template-columns:256px minmax(0,1fr);gap:32px;align-items:start}
    aside{position:sticky;top:20px;max-height:calc(100dvh - 40px);overflow:auto;padding:0 12px 12px 0}
    .main{min-width:0}
    .kicker{font-size:14px;color:var(--brand);font-weight:650}
    h1,h2,h3,p{margin:0}
    h1{font-size:clamp(23px,2.1vw,30px);line-height:1.35;margin-block:6px 9px;letter-spacing:-.025em}
    h2{font-size:18px;line-height:1.45;margin:24px 0 10px}
    h3{font-size:15px;margin:8px 0}
    p+p{margin-top:5px}
    aside h3{margin-top:18px;padding-left:10px}
    aside h3:first-child{margin-top:2px}
    aside button,aside summary{border:0;text-align:left;color:var(--soft);background:transparent;width:100%;padding:8px 10px;font-size:14px}
    aside button[aria-current=true]{font-weight:650;color:var(--brand);background:var(--tint);box-shadow:inset 3px 0 var(--brand)}
    aside details button{padding-left:26px}
    .mobile{display:none}
    .note{margin:var(--gap) 0;border-left:3px solid var(--brand);padding-left:14px;color:var(--soft)}
    .box,.table,details.more{background:var(--panel);border:1px solid var(--line);border-radius:10px;margin-top:var(--gap)}
    .box{padding:var(--pad) calc(var(--pad) + 4px)}
    .box h2:first-child{margin-top:0}
    .row{display:flex;flex-wrap:wrap;align-items:center;gap:9px}
    .spread{justify-content:space-between}
    .link{color:var(--brand);font-weight:600;background:transparent;border:0;min-height:36px;padding:5px 3px;text-align:left}
    .link:hover{text-decoration:underline}
    .trace{display:grid;grid-template-columns:1fr auto 1fr;gap:18px;align-items:center;padding:16px 20px}
    .trace>div{min-width:0}
    .trace .center{max-width:260px;text-align:center;color:var(--brand);font-weight:650;padding:9px 14px;background:var(--tint);border-radius:8px}
    .trace small{display:block}
    .trace button{display:block}
    .table{overflow:auto;max-height:min(70dvh,700px);margin-top:10px}
    table{border-collapse:separate;border-spacing:0;width:100%;text-align:left;font-size:14px}
    th,td{padding:var(--pad) 14px;border-bottom:1px solid var(--line);vertical-align:top}
    th{color:var(--soft);font-size:13px;white-space:nowrap;position:sticky;top:0;background:var(--panel)}
    tr:last-child td{border:0}
    tbody tr:hover,tbody tr.chosen{background:var(--tint)}
    .paths td{min-width:105px}
    .paths td:first-child{min-width:50px}
    .paths td:nth-child(3){min-width:156px}
    td small{display:block}
    .plot svg{display:block;width:100%;color:var(--brand);min-height:125px;margin:6px 0}
    .plot input{width:100%;accent-color:var(--brand);min-height:26px}
    .plot output{font-size:20px;font-weight:650}
    .warn,.message{padding:10px 14px;border-radius:6px;background:var(--hint);color:var(--warn);margin-top:15px}
    .message:empty{display:none}
    .run{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:var(--gap)}
    .run>div{min-width:0}
    .run select{width:100%;margin:6px 0 14px}
    .line{padding:10px 0;border-bottom:1px solid var(--line)}
    .line:last-child{border-bottom:0}
    .line strong{color:var(--brand)}
    ol{padding-inline-start:24px;margin:8px 0}
    li{padding:4px 0}
    summary{min-height:40px;padding:8px 12px;font-weight:600}
    .more>div{padding:0 16px 14px}
    .foot{border-top:1px solid var(--line);margin-top:28px;padding-top:14px;font-size:13px;color:var(--soft)}
    @media(max-width:850px){header>div,main{padding-inline:18px}.layout,.run{grid-template-columns:minmax(0,1fr);gap:0}.mobile{display:block;width:100%;margin-bottom:17px}aside{display:none}.top small{display:none}button,select,summary{min-height:44px}.run .box{margin-top:15px}nav{gap:16px}nav button{font-size:14px}.title{font-size:17px}.trace{padding:12px 14px;gap:8px}.trace .center{max-width:135px}main{padding-top:17px}.top{gap:10px;padding-block:13px 7px}.plot output{font-size:17px}}
    @media(max-width:540px){:root{--pad:12px;--gap:16px}.trace{display:block}.trace .center{max-width:none;margin:10px 0}.trace button{min-height:40px}.paths table,.paths tbody,.paths tr,.paths td{display:block}.paths thead{display:none}.paths td{display:grid;grid-template-columns:64px 1fr;padding:5px 12px;border:0;min-width:0!important}.paths td:before{content:attr(data-label);color:var(--soft)}.paths tr{padding:10px 0;border-bottom:1px solid var(--line)}.paths tr:last-child{border:0}.paths tr:hover{background:transparent}.paths td small{grid-column:2}.box,.table{border-radius:8px}nav{gap:8px;justify-content:space-between}nav button{font-size:13px;padding-inline:0}.brand{width:24px}header>div,main{padding-inline:13px}.top button{padding:5px 9px}}
    @media(max-width:850px){select{height:44px;font-size:16px;line-height:1.25}}
    @media print{aside,nav,button,select,.mobile,.plot input,.top small{display:none}.layout{display:block}.table{overflow:visible;max-height:none}*{color:#141e25!important;background:white!important}main{padding:0}}
  `;
  function escape(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function reader(book, esc, visible, walkPanel) {
    const main = document.querySelector('main'),
      nav = document.querySelector('nav');
    const $ = (id) => document.getElementById(id);
    const html = (selector, value) => {
      document.querySelector(selector).innerHTML = value;
    };
    const nodes = book.groups.flatMap((g) => g.nodes.map((n) => ({ ...n, group: g })));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const series = [...book.tracks, ...book.curves];
    const graph = nodes.length > 0;
    const tabs = [
      ...(graph ? [['items', '成长项']] : []),
      ...(series.length ? [['values', '等级与曲线']] : []),
      ['rules', '规则与检查'],
      ...(book.walk ? [['walk', '走查']] : [])
    ];
    let page = tabs[0][0],
      item = nodes[0],
      seriesIndex = 0,
      expanded = book.levels === 'all';
    const mode = document.getElementById('theme');
    function theme(dark) {
      const root = document.documentElement;
      root.classList.toggle('dark', dark);
      mode.textContent = dark ? '浅色' : '深色';
    }
    theme(matchMedia('(prefers-color-scheme: dark)').matches);
    mode.onclick = () => theme(!document.documentElement.classList.contains('dark'));
    const button = (cmd, text, value = '', extra = '') =>
      `<button data-cmd="${cmd}" data-value="${esc(value)}" ${extra}>${esc(text)}</button>`;
    const current = (b) => 'aria-current="' + String(b) + '"';
    const note = (s) => (s ? '<p class="note">' + esc(s) + '</p>' : '');
    const heading = (section, name, sub) =>
      `<div class="kicker">${esc(section)}</div><h1>${esc(name)}</h1><p class="muted">${esc(sub)}</p>`;
    const options = (list, id) =>
      list
        .map(
          ([key, label]) =>
            `<option value="${esc(key)}" ${key === id ? 'selected' : ''}>${esc(label)}</option>`
        )
        .join('');
    const layout = (side, content, mobile) =>
      `<div class="layout"><aside aria-label="目录">${side}</aside><div class="main">${mobile}${content}</div></div>`;
    const table = (headers, rows, cls = '') =>
      '<div class="table ' +
      cls +
      '" tabindex="0"><table><thead><tr>' +
      headers.map((t) => '<th scope="col">' + esc(t) + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows
        .map(
          (row) =>
            '<tr>' +
            row.map((v, i) => '<td data-label="' + esc(headers[i]) + '">' + v + '</td>').join('') +
            '</tr>'
        )
        .join('') +
      '</tbody></table></div>';
    const stepper = (name, num, rows) => {
      const many = rows.length && rows[0].level !== rows.at(-1).level;
      const toggle = many
        ? button(
            'toggle',
            expanded ? '折叠等级' : '展开全部等级',
            '',
            'class="link" aria-expanded="' + expanded + '"'
          )
        : '';
      return (
        '<div class="row spread"><h2>' +
        esc(name) +
        ' <small>' +
        esc(num) +
        '</small></h2>' +
        toggle +
        '</div>'
      );
    };
    const shown = (rows) => visible(rows, expanded ? 'all' : book.levels === 'all' ? 'first' : book.levels);
    function graphView() {
      const n = item;
      const pick = (v) => button('item', v.name, v.id, current(n.id === v.id));
      const side = book.groups
        .map((g) => {
          const bare = g.nodes
            .filter((r) => !r.zone)
            .map(pick)
            .join('');
          const grouped = g.zones
            .map((z) => {
              const members = g.nodes.filter((r) => r.zone === z.id);
              if (!members.length) return '';
              return (
                '<details ' +
                (!z.closed || n.zone === z.id ? 'open' : '') +
                '><summary>' +
                esc(z.name) +
                ' · ' +
                members.length +
                '</summary>' +
                members.map(pick).join('') +
                '</details>'
              );
            })
            .join('');
          return '<h3>' + esc(g.name) + '</h3>' + bare + grouped;
        })
        .join('');
      const mobile =
        '<select class="mobile" aria-label="选择成长项" id="choose-node">' +
        options(
          nodes.map((v) => [v.id, v.group.name + ' / ' + v.name]),
          n.id
        ) +
        '</select>';
      const trace = (label, list, empty) => {
        const targets = list.filter((k) => byId.has(k));
        return (
          '<div><small>' +
          label +
          '</small>' +
          (targets.map((id) => button('item', byId.get(id).name, id, 'class="link"')).join('') ||
            '<span class="muted">' + (list.length ? '参见前置条件' : empty) + '</span>') +
          '</div>'
        );
      };
      const rel =
        '<div class="box trace">' +
        trace('依赖的成长项', n.before, '无前置成长项') +
        '<div class="center">' +
        esc(n.name) +
        '</div>' +
        trace('后续成长项', n.after, '无后续成长项') +
        '</div>';
      const columns = [
        '等级',
        '取得途径',
        '前置条件',
        ...(book.costs ? ['成本'] : []),
        ...(book.effects ? ['效果'] : []),
        ...(book.notes ? ['备注'] : [])
      ];
      const rows = shown(n.rows).map((r) => [
        r.level,
        esc(r.path) + (book.density !== 'compact' ? '<small>' + esc(r.mode) + '</small>' : ''),
        esc(r.rule),
        ...(book.costs ? [esc(r.price || '无')] : []),
        ...(book.effects ? [esc(r.result || '无')] : []),
        ...(book.notes ? [esc(r.note)] : [])
      ]);
      const zone = n.group.zones.find((z) => z.id === n.zone);
      const info =
        heading(n.group.name, n.name, [n.category, n.caption].filter(Boolean).join(' · ')) +
        note([n.rule, n.note, zone?.note].filter(Boolean).join(' · ')) +
        rel;
      const facts =
        stepper('取得途径', n.rows.at(-1)?.level > 1 ? '至 ' + n.rows.at(-1).level + ' 级' : '', n.rows) +
        table(columns, rows, 'paths');
      return layout(side, info + facts + note(n.group.note) + note(book.legend), mobile);
    }
    function curveView() {
      const v = series[seriesIndex],
        track = seriesIndex < book.tracks.length;
      const label = (i) => (i < book.tracks.length ? '等级体系' : '成长曲线');
      const side = series
        .map(
          (r, i) =>
            (i === 0 || i === book.tracks.length ? '<h3>' + label(i) + '</h3>' : '') +
            button('series', r.name, i, current(i === seriesIndex))
        )
        .join('');
      const mobile =
        '<select class="mobile" id="choose-series" aria-label="选择等级或曲线">' +
        options(
          series.map((r, i) => [i, r.name]),
          seriesIndex
        ) +
        '</select>';
      const columns = ['等级', '数值', '说明', ...(track && book.effects ? ['奖励'] : [])];
      const rows = shown(v.rows).map((r) => [
        r.level,
        esc(r.value == null || r.value === '' ? '—' : r.value + (r.unit || '')),
        esc(r.rule) + (r.note ? '<small>' + esc(r.note) + '</small>' : ''),
        ...(track && book.effects ? [esc(r.result || '—')] : [])
      ]);
      const plot = v.rows.some((r) => Number.isFinite(r.value))
        ? '<div class="box plot"><div class="row spread"><output id="readout" for="point"></output><small id="grade"></small></div><div id="line"></div><input id="point" type="range" min="0" max="' +
          (v.rows.length - 1) +
          '" aria-label="查看等级数值" value="0"></div>'
        : '';
      return layout(
        side,
        heading(label(seriesIndex), v.name, v.category) +
          note(v.note) +
          plot +
          stepper(
            '逐级明细',
            v.rows.length
              ? v.rows[0].level + (v.rows.length > 1 ? '–' + v.rows.at(-1).level : '') + ' 级'
              : '无可升级的等级',
            v.rows
          ) +
          table(columns, rows, 'paths'),
        mobile
      );
    }
    function paint() {
      if (!$('point')) return;
      const list = series[seriesIndex].rows,
        vals = list.filter((r) => Number.isFinite(r.value)).map((r) => r.value);
      const hi = Math.max(...vals),
        lo = Math.min(...vals);
      const x = (i) => (list.length === 1 ? 390 : 14 + (i / (list.length - 1)) * 752);
      const y = (v) => (hi === lo ? 90 : 158 - ((v - lo) / (hi - lo)) * 140);
      let path = '',
        on = false;
      for (const [i, r] of list.entries()) {
        if (!Number.isFinite(r.value)) {
          on = false;
          continue;
        }
        path += (on ? ' L' : ' M') + x(i).toFixed(2) + ' ' + y(r.value).toFixed(2);
        on = true;
      }
      $('line').innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 780 178" fill="none" stroke="currentColor"><path d="M14 18H766 M14 88H766 M14 158H766" opacity=".22" stroke-dasharray="4 6"/><path d="' +
        path +
        '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><path id="hair" stroke-width="2" stroke-dasharray="5 6"/><circle r="6" id="pin" fill="currentColor"/></svg>';
      const scrub = () => {
        const i = Number($('point').value),
          r = list[i];
        $('readout').textContent =
          r.level + ' 级 · ' + (Number.isFinite(r.value) ? r.value + (r.unit || '') : r.rule);
        $('grade').textContent = '最低 ' + lo + '　最高 ' + hi;
        $('hair').setAttribute('d', 'M' + x(i) + ' 10V167');
        $('pin').setAttribute('cx', x(i));
        $('pin').setAttribute('cy', Number.isFinite(r.value) ? y(r.value) : -25);
      };
      $('point').oninput = scrub;
      scrub();
    }
    function rules() {
      const sections = new Map();
      for (const r of book.extras) {
        if (!sections.has(r.section)) sections.set(r.section, []);
        sections.get(r.section).push(r);
      }
      return (
        heading(book.scope, '规则与检查', book.legend) +
        [...sections]
          .map(
            ([k, list]) =>
              '<h2>' +
              esc(k) +
              '</h2>' +
              table(
                ['名称', '说明', ...(book.notes ? ['备注'] : [])],
                list.map((r) => [esc(r.name), esc(r.rule), ...(book.notes ? [esc(r.note)] : [])]),
                'paths'
              )
          )
          .join('') +
        book.notices.map((v) => '<p class="warn">' + esc(v) + '</p>').join('') +
        (!book.extras.length && !book.notices.length ? note('这份资料未附规则和检查结果。') : '')
      );
    }
    const walk = book.walk ? walkPanel(book.walk, esc, button, options) : null;
    function render() {
      nav.innerHTML = tabs.map(([k, label]) => button('page', label, k, current(page === k))).join('');
      html(
        'main',
        page === 'items'
          ? graphView()
          : page === 'values'
            ? curveView()
            : page === 'walk'
              ? walk.view()
              : rules()
      );
      if (page === 'values') paint();
      if ($('choose-node')) $('choose-node').onchange = (e) => go('item', e.target.value);
      if ($('choose-series')) $('choose-series').onchange = (e) => go('series', e.target.value);
      if (walk && page === 'walk') walk.bind(render);
      main.insertAdjacentHTML(
        'beforeend',
        '<div class="foot">' +
          esc(book.scope) +
          '　·　只读，刷新后重置' +
          (book.notices.length && page !== 'rules'
            ? '　' + button('page', '查看 ' + book.notices.length + ' 条提示', 'rules', 'class="link"')
            : '') +
          '</div>'
      );
      const active = main.querySelector('aside [aria-current=true]');
      if (active) active.parentElement.closest('aside').scrollTop = Math.max(0, active.offsetTop - 180);
    }
    function go(cmd, val) {
      if (cmd === 'page') page = val;
      else if (cmd === 'item') item = byId.get(val);
      else if (cmd === 'series') seriesIndex = Number(val);
      else if (cmd === 'toggle') expanded = !expanded;
      else if (page === 'walk') walk.act(cmd, val);
      const top = window.scrollY;
      render();
      if (['page', 'item', 'series'].includes(cmd)) window.scrollTo(0, 0);
      else window.scrollTo(0, top);
    }
    document.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-cmd]');
      if (b) go(b.dataset.cmd, b.dataset.value);
    });
    render();
  }
  // This function and the pure rule modules below run entirely in the downloaded file.
  // All moves update a temporary walk. No project editing or file APIs are installed.
  function walkPanel(raw, esc, button, options) {
    const P = window.PG,
      d = { ...P.empty(), ...raw },
      a = P.index(d);
    const starts = [
      ...d.growthPlans.map((p) => ['plan:' + p.id, '方案 · ' + p.name]),
      ...d.growthProfiles.map((p) => ['base:' + p.id, '起点 · ' + p.name]),
      ['base:', '空白起点']
    ];
    let start = starts[0][0],
      selected = '',
      w,
      message = '';
    function reset() {
      message = '';
      const plan = start.startsWith('plan:');
      const key = start.slice(5);
      try {
        w = P.newWalk(a, plan ? { planId: key } : { profileId: key });
        message = w.error || '';
      } catch (error) {
        message = error.message;
        w = null;
      }
      selected =
        a.growthPaths.get(a.steps(w?.planId).find((r) => r.kind === 'take')?.targetId)?.itemId ||
        d.growthItems[0]?.id ||
        '';
    }
    function step(action, plan = false) {
      if (!w || !action) return;
      const result = P.applyWalk(a, w, action, { plan });
      message = result.ok ? '' : result.reason;
      if (plan && result.ok) {
        const next = a.steps(w.planId)[w.position];
        if (next?.kind === 'take') selected = a.growthPaths.get(next.targetId)?.itemId || selected;
      }
    }
    function act(cmd, key) {
      message = '';
      if (cmd === 'restart') reset();
      if (!w) return;
      if (cmd === 'back') P.walkTo(w, w.cursor - 1);
      if (cmd === 'next') step(a.steps(w.planId)[w.position], true);
      if (cmd === 'try') step({ kind: 'take', targetId: key });
      if (cmd === 'end') step({ kind: 'end', outcome: key });
      if (cmd === 'begin') step({ kind: 'start' });
    }
    const line = (name, value) =>
      '<div class="row spread line"><span>' + esc(name) + '</span><strong>' + esc(value) + '</strong></div>';
    function attempt(f) {
      const n = a.growthItems.get(selected);
      if (!n) return '';
      const pick = options(
        d.growthItems.map((v) => [v.id, v.name]),
        n.id
      );
      let paths = '';
      try {
        const quote = P.quote(a, w.state, n, f);
        for (const p of quote.paths) {
          const reason = P.explain(a, quote, p);
          const eligible = p.state === true && !quote.blocked && !quote.reached && !quote.absent;
          const status = reason ? (eligible ? '已有资格，' : '') + reason : '可取得';
          const price = p.costs.map((c) => a.caption('items', c.id) + ' × ' + c.amount).join('，');
          paths +=
            '<div class="line"><div class="row spread"><div><b>' +
            esc(p.path.name) +
            '</b><small>　' +
            esc(price) +
            '</small></div>' +
            button('try', '模拟取得', p.path.id, reason ? 'disabled' : '') +
            '</div><p class="muted">' +
            esc(status) +
            '</p></div>';
        }
        if (!paths) paths = esc(P.explain(a, quote));
      } catch (err) {
        paths = esc(err.message);
      }
      return (
        '<section class="box"><h2>试走一条途径</h2><select id="attempt" aria-label="模拟成长项">' +
        pick +
        '</select>' +
        paths +
        '</section>'
      );
    }
    function view() {
      const h =
        '<div class="kicker">只读走查</div><h1>从起点逐步核对</h1><p class="muted">操作只影响本页。切换起点或刷新后从头开始。</p>';
      const select =
        '<label>走查方案或起点<select id="start">' + options(starts, start) + '</select></label>';
      const alert = '<p class="message" role="status">' + esc(message) + '</p>';
      if (!w) return h + '<div class="box">' + select + alert + '</div>';
      const next = a.steps(w.planId)[w.position],
        f = P.facts(a, w.state);
      const balance = Object.entries(f.balances)
        .map(([id, v]) => line(a.caption('items', id), v + P.resourceUnit(a.items.get(id))))
        .join('');
      const tracks = Object.entries(f.tracks)
        .map(([id, v]) =>
          line(
            a.caption('growthTracks', id),
            v.level + ' 级 · ' + v.total + ' ' + a.growthTracks.get(id).xpName
          )
        )
        .join('');
      const owned = Object.entries(f.levels)
        .filter(([, v]) => v)
        .map(([id, v]) => line(a.caption('growthItems', id), v + ' 级'))
        .join('');
      const plan = w.planId
        ? '<p class="muted">已完成 ' +
          w.position +
          ' / ' +
          a.steps(w.planId).length +
          ' 步</p><h3>' +
          esc(next ? P.walkTitle(a, next) : '方案已走完') +
          '</h3>'
        : '';
      const controls =
        '<div class="row">' +
        (w.planId ? button('next', '下一步', '', 'class="solid" ' + (next ? '' : 'disabled')) : '') +
        button('back', '上一步', '', w.cursor ? '' : 'disabled') +
        button('restart', '重新开始') +
        '</div>';
      const run = w.state.phase === 'run';
      const play = run
        ? Object.entries({
            ...P.outcomes,
            ...Object.fromEntries(d.growthOutcomes.map((v) => [v.id, v.name]))
          })
            .map(([k, v]) => button('end', v, k))
            .join('')
        : button('begin', '开始新局');
      const log = w.log
        .slice(0, w.cursor)
        .reverse()
        .map(
          (v) =>
            '<li><b>' +
            esc(v.title) +
            '</b>' +
            v.events.map((e) => '<p class="muted">' + esc(e.text) + '</p>').join('') +
            '</li>'
        )
        .join('');
      return (
        h +
        '<div class="run"><div><section class="box">' +
        select +
        plan +
        controls +
        alert +
        '</section>' +
        attempt(f) +
        '<details class="more"><summary>单独模拟开局与结算</summary><div class="row">' +
        play +
        '</div></details></div>' +
        '<div><section class="box"><h2>' +
        (run ? '第 ' + w.state.run + ' 局' : '局外') +
        ' · 当前进度</h2>' +
        (balance + tracks + owned || '<p class="muted">尚无进度</p>') +
        '</section>' +
        (log ? '<section class="box"><h2>操作记录</h2><ol reversed>' + log + '</ol></section>' : '') +
        '</div></div>'
      );
    }
    function bind(render) {
      document.getElementById('start').onchange = (e) => {
        start = e.target.value;
        reset();
        render();
      };
      const pick = document.getElementById('attempt');
      if (pick)
        pick.onchange = (e) => {
          selected = e.target.value;
          message = '';
          render();
        };
    }
    reset();
    return { view, act, bind };
  }
  function readerFile(book) {
    const L = window.LD,
      nonce = L.id().replaceAll('-', '');
    const json = JSON.stringify(book).replaceAll('<', '\\u003c');
    const code = [];
    if (book.walk) {
      code.push(`window.LD={id:${L.id},arithmetic:${L.arithmetic},attrValue:${L.attrValue}};`);
      for (const fn of P.readerModules) {
        if (fn.name !== 'progressionWalkRecords') code.push('(' + fn.toString() + ')();');
        if (fn.name === 'progressionStructure') break;
      }
    }
    const title = escape(book.title);
    return `<!doctype html><html lang="zh-CN" class="${escape(book.density)}"><head>
      <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">
      <title>${title} · 成长与解锁</title><style nonce="${nonce}">${style}</style></head>
      <body><header><div><div class="top">
      <svg class="brand" aria-hidden="true" width="33" height="33" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M8 22V12Q8 8 12 8H22M8 16H18Q24 16 24 22"/><circle cx="8" cy="25" r="3"/><circle cx="25" cy="8" r="3"/><circle cx="24" cy="25" r="3"/></svg>
      <strong class="title">${title}</strong><small>离线阅读　/　成长与解锁</small><button id="theme">深色</button>
      </div><nav aria-label="阅读内容"></nav></div></header><main></main>
      <noscript>请在启用 JavaScript 的浏览器中打开离线阅读稿。</noscript>
      <script id="data" type="application/json">${json}</script>
      <script nonce="${nonce}">'use strict';${code.join('\n')}
      (${reader})(JSON.parse(document.getElementById('data').textContent),${escape},${P.visibleGrowthRows},${book.walk ? walkPanel : 'null'});
      </script></body></html>`;
  }
  P.growthReader = readerFile;
})();
