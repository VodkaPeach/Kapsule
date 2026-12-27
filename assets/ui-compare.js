'use strict';
(() => {
  const U = window.UID,
    { esc, choice } = K;
  const control = (key, title, attr = '') =>
    '<button type="button" class="text-btn" data-pair="' + key + '" ' + attr + '>' + esc(title) + '</button>';
  function shortValue(v) {
    if (v === undefined) return '未设';
    if (v === null) return '清空';
    if (typeof v === 'boolean') return v ? '是' : '否';
    if (typeof v === 'number') return String(U.fmt(v));
    if (typeof v === 'string' && v.startsWith('data:')) return '文件 · ' + window.WorkspaceIO.ui.bytes(v);
    if (Array.isArray(v))
      return (
        v
          .map((q) => q.name || q.label || q.type || shortValue(q))
          .slice(0, 3)
          .join('、') + (v.length > 3 ? ' 等 ' + v.length + ' 项' : '') || '空'
      );
    if (typeof v === 'object')
      return (
        v.name ||
        v.label ||
        Object.entries(v)
          .slice(0, 4)
          .map(([k, value]) => (U.fieldNames[k] || U.changeFields[k] || k) + ' ' + shortValue(value))
          .join('，') ||
        '空'
      );
    return String(v).slice(0, 80);
  }
  function describeChanges(rows, after, before) {
    const get = (k, id) => U.find(after[k], id) || U.find(before[k], id);
    for (const row of rows) {
      if (row.k === 'uiFlows' && row.path[1]) {
        const page = get('uiPages', row.path[1]);
        if (page) row.caption = row.caption.replace(row.path[1], () => page.name);
      }
      if (row.k === 'uiLayouts') {
        const layout = get(row.k, row.id) || row.before || row.after;
        if (!layout) continue;
        const sheet = get('uiPlans', layout.uiId);
        const owner = layout.pageId
          ? get('uiPages', layout.pageId)
          : layout.kind === 'control'
            ? get('plans', layout.planId)
            : get('plans', sheet?.sourceId) || sheet;
        const node = U.find(owner?.nodes, layout.nodeId);
        const name = [
          layout.kind === 'hud' ? sheet?.name : owner?.name,
          get('gameScenes', layout.gameId)?.name,
          get('uiDevices', layout.deviceId)?.name || layout.deviceId,
          node?.label || node?.type || '图层'
        ]
          .filter(Boolean)
          .join(' / ');
        row.caption = row.caption.replace(row.id, () => name);
      }
    }
  }
  function summary(row) {
    const left = shortValue(row.before),
      right = shortValue(row.after);
    return '<b>' + esc(row.caption) + '</b><small>' + esc(left + ' → ' + right) + '</small>';
  }
  function flowFigure(c, flow = U.activeFlow(c), title = flow?.name || '界面流程') {
    const { w, h, body } = U.flowScene(c, flow, '', false);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(title)}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#f4f6fa"/>${body}</svg>`;
    return { w, h, svg: U.isolate(svg, U.uid()) };
  }
  function plot(ctx, title) {
    if (!ctx) return '<p class="section-note">此版本没有对应的画面。</p>';
    if (ctx.settings.flow && ctx.design.uiFlows.length) {
      const flow = U.activeFlow(ctx);
      return flowFigure(ctx, flow, title).svg;
    }
    return U.figure(ctx, { title }).svg;
  }
  function pair(left, right, options = {}) {
    const a = options.before || '当前版本',
      b = options.after || '导入后';
    const entry = (label, c, key) =>
      '<div class="ui-pair-frame"><div class="ui-language-actions"><strong>' +
      esc(label) +
      '</strong>' +
      (c
        ? '<span>' +
          esc([c.sheet?.name, c.game?.name, U.pageOf(c, c.settings.page)?.name].filter(Boolean).join(' / ')) +
          '</span>' +
          control(key, '试走查')
        : '') +
      '</div><div class="ui-figure">' +
      plot(c, key === 'a' ? '当前布局' : '导入后布局') +
      '</div></div>';
    return (
      '<div class="ui-revision-pair"><div class="ui-language-actions">' +
      control(
        'overlay',
        '叠加对比',
        left && right ? 'aria-pressed="false"' : 'aria-pressed="false" disabled'
      ) +
      '<label hidden data-mix>后图透明度 <input aria-label="后图透明度" type="range" min="0" max="100" value="50"></label></div>' +
      '<div class="ui-pair-stage">' +
      entry(a, left, 'a') +
      entry(b, right, 'b') +
      '</div></div>'
    );
  }
  function bindPair(root, left, right, view = {}) {
    const box = root.querySelector('.ui-revision-pair');
    if (!box) return;
    const opacity = box.querySelector('input[type=range]');
    const flip = () => {
      if (!left || !right) view.overlay = false;
      box.classList.toggle('is-overlay', !!view.overlay);
      box.querySelector('[data-pair=overlay]').setAttribute('aria-pressed', !!view.overlay);
      box.querySelector('[data-mix]').hidden = !view.overlay;
      opacity.value = view.mix ?? 50;
      box.style.setProperty('--ui-mix', opacity.value / 100);
    };
    flip();
    box.onchange = (e) => e.stopPropagation();
    opacity.oninput = () => {
      view.mix = +opacity.value;
      flip();
    };
    box.onclick = (e) => {
      const action = e.target.closest('[data-pair]')?.dataset.pair;
      if (!action) return;
      if (action === 'overlay') {
        view.overlay = !view.overlay;
        flip();
      } else trial(action === 'a' ? left : right);
    };
  }
  function trial(source) {
    const c = U.context(source.state, { ...source.settings, view: 'preview' });
    if (c.scheme) c.mapping = U.mappingFor(c);
    const start = () =>
      U.startWalk(c, { flowId: c.settings.flowId, startPageId: c.settings.page || undefined });
    let w = start(),
      current,
      rows,
      press;
    const events = [
      ...new Set(
        [...U.routes(c).filter((q) => q.trigger === 'event'), ...c.design.uiFeedback]
          .map((r) => r.event)
          .filter(Boolean)
      )
    ];
    const f = U.decide(
      '试走查',
      '<div class="ui-reading">' +
        U.line('点击画面或用方向键、回车操作。这里的选择不会写入工程。') +
        '<div tabindex="0" class="ui-figure" aria-label="可操作的游戏画面"></div><output aria-live="polite"></output>' +
        '<div class="ui-language-actions">' +
        [
          ['left', '左'],
          ['up', '上'],
          ['down', '下'],
          ['right', '右'],
          ['confirm', '确认'],
          ['back', '返回'],
          ['tick', '前进 1 秒'],
          ['undo', '退一步'],
          ['reset', '重新开始']
        ]
          .map(([id, n]) => control(id, n))
          .join('') +
        '</div>' +
        (events.length
          ? '<div class="ui-language-actions">' +
            events.map((name, i) => control('event', name, 'data-which="' + i + '"')).join('') +
            '</div>'
          : '') +
        '<div data-results class="ui-language-actions">' +
        control('success', '模拟成功') +
        control('failure', '模拟失败') +
        '</div></div>',
      null,
      '结束走查'
    );
    const host = f.querySelector('.ui-figure');
    const render = () => {
      current = U.walkContext(c, w);
      const result = U.figure(current, { title: '候选走查' });
      rows = result.rows;
      host.innerHTML = result.svg;
      const focus = U.walkFrame(c, w);
      f.querySelector('output').textContent =
        w.stack.map((v) => U.pageName(c, v.pageId)).join(' › ') +
        '　' +
        (U.find(U.pageOf(c, focus.pageId)?.nodes, focus.focus)?.label || '') +
        '　' +
        (w.notice || w.trace.at(-1)?.message || '');
      f.querySelector('[data-results]').hidden = !w.pending;
    };
    const step = (cmd) => {
      U.walkStep(c, w, cmd);
      render();
    };
    f.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pair]');
      if (!b) return;
      const key = b.dataset.pair;
      if (key === 'reset') {
        w = start();
        render();
      } else if (key === 'undo') {
        U.walkUndo(w);
        render();
      } else if (key === 'tick') step({ type: 'tick', seconds: 1 });
      else if (key === 'event') step({ type: 'event', event: events[+b.dataset.which] });
      else if (key === 'success' || key === 'failure') step({ type: 'result', result: key });
      else step({ type: 'nav', nav: key });
    });
    const point = (e) =>
      new DOMPoint(e.clientX, e.clientY).matrixTransform(host.firstElementChild.getScreenCTM().inverse());
    host.onpointerdown = (e) => {
      const p = point(e),
        hit = U.hitInput(current, rows, p);
      if (hit) {
        host.setPointerCapture(e.pointerId);
        press = { hit, p, time: e.timeStamp };
      }
    };
    host.onpointerup = (e) => {
      if (press) {
        const p = point(e);
        step(U.gestureInput(press.hit, p.x - press.p.x, p.y - press.p.y, e.timeStamp - press.time));
        press = null;
      }
    };
    host.onpointercancel = () => (press = null);
    f.onkeydown = (e) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.key === 'Escape' ||
        e.key === 'Tab' ||
        (e.key === 'Enter' && e.target.matches('button'))
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      step(U.keyInput(e));
    };
    render();
    host.focus();
  }
  Object.assign(U, {
    describeChanges,
    flowFigure,
    shortValue,
    changeSummary: summary,
    revisionPair: pair,
    bindRevisionPair: bindPair,
    trial
  });
})();
