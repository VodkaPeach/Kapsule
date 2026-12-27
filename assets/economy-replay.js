'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    U = E.ui,
    F = E.forms,
    { esc } = K;
  const { button, line, header, select, note, details } = B,
    { qty, fmt, signed, signClass } = U;
  const status = (e) =>
    e.question
      ? e.answer
        ? '已回答'
        : '待确认'
      : e.command === 'hold'
        ? '已暂停'
        : e.job && e.status === 'done'
          ? '开工'
          : e.production && e.status === 'lost'
            ? '生产失败'
            : U.status[e.status] || e.status;
  const pretty = (v, u) =>
    typeof v === 'boolean'
      ? v
        ? '是'
        : '否'
      : v == null
        ? '—'
        : typeof v === 'number'
          ? qty(v, u)
          : String(v);
  const caption = (a, b, cls = '') =>
    '<div class="ec-sim-fact ' + cls + '"><span>' + esc(a) + '</span><b>' + esc(b) + '</b></div>';
  const metric = (a, b, c = '') =>
    '<div class="ec-sim-metric"><span>' + esc(a) + '</span><b>' + esc(b) + '</b>' + c + '</div>';
  const outcome = (r) =>
    r.outcome === 'failure'
      ? '撤离失败'
      : r.outcome === 'success'
        ? '安全撤离'
        : r.completed
          ? '已结束'
          : '未完成';
  const time = (n) => fmt(n, 2) + ' 秒';
  const progress = (v, max) =>
    '<progress value="' + Math.max(0, Math.min(max, v)) + '" max="' + max + '"></progress>';
  const byValue = (list, id) => list?.find((a) => a.id === id);
  function spark(data) {
    const vals = data.filter(Number.isFinite);
    if (vals.length < 2) return '';
    const min = Math.min(...vals),
      span = Math.max(...vals) - min;
    return (
      '<svg viewBox="0 0 120 22" preserveAspectRatio="none" aria-hidden="true"><polyline vector-effect="non-scaling-stroke" points="' +
      vals
        .map((n, i) => (i * 120) / (vals.length - 1) + ',' + (span ? 20 - (18 * (n - min)) / span : 11))
        .join(' ') +
      '"/></svg>'
    );
  }
  function observed(branch, e) {
    const { ctx, result } = branch;
    const rows = ctx.watches.map((w) => {
      const r = byValue(e.readings, w.id);
      if (!r) return '';
      const tail =
        w.style === 'trend'
          ? spark(
              result.events
                .slice(Math.max(0, e.position - 89), e.position + 1)
                .map((a) => byValue(a.readings, w.id)?.value)
            )
          : w.style === 'bar' && r.maximum > 0 && Number.isFinite(r.value)
            ? progress(r.value, r.maximum)
            : '';
      const desc =
        r.error ||
        [
          r.hit ? '达到提醒条件' : '',
          r.threshold != null ? '阈值 ' + pretty(r.threshold, r.unit) : '',
          r.maximum > 0 ? '上限 ' + pretty(r.maximum, r.unit) : ''
        ]
          .filter(Boolean)
          .join(' · ');
      return (
        '<button type="button" data-lab="sim-watch" data-id="' +
        esc(w.id) +
        '" title="' +
        esc(desc || w.name) +
        '" class="ec-sim-reading' +
        (r.error || r.hit ? ' ec-warn' : '') +
        '">' +
        '<span>' +
        esc(w.name) +
        '</span><b>' +
        esc(r.error ? '未验证' : pretty(r.value, r.unit)) +
        '</b>' +
        tail +
        '</button>'
      );
    });
    if (!rows.length) {
      if (e.wallet != null) rows.push(metric('钱包余额', qty(e.wallet, result.stats.unit)));
      rows.push(metric('本局时间', time(e.time)));
    }
    return '<div class="ec-sim-readings">' + rows.join('') + '</div>';
  }
  function current(branch, e) {
    const { sc } = branch.ctx;
    const cols = { take: [], give: [] };
    const context = e.changes.length ? E.campaignFrame(branch.ctx, branch.result, e.position).context : null;
    const change = (a) => {
      const s = sc.m.ecStocks.get(a.stockId),
        unit = sc.stockUnit(s);
      let cap;
      try {
        cap = E.limits(sc, context, s).max;
      } catch {}
      return (
        '<span class="ec-sim-end">' +
        esc(s.name) +
        '<b>' +
        esc(
          fmt(a.before) + ' → ' + fmt(a.after) + (Number.isFinite(cap) ? ' / ' + fmt(cap) : '') + ' ' + unit
        ) +
        '</b></span>'
      );
    };
    for (const a of e.changes) {
      for (const [key, n] of [
        ['take', a.out],
        ['give', a.income]
      ]) {
        if (!n) continue;
        const unit = sc.stockUnit(sc.m.ecStocks.get(a.stockId));
        const arrow = '<span class="ec-sim-arrow">' + esc(qty(n, unit)) + '<i></i></span>';
        cols[key].push(
          '<div class="ec-sim-leg">' + (key === 'take' ? change(a) + arrow : arrow + change(a)) + '</div>'
        );
      }
    }
    const box = (side, placeholder) =>
      '<div class="ec-sim-legs">' +
      (side.join('') || '<span class="ec-note">' + esc(placeholder) + '</span>') +
      '</div>';
    const mid =
      '<div class="ec-sim-rule' +
      (U.failed(e) ? ' ec-warn' : '') +
      '">' +
      esc(e.name) +
      '<small>' +
      esc(status(e)) +
      '</small></div>';
    const scene = e.changes.length
      ? box(cols.take, e.external || '外部来源') + mid + box(cols.give, e.external || '消耗')
      : '<div class="ec-sim-single">' + mid + '</div>';
    const jobs = (e.jobs || [])
      .map((a) => {
        const started = a.start <= e.time,
          total = a.due - a.start,
          n = (a.heldAt ?? e.time) - a.start;
        return (
          '<div class="ec-sim-job"><b>' +
          esc(sc.m.ecRecipes.get(a.recipeId)?.name) +
          '</b>' +
          progress(n, Math.max(total, 0.001)) +
          '<span>' +
          esc(
            a.heldAt != null
              ? '已暂停'
              : !started
                ? '排队中'
                : e.time >= a.due
                  ? '等待收取'
                  : time(a.due - e.time) + '后完成'
          ) +
          '</span></div>'
        );
      })
      .join('');
    const label = e.decision ? e.decision.policy + ' · ' + e.decision.choice : e.reason;
    return (
      '<section class="ec-sim-active"><div class="ec-sim-transaction">' +
      scene +
      '</div>' +
      (label ? '<div class="' + (U.failed(e) ? 'ec-warn' : 'ec-note') + '">' + esc(label) + '</div>' : '') +
      jobs +
      (e.alerts ? '<p class="ec-warn">' + esc('提醒 · ' + e.alerts.join('、')) + '</p>' : '') +
      '</section>'
    );
  }
  function stepList(b, e) {
    const row = b.result.rounds[e.round - 1],
      events = row.run.events,
      begin = Math.max(0, Math.min(e.index - 60, events.length - 120));
    return (
      '<div class="ec-sim-list" data-keep="sim-events-' +
      esc(b.id) +
      '-' +
      e.round +
      '">' +
      (begin ? button('sim-jump', '查看更早的步骤', row.from + begin - 1, 'ec-link') : '') +
      events
        .slice(begin, begin + 120)
        .map((a) => {
          const origin = a.levelInput ? '关卡输入' : a.decision?.choice || a.reason || a.phase;
          return (
            '<button type="button" data-lab="sim-jump" data-id="' +
            a.position +
            '" class="ec-sim-row' +
            (a.position === e.position ? ' selected' : '') +
            '" aria-current="' +
            (a.position === e.position ? 'step' : 'false') +
            '"><time>' +
            esc(fmt(a.time, 2)) +
            ' s</time>' +
            '<span><b>' +
            esc(a.name) +
            '</b>' +
            (a.intervention ? '<em>人工</em>' : '') +
            (a.breakpoint ? '<em>断点</em>' : '') +
            (origin ? '<small>' + esc(origin) + '</small>' : '') +
            '</span><span class="' +
            (U.failed(a) ? 'ec-warn' : '') +
            '">' +
            esc(status(a)) +
            '</span>' +
            (a.wallet != null ? '<b>' + esc(fmt(a.wallet)) + '</b>' : '') +
            '</button>'
          );
        })
        .join('') +
      (events.length > begin + 120
        ? button('sim-jump', '查看后续步骤', row.from + begin + 120, 'ec-link')
        : '') +
      '</div>'
    );
  }
  function question(b) {
    const { stop } = b.result,
      q = stop.question;
    if (!q) return '';
    return (
      '<div class="ec-sim-decision"><strong>' +
      esc(q.name) +
      '</strong>' +
      line(
        button('sim-answer', '是 · ' + q.yes, 'yes') +
          button('sim-answer', '否 · ' + q.no, 'no') +
          button('sim-answer', '两条都试', 'both', 'ec-link')
      ) +
      '</div>'
    );
  }
  function controls(st, b, e) {
    const { result } = b,
      max = result.events.length - 1;
    const nav = (act, text, id, cls, disabled = false) =>
      button(act, text, id, cls, disabled ? 'disabled' : '');
    const opt = {
      event: '逐条记录',
      action: '按操作',
      time: '按时间',
      stage: '按阶段',
      round: '按局次',
      breakpoint: '按断点'
    };
    return (
      '<div class="ec-sim-transport"><div class="ec-sim-tick"><span class="ec-sim-branch-title" title="' +
      esc(b.title) +
      '">' +
      esc(b.title) +
      '</span><strong>第 ' +
      e.round +
      ' / ' +
      result.planned +
      ' 局</strong><input type="range" data-lab-field="simRange" aria-label="回看推演记录" min="0" max="' +
      max +
      '" value="' +
      e.position +
      '"><span>' +
      esc(time(e.at)) +
      '</span></div><div class="ec-sim-controls">' +
      nav('sim-step', '上一步', -1, '', !e.position) +
      nav('sim-play', st.playing ? '暂停' : e.position === max ? '重播' : '播放', '', 'ec-primary', !max) +
      nav('sim-step', '下一步', 1, '', e.position === max) +
      select('simStride', '单步范围', opt, st.stride) +
      select('simSpeed', '播放速度', { 0.5: '0.5×', 1: '1×', 2: '2×', 4: '4×', 10: '10×' }, st.speed) +
      '<span class="ec-fill"></span>' +
      button('sim-edit-run', '干预') +
      button('sim-save', '存档') +
      button('sim-inspect', '明细', '', 'ec-mobile') +
      '</div></div>'
    );
  }
  function rounds(b, e) {
    const { result: r } = b,
      rows = r.rounds;
    const start = Math.max(0, Math.min(e.round - 10, rows.length - 20));
    return (
      '<div class="ec-sim-rounds" data-keep="sim-rounds">' +
      rows
        .slice(start, start + 20)
        .map(
          (row) =>
            '<button type="button" data-lab="sim-jump" data-id="' +
            row.to +
            '" aria-pressed="' +
            (row.round === e.round) +
            '" title="' +
            esc(outcome(row)) +
            '">第 ' +
            row.round +
            ' 局' +
            (row.wallet == null
              ? ''
              : '<b class="' + signClass(row.net) + '">' + esc(signed(row.net)) + '</b>') +
            '</button>'
        )
        .join('') +
      button('sim-jump', '结束', r.last.position, 'ec-link') +
      '</div>'
    );
  }
  function timeline(st, b) {
    const r = b.result,
      e = r.events[b.index] || r.last;
    if (!e)
      return (
        '<div class="ec-sim-body">' +
        header(E.statusNames[r.stop.kind]) +
        note(r.stop.reason) +
        line(button('sim-tab', '检查条件', 'setup')) +
        '</div>'
      );
    const stop =
      e === r.last && r.stop.kind !== 'rounds' && !r.stop.question
        ? '<p class="ec-warn">' + esc(r.stop.reason) + '</p>'
        : '';
    return (
      '<div class="ec-sim-session' +
      (st.reduce ? ' ec-still' : '') +
      '">' +
      controls(st, b, e) +
      '<div class="ec-sim-body" data-keep="sim-timeline">' +
      (b.diverged
        ? note('重算结果与存档摘要不同，原记录已保留。')
        : b.old
          ? note('当前为历史回放。点顶部「用最新设计重跑」可重新推演。')
          : '') +
      question(b) +
      stop +
      rounds(b, e) +
      observed(b, e) +
      current(b, e) +
      '<div class="ec-sim-list-head"><span>本局时间</span><span>操作与依据</span><span>结果</span>' +
      (e.wallet != null ? '<span>余额</span>' : '') +
      '</div>' +
      stepList(b, e) +
      '</div></div>'
    );
  }
  function inspector(b) {
    const { result: r, ctx } = b,
      { sc } = ctx,
      e = r.events[b.index];
    if (!e) return note(r.stop.reason);
    const q = E.campaignFrame(ctx, r, b.index),
      info = [];
    info.push(
      caption('第 ' + e.round + ' 局 · 第 ' + e.index + ' 步', time(e.time)),
      caption('累计游戏时间', time(e.at))
    );
    if (e.wallet != null)
      info.push(
        caption('本局收入', qty(e.income, r.stats.unit)),
        caption('本局支出', qty(e.expense, r.stats.unit)),
        caption('本局净收益', qty(e.net, r.stats.unit))
      );
    if (e.reason) info.push(note(e.reason));
    const rule = sc.m.ecRules.get(e.id);
    if (rule && !b.old) info.push(line(B.nav('ecRules', rule.id, '打开规则 · ' + rule.name)));
    if (e.decision) {
      const d = e.decision;
      info.push(
        details(
          '策略依据',
          caption(d.policy, E.knowledge[d.knowledge]) +
            caption('选择', d.choice) +
            (d.mistake ? note('本次模拟选择了次优操作。') : '') +
            d.observed.map((a) => caption(a.name, pretty(a.value, a.unit))).join('') +
            caption('判断耗时', time(d.delay)),
          true
        )
      );
    }
    if (e.sameTime)
      info.push(
        details(
          '同刻写入',
          e.sameTime
            .map((a) =>
              note(
                '先执行「' +
                  a.name +
                  '」（优先级 ' +
                  a.priority +
                  '），再执行本步（优先级 ' +
                  e.priority +
                  '）。'
              )
            )
            .join(''),
          true
        )
      );
    const readings = (e.readings || [])
      .map((a) =>
        caption(
          byValue(ctx.watches, a.id)?.name,
          a.error || pretty(a.value, a.unit),
          a.error || a.hit ? 'ec-warn' : ''
        )
      )
      .join('');
    if (readings) info.push(details('固定观察', readings, true));
    const numbers = sc.stocks
      .map((a) => caption(a.name, pretty(q.balances.get(a.id), sc.stockUnit(a))))
      .join('');
    info.push(details('库存 · ' + sc.stocks.length, numbers));
    const rows = q.round.inputs.map((a) => caption(a.name, pretty(a.value, a.unit))).join('');
    info.push(
      details(
        '本局输入与随机条件',
        caption('总种子', r.seed) +
          caption('实验序号', r.sample) +
          rows +
          (e.exitRoll
            ? caption('撤离抽样', fmt(e.exitRoll.value, 5) + ' / ' + fmt(e.exitRoll.probability, 5))
            : '') +
          (e.streams || []).map(([k, n]) => caption(k, n)).join('')
      )
    );
    if (e.levelInput)
      info.push(
        details(
          '关卡直接提供',
          e.levelInput
            .map((a) =>
              caption(
                a.name + ' · ' + E.levelMetrics[a.metric],
                a.value === 'success' ? '成功' : a.value === 'failure' ? '失败' : fmt(a.value)
              )
            )
            .join(''),
          true
        )
      );
    if (e.reads?.length)
      info.push(
        details(
          '计算依据',
          e.reads.map((a) => caption(a.name + ' · ' + a.source, pretty(a.value, a.unit))).join('')
        )
      );
    info.push(E.opFields.eventDetail({ sc }, e));
    return info.join('');
  }
  E.replay = { timeline, inspector, caption, metric, spark, pretty, outcome, time };
})();
