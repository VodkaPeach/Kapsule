'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    S = E.studyUI,
    U = E.experimentUI,
    T = E.tasks,
    R = E.records,
    { esc } = K;
  const { button, select, header, note, line, submit, uid } = B;
  const tabs = { setup: '参数', results: '结果', compare: '对照', request: 'AI 任务', queue: '记录' };
  const own = (k) => ['ecStudies', 'ecAxes', 'ecGoals'].includes(k);
  const initial = () => ({
    tab: 'setup',
    id: '',
    search: '',
    current: '',
    history: null,
    requests: [],
    draft: '',
    scope: {},
    page: 0,
    filters: {},
    x: 0,
    y: 1,
    sample: 1
  });
  B.enums.studies = '参数实验';
  B.desks.studies = {
    model: true,
    matches: (c) => Object.keys(c.included).some((k) => own(k) && c.included[k].size),
    bar: (v) =>
      '<div class="ec-tabs ec-batch-tabs ec-study-tabs">' +
      Object.entries(tabs)
        .map(([key, label]) =>
          button('study-tab', label, key, '', 'aria-pressed="' + (v.study?.tab === key) + '"')
        )
        .join('') +
      '</div>'
  };
  S.download = (name, object) =>
    K.archive.download(
      name + '.json',
      new Blob([JSON.stringify(object, null, 2)], { type: 'application/json' })
    );
  B.parts.push((L) => {
    const {
      v,
      area,
      left,
      right,
      host,
      hooks,
      actions,
      panels,
      forms,
      views,
      fields,
      redraw,
      commit,
      open,
      state
    } = L;
    let st = initial(),
      timer;
    const active = () => v.view === 'studies';
    const valid = (state, project) => st === state && host.project() === project;
    const meta = (id) => st.history?.find((a) => a.id === id);
    const show = (tab, full = false) => {
      st.tab = tab;
      state.panel = null;
      host.dismiss();
      if (full) L.render(true);
      else redraw();
    };
    function sync() {
      if (!active()) return;
      v.study = st;
      if (!L.data('ecStudies', st.id)) st.id = v.d.ecStudies[0]?.id || '';
      if (st.checked !== K.playback.revision() || st.setup?.study?.id !== (st.id || undefined)) {
        st.checked = K.playback.revision();
        st.setup = S.preview(v, st);
        if (st.archive) st.old = R.changed(v.s, st.archive.payload.design, st.ctx.batch?.scenarioId || '');
        S.recheck?.(v, st);
      }
      if (!st.history && !st.fetching) refresh();
    }
    function library() {
      if (!active()) return false;
      if (!left.querySelector('[data-lab-field=studySearch]'))
        left.innerHTML =
          '<div class="ec-search">' +
          B.input('studySearch', '搜索实验和任务', st.search, 'type="search"') +
          '</div><div id="ec-list"></div>';
      const section = (title, rows, plus, action, chosen) =>
        '<section class="ec-lab-list">' +
        header(title + ' · ' + rows.length, plus) +
        rows
          .filter((r) => r.name.toLowerCase().includes(st.search.trim().toLowerCase()))
          .slice(0, 100)
          .map((r) => U.row(action, r, r.id === chosen))
          .join('') +
        '</section>';
      left.querySelector('#ec-list').innerHTML =
        section('参数实验', v.d.ecStudies, button('study-new', '＋'), 'study-pick', st.id) +
        section('AI 任务', st.requests, button('study-request', '＋'), 'request-open', st.request?.id) +
        section(
          '本机记录',
          st.history || [],
          button('study-tab', '全部', 'queue', 'ec-link'),
          'study-open',
          st.current
        );
      return true;
    }
    const tools = () =>
      active()
        ? (st.id
            ? select('studyChoose', '选择参数实验', B.pairs(v.d.ecStudies), st.id) +
              (st.setup.ctx ? S.launch() : '')
            : button('study-new', '新建实验')) +
          '<span class="ec-fill"></span>' +
          S.sample()
        : null;
    const queue = () =>
      header(
        '实验与候选试算 · ' + (st.history?.length || 0),
        button('study-refresh', '刷新', '', 'ec-link')
      ) +
      (st.error
        ? note(st.error)
        : !st.history
          ? note('正在读取记录…')
          : !st.history.length
            ? note('还没有运行记录。')
            : note(
                '本机约占 ' +
                  R.format(st.history.reduce((n, a) => n + a.bytes, 0)) +
                  '。暂停或重开后可以从已完成的组合继续。'
              ) + st.history.map((m) => U.task(m, m.id === st.current, 'study')).join(''));
    async function refresh() {
      const current = st,
        project = host.project(),
        token = (current.fetching = {});
      try {
        const [history, list] = await Promise.all([T.history(project), R.list(project, 'request')]);
        if (!valid(current, project) || token !== current.fetching) return;
        st.history = history
          .filter((a) => ['studies', 'comparisons'].includes(a.engine))
          .sort((a, b) => b.created - a.created);
        st.requests = list.sort((a, b) => b.time - a.time);
        st.runs = history
          .filter((a) => a.engine === 'experiments' && a.done)
          .sort((a, b) => b.created - a.created);
        st.error = '';
      } catch (e) {
        if (!valid(current, project)) return;
        st.error = '无法读取记录 · ' + e.message;
        st.history = [];
      } finally {
        if (current.fetching === token) current.fetching = null;
      }
      if (active()) {
        library();
        if (st.tab === 'queue') L.center();
      }
    }
    function notify(m) {
      if (m.project !== host.project() || !['studies', 'comparisons'].includes(m.engine)) return;
      st.history = (st.history || []).filter((a) => a.id !== m.id);
      if (m.state !== 'deleted') st.history.push(m);
      st.history.sort((a, b) => b.created - a.created);
      if (!active() || area.hidden) return;
      clearTimeout(timer);
      if (m.state === 'done' && st.openOnFinish === m.id && st.tab === 'queue' && !state.panel) {
        st.openOnFinish = '';
        read(m.id).catch((e) => host.toast(e.message));
        return;
      }
      const update = () => {
        if (!active() || area.hidden) return;
        library();
        if (st.tab !== 'queue') return;
        const el = L.content.querySelector('[data-task="' + CSS.escape(m.id) + '"]');
        if (!el || m.state === 'deleted') return L.center();
        if (m.state === 'running' && el.dataset.taskState === 'running' && el.querySelector('progress')) {
          el.querySelector('progress').value = m.done;
          const box = document.createElement('template');
          box.innerHTML = U.task(m, true, 'study');
          el.querySelectorAll('.ec-batch-line')[1].replaceWith(
            box.content.querySelectorAll('.ec-batch-line')[1]
          );
          if (!el.querySelector('[data-lab=study-result]') && m.done)
            el.querySelector('.ec-actions').replaceWith(box.content.querySelector('.ec-actions'));
        } else el.outerHTML = U.task(m, m.id === st.current, 'study');
      };
      if (m.state !== 'running' || Date.now() - (st.paint || 0) > 180) {
        st.paint = Date.now();
        update();
      } else timer = setTimeout(update, 185);
    }
    T.listen(notify);
    async function start(design, engine, spec, attributes = {}) {
      const current = st,
        project = host.project();
      const id = await T.submit(project, engine, design, spec, attributes);
      if (!active() || !valid(current, project)) return;
      st.current = id;
      st.openOnFinish = id;
      show('queue', true);
      if (meta(id)?.state === 'done') return read(id);
    }
    async function read(id) {
      const current = st,
        project = host.project();
      const mark = (st.pending = {});
      const a = await T.read(id);
      if (!active() || !valid(current, project) || st.pending !== mark) return;
      const { design, spec, engine } = a.payload;
      st.openOnFinish = '';
      st.current = id;
      if (engine === 'comparisons') {
        E.check(a.meta.done === a.meta.total, '本地对照尚未完成');
        S.readTrial(v, st, a);
        show('request', true);
        return;
      }
      const ctx = E.prepareStudy(design, spec.studyId),
        summary = E.studySummary(ctx, a.rows);
      if (L.data('ecStudies', spec.studyId)) st.id = spec.studyId;
      st.archive = a;
      st.ctx = ctx;
      st.summary = summary;
      st.old = R.changed(v.s, design, ctx.batch?.scenarioId || '');
      st.metric = a.rows.some((r) => r.valid && r.metrics.profit != null)
        ? 'profit'
        : 'goal:' + ctx.goals[0].id;
      st.x = 0;
      st.y = 1;
      st.page = 0;
      st.filters = { values: {} };
      st.row = summary.best;
      st.comparison = null;
      st.sample = 1;
      st.base = null;
      show('results', true);
    }
    const pick = (id) => {
      st.id = id;
      st.archive = null;
      st.current = '';
      st.openOnFinish = '';
      st.comparison = null;
      st.row = null;
      show('setup', true);
    };
    const edit = (k, key) => {
      const r =
        L.data(k, key) ||
        (k === 'ecStudies'
          ? { mode: 'grid' }
          : k === 'ecAxes'
            ? { studyId: st.id }
            : { studyId: st.id, direction: 'ge' });
      open('study-form', { k, key, r });
    };
    actions['study-new'] = () => edit('ecStudies');
    actions['study-edit'] = (key, el) => edit(el.dataset.k, key);
    actions['study-copy'] = (id) => {
      let next;
      commit((s, d) => {
        next = E.duplicateObject(d, 'ecStudies', id, L.data('ecStudies', id).name + ' 副本');
      }, '已复制实验条件、参数和目标');
      pick(next);
    };
    panels['study-form'] = (p) => ({
      title: (p.key ? '编辑' : '新建') + E.labels[p.k],
      html:
        submit('studySave', S.editor(v, p), p.key ? '保存修改' : '添加') +
        (p.key
          ? line(button('study-delete', '删除' + E.labels[p.k], p.key, 'ec-link', 'data-k="' + p.k + '"'))
          : '')
    });
    right.addEventListener('change', (e) => {
      const el = e.target,
        f = el.closest('[data-lab-form=studySave]');
      if (!f || !['kind', 'locked', 'from', 'direction', 'metric', 'mode'].includes(el.name)) return;
      const p = state.panel;
      p.r = S.readStudy(v, p, new FormData(f));
      p.kind = f.elements.namedItem('kind')?.value;
      p.metric = f.elements.namedItem('from')?.value === 'metric';
      f.querySelector('[data-study-fields]').outerHTML = S.editor(v, p);
      f.elements.namedItem(el.name)?.focus({ preventScroll: true });
    });
    forms.studySave = (f) => {
      const p = state.panel,
        k = p.k,
        r = S.readStudy(v, p, f);
      r.id = p.key || uid();
      commit((s, d) => {
        if (!p.key) d[k].push(r);
        else d[k][d[k].findIndex((a) => a.id === r.id)] = r;
      }, '已保存' + E.labels[k]);
      pick(k === 'ecStudies' ? r.id : r.studyId);
    };
    actions['study-delete'] = (id, el) => {
      const k = el.dataset.k;
      if (
        !confirm(
          '删除' + E.labels[k] + '「' + E.display(v.sc.m, k, L.data(k, id)) + '」？已运行的记录仍会保留。'
        )
      )
        return;
      commit((s) => E.removeObject(s, k, id), '已删除' + E.labels[k]);
      pick(st.id);
    };
    fields.studyChoose = (el) => pick(el.value);
    fields.studySearch = (el) => {
      st.search = el.value;
      library();
    };
    actions['study-pick'] = pick;
    actions['study-example'] = () => host.importData(E.searchSample());
    actions['study-run'] = () => start(v.s, 'studies', E.prepareStudy(v.s, st.id).spec);
    actions['study-tab'] = (tab) => {
      st.openOnFinish = '';
      st.pending = null;
      if (tab === 'compare' && !st.comparison && st.row) S.chooseComparison(st, st.row);
      show(tab);
      if (tab === 'queue') return refresh();
    };
    actions['study-refresh'] = refresh;
    actions['study-open'] = (id) =>
      meta(id)?.done && (meta(id).engine === 'studies' || meta(id).state === 'done')
        ? read(id)
        : show('queue');
    actions['study-result'] = read;
    actions['study-command'] = async (id, el) => {
      const m = meta(id),
        cmd = el.dataset.command,
        project = host.project(),
        current = st;
      if (!m) return;
      if (cmd === 'archive') return S.download(m.name + '.economy-history', await T.archive(id));
      if (cmd === 'rerun') {
        const payload = await R.load(id);
        if (valid(current, project))
          return start(payload.design, payload.engine, payload.spec, payload.attributes);
        return;
      }
      if (
        cmd === 'delete' &&
        !confirm(
          '删除' +
            (m.pinned ? '已保留的' : '') +
            '「' +
            m.name +
            '」及其试算依据？将释放约 ' +
            R.format(m.bytes) +
            '，无法撤销。'
        )
      )
        return;
      if (cmd === 'cancel' && !confirm('取消这次任务并保留已完成的部分？取消后无法继续。')) return;
      if (cmd === 'resume') st.openOnFinish = id;
      await T.control(id, cmd);
      if (!valid(current, project)) return;
      if (cmd === 'delete') {
        if (st.archive?.meta.id === id) {
          st.archive = null;
          st.comparison = null;
          st.row = null;
        }
        if (st.current === id) st.current = '';
        if (st.trialId === id) {
          st.trialId = '';
          st.proof = null;
        }
      }
      await refresh();
    };
    const waiting = () =>
      S.hint(
        '选择一次参数实验',
        '可以查看历史记录，也可以从当前设置开始。',
        button('study-tab', '查看记录', 'queue') + button('study-tab', '设置参数', 'setup')
      );
    views.studies = (_, side) => {
      if (side) return note('从参数实验主面板查看。');
      const html =
        st.tab === 'setup'
          ? S.setup(v, st)
          : st.tab === 'queue'
            ? queue()
            : st.tab === 'request'
              ? S.requestView(v, st)
              : st.archive && st.tab === 'results'
                ? S.results(st)
                : st.archive && st.comparison
                  ? S.compare(st)
                  : waiting();
      return (
        '<div class="ec-sim-body ec-batch-body ec-study-body" data-keep="study-' +
        st.tab +
        '">' +
        (['results', 'compare'].includes(st.tab) && st.archive?.jointWarning ? note(st.archive.jointWarning) : '') +
        html +
        '</div>'
      );
    };
    panels.studies = () => {
      if (st.tab === 'queue')
        return {
          title: '本机记录',
          html: note('每次计算一项任务，旧结果可以随时查看。已保存的归档包含当时的设计、参数和本地数据。')
        };
      if (st.tab === 'request') return S.requestPanel(v, st);
      if (['results', 'compare'].includes(st.tab) && st.archive) return S.resultPanel(st);
      return S.setupPanel(v, st);
    };
    const api = { current: () => st, show, valid, refresh, start, pick, read };
    S.bindResults(L, api);
    S.bindComparison(L, api);
    S.bindRequests?.(L, api);
    hooks.push({
      sync,
      library,
      tools,
      locate(k, id, r) {
        if (!own(k)) return false;
        st.id = k === 'ecStudies' ? id : r.studyId;
        st.tab = 'setup';
        L.go('studies');
        edit(k, id);
        return true;
      },
      imported(c) {
        if (!B.desks.studies.matches(c)) return;
        v.view = 'studies';
        st = initial();
        st.id =
          [...c.included.ecStudies][0] ||
          ['ecAxes', 'ecGoals'].map((k) => L.data(k, [...c.included[k]][0])?.studyId).find(Boolean);
      },
      invalidate() {
        st.checked = null;
      },
      reset() {
        clearTimeout(timer);
        st = initial();
      },
      suspend() {
        clearTimeout(timer);
        st.checked = null;
        st.history = null;
        st.pending = null;
        st.openOnFinish = '';
      }
    });
  });
})();
