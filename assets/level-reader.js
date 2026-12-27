'use strict';
(() => {
  function readOnlyViewer() {
    const L = window.LD,
      { esc } = K,
      $ = (id) => document.getElementById(id);
    const { state: s, opt, full, views, graphs, records, issues } = JSON.parse($('data').textContent);
    const d = s.levelDesign,
      show = opt.include,
      canvas = $('board'),
      g = canvas.getContext('2d');
    const hidden = new Set(),
      stops = new Set(),
      fingers = new Map(),
      text = (id, str) => ($(id).textContent = str);
    const list = (id, rows, value) => {
      $(id).replaceChildren(...rows.map(([key, label]) => new Option(label, key)));
      if (rows.some((a) => a[0] === value)) $(id).value = value;
    };
    const pairs = (rows) => rows.map((r) => [r.id, r.name]);
    const button = (key, value, title, disabled = false) =>
      `<button data-do="${key}" data-key="${esc(value)}" ${disabled ? 'disabled' : ''}>${esc(title)}</button>`;
    const line = (k, v) => `<div class="pair"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
    const hint = (v) => `<p>${esc(v)}</p>`;
    let sc,
      pose,
      c,
      tracks,
      world,
      scale = 1,
      chosen = '',
      tab = 'info',
      ctrl = 'patrol',
      drag,
      pinch,
      walk,
      run,
      frame,
      clock = 0,
      playing = false,
      last = 0,
      raf,
      spin = 0,
      now = new Map(),
      dirty = 0,
      network,
      freeMove = false,
      origin = '';
    const view = () => $('view').value,
      plane = () => view() === 'plane';
    const local = (k) => d[k].filter((a) => a.levelId === sc.level.id);
    const active = (o) =>
      !o.hidden && !hidden.has(o.layerId) && (!walk || (!walk.disabled(o) && !walk.q.hidden.has(o.id)));
    const visibleRoutes = () => sc.d.routes.filter((r) => r.floorId === sc.floor.id && !hidden.has(r.layerId));
    const exposure = (f) => (f?.exposure?.length ? ' · 被 ' + f.exposure.length + ' 个视野覆盖' : '');
    const fmt = L.fmt,
      pretty = (v) =>
        typeof v === 'object'
          ? JSON.stringify(v)
          : typeof v === 'boolean'
            ? v
              ? '是'
              : '否'
            : String(v ?? '');

    const time = (t) => fmt(t, 2) + ' 秒';
    list('level', pairs(d.levels), opt.levelId);
    list(
      'view',
      opt.views.map((k) => [k, views[k]]),
      opt.views[0]
    );
    const dims = () => [Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight)];
    function fit() {
      const [w, h] = dims();
      const rows = sc.visible.filter(active);
      if (show.routes)
        for (const a of visibleRoutes()) rows.push({ ...L.fromPoints(L.routePath(a)), kind: 'rect' });
      if (sc.level.boundary) rows.push({ ...L.fromPoints(sc.level.boundary), kind: 'rect' });
      pose = L.fit(rows, w, h, Math.min(w, h) * 0.08, sc.level.grid);
      scale = 1;
      redraw();
    }
    function zoom(ratio, p) {
      if (!plane()) {
        scale = L.clamp(scale * ratio, 0.5, 6);
        $('graph').firstElementChild.style.width = 100 * scale + '%';
        return;
      }
      const [w, h] = dims(),
        at = p || [w / 2, h / 2],
        start = L.camera(pose, w, h).world(at);
      pose.z = L.clamp(pose.z * ratio, 0.0001, 10000);
      const end = L.camera(pose, w, h).world(at);
      pose.x += start[0] - end[0];
      pose.y += start[1] - end[1];
      redraw();
    }
    function redraw() {
      if (!dirty)
        dirty = requestAnimationFrame(() => {
          dirty = 0;
          paint();
        });
    }
    function paint() {
      if (!plane() || !sc) return;
      const [w, h] = dims(),
        ratio = Math.min(devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      c = L.camera(pose, w, h);
      const t = L.palette(),
        opts = {
          t,
          compactNames: w < 680,
          selected: new Set([chosen]),
          namedOnly: true,
          hideNames: !show.names,
          names: show.names,
          grid: show.grid,
          invalidate: redraw
        };
      const actors = walk ? walk.actors() : L.poses(tracks, clock);
      now = new Map([...actors].filter(([, o]) => active(o)));
      const omit = new Set([...actors.keys()]);
      const ranges = show.ranges && !stops.has('ranges');
      const players = ranges ? sc.visible.filter((o) => !omit.has(o.id) && active(o)) : [];
      L.paint(g, sc, c, {
        ...opts,
        transform: (o) => (active(o) ? o : null),
        exclude: omit,
        underlay() {
          if (!ranges) return;
          const rows = players.concat([...now.values()]);
          const space = walk
            ? walk.geometry().world
            : tracks.length
              ? L.space(sc, { rows: sc.rows.filter((o) => !omit.has(o.id)).concat([...actors.values()]) })
              : world;
          L.paintRanges(g, c, space, rows, 'actual');
        }
      });
      if (show.routes && !stops.has('routes')) for (const a of visibleRoutes()) L.drawRoute(g, c, t, a);
      for (const o of now.values()) if (L.placed(o)) L.drawOne(g, o, sc, c, opts);
      const o = now.get(chosen) || sc.map.get(chosen);
      if (o && L.placed(o) && active(o)) {
        g.save();
        g.lineWidth = 2.5;
        g.strokeStyle = t.blue;
        g.stroke(new Path2D(L.path(L.envelope(o).map(c.screen), !L.open(o))));
        g.restore();
      }
      const p = walk?.q.pos || frame?.p;
      if (p) {
        const history = walk
          ? walk.frames.slice(0, walk.cursor + 1)
          : run.result.frames.slice(0, frame.index + 1);
        g.save();
        g.beginPath();
        let first = true;
        for (const f of history) {
          if ((walk ? f.q.floorId : liveFloor(f.floorId)) !== sc.floor.id) {
            first = true;
            continue;
          }
          const pt = c.screen(walk ? f.q.pos : f.p);
          if (first) g.moveTo(...pt);
          else g.lineTo(...pt);
          first = false;
        }
        g.lineWidth = 2.5;
        g.strokeStyle = t.focus;
        g.stroke();
        const [x, y] = c.screen(p);
        g.fillStyle = t.blue;
        g.strokeStyle = t.paper;
        g.beginPath();
        g.arc(x, y, 8, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.restore();
      }
      if (show.scale) {
        const ideal = (Math.min(114, w * 0.2) * sc.level.meters) / c.z,
          base = 10 ** Math.floor(Math.log10(ideal)),
          n = ([5, 2, 1].find((m) => m * base <= ideal) || 1) * base;
        const width = (n * c.z) / sc.level.meters;
        g.fillStyle = t.paper;
        g.fillRect(10, h - 42, width + 24, 34);
        g.fillStyle = t.ink;
        g.fillRect(21, h - 17, width, 2);
        L.text(g, fmt(n, 6) + ' m', 21, h - 28, 11, t.ink, null, 'left');
      }
    }
    function setScene(level, floor, fromPlayback = false) {
      sc = L.scene(s, level, floor);
      tracks = L.tracks(sc);
      world = L.space(sc);
      chosen = '';
      $('level').value = sc.level.id;
      list('floor', pairs(sc.floors), sc.floor.id);
      if (!fromPlayback) {
        origin = sc.level.id;
        list('journey', [...pairs(local('journeys').filter((r) => r.enabled !== false)), ['', '自由走查']]);
        list('player', pairs(local('players')), d.journeys.find((r) => r.id === $('journey').value)?.playerId);
        list('run', pairs(local('runs')));
        list(
          'mode',
          [
            ['patrol', '巡逻预览'],
            ...(local('runs').length ? [['record', '回看记录']] : []),
            ...(full.includes(origin) ? [['walk', '只读走查']] : [])
          ],
          'patrol'
        );
        reset();
      }
      fit();
      updateView();
      panel();
    }
    function updateView() {
      const map = plane();
      canvas.hidden = !map;
      $('graph').hidden = map;
      $('transport').hidden = !map;
      $('floor').disabled = !map;
      $('layers').disabled = !map;
      $('legend').hidden = !map || !show.legend;
      $('coords').hidden = !map || !show.coords;
      if (map) {
        redraw();
        return;
      }
      network = graphs.find((a) => a.view === view() && (view() === 'world' || a.levelId === sc.level.id));
      $('graph').innerHTML = network.svg;
      for (const el of $('graph').querySelectorAll('[data-node]')) {
        el.setAttribute('tabindex', '0');
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', network.nodes[+el.dataset.node].name);
      }
    }
    function chooseTab(key) {
      tab = key;
      for (const el of document.querySelectorAll('[data-tab]'))
        el.setAttribute('aria-pressed', el.dataset.tab === key);
      $('content').scrollTop = 0;
      panel();
    }
    function details(o) {
      const item = sc.items.get(o.capsuleId),
        raw = sc.raw.get(o.id) || o;
      const list = [
        line('类型', L.kinds[o.kind]),
        line('图层', sc.layerMap.get(o.layerId)?.name || '临时生成')
      ];
      if (item) list.push(line('胶囊', item.title));
      if (show.coords) list.push(line('位置', L.placed(o) ? fmt(o.x) + ', ' + fmt(o.y) : '待布置'));
      list.push(
        line('尺寸', fmt(o.w) + ' × ' + fmt(o.h) + ' ' + sc.level.unit),
        line('角度', fmt(o.angle) + '°')
      );
      for (const key of Object.keys(L.roles)) if (o[key]) list.push(line(L.roles[key], '是'));
      for (const a of item?.attrs || []) {
        const val = L.attrValue(o, a),
          v = a.type === 'capsule' ? sc.items.get(val)?.title || val : pretty(val);
        list.push(
          line(
            a.key + (Object.hasOwn(raw.attrs || {}, a.key) ? ' · 覆盖' : ''),
            v + (a.unit ? ' ' + a.unit : '')
          )
        );
      }
      if (show.ranges)
        for (const r of o.ranges || [])
          list.push(
            line(
              r.name,
              [
                L.rangeShapes[r.shape],
                r.radius != null ? fmt(r.radius) + ' ' + sc.level.unit : '',
                L.rangeBlocks[r.block || 'none']
              ]
                .filter(Boolean)
                .join(' · ')
            )
          );
      return '<h2>' + esc(sc.name(o)) + '</h2>' + list.join('') + (show.notes && o.notes ? hint(o.notes) : '');
    }
    function inspector() {
      if (!plane()) {
        const n = network.nodes.find((a) => a.id === chosen);
        if (!n)
          return (
            hint('选择节点查看关联内容。') + network.nodes.map((a) => button('node', a.id, a.name)).join('')
          );
        const r = d.triggers.find((a) => a.id === n.id);
        return (
          '<h2>' +
          esc(n.name) +
          '</h2>' +
          hint(n.sub) +
          (r
            ? r.responses.map((a) => line('响应', L.responses[a.type] + (a.key ? ' · ' + a.key : ''))).join('')
            : '') +
          (view() === 'world'
            ? button('go', n.id, '查看关卡')
            : opt.views.includes('plane') && d.objects.some((o) => o.id === n.id)
              ? button('locate', n.id, '回到平面')
              : '')
        );
      }
      const o = now.get(chosen) || sc.map.get(chosen);
      if (o) return details(o) + button('clear', '', '返回本层');
      const list = sc.rows.filter((a) => active(a) && ['instance', 'area'].includes(a.kind));
      return (
        '<h2>' +
        esc(sc.floor.name) +
        '</h2>' +
        hint('点选图中对象查看属性。拖动平移，双指或滚轮缩放。') +
        (show.notes && sc.level.notes ? hint(sc.level.notes) : '') +
        (issues.length ? hint(issues.join(' ')) : '') +
        '<h3>区域和实例 · ' +
        list.length +
        '</h3>' +
        list.map((a) => button('pick', a.id, sc.name(a) + (L.placed(a) ? '' : ' · 待布置'))).join('')
      );
    }
    function layers() {
      const toggle = (k, v, on, kind) =>
        `<label class="toggle"><input type="checkbox" data-layer="${kind}" value="${esc(k)}" ${on ? 'checked' : ''}>${esc(v)}</label>`;
      return (
        '<h2>本层图层</h2>' +
        sc.layers.map((a) => toggle(a.id, a.name, !hidden.has(a.id), 'layer')).join('') +
        (show.routes ? toggle('routes', '路线与路线点', !stops.has('routes'), 'mark') : '') +
        (show.ranges ? toggle('ranges', '有效作用范围', !stops.has('ranges'), 'mark') : '') +
        hint('显示开关只影响图面，走查仍按交付时的规则运行。')
      );
    }
    function report() {
      const rows = records.filter((a) => a.levelId === sc.level.id);
      return (
        '<h2>交付记录</h2>' +
        (rows.length
          ? rows
              .map(
                (a) =>
                  `<article><small>${esc(a.type)}</small><strong>${esc(a.name || '')}</strong>${hint(a.detail)}</article>`
              )
              .join('')
          : hint('这次交付没有附带本关记录。')) +
        issues.map(hint).join('')
      );
    }
    function panel() {
      $('content').innerHTML = tab === 'layers' ? layers() : tab === 'report' ? report() : inspector();
    }

    const liveFloor = (id) => run.floors.find((f) => f.id === id)?.live;
    function follow(id) {
      if (id !== sc.floor.id) setScene(d.floors.find((f) => f.id === id).levelId, id, true);
    }
    function sample(t) {
      clock = t;
      if (run) {
        const frames = run.result.frames;
        let index = 0,
          high = frames.length;
        while (index + 1 < high) {
          const i = (index + high) >> 1;
          if (frames[i].t <= clock) index = i;
          else high = i;
        }
        frame = { ...frames[index], index };
        follow(liveFloor(frame.floorId));
      }
      if (walk) {
        clock = walk.q.t;
        follow(walk.q.floorId);
      }
      if (tab === 'info' && chosen && plane()) {
        const o = walk?.actors().get(chosen) || L.poses(tracks, clock).get(chosen);
        if (o && $('content').firstElementChild && $('content').querySelector('.pair')) {
          const current = $('content').scrollTop;
          $('content').innerHTML = details(o) + button('clear', '', '返回本层');
          $('content').scrollTop = current;
        }
      }
      transport();
      redraw();
    }
    function pause() {
      cancelAnimationFrame(raf);
      playing = false;
      text('play', '播放');
      $('play').setAttribute('aria-pressed', 'false');
    }
    function reset() {
      pause();
      walk = run = frame = null;
      freeMove = false;
      ctrl = $('mode').value;
      spin = 0;
      $('plan').hidden = ctrl !== 'walk';
      $('past').hidden = ctrl !== 'record';
      $('player').hidden = !$('player').options.length;
      if (ctrl === 'record') run = d.runs.find((r) => r.id === $('run').value);
      if (ctrl === 'walk') {
        const journeyId = $('journey').value;
        walk = new L.Walk(s, {
          playerId: $('player').value || undefined,
          levelId: origin,
          journeyId: journeyId || undefined,
          seed: $('seed').value
        });
        freeMove = !journeyId;
      }
      if (!walk && !run && sc.level.id !== origin) setScene(origin, undefined, true);
      sample(0);
      panel();
    }
    function transport() {
      const w = walk,
        q = w?.q,
        k = run?.result;
      const span = w
        ? w.frames.at(-1).t
        : k
          ? k.time
          : Math.max(30, ...tracks.map((a) => a.delay + a.duration));
      $('scrub').max = span || 1;
      $('scrub').value = clock;
      $('scrub').disabled = !span;
      $('play').disabled = w ? !(w.canAuto || !w.atEnd) : !run && !tracks.length;
      $('back').disabled = w ? !w.cursor : clock <= 0;
      $('next').disabled = w ? w.atEnd && !w.canAuto : !!k && clock >= span;
      text('next', w ? '下一步' : '+ 1 秒');
      text('back', w ? '上一步' : '− 1 秒');
      text('clock', time(clock));
      const lastLog = (logs, t) => {
        for (let i = logs.length - 1; i >= 0; i--) if (logs[i].t <= t) return logs[i].text;
        return '';
      };
      let status;
      if (w) {
        const res = [...q.resources].map(([key, v]) => key + ' ' + fmt(v));
        const reason = q.exited
          ? '已撤离'
          : q.pending
            ? '待选择'
            : q.block ||
              (q.finished
                ? '已走完'
                : w.journey
                  ? '步骤 ' + Math.min(q.pc + 1, w.journey.steps.length) + ' / ' + w.journey.steps.length
                  : '点地图前往目标位置');
        status =
          [
            reason,
            ...(w.joint
              ?.status()
              .filter((a) => a.active && a.floorId === q.floorId)
              .map((a) => a.name + ' · ' + a.rows.map((r) => r.state).join(' / ')) || []),
            q.last,
            fmt(q.distance) + ' 米',
            ...res
          ]
            .filter(Boolean)
            .join(' · ') + exposure(w.frames[w.cursor]);
      } else if (k)
        status =
          [lastLog(k.log, clock), ...k.resources.map((v, i) => v.name + ' ' + fmt(frame.resources[i]))]
            .filter(Boolean)
            .join(' · ') + exposure(frame);
      else status = tracks.length ? '本层 ' + tracks.length + ' 个巡逻对象' : '本层没有巡逻安排';
      text('status', status);
      let html = '';
      if (q?.pending) {
        const a = q.pending,
          manual = ['manual', 'plan'].includes(a.kind);
        html =
          hint([a.title, a.text].filter(Boolean).join(' · ')) +
          (a.options
            ? a.options.map((o, i) => button('answer', i, o.label)).join('')
            : button('answer', 'yes', manual ? '已手动处理' : '满足') +
              button('answer', 'no', manual ? '跳过' : '不满足'));
      } else if (w && freeMove && w.ready) {
        html =
          button('wait', '', '等待 1 秒') +
          L.interactables(w)
            .map((a) => button('interact', a.id, a.label))
            .join('') +
          L.destinations(w, 'free')
            .filter((a) => !a.reason)
            .map((a) => button(a.type, a.id, '前往 ' + a.label))
            .join('');
      }
      if ($('options').innerHTML !== html) $('options').innerHTML = html;
      $('options').hidden = !html;
    }
    function advance(dt) {
      if (!walk) {
        const max = +$('scrub').max;
        sample(run ? Math.min(max, clock + dt) : (clock + dt) % max);
        if (run && clock >= max) pause();
        return;
      }
      if (!walk.atEnd) walk.seek(Math.min(walk.frames.at(-1).t, clock + dt));
      else if (walk.canAuto) walk.advance(dt, { auto: true });
      if (walk.atEnd && !walk.canAuto) pause();
      sample(walk.q.t);
    }
    function play() {
      if (playing) return pause();
      if (run && clock >= run.result.time) sample(0);
      playing = true;
      last = performance.now();
      spin = 0;
      $('play').setAttribute('aria-pressed', 'true');
      text('play', '暂停');
      const tick = (stamp) => {
        const dt = Math.min((stamp - last) / 1000, 0.15) * Number($('speed').value);
        last = stamp;
        if (walk) {
          spin += dt;
          const n = Math.floor(spin * 10);
          if (n) {
            spin -= n / 10;
            advance(n / 10);
          }
        } else advance(dt);
        if (playing) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
    function step(dir) {
      pause();
      if (walk) {
        if (dir < 0) walk.stepBack();
        else if (!walk.atEnd) walk.stepForward();
        else if (walk.canAuto) walk.until();
        sample(walk.q.t);
      } else sample(L.clamp(clock + dir, 0, +$('scrub').max));
    }
    function perform(action) {
      pause();
      walk.perform(action);
      sample(walk.q.t);
    }
    function pick(xy) {
      if (walk && freeMove && walk.ready) {
        perform({ type: 'move', p: xy });
        return;
      }
      const rows = [...now.values()].reverse().concat(
        sc.index
          .query(L.around(xy, 6 / c.z))
          .reverse()
          .filter((o) => !now.has(o.id))
      );
      chosen = rows.find((o) => active(o) && L.hit(o, xy, 5 / c.z))?.id || '';
      chooseTab('info');
      redraw();
    }
    function node(key) {
      chosen = key;
      chooseTab('info');
    }
    const graphNode = (ev) => {
      const el = ev.target.closest('[data-node]');
      if (el) node(network.nodes[Number(el.dataset.node)].id);
    };
    $('graph').onclick = graphNode;
    $('graph').onkeydown = (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        graphNode(ev);
      }
    };
    $('level').onchange = () => setScene($('level').value);
    $('floor').onchange = () => setScene($('level').value, $('floor').value);
    $('view').onchange = () => {
      pause();
      chosen = '';
      updateView();
      fit();
      chooseTab('info');
    };
    $('mode').onchange = $('run').onchange = $('player').onchange = $('seed').onchange = reset;
    $('journey').onchange = () => {
      const a = d.journeys.find((r) => r.id === $('journey').value);
      if (a?.playerId) $('player').value = a.playerId;
      reset();
    };
    $('play').onclick = play;
    $('back').onclick = () => step(-1);
    $('next').onclick = () => step(1);
    $('restart').onclick = reset;
    $('scrub').oninput = () => {
      pause();
      const t = +$('scrub').value;
      if (walk) walk.seek(t);
      sample(t);
    };
    $('theme').onclick = () => {
      const root = document.documentElement;
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      text('theme', root.dataset.theme === 'dark' ? '浅色' : '深色');
      redraw();
    };
    $('out').onclick = () => zoom(1 / 1.4);
    $('in').onclick = () => zoom(1.4);
    $('fit').onclick = () => {
      fit();
      if (!plane()) zoom(1);
    };
    $('content').onchange = (e) => {
      const el = e.target;
      if (!el.dataset.layer) return;
      const set = el.dataset.layer === 'layer' ? hidden : stops;
      if (el.checked) set.delete(el.value);
      else set.add(el.value);
      chosen = '';
      redraw();
    };
    document.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      const { tab: next, do: cmd, key } = b.dataset;
      if (next) chooseTab(next);
      if (cmd === 'clear') node('');
      if (cmd === 'node') node(key);
      if (cmd === 'locate' || cmd === 'go') {
        if (opt.views.includes('plane')) $('view').value = 'plane';
        if (cmd === 'go') setScene(key);
        else setScene(sc.level.id, d.objects.find((r) => r.id === key).floorId);
      }
      if (cmd === 'pick' || cmd === 'locate') {
        const o = now.get(key) || sc.map.get(key);
        if (o && L.placed(o)) {
          pose.x = o.x;
          pose.y = o.y;
        }
        node(key);
      }
      if (['answer', 'interact', 'passage', 'portal', 'wait'].includes(cmd))
        perform({ type: cmd, id: key, value: key, mode: 'free', seconds: 1 });
      if (cmd) redraw();
    });
    const localPoint = (e) => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    canvas.onpointerdown = (e) => {
      if (!c) return;
      canvas.setPointerCapture(e.pointerId);
      const p = localPoint(e);
      fingers.set(e.pointerId, p);
      drag = { p, pose: { ...pose }, id: e.pointerId, moved: false };
      if (fingers.size === 2) {
        pinch = L.dist(...fingers.values());
        drag = null;
      }
    };
    canvas.onpointermove = (e) => {
      if (!c) return;
      const p = localPoint(e);
      if (show.coords)
        text(
          'coords',
          c
            .world(p)
            .map((n) => fmt(n, 1))
            .join(', ') +
            ' ' +
            sc.level.unit
        );
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, p);
      if (fingers.size === 2) {
        const [a, b] = fingers.values(),
          dist = L.dist(a, b);
        if (pinch && dist) zoom(dist / pinch, L.pointAt(a, b, 0.5));
        pinch = dist;
      } else if (drag?.id === e.pointerId) {
        const delta = L.sub(p, drag.p);
        if (L.dist(p, drag.p) > 4) drag.moved = true;
        if (drag.moved) {
          pose.x = drag.pose.x - delta[0] / pose.z;
          pose.y = drag.pose.y - delta[1] / pose.z;
          redraw();
        }
      }
    };
    canvas.onpointerup = (e) => {
      if (drag?.id === e.pointerId && !drag.moved) pick(c.world(localPoint(e)));
      fingers.delete(e.pointerId);
      pinch = drag = null;
    };
    canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
      fingers.delete(e.pointerId);
      pinch = drag = null;
    };
    canvas.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        zoom(Math.exp(-ev.deltaY * 0.0015), localPoint(ev));
      },
      { passive: false }
    );
    new ResizeObserver(() => {
      if (sc && plane()) fit();
    }).observe(canvas);
    $('legend').textContent = [
      '圆点 · 玩家',
      show.routes ? '虚线 · 路线' : '',
      show.ranges ? '色块 · 有效范围' : ''
    ]
      .filter(Boolean)
      .join('     ');
    if (matchMedia('(prefers-color-scheme: dark)').matches) $('theme').click();
    setScene(opt.levelId);
    chooseTab('info');
  }
  window.LD.readOnlyViewer = readOnlyViewer;
})();
