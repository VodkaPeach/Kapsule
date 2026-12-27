'use strict';
(() => {
  const B = window.SB,
    { btn, ib, primary, on, field, select, row, note, pairs, literal, parseValue } = B,
    { esc, $ } = K;
  const tabs = { run: '单步推演', log: '决策记录', inputs: '推演参数', checks: '行为检查', refs: '引用位置' };
  function install(e) {
    const { ui, actions: A, changes: C, host, toast } = e,
      root = $('#sb-bottom');
    function initial() {
      const effective = e.instance ? B.effective(e.s, e.instance) : null;
      const options = effective?.machine?.id === ui.machineId ? effective : {};
      const base = B.inputValues(
        e.s,
        ui.planId,
        e.instance || { capsuleId: ui.subject || e.linked[0]?.capsuleId }
      );
      const values = new Map([...(options.values || base.values), ...ui.runValues]);
      return { initialId: options.initialId || e.machine?.initialId, values };
    }
    function restart(show = true) {
      ui.run = null;
      ui.advance = 0;
      if (show) ui.runValues = new Map();
      if (e.machine && initial().initialId) ui.run = B.begin(e.sc, initial());
      suggestEvent();
      if (show) e.render();
    }
    function recent() {
      const r = ui.run;
      if (!r) return;
      const n = e.sc.stateMap.get(r.at);
      if (n && ui.view === 'graph') {
        const [x, y] = e.screen([n.x + 96, n.y + 50]);
        if (x < 80 || y < 70 || x > e.stage.clientWidth - 80 || y > e.stage.clientHeight - 70)
          e.setPose({ ...e.pose(), x: n.x + 96, y: n.y + 50 });
      }
      e.render();
    }
    function suggestEvent() {
      if (ui.run && !ui.run.pending)
        ui.runEvent = ui.run.emitted.length
          ? ''
          : B.childEvents(e.sc, ui.run).find((a) => a.eventId)?.eventId || '';
    }
    function step(cmd) {
      try {
        if (!ui.run) restart(false);
        if (!ui.run) return toast('请选择初始状态');
        ui.run = B.tick(e.sc, ui.run, { ...cmd, values: ui.runValues });
        ui.runValues = new Map();
        ui.advance = 0;
        suggestEvent();
        recent();
      } catch (err) {
        toast(err.message);
      }
    }
    const summary = (r) => {
      const event = r.events.map((key) => e.sc.inputMap.get(key)?.name).join('、');
      return `<div class="sb-record"><button type="button" class="sb-time" data-sb="trace" data-val="${esc(r.at)}">${r.time} s</button>
        <div><strong>${esc((event ? event + ' → ' : '') + (r.path?.join(' › ') || e.sc.stateMap.get(r.at)?.name))}</strong><p>${esc(r.reason)}</p>${r.notes.map((s) => '<small>' + esc(s) + '</small>').join('')}</div></div>`;
    };
    function run() {
      const r = ui.run;
      if (!r) return note('请在图中选择初始状态。') + btn('details', '打开图属性', 'sliders', 'machine');
      const t = B.timers(e.sc, r)[0],
        list = e.sc.inputs.filter((i) => i.kind === 'event');
      const done = e.sc.stateMap.get(r.at)?.final;
      const next = t ? B.seconds(Math.max(0, t.at - r.time)) : 0;
      const events = new Set(
        B.childEvents(e.sc, r)
          .filter((a) => !a.draft && ['event', 'delay'].includes(a.trigger || 'event'))
          .map((a) => a.eventId)
          .filter(Boolean)
      );
      const direct = [...events]
        .slice(0, 4)
        .map((id) => btn('fire', e.sc.inputMap.get(id).name, 'event', id, 'sb-quick-event'))
        .join('');
      const controls = r.pending
        ? row(
            '<strong>' + esc(r.pending.question) + '</strong>',
            primary('answer', '成立', 'check', 'yes'),
            btn('answer', '不成立', 'close', 'no'),
            btn('skip', '取消本步')
          )
        : done
          ? note('已到结束状态。')
          : row(
              select('runEvent', '事件', [['', '只推进时间'], ...pairs(list)], ui.runEvent),
              field('advance', '秒', ui.advance, 'number', '', 'min="0" required'),
              primary('step', '单步', 'play'),
              t ? btn('due', '计时 +' + next + ' 秒', 'clock') : '',
              direct
            );
      const tape = r.log
        .map((a, i) =>
          btn(
            'trace',
            a.time + ' s · ' + e.sc.stateMap.get(a.at)?.name,
            '',
            a.at,
            'sb-plain ' + on(i === r.log.length - 1)
          )
        )
        .join('<span>→</span>');
      return (
        '<div class="sb-run">' +
        controls +
        (r.emitted.length
          ? note('本步还将处理 · ' + r.emitted.map((id) => e.sc.inputMap.get(id).name).join('、'))
          : '') +
        '<div class="sb-tape">' +
        tape +
        '</div>' +
        summary(r.log.at(-1)) +
        '</div>'
      );
    }
    function inputs() {
      const entry = initial();
      const values = new Map([...(ui.run?.values || entry.values), ...ui.runValues]);
      const list = e.sc.inputs.filter((a) => a.kind !== 'event');
      return (
        note('仅影响本次推演，重新开始会恢复设计值。') +
        (list.length
          ? '<div class="sb-grid">' +
            list
              .map((i) =>
                row(
                  literal('runValue', i.name, i, values.get(i.id) ?? i.value, i.id),
                  ib('inputRefs', 'link', '查找引用', i.id)
                )
              )
              .join('') +
            '</div>'
          : btn('newInput', '添加方案参数', 'add', 'number')) +
        btn('bottom', '返回推演', 'play', 'run')
      );
    }
    function refs() {
      const key = ui.refId;
      const list = (e.references = []);
      const allowed = new Set(e.d.behaviorInputs.map((r) => r.id));
      const used = new Set();
      for (const k of B.collections)
        if (B.references[k].capsuleId) for (const r of e.d[k]) if (r.capsuleId) used.add(r.capsuleId);
      const choices = [...e.d.behaviorInputs, ...e.s.items.filter((i) => used.has(i.id))];
      const query = key || ui.subject || choices[0]?.id;
      if (query)
        for (const k of B.collections)
          for (const r of e.d[k]) {
            const match = Object.entries(B.references[k]).some(
              ([field, kind]) => r[field] === query && kind === (allowed.has(query) ? 'behaviorInputs' : 'items')
            );
            if (match || r.values?.some((a) => a.inputId === query)) list.push({ k, r });
          }
      return (
        e.pending() +
        select('refId', '引用对象', [['', '选择对象'], ...pairs(choices)], query || '') +
        (list
          .map(({ k, r }, i) => {
            const p = B.find(e.d.behaviorPlans, e.owners.plan(k, r));
            const label = r.name || r.text || B.find(e.d.states, r.from || r.stateId)?.name || B.labels[k];
            return B.entry('ref', i, (p?.name || '实例') + ' / ' + label, window.LD.icon('pin'), B.labels[k]);
          })
          .join('') || note('没有其他引用。'))
      );
    }
    function locateRef({ k, r }) {
      const p = e.owners.plan(k, r),
        m = e.owners.chart(k, r);
      if (B.configKinds.includes(k)) {
        e.goto(p, '', true);
        return e.openConfig(k, r.id);
      }
      if (k === 'behaviorOverrides') {
        if (!r.objectSource) e.openInstance(r);
        else toast('对应关卡实例待解析');
      } else if (!m) {
        e.goto(p, '', true);
        if (k === 'behaviorInputs') A.input(r.id);
        else A.details('plan');
      } else
        e.locate(
          m,
          r.stateId || r.transitionId || r.id,
          r.transitionId ? 'transitions' : r.stateId ? 'states' : k
        );
    }
    function bottom() {
      root.hidden = !ui.bottom;
      if (root.hidden) return;
      root.style.setProperty('--sb-height', ui.height + 'px');
      if (!e.view && ui.bottom === 'run' && !ui.run) restart(false);
      const tabsMarkup = Object.entries(tabs)
        .map(([id, label]) =>
          btn('bottom', id === 'run' && e.view ? e.view.label : label, '', id, 'sb-plain ' + on(ui.bottom === id))
        )
        .join('');
      const head =
        '<div class="sb-grip" role="separator" tabindex="0" aria-label="调整调试栏高度"></div><div class="sb-bottom-header"><div class="sb-tabs">' +
        tabsMarkup +
        btn('lab', '独立推演', 'clock', '', 'sb-plain') +
        '</div>' +
        (['run', 'log', 'inputs'].includes(ui.bottom)
          ? ib(e.view ? 'resetView' : 'restart', 'reset', '重新开始')
          : '') +
        ib('closeBottom', 'close', '收起调试栏') +
        '</div>';
      const content =
        e.view && ['run', 'log', 'inputs'].includes(ui.bottom)
          ? e.view.debug(ui.bottom)
          : ui.bottom === 'run'
            ? run()
            : ui.bottom === 'log'
              ? ui.run?.log
                  .slice()
                  .reverse()
                  .map((a) => summary(a))
                  .join('') || note('开始推演后可查看每步判断。')
              : ui.bottom === 'inputs'
                ? inputs()
                : ui.bottom === 'checks'
                  ? e.checks()
                  : refs();
      e.replace(root, head + '<div class="sb-scroll sb-pad" data-scroll>' + content + '</div>', ui.bottom);
      const tape = root.querySelector('.sb-tape');
      if (tape) tape.scrollLeft = tape.scrollWidth;
    }
    function setHeight(v) {
      ui.height = Math.max(124, Math.min($('#sb-main').clientHeight - 105, v));
      root.style.setProperty('--sb-height', ui.height + 'px');
      e.remember();
    }
    root.onkeydown = (ev) => {
      if (!ev.target.matches('.sb-grip') || !['ArrowUp', 'ArrowDown'].includes(ev.key)) return;
      ev.preventDefault();
      setHeight(ui.height + (ev.key === 'ArrowUp' ? 20 : -20));
    };
    root.onpointerdown = (ev) => {
      if (!ev.target.matches('.sb-grip')) return;
      const y = ev.clientY,
        h = root.clientHeight;
      ev.target.setPointerCapture(ev.pointerId);
      ev.target.onpointermove = (move) => setHeight(h + y - move.clientY);
      ev.target.onlostpointercapture = () => (ev.target.onpointermove = null);
    };
    Object.assign(A, {
      bottom: (k) => {
        ui.bottom = k === ui.bottom ? '' : k;
        host.dismiss();
        e.render();
      },
      closeBottom: () => {
        ui.bottom = '';
        e.render();
      },
      restart: () => restart(),
      fire: (id) => step({ events: [id], advance: ui.advance }),
      step: () => step({ events: ui.runEvent ? [ui.runEvent] : [], advance: ui.advance }),
      due: () => step({ advance: B.seconds(Math.max(0, B.timers(e.sc, ui.run)[0].at - ui.run.time)) }),
      answer: (v) => {
        ui.run = B.respond(e.sc, ui.run, v === 'yes');
        ui.runValues = new Map();
        ui.advance = 0;
        suggestEvent();
        recent();
      },
      skip: () => {
        delete ui.run.pending;
        e.render();
      },
      trace: (id) => {
        ui.view = 'graph';
        e.select([id]);
        e.fit([id]);
      },
      ref: (i) => locateRef(e.references[i])
    });
    Object.assign(C, {
      advance: (v) => (ui.advance = v),
      runEvent: (v) => (ui.runEvent = v),
      runValue: (v, id) => ui.runValues.set(id, parseValue(e.sc.inputMap.get(id), v)),
      refId: (v) => {
        ui.refId = v;
        e.render();
      }
    });
    e.bottom = bottom;
  }
  B.modules.push(install);
})();
