'use strict';
(() => {
  const U = window.UID,
    { choice, number, field, $, esc } = K;
  const {
    B,
    names,
    heading,
    part,
    uiNote: note,
    readingRow: value,
    selector,
    decide,
    named,
    grid,
    checkBox,
    button,
    line
  } = U;
  const pageList = (c) => [['', '游戏画面'], ...names(c.design.uiPages)];
  const timeNames = { inherit: '继承', run: '继续', pause: '暂停', slow: '减速' };
  const underNames = { keep: '保留', dim: '变暗', hide: '隐藏', blur: '模糊' };
  const actionList = (E) => E.mapping.items.map((it) => [it.id, E.mapping.title(it.id)]);
  const nodeList = (c, id) => (id ? U.pageOf(c, id)?.nodes || [] : U.nodes(c).filter((n) => !n.pageId));
  const nodeNames = (c, id) => nodeList(c, id).map((n) => [n.id, n.label || n.type]);
  const showWhen = (f) => {
    for (const el of f.querySelectorAll('[data-if]')) {
      const [k, ...values] = el.dataset.if.split(' ');
      const item = f.elements.namedItem(k);
      el.hidden = !values.includes(item?.type === 'checkbox' ? (item.checked ? 'yes' : 'no') : item?.value);
      for (const u of el.querySelectorAll('input,select,textarea')) u.disabled = el.hidden;
    }
  };
  const when = (condition, html) => '<div data-if="' + condition + '">' + html + '</div>';
  Object.assign(U, { pageList, nodeList, nodeNames, actionList, underNames, timeNames, showWhen, when });
  U.editors.push((E) => {
    const { s, draw, commit, host } = E;
    const stage = $('#ui-flow-stage');
    const flow = () => U.activeFlow(E.c);
    const page = () => U.pageOf(E.c, s.flowPick);
    const entries = () => flow()?.nodes || [];
    const here = () => s.flowPick || '';
    const active = () => flow()?.id || '';
    const available = () => E.c.design.uiPages.filter((p) => !entries().some((v) => v.pageId === p.id));
    const connect = (c, p) => {
      let f = U.activeFlow(c);
      if (!f) {
        f = U.create(c.design.uiFlows, '主流程', { nodes: [{ x: 40, y: 64 }] });
        s.flowId = f.id;
      }
      const i = f.nodes.length;
      U.attachPage(f, p, 40 + (i % 3) * 267, 64 + Math.floor(i / 3) * 183);
      return f;
    };
    const pickPage = (id) => {
      if (s.page !== id) {
        s.selected = [];
        s.page = id || '';
      }
      if (s.page) E.setScope('base');
      s.tab = 'layers';
      s.flowPick = s.page;
      host.dismiss();
      if (s.view !== 'canvas') E.changeView('canvas');
      else draw();
    };
    const pick = (id, reveal = false) => {
      if (s.connecting) {
        const from = s.connecting.from;
        delete s.connecting;
        s.flowPick = from;
        draw();
        E.routeDialog(null, from, id);
        return;
      }
      s.flowPick = id || '';
      draw();
      if (reveal) host.reveal('right');
    };
    E.addView('flow', '界面流程', 'flow', 2, {
      enter(prev) {
        s.flowPick = prev === 'walk' ? (s.walkPage ?? s.flowPick) : s.page || s.flowPick || '';
      },
      leave() {
        delete s.connecting;
      },
      hideTabs: true
    });
    E.on('before', (state) => {
      const d = state.uiDesign;
      if (s.page && !U.find(d.uiPages, s.page)) s.page = '';
      if (!U.find(d.uiFlows, s.flowId)) s.flowId = d.uiFlows[0]?.id || '';
      if (!U.find(d.uiPages, s.flowPick)) s.flowPick = '';
    });
    function renderGraph() {
      const on = s.view === 'flow';
      stage.hidden = !on;
      E.stage.hidden = on;
      if (!on) return;
      if (!flow()) {
        stage.innerHTML =
          '<div class="ui-graph-empty"><h2>从游戏画面开始</h2>' +
          B('newFlow', 'plus', '新建流程') +
          B('example', 'wave', '使用沉船示例') +
          '</div>';
        return;
      }
      const g = U.flowScene(E.c, flow(), here(), true);
      const ratio =
        s.graphZoom ||
        Math.max(0.68, Math.min(1, (stage.clientWidth - 24) / g.w, (stage.clientHeight - 20) / g.h));
      stage.innerHTML = `<svg aria-label="${esc(flow().name)}" xmlns="http://www.w3.org/2000/svg" width="${g.w * ratio}" height="${g.h * ratio}" viewBox="0 0 ${g.w} ${g.h}">${g.body}</svg>`;
      if (s.showCard) {
        const card = Array.from(stage.querySelectorAll('[data-flow-page]')).find(
          (el) => el.dataset.flowPage === s.flowPick
        );
        card?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        delete s.showCard;
      }
    }
    E.on('paint', renderGraph);
    const resize = new ResizeObserver(() => {
      if (s.view === 'flow' && !E.area.hidden) renderGraph();
    });
    resize.observe(stage);
    let drag;
    stage.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('[data-flow-page]');
      if (!el || e.button !== 0) return;
      const v = entries().find((o) => (o.pageId || '') === el.dataset.flowPage);
      if (!v) return;
      e.preventDefault();
      drag = {
        el,
        v,
        x: e.clientX,
        y: e.clientY,
        id: e.pointerId,
        ratio: el.ownerSVGElement.getScreenCTM().a
      };
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId || s.connecting) return;
      const x = e.clientX - drag.x,
        y = e.clientY - drag.y;
      if (!drag.next && Math.hypot(x, y) < 4) return;
      const snap = (delta) => Math.max(8, Math.round(delta / 4) * 4);
      drag.next = { x: snap(drag.v.x + x / drag.ratio), y: snap(drag.v.y + y / drag.ratio) };
      drag.el.setAttribute('transform', `translate(${drag.next.x} ${drag.next.y})`);
    });
    stage.addEventListener('pointerup', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const { v, next } = drag;
      drag = null;
      if (next) {
        s.flowPick = v.pageId || '';
        commit(() => Object.assign(v, next));
      } else pick(v.pageId || '', true);
    });
    stage.addEventListener('pointercancel', () => {
      drag = null;
      renderGraph();
    });
    stage.addEventListener('dblclick', (e) => {
      const el = e.target.closest('[data-flow-page]');
      if (el) pickPage(el.dataset.flowPage);
    });
    stage.addEventListener('keydown', (e) => {
      const el = e.target.closest('[data-flow-page],[data-ui]');
      if (el && [' ', 'Enter'].includes(e.key)) {
        e.preventDefault();
        if (el.dataset.ui) E.actions[el.dataset.ui](el.dataset.id);
        else pick(el.dataset.flowPage, true);
      }
    });
    E.on('key', (e) => {
      if (e.key === 'Escape' && s.connecting) {
        delete s.connecting;
        draw();
        return true;
      }
    });
    E.extend('viewHeader', () =>
      s.view === 'canvas'
        ? selector('page', '编辑页面', pageList(E.c), s.page || '') +
          B('newPage', 'plus', '', '', '新建游戏页面')
        : ''
    );
    E.extend('pageTools', () =>
      part(
        '页面',
        B('editPage', 'setup', '页面设置', s.page) +
          B('focusMap', 'route', '焦点路径', '', '在画布上查看焦点路径', s.arrows) +
          B('walkFrom', 'walk', '从这里走查', s.page)
      )
    );
    E.extend('actions-flow', () => {
      if (s.connecting)
        return (
          note('从「' + U.pageName(E.c, s.connecting.from) + '」连接到…') +
          B('cancelLink', 'close', '取消连线')
        );
      return (
        (flow() ? selector('flowId', '流程', names(E.c.design.uiFlows), active()) : '') +
        B('newFlow', 'plus', '', '', '新建流程') +
        (flow() ? B('flowSettings', 'setup', '', '', '名称与起点') : '') +
        B('newPage', 'plus', '新建页面') +
        B('linkPage', 'link', '连线', '', '选择目标页面', false, !flow()) +
        '<span class="ui-gap"></span>' +
        B('graphScale', 'minus', '', '-1', '缩小') +
        B('graphScale', 'fit', '', '0', '适应画面') +
        B('graphScale', 'plus', '', '1', '放大') +
        B('walk', 'walk', '走查', '', '从起点走查', false, !flow())
      );
    });
    E.extend(
      'left-flow',
      () =>
        part(
          '流程页面',
          entries()
            .map((v) => {
              const p = U.pageOf(E.c, v.pageId),
                id = v.pageId || '',
                title = U.pageName(E.c, id);
              return B(
                'pickPage',
                p?.passive ? 'warning' : p ? 'layers' : 'screen',
                title,
                id,
                title,
                here() === id
              );
            })
            .join('') || note('新建流程后可添加已有页面。'),
          B('newPage', 'plus', '', '', '新建页面')
        ) +
        (available().length
          ? part(
              '可复用页面',
              available()
                .map((p) => B('attachPage', 'plus', p.name, p.id, '加入当前流程 · ' + p.name))
                .join('')
            )
          : '') +
        E.section('flowExtras') +
        part('检查', B('flowChecks', 'checks', '检查页面与焦点') + B('walkCases', 'cases', '验证用例'))
    );
    E.extend('right-flow', () => {
      const p = page(),
        id = here();
      if (!flow()) return part('界面流程', note('把游戏页面、弹窗和告警接到同一条操作路径上。'));
      const rules = E.c.design.uiRoutes.filter(
        (r) => (!r.flowId || r.flowId === active()) && !r.anyPage && (r.fromPageId || '') === id
      );
      const global = E.c.design.uiRoutes.filter((r) => (!r.flowId || r.flowId === active()) && r.anyPage);
      const list = (rows) =>
        rows
          .map((r) => {
            const next = r.targetPageId ? U.pageName(E.c, r.targetPageId) : r.text || r.request || '';
            return `<button class="ui-flow-rule" data-ui="editRoute" data-id="${esc(r.id)}"><b>${esc((r.disabled ? '已停用 · ' : '') + r.name)}</b><span>${esc(U.triggers[r.trigger] + ' → ' + U.effects[r.effect] + (next ? ' · ' + next : ''))}</span></button>`;
          })
          .join('');
      return (
        part(
          U.pageName(E.c, id),
          (p
            ? value('类型', U.pageKinds[p.kind]) +
              value('底层画面', underNames[p.under] || '保留') +
              value('底层操作', U.inputModes[p.input] || '阻断') +
              value('游戏时间', timeNames[p.time] || '继承') +
              (p.passive ? note('不接收焦点') : '')
            : '') +
            B('pageCanvas', 'canvas', '编辑画面', id) +
            B('walkFrom', 'walk', '从这里走查', id),
          p ? B('editPage', 'setup', '', '', '页面设置') : ''
        ) +
        part(
          '页面响应',
          list(rules) || note('选择触发方式，设置打开、返回或其他响应。'),
          B('newRoute', 'plus', '添加')
        ) +
        part(
          '任意页面',
          list(global) || note('例如缺氧时在当前画面上方显示告警。'),
          B('newGlobal', 'plus', '添加')
        ) +
        (p
          ? part('管理页面', B('detachPage', 'remove', '移出本流程') + B('deletePage', 'trash', '删除页面'))
          : '')
      );
    });
    function settings(id) {
      const p = U.pageOf(E.c, id || here());
      if (!p) return;
      const focusTargets = p.nodes.filter((n) => n.interaction?.focus).map((n) => [n.id, n.label || n.type]);
      const targets = actionList(E);
      const f = decide(
        '页面设置',
        grid(field('name', '名称', p.name), choice('kind', '类型', Object.entries(U.pageKinds), p.kind)) +
          grid(
            choice('under', '底层画面', Object.entries(underNames), p.under || 'keep'),
            choice('time', '游戏时间', Object.entries(timeNames), p.time || 'inherit')
          ) +
          when('time slow', number('speed', '时间倍率，0 至 1', p.speed ?? 0.25, 0)) +
          choice('input', '底层操作', Object.entries(U.inputModes), p.input || 'block') +
          when(
            'input allow deny',
            '<div class="ui-flow-items">' +
              (targets
                .map(([k, v]) =>
                  checkBox(
                    'allowed',
                    v,
                    p.allow?.some((q) => q.capsuleId === k),
                    k
                  )
                )
                .join('') || line('还没有可映射的动作或道具。')) +
              '</div>'
          ) +
          grid(
            choice('policy', '同组弹窗并存', Object.entries(U.onTop), p.policy || 'stack'),
            field('group', '互斥组', p.group || '')
          ) +
          grid(
            number('priority', '显示优先级', p.priority || 0, 0, 1),
            checkBox('passive', '不接收焦点', p.passive)
          ) +
          grid(
            choice('back', '玩家返回', Object.entries(U.backModes), p.back || 'pop'),
            when(
              'back target confirm',
              choice(
                'backPageId',
                '返回或确认页面',
                pageList(E.c).filter((t) => t[0] !== p.id),
                p.backPageId || ''
              )
            )
          ) +
          grid(
            choice('defaultNode', '默认焦点', [['', '自动，优先取消'], ...focusTargets], p.defaultNode || ''),
            checkBox('loop', '循环导航', p.loop)
          ) +
          '<details><summary>导航操作与映射</summary>' +
          line('可直接使用内置导航。关联动作后，沿用当前场景生效的按键。') +
          grid(
            ...Object.entries(U.navNames).map(([id, name]) =>
              choice(
                'nav-' + id,
                name,
                [['', '内置操作'], ...targets],
                p.navigation?.find((r) => r.nav === id)?.capsuleId || ''
              )
            )
          ) +
          button('newNav', '新建动作胶囊', p.id) +
          '</details>',
        (d, cmd, fd) => {
          if (!d.name.trim()) return '请填写页面名称';
          if (d.time === 'slow' && +d.speed > 1) return '时间倍率需在 0 至 1 之间';
          if (d.back === 'confirm' && !d.backPageId) return '请选择确认页面';
          const navigation = Object.keys(U.navNames).flatMap((nav) =>
            d['nav-' + nav] ? [{ nav, capsuleId: d['nav-' + nav] }] : []
          );
          commit(() => {
            Object.assign(
              p,
              U.keep(d, ['kind', 'input', 'under', 'time', 'policy', 'group', 'back', 'defaultNode']),
              {
                name: d.name.trim(),
                priority: +d.priority,
                loop: !!d.loop,
                passive: !!d.passive,
                backPageId: d.backPageId || '',
                navigation
              }
            );
            if (d.speed != null) p.speed = +d.speed;
            if (['allow', 'deny'].includes(p.input))
              p.allow = fd.getAll('allowed').map((capsuleId) => ({ capsuleId }));
          });
        }
      );
      f.addEventListener('change', () => showWhen(f));
      showWhen(f);
      f.querySelector('[data-ui=newNav]').onclick = () => {
        named(
          '新建导航动作',
          '',
          (name, d) => {
            const group = E.c.state.groups.find((g) => g.fixedRole === 'action');
            if (!group) return '请先设置动作分组';
            const it = {
              id: U.uid(),
              title: name,
              groupId: group.id,
              tags: [],
              attrs: [],
              summary: '',
              notes: ''
            };
            commit((c, state) => state.items.push(it));
            for (const menu of f.querySelectorAll('[name^="nav-"]'))
              menu.add(new Option(name, it.id, false, menu.name === 'nav-' + d.nav));
          },
          choice('nav', '关联到', Object.entries(U.navNames), 'back'),
          '新建并关联'
        );
      };
    }
    Object.assign(E.actions, {
      newFlow() {
        named(
          '新建界面流程',
          '',
          (name, d) =>
            commit((c) => {
              const f = U.create(c.design.uiFlows, name, {
                nodes: [{ x: 44, y: 72 }],
                startPageId: d.startPageId
              });
              s.flowId = f.id;
              if (d.startPageId) connect(c, U.pageOf(c, d.startPageId));
              s.flowPick = d.startPageId;
            }),
          choice('startPageId', '起点', pageList(E.c), '')
        );
      },
      flowSettings() {
        const f = flow();
        if (!f) return;
        decide(
          '界面流程',
          field('name', '流程名称', f.name) +
            choice(
              'startPageId',
              '起点',
              f.nodes.map((v) => [v.pageId || '', U.pageName(E.c, v.pageId)]),
              f.startPageId || ''
            ),
          (d, cmd) => {
            if (cmd === 'remove') {
              if (E.c.design.uiCases.some((v) => v.flowId === f.id)) return '仍有走查用例在使用这个流程';
              if (!confirm('删除当前流程和专用跳转？所有页面将保留。')) return '已取消删除';
              commit((c) => {
                c.design.uiFlows = c.design.uiFlows.filter((v) => v !== f);
                c.design.uiRoutes = c.design.uiRoutes.filter((r) => r.flowId !== f.id);
                s.flowId = '';
              });
              return;
            }
            if (!d.name.trim()) return '请填写流程名称';
            commit(() => Object.assign(f, { name: d.name.trim(), startPageId: d.startPageId }));
          },
          [
            ['remove', '删除流程'],
            ['ok', '保存']
          ].reverse()
        );
      },
      newPage() {
        named(
          '新建游戏页面',
          '',
          (name, d) => {
            commit((c) => {
              const p = U.createPage(c, name, d.kind);
              connect(c, p);
              s.flowPick = p.id;
              s.showCard = true;
              if (s.view === 'canvas') {
                s.page = p.id;
                s.selected = [];
                E.setScope('base');
              }
            });
            if (s.view === 'flow') host.reveal('right');
          },
          choice('kind', '页面类型', Object.entries(U.pageKinds), 'panel'),
          '创建'
        );
      },
      pickPage(id) {
        s.showCard = true;
        pick(id, true);
      },
      pageCanvas: pickPage,
      editPage: settings,
      attachPage(id) {
        commit((c) => {
          connect(c, U.pageOf(c, id));
          s.flowPick = id;
          s.showCard = true;
        });
      },
      linkPage() {
        s.connecting = { from: here() };
        draw();
      },
      cancelLink() {
        delete s.connecting;
        draw();
      },
      graphScale(k) {
        s.graphZoom = +k
          ? Math.min(
              2,
              Math.max(
                0.4,
                (s.graphZoom || stage.querySelector('svg')?.getScreenCTM().a || 1) * Math.pow(1.2, +k)
              )
            )
          : 0;
        renderGraph();
      },
      focusMap() {
        s.arrows = !s.arrows;
        draw();
      },
      flowChecks() {
        const issues = U.flowIssues(E.c);
        U.bind(
          decide(
            '页面与焦点检查',
            issues.length
              ? issues.map((v) => button('pickPage', v.message, v.pageId)).join('')
              : line('没有发现无法进入的页面、缺少出口或焦点问题。'),
            null,
            '关闭'
          ),
          E
        );
      },
      detachPage() {
        const f = flow(),
          p = page();
        if (!f || !p) return;
        const affected = E.c.design.uiRoutes.filter(
          (r) => r.flowId === f.id && [r.fromPageId, r.originPageId, r.targetPageId].includes(p.id)
        );
        if (
          !confirm(
            '从「' +
              f.name +
              '」移出「' +
              p.name +
              '」及 ' +
              affected.length +
              ' 条相关跳转？其他流程仍可使用此页面。'
          )
        )
          return;
        commit((c) => {
          f.nodes = f.nodes.filter((v) => v.pageId !== p.id);
          if (f.startPageId === p.id) f.startPageId = '';
          c.design.uiRoutes = c.design.uiRoutes.filter((v) => !affected.includes(v));
          s.flowPick = '';
        });
      },
      deletePage() {
        const p = page();
        if (!p) return;
        const d = E.c.design;
        const affected = d.uiRoutes.filter((r) =>
          [r.fromPageId, r.originPageId, r.targetPageId].includes(p.id)
        );
        const refs = [];
        for (const key of Object.keys(U.records))
          if (!['uiFlows', 'uiRoutes'].includes(key))
            for (const row of d[key])
              if (row !== p)
                U.references(row, (k, v) => {
                  if (k === 'uiPages' && v === p.id) refs.push(row.name);
                });
        if (refs.length) return host.toast('请先解除页面引用 · ' + [...new Set(refs)].join('、'));
        if (
          !confirm(
            '删除「' +
              p.name +
              '」的 ' +
              p.nodes.length +
              ' 个图层和 ' +
              affected.length +
              ' 条跳转？所有流程都会受影响。'
          )
        )
          return;
        commit(() => {
          for (const f of d.uiFlows) {
            f.nodes = f.nodes.filter((v) => v.pageId !== p.id);
            if (f.startPageId === p.id) f.startPageId = '';
          }
          d.uiLayouts = d.uiLayouts.filter((v) => v.pageId !== p.id);
          d.uiRoutes = d.uiRoutes.filter((v) => !affected.includes(v));
          d.uiPages = d.uiPages.filter((v) => v !== p);
          s.flowPick = '';
        });
      }
    });
    Object.assign(E.settings, {
      page: pickPage,
      flowId(id) {
        s.flowId = id;
        s.flowPick = '';
        draw();
      }
    });
    Object.assign(E, { connectPage: connect, selectPage: pickPage });
  });
})();
