'use strict';
(() => {
  const U = window.UID,
    { esc, $ } = K;
  const { B, part, uiNote: note, readingRow: value, selector, names, decide, bind, line, button } = U;
  const last = (r) => Math.max(1, ...(r?.tracks || []).map(U.trackEnd));
  const length = (r) => Math.max(3, Math.ceil(last(r) + 0.15));
  const title = (c, t) =>
    t.channel === 'motion'
      ? U.motionOf(c, t).name
      : t.channel === 'sound'
        ? U.find(c.design.uiAssets, t.assetId)?.name || '声音待补齐'
        : t.channel === 'camera'
          ? U.movements[t.effect]
          : t.channel === 'screen'
            ? U.visuals[t.effect]
            : t.channel === 'haptic'
              ? U.waves[t.wave]
              : t.text || t.name;
  const summary = (c, r) => {
    const data = {
      open: U.pageName(c, r.pageId),
      close: U.pageName(c, r.pageId),
      event: r.event,
      route: U.find(c.design.uiRoutes, r.routeId)?.name,
      action: U.find(c.state.items, r.capsuleId)?.title,
      state: U.find(U.find(c.design.uiDisplays, r.displayId)?.states, r.stateId)?.name
    };
    return [U.effectTriggers[r.trigger], data[r.trigger]].filter(Boolean).join(' · ');
  };
  const pct = (n, max) => ((100 * n) / max).toFixed(4) + '%';
  function wave(t) {
    if (t.channel !== 'haptic') return '';
    const points = Array.from({ length: 92 }, (_, i) =>
      [i, 23 - U.waveValue(t.wave, i / 91) * (t.strength ?? 1) * 20].join(',')
    ).join(' ');
    return `<svg class="ui-envelope" viewBox="0 0 91 26" preserveAspectRatio="none"><polyline points="${points}" stroke="currentColor" stroke-width="1.75" fill="none" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function timeline(c, rule, id, time, playing, speed) {
    const duration = length(rule);
    const tick = Math.max(1, Math.ceil(duration / 10));
    const marks = Array.from(
      { length: Math.ceil(duration / tick) },
      (_, i) => `<span style="left:${pct(i * tick, duration)}">${i * tick}s</span>`
    ).join('');
    let lanes = '';
    for (const t of rule.tracks) {
      const offset = pct(t.delay || 0, duration),
        w = pct(U.trackEnd(t) - (t.delay || 0), duration);
      const text = title(c, t);
      const frames =
        t.channel === 'motion'
          ? U.motionOf(c, t)
              .frames.map(
                (f) =>
                  `<i class="ui-diamond" style="left:${pct(f.at * t.duration, U.trackEnd(t) - (t.delay || 0))}"></i>`
              )
              .join('')
          : '';
      lanes += `<div class="ui-track" data-track="${esc(t.id)}" data-channel="${esc(t.channel)}" aria-current="${t.id === id}" data-off="${!!t.disabled}">
       ${B('pickTrack', U.trackIcons[t.channel], t.name, t.id, t.name, t.id === id)}
       <div class="ui-lane"><button type="button" data-clip="${esc(t.id)}" style="left:${offset};width:${w}" aria-label="${esc(t.name + ' · ' + text)}" title="${esc(t.name + ' · ' + text)}">
       ${wave(t)}<span>${esc(text)}</span>${frames}<b data-tail title="调整时长"></b></button></div></div>`;
    }
    return `<div class="ui-clock">${B('fxPlay', playing ? 'pause' : 'play', playing ? '暂停' : '播放')}${B('fxFrame', 'back', '', '-1', '上一帧')}${B('fxFrame', 'next', '', '1', '下一帧')}${B('fxReset', 'reset', '', '', '回到开头')}
    <b id="ui-fx-time">${time.toFixed(2)} s</b>${selector(
      'fxSpeed',
      '速度',
      [
        ['0.25', '¼×'],
        ['0.5', '½×'],
        ['1', '1×'],
        ['2', '2×']
      ],
      String(speed)
    )}
    <span class="ui-gap"></span>${B('newTrack', 'plus', '轨道')}${B('feedbackChecks', 'checks', '检查')}</div>
    <div class="ui-timeline"><div class="ui-fx-grid"><div class="ui-track">
       <span>${rule.tracks.length} 条轨道</span><div class="ui-ruler">${marks}<input type="range" id="ui-time-range" min="0" max="${duration}" value="${time}" step="0.001" aria-label="预览时刻"></div>
    </div>${lanes}<div class="ui-head-track"><i id="ui-time-marker" style="left:${pct(time, duration)}"></i></div></div></div>`;
  }
  U.editors.push((E) => {
    const { s, host, draw, commit } = E;
    let raf, base, drag, savedPage, boardSelection, fromPreview;
    const current = () => U.find(E.c.design.uiFeedback, s.feedbackId) || E.c.design.uiFeedback[0];
    const selected = () => U.find(current()?.tracks, s.trackId) || current()?.tracks[0];
    const position = () => s.fxTime ?? 0;
    function freeze() {
      K.playback?.end(freeze);
      cancelAnimationFrame(raf);
      raf = null;
      if (s.playing) {
        s.playing = false;
        E.dispatch('audioStop');
      }
    }
    function refresh() {
      if (s.view === 'feedback') {
        const t = position(),
          d = length(current());
        if ($('#ui-fx-time')) $('#ui-fx-time').textContent = t.toFixed(2) + ' s';
        if ($('#ui-time-marker')) $('#ui-time-marker').style.left = pct(t, d);
        if ($('#ui-time-range')) $('#ui-time-range').value = t;
      } else if (s.view === 'preview') {
        const v = $('#ui-live-clock');
        if (v) v.textContent = U.fmt(s.preview.elapsed || 0) + ' 秒';
      }
      E.adapt();
      E.paint();
      E.afterPaint();
    }
    function seek(t, partial = false) {
      if (s.view !== 'feedback') return;
      s.fxTime = Math.min(length(current()), Math.max(0, t));
      if (partial) refresh();
      else draw();
    }
    function tick(now) {
      if (!s.playing || E.area.hidden || document.hidden || document.querySelector('dialog[open]')) {
        freeze();
        if (!E.area.hidden) draw();
        return;
      }
      const dt =
        Math.max(0, Math.min(0.25, (now - base) / 1000)) * (s.view === 'feedback' ? +(s.fxSpeed || 1) : 1);
      base = now;
      if (s.view === 'feedback') {
        seek(position() + dt, true);
        if (position() >= length(current())) {
          freeze();
          draw();
          return;
        }
      } else if (s.view === 'preview') {
        s.preview.elapsed = (s.preview.elapsed || 0) + dt;
        refresh();
      } else return freeze();
      raf = requestAnimationFrame(tick);
    }
    function play() {
      if (s.playing) {
        freeze();
        draw();
        return;
      }
      if (s.view === 'feedback' && position() >= length(current())) s.fxTime = 0;
      K.playback?.start('ui', freeze, draw);
      s.playing = true;
      base = performance.now();
      draw();
      raf = requestAnimationFrame(tick);
    }
    function selectRule(id) {
      freeze();
      s.feedbackId = id;
      s.trackId = '';
      s.fxTime = 0;
      s.fxGameTime = 0;
      host.dismiss();
      draw();
    }
    E.addView('feedback', '反馈编排', 'wave', 4, {
      hideTabs: true,
      enter(prev) {
        savedPage = s.page || '';
        boardSelection = [...s.selected];
        s.fxTime = s.fxTime ?? 0;
        if (prev === 'preview' && fromPreview) {
          s.preview = fromPreview;
          s.access = fromPreview.access || {};
        }
      },
      leave() {
        freeze();
        s.page = savedPage;
        s.selected = boardSelection || [];
        for (const key of ['audition', 'preview', 'runtime', 'components']) delete s[key];
      }
    });
    E.on('stop', freeze);
    E.on('freeze', freeze);
    E.on('before', (state) => {
      if (s.view === 'preview') {
        fromPreview = structuredClone(s.preview || {});
        return;
      }
      if (s.view !== 'feedback') return;
      const rules = state.uiDesign.uiFeedback;
      const rule = U.find(rules, s.feedbackId) || rules[0];
      const track = U.find(rule?.tracks, s.trackId) || rule?.tracks[0];
      s.feedbackId = rule?.id || '';
      s.trackId = track?.id || '';
      const target = track?.targets?.[0]?.pageId;
      s.page = (s.fxPage != null ? s.fxPage : rule?.pageId || target || savedPage) || '';
      if (!U.find(state.uiDesign.uiPages, s.page)) s.page = '';
      s.audition = {
        feedbackId: s.feedbackId,
        elapsed: position(),
        gameTime: s.holdGame ? s.fxGameTime || 0 : position()
      };
    });
    E.extend(
      'actions-feedback',
      () =>
        (current()
          ? selector('feedbackId', '编排', names(E.c.design.uiFeedback), s.feedbackId) +
            B('editFeedback', 'setup', '', '', '触发设置')
          : '') +
        B('newFeedback', 'plus', '新建反馈') +
        selector('fxPage', '画面', [['@', '跟随轨道'], ...U.pageList(E.c)], s.fxPage ?? '@') +
        '<span class="ui-gap"></span>' +
        E.section('feedbackTools') +
        B('player', 'play', '玩家视角')
    );
    E.extend('left-feedback', () => {
      const d = E.c.design,
        rule = current();
      return (
        part(
          '反馈编排',
          d.uiFeedback.map((o) => B('pickFeedback', 'wave', o.name, o.id, o.name, o === rule)).join('') ||
            note('选择事件后添加轨道，也可以单独安排声音或振动。'),
          B('newFeedback', 'plus', '', '', '新建反馈')
        ) +
        (rule
          ? part(
              '添加轨道',
              '<div class="ui-add-tracks">' +
                Object.entries(U.feedbackChannels)
                  .map(([k, name]) => B('newTrack', U.trackIcons[k], name, k))
                  .join('') +
                '</div>'
            )
          : '') +
        part('本地素材', B('assetAdd', 'sound', '添加音频')) +
        (d.uiMotions.length
          ? part('动效预设', d.uiMotions.map((m) => B('editMotion', 'spark', m.name, m.id)).join(''))
          : '') +
        E.section('lessons')
      );
    });
    E.extend('right-feedback', () => {
      const r = current(),
        t = selected(),
        c = E.c;
      if (!r)
        return part(
          '反馈编排',
          note('为游戏事件安排界面、声音、镜头或手柄触觉。') + B('newFeedback', 'plus', '新建反馈')
        );
      const header = part(
        r.name,
        value('触发', summary(c, r)) +
          (r.description ? note(r.description) : '') +
          B('editFeedback', 'setup', '设置触发') +
          B('removeFeedback', 'trash', '删除编排')
      );
      if (!t) return header + part('轨道', B('newTrack', 'plus', '添加第一条轨道'));
      let details = '';
      if (t.channel === 'motion') {
        const m = U.motionOf(c, t);
        const targets = U.motionTargets(c);
        details =
          value('预设', m.name) +
          value(
            '包含对象',
            t.targets?.map((v) => targets[U.firstChoice(targets, v)]?.name || '缺少图层').join('、') ||
              '尚未指定'
          ) +
          value('缓动', U.easing[t.ease || m.ease || 'linear']) +
          B('editMotion', 'diamond', '关键帧 ' + m.frames.length) +
          (t.motionId ? B('copyMotion', 'copy', '另存预设') : '');
      } else if (t.channel === 'sound') {
        const a = U.find(c.design.uiAssets, t.assetId);
        const available = U.fileFor(c.state, a);
        details =
          value('音频', a?.name || '待补齐') +
          note(
            !available
              ? '时长已保留，尚无可播放的音频。'
              : E.outputStatus?.(t.id) || '播放编排以试听本地声音。'
          ) +
          B('assetAdd', 'plus', '添加音频');
      } else if (t.channel === 'haptic') {
        details =
          wave(t) +
          B('vibrate', 'pad', '主动试振') +
          note(
            s.vibrationResult?.id === t.id
              ? s.vibrationResult.message
              : '曲线表示强度。试振最长 3 秒，需在实体手柄上确认。'
          );
      } else details = value('表现', title(c, t) || '未设置');
      return (
        header +
        part(
          t.name,
          value('渠道', U.feedbackChannels[t.channel]) +
            value('计时', U.feedbackClocks[t.clock || 'ui']) +
            value('开始 / 时长', U.fmt(t.delay || 0) + ' s / ' + U.fmt(t.duration) + ' s') +
            value('强度', U.fmt((t.strength ?? 1) * 100) + '%') +
            value('同类冲突', U.policies[t.policy || 'parallel']) +
            details +
            B('copyTrack', 'copy', '复制') +
            B('removeTrack', 'trash', '删除'),
          B('editTrack', 'sliders', '编辑')
        ) +
        part(
          '时间预览',
          B(
            'fxHold',
            s.holdGame ? 'play' : 'pause',
            s.holdGame ? '恢复游戏时间' : '暂停游戏时间',
            '',
            '单独暂停游戏时间',
            s.holdGame
          ) + note(s.holdGame ? '冻结游戏时间，界面时间继续。' : '拖动时间尺或逐帧查看，每帧 1/60 秒。')
        ) +
        E.section('trackExtra', t)
      );
    });
    E.extend('bench-feedback', () =>
      current() ? timeline(E.c, current(), s.trackId, position(), s.playing, s.fxSpeed || 1) : ''
    );
    E.extend('clock', () => B('fxPlay', s.playing ? 'pause' : 'play', s.playing ? '暂停' : '播放'));
    E.extend('walkTools', () => B('mixLog', 'wave', '反馈记录') + B('cue', 'event', '触发反馈'));
    function cue() {
      const list = E.c.design.uiFeedback;
      bind(
        decide(
          '触发反馈',
          list.map((r) => button('testCue', r.name + ' · ' + summary(E.c, r), r.id)).join('') ||
            line('尚未设计反馈。'),
          null,
          '关闭'
        ),
        E
      );
    }
    function log() {
      const fx = s.walk?.fx || {};
      const history = (fx.important || [])
        .slice()
        .reverse()
        .map((v) => value(v.time.toFixed(2) + ' 秒', v.name + ' × ' + v.count))
        .join('');
      const records = (fx.journal || [])
        .slice()
        .reverse()
        .map((v) =>
          value(v.time.toFixed(2) + ' 秒', [v.name, U.feedbackChannels[v.channel], v.note].join(' · '))
        )
        .join('');
      decide(
        '反馈记录',
        part('重要消息', history || line('暂无重要消息')) +
          part('播放与等待', records || line('本次还没有触发反馈。')),
        null,
        '关闭'
      );
    }
    function checks() {
      const issues = U.feedbackIssues(E.c);
      bind(
        decide(
          '反馈检查',
          issues.map((v) => button('pickFeedback', v.severity + ' · ' + v.message, v.feedbackId)).join('') ||
            line('没有发现缺失的声音或动效对象。'),
          null,
          '关闭'
        ),
        E
      );
    }
    function pick(id, reveal = true) {
      s.trackId = id;
      draw();
      if (reveal) host.reveal('right');
    }
    const bench = $('#ui-workbench');
    bench.addEventListener('pointerdown', (e) => {
      const clip = e.target.closest('[data-clip]');
      if (!clip || e.button !== 0) return;
      const t = U.find(current().tracks, clip.dataset.clip);
      freeze();
      e.preventDefault();
      drag = {
        clip,
        t,
        id: e.pointerId,
        start: e.clientX,
        width: clip.parentElement.clientWidth,
        tail: !!e.target.closest('[data-tail]'),
        max: length(current())
      };
      bench.setPointerCapture(e.pointerId);
    });
    bench.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { clip, t, tail, width, max } = drag,
        dx = e.clientX - drag.start;
      if (!drag.change && Math.abs(dx) < 3) return;
      const delta = (dx * max) / width;
      const key = tail ? 'duration' : 'delay';
      const repeat = tail
        ? (t.loops || 1) * (t.timing === 'serial' ? Math.max(1, t.targets?.length || 1) : 1)
        : 1;
      const next = Math.max(tail ? 0.02 : 0, Math.round(((t[key] || 0) + delta / repeat) * 100) / 100);
      drag.change = { [key]: next };
      const preview = { ...t, ...drag.change };
      clip.style.left = pct(preview.delay || 0, max);
      clip.style.width = pct(U.trackEnd(preview) - (preview.delay || 0), max);
      clip.querySelector('span').textContent = next + ' s';
    });
    bench.addEventListener('pointerup', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { t, change } = drag;
      drag = null;
      s.trackId = t.id;
      if (change) commit(() => Object.assign(t, change));
      else pick(t.id);
    });
    bench.addEventListener('pointercancel', () => {
      if (drag) {
        drag = null;
        draw();
      }
    });
    bench.addEventListener('keydown', (e) => {
      const id = e.target.closest('[data-clip]')?.dataset.clip;
      if (id && e.key === 'Enter') {
        e.preventDefault();
        pick(id);
      }
    });
    bench.addEventListener('input', (e) => {
      if (e.target.id === 'ui-time-range') {
        freeze();
        seek(+e.target.value, true);
      }
    });
    bench.addEventListener('change', (e) => {
      if (e.target.id === 'ui-time-range') seek(+e.target.value);
    });
    Object.assign(E.actions, {
      fxPlay: play,
      fxFrame: (i) => {
        freeze();
        seek(position() + +i / 60);
      },
      fxReset: () => {
        freeze();
        seek(0);
      },
      fxHold() {
        if (!s.holdGame) s.fxGameTime = position();
        s.holdGame = !s.holdGame;
        draw();
      },
      pickFeedback: selectRule,
      pickTrack: (id) => pick(id),
      feedbackChecks: checks,
      mixLog: log,
      cue,
      testCue(id) {
        const r = U.find(E.c.design.uiFeedback, id);
        E.walkCommand(
          r?.trigger === 'event' ? { type: 'event', event: r.event } : { type: 'feedback', feedbackId: id }
        );
      },
      async vibrate() {
        const t = selected();
        if (t?.channel !== 'haptic') return;
        const result = await E.output.vibrate(t, U.access(E.c)).catch(() => '无法完成试振，请检查设备支持');
        s.vibrationResult = { id: t.id, message: result };
        if (s.view === 'feedback') draw();
      }
    });
    Object.assign(E.settings, {
      feedbackId: selectRule,
      fxPage(id) {
        s.fxPage = id === '@' ? null : id;
        draw();
      },
      fxSpeed(v) {
        s.fxSpeed = v;
        draw();
      }
    });
    Object.assign(E, { currentFeedback: current, currentTrack: selected, animate: refresh });
  });
})();
