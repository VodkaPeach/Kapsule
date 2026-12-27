'use strict';
(() => {
  const L = window.LD,
    { esc, $ } = K;
  const {
    btn,
    ib,
    select,
    field,
    row,
    note,
    section,
    primary,
    form,
    divider,
    dismiss,
    check,
    hook,
    number,
    pairs
  } = L;
  const rates = ['0.25', '0.5', '1', '1.5', '2', '4', '8'].map((r) => [r, r + '×']);
  const clock = (t) => {
    const v = Math.round(100 * t);
    return Math.floor(v / 6000) + ':' + ((v % 6000) / 100).toFixed(2).padStart(5, '0');
  };
  function paintActors(g, c, sc, opt, actors, style = '') {
    for (const o of actors) {
      if (
        !L.placed(o) ||
        o.hidden ||
        sc.layerMap.get(o.layerId)?.hidden ||
        (opt.solo && o.layerId !== opt.solo)
      )
        continue;
      const [x, y] = c.screen(L.xy(o)),
        span = Math.max(16, (Math.max(o.w, o.h) * c.z) / 2);
      if (x < -span || x > c.w + span || y < -span || y > c.h + span) continue;
      L.drawOne(g, o, sc, c, opt);
      if (style === 'generated') {
        g.save();
        g.strokeStyle = opt.t.focus;
        g.fillStyle = opt.t.paper;
        g.lineWidth = 1.5;
        g.setLineDash([3, 3]);
        g.beginPath();
        g.arc(x, y, span + 3, 0, 2 * Math.PI);
        g.stroke();
        g.restore();
      }
    }
  }
  function install(e) {
    const { ui, actions, changes, board } = e;
    const root = $('#ld-bottom');
    let session,
      frame = 0;
    e.readOnly = () => !!session;
    e.busy = () => !!e.readOnly?.();
    const active = () => session && session === ui.preview && ui.dock === 'preview';
    const commitTime = (t) => {
      if (!active()) return;
      const p = session;
      p.t = L.clamp(t, 0, p.duration);
      p.poses = L.poses(p.tracks, p.t);
      const n = p.groups.filter((g) => g.time <= p.t).length;
      if (p.visible !== n) {
        const groups = p.groups.slice(0, n);
        p.summoned = groups.flatMap((g) => g.rows).map(p.sc.data);
        p.visible = n;
      }
      p.moving = [...p.poses.values(), ...p.summoned].filter(
        (o) => o.blockSight || o.blockShot || o.blockEnemy || o.blockPlayer
      );
      const slider = root.querySelector('[name=scrub]');
      if (slider) slider.value = p.t;
      const label = root.querySelector('output');
      if (label) label.textContent = clock(p.t);
      const total = e.area.querySelector('.ld-generated-total');
      if (total) total.textContent = '临时生成 ' + p.visible + ' 组 · ' + p.summoned.length + ' 项';
      const fix = root.querySelector('[data-ld=fixSpawn]');
      if (fix) fix.disabled = !p.visible || p.computing;
      const entries = $('#ld-right .ld-telemetry');
      if (entries) {
        const poses = [...p.poses.values()];
        for (const [i, el] of [...entries.querySelectorAll('[data-at]')].entries()) {
          const o = poses[i];
          if (!o) continue;
          const label =
            '(' +
            L.fmt(o.x, 1) +
            ', ' +
            L.fmt(o.y, 1) +
            ') · ' +
            L.fmt(o.angle, 1) +
            '° · ' +
            (o.ended ? '结束' : o.waiting ? '停留' : '移动');
          if (label !== el.textContent) el.textContent = label;
        }
      }
      root.style.setProperty('--ld-time', (100 * p.t) / p.duration + '%');
      e.invalidate();
    };
    const pause = () => play(false);
    function play(run) {
      if (!active()) return;
      const p = session;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      p.playing = !!run && !p.computing;
      if (p.playing) K.playback?.start('level', pause);
      else K.playback?.end(pause);
      if (p.playing) {
        if (p.t >= p.duration) commitTime(0);
        let last = performance.now();
        const tick = (now) => {
          if (session !== p || !p.playing) return;
          const dt = now - last;
          last = now;
          if (!document.hidden && dt > 0) commitTime(p.t + (dt / 1000) * p.rate);
          if (p.t >= p.duration) play(false);
          else frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      }
      for (const b of e.area.querySelectorAll('[data-ld=previewPlay]')) {
        const label = p.playing ? '暂停' : '播放';
        b.innerHTML = L.icon(p.playing ? 'pause' : 'play') + label;
        b.title = label;
      }
    }
    async function simulate(p) {
      const seq = ++p.seq;
      const alive = () => active() && session === p && seq === p.seq;
      if (!alive()) return;
      const selected = e
        .generators()
        .filter((a) => a.enabled !== false && (p.generator === '*' || a.id === p.generator));
      play(false);
      p.computing = true;
      p.groups = [];
      p.visible = -1;
      p.messages = [];
      commitTime(p.t);
      e.renderDock();
      try {
        if (!p.checked) {
          const warnings = await L.chunks(
            L.routeChecks(p.sc, p.tracks, p.world, false),
            (progress) => {
              const label = root.querySelector('.ld-preview-msg');
              if (label) label.textContent = progress.step + ' · ' + progress.count + ' / ' + progress.size;
            },
            alive
          );
          if (!alive() || !warnings) return;
          p.warnings = warnings;
          p.checked = true;
        }
        for (const a of selected) {
          const seed = p.seed !== '' ? p.seed : (a.seed ?? 0);
          const it = L.spawnSequence(e.sc, a, {
            duration: p.duration,
            seed,
            trigger: p.trigger && p.generator === a.id
          });
          const result = await L.chunks(
            it,
            (progress) => {
              const label = root.querySelector('.ld-preview-msg');
              if (label)
                label.textContent = '正在计算「' + a.name + '」 · ' + progress.count + ' / ' + progress.size;
            },
            alive
          );
          if (!result || !alive()) return;
          for (const group of result.groups) p.groups.push(group);
          const failures = result.waves.filter((a) => a.short).flatMap((a) => a.reasons);
          if (failures.length) p.messages.push(a.name + ' · ' + [...new Set(failures)].join('、'));
          if (result.limited) p.messages.push(a.name + ' · 已到达本次预览上限');
          if (!result.waves.length && ['enter', 'event'].includes(a.trigger))
            p.messages.push(
              a.name + ' · 等待' + (a.trigger === 'enter' ? '进入区域' : '事件「' + a.event + '」')
            );
        }
      } catch (error) {
        p.messages.push(error.message);
      }
      if (!alive()) return;
      p.groups.sort((a, b) => a.time - b.time);
      p.computing = false;
      p.visible = -1;
      commitTime(p.t);
      e.render();
    }
    function enter() {
      e.sync(structuredClone(e.runBasis(e.sc.s)));
      const sc = e.sc,
        tracks = L.tracks(sc),
        params = ui.previewParams || {};
      delete ui.previewParams;
      const p =
        (ui.preview =
        session =
          {
            sc,
            tracks,
            t: 0,
            rate: 1,
            duration: 60,
            generator: params.id || '*',
            seed: '',
            trigger: !!params.trigger,
            show: true,
            showRange: ui.rangeView === 'off' ? 'actual' : ui.rangeView || 'both',
            playing: false,
            groups: [],
            visible: -1,
            summoned: [],
            seq: 0,
            messages: [],
            moving: [],
            exclude: new Set(tracks.map((t) => t.actor.id)),
            poses: new Map(),
            focus: e.picked()[0]?.id
          });
      p.world = L.space(sc, { omit: p.exclude, moving: () => p.moving });
      p.staticRanges = e.dynamic.ranges.filter((o) => !p.exclude.has(o.id));
      p.routes = e.routes();
      p.warnings = [];
      e.area.classList.add('ld-readonly');
      commitTime(0);
      queueMicrotask(() => simulate(p));
      board.focus({ preventScroll: true });
    }
    function leave() {
      K.playback?.end(pause);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (session) session.playing = false;
      session = null;
      delete ui.preview;
      e.sync();
      e.area.classList.remove('ld-readonly');
    }
    const trackBars = (p) =>
      p.tracks
        .map((t) => {
          const color = t.route.color || '#2874d6';
          const holds = t.arrivals(-1, p.duration, 500).filter((v) => v.point.wait > 0);
          return (
            '<div class="ld-track"><span class="ld-truncate">' +
            esc(e.sc.name(t.actor)) +
            '</span><div style="--track:' +
            color +
            '">' +
            holds
              .map((v) => {
                const a = L.clamp(v.time / p.duration, 0, 1),
                  b = L.clamp((v.time + v.point.wait) / p.duration, 0, 1);
                return (
                  '<button type="button" data-ld="seek" data-val="' +
                  v.time +
                  '" title="点 ' +
                  (v.index + 1) +
                  ' 停留 ' +
                  v.point.wait +
                  ' 秒" style="left:' +
                  a * 100 +
                  '%;width:' +
                  (b - a) * 100 +
                  '%"></button>'
                );
              })
              .join('') +
            '</div></div>'
          );
        })
        .join('');
    const content = (p) => {
      const count = p.summoned.length;
      const playText = p.playing ? '暂停' : '播放';
      return (
        '<div class="ld-playback">' +
        primary('previewPlay', playText, p.playing ? 'pause' : 'play') +
        ib('seek', 'reset', '重新开始', 0) +
        '<input class="ld-seek" type="range" min="0" max="' +
        p.duration +
        '" step="0.01" value="' +
        p.t +
        '" name="scrub" aria-label="预览时间（秒）"><output class="ld-mono">' +
        clock(p.t) +
        '</output>' +
        select('previewRate', '播放速度', rates, String(p.rate), '', true) +
        '</div>' +
        '<div class="ld-tracks">' +
        trackBars(p) +
        '</div>' +
        '<div class="ld-toolbar">' +
        select('previewRange', '感知显示', Object.entries(L.rangeViews), p.showRange, '', true) +
        check('routeVisible', '路线', p.show) +
        number('duration', '总秒数', p.duration, 'min="1" max="86400" required') +
        (e.generators().length
          ? select(
              'previewSource',
              '生成器',
              [['*', '全部生成器'], ['-', '不生成'], ...pairs(e.generators())],
              p.generator,
              '',
              true
            ) +
            (p.generator === '*' || p.generator === '-' ? '' : check('previewTrigger', '模拟触发', p.trigger)) +
            field('previewSeed', '种子', p.seed, 'text', 'placeholder="按配置"') +
            (p.computing
              ? ''
              : btn(
                  'fixSpawn',
                  '转为固定',
                  'pin',
                  '',
                  '',
                  '将当前生成结果转为固定实例',
                  count ? '' : 'disabled'
                ))
          : '') +
        (p.computing ? btn('cancelSimulation', '取消计算', 'close') : '') +
        '</div><div class="ld-preview-msg ld-note" role="status">' +
        esc(p.computing ? '检查路线与生成位置…' : p.messages.join(' · ')) +
        '</div>'
      );
    };
    e.docks.preview = {
      name: '时间轴',
      icon: 'play',
      height: L.compact() ? 248 : 205,
      enter,
      leave,
      closeLabel: '退出预览',
      stale: () => !!session && session.sc !== e.sc,
      tools: () => session?.changed ? '<span class="ia-run-version" title="设计已更新，当前显示原结果">原版本</span>' + btn('previewLatest', '用最新设计重跑', 'play') : '',
      html: () => content(session),
      mount: () => {
        const slider = root.querySelector('.ld-seek');
        slider.oninput = () => {
          play(false);
          commitTime(+slider.value);
        };
        slider.onkeydown = (ev) => ev.stopPropagation();
        commitTime(session.t);
      }
    };
    function openPreview(key = '', trigger = false) {
      if (active()) e.closeDock(false);
      ui.previewParams = { id: key, trigger };
      e.openDock('preview');
    }
    e.openPreview = openPreview;
    function fix() {
      const p = session;
      if (p?.changed) return e.toast('设计已变化。用最新设计重跑后再转为固定内容');
      if (!p?.visible || p.computing) return;
      play(false);
      const groups = p.groups.slice(0, p.visible),
        { rows, links } = L.fixGroups(groups);
      if (rows.some((o) => p.sc.layerMap.get(o.layerId)?.locked)) return e.toast('生成图层已锁定，请先解锁');
      if (
        !confirm(
          '将当前 ' + groups.length + ' 组、共 ' + rows.length + ' 项加入初始布局？保留生成器规则，可整批撤销。'
        )
      )
        return;
      e.closeDock(false);
      e.select(
        rows.map((r) => r.id),
        false
      );
      e.edit((d) => {
        d.objects.push(...rows);
        d.passages.push(...links);
      }, '已转为固定内容，生成器保留');
    }
    const rerun = (k, value) => {
      if (active()) {
        session[k] = value;
        session.t = 0;
        simulate(session);
      }
    };
    Object.assign(actions, {
      previewLatest: () => {
        if (confirm('按最新设计从头预览？')) openPreview(session.generator, session.trigger);
      },
      preview: () => (active() ? e.closeDock() : openPreview()),
      previewPlay: () => play(!session?.playing),
      seek: (v) => {
        play(false);
        commitTime(+v);
      },
      fixSpawn: fix,
      followActor: (id) => {
        const o = session?.poses.get(id);
        if (o) {
          e.setPose({ x: o.x, y: o.y, z: e.camera().z });
        }
      },
      cancelSimulation: () => {
        const p = session;
        p.seq++;
        p.groups = [];
        p.visible = -1;
        p.computing = false;
        p.messages = ['已取消计算，未写入设计'];
        e.render();
      },
      previewProblem: (i) => {
        const issue = session?.warnings[+i];
        if (issue) {
          e.closeDock(false);
          e.jumpIssue(issue);
        }
      }
    });
    Object.assign(changes, {
      previewRate: (v) => {
        session.rate = +v;
      },
      routeVisible: (v) => {
        session.show = v;
        e.invalidate();
      },
      previewRange: (v) => {
        session.showRange = v;
        e.invalidate();
      },
      previewSeed: (v) => rerun('seed', v),
      previewSource: (v) => {
        session.trigger = false;
        rerun('generator', v);
      },
      previewTrigger: (v) => rerun('trigger', v),
      duration: (v) => rerun('duration', v)
    });
    hook(
      e,
      'modes',
      () =>
        btn(
          'preview',
          active() ? '退出预览' : '预览',
          'play',
          '',
          'ld-launch ' + L.on(active()),
          active() ? '退出预览' : '巡逻与生成预览'
        ),
      'html'
    );
    hook(
      e,
      'viewOptions',
      () =>
        active() &&
        '<strong>动态预览</strong><span class="ld-generated-total"></span><span class="ld-fill"></span>' +
          (session.warnings.length
            ? btn('previewProblem', session.warnings.length + ' 处受阻', 'pin', 0, 'danger')
            : '') +
          ib('fit', 'fit', '适应画布') +
          ib('closeDock', 'close', '退出预览'),
      'first'
    );
    hook(
      e,
      'viewTouch',
      () =>
        active() &&
        btn('previewPlay', session.playing ? '暂停' : '播放', session.playing ? 'pause' : 'play') +
          btn('fit', '适应', 'fit') +
          btn('right', '位置', 'pin') +
          btn('closeDock', '退出', 'close'),
      'first'
    );
    hook(
      e,
      'viewRight',
      () => {
        if (!active()) return '';
        const p = session;
        return (
          divider('巡逻与生成', dismiss()) +
          '<div class="ld-scroll ld-padded ld-telemetry">' +
          (p.tracks
            .map((t) =>
              section(
                e.sc.name(t.actor),
                row(btn('followActor', t.route.name, 'pin', t.actor.id)) +
                  '<div class="ld-note ld-mono" data-at></div>' +
                  note('一程 ' + L.fmt(t.duration) + ' 秒 · ' + L.routeModes[t.route.mode || 'once'])
              )
            )
            .join('') || note('还没有巡逻。请选中实例，绘制或引用一条路线。')) +
          p.warnings
            .map((issue, i) => btn('previewProblem', issue.message, 'pin', i, 'ld-wide-btn danger'))
            .join('') +
          note('虚线是理论范围，实色是有效范围。时间轴浅色段表示停留。') +
          note('预览不改初始布局。转为固定前会单独确认。') +
          '</div>'
        );
      },
      'first'
    );
    hook(e, 'beforePaint', (opt) => {
      if (!active()) return;
      opt.readOnly = true;
      opt.backdrop = session.backdrop ??= {};
      opt.exclude = session.exclude;
      opt.selected = new Set();
    });
    hook(e, 'paintExtra', (g, c, opt) => {
      if (!active()) return;
      const p = session;
      const visible = (o) =>
        !o.hidden && !p.sc.layerMap.get(o.layerId)?.hidden && (!opt.solo || o.layerId === opt.solo);
      const actors = [...p.poses.values()];
      if (p.show) for (const r of p.routes) if (!r.layerId || visible(r)) L.drawRoute(g, c, opt.t, r);
      if (p.showRange !== 'off') {
        const all = [...p.staticRanges, ...actors, ...p.summoned].filter(visible);
        L.paintRanges(g, c, p.world, all, p.showRange);
      }
      paintActors(g, c, p.sc, opt, p.summoned, 'generated');
      paintActors(g, c, p.sc, opt, actors);
    });
    hook(
      e,
      'specialKey',
      (ev, k, mod) => {
        if (!active()) return false;
        if (mod) return ['d', 'g', 'v', 'a', 'c'].includes(k);
        if (k === ' ') {
          play(!session.playing);
          return true;
        }
        if (k === 'escape') {
          if (!e.host.dismiss()) e.closeDock();
          return true;
        }
        if (k === 'arrowleft' || k === 'arrowright') {
          play(false);
          commitTime(session.t + (k === 'arrowleft' ? -1 : 1) * (ev.shiftKey ? 1 : 0.1));
          return true;
        }
        if (k === 'f') {
          e.fit([]);
          return true;
        }
        return !['?', 'tab', 'shift', 'control', 'meta', 'alt'].includes(k);
      },
      'first'
    );
    hook(
      e,
      'startTool',
      () => {
        if (active()) e.closeDock(false);
        return false;
      },
      'first'
    );
    e.quickActions.preview = { label: '动态预览', icon: 'play' };
  }
  Object.assign(L, { paintActors, clock, rates });
  L.modules.push(install);
})();
