'use strict';
(() => {
  const B = window.SB,
    {
      labRows: rows,
      labLine: line,
      labNumber: show,
      labList: list,
      labSolo: solo,
      labRemove: remove,
      labEdit: edit,
      btn,
      ib,
      primary,
      pairs,
      row,
      note,
      heading,
      field,
      area,
      section,
      form
    } = B,
    { esc } = K;
  const badge = (status) => '<strong class="sb-verdict ' + status + '">' + esc(B.verdicts[status]) + '</strong>';
  const rate = (v) => (v == null ? '—' : show(100 * v) + '%');
  const duration = (v) => (v == null ? '—' : show(v) + ' 秒');
  const pages = { cases: '验证用例', batch: '批量实验', report: '本次结果', history: '已保存的结果' };
  const current = (l) => B.find(l.e.d.behaviorCases, l.caseId);
  const config = (l) => B.find(l.e.d.behaviorExperiments, l.experimentId);
  function cases(l) {
    const items = rows(l, 'behaviorCases'),
      c = current(l) || items[0];
    const head = heading('用例', ib('caseNew', 'add', '新建验证用例') + btn('makeCase', '从现场建立', 'clock'));
    if (!c) return head + note('选择一个测试场景，添加要验证的判断。');
    l.caseId = c.id;
    const d = l.e.d,
      a = B.find(d.behaviorScenes, c.sceneId);
    const checks = B.ordered(d.behaviorExpectations.filter((a) => a.caseId === c.id));
    return (
      head +
      solo('caseId', '验证用例', pairs(items), c.id) +
      line(a.name, c.duration + ' 秒', ib('caseScene', 'right', '查看布置和输入')) +
      line('随机种子', c.seed || a.seed || '1') +
      row(
        primary('runCase', '运行用例', 'play'),
        btn('caseEdit', '编辑', 'sliders'),
        ib('caseDrop', 'remove', '删除用例')
      ) +
      heading('预期 · ' + checks.length, btn('caseSequence', '从时序生成') + ib('expectNew', 'add', '添加预期')) +
      list(
        checks,
        (v) => {
          const issue = B.expectIssue(v, c, d);
          return (
            line(
              v.name,
              v.enabled === false ? '停用' : B.expectKinds[v.kind],
              ib('expectEdit', 'sliders', '编辑预期', v.id) + ib('expectDrop', 'remove', '移除预期', v.id)
            ) + (issue ? note(issue) : '')
          );
        },
        '还没有预期。仅执行输入时，结果会标记为未验证。'
      )
    );
  }
  function batch(l) {
    const items = rows(l, 'behaviorExperiments'),
      a = config(l) || items[0];
    const head = heading('批量实验', btn('expNew', '新建实验', 'add'));
    if (!a) return head + note('用相同输入对照不同方案、参数和随机种子。');
    l.experimentId = a.id;
    let total;
    try {
      total = B.matrix(a).total;
    } catch (err) {
      return head + note(err.message) + btn('expEdit', '编辑', 'sliders') + ib('expDrop', 'remove', '删除实验');
    }
    return (
      head +
      solo('experimentId', '选择实验', pairs(items), a.id) +
      line('用例', a.caseIds.length + ' 个') +
      line(
        '方案',
        a.plans?.length ? a.plans.map((id) => B.find(l.e.d.behaviorPlans, id)?.name).join('、') : '沿用场景'
      ) +
      (a.profiles?.length ? line('实例配置', a.profiles.map((v) => v.name).join('、')) : '') +
      line('种子', a.seeds?.join('、') || '沿用用例') +
      line('每组重复', a.repeats || 1) +
      ranges(l.e.d, a) +
      row(
        primary('runExp', '运行 ' + total + ' 个样本', 'play'),
        ib('expEdit', 'sliders', '编辑实验'),
        ib('expDrop', 'remove', '删除实验')
      ) +
      list(
        a.caseIds,
        (id) => line(B.find(l.e.d.behaviorCases, id)?.name, '', btn('seeCase', '查看用例', '', id)),
        '没有选择用例。'
      )
    );
  }
  function ranges(d, a = {}) {
    return [...(a.inputId ? [a] : []), ...(a.dimensions || [])]
      .map((p) =>
        line(B.find(d.behaviorInputs, p.inputId)?.name || '对照参数', (p.values || []).map(B.fmt).join('、'))
      )
      .join('');
  }
  function archive(l) {
    return (
      heading('实验结果') +
      list(
        rows(l, 'behaviorResults').reverse(),
        (r) =>
          line(
            r.name,
            r.report.samples.length + ' 个样本',
            ib('openResult', 'right', '查看保存结果', r.id) + ib('resultDrop', 'remove', '删除结果', r.id)
          ) + note(new Date(r.created).toLocaleString() + (r.notes ? ' · ' + r.notes : '')),
        '运行用例或批量实验后，可单独保存结果。'
      )
    );
  }
  function results(l) {
    const exp = l.experiment,
      report = l.report;
    if (!report) return note('尚未运行用例。') + btn('verifyTab', '选择用例', 'right', 'cases');
    const { stats: s } = report;
    const c = l.resultDesign.behavior;
    return (
      heading(l.resultTitle || '验证结果') +
      line(
        '样本数',
        report.samples.length +
          ' / ' +
          (report.total ?? report.samples.length) +
          (report.status === 'cancelled' ? ' · 已取消' : '')
      ) +
      Object.keys(B.verdicts)
        .map((k) => line(B.verdicts[k], s[k] ?? 0))
        .join('') +
      row(btn('results', '逐项查看', 'inspect'), btn('coverage', '查看覆盖', 'multi')) +
      row(
        exp && !l.saved ? primary('saveResult', '保存结果', 'check') : '',
        s.fail ? btn('retryFailures', '重跑未通过', 'reset') : ''
      ) +
      heading('本组统计') +
      line('发现目标', rate(s.discovery) + ' · ' + (s.detected ?? 0) + ' / ' + (s.executed ?? 0)) +
      line('平均响应时间', duration(s.response) + ' · ' + (s.answers ?? 0) + ' 次') +
      line('平均追踪时长', duration(s.tracking) + ' · ' + (s.tracks ?? 0) + ' 次') +
      line('返回初始状态', rate(s.returnRate) + ' · ' + (s.returned ?? 0) + ' / ' + (s.moved ?? 0)) +
      line('异常暂停', s.errors ?? 0) +
      ranges(c, report.config) +
      section(
        '分支选择次数',
        (s.branches || [])
          .map(([id, n]) => {
            const t = B.find(c.transitions, id);
            return t ? line(B.find(c.states, t.from)?.name + ' → ' + B.find(c.states, t.to)?.name, n) : '';
          })
          .join(''),
        false
      ) +
      section('未通过或待核对的原因', (s.reasons || []).map(([msg, n]) => line(msg, n)).join(''), false) +
      note('统计只适用于本次样本。响应时间取已完成的时限判断，返回率只计离开过初始状态的样本。')
    );
  }
  function variation(s, a) {
    const v = a.variation || {},
      d = s.behavior;
    return [
      B.find(d.behaviorPlans, v.planId)?.name,
      v.profile?.name,
      ...(v.params || []).map(
        (p) => (B.find(d.behaviorInputs, p.inputId)?.name || '参数') + ' ' + B.fmt(p.value)
      ),
      '种子 ' + (a.seed ?? '—'),
      v.repeat > 1 ? '第 ' + v.repeat + ' 次' : ''
    ]
      .filter(Boolean)
      .join(' · ');
  }
  function details(l, a, index) {
    const state = l.resultDesign,
      sim = l.e.d;
    const first = a.first;
    return (
      '<div class="sb-result-detail">' +
      heading(a.name, badge(a.status)) +
      note(variation(state, a)) +
      (a.preset ? note('本次判断用到了预设答案。') : '') +
      (first
        ? '<div class="sb-first">' +
          heading('首次差异 · ' + show(first.time) + ' 秒', btn('inspectFailure', '回到现场', 'focus', index)) +
          row(btn('analyzeFailure', '分析此次推演', 'book', index)) +
          note(
            (B.find(state.behavior.behaviorObjects, first.actor)?.name || '') +
              ' · ' +
              first.name +
              ' · ' +
              first.reason
          ) +
          '</div>'
        : '') +
      (a.results || [])
        .map(
          (v, j) =>
            '<div class="sb-expect-line">' +
            badge(v.status) +
            '<div><strong>' +
            esc(v.name || '预期') +
            '</strong>' +
            note(v.reason) +
            '</div>' +
            (v.kind === 'manual' && v.status === 'pending' && !l.saved
              ? btn('adjudicate', '人工验收', 'inspect', index + '|' + j)
              : v.time != null
                ? btn('inspectSample', show(v.time) + ' s', 'right', index + '|' + j, 'sb-plain')
                : '') +
            '</div>'
        )
        .join('') +
      row(
        btn('inspectSample', '回看完整过程', 'clock', index),
        B.find(sim.behaviorCases, a.caseId) ? btn('seeCase', '查看当前用例', 'right', a.caseId) : ''
      ) +
      '</div>'
    );
  }
  function showResults(l) {
    let filter = '',
      page = 0;
    const matches = () =>
      l.report.samples.map((a, i) => ({ a, i })).filter(({ a }) => !filter || a.status === filter);
    B.labSheet(
      '验证明细',
      () => {
        const data = matches(),
          slice = data.slice(page * 15, page * 15 + 15);
        return (
          heading(
            data.length + ' 个样本',
            solo('filter', '筛选结果', [['', '全部结论'], ...Object.entries(B.verdicts)], filter) +
              (page ? ib('prev', 'left', '上一页') : '') +
              ((page + 1) * 15 < data.length ? ib('next', 'right', '下一页') : '')
          ) +
          list(
            slice,
            ({ a, i }) =>
              section(
                i + 1 + ' · ' + a.name + ' · ' + B.verdicts[a.status],
                details(l, a, i, true),
                slice.length === 1
              ),
            '没有符合条件的样本。'
          )
        );
      },
      {
        change: (t, _, draw) => {
          filter = t.value;
          page = 0;
          draw();
        },
        prev: (v, d, draw) => {
          page--;
          draw();
        },
        next: (v, d, draw) => {
          page++;
          draw();
        },
        ...Object.fromEntries(
          ['seeCase', 'inspectSample', 'inspectFailure', 'analyzeFailure', 'adjudicate'].map((k) => [
            k,
            (v, d) => {
              d.close();
              l.actions[k](v);
            }
          ])
        )
      }
    );
  }
  function progress(l) {
    const exp = l.experiment;
    if (!exp || !['running', 'paused'].includes(exp.status)) return '';
    return (
      heading(exp.status === 'paused' ? '实验已暂停' : '正在验证') +
      '<progress value="' +
      exp.samples.length +
      '" max="' +
      exp.total +
      '"></progress>' +
      line('完成', exp.samples.length + ' / ' + exp.total) +
      row(
        exp.status === 'paused' ? primary('resumeExp', '继续', 'play') : btn('pauseExp', '暂停', 'pause'),
        btn('cancelExp', '取消实验')
      )
    );
  }
  function run(l, exp) {
    if (l.experiment?.status === 'running' || l.experiment?.status === 'paused')
      throw Error('请先完成或取消正在进行的实验');
    l.experiment = exp;
    l.resultDesign = exp.s;
    l.resultTitle = exp.config.name;
    l.report = null;
    l.saved = false;
    l.overlay = null;
    l.verifyPage = 'report';
    l.tab = 'verify';
    l.render();
    const tick = () => {
      if (!l.root.open || exp !== l.experiment || exp.status === 'paused') return;
      const begin = performance.now();
      while (exp.status === 'running' && performance.now() - begin < 12) exp.step(200);
      if (exp.status === 'running') {
        if (l.tab === 'verify' && l.verifyPage === 'report') {
          const bar = l.el('side').querySelector('progress');
          if (bar) {
            bar.value = exp.samples.length;
            bar.nextElementSibling.querySelector('strong').textContent = exp.samples.length + ' / ' + exp.total;
          }
        }
        l.runTimer = setTimeout(tick, 12);
      } else {
        l.report = exp.report();
        l.render();
        if (l.tab !== 'verify' || l.verifyPage !== 'report')
          l.notify('本次实验已结束 · ' + exp.samples.length + ' 个样本');
      }
    };
    l.tick = tick;
    l.runTimer = setTimeout(tick, 18);
  }
  function coverage(l) {
    const d = l.resultDesign.behavior,
      p = l.report.config?.planId || l.e.plan.id;
    const cov = B.coverage(d, l.report, p),
      counts = cov.counts;
    let filter = '',
      kind = '',
      page = 0;
    const kinds = [...new Set(cov.items.map((a) => a.k))].map((k) => [k, B.labels[k] || '其他分支']);
    const draw = () => {
      const all = cov.items.filter((a) => (!filter || filter === a.status) && (!kind || kind === a.k));
      return (
        heading(
          '已覆盖 ' + counts.covered + ' · 未覆盖 ' + counts.uncovered + ' · 结构不可达 ' + counts.unreachable,
          row(
            btn('map', '在图上查看', 'focus'),
            counts.uncovered ? btn('coverTask', '补充未覆盖路径', 'book') : ''
          )
        ) +
        row(
          solo('filter', '覆盖状态', [['', '全部状态'], ...Object.entries(B.coverageLabels)], filter),
          solo('kind', '检查类型', [['', '全部类型'], ...kinds], kind),
          page ? ib('prev', 'left', '上一页') : '',
          (page + 1) * 70 < all.length ? ib('next', 'right', '下一页') : ''
        ) +
        list(
          all.slice(page * 70, page * 70 + 70),
          (a) =>
            line(
              a.name,
              B.coverageLabels[a.status],
              (a.machineId ? ib('focus', 'focus', '定位图表', a.key) : '') +
                (a.cases.length ? btn('cases', a.cases.length + ' 个用例', '', a.key) : '')
            ),
          '此分类下没有检查项。'
        )
      );
    };
    function map(k, dialog) {
      const a = cov.items.find((r) => r.key === k);
      dialog.close();
      const sample = l.report.samples.find((r) => r.covered?.includes(k)) || l.report.samples[0];
      if (!sample) return;
      const result = B.runCase(l.resultDesign, sample.caseId, sample.variation);
      if (!result.sim) return l.notify('这个样本没有产生可回看的现场');
      const sim = result.sim,
        machine = a?.machineId || B.find(d.behaviorPlans, p)?.mainId;
      l.h.add(sim, sample.name + ' · 覆盖图');
      l.sim = sim;
      const pid = B.find(d.machines, machine)?.planId;
      const obj = sim.q.actors.find((o) => o.runs.some((r) => r.id === pid));
      l.actorId = obj?.id || sim.q.actors[0]?.id;
      l.planId = pid;
      l.overlay = cov;
      l.coverDesign = d;
      l.follow = false;
      l.focusChart = machine;
      l.render();
    }
    B.labSheet('行为覆盖', draw, {
      map,
      focus: map,
      coverTask: () => {
        const rows = cov.items.filter((a) => a.status === 'uncovered').map((a) => a.name);
        l.e.actions.task({
          kind: 'cases',
          goal: '为这些未覆盖路径补充用例，先核对现有方案是否仍有对应路径。' + rows.join('、')
        });
      },
      change: (t, _, draw) => {
        if (t.name === 'filter') filter = t.value;
        else kind = t.value;
        page = 0;
        draw();
      },
      prev: (_, d, draw) => {
        page--;
        draw();
      },
      next: (_, d, draw) => {
        page++;
        draw();
      },
      cases: (key) => {
        const a = cov.items.find((a) => a.key === key);
        B.labSheet(a.name, () =>
          a.cases.map((id) => line(B.find(d.behaviorCases, id)?.name || id, '已覆盖')).join('')
        );
      }
    });
  }
  function inspect(l, key, first = false) {
    const [index, j] = key.split('|').map(Number),
      sample = l.report.samples[index],
      v = first ? sample.first : sample.results[j];
    const task = new B.CaseRun(l.resultDesign, sample.caseId, sample.variation);
    if (!task.sim) return l.notify(task.report.results[0].reason);
    const sim = task.sim,
      steps = [];
    sim.afterOperation = (job) =>
      steps.push({ op: sim.q.op, time: sim.q.time, actor: job.actor, plan: job.plan, kind: job.kind });
    task.run();
    delete sim.afterOperation;
    l.h.add(sim, sample.name + ' · 回看').steps = steps;
    l.sim = v?.op != null ? l.h.seek(v.op, v.time) : sim;
    l.actorId = v?.actor || task.ctx.actorId;
    l.planId = task.ctx.planId;
    l.overlay = null;
    l.tool = 'decisions';
    l.follow = true;
    for (const [k, id] of [
      ['behaviorRows', v?.rowId],
      ['behaviorNodes', v?.nodeId],
      ['transitions', v?.edge]
    ]) {
      if (!id) continue;
      const m = sim.map[k].get(id)?.machineId;
      if (m) {
        l.focusChart = m;
        l.follow = false;
        break;
      }
    }
    l.actions.tab('debug');
    if (v) l.notify(v.name + ' · ' + v.reason);
  }
  function install(l) {
    l.tabs.verify = '验证';
    l.verifyPage = 'cases';
    l.verify = () =>
      solo('verifyPage', '验证内容', Object.entries(pages), l.verifyPage) +
      (l.verifyPage === 'report'
        ? progress(l) || results(l)
        : { cases, batch, history: archive }[l.verifyPage](l));
    l.changeVerify = (t) => {
      if (t.name === 'verifyPage') {
        l.overlay = null;
        l.verifyPage = t.value;
        l.el('side').scrollTop = 0;
      } else if (['caseId', 'experimentId'].includes(t.name)) l[t.name] = t.value;
    };
    l.reportVisible = () => l.tab === 'verify' && l.verifyPage === 'report' && !!l.report && !l.overlay;
    const previous = l.sceneView;
    l.sceneView = () => {
      if (l.reportVisible()) {
        const a = l.report.samples;
        if (!a.length) return note('实验已取消，没有完成的样本。');
        if (a.length === 1) return details(l, a[0], 0);
        return (
          '<div class="sb-samples">' +
          heading(l.resultTitle, btn('results', '查看全部明细', 'right')) +
          a
            .slice(0, 60)
            .map(
              (r, i) =>
                '<div class="sb-sample">' +
                badge(r.status) +
                '<div><strong>' +
                esc(r.name) +
                '</strong>' +
                note(variation(l.resultDesign, r)) +
                (r.first ? note('首次差异 · ' + show(r.first.time) + ' 秒 · ' + r.first.reason) : '') +
                '</div>' +
                btn('sampleInfo', '明细', 'right', i, 'sb-plain') +
                '</div>'
            )
            .join('') +
          '</div>'
        );
      }
      return previous();
    };
    l.root.addEventListener('close', () => {
      clearTimeout(l.runTimer);
      l.experiment?.cancel();
    });
    const A = l.actions,
      F = B.caseForms;
    Object.assign(A, {
      verifyTab: (id) => {
        l.verifyPage = id;
        l.overlay = null;
        A.tab('verify');
      },
      seeCase: (id) => {
        l.caseId = id;
        A.verifyTab('cases');
      },
      caseNew: () => F.caseForm(l),
      caseEdit: () => F.caseForm(l, l.caseId),
      caseDrop: () => remove(l, 'behaviorCases', l.caseId),
      caseScene: () =>
        l.confirmChange(() => {
          l.load(B.readScene(l.e.d, current(l).sceneId));
          A.tab('inputs');
        }),
      makeCase: () => F.convert(l),
      caseRecord: (id) => F.convert(l, id),
      caseSequence: () => F.sequence(l, current(l)),
      expectNew: () => F.expectForm(l, current(l)),
      expectEdit: (id) => F.expectForm(l, current(l), id),
      expectDrop: (id) => remove(l, 'behaviorExpectations', id),
      expNew: () => F.experimentForm(l),
      expEdit: () => F.experimentForm(l, l.experimentId),
      expDrop: () => remove(l, 'behaviorExperiments', l.experimentId),
      runCase: () => {
        const c = current(l);
        run(l, new B.Experiment(l.e.s, { planId: c.planId, caseIds: [c.id], name: c.name }));
      },
      runExp: () => run(l, new B.Experiment(l.e.s, config(l))),
      pauseExp: () => {
        clearTimeout(l.runTimer);
        l.experiment.pause();
        l.render();
      },
      resumeExp: () => {
        l.experiment.resume();
        l.render();
        l.tick();
      },
      cancelExp: () => {
        clearTimeout(l.runTimer);
        l.experiment.cancel();
        l.tick();
      },
      saveResult: () =>
        form(
          '保存验证结果',
          field('name', '结果名称', l.resultTitle) +
            area('notes', '备注') +
            note('保存本次样本、判断依据和当时的方案。'),
          (v) => {
            if (!v.name.trim()) return '请填写结果名称';
            edit(l, (_, s) => l.experiment.save(s, v.name.trim(), v.notes), '验证结果已保存');
            l.saved = true;
            l.render();
          },
          '保存'
        ),
      retryFailures: () => {
        const failed = l.report.samples.filter((a) => a.status === 'fail');
        if (!failed.length) return;
        if (l.saved && l.archived) return run(l, B.retryArchived(l.e.s, l.archived));
        const conf = l.report.config;
        if (!B.find(l.e.d.behaviorPlans, conf.planId)) throw Error('请先将记录对应到本工程中的方案');
        run(l, new B.Experiment(l.e.s, conf, failed));
      },
      inspectSample: (id) => inspect(l, id),
      analyzeFailure: (i) => {
        const sample = l.report.samples[i],
          { sim } = B.runCase(l.resultDesign, sample.caseId, sample.variation);
        if (!sim) return l.notify('该用例没有可回看的现场');
        l.e.actions.task({ kind: 'analysis', sample, sim });
      },
      inspectFailure: (id) => inspect(l, id, true),
      results: () => showResults(l),
      sampleInfo: (i) =>
        B.labSheet(
          '样本 ' + (+i + 1),
          () => details(l, l.report.samples[i], i, true),
          Object.fromEntries(
            ['inspectSample', 'inspectFailure', 'analyzeFailure', 'adjudicate', 'seeCase'].map((k) => [
              k,
              (v, d) => {
                d.close();
                A[k](v);
              }
            ])
          )
        ),
      adjudicate: (key) => {
        const [i, j] = key.split('|').map(Number),
          v = l.report.samples[i].results[j];
        form(
          '人工验收 · ' + v.name,
          note(v.reason) + area('reason', '判断依据'),
          ({ reason }, cmd) => {
            if (!reason.trim()) return '请填写判断依据';
            B.assess(l.report, i, v.id, cmd, reason);
            l.experiment.samples = l.report.samples;
            l.render();
          },
          [
            ['pass', '通过'],
            ['fail', '未通过']
          ]
        );
      },
      openResult: (id) => {
        if (progress(l)) return l.notify('请先完成或取消正在进行的实验');
        const a = B.find(l.e.d.behaviorResults, id);
        l.resultDesign = B.historyState(a.data);
        l.saved = true;
        l.resultTitle = a.name;
        l.archived = a;
        l.report = a.report;
        l.experiment = null;
        A.verifyTab('report');
      },
      resultDrop: (id) => remove(l, 'behaviorResults', id),
      coverage: () => coverage(l)
    });
  }
  B.labModules.push(install);
})();
