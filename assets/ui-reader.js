'use strict';
(() => {
  const U = window.UID;
  U.readerStyle = `
  :root{color-scheme:dark;--page:#101722;--stage:#0c121c;--panel:#18212e;--ink:#eff4fc;--muted:#a2b4cc;--line:#304052;--blue:#90bdff;--active:#213f65;--teal:#77e2d0;--warn:#ffd390}
  :root[data-theme=light]{color-scheme:light;--page:#f1f5fa;--stage:#e8eef5;--panel:white;--ink:#192839;--muted:#526579;--line:#d5dee9;--blue:#145ec8;--active:#eaf2ff;--teal:#006e61;--warn:#904d06}
  *{box-sizing:border-box}html,body{height:100%;margin:0}[hidden]{display:none!important}
  body{display:flex;flex-direction:column;background:var(--page);color:var(--ink);font:14px/1.5 system-ui,'PingFang SC',sans-serif}
  header,#options,footer,aside{background:var(--panel)}
  header,nav,.row,.buttons,.state,#options,label{display:flex;align-items:center;gap:8px;min-width:0}
  header,#options,nav{border-bottom:1px solid var(--line)}
  header{padding:9px 17px;gap:10px}.brand{width:26px;height:14px;background:linear-gradient(90deg,#3683ff 49%,#b4d2ff 49%);border-radius:11px;transform:rotate(-38deg);flex:none}
  h1,h2,p{margin:0}h1{font-size:17px;font-weight:650;text-overflow:ellipsis;overflow:hidden;white-space:nowrap}
  header small{white-space:nowrap;color:var(--muted)}#theme{margin-left:auto}
  button,select,input{min-width:0;font:inherit;color:inherit;accent-color:var(--blue)}
  button,select,input:not([type=checkbox]){background:var(--panel);border:1px solid var(--line);border-radius:7px;padding:5px 10px;min-height:35px}
  button,select,summary,label{cursor:pointer}button{white-space:nowrap;font-weight:550}button:disabled{opacity:.45;cursor:default}
  select{text-overflow:ellipsis;max-width:100%}button:enabled:hover,button[aria-pressed=true]{border-color:var(--blue);background:var(--active);color:var(--blue)}
  button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible,#stage:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
  main{flex:1;display:grid;grid-template-columns:minmax(0,1fr) clamp(306px,24vw,396px);min-height:0}
  #preview,aside{display:flex;flex-direction:column;min-height:0;min-width:0}
  #options{padding:9px 14px}#scene{flex:1}#device{max-width:26%}
  #surface{min-height:0;flex:1;position:relative;background:var(--stage);display:grid;place-items:center}
  #stage{position:absolute;touch-action:none;user-select:none;outline:none;overflow:hidden;background:#0b2536;box-shadow:0 6px 22px #0003}
  #stage>svg{display:block;width:100%;height:100%;cursor:pointer;font:14px system-ui,sans-serif}
  #stage svg text{dominant-baseline:auto}#stage .ui-safe{fill:none;stroke:#ffbe59;stroke-dasharray:8 5;stroke-width:1.5}#stage .ui-axis{fill:none;stroke:#8bc4fe77;stroke-dasharray:4}
  footer{border-top:1px solid var(--line);padding:12px 15px;display:grid;gap:9px}
  #play{background:#216ad8;color:white;border-color:transparent;min-width:70px}
  #clock,#size,#holding{font-variant-numeric:tabular-nums;font-size:13px;color:var(--muted)}
  #clock{margin-left:auto}.state{justify-content:space-between;font-size:13px}#status{color:var(--teal);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#holding{flex:none}
  aside{border-left:1px solid var(--line)}nav{padding:9px 13px;gap:5px}nav button{flex:1;border-color:transparent}nav button[aria-pressed=true]{border-color:transparent}
  #scroll{overflow:auto;overscroll-behavior:contain;padding:14px 17px;overflow-wrap:anywhere}
  h2{font-size:14px;margin:17px 0 8px}section>h2:first-child{margin-top:0}#walk>div:not(:first-child) h2{margin-top:17px}
  p,small,.tip,#history{color:var(--muted);font-size:13px;white-space:pre-wrap}
  p{margin-top:6px}article{display:grid;gap:3px;padding:8px 0;border-bottom:1px solid var(--line)}
  strong{font-weight:600}#stack{font-size:13px;line-height:1.75}#stack span,#stack b{display:inline-block;max-width:100%;vertical-align:top}#stack b{font-weight:550;color:var(--teal)}
  #decision:not(:empty){color:var(--warn);padding-top:12px}.row{gap:6px;flex-wrap:wrap}.row select{flex:1;width:0}#reading{flex:.62;width:0}
  #pad{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}#pad button{padding:4px}#pad button:last-child{grid-column:2;grid-row:3}
  #pad [data-nav=confirm]{background:var(--active);color:var(--blue)}#pad [data-nav=back]{grid-column:1;grid-row:3}
  #practice .row,#decision .row{margin-top:5px}summary{font-weight:600}details{margin-top:16px}label{gap:5px;padding:5px 2px}input[type=checkbox]{margin:0;width:16px;height:16px}
  .checks{display:grid;grid-template-columns:1fr 1fr;padding:6px 0}#history p{border-bottom:1px solid var(--line);padding-bottom:6px}
  @media(max-width:940px){
    header{padding:7px 10px;gap:8px}h1{font-size:15px}
    main{display:flex;flex-direction:column;overflow:auto}
    #preview{flex:1 0 58dvh;min-height:385px}aside{flex:0 0 max(245px,35dvh);border-left:none;border-top:1px solid var(--line)}
    #scroll{padding:10px 13px}nav,#options,footer{padding:7px 10px}footer{gap:6px}.buttons{gap:6px}
    #walk{display:grid;grid-template-columns:1fr 1fr;column-gap:19px}#walk>h2,#stack,#decision,#history,.tip,#pad{grid-column:1/-1}
    #walk>div:not(:first-child) h2{margin-top:11px}#stage{box-shadow:none}
  }
  @media(max-width:620px){
    header small,#size{display:none}button,select,input:not([type=checkbox]){padding:7px 8px;min-height:38px}
    #options{flex-wrap:wrap;gap:6px}#scene{flex:1 1 100%}#device{flex:1;max-width:none}
    #play{min-width:53px}.buttons{font-size:13px}#holding{max-width:40%;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
    #preview{flex-basis:57dvh;min-height:376px}#walk{display:block}#clock{font-size:12px}#stage>svg{border-radius:0}
  }
  @media(max-height:540px) and (orientation:landscape){#preview{min-height:370px}aside{min-height:290px}}
 `;
  U.readOnlyViewer = function readOnlyViewer() {
    const U = window.UID,
      { esc } = K;
    const $ = (id) => document.getElementById(id),
      stage = $('stage'),
      surface = $('surface');
    const data = JSON.parse($('data').textContent),
      d = { ...U.empty(), ...data.design };
    const state = { uiDesign: d, controls: data.controls, items: data.items, groups: data.groups };
    const option = (value, label) => '<option value="' + esc(value) + '">' + esc(label) + '</option>';
    const button = (key, value, title) =>
      '<button data-' + key + '="' + esc(value) + '">' + esc(title) + '</button>';
    const head = (label) => '<h2>' + esc(label) + '</h2>';
    const article = (title, note) =>
      '<article><strong>' + esc(title) + '</strong><small>' + esc(note) + '</small></article>';
    const list = (el, rows) => {
      $(el).innerHTML = rows.map(([key, label]) => option(key, label)).join('');
    };
    let c,
      w,
      frame,
      live,
      figure,
      panel = 'walk',
      finger,
      playing = false,
      prior = 0,
      lastStep = -1,
      pad = '',
      nextFrame;
    const output = U.outputs((track, msg) => ($('sound').textContent = track.name + ' · ' + msg));
    const focus = () => stage.focus({ preventScroll: true });
    const page = (id) => U.pageName(c, id);
    const text = (id, v) => {
      $(id).textContent = v;
    };
    const events = Array.from(new Set(data.integrations.filter((r) => r.kind === 'event').map((r) => r.id)));
    list(
      'scene',
      data.frames.map((f) => [f.id, f.title])
    );
    list('device', [
      ['', '方案屏幕'],
      ...d.uiDevices.map((v) => [v.id, v.name]),
      ...Object.keys(U.presets).map((k) => [k, k])
    ]);
    list(
      'display',
      d.uiDisplays.map((v) => [v.id, v.name])
    );
    list(
      'event',
      events.map((v) => [v, v])
    );
    $('events').hidden = !events.length;
    $('values').hidden = !d.uiDisplays.length;
    $('safe').checked = !!data.safe;
    $('hits').checked = !!data.hits;
    $('pad').innerHTML = ['prev', 'up', 'next', 'left', 'confirm', 'right', 'back', 'down']
      .map((k) => button('nav', k, U.navNames[k]))
      .join('');
    function fit() {
      if (!figure) return;
      const { w, h } = figure.d,
        gap = innerWidth <= 620 ? 0 : 24;
      const scale = Math.max(
        0.001,
        Math.min((surface.clientWidth - gap) / w, (surface.clientHeight - gap) / h)
      );
      stage.style.width = w * scale + 'px';
      stage.style.height = h * scale + 'px';
    }
    function read() {
      const id = $('display').value;
      const item = U.find(d.uiDisplays, id);
      if (!item) return;
      const value = figure.rows.find((r) => r.a.displayId === id)?.a.display || U.displayResult(live, item);
      $('reading').value = value.raw.current ?? '';
      $('reading').placeholder = value.errors[0] || '当前值';
    }
    function choices() {
      const candidates = w.candidates.map((r, i) => button('pick', i, r.name)).join('');
      let html = candidates ? '选择本次操作<div class="row">' + candidates + '</div>' : '';
      if (w.pending)
        html +=
          esc(w.pending.request) +
          '<div class="row">' +
          button('result', 'waiting', '等待') +
          button('result', 'success', '成功') +
          button('result', 'failure', '失败') +
          '</div>';
      $('decision').innerHTML = html;
      const current = U.lessonView(live, w);
      let practice = '';
      if (current?.step && !current.state.finished) {
        practice =
          head(current.lesson.name) +
          '<p>' +
          esc(
            current.state.suspended
              ? '告警中断了教学'
              : U.playerText(live, current.step) || current.step.text || current.step.name
          ) +
          '</p><div class="row">';
        if (!current.state.suspended)
          practice +=
            (current.step.complete === 'read'
              ? button('lesson', 'seen', '已读')
              : button(
                  'lesson',
                  current.state.practice ? 'retry' : 'practice',
                  current.state.practice ? '重看提示' : '独立尝试'
                )) + (current.step.skip ? button('lesson', 'skip', '跳过') : '');
        practice += button('lesson', 'stop', '停止教学') + '</div>';
      } else if (d.uiLessons.length)
        practice =
          head('教学提示') +
          '<div class="row">' +
          d.uiLessons.map((l) => button('start', l.id, l.name)).join('') +
          '</div>';
      $('practice').innerHTML = practice;
    }
    function details() {
      if (panel === 'review') {
        const tests = data.checks.filter((q) => q.frameId === frame.id || q.caseId);
        const todo = data.problems.filter((q) => !q.frameId || q.frameId === frame.id);
        $('info').innerHTML =
          head('整套交付 · ' + data.result) +
          (data.instructions ? '<p>' + esc(data.instructions) + '</p>' : '') +
          head('当前画面与用例') +
          tests.map((q) => article(q.title || q.message, q.result)).join('') +
          head('当前画面和共用问题 · ' + todo.length) +
          todo.map((q) => article(q.type + ' · ' + q.result, q.message)).join('') +
          head('游戏接入') +
          data.integrations.map((t) => article(t.label || t.id, t.need)).join('');
      } else if (panel === 'rules') {
        const routes = U.routes(live);
        $('info').innerHTML =
          head('界面和控制方案') +
          article(c.sheet?.name || '游戏画面', c.scheme?.name || '无控制方案') +
          head('有效操作映射') +
          (figure.mapping.rows
            .map((r) =>
              article(
                U.controlAction(figure.mapping, r),
                U.describeInput(figure.mapping, r) + ' · ' + r.source
              )
            )
            .join('') || '<p>此场景没有生效映射。</p>') +
          (routes.length
            ? head('界面跳转') +
              routes
                .map((r) =>
                  article(
                    r.name,
                    [
                      r.anyPage ? '任意页面' : page(r.fromPageId),
                      U.triggers[r.trigger],
                      r.event,
                      U.effects[r.effect],
                      r.targetPageId && page(r.targetPageId)
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  )
                )
                .join('')
            : '') +
          (d.uiPages.length
            ? head('页面与输入') +
              d.uiPages
                .map((t) =>
                  article(t.name, U.inputModes[t.input] || (t.passive ? '允许底层操作' : '阻断底层操作'))
                )
                .join('')
            : '') +
          (d.uiFeedback.length
            ? head('反馈编排') +
              d.uiFeedback
                .map((t) => article(t.name, t.tracks.map((v) => U.feedbackChannels[v.channel]).join(' · ')))
                .join('')
            : '');
      }
    }
    function switchPanel(name) {
      panel = name;
      $('walk').hidden = name !== 'walk';
      $('info').hidden = name === 'walk';
      for (const el of document.querySelectorAll('[data-panel]'))
        el.setAttribute('aria-pressed', el.dataset.panel === name);
      $('scroll').scrollTop = 0;
      details();
    }
    function paint(auto = false) {
      live = U.walkContext(c, w);
      const f = (figure = U.figure(live, {
        title: frame.title,
        prefix: 'viewer',
        safe: $('safe').checked,
        hits: $('hits').checked,
        backdrop: data.background === 'game',
        background: data.background !== 'transparent'
      }));
      stage.innerHTML = f.svg;
      fit();
      const current = U.walkFrame(c, w);
      text('clock', w.elapsed.toFixed(1) + ' 秒');
      text('size', f.d.w + ' × ' + f.d.h);
      $('undo').disabled = !w.history.length;
      $('stack').innerHTML = U.openFrames(live)
        .map((v) =>
          v === current ? '<b>' + esc(page(v.pageId)) + '</b>' : '<span>' + esc(page(v.pageId)) + '</span>'
        )
        .join(' → ');
      const row = f.rows.find((r) => r.a.focused);
      text('holding', row ? '焦点 · ' + (row.a.label || row.a.type) : page(current.pageId));
      const recent = w.trace.at(-1);
      text('status', w.notice || recent?.message || frame.title);
      $('status').title = $('status').textContent;
      $('history').innerHTML = w.trace
        .slice(-12)
        .reverse()
        .map((t) => '<p>' + t.time.toFixed(1) + ' 秒　' + esc(t.message) + '</p>')
        .join('');
      if (!auto || document.activeElement !== $('reading')) read();
      choices();
      if (!auto) details();
      output.sync(live, playing && $('audio').checked);
    }
    function pause() {
      playing = false;
      cancelAnimationFrame(nextFrame);
      output.clear();
      text('play', '播放');
      $('play').setAttribute('aria-pressed', 'false');
    }
    function step(cmd, auto = false) {
      const log = !auto || lastStep < 0 || w.elapsed - lastStep >= 1;
      if (log) lastStep = auto ? w.elapsed : -1;
      U.walkStep(c, w, cmd, { history: log, record: false });
      if (w.candidates.length || (w.pending && !auto)) {
        pause();
        switchPanel('walk');
        $('decision').scrollIntoView({ block: 'nearest' });
      }
      paint(auto);
    }
    function advance(now) {
      if (!playing) return;
      if (now - prior >= 32) {
        step({ type: 'tick', seconds: Math.min(0.5, (now - prior) / 1000) }, true);
        prior = now;
      }
      if (playing) nextFrame = requestAnimationFrame(advance);
    }
    function start() {
      pause();
      lastStep = -1;
      frame = U.find(data.frames, $('scene').value);
      c = U.frameContext(state, frame.situation);
      c.readback = frame;
      $('device').value = c.settings.device || '';
      $('input').value = c.settings.input;
      $('rotate').setAttribute('aria-pressed', !!c.settings.rotated);
      w = U.startWalk(c, { flowId: frame.situation.flowId, startPageId: frame.startPageId });
      const a = U.access(U.walkContext(c, w));
      for (const prop of ['captions', 'gentle']) $(prop).checked = !!a[prop];
      paint();
      if (document.fonts) document.fonts.ready.then(() => paint());
    }
    function adapt() {
      const device = $('device').value;
      c.settings.device = device;
      c.device = U.find(d.uiDevices, device);
      const input = $('input').value;
      if (c.settings.input !== input) {
        delete w.sequence;
        for (const record of frame.copy) {
          const issue = record.byInput?.[input]?.gap;
          if (issue) U.logWalk(w, '文案未验证 · ' + issue, 'missing');
        }
      }
      c.settings.input = input;
      c.mapping = U.mappingFor(c);
      paint();
    }
    $('scene').onchange = start;
    $('reset').onclick = start;
    $('device').onchange = $('input').onchange = adapt;
    $('rotate').onclick = () => {
      c.settings.rotated = !c.settings.rotated;
      $('rotate').setAttribute('aria-pressed', c.settings.rotated);
      adapt();
    };
    $('undo').onclick = () => {
      pause();
      U.walkUndo(w);
      lastStep = -1;
      paint();
      focus();
    };
    $('tick').onclick = () => {
      pause();
      step({ type: 'tick', seconds: 0.1 });
    };
    $('play').onclick = () => {
      if (playing) {
        pause();
        return;
      }
      prior = performance.now();
      playing = true;
      text('play', '暂停');
      $('play').setAttribute('aria-pressed', 'true');
      output.sync(live, $('audio').checked);
      nextFrame = requestAnimationFrame(advance);
    };
    $('display').onchange = read;
    $('send').onclick = () => {
      step({ type: 'event', event: $('event').value });
      focus();
    };
    $('change').onclick = () => {
      const v = $('reading').value.trim();
      const displayId = $('display').value,
        overrides = structuredClone(w.preview.overrides || []);
      let item = overrides.find((o) => o.displayId === displayId);
      if (!item) overrides.push((item = { displayId, values: {} }));
      if (!v) {
        delete item.values.current;
        delete item.values.percent;
      } else if (/^-?\d+(\.\d+)?%$/.test(v)) item.values.percent = Number(v.slice(0, -1));
      else {
        delete item.values.percent;
        item.values.current = v;
      }
      step({ type: 'preview', changes: { overrides } });
      focus();
    };
    $('reading').onkeydown = (e) => {
      if (e.key === 'Enter') $('change').click();
    };
    for (const id of ['captions', 'gentle', 'safe', 'hits', 'audio'])
      $(id).onchange = () => {
        if (id === 'gentle' || id === 'captions')
          c.settings.access = { ...c.settings.access, [id]: $(id).checked };
        if (id === 'audio') text('sound', $('audio').checked ? '播放走查时试听已附带的声音。' : '已关闭试听');
        paint();
      };
    document.addEventListener('click', (e) => {
      const el = e.target.closest('button');
      if (!el) return;
      const t = el.dataset;
      if (t.panel) {
        switchPanel(t.panel);
        return;
      }
      if (t.nav) step({ type: 'nav', nav: t.nav });
      else if (t.pick != null) step(w.candidates[Number(t.pick)].command);
      else if (t.result) step({ type: 'result', result: t.result });
      else if (t.lesson || t.start) step({ type: 'lesson', op: t.lesson || 'restart', lessonId: t.start });
      else return;
      focus();
    });
    function point(e) {
      const r = stage.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) * figure.d.w) / r.width,
        y: ((e.clientY - r.top) * figure.d.h) / r.height
      };
    }
    stage.oncontextmenu = (e) => e.preventDefault();
    stage.onpointerdown = (e) => {
      if (!e.isPrimary || ![0, 1, 2].includes(e.button)) return;
      e.preventDefault();
      focus();
      finger = U.startPointer(live, figure.rows, e, point(e));
      stage.setPointerCapture(e.pointerId);
    };
    stage.onpointercancel = () => (finger = null);
    stage.onpointerup = (e) => {
      if (!finger || finger.id !== e.pointerId) return;
      const cmd = U.finishPointer(c, w, finger, e);
      finger = null;
      if (cmd) step(cmd);
      else text('status', '这里没有可用操作');
    };
    document.addEventListener('keydown', (e) => {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.metaKey ||
        e.isComposing ||
        e.target.matches('input,select,textarea') ||
        e.code === 'Tab' ||
        (e.code === 'Escape' && document.fullscreenElement)
      )
        return;
      if (e.target.closest('button,summary') && ['Space', 'Enter'].includes(e.code)) return;
      const cmd = U.keyInput(e);
      if (!cmd.nav && !U.acceptsInput(c, w, 'keyboard', cmd.keys)) return;
      e.preventDefault();
      step(cmd);
    });
    function gamepad() {
      if (!document.hidden && navigator.getGamepads && $('input').value === 'gamepad') {
        let device;
        try {
          device = Array.from(navigator.getGamepads()).find((v) => v?.connected);
        } catch {}
        const cmd = device && U.padInput(device),
          key = cmd?.keys.join('|') || '';
        if (key && pad !== key) step(cmd);
        pad = key;
      }
      requestAnimationFrame(gamepad);
    }
    $('theme').onclick = () => {
      const light = document.documentElement.dataset.theme !== 'light';
      document.documentElement.dataset.theme = light ? 'light' : 'dark';
      text('theme', light ? '深色' : '浅色');
    };
    $('full').hidden = !document.fullscreenEnabled;
    $('full').onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        text('status', '浏览器未允许全屏');
      }
    };
    document.onfullscreenchange = () => text('full', document.fullscreenElement ? '退出全屏' : '全屏');
    document.onvisibilitychange = () => {
      if (document.hidden) pause();
    };
    window.addEventListener('pagehide', () => {
      pause();
      output.stop();
    });
    new ResizeObserver(fit).observe(surface);
    start();
    gamepad();
  };
})();
