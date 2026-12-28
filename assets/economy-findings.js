'use strict';
(() => {
  const E = window.EC,
    { esc } = K,
    U = E.experimentUI,
    B = E.labUI,
    T = E.tasks;
  const { button, line, header, select, submit, note, details, nav } = B;
  const { fmt, statuses, replay, testText, val } = U;
  const certainty = { proven: '规则可证', observed: '样本观察', risk: '待判断' };
  function audit(st, v, b) {
    const a = st.archive,
      design = a?.payload.design || v.s,
      spec = a?.payload.spec || b;
    if (!spec) return U.empty();
    const current = a?.payload.attributes?.test;
    const findings = a
      ? (st.checks ??= E.economicChecks(design, spec, a.rows))
      : E.economicChecks(design, spec);
    const tests = current ? [current] : design.economy.ecCases.filter((t) => t.batchId === spec.id);
    const m = E.byId(design);
    const describe = (k, id) => m[k]?.get(id)?.name;
    const basis = a ? U.hint(st) : note('当前设计的静态检查。运行独立实验后可查看实际命中的样本。');
    const results = tests
      .map((t) => {
        const same =
          a &&
          (current ||
            (t.kind === 'statistical' &&
              ['seed', 'strategyId', 'planId', 'rounds', 'manual'].every(
                (key) => t[key] === undefined || t[key] === spec[key]
              )));
        const result = same ? (a.jointWarning ? { status: 'unverified' } : E.verifyExperiment(t, a.rows)) : null;
        const proof = result?.proof;
        const run = v.sc.m.ecCases.has(t.id)
          ? button('batch-test', st.old ? '按当前设计验证' : '运行用例', t.id)
          : '';
        const label = same ? statuses[result.status] : '未运行';
        return (
          '<article class="ec-batch-issue">' +
          header(t.name, run) +
          '<div class="ec-batch-line"><span>' +
          esc(testText(t)) +
          '</span><b data-status="' +
          (result?.status || 'unverified') +
          '">' +
          label +
          '</b></div>' +
          (proof
            ? note(
                '有效读数 ' +
                  proof.count +
                  ' 个 · ' +
                  (t.kind === 'statistical' ? '均值 ' : '结果 ') +
                  val(st, t.metric, proof.mean) +
                  (proof.lower == null || t.kind !== 'statistical'
                    ? ''
                    : ' · ' +
                      proof.confidence +
                      '% 区间 ' +
                      val(st, t.metric, proof.lower) +
                      ' 至 ' +
                      val(st, t.metric, proof.upper)) +
                  ' · ' +
                  result.reason
              )
            : note(E.caseKinds[t.kind])) +
          (proof?.count && t.kind !== 'statistical'
            ? line(replay(t.sample ?? 1, undefined, '回看验证过程'))
            : '') +
          '</article>'
        );
      })
      .join('');
    const entries = findings
      .map((f) => {
        const where = f.ruleId
          ? ['ecRules', f.ruleId]
          : f.stockId
            ? ['ecStocks', f.stockId]
            : f.objectId
              ? [f.kind, f.objectId]
              : null;
        const route = (f.path || [])
          .map((id) => describe('ecRules', id))
          .filter(Boolean)
          .join(' → ');
        const target =
          where && v.sc.m[where[0]]?.has(where[1])
            ? nav(...where, (st.old ? '当前设计 · ' : '打开') + (describe(...where) || E.labels[where[0]]))
            : '';
        return (
          '<article class="ec-batch-issue"><div class="ec-batch-line"><strong>' +
          esc(E.checkNames[f.code] || f.code) +
          (f.accepted ? ' · 已保留' : '') +
          '</strong><span>' +
          certainty[f.certainty] +
          (f.count ? ' · ' + fmt(f.count) + ' 次' : '') +
          '</span></div>' +
          note(f.message) +
          (route && !f.message.includes(route) ? note(route) : '') +
          line(
            (f.sample
              ? replay(f.sample, f.position, '样本 ' + f.sample + (f.round ? ' · 第 ' + f.round + ' 局' : ''))
              : '') +
              (f.count
                ? button(
                    'batch-incident',
                    '筛选样本',
                    f.code,
                    'ec-link',
                    f.ruleId ? 'data-rule="' + esc(f.ruleId) + '"' : ''
                  )
                : '') +
              target +
              (!st.old && v.sc.m.ecRules.has(f.ruleId) && b
                ? button('batch-accept', f.accepted ? '恢复预警' : '保留此设计', f.ruleId, 'ec-link')
                : '')
          ) +
          '</article>'
        );
      })
      .join('');
    return (
      basis +
      '<div class="ec-batch-validation">' +
      header('数值验证 · ' + tests.length, b ? button('batch-add-case', '添加用例', '', 'ec-link') : '') +
      (results || note('还没有验证用例。')) +
      '</div><div class="ec-batch-findings">' +
      header('经济检查 · ' + findings.length) +
      (entries || note('在本次检查范围内没有发现问题。')) +
      note(
        '增产检查单独试算一进一出的路径，最长 8 步。样本命中数按独立实验去重。有限样本无法排除其他风险。'
      ) +
      '</div>'
    );
  }
  function bind(L, api) {
    const { actions, fields, panels, forms, keyboard, v, host, open, commit } = L,
      { current, display, edit } = api;
    const find = (id) => current().archive.rows.find((a) => a.sample === Number(id));
    for (const [f, key] of Object.entries({
      chartType: 'chart',
      chartMetric: 'metric',
      chartGroup: 'group',
      chartStat: 'statistic',
      chartX: 'x'
    })) {
      fields[f] = (el) => {
        current()[key] = el.value;
        L.center();
      };
    }
    fields.chartFilter = (el) => {
      const st = current();
      st.filter = { cohort: el.value };
      st.page = 0;
      if (el.value === 'remaining')
        st.filter.round = Math.min(st.archive.payload.spec.rounds ?? st.ctx.scenario.rounds ?? 1, 20);
      L.center();
    };
    fields.chartRound = (el, e) => {
      if (e.type === 'change') {
        current().filter.round = Math.max(1, Math.floor(+el.value));
        L.center();
      }
    };
    actions['batch-reset'] = () => {
      const st = current();
      st.filter = {};
      st.page = 0;
      L.center();
    };
    actions['batch-page'] = (id) => {
      current().page = +id;
      L.center();
      L.content.querySelector('.ec-batch-body').scrollTop = 0;
    };
    actions['batch-filtered'] = () => {
      current().page = 0;
      display('samples');
    };
    actions['batch-incident'] = (incident, el) => {
      const st = current();
      st.page = 0;
      st.filter = {
        cohort: E.pendingStop(incident) ? 'incomplete' : 'any',
        incident,
        ruleId: el.dataset.rule
      };
      display('samples');
    };
    actions['batch-filter'] = () => open('batch-filter');
    panels['batch-filter'] = () => {
      const st = current(),
        q = st.filter,
        field = (key, label) => B.field(key, label, q[key] ?? '', 'type="number" step="any"');
      return {
        title: '筛选已有样本',
        html: submit(
          'batchFilter',
          B.choose('metric', '指标', E.metrics, q.metric || st.metric) +
            B.duo(field('low', '至少'), field('high', '至多')) +
            note('比例用 0 到 1 的小数。留空表示不限定。') +
            B.duo(field('from', '起始样本'), field('to', '结束样本')) +
            B.choose('stop', '停止原因', B.blank(Object.entries(E.statusNames), '全部原因'), q.stop || '') +
            B.choose(
              'ruleId',
              '涉及的收支或异常规则',
              B.blank(B.pairs(st.ctx.sc.rules), '全部规则'),
              q.ruleId || ''
            ),
          '筛选'
        )
      };
    };
    forms.batchFilter = (f) => {
      const st = current(),
        q = { cohort: st.filter.cohort, round: st.filter.round };
      B.optional(q, f, 'low high from to', true);
      B.optional(q, f, 'metric stop ruleId');
      if (q.low == null && q.high == null) delete q.metric;
      E.check(!(q.low > q.high) && !(q.from > q.to), '筛选下限不能高于上限');
      if (q.stop && E.pendingStop(q.stop)) q.cohort = 'incomplete';
      st.filter = q;
      st.page = 0;
      display(st.tab);
    };
    actions['batch-jump'] = () => open('batch-jump');
    panels['batch-jump'] = () => ({
      title: '按序号查找',
      html: submit(
        'batchJump',
        B.field('sample', '样本序号', '', 'type="number" min="1" required autofocus'),
        '查看'
      )
    });
    forms.batchJump = (f) => {
      const id = f.get('sample');
      E.check(find(id), '没有这个序号，请核对当前任务的进度');
      open('batch-sample', { id: +id });
    };
    actions['batch-inspect'] = (id) => open('batch-sample', { id: +id });
    panels['batch-sample'] = ({ id }) => {
      const st = current(),
        a = find(id),
        spec = st.archive.payload.spec,
        ctx = st.ctx;
      const sh = (create) =>
        line(
          replay(id, undefined, '回看全部流水') +
            (create ? button('batch-regression', '建立回归用例', id) : '')
        );
      return {
        title: '样本 ' + id,
        html:
          note((a.valid ? '' : '未完成 · ') + a.reason) +
          E.replay.caption('种子', spec.seed ?? ctx.scenario.seed ?? ctx.sc.model.seed ?? '1') +
          sh(!st.old && a.valid && v.sc.m.ecBatches.has(spec.id)) +
          Object.entries(E.metrics)
            .filter(([k]) => Number.isFinite(a[k]))
            .map(([k, label]) => E.replay.caption(label, val(st, k, a[k])))
            .join('') +
          header('异常与流水') +
          a.incidents
            .map((i) => line(replay(id, i.position, '第 ' + i.round + ' 局 · ' + i.message)))
            .join('') +
          details(
            '逐局结果',
            a.series
              .map((vals, index) =>
                E.replay.caption(
                  '第 ' + (index + 1) + ' 局',
                  val(st, 'profit', vals[E.seriesFields.indexOf('net')])
                )
              )
              .join('')
          )
      };
    };
    actions['batch-replay'] = async (id, el) => {
      const st = current(),
        r = find(id),
        p = st.archive.payload;
      E.check(r, '没有找到这次实验');
      const options = E.experimentOptions(p.spec, r.sample);
      const at = el.dataset.step ? +el.dataset.step : undefined;
      const check = E.runExperiment(st.ctx, { ...options, compact: true });
      E.check(
        check.stats.wallet === r.wallet &&
          check.stats.profit === r.profit &&
          check.stop.kind === r.stop &&
          check.stats.seconds === r.seconds,
        '本机重算与原摘要不同，历史结果已保留'
      );
      return L.replayExperiment(
        p.design,
        p.spec.scenarioId,
        options,
        p.spec.name + ' · 样本 ' + r.sample,
        at
      );
    };
    actions['batch-regression'] = (id) => {
      const st = current(),
        r = find(id),
        spec = st.archive.payload.spec,
        { scenario: q, sc } = st.ctx;
      const metric = Number.isFinite(r.wallet)
        ? 'wallet'
        : Number.isFinite(r.balance)
          ? 'balance'
          : 'seconds';
      const t = {
        batchId: spec.id,
        name: '样本 ' + r.sample + ' · ' + E.metrics[metric],
        kind: 'seeded',
        sample: r.sample,
        seed: spec.seed ?? q.seed ?? sc.model.seed ?? '1',
        metric,
        compare: 'eq',
        target: r[metric],
        rounds: spec.rounds ?? q.rounds ?? 1
      };
      for (const key of ['strategyId', 'planId', 'manual'])
        if (spec[key] ?? q[key]) t[key] = spec[key] ?? q[key];
      if (!['default', 'random', 'unverified'].includes(t.manual)) delete t.manual;
      edit('ecCases', '', t);
    };
    actions['batch-accept'] = (id) => {
      const st = current();
      E.check(!st.old, '请先在当前设计复查这条规则');
      commit((s, d) => {
        const b = d.ecBatches.find((a) => a.id === st.batch),
          set = new Set(b.acceptedIds);
        if (set.has(id)) set.delete(id);
        else set.add(id);
        b.acceptedIds = [...set];
      }, '已记录规则的设计意图');
      st.archive = null;
      display('audit', true);
    };
    keyboard.push((e) => {
      if (
        v.view !== 'experiments' ||
        !['Enter', ' '].includes(e.key) ||
        !e.target.closest('.ec-batch-plot g[data-lab]')
      )
        return false;
      e.preventDefault();
      e.target.closest('[data-lab]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return true;
    });
  }
  Object.assign(U, { audit, bind });
})();
