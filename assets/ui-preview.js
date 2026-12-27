'use strict';
(() => {
  const U = window.UID,
    { esc, field, choice, number, $ } = K;
  const { B, part, selector, names, find, decide, named, line, grid, checkBox } = U;
  const note = (v) => '<p class="ui-note">' + esc(v) + '</p>';
  const value = (label, v) =>
    '<div class="ui-reading"><span>' + esc(label) + '</span><b>' + esc(v) + '</b></div>';
  Object.assign(U, { uiNote: note, readingRow: value });
  U.editors.push((E) => {
    const { s, host, draw, row, commit } = E;
    const preview = () => (s.preview ??= {});
    const current = () => find(E.c.design.uiDisplays, row()?.a.displayId);
    const selected = () => row()?.a.display;
    const reset = () => {
      s.runtime = U.runtime();
    };
    function setPreview(id) {
      const saved = find(E.c.design.uiPreviews, id);
      s.previewId = saved?.id || '';
      const next = saved ? U.strip(saved, ['id', 'name']) : {};
      s.preview = structuredClone(next);
      if (s.preview.input) s.input = s.preview.input;
      reset();
      E.dispatch('preview', s.preview);
    }
    const enter = () => {
      setPreview(s.lastPreview || '');
      if (!current()) {
        const r = E.rows.find(({ a }) => a.displayId && !a.hidden);
        if (!s.selected.length && r) s.selected = [r.id];
      }
    };
    const leave = () => {
      s.lastPreview = s.previewId;
      for (const k of ['preview', 'previewId', 'runtime', 'components', 'theme']) delete s[k];
    };
    E.addView('preview', '状态预览', 'eye', 3, { enter, leave, hideTabs: true });
    E.extend(
      'actions-preview',
      () =>
        selector(
          'previewId',
          '预览条件',
          [['', '临时预览'], ...names(E.c.design.uiPreviews)],
          s.previewId || ''
        ) +
        B('resetPreview', 'reset', '', '', '还原本组条件') +
        E.section('previewTools') +
        '<span class="ui-gap"></span>' +
        B('player', 'play', '玩家视角')
    );
    const primary = () => E.rows.filter((r) => r.a.displayId && !r.a.hidden);
    E.extend(
      'left-preview',
      () =>
        part(
          '保存的条件',
          E.c.design.uiPreviews
            .map((v) => B('usePreview', 'eye', v.name, v.id, v.name, s.previewId === v.id))
            .join('') || note('将当前取值另存为条件，便于反复试验。')
        ) +
        part(
          '查看数据',
          primary()
            .map((r) =>
              B('inspectData', U.glyph(r.a), r.a.label || r.a.type, r.id, r.a.label || r.a.type, row() === r)
            )
            .join('') || note('图层还没有显示数据。')
        ) +
        E.section('previewLeft') +
        part(
          '图层',
          E.rows
            .filter((r) => !r.a.hidden && !r.a.displayId)
            .map((r) =>
              B('inspectData', U.glyph(r.a), r.a.label || r.a.type, r.id, r.a.label || r.a.type, row() === r)
            )
            .join('')
        )
    );
    E.extend('right-preview', () => {
      const a = row()?.a,
        p = preview(),
        data = selected();
      const info = E.c.state.economy.ecModels.find((v) => v.id === p.modelId)?.name;
      const flags = (p.flags || []).join('、');
      const header =
        U.heading('预览条件', B('savePreview', 'plus', '另存为')) +
        part(
          '取值',
          value('来源', p.step != null ? (info || '未找到模型') + ' · 第 ' + p.step + ' 步' : '设计值') +
            B('trial', 'rhythm', '选择推演步骤') +
            B('objects', 'cap', '指定当前对象') +
            (flags ? note(flags) : '') +
            B('previewFlags', 'sliders', '状态与事件')
        );
      const list = primary();
      const chooser = list.length
        ? selector(
            'previewNode',
            '查看',
            [...list.map((r) => [r.id, r.a.label || r.a.type])],
            a?.displayId ? row().id : ''
          )
        : '';
      if (!data && a?.map) return header + E.section('previewPanel');
      if (!data)
        return (
          header +
          part(
            '显示数据',
            chooser +
              note(a ? '所选图层还没有显示数据。' : '选择一个仪表或数字图层来调整预览值。') +
              B('view', 'screen', '返回画布', 'canvas')
          ) +
          E.section('previewPanel')
        );
      const edit = Object.entries(data.readings)
        .map(
          ([k, r]) =>
            `<label class="ui-trial-value"><span>${U.channels[k]}</span><input aria-label="${U.channels[k]}" data-temp="${k}" value="${esc(r.value)}"><small>${esc(r.error || r.origin)}</small></label>`
        )
        .join('');
      return (
        header +
        part(
          '临时改值',
          chooser +
            (data.ratio != null
              ? `<label class="ui-trial-value"><span>比例 %</span><input id="ui-percent" data-temp="percent" type="number" min="0" max="100" step="any" value="${U.fmt(data.ratio * 100)}"></label><input class="ui-slider" type="range" min="0" max="100" step="0.1" aria-label="调整剩余比例" id="ui-ratio" value="${data.ratio * 100}">`
              : '') +
            edit +
            B('revertTemp', 'reset', '清除本项改值')
        ) +
        part(
          '当前表现',
          value('显示', data.text) +
            value('状态', a.states?.join('、') || '默认') +
            (a.conflicts?.length
              ? note(
                  '多个状态同时改变' +
                    a.conflicts.map((k) => U.fieldNames[k]).join('、') +
                    '，已按优先级显示。'
                )
              : '') +
            data.errors.map(note).join('') +
            note('临时改值仅用于本次预览。')
        ) +
        E.section('previewPanel')
      );
    });
    const elapsed = () => s.preview?.elapsed || 0;
    function temp(key, v) {
      if (!current()) return;
      const p = preview(),
        overrides = (p.overrides ??= []);
      const id = current().id;
      let target = overrides.find((o) => o.displayId === id);
      if (!target) {
        target = { displayId: id, values: {} };
        overrides.push(target);
      }
      if (key === 'current') delete target.values.percent;
      if (key === 'percent') delete target.values.current;
      if (v === '' || v == null) delete target.values[key];
      else target.values[key] = key === 'percent' ? Math.max(0, Math.min(100, +v)) : v;
      if (!Object.keys(target.values).length) p.overrides = overrides.filter((o) => o !== target);
    }
    E.area.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('[data-temp]')) {
        e.preventDefault();
        e.target.blur();
      }
    });
    E.area.addEventListener('input', (e) => {
      if (e.target.id !== 'ui-ratio') return;
      temp('percent', e.target.value);
      E.adapt();
      E.paint();
      if ($('#ui-percent')) $('#ui-percent').value = e.target.value;
      E.dispatch('tick');
    });
    E.area.addEventListener('change', (e) => {
      const key = e.target.dataset.temp;
      if (key || e.target.id === 'ui-ratio') {
        if (key) temp(key, e.target.value);
        draw();
      }
    });
    const step = (by) => {
      const p = preview();
      p.elapsed = Math.max(0, Math.round((elapsed() + by) * 1000) / 1000);
      draw();
    };
    E.extend(
      'bench-preview',
      () =>
        '<div class="ui-clock">' +
        B('stepTime', 'back', '', '-0.1', '回退 0.1 秒') +
        '<span id="ui-live-clock">' +
        elapsed().toFixed(2) +
        ' 秒</span>' +
        B('stepTime', 'arrow', '', '0.1', '前进 0.1 秒') +
        B('stepTime', 'plus', '1 秒', '1') +
        E.section('clock') +
        '<span class="ui-gap"></span>' +
        B('previewFlags', 'sliders', '状态与事件') +
        '</div>'
    );
    function trial() {
      const Ecn = window.EC,
        { state } = E.c,
        p = preview(),
        models = state.economy.ecModels;
      if (!models.length)
        return decide(
          '选择推演步骤',
          line('工程还没有数值模型。可先在右侧临时改值，或在数值推演中添加模型。'),
          null,
          '知道了'
        );
      const first = p.modelId || models[0].id;
      let run;
      const steps = (id, kind) => {
        try {
          const latest = host.trial(id);
          run = kind === 'trial' ? latest?.run : Ecn.simulate(Ecn.scene(state, id));
          if (!run) return line('没有可读取的本次试算。请改用设计值推演。');
          return (
            choice(
              'step',
              '取值时刻',
              [['', '库存初值'], ...run.events.map((e, i) => [String(i), i + ' · ' + e.name])],
              String(p.step ?? '')
            ) + line('推演步骤只用于取值。临时改值会优先显示。')
          );
        } catch (e) {
          run = null;
          return line(e.message);
        }
      };
      const f = decide(
        '从数值推演取值',
        grid(
          choice('modelId', '模型', names(models), first),
          choice(
            'scenario',
            '来源',
            [
              ['design', '按设计值推演'],
              ['trial', '最近一次试算']
            ],
            p.scenario || 'design'
          )
        ) +
          '<div data-steps>' +
          steps(first, p.scenario) +
          '</div>',
        (d) => {
          if (!run) return '请选用已有推演';
          const event = d.step !== '' ? run.events[+d.step] : null;
          Object.assign(p, { modelId: d.modelId, scenario: d.scenario });
          if (event) Object.assign(p, { step: +d.step, eventId: event.id || '' });
          else {
            delete p.step;
            delete p.eventId;
          }
          reset();
          draw();
        },
        '用于预览'
      );
      f.elements.modelId.onchange = f.elements.scenario.onchange = () =>
        (f.querySelector('[data-steps]').innerHTML = steps(
          f.elements.modelId.value,
          f.elements.scenario.value
        ));
    }
    function objects() {
      const p = preview(),
        list = [['', '未指定'], ...E.c.state.items.map((r) => [r.id, r.title])];
      const fields = ['player', 'equipment'];
      decide(
        '指定当前对象',
        grid(
          ...fields.map((key, i) => choice(key, i ? '当前装备' : '当前玩家', list, p[key]?.capsuleId || ''))
        ) + line('动态来源会按这里指定的对象读取属性或所属库存。'),
        (d) => {
          for (const key of fields) {
            if (d[key]) p[key] = { capsuleId: d[key] };
            else delete p[key];
          }
          reset();
          draw();
        }
      );
    }
    function previewFlags() {
      const p = preview();
      decide(
        '状态与事件',
        '<div class="ui-chips">' +
          U.flags.map((v) => checkBox('flags', v, p.flags?.includes(v), v)).join('') +
          '</div>' +
          grid(field('event', '触发事件', p.event), number('elapsed', '经过秒数', elapsed(), 0)),
        (d, cmd, fd) => {
          Object.assign(p, { flags: fd.getAll('flags'), event: d.event, elapsed: +d.elapsed });
          draw();
        }
      );
    }
    function savePreview() {
      const prev = find(E.c.design.uiPreviews, s.previewId);
      named(
        '保存当前预览条件',
        prev?.name || '新条件',
        (name) => {
          const data = structuredClone(preview());
          E.dispatch('capturePreview', data);
          data.input = s.input;
          commit((c) => {
            s.previewId = U.create(c.design.uiPreviews, name, data).id;
          });
        },
        line('保存来源、临时改值、对象、状态和时刻。重新打开时按对应步骤取值。')
      );
    }
    Object.assign(E.settings, {
      previewId(id) {
        setPreview(id);
        draw();
      },
      previewNode(id) {
        E.show([id]);
      }
    });
    Object.assign(E.actions, {
      usePreview(id) {
        E.settings.previewId(id);
        host.dismiss();
      },
      inspectData(id) {
        E.show([id]);
        host.dismiss();
      },
      trial,
      objects,
      savePreview,
      previewFlags,
      resetPreview() {
        setPreview(s.previewId);
        draw();
      },
      stepTime: (k) => step(+k),
      revertTemp() {
        const p = preview();
        p.overrides = (p.overrides || []).filter((o) => o.displayId !== current().id);
        reset();
        draw();
      }
    });
    Object.assign(E, { temp, setPreview, preview, step });
  });
})();
