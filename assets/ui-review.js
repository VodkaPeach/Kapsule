'use strict';
(() => {
  const X = window.WorkspaceIO,
    U = window.UID;
  const { esc, options } = K;
  const button = (id, text) =>
    '<button type="button" class="text-btn" data-ui-review="' + id + '">' + esc(text) + '</button>';
  const pick = (k, label, values, now) =>
    '<label>' + label + '<select data-scene-key="' + k + '">' + options(values, now) + '</select></label>';
  function start(c) {
    const d = c.result.uiDesign;
    const pick = (k) => d[k].find((v) => c.included[k].has(v.id));
    const at = c.opt.uiTask?.view;
    const layout = d.uiLayouts.find((v) => v.gameId && c.included.uiLayouts.has(v.id)) || pick('uiLayouts');
    const sheet = pick('uiPlans') || U.find(d.uiPlans, layout?.uiId) || d.uiPlans[0];
    return {
      sheet: sheet?.id,
      game: layout?.gameId || '',
      device: layout?.deviceId || '',
      page: pick('uiPages')?.id || layout?.pageId || '',
      plan: layout?.planId || sheet?.recommendedId,
      flowId: pick('uiFlows')?.id,
      input: 'touch',
      ...at
    };
  }
  function sceneOptions(state, v) {
    const d = state.uiDesign;
    return (
      '<div class="ui-compare-options">' +
      (d.uiPlans.length ? pick('sheet', '界面方案', U.names(d.uiPlans), v.sheet) : '') +
      (d.gameScenes.length
        ? pick('game', '游戏场景', [['', '通用'], ...U.names(d.gameScenes)], v.game)
        : '') +
      (d.uiPages.length ? pick('page', '画面', [['', '游戏画面'], ...U.names(d.uiPages)], v.page) : '') +
      (d.uiPreviews.length
        ? pick('previewId', '预览条件', [['', '设计值'], ...U.names(d.uiPreviews)], v.previewId)
        : '') +
      pick(
        'device',
        '设备',
        [['', '方案屏幕'], ...Object.keys(U.presets).map((k) => [k, k]), ...U.names(d.uiDevices)],
        v.device
      ) +
      (d.uiFlows.length ? pick('flowId', '界面流程', U.names(d.uiFlows), v.flowId) : '') +
      '</div>'
    );
  }
  function controls(c, view) {
    const rows = c.uiReview.rows;
    if (!rows.length) return '';
    view.scene ??= start(c);
    U.describeChanges(rows, X.rows(c.result), c.m.original);
    const fields = Object.entries(U.categories)
      .map(([key, label]) => {
        const sub = rows.filter((v) => v.category === key);
        if (!sub.length) return '';
        const selected = sub.filter((v) => v.take).length;
        return (
          '<label><input type="checkbox" data-category="' +
          key +
          '" ' +
          (selected && selected === sub.length ? 'checked' : '') +
          '>' +
          label +
          ' ' +
          selected +
          ' / ' +
          sub.length +
          '</label>'
        );
      })
      .join('');
    return (
      '<div class="ui-import-review"><div class="ui-choice-strip"><strong>接收修改</strong>' +
      fields +
      '</div>' +
      '<div class="ui-scene-holder">' +
      sceneOptions(c.result, view.scene) +
      '</div>' +
      '<div data-figure-preview></div>' +
      '<div class="ui-review-changes"><div class="ui-change-list"></div><div class="ui-language-actions" data-step-list></div></div></div>'
    );
  }
  function bindReview(s, c, target, opt, view, render) {
    const root = s.body.querySelector('.ui-import-review');
    if (!root) return;
    const rows = c.uiReview.rows;
    const selection = view.scene;
    const showPair = () => {
      const config = { ...selection, view: 'preview' };
      const forState = (state) => {
        const d = state.uiDesign;
        if (config.flow && config.flowId && !U.find(d.uiFlows, config.flowId)) return;
        if (
          !config.flow &&
          ((config.sheet && !U.find(d.uiPlans, config.sheet)) ||
            (config.page && !U.find(d.uiPages, config.page)))
        )
          return;
        return U.context(state, { ...config });
      };
      const left = forState(target),
        right = forState(c.result);
      const here = root.querySelector('[data-figure-preview]');
      try {
        here.innerHTML = U.revisionPair(left, right);
        U.bindRevisionPair(here, left, right, view);
      } catch (e) {
        here.innerHTML = U.line('当前画面无法预览 · ' + e.message);
      }
    };
    showPair();
    for (const cb of root.querySelectorAll('[data-category]')) {
      const group = rows.filter((r) => r.category === cb.dataset.category);
      cb.indeterminate = !cb.checked && group.some((r) => r.take);
    }
    const next = () => {
      opt.decisions = {};
      opt.confirmScope = false;
      render();
    };
    const use = (row, value) => {
      (opt.uiChoices ??= {})[row.key] = value;
    };
    const list = root.querySelector('.ui-change-list'),
      pager = root.querySelector('[data-step-list]');
    function paintList() {
      const first = view.changePage || 0;
      list.innerHTML = rows
        .slice(first, first + 36)
        .map(
          (r, i) =>
            '<div class="ui-change-row"><label><input type="checkbox" data-ui-change="' +
            (first + i) +
            '" ' +
            (r.take ? 'checked' : '') +
            '><span>' +
            U.changeSummary(r) +
            '</span></label><span>' +
            U.categories[r.category] +
            '</span>' +
            button(String(first + i), '查看') +
            '</div>'
        )
        .join('');
      if (rows.length > 36)
        pager.innerHTML =
          (first ? button('prev', '上一页') : '') +
          (first + 1) +
          '–' +
          Math.min(first + 36, rows.length) +
          ' / ' +
          rows.length +
          (rows.length > first + 36 ? button('next', '下一页') : '');
      list.scrollTop = view.changesScroll || 0;
    }
    paintList();
    root.onclick = (e) => {
      const key = e.target.closest('[data-ui-review]')?.dataset.uiReview;
      if (!key) return;
      if (key === 'prev' || key === 'next') {
        view.changePage = (view.changePage || 0) + (key === 'prev' ? -36 : 36);
        view.changesScroll = 0;
        paintList();
        return;
      }
      const row = rows[Number(key)],
        d = c.result.uiDesign;
      selection.flow = row.k === 'uiFlows' && row.category === 'editor';
      if (row.k === 'uiFlows') selection.flowId = row.id;
      if (row.k === 'uiPages') selection.page = row.id;
      if (row.k === 'uiPlans') Object.assign(selection, { sheet: row.id, page: '' });
      if (row.k === 'plans')
        Object.assign(selection, { sheet: U.primary(c.result, row.id)?.id, plan: row.id, page: '' });
      if (row.k === 'uiLayouts') {
        const item = U.find(d.uiLayouts, row.id) || U.find(target.uiDesign.uiLayouts, row.id);
        if (item)
          Object.assign(selection, {
            game: item.gameId || '',
            sheet: item.uiId || selection.sheet,
            page: item.pageId || '',
            device: item.deviceId || '',
            plan: item.planId || selection.plan,
            rotated: !!item.rotated
          });
      }
      root.querySelector('.ui-scene-holder').innerHTML = sceneOptions(c.result, selection);
      showPair();
      root.querySelector('[data-figure-preview]').scrollIntoView({ block: 'nearest' });
    };
    return (el) => {
      if (!root.contains(el)) return false;
      const { category, uiChange, sceneKey } = el.dataset;
      if (sceneKey) {
        selection[sceneKey] = el.value;
        selection.flow = false;
        if (sceneKey === 'sheet') selection.plan = U.find(c.result.uiDesign.uiPlans, el.value)?.recommendedId;
        if (sceneKey === 'previewId' && el.value) {
          selection.page = '';
          const field = root.querySelector('[data-scene-key=page]');
          if (field) field.value = '';
        }
        showPair();
        return true;
      }
      view.changesScroll = list.scrollTop;
      if (category) for (const row of rows.filter((v) => v.category === category)) use(row, el.checked);
      else if (uiChange !== undefined) use(rows[Number(uiChange)], el.checked);
      else return true;
      next();
      return true;
    };
  }
  Object.assign(U, { reviewPanel: controls, bindReview, sceneOptions });
})();
