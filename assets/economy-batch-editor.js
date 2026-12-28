'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    U = E.experimentUI,
    T = E.tasks,
    R = E.records,
    { esc } = K;
  const { button, line, header, select, submit, note, details, nav, uid } = B;
  const tabs = { setup: '实验', queue: '任务', report: '分析', samples: '样本', audit: '检查' };
  const initial = () => ({
    tab: 'setup',
    batch: '',
    search: '',
    history: null,
    current: '',
    archive: null,
    filter: {},
    chart: 'trend',
    metric: 'wallet',
    statistic: 'p50',
    group: 'rule',
    x: 'seconds',
    page: 0
  });
  const options = (k) => ['ecBatches', 'ecCases'].includes(k);
  B.enums.experiments = '批量实验';
  B.desks.experiments = {
    model: true,
    matches: (c) => c.included.ecBatches?.size || c.included.ecCases?.size,
    bar: (v) =>
      '<div class="ec-tabs ec-batch-tabs">' +
      Object.entries(tabs)
        .map(([k, label]) => button('batch-tab', label, k, '', 'aria-pressed="' + (v.batch?.tab === k) + '"'))
        .join('') +
      '</div>'
  };
  B.parts.push((L) => {
    const {
      v,
      area,
      actions,
      panels,
      forms,
      fields,
      views,
      left,
      right,
      hooks,
      state,
      host,
      open,
      redraw,
      commit
    } = L;
    let st = initial(),
      timer;
    const active = () => v.view === 'experiments';
    const batch = () => L.data('ecBatches', st.batch);
    const tests = () => v.d.ecCases.filter((a) => a.batchId === st.batch);
    const source = () => st.archive?.payload;
    const m = () => st.history?.find((r) => r.id === st.current);
    function choose(id) {
      st.batch = id;
      const target = L.data('ecScenarios', batch()?.scenarioId)?.targetModelId;
      if (target && target !== v.modelId) L.changeModel(target);
    }
    function sync() {
      if (!active()) return;
      v.batch = st;
      if (!batch()) st.batch = v.d.ecBatches[0]?.id || '';
      if (st.checked !== K.playback.revision()) {
        st.checked = K.playback.revision();
        if (st.archive) st.old = R.changed(v.s, source().design, source().spec.scenarioId);
      }
      if (!st.history && !st.fetching) refresh();
    }
    function display(tab, full = false) {
      st.tab = tab;
      state.panel = null;
      host.dismiss();
      if (full) L.render(true);
      else redraw();
    }
    function library() {
      if (!active()) return false;
      if (!left.querySelector('[data-lab-field=batchSearch]'))
        left.innerHTML =
          '<div class="ec-search">' +
          B.input('batchSearch', '搜索实验和用例', st.search, 'type="search"') +
          '</div><div id="ec-list"></div>';
      const matches = (r) => r.name.toLowerCase().includes(st.search.trim().toLowerCase());
      const section = (label, rows, plus, action) =>
        '<section class="ec-lab-list">' +
        header(label + ' · ' + rows.length, plus) +
        rows
          .filter(matches)
          .slice(0, 100)
          .map((r) => U.row(action, r, r.id === st.batch || r.id === st.current))
          .join('') +
        '</section>';
      left.querySelector('#ec-list').innerHTML =
        section('独立实验', v.d.ecBatches, button('batch-new', '＋'), 'batch-pick') +
        section('验证用例', tests(), batch() ? button('batch-add-case', '＋') : '', 'batch-case') +
        section('本机任务', st.history || [], button('batch-tab', '全部', 'queue', 'ec-link'), 'batch-open');
      return true;
    }
    const tools = () =>
      active()
        ? (batch()
            ? select('batchChoose', '独立实验', B.pairs(v.d.ecBatches), st.batch) + U.mainButton(batch())
            : button('batch-new', '新建独立实验')) +
          '<span class="ec-fill"></span>' +
          U.sample()
        : null;
    async function refresh() {
      const current = st,
        project = host.project(),
        token = (current.fetching = {});
      try {
        const rows = await T.history(project);
        if (current !== st || current.fetching !== token || host.project() !== project) return;
        st.history = rows.filter((a) => a.engine === 'experiments').sort((a, b) => b.created - a.created);
        st.error = '';
      } catch (e) {
        if (current !== st) return;
        st.error = '无法读取本机记录 · ' + e.message;
        st.history = [];
      } finally {
        if (current.fetching === token) current.fetching = null;
      }
      if (active()) {
        library();
        if (st.tab === 'queue') L.center();
      }
    }
    function notify(meta) {
      if (meta.project !== host.project() || meta.engine !== 'experiments') return;
      st.history = [...(st.history || []).filter((a) => a.id !== meta.id)];
      if (meta.state !== 'deleted') st.history.push(meta);
      st.history.sort((a, b) => b.created - a.created);
      if (!active() || area.hidden) return;
      clearTimeout(timer);
      const update = () => {
        if (!active() || area.hidden) return;
        library();
        if (st.tab === 'queue') {
          const task = L.content.querySelector('[data-task="' + CSS.escape(meta.id) + '"]');
          if (!task || meta.state === 'deleted') L.center();
          else {
            const focus = task.contains(document.activeElement)
              ? document.activeElement.dataset.command
              : null;
            if (meta.state === 'running' && task.dataset.taskState === 'running') {
              task.querySelector('progress').value = meta.done;
              const block = document.createElement('template');
              block.innerHTML = U.task(meta, meta.id === st.current);
              const fresh = block.content.firstElementChild;
              task
                .querySelectorAll('.ec-batch-line')[1]
                .replaceWith(fresh.querySelectorAll('.ec-batch-line')[1]);
              if (!task.querySelector('[data-lab=batch-result]') && meta.done)
                task.querySelector('.ec-actions').replaceWith(fresh.querySelector('.ec-actions'));
            } else {
              task.outerHTML = U.task(meta, meta.id === st.current);
              if (focus)
                L.content
                  .querySelector(
                    '[data-task="' + CSS.escape(meta.id) + '"] [data-command="' + CSS.escape(focus) + '"]'
                  )
                  ?.focus({ preventScroll: true });
            }
          }
        }
      };
      const immediate = meta.state !== 'running' || Date.now() - (st.paint || 0) > 200;
      if (immediate) {
        st.paint = Date.now();
        update();
      } else timer = setTimeout(update, 205);
    }
    T.listen(notify);
    views.experiments = (_, side) => {
      if (side) return note('从批量实验主面板查看任务。');
      const b = batch();
      let html;
      if (st.tab === 'setup') html = U.setup(v, b, tests());
      else if (st.tab === 'queue') html = U.history(st);
      else if (st.tab === 'audit') html = U.audit?.(st, v, b, tests()) || '';
      else if (!st.archive)
        html =
          '<div class="ec-lab-empty"><h2>选择要查看的任务</h2>' +
          note('可以先查看计算中已完成的实验。') +
          line(button('batch-tab', '打开任务', 'queue') + (b ? U.mainButton(b) : U.sample())) +
          '</div>';
      else html = st.tab === 'samples' ? U.samples?.(st) || '' : U.report(st);
      return '<div class="ec-sim-body ec-batch-body" data-keep="batch-' + st.tab + '">' + html + '</div>';
    };
    panels.experiments = () => {
      const b = batch();
      if (['report', 'samples', 'audit'].includes(st.tab) && st.archive)
        return U.inspector?.(st) || { title: '启动时的条件', html: note(source().spec.name) };
      if (st.tab === 'queue')
        return {
          title: '任务记录',
          html:
            note('每次只计算一个任务。暂停后可以继续，也可以先运行下一个任务。') +
            note('归档包含启动时的设计和本地数据。删除任务会同时删除它的摘要和流水。')
        };
      if (!b) return { title: '独立实验', html: note('选择已有的推演方案，或打开经营风险示例。') };
      return {
        title: b.name,
        html:
          line(U.edit(b) + button('batch-add-case', '添加验证用例')) +
          tests()
            .map((t) =>
              B.details(
                t.name,
                note(U.testText(t)) +
                  line(button('batch-case', '编辑', t.id) + button('batch-test', '验证', t.id)),
                true
              )
            )
            .join('') +
          note('对照实验前先固定随机种子，避免把抽样差异当成参数影响。')
      };
    };
    function edit(k, key, initialRow) {
      if (!key && k === 'ecBatches' && !v.d.ecScenarios.length) {
        L.go('simulation');
        actions['sim-add']('', { dataset: { k: 'ecScenarios' } });
        return;
      }
      if (!key && k === 'ecCases' && !batch()) return edit('ecBatches');
      const r =
        initialRow ||
        L.data(k, key) ||
        (k === 'ecBatches'
          ? {
              scenarioId:
                v.d.ecScenarios.find((q) => q.targetModelId === v.modelId)?.id || v.d.ecScenarios[0]?.id,
              runs: 100
            }
          : {
              batchId: st.batch,
              kind: 'statistical',
              metric: 'interrupted',
              compare: 'le',
              target: 0.1,
              required: batch().runs,
              error: 0.03
            });
      open('batch-form', { k, key, r });
    }
    panels['batch-form'] = ({ k, key, r }) => ({
      title: (key ? '编辑' : '新建') + E.labels[k],
      html:
        submit('batchSave', U.editor(v, k, r), key ? '保存修改' : '添加') +
        (key ? line(button('batch-remove', '删除' + E.labels[k], key, 'ec-link', 'data-k="' + k + '"')) : '')
    });
    right.addEventListener('change', (e) => {
      const el = e.target,
        f = el.closest('[data-lab-form=batchSave]');
      if (!f || !['kind', 'metric', 'store', 'batchId', 'scenarioId'].includes(el.name)) return;
      const p = state.panel,
        r = U.formValues(v, f, p.k, p.r);
      if (['batchId', 'scenarioId'].includes(el.name))
        for (const k of ['strategyId', 'stockId', 'accountIds', 'acceptedIds', 'lowStock']) delete r[k];
      if (el.name === 'kind' && r.kind === 'seeded')
        r.seed ??= L.data('ecScenarios', L.data('ecBatches', r.batchId)?.scenarioId)?.seed || '1';
      p.r = r;
      f.querySelector('[data-experiment-fields]').outerHTML = U.editor(v, p.k, r);
      f.elements.namedItem(el.name)?.focus({ preventScroll: true });
    });
    forms.batchSave = (f, el) => {
      const p = state.panel,
        { k, key } = p;
      const r = U.formValues(v, el, k, p.r);
      r.id = key || uid();
      commit((s, d) => {
        const i = d[k].findIndex((a) => a.id === r.id);
        if (i < 0) d[k].push(r);
        else d[k][i] = r;
      }, '已保存' + E.labels[k]);
      choose(k === 'ecBatches' ? r.id : r.batchId);
      display('setup', true);
    };
    const pick = (id) => {
      choose(id);
      st.archive = null;
      st.current = '';
      display('setup', true);
    };
    fields.batchSearch = (el) => {
      st.search = el.value;
      library();
    };
    fields.batchChoose = (el) => pick(el.value);
    actions['batch-pick'] = pick;
    actions['batch-tab'] = (key) => {
      display(key);
      if (key === 'queue') return refresh();
    };
    actions['batch-refresh'] = refresh;
    actions['batch-example'] = () => host.importData(E.fleet());
    actions['batch-edit'] = (id) => edit('ecBatches', id);
    actions['batch-new'] = () => edit('ecBatches');
    actions['batch-case'] = (id) => edit('ecCases', id);
    actions['batch-add-case'] = () => edit('ecCases');
    actions['batch-copy'] = (id) => {
      const key = uid();
      commit((s, d) => {
        const b = d.ecBatches.find((a) => a.id === id);
        d.ecBatches.push({ ...structuredClone(b), name: b.name + ' 副本', id: key });
      }, '已复制独立实验');
      pick(key);
    };
    actions['batch-remove'] = (id, el) => {
      const k = el.dataset.k;
      if (!confirm('删除「' + L.data(k, id).name + '」？已保存任务仍可复查。')) return;
      commit((s) => E.removeObject(s, k, id), '已删除' + E.labels[k]);
      display('setup', true);
    };
    async function submitTask(design, spec, attributes) {
      const project = host.project(),
        current = st;
      const id = await T.submit(project, 'experiments', design, spec, attributes);
      if (!active() || st !== current || project !== host.project()) return;
      st.current = id;
      st.archive = null;
      display('queue', true);
      await refresh();
    }
    actions['batch-start'] = (id) => submitTask(v.s, L.data('ecBatches', id) || batch());
    actions['batch-test'] = (id) => {
      const test = L.data('ecCases', id);
      return submitTask(v.s, E.caseSpec(L.data('ecBatches', test.batchId), test), { test });
    };
    async function read(id, tab = 'report') {
      const current = st,
        project = host.project();
      const a = await T.read(id);
      if (current !== st || host.project() !== project || !active()) return;
      const { design, spec, attributes } = a.payload;
      st.archive = a;
      st.current = id;
      st.old = R.changed(v.s, design, spec.scenarioId);
      st.ctx = E.prepareExperiment(design, spec.scenarioId, E.experimentOptions(spec));
      st.checks = null;
      st.filter = {};
      st.page = 0;
      st.inspected = null;
      st.metric = st.ctx.sc.model.walletId ? 'wallet' : spec.stockId ? 'balance' : 'seconds';
      st.chart = 'trend';
      st.statistic = 'p50';
      st.group = 'rule';
      st.x = 'seconds';
      if (L.data('ecBatches', spec.id)) choose(spec.id);
      display(attributes?.test && tab === 'report' ? 'audit' : tab, true);
    }
    actions['batch-result'] = (id) => read(id);
    actions['batch-open'] = (id) => {
      st.current = id;
      if (m()?.done) return read(id);
      display('queue');
    };
    actions['batch-command'] = async (id, el) => {
      const cmd = el.dataset.command,
        entry = st.history.find((a) => a.id === id);
      if (!entry) return;
      if (cmd === 'archive') {
        const archive = await T.archive(id);
        K.archive.download(
          entry.name + '.economy-history.json',
          new Blob([JSON.stringify(archive)], { type: 'application/json' })
        );
        return;
      }
      if (cmd === 'rerun') {
        const { design, spec, attributes } = await R.load(id);
        return submitTask(design, spec, attributes);
      }
      if (
        cmd === 'delete' &&
        !confirm(
          '删除' +
            (entry.pinned ? '已保留的' : '') +
            '任务「' +
            entry.name +
            '」及其 ' +
            entry.kept +
            ' 份流水？将释放约 ' +
            R.format(entry.bytes) +
            '，此操作无法撤销。'
        )
      )
        return;
      if (cmd === 'cancel' && !confirm('取消任务？保留已完成的实验，取消后不能继续运行。')) return;
      await T.control(id, cmd);
      if (cmd === 'delete' && id === st.current) {
        st.current = '';
        st.archive = null;
      }
      await refresh();
    };
    actions['batch-stop'] = (stop) => {
      st.page = 0;
      st.filter = { stop, cohort: E.pendingStop(stop) ? 'incomplete' : 'any' };
      display('samples');
    };
    U.bind?.(L, { current: () => st, read, display, edit });
    hooks.push({
      sync,
      tools,
      library,
      locate(k, key, r) {
        if (!options(k)) return false;
        choose(k === 'ecBatches' ? key : r.batchId);
        st.tab = 'setup';
        L.go('experiments');
        edit(k, key);
        return true;
      },
      reset() {
        clearTimeout(timer);
        st = initial();
      },
      suspend() {
        clearTimeout(timer);
        st.history = null;
      },
      imported(c) {
        if (!c.included.ecBatches?.size && !c.included.ecCases?.size) return;
        v.view = 'experiments';
        st.tab = 'setup';
        st.archive = null;
        st.current = '';
        st.batch =
          [...c.included.ecBatches][0] || L.data('ecCases', [...c.included.ecCases][0])?.batchId || '';
      }
    });
  });
})();
