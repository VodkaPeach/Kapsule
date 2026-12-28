'use strict';
(() => {
  const E = window.EC,
    S = E.studyUI,
    T = E.tasks,
    R = E.records,
    X = window.WorkspaceIO,
    { check } = E;
  const cleanProof = (st) =>
    Object.assign(st, {
      proof: null,
      trial: null,
      trialId: '',
      jointWarning: '',
      applied: false,
      needsTrial: false,
      sceneBefore: null,
      sceneAfter: null
    });
  function example(v, t) {
    const permission = t.policy.write.find((a) => a.k === 'ecAdjustments' && a.field === 'value');
    const row = v.sc.m.ecAdjustments.get(permission?.id);
    if (!row || !t.studyId || !v.sc.m.ecStudies.has(t.studyId)) return;
    const bound = E.linearBoundary(v.s, t.studyId);
    const axis = v.d.ecAxes.find(
      (a) => a.studyId === t.studyId && E.identifier(E.targetOf(a)) === E.identifier(row)
    );
    if (!axis || !Number.isFinite(bound?.value)) return;
    return {
      type: 'kapsule-economy-reply',
      version: 1,
      taskId: t.id,
      source: '本地求解示例',
      analysis: '用公式边界取得候选值，请按实际入账再核对。',
      patch: { ...E.taskMaterial(t).response, ecAdjustments: [{ id: row.id, value: bound.value }] }
    };
  }
  const material = (v, st, task) => {
    st.request = task;
    st.material = E.taskMaterial(task);
    st.size = E.taskSize(task);
    st.example = example(v, task);
    st.report = '';
    st.copied = '';
  };
  function prepare(v, st, task) {
    cleanProof(st);
    material(v, st, task);
    Object.assign(st, { proposal: null, problem: null, draft: '', changes: [], page: 0, missing: null });
    recheck(v, st);
  }
  function inspect(v, st, options = {}, keep = false) {
    if (!keep) cleanProof(st);
    Object.assign(st, { problem: null, report: '', copied: '' });
    try {
      const p = E.previewProposal(v.s, st.request, st.draft, options);
      st.proposal = p;
      st.changes = p.changes;
      st.missing = null;
      if (st.proof) st.needsTrial = !!st.jointWarning || !p.allowed || p.basis !== st.trial.basis;
    } catch (e) {
      st.proposal = null;
      st.problem = e;
      if (st.proof) st.needsTrial = true;
    }
  }
  function recheck(v, st) {
    if (!st.request) return;
    st.missing = null;
    try {
      st.changes = E.changedInputs(v.s, st.request);
      if (st.proposal) inspect(v, st, st.proposal.options, true);
      if (st.applied && st.trial && E.taskBasis(E.taskContext(v.s, st.request.origin)) === st.trial.basis)
        st.applied = false;
    } catch (e) {
      st.missing = e.message;
      st.needsTrial = true;
    }
  }
  function readTrial(v, st, a) {
    const { design, spec, attributes } = a.payload;
    const { task, raw, options } = attributes;
    const p = E.previewProposal(design, task, raw, options);
    const proof = E.trialEvidence(design, p, spec, a.rows);
    prepare(v, st, task);
    st.draft = typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
    const batch = spec.groups[0]?.spec;
    const scene = (s) =>
      batch
        ? E.prepareExperiment(s, batch.scenarioId, E.experimentOptions(batch)).sc
        : E.scene(s, null, null, true);
    st.sceneBefore = scene(design);
    st.sceneAfter = scene(p.candidate);
    st.proof = proof;
    st.trial = p;
    st.trialId = a.meta.id;
    st.jointWarning = a.jointWarning;
    inspect(v, st, p.options, true);
    if (st.requests.find((r) => r.id === task.id)?.revision !== task.revision) st.needsTrial = true;
  }
  function bindRequests(L, api) {
    const { current, show, refresh, valid, start } = api;
    const { actions, forms, fields, panels, v, host, open, commit, content } = L;
    async function store(t, expected) {
      const st = current(),
        project = host.project();
      await R.save(
        {
          kind: 'request',
          id: t.id,
          project,
          name: t.origin.name,
          created: t.created,
          revision: t.revision,
          pinned: true
        },
        t,
        [],
        expected
      );
      if (!valid(st, project)) return false;
      await refresh();
      return valid(st, project);
    }
    function select(task) {
      prepare(v, current(), task);
      show('request', true);
    }
    function showChanges() {
      const st = current();
      show('request');
      const el = content.querySelector(
        st.proof ? '.ec-request-verdict' : '.ec-request-preview, .ec-request-errors'
      );
      if (el && el.getBoundingClientRect().top > content.getBoundingClientRect().bottom - 90)
        el.scrollIntoView({ block: 'start' });
    }
    async function replace(task, inspectAgain = false) {
      const st = current(),
        p = st.proposal;
      if (!(await store(task, st.request.revision))) return;
      if (!inspectAgain) return select(task);
      material(v, st, task);
      inspect(v, st, p.options);
      showChanges();
    }
    S.bindAuthor(L, { ...api, store, select });
    E.openTask = id => {
      L.go('studies');
      return id ? actions['request-open'](id) : actions['study-request']();
    };
    actions['request-open'] = async (id) => {
      const st = current(),
        project = host.project();
      const t = await R.load(id);
      if (valid(st, project)) select(t);
    };
    actions['request-delete'] = async (id) => {
      const st = current(),
        project = host.project();
      const t = st.requests.find((r) => r.id === id);
      if (!t || !confirm('删除本机任务「' + t.name + '」和附加资料？历史试算会保留当时的任务内容。')) return;
      await R.remove(id);
      if (!valid(st, project)) return;
      if (st.request?.id === id) {
        cleanProof(st);
        st.request = null;
      }
      await refresh();
      show('request');
    };
    const copy = async (text) => {
      const st = current();
      try {
        await navigator.clipboard.writeText(text);
        host.toast('已复制');
      } catch {
        st.copied = text;
        show('request');
        const field = content.querySelector('[name=copy]');
        field?.focus();
        field?.select();
      }
    };
    actions['request-copy'] = () => copy(JSON.stringify(current().material, null, 2));
    actions['request-download'] = () =>
      S.download(current().request.origin.name + '.economy-task', current().material);
    actions['request-copy-proof'] = () => copy(JSON.stringify(E.trialMaterial(current().proof), null, 2));
    actions['request-results'] = () =>
      S.download(current().request.origin.name + '.comparison', E.trialMaterial(current().proof));
    actions['request-copy-errors'] = () => {
      const st = current();
      const text = JSON.stringify(E.proposalError(st.request, st.problem || st.proposal, st.proof), null, 2);
      st.report = text;
      show('request');
      return copy(text);
    };
    actions['request-attach'] = async () => {
      await refresh();
      open('request-attach');
    };
    panels['request-attach'] = () => S.attachment(current());
    forms.requestAttachment = async (f) => {
      const st = current(),
        project = host.project(),
        key = f.get('result');
      let a;
      if (key === 'result') a = E.studyMaterial(st.ctx, st.archive.rows, st.row);
      else if (key === 'proof') a = E.trialMaterial(st.proof);
      else {
        const { payload, rows } = await T.read(key);
        if (!valid(st, project)) return;
        a = E.analysisMaterial(payload.design, payload.spec, rows, {
          samples: f.get('samples'),
          detail: f.has('detail'),
          checks: f.has('checks')
        });
      }
      return replace(E.withMaterial(st.request, a));
    };
    actions['request-drop-file'] = (key) => {
      const task = structuredClone(current().request);
      task.attachments.splice(Number(key), 1);
      task.revision++;
      return replace(task);
    };
    actions['request-note'] = () => {
      const st = current(),
        task = structuredClone(st.request);
      check(st.draft.trim(), '请填写外部返回的分析');
      (task.notes ??= []).push({ text: st.draft, at: Date.now() });
      task.revision++;
      return replace(task);
    };
    fields.requestDraft = (el) => {
      const st = current();
      if (st.draft === el.value) return;
      st.draft = el.value;
      // Outdated controls must disappear immediately, without interrupting paste or IME composition.
      st.proposal = null;
      st.problem = null;
      st.page = 0;
      cleanProof(st);
      for (const node of content.querySelectorAll(
        '.ec-request-preview,.ec-request-verdict,.ec-request-errors'
      ))
        node.remove();
    };
    actions['request-file'] = () => content.querySelector('[data-lab-field=requestFile]').click();
    fields.requestFile = async (el, e) => {
      if (e.type !== 'change' || !el.files?.length) return;
      const st = current(),
        task = st.request,
        project = host.project();
      const file = el.files[0];
      el.value = '';
      const text = await file.text();
      if (!valid(st, project) || st.request !== task || !el.isConnected) return;
      st.draft = text;
      st.page = 0;
      inspect(v, st);
      showChanges();
    };
    actions['request-sample'] = () => {
      const st = current();
      st.draft = JSON.stringify(st.example, null, 2);
      inspect(v, st);
      showChanges();
    };
    actions['request-inspect'] = () => {
      const st = current();
      st.draft = content.querySelector('[name=reply]').value.trim();
      st.page = 0;
      inspect(v, st);
      if (st.proposal) K.taskJournal.write(host.project(),'economy',st.request.id,{status:'review'});
      showChanges();
    };
    const revise = (fn) => {
      const st = current(),
        p = st.proposal;
      const o = structuredClone(p.options);
      o.selected ??= p.operations.map((a) => a.key);
      fn(p, o);
      inspect(v, st, o);
      showChanges();
    };
    actions['request-page'] = (id) => {
      current().page = Number(id);
      show('request');
    };
    actions['request-reject-blocked'] = () =>
      revise((p, o) => {
        o.selected = p.chosen.filter((a) => a.permitted).map((a) => a.key);
      });
    actions['request-toggle'] = (id) =>
      revise((p, o) => {
        const key = p.operations[id].key,
          list = new Set(o.selected);
        if (!list.delete(key)) list.add(key);
        o.selected = [...list];
      });
    actions['request-group'] = (k, el) =>
      revise((p, o) => {
        const selected = new Set(o.selected);
        o.selected = p.operations
          .filter((a) => (!k || a.k === k ? el.dataset.mode === 'select' : selected.has(a.key)))
          .map((a) => a.key);
      });
    actions['request-value'] = (id, el) =>
      revise((p, o) => {
        const op = p.operations[id],
          raw = el.closest('.ec-request-op').querySelector('[data-value]').value;
        let value = raw;
        if (typeof (op.value ?? op.current) !== 'string') {
          try {
            value = JSON.parse(raw);
          } catch {
            throw Error('请填写与原字段同类型的值');
          }
        }
        (o.overrides ??= {})[op.key] = value;
      });
    actions['request-allow'] = (id) => {
      const st = current(),
        a = st.proposal.operations[id];
      const name = a.action === 'add' ? '新增所有' + E.labels[a.k] : S.permissionName(v.sc.m, a);
      if (
        !confirm(
          '允许本任务' + S.permissionActions[a.action].replace('允许', '') + '「' + name + '」并重新检查？'
        )
      )
        return;
      return replace(E.extendAITask(st.request, a), true);
    };
    fields.requestDecision = (el) =>
      revise((p, o) => {
        (o.decisions ??= {})[p.conflicts[el.dataset.conflict].t] = el.value;
      });
    async function latest(st) {
      await K.taskJournal.check(host.project(),'economy',st.request.id);
      const meta = await R.meta(st.request.id);
      check(
        st === current() && meta?.project === host.project() && meta.revision === st.request.revision,
        '任务已删除或权限已更新，请打开最新任务重新检查'
      );
    }
    actions['request-trial'] = async () => {
      const st = current();
      await latest(st);
      inspect(v, st, st.proposal.options);
      const p = st.proposal;
      if (!p?.allowed) {
        showChanges();
        return;
      }
      return start(v.s, 'comparisons', E.trialSpec(v.s, p.task), {
        task: p.task,
        raw: p.raw,
        options: p.options,
        candidate: R.copyDesign(p.candidate)
      });
    };
    actions['request-replay'] = (side) => {
      const st = current(),
        p = st.proof,
        b = p.spec.groups[0].spec;
      return L.replayExperiment(
        (side === 'left' ? st.sceneBefore : st.sceneAfter).s,
        b.scenarioId,
        E.experimentOptions(b, p.sample),
        (side === 'left' ? '试算前' : '候选') + ' · 样本 ' + p.sample,
        p.first.position
      );
    };
    actions['request-apply'] = async () => {
      const st = current();
      check(!st.jointWarning, st.jointWarning);
      await latest(st);
      const next = E.applyProposal(v.s, st.proposal, st.proof, {
        acknowledge: content.querySelector('[name=acknowledge]')?.checked
      });
      commit(
        (s) => {
          s.snapshots = next.snapshots;
          s.exchange = next.exchange;
          s.economy = next.economy;
        },
        '已保存采纳前快照，可整次撤销',
        { exchange: true }
      );
      const p = st.proposal, index = E.byId(next);
      const changes = (p.local || p.chosen).map(a => {
        const row = index[a.k]?.get(a.id);
        return { ...a, title: row ? E.display(index, a.k, row) : a.id };
      });
      await K.taskJournal.finish(host.project(), 'economy', p.task.id, changes,
        p.chosen.length < p.operations.length);
      st.applied = true;
      show('request', true);
    };
  }
  Object.assign(S, { bindRequests, recheck, readTrial });
})();
