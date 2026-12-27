'use strict';
(() => {
  const L = window.LD,
    { $, esc } = K;
  const { btn, ib, note, select, field, pairs, clock, hook, walkPanel: panel } = L;
  function install(e) {
    const { ui, board, actions, changes } = e;
    let session;
    const root = $('#ld-bottom');
    const active = () => (session && ui.walk === session ? session : null);
    const { stop, play, pause, seek, step, perform } = L.walkController(e, active, refresh);
    function focus(fit = false) {
      const { w } = session,
        c = e.camera(),
        q = w.q;
      session.floor = q.floorId;
      e.setPose(
        fit
          ? L.fit(w.sc.visible, c.w, c.h, L.compact() ? 22 : 36, w.level.grid)
          : { x: q.pos[0], y: q.pos[1], z: c.z }
      );
    }
    function syncText(selector, text) {
      const el = e.area.querySelector(selector);
      if (el && el.textContent !== text) el.textContent = text;
    }
    function changesOfRun(p) {
      const { w } = p,
        q = w.q;
      const label = w.atEnd ? (p.playing ? '暂停' : '播放') : p.playing ? '暂停' : '回放';
      const key = [
        label,
        q.pc,
        q.pending?.kind,
        q.block,
        q.exited,
        w.ready,
        w.canAuto,
        w.cursor === 0,
        w.atEnd
      ].join('/');
      if (p.controls === key) return;
      p.controls = key;
      for (const a of e.area.querySelectorAll('[data-ld=walkPlay]')) {
        a.innerHTML = L.icon(p.playing ? 'pause' : 'play') + label;
        a.disabled = w.atEnd && (!w.ready || (p.mode === 'route' && !w.canAuto));
      }
      for (const a of root.querySelectorAll('[data-ld=walkBack]')) a.disabled = !w.cursor;
      for (const a of root.querySelectorAll('[data-ld=walkNext]'))
        a.disabled = w.atEnd && (!w.ready || (p.mode === 'route' && !w.canAuto));
      for (const a of root.querySelectorAll('[data-ld=walkWait]')) a.disabled = !w.ready;
      let current;
      const visited = new Set(w.log.slice(0, q.logEnd).map((l) => l.stepId));
      for (const [i, a] of [...e.area.querySelectorAll('[data-ld=walkStep]')].entries()) {
        const here = i === q.pc && !q.finished;
        a.classList.toggle('is-on', here);
        a.classList.toggle('ld-complete', visited.has(w.journey.steps[i].id));
        a.disabled = !visited.has(w.journey.steps[i].id) && !here;
        if (here) current = a;
      }
      if (current && current.offsetParent && p.mode === 'route') {
        const list = current.parentElement,
          top = current.getBoundingClientRect().top - list.getBoundingClientRect().top;
        if (top > list.offsetHeight - 36 || top < 0) list.scrollTop += top - 62;
      }
    }
    function refresh() {
      const p = active();
      if (!p) return;
      const { w } = p,
        q = w.q;
      const slider = root.querySelector('[name=walkScrub]');
      if (!slider) return;
      if (p.floor !== q.floorId) focus(true);
      if (p.follow) focus();
      if (p.marks !== w.checkpoints.length) {
        e.renderDock();
        return;
      }
      slider.max = w.frames.length - 1;
      slider.value = w.cursor;
      const movement = e.area.querySelector('[name=walkMovement]');
      if (movement) movement.value = q.mode;
      syncText('.ld-playback output', clock(q.t));
      syncText('.ld-live-place', w.floor.name + ' · ' + panel.area(w));
      syncText('.ld-live-resources', [...q.resources].map(([k, v]) => k + ' ' + L.fmt(v, 1)).join(' · '));
      changesOfRun(p);
      const put = (sel, key, html) => {
        const el = e.area.querySelector(sel);
        if (!el || p[key] === html) return;
        p[key] = html;
        if (key === 'details') L.preserve(el, html);
        else el.innerHTML = html;
      };
      put('.ld-walk-gauges', 'gauges', panel.gauges(p));
      put('.ld-live-info', 'details', panel.details(p));
      put('.ld-walk-prompt', 'prompt', panel.prompt(p));
      const ledger = root.querySelector('.ld-walk-logs');
      if (ledger && p.log !== q.logEnd) {
        p.log = q.logEnd;
        ledger.innerHTML = panel.logs(p);
      }
      if (q.pending) slider.closest('.ld-dock-content').scrollTop = 0;
      e.walkUpdate?.(p);
      e.invalidate();
    }
    const basis = e.runBasis;
    function mount() {
      e.area.classList.add('ld-readonly', 'ld-walking');
      e.bar.classList.add('ld-walking');
      board.setAttribute('aria-label', '关卡走查');
    }
    e.restoreWalk = previous => {
      previous.changed = e.runChanged(previous.w.s);
      e.sync(previous.w.s);
      previous.source = e.sc;
      previous.playing = false;
      session = ui.walk = previous;
      ui.dock = 'walk';
      mount();
      e.host.pauseHistory(true);
    };
    function enter() {
      const params = ui.nextWalk || {};
      delete ui.nextWalk;
      const { model, trip } = e.chooseRun();
      const { x, y, z } = e.camera();
      try {
        const journey = trip?.enabled !== false ? trip : null;
        const w =
          params.walk ||
          new L.Walk(structuredClone(basis(e.sc.s)), {
            levelId: ui.levelId,
            floorId: ui.floorId,
            playerId: model?.id,
            journeyId: journey?.id,
            seed: params.seed,
            vision: true
          });
        const mode = params.mode || (w.journey ? 'route' : 'free');
        e.sync(w.s);
        session = ui.walk = {
          source: e.sc,
          changed: !!params.walk && e.runChanged(w.s),
          w,
          mode: w.journey || mode !== 'route' ? mode : 'free',
          pose: { x, y, z },
          choices: L.choices(e.sc),
          view: params.view || 'god',
          unit: 'operation',
          rate: params.rate || 1,
          showRanges: params.showRanges ?? true,
          trail: params.trail ?? true,
          follow: !!params.follow,
          playing: false
        };
      } catch (err) {
        e.toast(err.message);
        return false;
      }
      mount();
      board.focus({ preventScroll: true });
    }
    function leave() {
      if (!session) return;
      stop();
      e.setPose(session.pose);
      session = null;
      delete ui.walk;
      e.sync();
      e.area.classList.remove('ld-readonly', 'ld-walking');
      e.bar.classList.remove('ld-walking');
      board.setAttribute('aria-label', '关卡平面');
    }
    function start(mode, params = {}) {
      if (active()) e.closeDock(false);
      ui.nextWalk = { mode, ...params };
      e.openDock('walk');
    }
    function choose(key, v, el) {
      const p = session;
      pause();
      if (p.w.cursor && !confirm('切换后会从起点重新走查，本次历史和临时存档点将清空。继续吗？')) {
        el.value = key === 'playerId' ? p.w.model.id : p.w.journey?.id;
        return;
      }
      ui[key] = v;
      if (key === 'journeyId') ui.playerId = e.journeys().find((r) => r.id === v)?.playerId;
      start(key === 'journeyId' ? 'route' : p.mode, { view: p.view, rate: p.rate, seed: p.w.seed });
    }
    e.docks.walk = {
      name: '走查',
      icon: 'walk',
      height: L.compact() ? 248 : 229,
      enter,
      leave,
      stale: () => !!session && session.source !== e.sc,
      closeLabel: '退出走查',
      tools: () => session?.changed ? '<span class="ia-run-version" title="设计已更新，当前显示原结果">原版本</span>' +
        btn('walkLatest', '用最新设计重跑', 'walk') : '',
      html: () => panel.controls(e, session),
      mount: (root) => {
        const slider = root.querySelector('[name=walkScrub]');
        slider.oninput = () => seek(+slider.value);
        slider.onkeydown = (ev) => ev.stopPropagation();
        const p = session;
        p.marks = p.w.checkpoints.length;
        for (const k of ['controls', 'details', 'log', 'gauges', 'prompt']) delete p[k];
        refresh();
      }
    };
    actions.walkLatest = () => {
      if (confirm('按最新设计从起点走查？当前走查进度会清空。'))
        start(session.mode, { view: session.view, rate: session.rate, seed: session.w.seed });
    };
    e.startWalk = start;
    e.pauseWalk = pause;
    e.seekWalk = seek;
    hook(e, 'readOnly', () => !!active(), 'first');
    hook(
      e,
      'startTool',
      () => {
        if (active()) e.closeDock(false);
        return false;
      },
      'first'
    );
    hook(
      e,
      'paintView',
      (g, c, opt) => {
        if (!active()) return false;
        L.paintWalk(g, c, session, opt);
        return true;
      },
      'first'
    );
    hook(e, 'viewRight', () => active() && panel.right(session), 'first');
    hook(
      e,
      'left',
      () => {
        if (!active()) return false;
        L.preserve($('#ld-left'), panel.steps(session));
        return true;
      },
      'first'
    );
    hook(e, 'modes', () => btn('walk', '走查', 'walk', '', 'ld-launch', '关卡走查'), 'html');
    hook(e, 'chrome', () => {
      if (!active()) return;
      e.bar.innerHTML = panel.toolbar(e, session);
      const status = $('#ld-status');
      status.innerHTML =
        ib('zoom', 'minus', '缩小', 1 / 1.2) +
        '<span class="ld-mono ld-walk-zoom"></span>' +
        ib('zoom', 'add', '放大', 1.2) +
        '<span class="ld-walk-at"></span><span class="ld-fill"></span><span class="ld-walk-tip"></span>';
      e.status = (c) => {
        if (!active()) return;
        const { w } = session;
        syncText('.ld-walk-zoom', L.fmt(((c.z * w.level.grid) / 16) * 100, 0) + '%');
        syncText(
          '.ld-walk-at',
          'X ' + L.fmt(w.q.pos[0], 1) + '  Y ' + L.fmt(w.q.pos[1], 1) + ' ' + w.level.unit
        );
        const risk = w.observe().risks;
        syncText(
          '.ld-walk-tip',
          risk.length
            ? '进入 ' + risk.map((a) => a.name).join('、') + ' 的视野'
            : w.atEnd
              ? session.playing
                ? '走查中'
                : '已暂停'
              : '正在回看 · 执行操作后会另走一条路线'
        );
      };
    });
    hook(e, 'viewOptions', () => active() && panel.options(session), 'first');
    hook(
      e,
      'viewTouch',
      () =>
        active() &&
        btn('left', '路线', 'list') +
          btn('walkPlay', '播放', 'play') +
          btn('walkFocus', '定位', 'pin') +
          btn('right', '状态', 'inspect') +
          btn('closeDock', '退出', 'close'),
      'first'
    );
    e.quickActions.walk = { label: '关卡走查', icon: 'walk' };
    Object.assign(changes, {
      walkMode: (mode) => {
        stop();
        session.mode = mode;
        e.render();
        board.focus({ preventScroll: true });
      },
      walkView: (view) => {
        session.view = view;
        e.invalidate();
        board.focus({ preventScroll: true });
      },
      walkPlayer: (v, k, el) => choose('playerId', v, el),
      walkJourney: (v, k, el) => choose('journeyId', v, el),
      walkMovement: (id) => perform({ type: 'mode', id }),
      walkRate: (v) => {
        session.rate = +v;
        board.focus({ preventScroll: true });
      },
      walkUnit: (v) => {
        session.unit = v;
      },
      walkRestore: (k, _, el) => {
        if (k !== '') {
          seek(session.w.checkpoints[+k].index);
          el.value = '';
        }
      }
    });
    function rewindLog(index) {
      const { w } = session;
      const i = w.frames.findIndex((f) => f.q.logEnd > index);
      if (i >= 0) seek(i);
    }
    Object.assign(actions, {
      walk: () => start(),
      walkPlay: () => play(!session.playing),
      walkRestart: () => {
        stop();
        session.w.restart();
        session.fog = null;
        session.floor = null;
        e.render();
      },
      walkStep: (id) => {
        const { w } = session;
        const target = w.journey.steps[+id];
        const index = w.log.slice(0, w.q.logEnd).findLastIndex((a) => a.stepId === target.id);
        if (index >= 0) rewindLog(index);
        e.host.dismiss();
      },
      walkNext: (k) => step(false, k || session.unit),
      walkBack: (k) => step(true, k || session.unit),
      walkSave: () => {
        pause();
        session.w.checkpoint();
        e.renderDock();
        e.toast('已保存临时存档点');
      },
      walkLog: (i) => rewindLog(+i),
      walkAllLogs: () => {
        pause();
        const { w } = session;
        const d = L.dialog(
          '事件日志 · ' + clock(w.q.t),
          note('点一条记录回看当时的状态。') +
            '<div class="ld-walk-logs">' +
            panel.logs(session, w.q.logEnd) +
            '</div>'
        );
        L.bind(
          d,
          {
            walkLog: (i) => {
              d.close();
              rewindLog(+i);
            }
          },
          {}
        );
      },
      walkUse: (id) => perform({ type: 'interact', id }),
      walkPassage: (id) => perform({ type: 'passage', id }),
      walkPortal: (id) => perform({ type: 'portal', id }),
      walkAnswer: (v) => perform({ type: 'answer', value: v }),
      walkWait: (v) => perform({ type: 'wait', seconds: +v }),
      walkFocus: () => focus(),
      walkFit: () => {
        session.follow = false;
        focus(true);
      },
      walkTurn: () => {
        pause();
        L.request(
          '原地转向',
          '朝向角度 °',
          session.w.q.angle,
          (angle) => perform({ type: 'turn', angle }),
          'number'
        );
      },
      walkCustom: () => {
        pause();
        L.request('发送自定义事件', '事件名', '', (key) => perform({ type: 'signal', key }));
      },
      walkSettings: () => {
        pause();
        const p = session;
        panel.settings(e, p, (seed, trail, showRanges, follow) => {
          Object.assign(p, { trail, showRanges, follow });
          if (p.w.seed !== seed) {
            p.w.seed = seed;
            actions.walkRestart();
          }
          refresh();
        });
      }
    });
  }
  L.modules.push(install);
})();
