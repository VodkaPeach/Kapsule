'use strict';
(() => {
  const U = window.UID,
    { esc, $, choice, number, field } = K;
  const { B, button, names, selector, part, uiNote: note, readingRow: value, decide, named, grid, line } = U;
  const labels = { waiting: '等待', success: '成功', failure: '失败' };
  const pad = [
    ['prev', 'back'],
    ['up', 'up'],
    ['next', 'arrow'],
    ['left', 'left'],
    ['confirm', 'check'],
    ['right', 'right'],
    ['back', 'undo'],
    ['down', 'down']
  ];
  U.editors.push((E) => {
    const { s, draw, commit, host } = E;
    let initial,
      restore,
      timer,
      gamepad,
      priorKeys = '',
      finger,
      lastTimed;
    const walk = () => s.walk;
    const frame = () => U.walkFrame(E.c, walk());
    const topPage = () => U.pageOf(E.c, frame().pageId);
    const stop = () => {
      K.playback?.end(stop);
      E.dispatch('audioStop');
      clearInterval(timer);
      timer = null;
      lastTimed = null;
    };
    const pause = () => {
      stop();
      cancelAnimationFrame(gamepad);
      gamepad = null;
      finger = null;
    };
    const play = () => {
      if (timer) {
        stop();
        draw();
        return;
      }
      K.playback?.start('ui', stop, draw);
      let start = performance.now();
      timer = setInterval(() => {
        if (E.area.hidden || s.view !== 'walk' || !walk()) {
          pause();
          return;
        }
        const now = performance.now();
        if (!document.querySelector('dialog[open]') && !document.hidden) {
          step({ type: 'tick', seconds: Math.min(1, Math.round(now - start) / 1000) }, true);
        }
        start = now;
      }, 100);
      draw();
    };
    function pollPad() {
      gamepad = null;
      if (s.view !== 'walk' || E.area.hidden) return;
      if (!document.hidden && !document.querySelector('dialog[open]') && navigator.getGamepads) {
        let pad;
        try {
          pad = Array.from(navigator.getGamepads()).find((v) => v?.connected);
        } catch {}
        const cmd = pad && U.padInput(pad),
          key = cmd?.keys.join('|') || '';
        if (key && key !== priorKeys && K.hasWorkspaceFocus?.('ui') !== false) step(cmd);
        priorKeys = key;
      }
      gamepad = requestAnimationFrame(pollPad);
    }
    function prepare(w, previewId = '') {
      Object.assign(s, { walk: w, page: '', previewId, flowId: w.flowId, selected: [] });
      s.walkResult = null;
    }
    function restart() {
      stop();
      const p = U.find(E.c.design.uiPreviews, s.previewId);
      prepare(
        U.startWalk(E.c, {
          flowId: s.flowId,
          startPageId: s.walk.startPageId,
          preview: U.strip(p || s.walk.initial, ['name', 'id'])
        }),
        s.previewId
      );
      draw();
    }
    function step(cmd, timed = false) {
      const w = walk();
      if (!w) return;
      if (timed) {
        const group = lastTimed == null || w.elapsed - lastTimed >= 1;
        if (group) lastTimed = w.elapsed;
        U.walkStep(E.c, w, cmd, { history: group });
      } else {
        lastTimed = null;
        U.walkStep(E.c, w, cmd);
      }
      if (w.candidates.length) {
        stop();
        if (s.player) s.player = false;
        host.reveal('right');
      }
      s.walkResult = null;
      E.dispatch('walkStep', cmd, w);
      draw();
    }
    E.walkCommand = step;
    E.startWalk = (startPageId, preview) => start(startPageId, preview);
    E.addView('walk', '界面走查', 'walk', 2.5, {
      parent: 'flow',
      hideTabs: true,
      enter() {
        restore = { page: s.page || '', selected: [...s.selected], scope: s.scope };
        if (!initial) initial = { w: U.startWalk(E.c) };
        prepare(initial.w, initial.previewId);
        initial = null;
        E.fit();
      },
      leave() {
        pause();
        s.walkPage = frame().pageId;
        Object.assign(s, restore || {});
        for (const key of ['walk', 'preview', 'previewId', 'runtime', 'components', 'scroll', 'walkResult'])
          delete s[key];
        s.player = false;
      }
    });
    function start(startPageId, preview) {
      const previewId = s.previewId || '';
      const w = U.startWalk(E.c, { startPageId, preview: preview || s.preview || {} });
      if (s.view === 'walk') {
        prepare(w, previewId);
        stop();
        draw();
        return;
      }
      initial = { w, previewId };
      E.changeView('walk');
    }
    E.on('before', (state) => {
      if (s.view !== 'walk' || !s.walk) return;
      const w = walk();
      if (w.stack.some((v) => v.pageId && !U.find(state.uiDesign.uiPages, v.pageId))) {
        prepare(U.startWalk(U.context(state, s), { startPageId: '', preview: {} }));
        return;
      }
      Object.assign(
        s,
        U.keep(U.walkContext({ settings: s }, w).settings, ['scroll', 'preview', 'runtime', 'components'])
      );
      if (!gamepad) gamepad = requestAnimationFrame(pollPad);
    });
    E.on('stop', pause);
    E.on('freeze', stop);
    E.walkPlaying = () => !!timer;
    E.on('pointer', (e) => {
      if (!walk() || e.target.closest('button,select,input') || ![0, 1, 2].includes(e.button)) return false;
      e.preventDefault();
      E.stage.focus({ preventScroll: true });
      const pt = E.logical(e.clientX, e.clientY);
      finger = U.startPointer(E.c, E.rows, e, pt);
      E.stage.setPointerCapture(e.pointerId);
      return true;
    });
    E.stage.addEventListener('pointercancel', () => {
      finger = null;
    });
    E.stage.addEventListener('pointerup', (e) => {
      if (!walk() || !finger || finger.id !== e.pointerId) return;
      const command = U.finishPointer(E.c, walk(), finger, e, E.mapping.rows);
      finger = null;
      if (command) step(command);
    });
    E.on('key', (e) => {
      if (!walk() || e.metaKey || e.isComposing) return false;
      if (e.key === 'Escape' && s.player) return false;
      if (e.key === 'Escape' && host.dismiss()) return true;
      if (e.target.closest('button') && e.key === 'Enter') return true;
      const cmd = U.keyInput(e);
      if (!cmd.nav && !U.acceptsInput(E.c, walk(), 'keyboard', cmd.keys, E.mapping.rows)) return false;
      e.preventDefault();
      if (!e.repeat || Object.hasOwn(U.vectors, cmd.nav)) step(cmd);
      return true;
    });
    E.extend('previewTools', () => B('walkPreview', 'walk', '走查'));
    E.extend(
      'actions-walk',
      () =>
        B('view', 'back', '流程图', 'flow') +
        selector('walkPageId', '起点', U.pageList(E.c), walk().startPageId) +
        selector(
          'walkPreviewId',
          '预览条件',
          [['', '设计值'], ...names(E.c.design.uiPreviews)],
          s.previewId || ''
        ) +
        B('walkEvent', 'event', '触发事件') +
        '<span class="ui-gap"></span>' +
        B('player', 'play', '玩家视角')
    );
    E.extend('left-walk', () => {
      const w = walk(),
        top = frame();
      const focus = E.rows.find((v) => v.n.id === top.focus && (v.n.pageId || '') === top.pageId);
      const stack = U.openFrames(E.c)
        .reverse()
        .map((f) => {
          const p = U.pageOf(E.c, f.pageId);
          return value(
            U.pageName(E.c, f.pageId),
            f === top
              ? '当前操作'
              : p?.passive
                ? '不接收焦点'
                : U.blocked(E.c, w, f.pageId)
                  ? '输入受限'
                  : '可操作'
          );
        })
        .join('');
      const shortcuts = [
        ...new Set(
          U.routes(E.c)
            .filter((v) => v.trigger === 'event' && (v.anyPage || (v.fromPageId || '') === top.pageId))
            .map((v) => v.event)
            .filter(Boolean)
        )
      ];
      return (
        part(
          '打开的页面',
          stack +
            w.queue.map((f) => value(U.pageName(E.c, f.pageId), '排队')).join('') +
            w.stack
              .filter((f) => f.suspended)
              .map((f) => value(U.pageName(E.c, f.pageId), '已打断'))
              .join('') +
            value('焦点', focus?.a.label || focus?.a.type || '无') +
            (topPage() ? value('底层操作', U.inputModes[topPage().input] || '阻断') : '') +
            value('游戏时间', U.fmt(w.gameTime) + ' 秒 · ' + U.fmt(U.timeScale(E.c, w)) + '×')
        ) +
        part(
          '导航操作',
          '<div class="ui-walk-nav">' +
            pad
              .map(([id, icon]) =>
                B(
                  'walkNav',
                  icon,
                  { prev: '上页', next: '下页', up: '', down: '', left: '', right: '' }[id] ?? U.navNames[id],
                  id,
                  U.navNames[id]
                )
              )
              .join('') +
            '</div>' +
            B('walkBrowse', 'sliders', '筛选与滚动') +
            B('walkInput', 'pad', '模拟按键')
        ) +
        part(
          '外部事件',
          shortcuts.map((name) => B('walkSend', 'event', name, name)).join('') ||
            note('可手动触发游戏事件。'),
          B('walkEvent', 'plus', '', '', '其他事件')
        ) +
        part('验证用例', B('saveWalk', 'cases', '保存这次走查') + B('walkCases', 'list', '查看与重放'))
      );
    });
    E.extend('right-walk', () => {
      const w = walk(),
        p = topPage();
      const mapping = (p?.navigation || [])
        .map((o) => {
          const keys = E.mapping.rows
            .filter((r) => r.targets.includes(o.capsuleId))
            .map((r) =>
              r.platform === 'touch'
                ? U.find(E.c.scheme.nodes, r.keys[0])?.label || '触屏'
                : U.describeInput(E.mapping, r)
            );
          return value(U.navNames[o.nav], keys.join(' / ') || '未映射');
        })
        .join('');
      const choices = w.candidates.map((v, i) => B('walkCandidate', 'right', v.name, i)).join('');
      return (
        (s.walkResult ? part('用例结果', note(s.walkResult)) : '') +
        (choices ? part('确认本次操作', choices) : '') +
        (w.pending
          ? part(
              '等待响应 · ' + w.pending.request,
              Object.entries(labels)
                .map(([k, t]) => B('walkResult', '', '模拟' + t, k))
                .join('')
            )
          : '') +
        part(
          '临时状态',
          B('walkValue', 'sliders', '调整数值') +
            B('walkRemove', 'remove', '移除焦点项', '', '仅在本次走查隐藏该项', null, !frame().focus) +
            (mapping || note('方向键移动，回车确认，退格返回。')) +
            E.section('walkTools')
        ) +
        part(
          '事件记录',
          w.trace
            .slice(-60)
            .reverse()
            .map(
              (v) =>
                `<div class="ui-flow-trace" data-kind="${esc(v.type)}"><time>${v.time.toFixed(2)} s</time><span>${esc(v.message)}</span></div>`
            )
            .join('')
        )
      );
    });
    E.extend('bench-walk', () => {
      const w = walk(),
        pending = w.pending;
      return (
        '<div class="ui-clock">' +
        (E.walkChanged ? '<span class="ia-run-version" title="设计已更新，当前显示原结果">原版本</span>' + B('walkLatest', 'reset', '用最新设计重跑') : '') +
        B('walkPlay', timer ? 'pause' : 'play', timer ? '暂停' : '播放') +
        B('walkTick', 'next', '单步', '', '前进 0.1 秒') +
        B('walkUndo', 'undo', '回退', '', '回退一步', null, !w.history.length) +
        B('walkRestart', 'reset', '', '', '重新开始') +
        '<span>' +
        w.elapsed.toFixed(2) +
        ' 秒</span><span class="ui-gap"></span>' +
        (pending
          ? B('walkResult', 'check', '成功', 'success') + B('walkResult', 'close', '失败', 'failure')
          : '') +
        B('walkNav', 'back', '返回', 'back', '玩家返回') +
        B('saveWalk', 'cases', '', '', '保存验证用例') +
        '</div>'
      );
    });
    E.extend('overlay', () => {
      if (!walk()) return '';
      const w = walk();
      const msg = w.pending
        ? '等待响应 · ' + w.pending.request
        : w.notice || (w.trace.at(-1)?.type === 'block' ? w.trace.at(-1).message : '');
      if (!msg) return '';
      const W = E.d.w,
        H = E.d.h,
        r = Math.min(W / 900, H / 570);
      const width = Math.min(W * 0.9, (Array.from(msg).length * 18 + 54) * r);
      return (
        '<g pointer-events="none">' +
        U.art.boxS((W - width) / 2, H * 0.76, width, 43 * r, 10 * r, '#021829ed', '#a7ddeb', 1) +
        U.art.textS(
          W / 2,
          H * 0.76 + 28 * r,
          msg,
          Math.min(18 * r, (width - 20) / Array.from(msg).length),
          '#effaff',
          'middle'
        ) +
        '</g>'
      );
    });
    function replay(id) {
      const v = U.find(E.c.design.uiCases, id);
      if (!v) return;
      const result = U.replayWalk(E.c, v);
      if (s.view !== 'walk') {
        initial = { w: result.walk, previewId: v.previewId || '' };
        E.changeView('walk');
      }
      stop();
      prepare(result.walk, v.previewId || '');
      Object.assign(s, U.keep(result.c.settings, ['plan', 'sheet', 'device', 'game', 'input', 'rotated']));
      s.walkResult =
        v.name +
        ' · ' +
        (result.pass == null ? '未指定预期结果' : result.pass ? '已通过' : '未通过，结束状态已变化');
      draw();
      host.reveal('right');
    }
    Object.assign(E.settings, {
      walkPageId: (id) => start(id),
      walkPreviewId(id) {
        const v = U.find(E.c.design.uiPreviews, id);
        s.previewId = id;
        start(walk().startPageId, U.strip(v || {}, ['id', 'name']));
      }
    });
    Object.assign(E.actions, {
      walk: () => start(),
      walkFrom: (id) => start(id || ''),
      walkPreview: () => start(s.page || undefined, s.preview),
      walkPlay: play,
      walkTick: () => {
        stop();
        step({ type: 'tick', seconds: 0.1 });
      },
      walkRestart: restart,
      walkLatest() {
        if (!confirm('按最新设计重新走查？当前的临时调整和步骤会清空。')) return;
        stop();
        const c = U.context(E.source(), s);
        const startPageId = walk().startPageId;
        const page = startPageId && !U.find(c.design.uiPages, startPageId) ? undefined : startPageId;
        const preview = U.find(c.design.uiPreviews, s.previewId);
        E.walkSource = null;
        prepare(U.startWalk(c, {
          flowId: s.flowId, startPageId: page,
          preview: preview ? U.strip(preview, ['id', 'name']) : {}
        }), preview?.id);
        draw();
      },
      walkUndo() {
        stop();
        if (U.walkUndo(walk())) {
          s.walkResult = null;
          E.dispatch('rewind');
          draw();
        }
      },
      walkNav: (nav) => step({ type: 'nav', nav }),
      walkSend: (event) => step({ type: 'event', event }),
      walkResult: (result) => step({ type: 'result', result }),
      walkCandidate: (i) => step(walk().candidates[i].command),
      walkRemove: () => step({ type: 'remove', pageId: frame().pageId, nodeId: frame().focus }),
      walkEvent() {
        const suggestions = [
          ...new Set(
            U.routes(E.c)
              .filter((r) => r.trigger === 'event' && r.event)
              .map((r) => r.event)
          )
        ];
        U.bind(
          decide(
            '触发游戏事件',
            field('event', '事件名', '') + suggestions.map((id) => button('walkSend', id, id)).join(''),
            (d) => {
              if (!d.event.trim()) return '请填写事件名';
              step({ type: 'event', event: d.event.trim() });
            },
            '触发'
          ),
          E
        );
      },
      walkInput() {
        const unique = E.mapping.rows.filter((r) => r.platform !== 'touch');
        const list = unique.map((r, i) =>
          button(
            'pressKey',
            K.platforms[r.platform] +
              ' · ' +
              U.describeInput(E.mapping, r) +
              ' → ' +
              K.describe(E.mapping, r),
            r.id
          )
        );
        U.bind(
          decide(
            '模拟生效按键',
            list.join('') || line('尚未设置键鼠或手柄映射，可用内置导航。'),
            null,
            '关闭'
          ),
          E
        );
      },
      pressKey(id) {
        const r = U.find(E.mapping.rows, id);
        if (!r) return;
        const inputs = r.mode === '顺序输入' ? r.keys.map((key) => [key]) : [r.keys];
        for (const keys of inputs) step({ type: 'input', platform: r.platform, keys });
      },
      walkBrowse() {
        const top = frame(),
          items = E.rows.filter((v) => (v.n.pageId || '') === top.pageId);
        const tabs = [...new Set(items.map((v) => v.a.interaction?.tab).filter(Boolean))];
        const containers = items.filter((v) => v.a.arrange?.clip);
        decide(
          '当前页面',
          field('filter', '筛选文字', top.filter) +
            line('只筛选已启用「参与页面筛选」的图层。') +
            (tabs.length ? choice('tab', '标签页', tabs, top.tab) : '') +
            grid(
              ...containers.map((r, i) =>
                number('scroll' + i, (r.a.label || r.a.type) + ' 滚动距离', top.scroll[r.id] || 0, 0)
              )
            ),
          (d) =>
            step({
              type: 'browse',
              filter: d.filter,
              tab: d.tab || '',
              scroll: Object.fromEntries(containers.map((r, i) => [r.id, +d['scroll' + i]]))
            })
        );
      },
      walkValue() {
        const panels = E.rows.filter((r) => r.a.display);
        if (!panels.length) return host.toast('先为组件关联显示数据');
        const list = [...new Map(panels.map((r) => [r.a.displayId, r])).values()];
        const select = choice(
          'displayId',
          '显示数据',
          list.map((r) => [r.a.displayId, r.a.label || r.a.type]),
          list[0].a.displayId
        );
        const f = decide(
          '临时调整数值',
          select +
            grid(
              choice(
                'channel',
                '数值',
                [
                  ['percent', '剩余比例 %'],
                  ['current', '当前值'],
                  ['time', '剩余时间']
                ],
                list[0].a.display.ratio == null ? 'current' : 'percent'
              ),
              number('value', '改为', U.fmt((list[0].a.display.ratio ?? 0) * 100), -1e12)
            ),
          (d) => {
            const overrides = structuredClone(walk().preview.overrides || []);
            let o = overrides.find((v) => v.displayId === d.displayId);
            if (!o) {
              o = { displayId: d.displayId, values: {} };
              overrides.push(o);
            }
            if (d.channel === 'percent') {
              if (+d.value > 100 || +d.value < 0) return '比例范围为 0 至 100';
              delete o.values.current;
            }
            if (d.channel === 'current') delete o.values.percent;
            o.values[d.channel] = +d.value;
            step({ type: 'preview', changes: { overrides } });
          }
        );
        const present = () => {
          const view = list.find((r) => r.a.displayId === f.elements.displayId.value)?.a.display;
          const channel = f.elements.channel.value;
          f.elements.value.value = U.fmt(
            channel === 'percent' ? (view?.ratio ?? 0) * 100 : (view?.raw[channel] ?? 0)
          );
        };
        f.elements.displayId.onchange = present;
        f.elements.channel.onchange = present;
        present();
        f.elements.value.select();
      },
      saveWalk() {
        stop();
        draw();
        if (E.walkChanged) return host.toast('请用最新设计重跑后再保存验证用例');
        named(
          '保存验证用例',
          (U.activeFlow(E.c)?.name || '游戏画面') + ' · ' + walk().steps.length + ' 步',
          (name) => {
            if (commit((c) => U.saveWalk(c, walk(), name)) === false) return;
            host.toast('已保存验证用例');
          },
          line('保存起点、设备、控制方案、预览值、操作步骤和结束状态。不会改写游戏库存。')
        );
      },
      walkCases() {
        const list = E.c.design.uiCases;
        U.bind(
          decide(
            '走查验证用例',
            list
              .map(
                (o) =>
                  '<div class="ui-head"><b>' +
                  esc(o.name) +
                  ' · ' +
                  o.steps.length +
                  ' 步</b>' +
                  button('replayWalk', '重放', o.id) +
                  button('removeWalk', '删除', o.id) +
                  '</div>'
              )
              .join('') || line('从界面流程开始走查，随时保存一条操作路径。'),
            null,
            '关闭'
          ),
          E
        );
      },
      replayWalk: replay,
      removeWalk(id) {
        const v = U.find(E.c.design.uiCases, id);
        if (v && confirm('删除用例「' + v.name + '」？'))
          commit((c) => (c.design.uiCases = c.design.uiCases.filter((o) => o !== v)));
      }
    });
  });
})();
