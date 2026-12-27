'use strict';
(() => {
  const B = window.SB,
    { btn, ib, note, row, select, area, field, pairs, form } = B,
    { esc } = K;
  function install(e) {
    const { ui, edit, actions: A, changes: C } = e;
    // Check only the open graph while editing. Other graphs are evaluated on demand.
    function reports(id) {
      if (!id) return [];
      if (!e.checkCache.has(id)) e.checkCache.set(id, B.checks(e.s, id, id === ui.machineId ? e.sc : null));
      return e.checkCache.get(id);
    }
    function previewInitial(a) {
      const states = e.d.states.filter((n) => n.machineId === a.machineId);
      form(
        '设置初始状态',
        note('「' + B.find(e.d.machines, a.machineId).name + '」当前没有初始状态。推演将从所选状态开始。') +
          select('initial', '设为初始状态', pairs(states), states[0].id),
        (v) => {
          edit((d) => (B.find(d.machines, a.machineId).initialId = v.initial), '已设置初始状态');
        },
        '应用'
      );
    }
    function review(list) {
      form(
        '处理 ' + list.length + ' 项检查',
        select(
          'status',
          '处理方式',
          [
            ['confirm', '确认符合预期'],
            ['ignore', '忽略']
          ],
          'confirm'
        ) + area('reason', '处理理由'),
        (v) => {
          if (!v.reason.trim()) return '请记录处理理由';
          edit((d) => {
            for (const a of list) B.review(d, a, v.status, v.reason.trim());
          });
        },
        '保存'
      );
    }
    let filtered = [];
    function render() {
      const d = e.d,
        all = ui.wholeCheck;
      const list = all ? d.machines.flatMap((m) => reports(m.id)) : reports(ui.machineId);
      const categories = [...new Set(list.map((a) => a.category))];
      const plans = B.byId(d.behaviorPlans),
        machines = B.byId(d.machines),
        states = B.byId(d.states),
        edges = B.byId(d.transitions);
      const caption = (a) => {
        const t = edges.get(a.transitionId);
        const name = states.get(a.stateId || t?.from)?.name || '全图';
        return (
          plans.get(a.planId).name +
          ' / ' +
          machines.get(a.machineId).name +
          ' / ' +
          name +
          (t ? ' → ' + states.get(t.to)?.name : '')
        );
      };
      if (!categories.includes(ui.category)) ui.category = '';
      if (!plans.has(ui.checkPlan)) ui.checkPlan = '';
      const q = ui.checkQuery?.trim().toLowerCase();
      const active = list.filter(
        (a) =>
          (!ui.level || a.level === ui.level) &&
          (!ui.category || a.category === ui.category) &&
          (!all || !ui.checkPlan || a.planId === ui.checkPlan) &&
          (!q || (caption(a) + ' ' + a.message).toLowerCase().includes(q))
      );
      filtered = active.filter((a) => !!a.review === !!ui.handled);
      const count = filtered.length,
        shown = ui.checkLimit || 80;
      return (
        row(
          select(
            'checkScope',
            '检查范围',
            [
              ['here', '当前图'],
              ['all', '整个工作区']
            ],
            all ? 'all' : 'here',
            '',
            true
          ),
          all
            ? select('checkPlan', '方案', [['', '全部方案'], ...pairs(d.behaviorPlans)], ui.checkPlan, '', true)
            : '',
          select('severity', '严重程度', [['', '全部级别'], '错误', '警告', '提示'], ui.level || '', '', true),
          select('category', '类别', [['', '全部类别'], ...categories], ui.category, '', true),
          field('checkQuery', '查找对象', ui.checkQuery || '', 'search', '', 'placeholder="名称或原因"'),
          btn(
            'handled',
            ui.handled ? '返回未处理' : '已处理 ' + active.filter((a) => a.review).length,
            '',
            '',
            'sb-plain'
          ),
          count ? btn('reviewAll', (ui.handled ? '批量恢复' : '批量确认') + ' ' + count + ' 项') : ''
        ) +
        (filtered
          .slice(0, shown)
          .map((a, i) => {
            const action =
              a.category === '引用'
                ? btn('showPending', '指定引用')
                : a.rule === 'initial' && d.states.some((n) => n.machineId === a.machineId)
                  ? btn('fixInitial', '预览修复', '', i)
                  : '';
            return (
              '<div class="sb-report"><small>' +
              esc(a.level + ' · ' + a.basis + ' · ' + a.category + ' · ' + caption(a)) +
              '</small>' +
              row(
                '<span>' + esc(a.message) + '</span>',
                ib('jumpCheck', 'pin', '定位', i),
                action,
                a.review ? btn('restoreReview', '恢复', '', i) : btn('review', '处理', '', i)
              ) +
              (a.review
                ? note((a.review.status === 'ignore' ? '已忽略' : '已确认') + ' · ' + a.review.reason)
                : '') +
              '</div>'
            );
          })
          .join('') || note(ui.handled ? '当前筛选下没有处理记录。' : '当前筛选下没有待处理的检查结果。')) +
        (count > shown ? btn('moreChecks', '查看更多 · 剩余 ' + (count - shown) + ' 项') : '')
      );
    }
    Object.assign(A, {
      handled: () => {
        ui.handled = !ui.handled;
        e.render();
      },
      moreChecks: () => {
        ui.checkLimit = (ui.checkLimit || 80) + 80;
        e.render();
      },
      jumpCheck: (i) => {
        const a = filtered[i];
        if (B.testKinds.includes(a.focusKind)) {
          const r = B.find(e.d[a.focusKind], a.focusId);
          const c = r.caseId ? B.find(e.d.behaviorCases, r.caseId) : r;
          e.goto(a.planId, a.machineId, true);
          const l = A.lab(c.sceneId);
          l.caseId = c.id;
          l.actions.tab(a.focusKind === 'behaviorBreaks' ? 'debug' : 'verify');
          return;
        }
        if (B.sceneKinds.includes(a.focusKind)) {
          const r = B.find(e.d[a.focusKind], a.focusId);
          e.goto(a.planId, a.machineId, true);
          const l = A.lab(r.sceneId || r.id);
          l.actions.tab(a.focusKind === 'behaviorSignals' ? 'inputs' : 'objects');
          return;
        }
        if (B.configKinds.includes(a.focusKind) || a.focusKind === 'behaviorInputs') {
          e.goto(a.planId, a.machineId, true);
          return e.openConfig(a.focusKind, a.focusId);
        }
        e.locate(
          a.machineId,
          a.focusId || a.transitionId || a.stateId,
          a.focusKind || (a.transitionId ? 'transitions' : 'states')
        );
        if (!a.focusId && !a.transitionId && !a.stateId) A.details('machine');
      },
      fixInitial: (i) => previewInitial(filtered[i]),
      review: (i) => review([filtered[i]]),
      restoreReview: (i) => edit((d) => B.review(d, filtered[i])),
      reviewAll: () => {
        if (ui.handled) edit((d) => filtered.forEach((a) => B.review(d, a)));
        else review(filtered);
      }
    });
    for (const [key, prop] of Object.entries({
      checkScope: 'wholeCheck',
      severity: 'level',
      category: 'category',
      checkPlan: 'checkPlan',
      checkQuery: 'checkQuery'
    }))
      C[key] = (v) => {
        ui[prop] = key === 'checkScope' ? v === 'all' : v;
        ui.checkLimit = 80;
        e.render();
      };
    e.unreviewed = () => reports(ui.machineId).filter((a) => !a.review).length;
    e.checks = render;
  }
  B.modules.push(install);
})();
