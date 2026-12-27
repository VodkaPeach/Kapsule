'use strict';
// This function is serialized into a read-only file. It uses only the supplied data and inline modules.
window.SB.readBehavior = function () {
  const $ = (id) => document.getElementById(id);
  const { a, graphs, sections, live } = JSON.parse($('data').textContent),
    d = a.behavior;
  const graph = $('graph'),
    stage = $('stage'),
    B = window.SB;
  const label = (rows, key) => rows.find((r) => r.id === key)?.name || key || '';
  const plan = (id) => label(d.behaviorPlans, id);
  const names = new Map(a.items.map((i) => [i.id, i.title]));
  const write = (target, text, tag = 'p', className = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    target.append(el);
    return el;
  };
  const choose = (el, list, want = el.value) => {
    el.replaceChildren(...list.map(([id, name]) => new Option(name, id)));
    if (list.some(([id]) => id === want)) el.value = want;
    el.disabled = !list.length;
  };
  const button = (id, fn) => $(id).addEventListener('click', fn);
  const display = (id, on) => ($(id).hidden = !on);
  const rows = sections.flatMap((s) => s.rows.map((r) => ({ ...r, category: s.title })));
  const info = $('info');
  let current,
    mode = 'details',
    lastId;
  function showDetails(k, id) {
    lastId = id;
    const subject = d[k]?.find((r) => r.id === id);
    info.replaceChildren();
    const details = rows.filter((row) => row.k === k && row.id === id);
    const title = subject?.name || details[0]?.name || current?.name || a.name;
    write(info, title, 'h2');
    if (k === 'machines') write(info, plan(current.planId) + ' · ' + current.caption, 'p', 'muted');
    if (subject?.capsuleId && names.get(subject.capsuleId))
      write(info, '关联胶囊 · ' + names.get(subject.capsuleId));
    const related = new Set([id]);
    if (k === 'states') for (const t of d.transitions) if (t.from === id || t.to === id) related.add(t.id);
    if (k === 'states' || k === 'transitions')
      for (const step of d.behaviorSteps)
        if (step.stateId === id || step.transitionId === id) related.add(step.id);
    for (const item of rows) {
      const own = item.k === k && item.id === id;
      if (
        !own &&
        !(
          (k === 'machines' && item.machineId === id) ||
          ((k === 'states' || k === 'transitions') &&
            related.has(item.id) &&
            ['behaviorSteps', 'transitions'].includes(item.k))
        )
      )
        continue;
      if (item.k === 'machines' && !own) continue;
      const block = document.createElement('article');
      write(block, own ? item.category : item.name, 'h3');
      if (item.detail) write(block, item.detail);
      info.append(block);
    }
    if (!details.length && subject)
      write(info, subject.description || subject.text || '参见交付说明中的图表与入口。');
    if (subject?.linkId || subject?.targetId) {
      const jump = graphs.find((g) => g.id === (subject.linkId || subject.targetId));
      if (jump) write(info, '查看「' + jump.name + '」', 'button').onclick = () => selectGraph(jump.id);
    }
    if (id) write(info, '标识 · ' + id, 'p', 'muted tiny');
  }
  function chapter(el, section, open = false) {
    const part = document.createElement('details');
    part.open = open;
    write(part, section.title + ' · ' + section.rows.length, 'summary');
    for (const r of section.rows) {
      const block = document.createElement('article');
      write(block, r.name, 'h3');
      if (r.chart || r.plan) write(block, [r.plan, r.chart].filter(Boolean).join(' / '), 'p', 'muted');
      if (r.detail) write(block, r.detail);
      part.append(block);
    }
    el.append(part);
  }
  for (const s of sections) chapter($('docs'), s, s.title === '概述');
  function parameters() {
    $('params').replaceChildren();
    for (const section of sections.filter((s) =>
      [
        '参数与变量',
        '事件与参数',
        '关联胶囊',
        '方案与主体',
        '通道与中断',
        '感知与记忆',
        '关卡依赖',
        '调用与返回'
      ].includes(s.title)
    )) {
      const filtered = section.rows.filter((r) => !r.planId || r.planId === current?.planId);
      if (filtered.length) chapter($('params'), { ...section, rows: filtered }, section.title === '参数与变量');
    }
    if (!$('params').children.length) write($('params'), '这份文件没有随附参数或关联说明。');
  }
  function tab(key) {
    if (key !== 'live') pause();
    if (key !== 'replay') stopRecord();
    mode = key;
    for (const el of document.querySelectorAll('[data-tab]')) {
      const active = el.dataset.tab === key;
      el.setAttribute('aria-pressed', String(active));
      display('panel-' + el.dataset.tab, active);
    }
    $('side').scrollTop = 0;
    highlight();
  }
  let view = { x: 0, y: 0, z: 1 },
    fitScale = 1,
    auto = true;
  function paint() {
    graph.setAttribute('transform', 'translate(' + view.x + ' ' + view.y + ') scale(' + view.z + ')');
    $('zoom').textContent =
      (stage.clientWidth < 600 && view.z !== fitScale ? '全图 · ' : '') +
      Math.round((view.z / fitScale) * 100) +
      '%';
  }
  function fit(initial = false) {
    if (!current) return;
    const b = current.box,
      { width: w, height: h } = stage.getBoundingClientRect();
    fitScale = Math.min(w / b.w, h / b.h) * 0.96;
    if (fitScale <= 0) fitScale = 1;
    view = {
      z: fitScale,
      x: (w - b.w * fitScale) / 2 - b.x * fitScale,
      y: (h - b.h * fitScale) / 2 - b.y * fitScale
    };
    if (initial === true && w < 600 && fitScale < 0.9) {
      const item = graph.querySelector('[data-id].selected rect') || graph.querySelector('[data-id] rect');
      const x = item ? +item.getAttribute('x') + item.getAttribute('width') / 2 : b.x + 100;
      const y = item ? +item.getAttribute('y') + item.getAttribute('height') / 2 : b.y + 60;
      view.z = Math.min(1, Math.max(0.85, w / 400));
      // Start near the entry, keeping the first row legible. The percentage button always fits the whole chart.
      view.x = Math.max(w - (b.x + b.w) * view.z, Math.min(-b.x * view.z, w / 2 - x * view.z));
      view.y =
        b.h * view.z <= h
          ? (h - b.h * view.z) / 2 - b.y * view.z
          : Math.max(h - (b.y + b.h) * view.z, Math.min(-b.y * view.z, h / 2 - y * view.z));
    }
    auto = initial === true ? 'entry' : true;
    paint();
  }
  function zoom(f, x = stage.clientWidth / 2, y = stage.clientHeight / 2) {
    const z = Math.max(fitScale * 0.25, Math.min(Math.max(fitScale * 12, 5), view.z * f));
    view = { z, x: x - ((x - view.x) * z) / view.z, y: y - ((y - view.y) * z) / view.z };
    auto = false;
    paint();
  }
  function selectGraph(id) {
    current = graphs.find((g) => g.id === id) || graphs[0];
    if (!current) {
      write(info, '本次交付仅包含说明。');
      return;
    }
    $('chart').value = current.id;
    $('caption').textContent = plan(current.planId) + ' / ' + current.type;
    $('diagramName').textContent = current.name;
    const svg = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg">' + current.body + '</svg>',
      'image/svg+xml'
    );
    graph.replaceChildren(...Array.from(svg.documentElement.children, (n) => document.importNode(n, true)));
    if (svg.querySelector('parsererror')) $('diagramName').textContent = '无法绘制，请查看交付说明';
    for (const b of $('kinds').children) b.setAttribute('aria-pressed', String(current.kind === b.dataset.kind));
    showDetails('machines', current.id);
    parameters();
    highlight();
    fit(true);
  }
  function selectNode(target) {
    if (!target || !graph.contains(target)) return;
    showDetails(target.dataset.kind, target.dataset.id);
    tab('details');
  }
  const touches = new Map();
  const coordinates = (ev) => {
    const r = stage.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top];
  };
  const gesture = () => {
    const [p, q] = [...touches.values()];
    if (!q) return { x: p[0], y: p[1], dist: 0 };
    return { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, dist: Math.hypot(p[0] - q[0], p[1] - q[1]) };
  };
  let target, pointerStart, moved;
  stage.onpointerdown = (e) => {
    if (e.button !== 0) return;
    const pt = coordinates(e);
    touches.set(e.pointerId, pt);
    stage.setPointerCapture(e.pointerId);
    moved = touches.size > 1;
    pointerStart = pt;
    target = e.target.closest('[data-id]');
  };
  stage.onpointermove = (e) => {
    if (!touches.has(e.pointerId)) return;
    const a = gesture(),
      pt = coordinates(e);
    touches.set(e.pointerId, pt);
    const b = gesture();
    if (Math.hypot(pt[0] - pointerStart[0], pt[1] - pointerStart[1]) > 4) moved = true;
    if (!moved) return;
    view.x += b.x - a.x;
    view.y += b.y - a.y;
    auto = false;
    if (a.dist > 0 && b.dist > 0) zoom(b.dist / a.dist, b.x, b.y);
    else paint();
  };
  stage.onpointerup = (e) => {
    if (touches.delete(e.pointerId) && !moved) selectNode(target);
  };
  stage.onpointercancel = stage.onlostpointercapture = (e) => touches.delete(e.pointerId);
  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(Math.exp(-Math.sign(e.deltaY) * 0.16), ...coordinates(e));
    },
    { passive: false }
  );
  stage.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') selectNode(e.target.closest('[data-id]'));
    else if (e.key === '+' || e.key === '=') zoom(1.2);
    else if (e.key === '-') zoom(0.83);
    else if (e.key === '0') fit();
    else if (e.key.startsWith('Arrow')) {
      view.x += e.key === 'ArrowRight' ? -38 : e.key === 'ArrowLeft' ? 38 : 0;
      view.y += e.key === 'ArrowDown' ? -38 : e.key === 'ArrowUp' ? 38 : 0;
      auto = false;
      paint();
    } else return;
    e.preventDefault();
  };
  button('plus', () => zoom(1.25));
  button('minus', () => zoom(0.8));
  button('zoom', fit);
  new ResizeObserver(() => {
    if (auto) fit(auto === 'entry');
  }).observe(stage);
  choose(
    $('chart'),
    graphs.map((g) => [g.id, plan(g.planId) + ' / ' + g.name])
  );
  $('chart').onchange = () => {
    selectGraph($('chart').value);
    if (mode === 'docs') tab('details');
  };
  for (const kind of ['state', 'tree', 'rules', 'sequence']) {
    const g = graphs.find((g) => g.kind === kind);
    if (!g) continue;
    const b = write($('kinds'), g.type, 'button');
    b.dataset.kind = kind;
    b.onclick = () => selectGraph((graphs.find((r) => r.kind === kind && r.planId === current.planId) || g).id);
  }
  let record,
    recordTimer,
    frame,
    sim,
    running = false,
    clock,
    actorId,
    solutionId;
  function active() {
    const actor = sim?.actor(actorId);
    return { actor, run: actor?.runs.find((r) => r.id === solutionId) };
  }
  function highlight() {
    const ids = new Set(
      mode === 'live'
        ? active().run?.path.map((r) => r.at)
        : mode === 'replay'
          ? [frame?.state, frame?.edge, frame?.node, frame?.row]
          : [lastId]
    );
    for (const g of graph.querySelectorAll('[data-id]')) {
      const selected = ids.has(g.dataset.id),
        changed = selected && !g.classList.contains('selected');
      g.classList.toggle('selected', selected);
      if (changed && auto === 'entry' && mode === 'live' && view.z > fitScale) {
        const box = g.getBBox(),
          w = stage.clientWidth,
          h = stage.clientHeight;
        if (
          box.x * view.z + view.x < 0 ||
          (box.x + box.width) * view.z + view.x > w ||
          box.y * view.z + view.y < 0 ||
          (box.y + box.height) * view.z + view.y > h
        ) {
          view.x = w / 2 - (box.x + box.width / 2) * view.z;
          view.y = h / 2 - (box.y + box.height / 2) * view.z;
          paint();
        }
      }
    }
  }
  function stopRecord() {
    clearInterval(recordTimer);
    recordTimer = null;
    $('playRecord').textContent = '播放';
  }
  function replay() {
    const idx = +$('time').value;
    frame = record?.events[idx];
    $('at').textContent = frame ? frame.time + ' 秒 · ' + (idx + 1) + ' / ' + record.events.length : '没有日志';
    $('log').replaceChildren();
    if (frame) {
      for (const [i, entry] of record.events.entries()) {
        if (i < idx - 3 || i > idx + 4) continue;
        const b = write($('log'), entry.time + ' 秒　' + entry.text, 'button', 'log-line');
        b.setAttribute('aria-pressed', String(i === idx));
        b.onclick = () => {
          stopRecord();
          $('time').value = i;
          replay();
        };
      }
    }
    highlight();
  }
  function openRecord() {
    stopRecord();
    record = a.records.find((r) => r.id === $('record').value);
    $('time').max = Math.max(0, record.events.length - 1);
    $('time').value = 0;
    replay();
  }
  if (a.records.length) {
    choose(
      $('record'),
      a.records.map((r) => [r.id, r.name + ' · ' + r.time + ' 秒'])
    );
    $('record').onchange = openRecord;
    $('time').oninput = () => {
      stopRecord();
      replay();
    };
    button('playRecord', () => {
      if (recordTimer) return stopRecord();
      if (+$('time').value >= +$('time').max) $('time').value = 0;
      $('playRecord').textContent = '暂停';
      replay();
      recordTimer = setInterval(() => {
        if (+$('time').value >= +$('time').max) return stopRecord();
        $('time').stepUp();
        replay();
      }, 550);
    });
    openRecord();
  }

  function pause() {
    if (!live) return;
    running = false;
    clearInterval(clock);
    $('play').textContent = '播放';
  }
  function notify(error) {
    pause();
    $('notice').textContent = error?.message || String(error);
  }
  function act(fn) {
    try {
      $('notice').textContent = '';
      fn();
      render();
    } catch (err) {
      notify(err);
    }
  }
  function setInput() {
    const id = $('parameter').value,
      r = active().run,
      v = r?.values.get(id);
    $('value').value = B.valueText(v);
    const i = sim.map.behaviorInputs.get(id);
    $('value').placeholder = i ? B.valueKinds[i.kind] : '';
  }
  function eventFields() {
    const values = $('arguments');
    values.replaceChildren();
    for (const f of d.behaviorEventFields.filter((r) => r.eventId === $('event').value)) {
      const label = write(values, f.name + (f.required ? '（必填）' : ''), 'label');
      const field = write(label, '', 'input');
      field.dataset.field = f.id;
      field.value = B.valueText(f.value);
      field.placeholder = f.kind === 'point' ? '例如 4, 6' : B.valueKinds[f.kind] || '';
    }
  }
  function setPlan() {
    solutionId = $('solution').value;
    const set = (id, gate) => {
      const list = d.behaviorInputs.filter((i) => i.planId === solutionId && gate.includes(i.id));
      choose(
        $(id),
        list.map((i) => [i.id, i.name])
      );
      display(id + 'Box', !!list.length);
    };
    set('event', a.simulation.events);
    set('parameter', a.simulation.parameters);
    eventFields();
    setInput();
    const id = active().run?.main;
    const next = graphs.find((g) => g.id === id) || graphs.find((g) => g.planId === solutionId);
    if (next) selectGraph(next.id);
    render();
  }
  function setActor() {
    actorId = $('actor').value;
    choose(
      $('solution'),
      (sim.actor(actorId)?.runs || []).map((r) => [r.id, plan(r.id)])
    );
    setPlan();
  }
  function render() {
    if (!sim) return;
    const { q } = sim,
      { run } = active();
    const names = run?.path.map((row) => label(d.states, row.at)).filter(Boolean) || [];
    $('state').textContent = !run
      ? '未配置行为'
      : !run.enabled
        ? '已停用'
        : !run.active
          ? run.blocked || '等待通道'
          : names.join(' → ') || '等待决策';
    $('clock').textContent = B.seconds(q.time) + ' 秒 · 第 ' + q.op + ' 步 · 种子 ' + q.seed;
    $('vars').replaceChildren();
    for (const [id, v] of run?.values || []) {
      const row = write($('vars'), '', 'div', 'value');
      write(row, label(d.behaviorInputs, id), 'span');
      write(row, B.fmt(v), 'b');
    }
    const log = $('decisions');
    log.replaceChildren();
    let count = 0;
    for (let i = sim.log.length - 1; i >= 0 && count < 24; i--) {
      const row = sim.log[i];
      if ((row.actor && row.actor !== actorId) || (row.plan && row.plan !== solutionId)) continue;
      write(log, row.time + ' 秒　' + row.text, 'p', 'entry');
      count++;
    }
    if (!count) write(log, '尚未产生决策。', 'p', 'muted');
    display('question', !!q.pending);
    if (q.pending) {
      $('ask').textContent = q.pending.question;
      $('yes').textContent = q.pending.kind === 'step' ? '成功' : '成立';
      $('no').textContent = q.pending.kind === 'step' ? '失败' : '不成立';
    }
    if (q.stop || q.pending) pause();
    for (const id of ['play', 'step', 'apply', 'inject']) $(id).disabled = !!(q.stop || q.pending);
    if (q.stop) $('notice').textContent = q.stop.reason;
    highlight();
  }
  function start() {
    pause();
    const id = $('scene').value;
    if (!a.simulation.scenes.includes(id)) return notify('没有允许启动的场景。');
    act(() => {
      sim = new B.Simulation(
        { behavior: d, items: a.items, groups: a.groups, levelDesign: { objects: [] } },
        id,
        { history: 0 }
      );
      const actors = [...sim.q.actors].sort(
        (x, y) => Number(!!sim.run(y, sim.scene.planId)) - Number(!!sim.run(x, sim.scene.planId))
      );
      choose(
        $('actor'),
        actors.map((o) => [o.id, o.name]),
        actors[0]?.id
      );
      setActor();
    });
  }
  function send(event) {
    pause();
    act(() => {
      const id = $(event ? 'event' : 'parameter').value;
      const allowed = event ? a.simulation.events : a.simulation.parameters;
      const i = d.behaviorInputs.find((r) => r.id === id && r.planId === solutionId);
      if (!actorId || !i || !allowed.includes(id)) throw Error('当前对象没有开放这项输入。');
      const row = { kind: event ? 'event' : 'value', receiverId: actorId, solutionId, name: i.name, time: 0 };
      if (event) {
        row.eventId = id;
        const args = [];
        for (const el of $('arguments').querySelectorAll('[data-field]')) {
          const f = d.behaviorEventFields.find((r) => r.id === el.dataset.field && r.eventId === id);
          if (!f || (!el.value && !f.required)) continue;
          args.push([f.name, B.parseData(f, el.value)]);
        }
        row.payload = Object.fromEntries(args);
      } else {
        if (!B.adjustable(i)) throw Error('该值只读');
        row.inputId = id;
        row.value = B.parseData(i, $('value').value);
      }
      sim.inject(row);
      sim.advance(0);
    });
  }
  let testing = false;
  async function cases() {
    const out = $('results');
    if (testing) {
      $('tests').disabled = true;
      testing = false;
      return;
    }
    pause();
    testing = true;
    $('tests').textContent = '停止验证';
    out.replaceChildren();
    try {
      for (const id of a.simulation.cases) {
        if (!testing) return;
        const task = new B.CaseRun(
          { behavior: d, items: a.items, groups: a.groups, levelDesign: { objects: [] } },
          id
        );
        let report;
        while (!(report = task.run(450))) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          if (!testing) return;
        }
        const item = write(out, '', 'article');
        item.dataset.status = report.status;
        write(item, report.name + ' · ' + B.verdicts[report.status], 'h3');
        if (report.first || report.stopped) write(item, report.first?.reason || report.stopped);
        item.dataset.caseId = id;
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    } catch (e) {
      notify(e);
    } finally {
      testing = false;
      $('tests').disabled = false;
      $('tests').textContent = '运行随附用例';
    }
  }
  if (live) {
    choose(
      $('scene'),
      d.behaviorScenes.filter((s) => a.simulation.scenes.includes(s.id)).map((s) => [s.id, s.name])
    );
    $('scene').onchange = start;
    $('actor').onchange = setActor;
    $('solution').onchange = setPlan;
    $('event').onchange = eventFields;
    $('parameter').onchange = setInput;
    button('inject', () => send(true));
    button('apply', () => send(false));
    button('step', () => {
      pause();
      act(() => sim.step($('unit').value, 1));
    });
    button('restart', start);
    button('play', () => {
      if (running) return pause();
      running = true;
      $('play').textContent = '暂停';
      clock = setInterval(() => act(() => sim.advance(0.1)), 100);
    });
    for (const id of ['yes', 'no'])
      button(id, () =>
        act(() => {
          const yes = id === 'yes';
          sim.answer(sim.q.pending.kind === 'step' ? (yes ? 'success' : 'failure') : yes);
          sim.advance(0);
        })
      );
    display('testBox', a.simulation.cases.length > 0);
    button('tests', cases);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pause();
    });
    start();
  }
  for (const el of document.querySelectorAll('[data-tab]')) el.onclick = () => tab(el.dataset.tab);
  selectGraph(current?.id || graphs[0]?.id);
  tab(live ? 'live' : 'details');
  document.documentElement.dataset.ready = 'true';
};
