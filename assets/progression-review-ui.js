'use strict';
(() => {
  const P = window.PG,
    X = window.WorkspaceIO,
    { esc } = P.ui,
    { button, box, select } = X.ui;
  const word = (value) =>
    value === undefined || value === null
      ? '—'
      : typeof value === 'boolean'
        ? value
          ? '是'
          : '否'
        : typeof value === 'object'
          ? value.name ||
            value.title ||
            value.key ||
            value.notes ||
            P.conditions[value.kind] ||
            P.effects[value.kind] ||
            (value.amount != null
              ? '数量 ' + value.amount
              : Array.isArray(value)
                ? value.length + ' 项'
                : Object.keys(value).length + ' 个字段')
          : String(value);
  const value = (v) => {
    const s = word(v);
    return esc(s.length > 88 ? s.slice(0, 85) + '…' : s);
  };
  const signed = (n) => (n > 0 ? '+' : '') + P.fmt(n, { display: 6 });
  function progressHeader(c) {
    const confirmations = c.conflicts.filter((f) => f.sharedUsers);
    const pending = confirmations.filter((f) => !f.value);
    const waiting = new Set(c.conflicts.filter((f) => !f.value).map((f) => f.label + ' 需要确认'));
    const issues = c.problems.filter((p) => !waiting.has(p));
    const blocked = waiting.size - pending.length;
    if (blocked) issues.unshift('有 ' + blocked + ' 处修改与本地冲突');
    if (pending.length) issues.push(pending.length + ' 项改动会影响其他使用方');
    const counts = { ...c.counts, 冲突: c.conflicts.length - confirmations.length };
    return { counts, issues, label: blocked ? '处理冲突' : '核对使用方' };
  }
  const tabs = { rows: '逐项核对', graph: '图上对照', curve: '数值与曲线' };
  const limits = (r, label, g) => (r === '' ? true : label !== undefined && g(label, +r));
  function reviewPanels(c, target, view) {
    const review = c.growthReview,
      count = review.rows.length;
    if (!count) return '';
    const details = [];
    if (review.exceeded.length)
      details.push(
        '范围外 ' +
          review.exceeded.length +
          ' 项，已排除 ' +
          (review.exceeded.length - review.expanded.length) +
          ' 项'
      );
    if (review.shared.length)
      details.push(
        '共享对象 · ' + review.shared.slice(0, 6).join('、') + (review.shared.length > 6 ? '等' : '')
      );
    return `<div class="pg-review"><div class="io-row"><strong>已选 ${review.picked.length} / ${count} 项</strong>
      ${details.length ? '<span class="io-warning">' + esc(details.join('。')) + '</span>' : ''}
      ${c.problems.length ? '' : button('trial', '写入前验证')}</div>
      ${review.expanded.length ? box('confirmExpand', '确认扩大任务或选区范围，接收额外 ' + review.expanded.length + ' 项') : ''}
      ${review.shared.length ? box('confirmGrowthShared', '确认更新共享定义及其使用方') : ''}
      <div data-growth-panel></div></div>`;
  }
  function textChange(e, a) {
    let before = e.before,
      after = e.value;
    if (e.k === 'growthPresets' && Object.hasOwn(P.deliveryTerms, e.field)) {
      const terms = P.deliveryTerms[e.field];
      if (Object.hasOwn(terms, before)) before = terms[before];
      if (Object.hasOwn(terms, after)) after = terms[after];
    }
    if (e.cell !== undefined && e.field === 'overrides') {
      const r = a[e.k]?.get(e.id);
      try {
        const base = { ...r, overrides: { ...r.overrides } };
        delete base.overrides[e.cell];
        const inherited = (e.k === 'growthCurves' ? P.curvePoint(base, e.cell) : P.point(a, base, e.cell))
          .value;
        if (before === undefined) before = inherited;
        if (after === undefined) after = inherited;
      } catch {}
    }
    const delta = Number.isFinite(before) && Number.isFinite(after) ? signed(after - before) : '';
    return (
      '<span>' +
      value(before) +
      '</span><span>' +
      value(after) +
      (e.cell !== undefined && e.value === undefined ? '（继承）' : '') +
      '</span><span>' +
      esc(delta) +
      '</span>'
    );
  }
  function filtered(rows, v, edges) {
    const subtree = new Set(v.branch ? [v.branch] : []);
    if (v.branch) for (const id of subtree) for (const child of edges().get(id) || []) subtree.add(child);
    return rows.filter(
      (e) =>
        (!v.type || (v.type === 'denied' ? e.denied : v.type === e.display)) &&
        (!v.graph || e.graphId === v.graph) &&
        (!v.branch || subtree.has(e.itemId)) &&
        (!v.field || (e.field || e.k) === v.field) &&
        limits(v.low, e.level, (level, n) => level >= n) &&
        limits(v.high, e.level, (level, n) => level <= n)
    );
  }
  function table(rows, before, view) {
    const first = view.page * 60;
    return (
      '<div class="pg-io-table"><div class="pg-io-line pg-io-head"><b>对象与字段</b><b>当前</b><b>回传</b><b>差额</b></div>' +
      rows
        .slice(first, first + 60)
        .map((e, i) => {
          const title = [e.level != null ? e.level + ' 级' : '', e.label, P.fieldLabel(e.k, e.field)]
            .filter(Boolean)
            .join(' · ');
          const decision = e.conflict?.value || e.shared?.value;
          const action =
            decision === 'local'
              ? '保留本地'
              : decision === 'remote'
                ? '采用外部'
                : e.shared && !e.conflict
                  ? '影响使用方'
                  : P.reviewVerbs[e.display];
          const name = e.name || e.id;
          return `<div class="pg-io-line" data-pick="${first + i}" data-kind="${e.denied ? 'denied' : e.display}">
          <label><input type="checkbox" name="pick" aria-label="${esc((e.denied ? '扩大范围并接收 · ' : '接收 · ') + name + ' · ' + title)}" ${e.selected ? 'checked' : ''}>
          <span><b>${esc(name)}</b> <small>${esc(action)}</small><br>${esc(title)}
          ${e.denied ? '<em>' + esc(e.denied) + (e.selected ? ' · 已扩大范围' : ' · 默认排除') + '</em>' : ''}</span></label>
          ${textChange(e, before)}</div>`;
        })
        .join('') +
      '</div>' +
      (rows.length > 60
        ? '<div class="io-row">' +
          (first ? button('pgPrev', '上一页') : '') +
          esc(first + 1 + '–' + Math.min(first + 60, rows.length) + ' / ' + rows.length) +
          (first + 60 < rows.length ? button('pgNext', '下一页') : '') +
          '</div>'
        : '')
    );
  }
  const colors = {
    add: '#168864',
    remove: '#c75160',
    move: '#9d6cbf',
    condition: 'var(--warning-ink)',
    edit: 'var(--accent)',
    conflict: '#d65036'
  };
  function overlay(before, after, rows, id) {
    const old = before.nodes(id),
      live = after.nodes(id);
    const style = new Map();
    for (const e of rows)
      if (e.itemId && e.selected && style.get(e.itemId) !== 'conflict') style.set(e.itemId, e.display);
    const removed = old.filter(
      (r) => !after.growthItems.has(r.id) || after.growthItems.get(r.id).graphId !== id
    );
    const all = [...live, ...removed],
      b = P.bounds([...all, ...old]);
    if (!all.length) return '<p>当前范围没有可对照的成长项。</p>';
    const cx = (n) => n.x + 101,
      cy = (n) => n.y + 51;
    const links = (a, nodes, gone = false) =>
      P.lines(a, nodes)
        .map(({ from, to, c }) => {
          const current = after.growthConditions.get(c.id);
          if (gone && current?.targetId === from.id && current.pathId === c.pathId) return '';
          const changed = before.growthConditions.get(c.id)?.targetId !== from.id;
          const color = gone ? colors.remove : changed ? colors.add : 'var(--border-strong)';
          return `<path d="M${cx(from)} ${cy(from)}L${cx(to)} ${cy(to)}" stroke="${color}" stroke-width="4" ${gone ? 'stroke-dasharray="8 6"' : ''}/>`;
        })
        .join('');
    return (
      '<div class="pg-io-legend">' +
      Object.entries(colors)
        .map(([k, color]) => `<span style="--tone:${color}">${P.reviewVerbs[k]}</span>`)
        .join('') +
      '</div>' +
      `<svg viewBox="${b.x - 24} ${b.y - 24} ${b.w + 48} ${b.h + 48}" role="img" aria-label="成长图改动对照">
        ${links(before, old, true)}${links(after, live)}
        ${all
          .map((n) => {
            const prev = before.growthItems.get(n.id),
              kind =
                !after.growthItems.has(n.id) || after.growthItems.get(n.id).graphId !== id
                  ? 'remove'
                  : !prev
                    ? 'add'
                    : style.get(n.id);
            const moved = prev && (prev.x !== n.x || prev.y !== n.y);
            const color = colors[kind] || 'var(--border-strong)';
            return (
              (moved
                ? `<path d="M${cx(prev)} ${cy(prev)}L${cx(n)} ${cy(n)}" stroke="${colors.move}" stroke-dasharray="6 6" stroke-width="4"/><rect x="${prev.x}" y="${prev.y}" width="202" height="102" rx="12" fill="none" stroke="${colors.move}" stroke-dasharray="7 5" stroke-width="3"/>`
                : '') +
              `<g transform="translate(${n.x} ${n.y})"><title>${esc(n.name)}</title><rect width="202" height="102" rx="12" stroke="${color}" stroke-width="4" fill="var(--bg-panel)" ${kind === 'remove' ? 'stroke-dasharray="8 5"' : ''}/>
             <text x="101" y="44" fill="currentColor" font-size="20" text-anchor="middle">${esc(n.name.slice(0, 9))}</text>
             <text x="101" y="77" font-size="18" fill="${color}" text-anchor="middle">${P.reviewVerbs[kind] || '保留'}</text></g>`
            );
          })
          .join('')}</svg>`
    );
  }

  function numeric(before, after, rows, v) {
    const byKey = new Map();
    for (const e of rows) {
      if (!P.cellFields(e.k).length) continue;
      const key = X.token(e.k, e.id);
      if (!byKey.has(key)) byKey.set(key, { k: e.k, id: e.id, name: e.name, levels: [] });
      if (e.level != null) byKey.get(key).levels.push(e.level);
    }
    if (!byKey.size) return '<p>没有逐级数值变化。可以在清单中查看其他字段。</p>';
    if (!byKey.has(v.curve)) v.curve = byKey.keys().next().value;
    const pick = select(
      'changeCurve',
      '对照数值',
      [...byKey].map(([k, e]) => [k, P.labels[e.k] + ' · ' + e.name]),
      v.curve
    );
    const { k, id, name, levels } = byKey.get(v.curve),
      refs = [after, before].map((a) => ({ a, r: a[k].get(id) }));
    const curves = refs.map(({ a, r }) => (k === 'growthCurves' ? r : a.growthCurves.get(r?.curveId)));
    const start = Math.max(
      0,
      Math.min(...curves.map((curve) => curve?.start ?? (levels.length ? Math.min(...levels) : 1)))
    );
    const end = Math.max(
      start + 1,
      ...levels,
      ...curves.map((curve) => (curve ? curve.start + curve.count - 1 : start + 9))
    );
    let from = Math.max(start, v.slice ?? Math.min(end, levels.length ? Math.min(...levels) - 5 : start));
    if (from > end) from = start;
    const count = Math.min(end - from + 1, 200);
    const set = refs.map(({ a, r }, i) => {
      const curve = {
        name,
        display: 4,
        ...curves[i],
        unit: r?.unit || r?.xpName || curves[i]?.unit || '',
        overrides: r?.overrides || {}
      };
      const rows = Array.from({ length: count }, (_, j) => {
        const level = from + j;
        if (!r || (r.at && r.at !== level)) return { level, error: '不适用' };
        try {
          return k === 'growthCurves' ? P.curvePoint(r, level) : P.point(a, r, level);
        } catch (err) {
          return { level, error: err.message };
        }
      });
      return { curve, rows };
    });
    const chart = P.ui.plot(set, Math.min(820, Math.max(270, innerWidth - 95)), 220);
    const diffs = set[0].rows
      .map((r, i) => {
        const b = set[1].rows[i];
        if (r.value === b.value && r.error === b.error) return '';
        return `<tr><td>${r.level}</td><td>${value(b.value ?? b.error)}</td><td>${value(r.value ?? r.error)}</td><td>${b.error || r.error ? '—' : signed(r.value - b.value)}</td></tr>`;
      })
      .join('');
    return (
      pick +
      '<div class="io-row"><b>实线 · 候选</b><span>虚线 · 当前</span><span>' +
      esc(set[0].curve.unit) +
      '</span>' +
      (end - start >= 200
        ? `<label>起始等级<input name="pgSlice" type="number" min="${start}" max="${end}" value="${from}"></label>`
        : '') +
      '</div>' +
      chart.html +
      (diffs
        ? '<div class="pg-io-table"><table><thead><tr><th>等级</th><th>当前</th><th>候选</th><th>差额</th></tr></thead><tbody>' +
          diffs +
          '</tbody></table></div>'
        : '<p>此区间数值相同。未解决的冲突暂用当前值。</p>') +
      (k === 'growthCurves' && refs.every((o) => o.r)
        ? '<details open><summary>共享曲线的使用方与独立覆盖</summary>' +
          P.ui.impactHtml(P.curveImpact(before, id, refs[0].r)) +
          '</details>'
        : '')
    );
  }
  function bindReview(s, c, target, opt, view, render) {
    const review = c.growthReview,
      panel = s.$('[data-growth-panel]');
    if (!panel) return () => false;
    const before = P.index(target),
      after = P.index(c.result);
    const v = (view.growth ??= {
      tab: 'rows',
      type: '',
      field: '',
      graph: '',
      branch: '',
      low: '',
      high: '',
      page: 0
    });
    v.filters ??= innerWidth > 640;
    const graphs = new Map([...before.growthGraphs, ...after.growthGraphs]);
    const items = new Map([...before.growthItems, ...after.growthItems]);
    let edges;
    const graphList = [...graphs].map(([id, r]) => [id, r.name]);
    const { rows } = review;
    const actions = new Map(rows.map((e) => [e.display, P.reviewVerbs[e.display]]));
    const names = new Map(rows.map((e) => [e.field || e.k, P.fieldLabel(e.k, e.field) || e.label]));
    const disabled = review.invalid || c.problems.length;
    if (!disabled) s.at('trial').onclick = () => P.openTrial(before, after, c);
    let subset;
    function rememberFilters() {
      v.filters = panel.querySelector('.pg-filter-box')?.open ?? v.filters;
    }
    function choices() {
      rememberFilters();
      subset = filtered(rows, v, () => (edges ??= P.structure(after).out));
      if (v.page * 60 >= subset.length) v.page = 0;
      const tabBar = Object.entries(tabs)
        .map(
          ([k, label]) =>
            `<button type="button" class="text-btn" data-tab="${k}" aria-pressed="${v.tab === k}">${label}</button>`
        )
        .join('');
      const num = (k, name) =>
        `<label>${name}<input class="field-input" type="number" name="${k}" min="0" step="1" value="${esc(v[k])}"></label>`;
      let html = '<div class="io-row pg-io-tabs">' + tabBar + '</div>';
      if (v.tab === 'rows') {
        html +=
          '<details class="pg-filter-box" ' +
          (v.filters ? 'open' : '') +
          '><summary>筛选与批量操作 · ' +
          subset.length +
          ' 项</summary><div class="pg-io-filters">' +
          select(
            'type',
            '改动类型',
            [['', '全部类型'], ...(review.exceeded.length ? [['denied', '任务或选区外']] : []), ...actions],
            v.type
          ) +
          select('graph', '成长图', [['', '全部成长图'], ...graphList], v.graph) +
          select(
            'branch',
            '分支起点',
            [
              ['', '全部分支'],
              ...[...items]
                .filter(([, n]) => !v.graph || n.graphId === v.graph)
                .map(([id, n]) => [id, n.name])
            ],
            v.branch
          ) +
          select('field', '字段', [['', '全部字段'], ...names], v.field) +
          num('low', '起始等级') +
          num('high', '结束等级') +
          '</div>' +
          '<div class="io-row">' +
          button('pgAllow', '选中范围内改动') +
          button('pgReject', '排除筛选结果') +
          button('pgReset', '清空筛选') +
          '</div></details>' +
          (subset.length ? table(subset, before, v) : '<p>没有符合筛选条件的改动。</p>');
      } else if (v.tab === 'graph') {
        if (!graphs.has(v.overlay))
          v.overlay = rows.find((e) => graphs.has(e.graphId))?.graphId || graphList[0]?.[0];
        html += graphList.length
          ? select('overlay', '成长图', graphList, v.overlay) + overlay(before, after, rows, v.overlay)
          : '<p>当前设计还没有成长图。</p>';
      } else html += numeric(before, after, rows, v);
      panel.innerHTML = html;
      const filters = panel.querySelector('.pg-filter-box');
      if (filters)
        filters.ontoggle = () => {
          if (filters.isConnected) v.filters = filters.open;
        };
      const list = panel.querySelector('.pg-io-table');
      if (list) list.scrollTop = v.scroll || 0;
    }
    function accept(changes, on) {
      rememberFilters();
      const allow = new Set(opt.growthAllow || []),
        skip = new Set(opt.growthReject || []);
      for (const e of changes) {
        if (on) {
          skip.delete(e.key);
          if (e.denied) allow.add(e.key);
        } else {
          skip.add(e.key);
          allow.delete(e.key);
        }
      }
      v.scroll = panel.querySelector('.pg-io-table')?.scrollTop || 0;
      opt.growthAllow = [...allow];
      opt.growthReject = [...skip];
      opt.decisions = {};
      render();
    }
    panel.onclick = (event) => {
      const el = event.target.closest('button');
      if (!el) return;
      const key = el.dataset.io;
      if (el.dataset.tab) v.tab = el.dataset.tab;
      if (key === 'pgAllow')
        return accept(
          subset.filter((e) => !e.denied),
          true
        );
      if (key === 'pgReject') return accept(subset, false);
      if (key === 'pgReset')
        Object.assign(v, { type: '', field: '', graph: '', branch: '', low: '', high: '', page: 0 });
      if (key === 'pgNext') v.page++;
      if (key === 'pgPrev') v.page--;
      v.scroll = 0;
      choices();
    };
    choices();
    return (el) => {
      if (!panel.contains(el)) return false;
      if (el.name === 'pick') {
        const e = subset[+el.closest('[data-pick]').dataset.pick];
        accept([e], el.checked);
        return true;
      }
      if (el.name === 'changeCurve') {
        v.curve = el.value;
        delete v.slice;
      } else if (el.name === 'pgSlice') v.slice = el.valueAsNumber || 0;
      else if (Object.hasOwn(v, el.name)) v[el.name] = el.value;
      if (el.name === 'graph') v.branch = '';
      if (el.name === 'overlay') v.overlay = el.value;
      v.scroll = 0;
      v.page = 0;
      choices();
      return true;
    };
  }
  Object.assign(P, { reviewPanels, bindReview, progressHeader });
})();
