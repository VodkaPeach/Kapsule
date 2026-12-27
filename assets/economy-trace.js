'use strict';
(() => {
  const E = window.EC,
    { esc } = K,
    { button, select, toolrow, line, nav, note, qty, fmt, parts, empty } = E.labUI;
  parts.push((L) => {
    const { v, state, views, panels, fields, actions, context } = L;
    const init = () => {
      const first = v.d.ecDefinitions[0];
      if (!state.deps || !L.data(state.deps.k, state.deps.id))
        state.deps = first ? { k: 'ecDefinitions', id: first.id } : null;
      return state.deps;
    };
    function detail(k, r, sc, c) {
      if (!r) return '';
      const key = E.keyOf(k, r.id);
      try {
        if (key) {
          const a = c.resolve(key);
          return a.source + '　' + qty(a.value, a.unit);
        }
        if (k === 'ecCells') {
          const a = c.grid().read(r.rowId, r.columnId);
          return a.source + '　' + qty(a.value, a.unit);
        }
        if (k === 'ecPoints') return fmt(r.at) + ' → ' + fmt(r.amount);
        if (k === 'ecRules') return E.operations[r.kind];
        if (r.formula !== undefined) return sc.readable(r.formula);
        if (r.value !== undefined) return fmt(r.value);
      } catch (e) {
        return e.message;
      }
      return '';
    }
    const typeNames = [
      'ecDefinitions',
      'ecBindings',
      'ecStocks',
      'ecQueries',
      'ecCurves',
      'ecColumns',
      'ecTables',
      'ecPlans',
      'ecRules'
    ];
    views.deps = (key, side = false) => {
      const focus = init();
      if (!focus)
        return empty(
          '从数值定义开始',
          '建立公式后，可以查看取值来源和所有使用位置。',
          E.ui.button('new', '新建数值', { k: 'ecDefinitions' })
        );
      const c = context(),
        direction = focus.direction || 'sources';
      const graph = E.dependencyTree(v.sc, focus.k, focus.id, direction);
      const kinds = [...new Set([focus.k, ...typeNames])].filter((k) => v.sc.m[k]?.size);
      const head = side
        ? ''
        : toolrow(
            select(
              'dep-type',
              '对象类型',
              kinds.map((k) => [k, E.labels[k] || '胶囊']),
              focus.k
            ) +
              select(
                'dep-id',
                '起点',
                [...v.sc.m[focus.k].values()]
                  .slice(0, 5000)
                  .map((a) => [a.id, E.display(v.sc.m, focus.k, a)]),
                focus.id
              ) +
              select(
                'dep-direction',
                '查询方向',
                { sources: '展开输入来源', users: '反查使用位置' },
                direction
              ) +
              nav(focus.k, focus.id, '打开原对象', '')
          );
      return (
        head +
        '<div class="ec-tree" data-keep="trace">' +
        graph
          .map((a, i) => {
            const row = v.sc.m[a.k].get(a.id),
              text = detail(a.k, row, v.sc, c);
            return (
              '<div class="ec-branch" style="--indent:' +
              Math.min(a.depth, 12) +
              '"><span class="ec-branch-kind">' +
              (a.depth ? (direction === 'users' ? '用在 ' : '读取 ') : '') +
              esc(E.labels[a.k] || '胶囊') +
              '</span>' +
              button('dep-focus', a.name, a.id, 'ec-link', 'data-k="' + esc(a.k) + '"') +
              '<span class="ec-fill"></span>' +
              nav(a.k, a.id, '定位') +
              (text ? '<p>' + esc(text) + '</p>' : '') +
              (row.formula !== undefined ? '<code>' + esc(v.sc.readable(row.formula)) + '</code>' : '') +
              (a.repeated ? note(a.cycle ? '循环依赖' : '此来源已在上方展开') : '') +
              '</div>'
            );
          })
          .join('') +
        (graph.length >= 120 ? note('显示前 120 项。选择一个对象可以从该处继续展开。') : '') +
        '</div>'
      );
    };
    panels.deps = () => {
      const focus = init();
      if (!focus) return { title: '依赖查询', html: note('请先创建一个数值定义。') };
      const row = L.data(focus.k, focus.id);
      return {
        title: '取值过程',
        html:
          '<h2>' +
          esc(E.display(v.sc.m, focus.k, row)) +
          '</h2>' +
          note(detail(focus.k, row, v.sc, context())) +
          (row.formula !== undefined
            ? '<code class="ec-equation">' + esc(v.sc.readable(row.formula)) + '</code>'
            : '') +
          nav(focus.k, focus.id, '定位到原对象') +
          line(
            button('trace-direction', '查看输入', 'sources') +
              button('trace-direction', '查看使用位置', 'users')
          )
      };
    };
    const focus = (k, id, direction) => {
      state.deps = { k, id, direction: direction || state.deps?.direction };
      L.redraw();
    };
    fields['dep-type'] = (el) => focus(el.value, v.sc.m[el.value].keys().next().value);
    fields['dep-id'] = (el) => focus(state.deps.k, el.value);
    fields['dep-direction'] = (el) => focus(state.deps.k, state.deps.id, el.value);
    actions['dep-focus'] = (id, el) => focus(el.dataset.k, id);
    actions['trace-direction'] = (d) => focus(state.deps.k, state.deps.id, d);
    function summary(key, ledger) {
      if (!v.d.ecModels.length) return note('还没有经济模型。');
      const ctx = context(key || v.modelId),
        sc = ctx.sc,
        run = E.simulate(sc);
      return (
        '<div class="ec-tuning"><h3>' +
        esc(sc.model.name) +
        ' · ' +
        (ledger ? '试算流水' : '执行流程') +
        '</h3>' +
        (ledger && run.last.net != null ? note('单局净收益 ' + qty(run.last.net, run.unit)) : '') +
        run.events
          .slice(ledger ? 0 : 1, 250)
          .map((e) => {
            const r = sc.m.ecRules.get(e.id),
              flow = r
                ? [r.inputs, r.outputs]
                    .map((legs) => (legs || []).map((x) => sc.m.ecStocks.get(x.stockId)?.name).join('、'))
                    .filter(Boolean)
                    .join(' → ')
                : '';
            return (
              '<div class="ec-before"><b>' +
              esc(e.name) +
              '</b>　' +
              esc((ledger ? E.ui.status[e.status] : E.operations[r?.kind]) || e.reason || '时间推进') +
              '<p>' +
              esc(
                ledger
                  ? e.changes
                      .map(
                        (ch) =>
                          sc.m.ecStocks.get(ch.stockId)?.name + ' ' + fmt(ch.before) + ' → ' + fmt(ch.after)
                      )
                      .join('，')
                  : flow
              ) +
              '</p></div>'
            );
          })
          .join('') +
        '</div>'
      );
    }
    views.ledger = (k) => summary(k, true);
    views.flow = (k) => summary(k, false);
  });
})();
