'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    U = E.ui,
    F = E.forms,
    R = E.replay,
    S = E.scenarioFields,
    { esc } = K;
  const { button, select, line, toolrow, submit, note, details, header, nav, raw, uid } = B;
  const tabs = { setup: '条件', timeline: '回放', compare: '分支', records: '存档' };
  const category = (k) => 'data-k="' + esc(k) + '"';
  const add = (k, title = '添加' + E.labels[k]) => button('sim-add', title, '', '', category(k));
  const edit = (k, id, name = '编辑') => button('sim-edit', name, id, 'ec-link', category(k));
  const samples = () => button('sim-example', '多局经营示例');
  const choose = (k, r, st) =>
    button(
      'sim-pick',
      r.name,
      r.id,
      'ec-row' + ([st.scenario, st.strategy].includes(r.id) ? ' ec-lab-current' : ''),
      category(k)
    );
  const initial = () => ({
    tab: 'setup',
    scenario: '',
    strategy: '',
    branches: [],
    current: '',
    stride: 'event',
    speed: 1,
    reduce: matchMedia('(prefers-reduced-motion:reduce)').matches,
    records: null,
    search: '',
    playing: false
  });
  const summary = (sc, k, r) =>
    '<div class="ec-sim-spec">' +
    edit(k, r.id, r.name || E.display(sc.m, k, r)) +
    '<span>' +
    esc(S.summary(sc, k, r)) +
    '</span></div>';
  const root = (k) => k === 'ecStrategies' || k === 'ecScenarios';
  const startLabel = (q) => (q ? '运行 ' + (q.rounds ?? 1) + ' 局' : '新建推演方案');
  const main = (st) => st.branches.find((a) => a.id === st.current);
  B.enums.simulation = '连续推演';
  B.families.simulation = 'run';
  B.desks.simulation = {
    model: true,
    matches: (c) => Object.keys(S.groups).some((k) => c.included[k]?.size),
    bar: (v) =>
      '<div class="ec-tabs ec-sim-tabs">' +
      Object.entries(tabs)
        .map(([k, label]) => button('sim-tab', label, k, '', 'aria-pressed="' + (v.sim?.tab === k) + '"'))
        .join('') +
      '</div>'
  };
  B.parts.push((L) => {
    const {
      v,
      host,
      actions,
      fields,
      forms,
      panels,
      views,
      left,
      content,
      right,
      state,
      keyboard,
      hooks,
      commit,
      changeModel,
      open,
      redraw,
      discard
    } = L;
    let st = initial(),
      timer;
    const active = () => v.view === 'simulation';
    const scenario = () => v.sc.m.ecScenarios.get(st.scenario);
    const strategy = () => v.sc.m.ecStrategies.get(st.strategy);
    const strategies = () => v.d.ecStrategies.filter((a) => a.targetModelId === v.modelId);
    const primary = () => main(st);
    const stop = () => {
      K.playback?.end(stop);
      clearTimeout(timer);
      st.playing = false;
    };
    const panel = () => state.panel?.name;
    function selectScenario(id) {
      const next = v.sc.m.ecScenarios.get(id);
      if (next?.targetModelId && next.targetModelId !== v.modelId) changeModel(next.targetModelId);
      st.scenario = next?.id || '';
      st.strategy = next?.strategyId || '';
    }
    function sync() {
      if (!active()) return;
      v.sim = st;
      if (!scenario())
        selectScenario(
          (v.d.ecScenarios.find((r) => r.targetModelId === v.modelId) || v.d.ecScenarios[0])?.id
        );
      if (scenario() && scenario().targetModelId !== v.modelId) changeModel(scenario().targetModelId);
      if (st.strategy && strategy()?.targetModelId !== v.modelId) st.strategy = scenario()?.strategyId || '';
      if (st.data !== v.d) {
        st.data = v.d;
        st.records = null;
      }
      const revision = K.playback.revision();
      const current = new Map();
      for (const b of st.branches) if (b.checked !== revision) {
        const id = b.result.scenarioId;
        if (!current.has(id)) current.set(id, E.records.basis(v.s, id));
        b.old = !!b.diverged || E.records.basis(b.snapshot, id) !== current.get(id);
        b.checked = revision;
      }
    }
    function reload(scroll = false) {
      if (!active()) return;
      L.render(scroll);
    }
    function display(tab, refresh = false) {
      stop();
      st.tab = tab;
      state.panel = null;
      host.dismiss();
      if (refresh) reload(true);
      else redraw();
      if (tab === 'records') fetchRecords();
    }
    function tools() {
      if (!active()) return;
      const q = scenario();
      return (
        (q ? select('simScenario', '推演方案', F.pairs(v.d.ecScenarios), q.id) : '') +
        (q && strategies().length
          ? select(
              'simStrategy',
              '本次使用的玩家策略',
              F.blank(F.pairs(strategies()), '沿用模型'),
              st.strategy
            )
          : '') +
        (primary()?.old && st.tab === 'timeline' ? '<span class="ia-run-version" title="设计已更新，当前显示原结果">原版本</span>' +
          button('sim-run', '用最新设计重跑', '', 'ec-primary') :
          button('sim-run', startLabel(q), '', 'ec-primary')) +
        (q && strategies().length > 1 ? button('sim-compare', '对照策略') : '') +
        '<span class="ec-fill"></span>' +
        samples()
      );
    }
    function library() {
      if (!active()) return false;
      const query = st.search.trim().toLocaleLowerCase();
      if (!left.querySelector('[data-lab-field=simSearch]'))
        left.innerHTML =
          '<div class="ec-search">' +
          B.input('simSearch', '搜索方案和策略', st.search, 'type="search"') +
          '</div><div id="ec-list"></div>';
      const section = (k, rows) =>
        '<section class="ec-lab-list">' +
        header(S.groups[k] + ' · ' + rows.length, add(k, '＋')) +
        rows
          .filter((r) => !query || r.name.toLocaleLowerCase().includes(query))
          .slice(0, 100)
          .map((r) => choose(k, r, st))
          .join('') +
        '</section>';
      const branches = st.branches
        .slice()
        .reverse()
        .filter((r) => !query || r.title.toLocaleLowerCase().includes(query));
      left.querySelector('#ec-list').innerHTML =
        section('ecScenarios', v.d.ecScenarios) +
        section('ecStrategies', strategies()) +
        '<section class="ec-lab-list">' +
        header('本次分支 · ' + st.branches.length, button('sim-tab', '对照', 'compare', 'ec-link')) +
        branches
          .map((b) =>
            button('sim-branch', b.title, b.id, 'ec-row' + (st.current === b.id ? ' ec-lab-current' : ''))
          )
          .join('') +
        '</section>' +
        '<section class="ec-lab-list">' +
        header('本机记录', button('sim-tab', '查看存档', 'records', 'ec-link')) +
        '</section>';
      return true;
    }
    function setup() {
      const q = scenario(),
        policy = strategy(),
        sc = v.sc;
      if (!q)
        return (
          '<div class="ec-lab-empty"><h2>连续推演</h2>' +
          note('先确定从哪个模型出发，再选择要连续运行几局。') +
          line(
            (sc.model ? add('ecScenarios', '新建推演方案') : U.button('new', '新建模型', { k: 'ecModels' })) +
              samples()
          ) +
          '</div>'
        );
      const group = (k, rows, empty) =>
        '<section>' +
        header(S.groups[k], add(k)) +
        (rows.map((a) => summary(sc, k, a)).join('') || note(empty)) +
        '</section>';
      const own = (k) => v.d[k].filter((r) => r.scenarioId === q.id).sort(E.byOrder);
      const stage = q.routeRunId
        ? v.s.levelDesign?.runs?.find((a) => a.id === q.routeRunId)
        : v.s.levelDesign?.cases?.find((a) => a.id === q.routeCaseId);
      const basis = [
        sc.model?.name,
        q.planId ? sc.m.ecPlans.get(q.planId)?.name : '基础数值',
        q.program === 'steps' ? '指定操作序列' : '沿用模型流程',
        '种子 ' + (q.seed || sc.model?.seed || '1')
      ]
        .filter(Boolean)
        .join(' · ');
      return (
        '<div class="ec-sim-body ec-sim-setup" data-keep="sim-setup">' +
        '<section>' +
        header(q.name, edit('ecScenarios', q.id, '编辑条件')) +
        note(basis) +
        line(
          button('sim-run', startLabel(q), '', 'ec-primary') +
            (strategies().length > 1 ? button('sim-compare', '对照策略') : '') +
            add('ecScenarios', '新建方案')
        ) +
        '</section>' +
        '<section>' +
        header('玩家策略', add('ecStrategies')) +
        select('simStrategy', '本次策略', F.blank(F.pairs(strategies()), '沿用模型'), st.strategy) +
        (policy
          ? edit('ecStrategies', policy.id, '编辑策略') +
            note(S.summary(sc, 'ecStrategies', policy)) +
            v.d.ecDecisions
              .filter((a) => a.strategyId === policy.id)
              .sort(E.byOrder)
              .map((r) => summary(sc, 'ecDecisions', r))
              .join('') +
            line(add('ecDecisions'))
          : note('直接执行模型已编排的操作。')) +
        '</section>' +
        group('ecInputs', own('ecInputs'), '沿用模型和数值方案中的初值。') +
        group('ecWatches', own('ecWatches'), '添加固定读数、提醒或条件断点。') +
        group(
          'ecSteps',
          own('ecSteps'),
          q.program === 'steps' ? '添加按序执行的操作。' : '可在指定操作前后加入人工判断或调整。'
        ) +
        '<section>' +
        header('关卡来源', edit('ecScenarios', q.id, '选择来源')) +
        note(
          q.routeRunId || q.routeCaseId
            ? (q.routeRunId ? '走查记录 · ' : '按当前设计重跑 · ') + (stage?.name || '引用失效')
            : '当前使用经济模型的探索时间和消耗。'
        ) +
        own('ecRoutes')
          .map((r) => summary(sc, 'ecRoutes', r))
          .join('') +
        line(add('ecRoutes', '指定采用项')) +
        '</section></div>'
      );
    }
    function compare() {
      const rows = st.branches;
      if (!rows.length)
        return (
          '<div class="ec-lab-empty"><h2>对照经营结果</h2>' +
          note('选择不同策略，用同一随机种子核对每局的余额和撤离情况。') +
          line(
            strategies().length > 1
              ? button('sim-compare', '对照策略')
              : button('sim-tab', '设置推演条件', 'setup')
          ) +
          '</div>'
        );
      const n = Math.max(...rows.map((a) => a.result.rounds.length));
      const page = Math.max(0, Math.min(st.page || 0, Math.ceil(n / 50) - 1)),
        from = page * 50;
      return (
        '<div class="ec-sim-body" data-keep="sim-compare">' +
        header('分支对照', button('sim-tab', '调整条件', 'setup', 'ec-link')) +
        '<div class="ec-sim-comparisons">' +
        rows
          .map((b) => {
            const { result: r } = b,
              s = r.stats;
            return (
              '<section>' +
              button('sim-branch', b.title, b.id, 'ec-link') +
              R.caption('期末余额', U.qty(s.wallet, s.unit)) +
              R.caption('净收益', s.wallet == null ? '—' : U.qty(s.profit, s.unit), U.signClass(s.profit)) +
              R.caption('撤离成功 / 失败', s.successes + ' / ' + s.failures) +
              R.caption('游戏时间', R.time(s.seconds)) +
              note('种子 ' + r.seed + ' · 第 ' + r.sample + ' 次实验') +
              note(r.stop.reason) +
              line(
                button('sim-branch', '打开回放', b.id) + button('sim-forget', '移除分支', b.id, 'ec-link')
              ) +
              '</section>'
            );
          })
          .join('') +
        '</div><div class="ec-sim-matrix"><table><caption>逐局余额 · 点数值回看对应步骤</caption><thead><tr><th>局次</th>' +
        rows.map((b) => '<th>' + esc(b.title) + '</th>').join('') +
        '</tr></thead><tbody>' +
        Array.from(
          { length: Math.min(50, Math.max(0, n - from)) },
          (_, i) =>
            '<tr><th>' +
            (from + i + 1) +
            '</th>' +
            rows
              .map((b) => {
                const r = b.result.rounds[from + i];
                return (
                  '<td>' +
                  (r
                    ? button(
                        'sim-branch',
                        r.wallet == null ? R.outcome(r) : U.fmt(r.wallet),
                        b.id,
                        'ec-link' + (r.outcome === 'failure' ? ' ec-warn' : ''),
                        'data-step="' + r.to + '" title="' + esc(R.outcome(r)) + '"'
                      )
                    : '—') +
                  '</td>'
                );
              })
              .join('') +
            '</tr>'
        ).join('') +
        '</tbody></table></div>' +
        (n > 50
          ? line(
              button('sim-page', '上一页', page - 1, '', page ? '' : 'disabled') +
                button('sim-page', '下一页', page + 1, '', from + 50 < n ? '' : 'disabled')
            )
          : '') +
        note('未执行的局次留空。一次经营经历只能说明这次抽样的结果。') +
        '</div>'
      );
    }
    function records() {
      const saved = st.records;
      return (
        '<div class="ec-sim-body" data-keep="sim-records">' +
        header('推演存档', button('sim-records', '刷新')) +
        note(st.storeError || '保存在这台设备的当前浏览器。读取存档不会替换工程。') +
        (saved
          ? saved
              .map(
                (a) =>
                  '<section>' +
                  header(a.name, button('sim-resume', '恢复进度', a.id)) +
                  note(
                    new Date(a.time).toLocaleString('zh-CN') +
                      ' · ' +
                      a.summary +
                      ' · ' +
                      E.records.format(a.bytes)
                  ) +
                  line(button('sim-drop', '删除存档', a.id, 'ec-link')) +
                  '</section>'
              )
              .join('') || note('尚未保存推演进度。')
          : note('读取中…')) +
        '</div>'
      );
    }
    views.simulation = (model, side) => {
      const b = primary();
      if (side)
        return b
          ? '<div class="ec-sim-body">' + R.inspector(b) + '</div>'
          : note('先运行推演，在这里对照最新读数。');
      if (st.running)
        return (
          '<div class="ec-lab-empty"><h2>正在推演</h2>' +
          note('已完成 ' + st.running.done + ' 局，计划 ' + st.running.total + ' 局') +
          line(button('sim-abort', '停止')) +
          '</div>'
        );
      if (st.tab === 'compare') return compare();
      if (st.tab === 'records') return records();
      if (st.tab === 'timeline' && b) return R.timeline(st, b);
      if (st.tab === 'timeline')
        return (
          '<div class="ec-lab-empty"><h2>还没有推演记录</h2>' +
          line(button('sim-run', startLabel(scenario()), '', 'ec-primary') + samples()) +
          '</div>'
        );
      return setup();
    };
    panels.simulation = () => {
      const b = primary();
      if (st.tab === 'timeline' && b)
        return {
          title: b.result.events[b.index]?.name || b.title,
          html:
            R.inspector(b) +
            line(button('sim-save', '保存进度') + button('sim-edit-run', '从这里干预')) +
            line(
              button('sim-restart', '从头重跑') + button('sim-reduce', st.reduce ? '开启动效' : '减少动效')
            )
        };
      if (st.tab === 'setup' && scenario()) return form({ k: 'ecScenarios', key: st.scenario });
      return {
        title: '推演方案',
        html:
          note('设置本次经营的局数、玩家策略、随机输入与观察条件。') +
          line(add('ecScenarios', '新建推演方案') + samples())
      };
    };
    panels['sim-detail'] = () => ({
      title: primary()?.result.events[primary().index]?.name || '本步明细',
      html: primary() ? R.inspector(primary()) : ''
    });
    function form(p) {
      const { k, key } = p,
        r = L.data(k, key) || p.seed || {};
      return {
        title: (key ? '编辑' : '新建') + E.labels[k],
        html:
          submit(
            'simRecord',
            S.editor(v, k, r, p.name === 'sim-form'),
            key ? '保存修改' : '添加' + E.labels[k]
          ) +
          (key
            ? line(
                button('trace', '使用位置', key, 'ec-link', category(k)) +
                  (root(k) ? button('sim-copy', '复制', key, '', category(k)) : '') +
                  button('sim-remove', '删除', key, 'ec-link', category(k))
              )
            : '')
      };
    }
    panels['sim-form'] = form;
    const addition = (k) => {
      if (!v.modelId) return L.create('ecModels');
      if (!root(k) && !scenario()) return addition('ecScenarios');
      if (k === 'ecDecisions' && !strategy()) return addition('ecStrategies');
      display('setup');
      const seed =
        {
          ecScenarios: { targetModelId: v.modelId, rounds: 1, seed: '1' },
          ecStrategies: { targetModelId: v.modelId, knowledge: 'known' },
          ecInputs: { distribution: 'fixed' },
          ecWatches: { metric: 'stock' },
          ecRoutes: { metric: 'duration' },
          ecSteps: { command: 'perform', placement: 'script', order: v.d.ecSteps.length + 1 }
        }[k] || {};
      open('sim-form', { k, seed });
    };
    function locate(k, key) {
      if (!S.groups[k]) return false;
      const row = L.data(k, key);
      if (row.scenarioId || k === 'ecScenarios') selectScenario(row.scenarioId || key);
      if (k === 'ecStrategies' || k === 'ecDecisions') {
        st.strategy = row.strategyId || key;
        if (strategy().targetModelId !== v.modelId) {
          changeModel(strategy().targetModelId);
          st.scenario = '';
        }
      }
      st.tab = 'setup';
      stop();
      L.go('simulation');
      open('sim-form', { k, key });
      return true;
    }
    const formContext = () => (panel() === 'sim-form' ? state.panel : { k: 'ecScenarios', key: st.scenario });
    forms.simRecord = (f, el) => {
      const { k, key } = formContext(),
        r = { id: key || uid() };
      const source = key ? L.data(k, key) : null;
      if (k === 'ecDecisions') r.strategyId = source?.strategyId ?? st.strategy;
      else if (!root(k)) r.scenarioId = source?.scenarioId ?? st.scenario;
      E.opFields.saveFields(v, el, r, k);
      if (k === 'ecSteps' && r.command === 'skip') r.placement = 'before';
      commit((s, d) => {
        const i = d[k].findIndex((a) => a.id === r.id);
        if (i < 0) d[k].push(r);
        else d[k][i] = r;
      }, '已保存' + E.labels[k]);
      if (k === 'ecScenarios') selectScenario(r.id);
      if (k === 'ecStrategies') st.strategy = r.id;
      display('setup', true);
    };
    function branchView(b) {
      return { ...v, sc: b.ctx.sc, s: b.snapshot, d: b.ctx.sc.d, modelId: b.ctx.sc.model.id };
    }
    right.addEventListener('change', (e) => {
      const el = e.target,
        f = el.closest('form[data-lab-form]');
      if (!f || !['simRecord', 'simIntervention'].includes(f.dataset.labForm)) return;
      if (!['command', 'placement', 'distribution', 'metric', 'style'].includes(el.name)) return;
      const changing = f.dataset.labForm === 'simIntervention',
        k = changing ? 'ecSteps' : formContext().k,
        r = {};
      const m = changing ? branchView(primary()) : v;
      E.opFields.saveFields(m, f, r, k);
      if (r.command === 'skip' && !changing) r.placement = 'before';
      const next = changing ? S.intervene(m, r) : S.editor(m, k, r);
      f.querySelector('[data-sim-fields]').outerHTML = next;
      f.elements.namedItem(el.name)?.focus({ preventScroll: true });
    });
    actions['sim-add'] = (_, el) => addition(el.dataset.k);
    actions['sim-edit'] = (id, el) => locate(el.dataset.k, id);
    actions['sim-pick'] = (id, el) => {
      if (el.dataset.k === 'ecScenarios') selectScenario(id);
      else st.strategy = id;
      display('setup', true);
    };
    actions['sim-copy'] = (key, el) => {
      const k = el.dataset.k;
      let id;
      commit((s, d) => {
        id = E.duplicateObject(d, k, key, L.data(k, key).name + ' 副本');
      }, '已创建独立副本');
      locate(k, id);
    };
    actions['sim-remove'] = (key, el) => {
      const k = el.dataset.k,
        r = L.data(k, key);
      const children = v.d[k] && E.contents(v.d).get(E.token(k, key))?.length;
      if (
        !confirm(
          '删除「' +
            E.display(v.sc.m, k, r) +
            '」' +
            (children ? '及其 ' + children + ' 条明细' : '') +
            '？已存档的历史记录会保留。'
        )
      )
        return;
      commit((s) => E.removeObject(s, k, key), '已删除' + E.labels[k] + '，可撤销');
      display('setup', true);
    };
    fields.simSearch = (el) => {
      st.search = el.value;
      library();
    };
    fields.simScenario = (el) => {
      selectScenario(el.value);
      display('setup', true);
    };
    fields.simStrategy = (el) => {
      st.strategy = el.value;
      display('setup', true);
    };
    actions['sim-example'] = () => host.importData(E.voyage());
    actions['sim-tab'] = (id) => display(id);
    actions['sim-page'] = (id) => {
      st.page = +id;
      redraw();
    };

    function jump(index, keepPlaying = false) {
      if (!keepPlaying) stop();
      const b = primary();
      if (!b?.result.last) return;
      b.index = Math.max(0, Math.min(b.result.events.length - 1, index));
      st.tab = 'timeline';
      state.panel = null;
      L.center();
      L.showInspector(true);
    }
    function destination(direction) {
      const b = primary(),
        events = b.result.events,
        e = events[b.index];
      let i = b.index;
      while (events[(i += direction)]) {
        const a = events[i];
        if (
          {
            event: true,
            action: a.id && a.status !== 'skipped',
            time: a.at !== e.at,
            stage: a.phase !== e.phase,
            round: a.round !== e.round,
            breakpoint: a.breakpoint
          }[st.stride]
        )
          return i;
      }
      return direction < 0 ? 0 : events.length - 1;
    }
    function play() {
      if (st.playing) {
        stop();
        L.center();
        return;
      }
      const b = primary();
      if (!b?.result.last) return;
      if (b.index >= b.result.events.length - 1) jump(0);
      K.playback?.start('economy', stop, () => L.center());
      st.playing = true;
      state.panel = null;
      L.center();
      const tick = () => {
        if (!st.playing || !active() || L.area.hidden || st.tab !== 'timeline' || primary() !== b)
          return stop();
        const pos = destination(1);
        let next = pos;
        for (let i = b.index + 1; i <= pos; i++)
          if (b.result.events[i].breakpoint) {
            next = i;
            break;
          }
        const halt = next === b.result.events.length - 1 || b.result.events[next].breakpoint;
        jump(next, !halt);
        if (st.playing) timer = setTimeout(tick, 700 / st.speed);
      };
      timer = setTimeout(tick, 600 / st.speed);
    }
    const runOptions = () => ({ strategyId: st.strategy });
    async function launch(entries, mode = 'timeline') {
      stop();
      state.panel = null;
      host.dismiss();
      const session = st,
        task = (st.running = {
          done: 0,
          total: entries.reduce((s, r) => s + (r.options.rounds || r.ctx.scenario.rounds || 1), 0)
        });
      let since = performance.now();
      const completed = [];
      try {
        for (const b of entries) {
          const runner = E.newExperiment(b.ctx, b.options);
          while (runner.next()) {
            task.done++;
            if (performance.now() - since > 65) {
              L.center();
              await new Promise((resolve) => setTimeout(resolve, 15));
              since = performance.now();
              if (st !== session || st.running !== task || !active()) return;
              if (task.cancel) {
                b.options = { ...b.options, stopAfter: runner.result.rounds.length };
                runner.result.stop = E.terminal('manual');
                break;
              }
            }
          }
          task.done++;
          const result = runner.result;
          const name = b.title || b.ctx.sc.m.ecStrategies.get(result.strategyId)?.name || b.ctx.scenario.name;
          const suffix = st.branches
            .concat(completed)
            .filter((a) => a.title === name || a.title.startsWith(name + ' · ')).length;
          const branch = {
            ...b,
            id: uid(),
            title: suffix ? name + ' · ' + (suffix + 1) : name,
            result,
            index: Math.min(result.events.length - 1, b.index ?? result.events.length - 1)
          };
          completed.push(branch);
          if (task.cancel) break;
          const q = result.stop.question;
          if (result.stop.kind === 'split' && q && !b.autoSplit) {
            for (const reply of ['yes', 'no'])
              entries.push({
                ...b,
                autoSplit: true,
                title: name + ' · ' + (reply === 'yes' ? '是' : '否'),
                options: { ...b.options, answers: { ...b.options.answers, [q.key]: reply } }
              });
            mode = 'compare';
          }
        }
      } finally {
        if (st === session && st.running === task) st.running = null;
      }
      if (st !== session || !active()) return;
      st.branches.push(...completed);
      st.current = completed.at(-1).id;
      display(mode, true);
    }
    function start(compare) {
      const q = scenario();
      if (!q) return addition('ecScenarios');
      const snapshot = E.records.copyDesign(v.s),
        ctx = E.prepareExperiment(snapshot, q.id);
      const found = (id) =>
        st.branches.find(
          (b) =>
            !b.old &&
            b.result.scenarioId === q.id &&
            b.options.strategyId === id &&
            Object.keys(b.options).length === 1 &&
            b.result.stop.kind !== 'manual'
        );
      const options = compare
        ? strategies()
            .filter((r) => !found(r.id))
            .map((r) => ({ strategyId: r.id }))
        : [runOptions()];
      if (!options.length) return display('compare');
      return launch(
        options.map((options) => ({ ctx, snapshot, options })),
        compare ? 'compare' : 'timeline'
      );
    }
    actions['sim-run'] = () => start(false);
    actions['sim-compare'] = () => start(true);
    actions['sim-abort'] = () => {
      if (st.running) st.running.cancel = true;
    };
    actions['sim-branch'] = (id, el) => {
      const b = st.branches.find((a) => a.id === id);
      if (!b) return;
      st.current = id;
      if (!b.old) {
        selectScenario(b.result.scenarioId);
        st.strategy = b.result.strategyId || '';
      }
      if (el.dataset.step !== undefined) b.index = Number(el.dataset.step);
      display('timeline', true);
    };
    actions['sim-forget'] = (id) => {
      const b = st.branches.find((a) => a.id === id);
      if (!b || !confirm('移除本次分支「' + b.title + '」？已保存的存档不受影响。')) return;
      st.branches = st.branches.filter((a) => a !== b);
      if (st.current === id) st.current = st.branches.at(-1)?.id;
      display('compare', true);
    };
    actions['sim-jump'] = (id) => jump(+id);
    actions['sim-step'] = (id) => jump(destination(+id));
    actions['sim-play'] = play;
    actions['sim-restart'] = () => {
      const b = primary();
      return launch([
        { ...b, options: { ...b.options, stopAfter: undefined }, title: b.title + ' · 重跑', index: 0 }
      ]);
    };
    actions['sim-reduce'] = () => {
      st.reduce = !st.reduce;
      redraw();
    };
    actions['sim-inspect'] = () => {
      stop();
      open('sim-detail');
    };
    actions['sim-watch'] = (id) => {
      stop();
      if (primary().old || !v.sc.m.ecWatches.has(id)) return open('sim-detail');
      open('sim-form', { k: 'ecWatches', key: id });
    };
    fields.simStride = (el) => {
      st.stride = el.value;
    };
    fields.simSpeed = (el) => {
      st.speed = +el.value;
    };
    fields.simRange = (el, ev) => {
      if (ev.type === 'input') {
        const e = primary().result.events[+el.value];
        if (e) el.nextElementSibling.textContent = R.time(e.at);
      } else {
        jump(+el.value);
        content.querySelector('[data-lab-field=simRange]')?.focus({ preventScroll: true });
      }
    };
    function fork(b, options, title, index) {
      return { ...b, options, title, index, parent: b.id };
    }
    actions['sim-answer'] = (answer) => {
      const b = primary(),
        q = b.result.stop.question;
      const list = answer === 'both' ? ['yes', 'no'] : [answer];
      return launch(
        list.map((value) =>
          fork(
            b,
            { ...b.options, answers: { ...b.options.answers, [q.key]: value } },
            q.name + ' · ' + (value === 'yes' ? '是' : '否')
          )
        ),
        list.length === 2 ? 'compare' : 'timeline'
      );
    };
    actions['sim-edit-run'] = () => {
      const b = primary();
      stop();
      if (!b?.result.last) return host.toast('尚无可干预的步骤');
      open('sim-intervention');
    };
    panels['sim-intervention'] = () => {
      const b = primary(),
        m = branchView(b);
      return {
        title: '从当前步骤干预',
        html:
          submit('simIntervention', S.intervene(m, { command: 'give' }), '新建分支') +
          note('「强制尝试」仍会检查库存、工具和可用空间。')
      };
    };
    forms.simIntervention = (f, el) => {
      const b = primary(),
        r = { id: uid() };
      E.opFields.saveFields(branchView(b), el, r, 'ecSteps');
      E.check(r.command !== 'skip', '请在推演方案里指定要跳过的规则');
      const name = r.name || E.controls[r.command];
      r.name = name;
      E.validateRow('ecSteps', { ...r, scenarioId: b.result.scenarioId, placement: 'index', eventIndex: 0 });
      const opt = E.forkCommands(b.result, b.options, b.index, r);
      return launch([fork(b, opt, name, b.index + 1)]);
    };
    const saveOptions = (options) => {
      const {
        strategyId,
        sample,
        seed,
        rounds,
        stopAfter,
        answers,
        commands,
        manual,
        planId,
        temporary,
        until,
        outcome
      } = options;
      return {
        strategyId,
        sample,
        seed,
        rounds,
        stopAfter,
        answers,
        commands,
        manual,
        planId,
        temporary: temporary && [...temporary],
        until,
        outcome
      };
    };
    panels['sim-save'] = () => {
      const b = primary();
      return {
        title: '保存进度',
        html:
          submit(
            'simSave',
            B.field('title', '存档名称', b.title, 'required autofocus') +
              note('记录本次推演依据、分支选择和回放位置。恢复时按存档的设计和种子重算。'),
            '保存到本机'
          ) +
          (!b.old && (b.options.commands?.length || Object.keys(b.options.answers || {}).length)
            ? line(button('sim-apply', '另存为推演方案'))
            : '')
      };
    };
    actions['sim-save'] = () => {
      stop();
      open('sim-save');
    };
    forms.simSave = async (f) => {
      const b = primary(),
        r = b.result;
      const data = {
        version: 1,
        design: b.snapshot,
        scenarioId: r.scenarioId,
        index: b.index,
        options: saveOptions(b.options),
        stats: r.stats,
        stop: r.stop,
        at: r.last?.at
      };
      const e = r.events[b.index],
        summary = e ? '第 ' + e.round + ' 局 · 第 ' + e.index + ' 步 · ' + R.time(e.at) : r.stop.reason;
      const meta = {
        id: uid(),
        kind: 'checkpoint',
        project: host.project(),
        name: raw(f, 'title'),
        summary,
        pinned: true
      };
      E.check(meta.name, '请填写存档名称');
      const saved = await E.records.save(meta, data);
      if (host.project() === meta.project && primary() === b) {
        st.records = null;
        L.close();
        host.toast('已保存进度 · ' + E.records.format(saved.bytes));
      }
    };
    actions['sim-apply'] = () => {
      const b = primary(),
        id = b.result.scenarioId;
      E.check(!b.old && L.data('ecScenarios', id), '原方案已变化，不能直接覆盖当前设计');
      let key;
      commit((s, d) => {
        key = E.duplicateObject(d, 'ecScenarios', id, b.title + ' · 干预');
        const q = d.ecScenarios.find((a) => a.id === key);
        if (b.options.strategyId) q.strategyId = b.options.strategyId;
        else delete q.strategyId;
        const original = d.ecSteps.filter((a) => a.scenarioId === id),
          copy = d.ecSteps.filter((a) => a.scenarioId === key);
        for (const cmd of b.options.commands || []) {
          const { intervention, ...row } = cmd;
          d.ecSteps.push({ ...row, id: uid(), scenarioId: key });
        }
        for (const event of b.result.events)
          if (event.question && event.manual === 'answer') {
            const row = copy[original.findIndex((a) => a.id === event.question.stepId)];
            E.check(row, '判断题已发生变化，无法保存为方案');
            const count = b.result.events.filter(
              (a) =>
                a.question?.stepId === event.question.stepId &&
                a.manual === 'answer' &&
                a.answer !== event.answer
            );
            E.check(!count.length, '同一问题在各局有不同回答，请按局次分别配置');
            row.manual = 'default';
            row.defaultAnswer = event.answer;
          }
      }, '已另存方案，原方案未改动');
      selectScenario(key);
      display('setup', true);
    };
    async function fetchRecords() {
      const project = host.project(),
        current = st;
      try {
        const rows = await E.records.list(project, 'checkpoint');
        if (st !== current || host.project() !== project) return;
        st.records = rows;
        st.storeError = '';
      } catch (e) {
        if (st !== current) return;
        st.storeError = '无法读取本机记录 · ' + e.message;
        st.records = [];
      }
      if (active() && st.tab === 'records') L.center();
    }
    actions['sim-records'] = fetchRecords;
    actions['sim-resume'] = async (id) => {
      const activeProject = host.project(),
        record = await E.records.meta(id);
      E.check(record?.kind === 'checkpoint' && record.project === activeProject, '存档不在当前工程中');
      const data = await E.records.load(id);
      if (activeProject !== host.project() || !active()) return;
      E.check(data.version === 1, '存档版本不受支持，请保留原记录');
      const snapshot = data.design,
        ctx = E.prepareExperiment(snapshot, data.scenarioId, data.options);
      const old = E.records.changed(v.s, snapshot, data.scenarioId);
      await launch([
        {
          snapshot,
          ctx,
          options: data.options,
          title: record.name,
          index: data.index,
          old
        }
      ]);
      const b = primary();
      if (!b) return;
      if (
        JSON.stringify(b.result.stats) !== JSON.stringify(data.stats) ||
        b.result.stop.kind !== data.stop.kind ||
        b.result.last?.at !== data.at
      ) {
        b.old = true;
        b.diverged = true;
        redraw();
        host.toast('本机重算与存档摘要不同，原存档已保留');
      } else host.toast('已恢复「' + record.name + '」');
    };
    actions['sim-drop'] = async (id) => {
      const r = st.records.find((a) => a.id === id);
      if (!r || !confirm('删除本机存档「' + r.name + '」和当时的设计？此操作无法撤销，当前工程不受影响。'))
        return;
      await E.records.remove(id);
      await fetchRecords();
    };
    hooks.push({
      sync,
      library,
      tools,
      locate,
      reset() {
        stop();
        st = initial();
      },
      switch() {
        stop();
        st.running = null;
      },
      suspend() {
        stop();
        st.running = null;
      },
      invalidate() {
        stop();
        st.running = null;
      },
      imported(c) {
        if (!c.included.ecScenarios?.size && !c.included.ecStrategies?.size) return;
        stop();
        v.view = 'simulation';
        st.tab = 'setup';
        if (c.included.ecScenarios?.size) selectScenario([...c.included.ecScenarios][0]);
        else st.strategy = [...c.included.ecStrategies][0];
      },
      mounted() {
        if (!active() || st.tab !== 'timeline') return;
        const list = content.querySelector('.ec-sim-list'),
          row = list?.querySelector('[aria-current=step]'),
          round = content.querySelector('.ec-sim-rounds [aria-pressed=true]');
        if (
          row &&
          (row.offsetTop < list.scrollTop ||
            row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
        )
          list.scrollTop = row.offsetTop - list.clientHeight / 2;
        if (round) round.parentElement.scrollLeft = round.offsetLeft - round.parentElement.clientWidth / 2;
      }
    });
    keyboard.push((e) => {
      if (
        !active() ||
        st.tab !== 'timeline' ||
        !primary()?.result.last ||
        e.target.closest('button,input,textarea,select,[contenteditable]') ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return false;
      if (![' ', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return false;
      e.preventDefault();
      if (e.key === ' ') play();
      else
        jump(
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? primary().result.last.position
              : destination(e.key === 'ArrowRight' ? 1 : -1)
        );
      return true;
    });
    L.replayExperiment = async (snapshot, scenarioId, options, title, index) => {
      const ctx = E.prepareExperiment(snapshot, scenarioId, options),
        old = E.records.changed(v.s, snapshot, scenarioId);
      if (!old) {
        selectScenario(scenarioId);
        if (options.strategyId) st.strategy = options.strategyId;
      }
      L.go('simulation');
      await launch([{ snapshot, ctx, options, title, index, old }]);
    };
  });
})();
