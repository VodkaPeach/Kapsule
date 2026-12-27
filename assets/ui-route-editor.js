'use strict';
(() => {
  const U = window.UID,
    { choice, number, field, esc } = K;
  const {
    part,
    B,
    uiNote: note,
    grid,
    checkBox,
    when,
    showWhen,
    decide,
    button,
    line,
    readingRow: value
  } = U;
  const results = { waiting: '等待中', success: '成功', failure: '失败' };
  const nodeEvents = ['click', 'hold', 'swipe'];
  const allowAll = '@all',
    anyOrigin = '@any';
  U.editors.push((E) => {
    const { s, draw, commit, host } = E;
    const pick = () => s.flowPick || '';
    function routeDialog(r, from = '', target, nodeId, global = false) {
      const c = E.c,
        d = c.design;
      const start = r?.fromPageId || from || '',
        pages = U.pageList(c);
      const src = r?.anyPage || global ? allowAll : start;
      const selected = U.nodeNames(c, start);
      const items = U.actionList(E),
        states = d.uiDisplays.flatMap((o) =>
          (o.states || []).map((v) => [JSON.stringify([o.id, v.id]), o.name + ' · ' + v.name])
        );
      const edit = !!r;
      const state = r?.stateId ? JSON.stringify([r.displayId, r.stateId]) : '';
      const initial = r?.trigger || (src === allowAll || !selected.length ? 'event' : 'click');
      const common = r?.effect || (target === '' ? 'home' : target || d.uiPages.length ? 'open' : 'tip');
      const f = decide(
        edit ? '编辑响应' : '添加响应',
        field('name', '响应名称', r?.name || '') +
          grid(
            choice('from', '触发页面', [[allowAll, '任意页面'], ...pages], src),
            choice('trigger', '触发方式', Object.entries(U.triggers), initial)
          ) +
          when(
            'trigger click hold swipe',
            choice('nodeId', '操作图层', [['', '任意可交互图层'], ...selected], r?.nodeId || nodeId || '')
          ) +
          when(
            'trigger swipe',
            choice(
              'direction',
              '滑动方向',
              [['', '任意方向'], ...Object.keys(U.vectors).map((k) => [k, U.navNames[k]])],
              r?.direction || ''
            )
          ) +
          when(
            'trigger action',
            choice('capsuleId', '动作或道具', [['', '请选择'], ...items], r?.capsuleId || '')
          ) +
          when('trigger nav', choice('nav', '导航操作', Object.entries(U.navNames), r?.nav || 'confirm')) +
          when('trigger timer', number('delay', '打开后等待秒数', r?.delay ?? 1, 0)) +
          when('trigger event', field('event', '事件名', r?.event || '')) +
          when(
            'trigger state',
            grid(
              choice('state', '组件状态', [['', '请选择显示数据的状态'], ...states], state),
              choice(
                'phase',
                '触发时机',
                [
                  ['enter', '进入'],
                  ['leave', '解除']
                ],
                r?.phase || 'enter'
              )
            )
          ) +
          when(
            'trigger result',
            grid(
              field('requestName', '等待的请求名', r?.request || ''),
              choice('result', '操作结果', Object.entries(results), r?.result || 'success')
            )
          ) +
          choice('effect', '响应', Object.entries(U.effects), common) +
          when(
            'effect open replace close',
            choice(
              'targetPageId',
              '目标页面',
              [['', '当前层（关闭）或游戏画面（切换）'], ...U.names(d.uiPages)],
              r?.targetPageId || target || ''
            )
          ) +
          when('effect close', number('closeCount', '未指定目标时关闭的层数', r?.closeCount || 1, 1, 1)) +
          when('effect request', field('request', '请求名', r?.request || '')) +
          when('effect tip event', field('text', '提示或要发出的事件名', r?.text || '')) +
          '<details' +
          (r?.when?.length || r?.originPageId != null || r?.gameRef ? ' open' : '') +
          '><summary>入口与条件</summary>' +
          grid(
            choice(
              'originPageId',
              '从哪里进入',
              [[anyOrigin, '任意入口'], ...pages],
              r?.originPageId ?? anyOrigin
            ),
            choice('gameRef', '游戏场景', [['', '全部场景'], ...U.names(d.gameScenes)], r?.gameRef || '')
          ) +
          grid(
            choice('displayId', '判断依据', [['', '操作图层'], ...U.names(d.uiDisplays)], r?.displayId || ''),
            choice(
              'match',
              '条件组合',
              [
                ['all', '全部满足'],
                ['any', '至少一项']
              ],
              r?.match || 'all'
            )
          ) +
          U.conditionGroup('when', '触发条件', r?.when || []) +
          '</details>' +
          '<details><summary>优先级与并行响应</summary>' +
          grid(
            number('priority', '优先级', r?.priority || 0, 0, 1),
            checkBox('continue', '继续处理其他响应', r?.consume === false),
            checkBox('disabled', '停用此响应', r?.disabled)
          ) +
          '</details>' +
          (r ? button('dropRoute', '删除这条响应', r.id) : ''),
        (d) => {
          const v = {
            trigger: d.trigger,
            effect: d.effect,
            priority: +d.priority,
            disabled: !!d.disabled,
            consume: !d.continue
          };
          if (d.from === allowAll) v.anyPage = true;
          else if (d.from) v.fromPageId = d.from;
          if (d.originPageId !== anyOrigin) v.originPageId = d.originPageId;
          for (const key of [
            'nodeId',
            'nav',
            'event',
            'capsuleId',
            'text',
            'request',
            'gameRef',
            'direction',
            'result',
            'displayId',
            'phase'
          ])
            if (d[key]) v[key] = d[key].trim();
          if (d.targetPageId) v.targetPageId = d.targetPageId;
          if (d.effect === 'open' && !v.targetPageId) return '请选择要打开的页面';
          if (nodeEvents.includes(v.trigger) && v.anyPage) delete v.nodeId;
          if (v.trigger === 'action' && !v.capsuleId) return '请选择动作或道具';
          if (v.trigger === 'event' && !v.event) return '请填写事件名';
          if (v.trigger === 'result' && d.requestName.trim()) v.request = d.requestName.trim();
          if (v.effect === 'request' && !v.request) return '请填写请求名，方便模拟成功和失败';
          if (['tip', 'event'].includes(v.effect) && !v.text) return '请填写要显示的提示或发出的事件名';
          if (v.trigger === 'state') {
            if (!d.state) return '请先为显示数据设置状态';
            [v.displayId, v.stateId] = JSON.parse(d.state);
          }
          if (v.trigger === 'timer') v.delay = +d.delay;
          if (v.effect === 'close') v.closeCount = +d.closeCount;
          const when = U.readConditions(f, 'when', d);
          if (when.length) Object.assign(v, { when, match: d.match });
          const name =
            d.name.trim() ||
            U.triggers[v.trigger] +
              ' · ' +
              U.effects[v.effect] +
              (v.targetPageId ? U.pageName(c, v.targetPageId) : '');
          commit((ctx) => {
            const flow = E.connectPage(ctx, null);
            for (const id of [v.fromPageId, v.targetPageId, v.originPageId])
              if (id) E.connectPage(ctx, U.pageOf(ctx, id));
            if (r) {
              const i = ctx.design.uiRoutes.indexOf(r);
              ctx.design.uiRoutes[i] = { ...U.keep(r, ['id', 'flowId', 'copyId']), name, ...v };
            } else U.create(ctx.design.uiRoutes, name, { flowId: flow.id, ...v });
            s.flowPick = v.fromPageId || '';
          });
        },
        edit ? '保存' : '添加'
      );
      U.wireConditions(f);
      f.addEventListener('change', (e) => {
        if (e.target.name === 'from') {
          const id = e.target.value;
          f.elements.nodeId.innerHTML = K.options(
            [['', '任意可交互图层'], ...(id === allowAll ? [] : U.nodeNames(c, id))],
            ''
          );
        }
        showWhen(f);
      });
      showWhen(f);
      const del = f.querySelector('[data-ui=dropRoute]');
      if (del)
        del.onclick = () => {
          if (!confirm('删除「' + r.name + '」？')) return;
          f.parentElement.close();
          commit((c) => (c.design.uiRoutes = c.design.uiRoutes.filter((v) => v !== r)));
        };
    }
    E.extend('data', (r) => {
      const interaction = r.a.interaction || {};
      const routes = U.routes(E.c).filter(
        (v) => !v.anyPage && (v.fromPageId || '') === (r.n.pageId || '') && v.nodeId === r.n.id
      );
      const subtitle = [
        interaction.disabled ? '已禁用' : interaction.focus ? '可聚焦' : '',
        interaction.transparent ? '透明手势区' : ''
      ]
        .filter(Boolean)
        .join(' · ');
      return part(
        '交互与焦点',
        (subtitle ? note(subtitle) : '') +
          B('interaction', 'focus', '设置交互') +
          B('nodeRoute', 'link', '添加响应') +
          routes.map((v) => B('editRoute', 'right', v.name, v.id)).join('')
      );
    });
    function interaction() {
      const r = E.row(),
        a = r.a.interaction || {};
      const nodes = [['', '按位置推导'], ...U.nodeNames(E.c, r.n.pageId).filter(([id]) => id !== r.n.id)];
      decide(
        '交互与焦点',
        line((r.a.label || r.a.type) + ' · ' + U.range[s.scope]) +
          grid(
            checkBox('focus', '可聚焦', a.focus),
            checkBox('cancel', '取消选项，优先聚焦', a.cancel),
            checkBox('disabled', '禁用此入口', a.disabled),
            checkBox('transparent', '透明手势区', a.transparent)
          ) +
          line('透明手势区接收触摸。禁用或隐藏触屏入口会保留键鼠和手柄映射。') +
          grid(
            field('group', '导航分组', a.group || ''),
            field('tab', '标签页', a.tab || ''),
            checkBox('filter', '参与页面筛选', a.filter)
          ) +
          grid(
            ...Object.keys(U.vectors).map((dir) =>
              choice(dir, U.navNames[dir], nodes, a.directions?.[dir] || '')
            )
          ),
        (d) => {
          const directions = {};
          for (const dir in U.vectors) if (d[dir]) directions[dir] = d[dir];
          const props = {
            ...U.keep(d, ['group', 'tab']),
            directions,
            focus: !!(d.focus || d.cancel),
            cancel: !!d.cancel,
            disabled: !!d.disabled,
            transparent: !!d.transparent,
            filter: !!d.filter
          };
          E.apply([[r.n, { interaction: props }]]);
        }
      );
    }
    Object.assign(E.actions, {
      interaction,
      newRoute: () => routeDialog(null, pick()),
      newGlobal: () => routeDialog(null, '', undefined, '', true),
      editRoute: (id) => {
        const r = U.find(E.c.design.uiRoutes, id);
        if (r) routeDialog(r);
      },
      nodeRoute: () => routeDialog(null, E.main()?.pageId || '', undefined, E.main()?.id)
    });
    E.routeDialog = routeDialog;
    E.extend('overlay', () => {
      if (!s.arrows || s.view !== 'canvas' || s.player) return '';
      const arrows = U.arrows(E.c, U.pageOf(E.c, s.page));
      return (
        '<defs><marker id="nav-tip" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path fill="#61ddff" d="M0 0L6 3 0 6Z"/></marker></defs><g pointer-events="none">' +
        arrows
          .filter((v) => !E.row()?.a.interaction?.focus || v.r.n === E.main())
          .map(({ r, to }) =>
            Object.values(to)
              .map((target) => {
                const a = r.a,
                  b = target.a;
                const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
                const dx = (b.x - a.x) / d,
                  dy = (b.y - a.y) / d;
                const x1 = a.x + dx * 8 - dy * 6,
                  y1 = a.y + dy * 8 + dx * 6,
                  x2 = b.x - dx * 14 - dy * 6,
                  y2 = b.y - dy * 14 + dx * 6;
                return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#61ddff" stroke-width="2.6" marker-end="url(#nav-tip)"/>`;
              })
              .join('')
          )
          .join('') +
        '</g>'
      );
    });
  });
})();
