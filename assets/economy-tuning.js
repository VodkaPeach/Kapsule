'use strict';
(() => {
  const E = window.EC,
    { esc, options } = K,
    {
      button,
      select,
      toolrow,
      line,
      field,
      choose,
      raw,
      optional,
      number,
      check,
      duo,
      note,
      details,
      submit,
      pairs,
      blank,
      uid,
      fmt,
      qty,
      signed,
      parts,
      empty
    } = E.labUI;
  const title = (sc, r) => E.display(sc.m, 'ecPins', r);
  const entryKey = (r) => (r.bindingId ? 'attr:' + r.bindingId : 'def:' + r.definitionId);
  const estimate = (sc, r) => {
    try {
      return E.context(sc).resolve(entryKey(r)).value;
    } catch {
      return undefined;
    }
  };
  const amount = (r) => r?.formula ?? r?.itemId ?? r?.value;
  const display = (r) => r.beforeFormula ?? r.beforeItemId ?? r.beforeValue;
  parts.push((L) => {
    const {
      v,
      id,
      current,
      data,
      context,
      open,
      host,
      commit,
      content,
      views,
      forms,
      panels,
      hooks,
      fields,
      actions,
      state,
      center,
      guard
    } = L;
    const cache = new Map(),
      timers = new Map(),
      stale = new Set();
    let comparison = '';
    const pins = (key) => v.d.ecPins.filter((a) => a.planId === key);
    const plan = () => current('ecPlans');
    const valueText = (sc, p, n) => qty(n, sc.entry(entryKey(p)).unit);
    function designer(key) {
      return context(v.modelId, key).sc;
    }
    const attempts = (s) => (s.model ? E.simulate(s) : null);
    function result(key, scene, run, waiting) {
      const base = v.run?.last,
        unit = v.run?.unit;
      const metrics = run
        ? '<div class="ec-outcome">' +
          ['net', 'income', 'expense', 'wallet']
            .map((k, i) => {
              const value = run.last[k],
                before = base?.[k],
                delta = Number.isFinite(value) && Number.isFinite(before) ? value - before : undefined;
              return (
                '<div><span>' +
                ['净收益', '收入', '支出', '钱包余额'][i] +
                '</span><strong>' +
                esc(qty(value, unit)) +
                '</strong><small>' +
                esc(delta === undefined ? '' : delta === 0 ? '与基础相同' : '较基础 ' + signed(delta)) +
                '</small></div>'
              );
            })
            .join('') +
          '</div>'
        : '';
      const issues =
        run?.issues
          .slice(0, 3)
          .map((a) => '<p class="ec-warn">' + esc(a.name + ' · ' + a.reason) + '</p>')
          .join('') || '';
      const formulas = scene.d.ecDefinitions
        .filter((a) => a.role === 'result' || a.formula !== undefined)
        .slice(0, 50);
      const ctx = E.context(
        scene,
        run && !waiting ? run.balances : undefined,
        run && !waiting ? run.variables : undefined
      );
      const resultRows = formulas
        .map((def) => {
          let text;
          try {
            text = qty(ctx.resolve('def:' + def.id).value, E.unitName(def), def.digits);
          } catch (e) {
            text = '未验证 · ' + e.message;
          }
          return '<div class="ec-change"><span>' + esc(def.name) + '</span><b>' + esc(text) + '</b></div>';
        })
        .join('');
      const label = waiting
        ? '输入已更改，单局结果待重跑'
        : run
          ? scene.model.name + ' · 单局试算'
          : '未选择经济模型';
      return (
        '<div class="ec-trial" aria-live="polite">' +
        line(
          '<b>' +
            esc(label) +
            '</b><span class="ec-fill"></span>' +
            (run || scene.model ? button('rerun', '重跑单局', key) : '')
        ) +
        (waiting ? '' : metrics + issues) +
        (resultRows ? details(waiting ? '计算结果 · 初值' : '计算结果', resultRows, !L.narrow()) : '') +
        '</div>'
      );
    }
    function runHtml(key, side = false) {
      const sc = designer(key),
        p = data('ecPlans', key);
      const manual = p.rerun === 'manual',
        defer = p.rerun === 'idle';
      const staleNow = stale.has(key) || cache.get(key)?.data !== v.d;
      if (staleNow && !manual && !defer) cache.set(key, { data: v.d, run: attempts(sc) });
      if (staleNow && defer && !side) {
        clearTimeout(timers.get(key));
        timers.set(
          key,
          setTimeout(() => {
            if (v.view === 'ecPlans' && id() === key) rerun(key);
          }, 320)
        );
      }
      return result(key, sc, cache.get(key)?.run, staleNow && (manual || defer));
    }
    function rerun(key) {
      const sc = designer(key),
        run = attempts(sc);
      cache.set(key, { data: v.d, run });
      stale.delete(key);
      clearTimeout(timers.get(key));
      const box = content.querySelector('[data-position="0"] [data-results]');
      if (box && v.view === 'ecPlans' && id() === key) box.innerHTML = result(key, sc, run, false);
    }
    function pinRow(p, sc) {
      const a = sc.entry(entryKey(p)),
        def = a.def,
        value = estimate(sc, p),
        original = estimate(v.sc, p),
        low = p.lower ?? (typeof def.min === 'number' ? def.min : Math.min(0, value ?? 0)),
        high = p.upper ?? (typeof def.max === 'number' ? def.max : Math.max(1, (value ?? 0) * 2, low + 1)),
        step = p.step ?? def.step ?? (def.type === 'integer' ? 1 : 0.01);
      const attrs =
        ' data-pin="' + esc(p.id) + '" aria-label="' + esc(a.name) + '"' + (p.locked ? ' disabled' : '');
      const bounds = ' min="' + low + '" max="' + high + '" step="' + step + '"';
      let control = '';
      if (E.numericTypes.has(def.type || 'number'))
        control =
          '<input type="range" data-lab-field="tune"' +
          attrs +
          bounds +
          ' value="' +
          esc(value ?? low) +
          '">' +
          '<div class="ec-adjust">' +
          button('less', '−', p.id, '', p.locked ? 'disabled' : '') +
          '<input type="number" data-lab-field="tune"' +
          attrs +
          bounds +
          ' value="' +
          esc(value ?? '') +
          '">' +
          button('more', '＋', p.id, '', p.locked ? 'disabled' : '') +
          '</div>';
      else if (def.type === 'boolean')
        control =
          '<label class="ec-check"><input type="checkbox" data-lab-field="tune"' +
          attrs +
          (value ? ' checked' : '') +
          '>启用</label>';
      else if (def.type === 'enum' || def.type === 'capsule')
        control =
          '<select data-lab-field="tune"' +
          attrs +
          '>' +
          options(def.type === 'capsule' ? pairs(v.s.items, 'title') : def.options || [], value) +
          '</select>';
      else control = '<input data-lab-field="tune"' + attrs + ' value="' + esc(E.stored(value ?? '')) + '">';
      const hint =
        def.suggestMin !== undefined || def.suggestMax !== undefined
          ? '<small class="' +
            (value < def.suggestMin || value > def.suggestMax ? 'ec-warn' : '') +
            '">建议 ' +
            esc((def.suggestMin ?? '不限') + ' ～ ' + (def.suggestMax ?? '不限') + ' ' + a.unit) +
            '</small>'
          : '';
      return (
        '<div class="ec-pin" data-pin-row="' +
        esc(p.id) +
        '"><div class="ec-pin-heading">' +
        button('pin', a.name, p.id, 'ec-link') +
        '<small>基础 ' +
        esc(valueText(v.sc, p, original)) +
        '　' +
        (p.locked ? '已锁定' : p.linkId ? '联动 ' + esc(data('ecDefinitions', p.linkId).name) : '') +
        '</small><span class="ec-fill"></span>' +
        button('lock-pin', p.locked ? '解锁' : '锁定', p.id, 'ec-link') +
        '</div><div class="ec-pin-control">' +
        control +
        '</div>' +
        hint +
        '</div>'
      );
    }
    function diffText(a, value) {
      const target = a.r.definitionId || a.r.bindingId ? v.sc.entries.get(entryKey(a.r)) : null;
      const unit = target?.unit || '';
      return typeof value === 'number' ? qty(value, unit) : v.sc.readable(fmt(value));
    }
    function difference(key) {
      const changes = E.planDiff(v.s, key);
      if (!changes.length) return note('方案当前沿用基础设计。调参只会写入这份方案。');
      return (
        '<div class="ec-plan-diff">' +
        changes
          .map(
            (a) =>
              '<div class="ec-before">' +
              button('edit-adjust', a.name, a.r.id, 'ec-link') +
              '<p>' +
              esc(diffText(a, display(a.current))) +
              ' → ' +
              esc(diffText(a, amount(a.r))) +
              '</p>' +
              (a.conflict
                ? '<p class="ec-warn">原基准 ' + esc(fmt(display(a.previous))) + '，基础设计已更改。</p>'
                : '') +
              line(
                button('restore-plan', '恢复继承', a.r.id, 'ec-link') +
                  (a.conflict ? button('rebase', '核对新基准', a.r.id, 'ec-link') : '')
              ) +
              '</div>'
          )
          .join('') +
        '</div>'
      );
    }
    function compare(key) {
      const base = designer(key),
        other = comparison && data('ecPlans', comparison) ? designer(comparison) : v.sc;
      const a = attempts(base),
        b = attempts(other);
      const rows = [];
      function row(label, x, y, unit = '') {
        const delta = Number.isFinite(x) && Number.isFinite(y) ? signed(x - y) : '';
        return (
          '<tr><th>' +
          esc(label) +
          '</th><td>' +
          esc(qty(y, unit)) +
          '</td><td>' +
          esc(qty(x, unit)) +
          '</td><td>' +
          esc(delta) +
          '</td></tr>'
        );
      }
      if (a && b) {
        rows.push(row('净收益', a.last.net, b.last.net, a.unit));
        for (const stock of base.stocks)
          rows.push(
            row(stock.name, a.balances.get(stock.id), b.balances.get(stock.id), base.stockUnit(stock))
          );
      }
      const read = (sc) => E.inspect(sc);
      const av = read(base),
        bv = read(other);
      for (const [k, r] of av) {
        const old = bv.get(k);
        if (r.value !== old?.value || r.error !== old?.error)
          rows.push(row(base.entry(k).name, r.value ?? r.error, old.value ?? old.error, r.unit));
      }
      for (const k of ['ecDefinitions', 'ecColumns', 'ecCurves', 'ecPoints', 'ecCells']) {
        for (const cur of base.d[k]) {
          const prev = other.m[k].get(cur.id);
          if (!prev) continue;
          for (const field of ['formula', 'amount', 'at', ...(k === 'ecCells' ? ['value'] : [])])
            if (cur[field] !== prev[field])
              rows.push(
                row(E.display(base.m, k, cur), base.readable(cur[field]), other.readable(prev[field]))
              );
        }
      }
      return (
        '<div class="ec-compare"><table class="ec-sheet"><thead><tr><th>对照项</th><th>' +
        esc(other.plan?.name || '基础设计') +
        '</th><th>' +
        esc(base.plan.name) +
        '</th><th>差值</th></tr></thead><tbody>' +
        rows.join('') +
        '</tbody></table></div>'
      );
    }
    let comparing = false;
    views.ecPlans = (key, side = false) => {
      if (!key)
        return empty(
          '先建一份数值方案',
          '选择想调整的参数。每份方案单独记录改动，应用前可核对基础设计。',
          button('new', '新建方案', 'ecPlans', 'ec-primary')
        );
      if (side) return '<div class="ec-tuning">' + runHtml(key, true) + difference(key) + '</div>';
      const sc = designer(key),
        grouped = new Map();
      for (const p of pins(key)) {
        const group = p.group || '参数';
        if (!grouped.has(group)) grouped.set(group, []);
        grouped.get(group).push(p);
      }
      const header = toolrow(
        select('plan', '数值方案', pairs(v.d.ecPlans), key) +
          button('new-pin', '固定参数') +
          button('new-adjust', '添加调整') +
          button('compare-plans', comparing ? '返回调参' : '对照方案') +
          button('adopt', '应用到设计') +
          button('copy', '复制', 'ecPlans') +
          button('settings', '方案设置', 'ecPlans') +
          button('inspect', '差异', '', 'ec-mobile')
      );
      if (comparing)
        return (
          header +
          toolrow(
            '对照' +
              select(
                'comparison',
                '对照对象',
                blank(pairs(v.d.ecPlans.filter((a) => a.id !== key)), '基础设计'),
                comparison
              )
          ) +
          compare(key)
        );
      return (
        header +
        '<div class="ec-tuning" data-keep="tune-' +
        esc(key) +
        '"><section data-results>' +
        runHtml(key) +
        '</section>' +
        (!grouped.size ? line(button('new-pin', '固定第一个参数', '', 'ec-primary')) : '') +
        [...grouped]
          .map(
            ([name, list]) =>
              '<section><h3>' + esc(name) + '</h3>' + list.map((a) => pinRow(a, sc)).join('') + '</section>'
          )
          .join('') +
        '</div>'
      );
    };
    panels.ecPlans = (p) => {
      if (!p.name)
        return {
          title: '相对基础设计',
          html: plan()
            ? difference(id()) +
              line(button('adopt', '选择应用项') + button('settings', '方案设置', 'ecPlans'))
            : note('从工程的共享定义开始，修改只保存在数值方案里。')
        };
      const a = data('ecPlans', p.key) || {};
      return {
        title: p.fresh ? '新建数值方案' : '方案设置',
        html:
          submit(
            'plan',
            field('name', '名称', a.name, 'autofocus required') +
              field('description', '说明', a.description) +
              choose('rerun', '单局推演', E.planModes, a.rerun || 'auto'),
            p.fresh ? '创建方案' : '保存修改'
          ) +
          (a.id
            ? line(
                button('copy', '创建副本', 'ecPlans') +
                  button('remove', '删除方案', a.id, 'ec-danger', 'data-k="ecPlans"')
              )
            : '')
      };
    };
    forms.plan = (f) => {
      const p = state.panel,
        r = {
          id: p.key || uid(),
          name: raw(f, 'name'),
          description: raw(f, 'description'),
          rerun: f.get('rerun')
        };
      commit((s, d) => {
        if (p.fresh) d.ecPlans.push(r);
        else
          Object.assign(
            d.ecPlans.find((a) => a.id === p.key),
            r
          );
        state.ids.ecPlans = r.id;
        v.view = 'ecPlans';
      }, '已保存数值方案');
    };
    panels.pin = (p) => {
      const r = data('ecPins', p.key) || {};
      const choices = [...v.sc.entries]
        .filter(([, a]) => a.k !== 'ecStocks')
        .map(([key, a]) => [key, a.name]);
      const linked = pins(id())
        .filter((a) => a.definitionId && a.id !== r.id)
        .map((a) => [a.definitionId, title(v.sc, a)]);
      return {
        title: r.id ? '调参项设置' : '固定参数',
        html:
          submit(
            'pin',
            choose('target', '参数或属性', choices, r.id ? entryKey(r) : '') +
              field('group', '分组', r.group) +
              duo(number('lower', '滑块下限', r.lower), number('upper', '滑块上限', r.upper)) +
              number('step', '调整步长', r.step, 'min="0"') +
              check('locked', '锁定数值', r.locked) +
              choose('linkId', '同时调整', blank(linked, '不联动'), r.linkId) +
              number('ratio', '联动参数取本项的倍数', r.ratio ?? 1),
            '固定参数'
          ) + (r.id ? button('remove', '取消固定', r.id, 'ec-danger', 'data-k="ecPins"') : '')
      };
    };
    forms.pin = (f) => {
      const k = state.panel.key,
        key = f.get('target');
      E.check(key, '请选择参数或属性');
      const r = {
        id: k || uid(),
        planId: id(),
        [key.startsWith('def:') ? 'definitionId' : 'bindingId']: v.sc.entry(key).row.id,
        locked: f.has('locked')
      };
      optional(r, f, 'group linkId');
      optional(r, f, 'lower upper step ratio', true);
      commit((s, d) => {
        if (!k) d.ecPins.push(r);
        else d.ecPins[d.ecPins.findIndex((a) => a.id === k)] = r;
      }, '已固定调参项');
    };
    const fieldNames = {
      value: '数值',
      formula: '公式',
      amount: '输出',
      at: '输入',
      inX: '左柄 X',
      inY: '左柄 Y',
      outX: '右柄 X',
      outY: '右柄 Y',
      lower: '下限',
      upper: '上限',
      fallback: '默认值',
      initial: '推演初值',
      capacity: '容量',
      minimum: '持有下限',
      price: '估价'
    };
    panels.adjust = (p) => {
      const r = data('ecAdjustments', p.key),
        k = p.kind || (r ? E.targetKey(r) : 'definitionId'),
        target = E.targets[k];
      const rows = v.d[target].slice(0, 5000).map((row) => [row.id, E.display(v.sc.m, target, row)]);
      return {
        title: '调整数值来源',
        html:
          select(
            'adjust-kind',
            '来源类型',
            Object.entries(E.targets).map(([k, kind]) => [k, E.labels[kind]]),
            k
          ) +
          submit(
            'adjust',
            choose('subject', '调整对象', rows, r?.[k]) +
              choose(
                'field',
                '调整内容',
                E.targetFields[k].map((a) => [a, fieldNames[a]]),
                r?.field
              ) +
              field('value', '新值或公式', v.sc.readable(amount(r) ?? ''), 'required') +
              note('只写入当前方案。公式可用 [数值名称] 引用。'),
            '保存调整'
          )
      };
    };
    fields['adjust-kind'] = (el) => {
      state.panel.kind = el.value;
      L.showInspector();
    };
    forms.adjust = (f) => {
      const p = state.panel,
        old = data('ecAdjustments', p.key),
        k = p.kind || (old ? E.targetKey(old) : 'definitionId'),
        target = f.get('subject'),
        field = f.get('field'),
        rawValue = raw(f, 'value');
      E.check(target && field, '请选择调整对象');
      const patch = { [k]: target, field };
      if (field === 'formula' || (k === 'stockId' && !E.numericLiteral.test(rawValue)))
        patch.formula = v.sc.bind(rawValue);
      else if (field === 'value') {
        const def =
          k === 'cellId'
            ? E.definition(v.sc.m, data('ecColumns', data('ecCells', target).columnId))
            : v.sc.entry((k === 'bindingId' ? 'attr:' : 'def:') + target).def;
        Object.assign(patch, E.parseInput(v.sc, context(), def, rawValue));
      } else patch.value = Number(rawValue);
      commit((s, d) => {
        if (old && E.identifier(old) !== E.identifier(patch))
          d.ecAdjustments = d.ecAdjustments.filter((a) => a.id !== old.id);
        E.adjust(s, id(), patch);
      }, '已保存方案调整');
    };
    panels.adopt = () => {
      const rows = E.planDiff(v.s, id()),
        m = v.sc.m;
      return {
        title: '应用到基础设计',
        html: rows.length
          ? submit(
              'adopt',
              rows
                .map(
                  ({ r, name, conflict, users, current }) =>
                    '<div class="ec-before">' +
                    (conflict
                      ? '<p class="ec-warn">' + esc(name) + ' 的基础值已变化，请先核对。</p>'
                      : check('change', name, true, r.id)) +
                    '<p>' +
                    esc(v.sc.readable(fmt(display(current)))) +
                    ' → ' +
                    esc(v.sc.readable(fmt(amount(r)))) +
                    '</p>' +
                    details(
                      '影响 ' + users.length + ' 处',
                      users
                        .slice(0, 40)
                        .map(([kind, row]) => note(E.labels[kind] + ' · ' + E.display(m, kind, row)))
                        .join('')
                    ) +
                    '</div>'
                )
                .join('') +
                note('选中的修改会写入共享来源并从本方案移除。其他方案的覆盖保持不变，可整批撤销。'),
              '应用所选项'
            )
          : note('没有可以应用的调整。')
      };
    };
    forms.adopt = (f) => {
      const selected = new Set(f.getAll('change'));
      E.check(selected.size, '请勾选要应用的调整项');
      commit((s) => E.applyPlan(s, id(), selected), '已应用 ' + selected.size + ' 项调整', { level: true });
    };
    function persist(pin, value) {
      const key = pin.planId;
      clearTimeout(timers.get(key));
      const focus = document.activeElement?.type;
      commit((s) => E.tune(s, pin, value), '已更新试算方案', { silent: true });
      const next = [...content.querySelectorAll('[data-pin]')].find(
        (el) => el.dataset.pin === pin.id && el.type === focus
      );
      next?.focus({ preventScroll: true });
    }
    fields.tune = (el, e) => {
      const pin = data('ecPins', el.dataset.pin),
        value = el.type === 'checkbox' ? el.checked : el.value;
      if (e.type === 'change') {
        persist(pin, value);
        return;
      }
      const key = pin.planId,
        mode = plan().rerun;
      const temp = { ...v.s, economy: { ...v.d, ecAdjustments: structuredClone(v.d.ecAdjustments) } };
      const box = content.querySelector('[data-results]');
      try {
        E.tune(temp, pin, value);
        for (const mirror of el.closest('.ec-pin-control').querySelectorAll('[data-pin]'))
          if (mirror !== el) mirror.value = el.value;
        const sc = E.scene(temp, v.modelId, key);
        box.innerHTML = result(key, sc, mode === 'auto' ? attempts(sc) : null, mode !== 'auto');
        if (mode === 'idle') {
          clearTimeout(timers.get(key));
          timers.set(
            key,
            setTimeout(() => {
              if (box.isConnected) box.innerHTML = result(key, sc, attempts(sc), false);
            }, 320)
          );
        }
      } catch (err) {
        box.innerHTML = '<p class="ec-warn">' + esc(err.message) + '</p>';
      }
    };
    const step = (key, direction) => {
      const pin = data('ecPins', key),
        sc = designer(id()),
        def = sc.entry(entryKey(pin)).def;
      persist(
        pin,
        E.clean(estimate(sc, pin) + direction * (pin.step ?? def.step ?? (def.type === 'integer' ? 1 : 0.01)))
      );
    };
    Object.assign(actions, {
      rerun,
      'new-pin': () => open('pin'),
      pin: (key) => open('pin', { key }),
      'new-adjust': () => open('adjust'),
      'edit-adjust': (key) => open('adjust', { key }),
      adopt: () => open('adopt'),
      less: (key) => step(key, -1),
      more: (key) => step(key, 1),
      'lock-pin': (key) =>
        commit((s, d) => {
          const r = d.ecPins.find((a) => a.id === key);
          r.locked = !r.locked;
        }, '已更新锁定状态'),
      'restore-plan': (key) =>
        commit((s, d) => {
          d.ecAdjustments = d.ecAdjustments.filter((a) => a.id !== key);
        }, '已恢复继承'),
      rebase: (key) => {
        const row = E.planDiff(v.s, id()).find((a) => a.r.id === key);
        if (
          !confirm(
            row.name +
              ' 的基础值从 ' +
              fmt(display(row.previous)) +
              ' 变为 ' +
              fmt(display(row.current)) +
              '。以新值作为应用基准，保留方案值 ' +
              fmt(amount(row.r)) +
              '？'
          )
        )
          return;
        commit((s) => {
          const a = { ...row.r };
          for (const k of ['beforeValue', 'beforeFormula', 'beforeItemId']) delete a[k];
          E.adjust(s, id(), a, uid, true);
        }, '已核对新基准');
      },
      'compare-plans': () => {
        comparing = !comparing;
        center();
      }
    });
    fields.plan = (el) => L.go('ecPlans', el.value);
    fields.comparison = (el) => {
      comparison = el.value;
      center();
    };
    const clear = () => {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
      cache.clear();
      stale.clear();
    };
    hooks.push({
      reset: () => {
        clear();
        comparison = '';
        comparing = false;
      },
      suspend: clear,
      invalidate: clear,
      switch: (view, key) => {
        if (view !== 'ecPlans') comparing = false;
        if (key === comparison) comparison = '';
      },
      sync: () => {
        for (const [key, item] of cache) if (item.data !== v.d) cache.delete(key);
      },
      locate(k, key, r) {
        if (!['ecAdjustments', 'ecPins'].includes(k)) return false;
        L.go('ecPlans', r.planId);
        open(k === 'ecPins' ? 'pin' : 'adjust', { key });
        return true;
      }
    });
  });
})();
