'use strict';
(() => {
  const E = window.EC,
    U = E.ui,
    F = E.forms,
    { uid } = window.WorkspaceIO;
  const at = (id) => document.getElementById(id);
  const narrow = () => matchMedia('(max-width:960px)').matches;
  const isField = (e) => e?.matches('input,textarea,select,[contenteditable]');
  E.createEditor = (host) => {
    const area = at('economy-area'),
      tools = at('economy-tools'),
      left = at('ec-left'),
      right = at('ec-right');
    const bar = at('ec-bar'),
      stage = at('ec-stage'),
      content = at('ec-content'),
      playback = at('ec-playback');
    const start = () => ({
      modelId: null,
      filters: {},
      view: 'flow',
      library: 'items',
      query: '',
      speed: 1,
      idx: 0,
      sel: null,
      edit: null,
      temporary: new Map(),
      connect: null,
      expression: null,
      pending: null,
      dirty: false,
      draftId: null,
      afterCreate: null,
      playing: false,
      limits: new Map(),
      tableLimit: 150,
      back: null
    });
    const v = start(),
      graph = E.diagram(v, stage, at('ec-scene'), at('ec-zoom'));
    const lab = E.createLab({
      v,
      host,
      area,
      tools,
      left,
      right,
      content,
      bar,
      stage,
      playback,
      graph,
      narrow,
      render,
      changeModel: (id) => {
        setModel(id);
        calculate();
      },
      refresh: () => {
        calculate();
        render();
      },
      pause,
      showInspector,
      showLibrary,
      central,
      discard,
      save,
      pick,
      create,
      guard
    });
    let timer;
    function pause() {
      K.playback?.end(pause);
      clearTimeout(timer);
      v.playing = false;
    }
    function clearEdit(keepDraft = false) {
      if (v.draftId && !keepDraft) host.drafts.remove(v.draftId);
      v.draftId = null;
      F.closeSuggestions(v);
      v.edit = null;
      v.pending = null;
      v.expression = null;
      v.dirty = false;
      v.afterCreate = null;
    }
    function discard() {
      if (v.dirty && !confirm('还有未保存的表单内容。放弃本次修改？')) return false;
      clearEdit();
      return true;
    }
    function reset() {
      pause();
      heldRun = null;
      previewTrial=null;
      Object.assign(v, start());
      graph.reset();
      lab.reset();
    }
    let previewTrial, heldRun;
    function trial() {
      if (v.run && !v.runChanged)
        return { run: v.run, temporary: new Map(v.temporary), modelId: v.modelId, state: v.s };
    }
    function hold() {
      if (heldRun || !v.run) return;
      const source = K.playback.capture(v.s, ({ economy, items, levelDesign }) => ({ economy, items, levelDesign }));
      heldRun = { source, run: v.run, modelId: v.modelId };
    }

    function original(k, id) {
      const s = host.get();
      return (k === 'items' ? s.items : s.economy[k])?.find(r => r.id === id);
    }
    function conflict(draft) {
      const { k, id, base, edit, modelId } = draft;
      if (typeof id !== 'string' || (k !== 'items' && !Array.isArray(host.get().economy[k])) ||
          (edit ? edit.row?.id !== id : draft.sel?.id !== id)) return '无法识别原编辑对象';
      if (modelId && !original('ecModels', modelId)) return '原经济模型已删除';
      const current = original(k, id);
      if (!edit && !current) return '原对象已删除';
      if (JSON.stringify(current) !== base) return '原对象已有修改';
      return '';
    }
    function saveDraft() {
      const form = at('ec-form');
      if (!form || !v.dirty || (!v.edit && !v.sel)) return false;
      const { k } = F.current(v);
      const id = v.edit?.row.id || v.sel.id;
      const key = v.draftId || uid();
      const existing = host.drafts.get(key);
      const pending = F.collect(v, form);
      if (typeof pending.options === 'string') pending.options = pending.options.split(/[,，]/);
      const title = pending.title || pending.name || E.labels[k] || '数值编辑';
      const base = existing ? existing.base : JSON.stringify(original(k, id));
      v.draftId = key;
      const field = document.activeElement;
      const caret = field?.form === form && field.name && typeof field.selectionStart === 'number'
        ? { name: field.name, start: field.selectionStart, end: field.selectionEnd }
        : existing?.caret;
      host.drafts.put({
        key, caret, area: 'economy', kind: E.labels[k], title, k, id, base,
        edit: v.edit, sel: v.sel, view: v.view, modelId: v.modelId, afterCreate: v.afterCreate, pending
      });
      return true;
    }
    function resume(draft) {
      if (v.dirty && v.draftId !== draft.key && !saveDraft()) return;
      host.resume(() => {
        clearEdit(true);
        v.modelId = draft.modelId;
        v.view = draft.view;
        v.edit = structuredClone(draft.edit);
        v.pending = structuredClone(draft.pending);
        v.afterCreate = draft.afterCreate;
        v.sel = draft.sel;
        v.draftId = draft.key;
        v.dirty = true;
      });
      const caret = draft.caret;
      const field = caret && at('ec-form')?.elements.namedItem(caret.name);
      if (field && typeof field.selectionStart === 'number') {
        field.focus();
        field.setSelectionRange(caret.start, caret.end);
      }
    }
    host.drafts.register('economy', {
      name: '数值推演', conflict, resume,
      discard(draft) {
        if (v.draftId !== draft.key) return;
        clearEdit();
        if (!area.hidden) render();
      }
    });
    function leave() {
      if (!lab.canLeave()) return false;
      if (v.dirty) {
        if (!saveDraft()) {
          if (!discard()) return false;
        } else {
          v.pending = structuredClone(host.drafts.get(v.draftId).pending);
          host.drafts.flush();
        }
      }
      previewTrial = { result: trial(), source: heldRun?.source, revision: K.playback.revision() };
      pause();
      F.closeSuggestions(v);
      v.connect = null;
      lab.suspend();
      return true;
    }

    function calculate(keepRun = false) {
      v.s = host.get();
      v.d = v.s.economy;
      if (!v.d.ecModels.some((m) => m.id === v.modelId)) v.modelId = v.d.ecModels[0]?.id;
      v.sc = E.scene(v.s, v.modelId);
      v.back = null;
      if (v.sel && !v.sc.m[v.sel.k]?.has(v.sel.id)) v.sel = null;
      if (!v.sel && v.modelId) v.sel = { k: 'ecModels', id: v.modelId };
      if (!keepRun || heldRun?.modelId !== v.modelId) heldRun = null;
      v.runChanged = !!heldRun?.source.changed(v.s);
      v.run = heldRun?.run || (v.sc.model ? E.simulate(v.sc, { temporary: v.temporary }) : null);
      if (v.runChanged) heldRun.scene ??= E.scene(heldRun.source.data, v.modelId);
      v.flowIndex = null;
      v.eventById = new Map((v.run?.events || []).filter((e) => e.id).map((e) => [e.id, e]));
      for (const r of v.sc.rules)
        if (!v.eventById.has(r.id))
          v.eventById.set(r.id, {
            id: r.id,
            name: r.name,
            changes: [],
            status: 'skipped',
            reason: r.trigger === 'manual' ? '等待手动操作' : '本次未触发'
          });
      v.idx = Math.min(v.idx, (v.run?.events.length || 1) - 1);
      v.hasNodes = v.d.ecNodes.some((n) => n.modelId === v.modelId);
    }
    function frame() {
      v.frame = v.run?.frame(v.idx) || { balances: new Map(), variables: new Map() };
      v.values = E.inspect(v.runChanged ? heldRun.scene : v.sc, v.frame.balances, v.frame.variables, v.temporary);
    }
    function showInspector(scroll = false) {
      const pos = scroll ? 0 : right.scrollTop;
      v.expression = null;
      right.innerHTML = lab.inspector() ?? F.inspector(v);
      const expression = right.querySelector('#ec-form [data-expression]');
      if (v.dirty && expression) F.formulaFeedback(v, expression, expression.form);
      right.scrollTop = pos;
    }
    function showLibrary() {
      const y = at('ec-list')?.scrollTop || 0;
      if (lab.active()) {
        lab.library();
        return;
      }
      left.innerHTML = U.libraryHead(v);
      at('ec-list').innerHTML = U.library(v);
      at('ec-list').scrollTop = y;
    }
    function followStep() {
      const timeline = playback.querySelector('.ec-timeline');
      const selected = timeline?.querySelector('[aria-pressed=true]');
      if (selected)
        timeline.scrollLeft = selected.offsetLeft - (timeline.clientWidth - selected.offsetWidth) / 2;
    }
    new ResizeObserver(followStep).observe(playback);
    function playbar() {
      playback.innerHTML = U.playback(v);
      followStep();
    }
    function central() {
      playback.hidden = lab.active();
      content.classList.toggle('ec-lab', lab.active());
      if (lab.active()) {
        stage.hidden = true;
        content.hidden = false;
        lab.center();
        return;
      }
      const flow = v.view === 'flow' && v.hasNodes;
      stage.hidden = !flow;
      content.hidden = flow;
      bar.innerHTML = U.bar(v);
      if (flow) {
        graph.render();
      } else {
        const render = {
          values: U.definitions,
          ledger: U.report,
          order: U.order,
          rules: U.rules,
          flow: U.empty
        }[v.view];
        const y = content.scrollTop,
          x = content.scrollLeft;
        content.innerHTML = render(v);
        content.scrollTop = y;
        content.scrollLeft = x;
      }
      playbar();
    }
    function render(scroll = false) {
      frame();
      lab.sync();
      tools.innerHTML = lab.navigation() + (lab.active() ? lab.tools() : U.tools(v));
      showLibrary();
      central();
      showInspector(scroll);
    }
    function draw() {
      if (area.hidden) return;
      if (!heldRun) pause();
      const draft = host.drafts.get(v.draftId);
      if (draft && v.dirty) v.pending = structuredClone(draft.pending);
      if (draft && conflict(draft)) {
        clearEdit(true);
        host.toast('原对象已有变化。可在本地编辑草稿中核对输入');
      }
      if (v.d && v.d !== host.get().economy) {
        if (!v.dirty) clearEdit();
        if (v.view !== 'simulation') lab.invalidate();
        if (!heldRun) {
          v.temporary.clear();
          v.idx = 0;
        }
        v.connect = null;
      }
      calculate(true);
      if (!lab.active() && !v.sc.model && v.d.ecDefinitions.length) v.view = 'values';
      render();
    }
    function setModel(id) {
      if (v.modelId === id) return;
      v.modelId = id;
      v.filters = {};
      v.temporary.clear();
      v.idx = 0;
      v.connect = null;
      v.sel = null;
      graph.reset();
    }
    function imported(ctx) {
      const model = v.d.ecModels.find((m) => ctx.included.ecModels.has(m.id));
      if (lab.imported(ctx, model)) {
        calculate();
        render(true);
        return;
      }
      if (model) {
        setModel(model.id);
        v.view = 'flow';
        v.sel = { k: 'ecModels', id: model.id };
      } else if (ctx.included.ecDefinitions.size) v.view = 'values';
      calculate();
      render(true);
    }
    function focusNode(id) {
      if (!id || stage.hidden) return;
      const el = stage.querySelector('[data-node="' + CSS.escape(id) + '"]');
      if (!el) return;
      const b = el.getBoundingClientRect(),
        c = stage.getBoundingClientRect();
      if (b.left < c.left || b.right > c.right || b.top < c.top || b.bottom > c.bottom) graph.fit(id);
      el.focus({ preventScroll: true });
    }
    function place(d, k, id, point) {
      const node = { id: uid(), modelId: v.modelId, [k === 'ecStocks' ? 'stockId' : 'ruleId']: id };
      const taken = d.ecNodes.filter((n) => n.modelId === v.modelId);
      if (point) {
        node.x = Math.round(point.x - 89);
        node.y = Math.round(point.y - 51);
      } else {
        let i = 0;
        do {
          node.x = 32 + 248 * (i % 4);
          node.y = 36 + 172 * Math.floor(i / 4);
          i++;
        } while (taken.some((a) => Math.abs(a.x - node.x) < 190 && Math.abs(a.y - node.y) < 110));
      }
      d.ecNodes.push(node);
      return node.id;
    }
    // Validate a detached edit before taking the single project undo step.
    function save(change, selection = v.sel, settings = {}) {
      if (!K.canEdit('economy')) return false;
      const draft = host.drafts.get(v.draftId);
      if (draft && conflict(draft)) throw Error('原对象已有变化，请打开本地编辑草稿核对');
      pause();
      const s = { ...v.s, items: structuredClone(v.s.items), economy: structuredClone(v.d) };
      if (settings.level) s.levelDesign = structuredClone(v.s.levelDesign);
      change(s, s.economy);
      E.validate(s);
      const continuation = v.afterCreate;
      const added = !!v.edit;
      host.commit((project) => {
        if (settings.level) project.levelDesign = s.levelDesign;
        if (settings.exchange) {
          project.exchange = s.exchange;
          project.snapshots = s.snapshots;
        }
        project.items = s.items;
        project.economy = s.economy;
      });
      if (!settings.layout) {
        v.idx = 0;
        v.temporary.clear();
      }
      if (selection?.k === 'ecModels') {
        setModel(selection.id);
        if (added || settings.model) v.view = 'flow';
      }
      clearEdit();
      v.sel = selection;
      v.connect = null;
      calculate();
      if (added || settings.locate) {
        const k = selection?.k;
        if (k === 'ecStocks' || k === 'ecRules') {
          v.view = 'flow';
          v.library = 'model';
        }
        if (k === 'items') v.library = 'items';
        if (['ecUnits', 'ecDefinitions', 'ecBindings', 'ecResources'].includes(k)) {
          v.library = 'values';
          if (!v.sc.model || k === 'ecDefinitions') v.view = 'values';
        }
        v.query = '';
      }
      render(added || settings.locate);
      if (continuation) {
        create(...continuation);
        return;
      }
      if (added && narrow()) host.dismiss();
      if (added || settings.locate) focusNode(selection?.nodeId);
      if (!settings.silent) host.toast(settings.message || '已保存修改');
    }
    function move(id, x, y) {
      if (!discard()) {
        graph.render();
        return;
      }
      const n = v.sc.m.ecNodes.get(id);
      if (E.pinned(v.sc, n)) {
        graph.render();
        host.toast('位置已锁定');
        return;
      }
      const sel = { k: n.stockId ? 'ecStocks' : 'ecRules', id: n.stockId || n.ruleId, nodeId: id };
      graph.manual();
      save(
        (s, d) =>
          Object.assign(
            d.ecNodes.find((a) => a.id === id),
            { x, y }
          ),
        sel,
        { layout: true, silent: true }
      );
      focusNode(id);
    }
    function create(k, seed = {}, extra = {}) {
      pause();
      if (!discard()) return;
      if (!v.sc.model && ['ecStocks', 'ecRules'].includes(k)) {
        create('ecModels', { name: '单局经济' });
        v.afterCreate = [k, seed, extra];
        host.toast('请先为新模型命名');
        return;
      }
      const defaults = {
        items: { attrs: [] },
        ecModels: { outcome: 'success' },
        ecDefinitions: { role: 'parameter', type: 'number' },
        ecStocks: { initial: 0 },
        ecResources: { unit: '点' },
        ecUnits: {},
        ecBindings: {},
        ecRules: {
          kind: 'consume',
          order: (v.sc.rules.at(-1)?.order ?? v.sc.rules.length) + 1,
          enabled: true
        }
      };
      v.edit = { k, row: { id: uid(), ...defaults[k], ...seed }, ...extra };
      showInspector(true);
      host.reveal('right');
      const field = right.querySelector('form input:not([type=checkbox]),form select');
      field?.focus({ preventScroll: true });
      if (field?.type === 'text') field.select();
    }
    function addStock(id, point) {
      create('ecStocks', { capsuleId: id, name: v.sc.m.items.get(id).title + '库存' }, { point });
    }
    function connectTo(r) {
      const source = v.sc.m.ecStocks.get(v.connect);
      if (!source || source.id === r.id) {
        host.toast('请选择另一个库存');
        return;
      }
      const same = r.resourceId === source.resourceId;
      v.connect = null;
      bar.innerHTML = U.bar(v);
      create('ecRules', {
        kind: same ? 'transfer' : 'convert',
        name: source.name + ' → ' + r.name,
        inputs: [{ stockId: source.id, amount: 1 }],
        outputs: [{ stockId: r.id, amount: 1 }]
      });
    }
    Object.assign(v, { move, save, place, addStock });
    // Selection does not change any quantities or wiring. Keep the graph and the timeline mounted.
    function highlight() {
      const { k, id, nodeId } = v.sel;
      for (const root of [left, stage]) {
        for (const el of root.querySelectorAll('[data-ec=pick][aria-pressed=true]'))
          el.setAttribute('aria-pressed', 'false');
        const selector = '[data-ec=pick][data-k="' + k + '"][data-id="' + CSS.escape(id) + '"]';
        for (const el of root.querySelectorAll(selector)) {
          if (root === stage && (!el.dataset.node || (nodeId && nodeId !== el.dataset.node))) continue;
          el.setAttribute('aria-pressed', 'true');
        }
      }
      const metrics = playback.querySelector('.ec-metrics');
      if (metrics) metrics.innerHTML = U.metrics(v);
      showInspector(true);
    }
    function pick(k, id, nodeId, focus = false) {
      const r = v.sc.m[k]?.get(id);
      if (!r) throw Error('没有找到这个对象');
      if (E.schema[k]?.extended) {
        if (discard()) lab.locate(k, id);
        return;
      }
      if (lab.active()) v.view = k === 'ecRules' || k === 'ecStocks' ? 'flow' : 'values';
      if (v.connect && k === 'ecStocks') return connectTo(r);
      if (!discard()) return;
      const onFlow = v.view === 'flow' && !stage.hidden && !v.connect && !v.playing;
      const currentModel = v.modelId;
      pause();
      if (k === 'ecModels' || r.modelId) {
        const mid = k === 'ecModels' ? id : r.modelId;
        if (mid !== v.modelId) {
          setModel(mid);
          calculate();
        }
      }
      v.sel = { k, id, nodeId };
      if (k === 'items') {
        const pending = host.drafts.forCapsule(id).find(r => r.area === 'economy' && !conflict(r));
        if (pending) {
          v.dirty = true;
          v.draftId = pending.key;
          v.pending = structuredClone(pending.pending);
        }
      }
      v.connect = null;
      if (k === 'ecModels') v.view = 'flow';
      if (onFlow && v.modelId === currentModel) {
        highlight();
        if (v.mapView?.open) graph.refreshTools();
      } else render(true);
      host.reveal('right');
      if (focus) focusNode(nodeId);
    }
    function revealEntry() {
      if (v.view !== 'ledger') return;
      const tr = content.querySelector('.ec-current');
      if (!tr) return;
      const row = tr.getBoundingClientRect(),
        box = content.getBoundingClientRect();
      const head = content.querySelector('thead').getBoundingClientRect().height;
      const summary = content.querySelector('.ec-summary');
      const top = box.top + (getComputedStyle(summary).top === '0px' ? summary.offsetHeight : head);
      if (row.top < top) content.scrollTop += row.top - top;
      else if (row.bottom > box.bottom) content.scrollTop += row.bottom - box.bottom;
    }
    function jump(index, inspect = true, reveal = false) {
      if (!v.run) return;
      hold();
      const next = Math.max(0, Math.min(index, v.run.events.length - 1));
      const e = v.run.events[next];
      if (inspect)
        v.sel =
          e.id && v.sc.m.ecRules.has(e.id) ? { k: 'ecRules', id: e.id } : { k: 'ecModels', id: v.modelId };
      v.idx = next;
      if (next === v.run.events.length - 1) pause();
      render(true);
      if (reveal) host.reveal('right');
      revealEntry();
    }
    function tick() {
      clearTimeout(timer);
      if (v.playing)
        timer = setTimeout(() => {
          jump(v.idx + 1);
          tick();
        }, 1100 / v.speed);
    }
    function play() {
      if (!v.run || !v.sc.rules.length || !discard()) return;
      if (v.playing) {
        pause();
        playbar();
        return;
      }
      if (v.idx === v.run.events.length - 1) jump(0);
      hold();
      K.playback?.start('economy', pause, playbar);
      v.playing = true;
      playbar();
      tick();
    }
    function displayed() {
      return v.d.ecNodes.filter((r) =>
        v.sel?.k === 'ecStocks' ? r.stockId === v.sel.id : r.ruleId === v.sel?.id
      );
    }
    function showNode(nodes) {
      if (!nodes.length) {
        host.toast('该对象还没有放到图上');
        return;
      }
      const next = nodes[(nodes.findIndex((n) => n.id === v.sel?.nodeId) + 1) % nodes.length];
      v.view = 'flow';
      v.sel = { k: next.stockId ? 'ecStocks' : 'ecRules', id: next.stockId || next.ruleId, nodeId: next.id };
      host.dismiss();
      render();
      graph.fit(next.id);
      focusNode(next.id);
    }
    function repeat(independent) {
      const { k, id } = v.sel,
        row = v.sc.m[k].get(id);
      const sel = { k, id: independent ? uid() : id };
      save(
        (s, d) => {
          if (independent) {
            const copy = { ...structuredClone(row), id: sel.id, name: row.name + ' 副本' };
            for (const field of k === 'ecRules' ? ['ecChannels', 'ecLinks'] : ['ecLots']) {
              const owner = E.owners[field];
              for (const nested of d[field].filter((a) => a[owner] === id)) {
                const child = { ...structuredClone(nested), id: uid(), [owner]: sel.id };
                if (child.insideId) {
                  const source = d.ecStocks.find((a) => a.id === child.insideId);
                  child.insideId = E.duplicateObject(d, 'ecStocks', source.id, source.name + ' 副本');
                }
                d[field].push(child);
              }
            }
            if (k === 'ecRules') {
              delete copy.event;
              copy.order = (v.sc.rules.at(-1)?.order ?? v.sc.rules.length) + 1;
            }
            d[k].push(copy);
          }
          sel.nodeId = place(d, k, sel.id);
        },
        sel,
        { layout: !independent, locate: true, message: independent ? '已创建独立副本' : '已添加一处展示' }
      );
    }
    function unplace() {
      const n = displayed().find((a) => a.id === v.sel.nodeId) || displayed()[0];
      if (!n) return;
      save(
        (s, d) => (d.ecNodes = d.ecNodes.filter((a) => a.id !== n.id)),
        { ...v.sel, nodeId: null },
        { layout: true, message: '已移除一处展示，模型保持不变' }
      );
    }
    function remove() {
      const { k, id } = v.sel;
      const name = E.display(v.sc.m, k, v.sc.m[k].get(id));
      const nested = (kind, r) => E.parent(kind, r)?.[0] === k && E.parent(kind, r)?.[1] === id;
      const refs = E.dependents(v.d, k, id, false);
      const deps = refs.filter(
        ([kind, r]) => kind !== 'ecNodes' && !nested(kind, r) && !(k === 'ecModels' && r.modelId === id)
      );
      const children = refs.filter(([kind, r]) => kind !== 'ecNodes' && nested(kind, r));
      if (deps.length) {
        alert(
          '「' +
            name +
            '」仍被以下对象引用，请先解除引用。\n' +
            deps
              .slice(0, 12)
              .map(([kind, r]) => E.labels[kind] + ' · ' + E.display(v.sc.m, kind, r))
              .join('\n')
        );
        return;
      }
      const message =
        k === 'ecModels'
          ? '同时删除本模型的 ' +
            v.sc.stocks.length +
            ' 处库存、' +
            v.sc.rules.length +
            ' 条规则、全部展示和模型覆盖。保留共享定义与胶囊。'
          : ['ecStocks', 'ecRules'].includes(k)
            ? '这会删除全部 ' +
              displayed().length +
              ' 处展示。只想整理画布时请用「移除展示」。' +
              (children.length
                ? '同时删除以下从属内容。\n' +
                  children.map(([kind, r]) => E.labels[kind] + ' · ' + E.display(v.sc.m, kind, r)).join('\n')
                : '')
            : '';
      if (!confirm('删除' + E.labels[k] + '「' + name + '」？' + message)) return;
      save(
        (s, d) => {
          d[k] = d[k].filter((a) => a.id !== id);
          for (const [kind, r] of children) d[kind] = d[kind].filter((a) => a.id !== r.id);
          if (k === 'ecStocks') d.ecNodes = d.ecNodes.filter((a) => a.stockId !== id);
          if (k === 'ecRules') d.ecNodes = d.ecNodes.filter((a) => a.ruleId !== id);
          if (k === 'ecModels') {
            for (const kind of E.collections) d[kind] = d[kind].filter((a) => a.modelId !== id);
            for (const def of d.ecDefinitions) {
              if (
                E.refs('ecDefinitions', def, d).some(
                  ([to, sid]) => to === 'ecStocks' && v.sc.m.ecStocks.get(sid)?.modelId === id
                )
              )
                throw Error('定义「' + def.name + '」仍在读取该模型的库存');
            }
          }
        },
        null,
        { message: '已删除' + E.labels[k] }
      );
    }
    function more(v, el) {
      const { id, k } = el.dataset;
      if (el.dataset.ec === 'dependency') {
        if (discard()) lab.locate(k, id, true);
        return;
      }
      if (el.dataset.ec === 'lab') {
        if (discard()) lab.go(id);
        return;
      }
      switch (el.dataset.ec) {
        case 'more':
          v.limits.set(k, (v.limits.get(k) || 75) + 75);
          showLibrary();
          return;
        case 'more-table':
          v.tableLimit += 150;
          central();
          return;
        case 'category':
          v.library = id;
          v.query = '';
          showLibrary();
          return;
        case 'in':
          graph.scale(1.2);
          return;
        case 'out':
          graph.scale(1 / 1.2);
          return;
        case 'fit':
        case 'fit-all':
          graph.fit();
          return;
        case 'dismiss':
          host.dismiss();
          return;
        case 'play':
          play();
          return;
        case 'suggest':
          F.insert(v, Number(id));
          return;
        case 'draft':
          F.store(v, at('ec-form'), true);
          return;
        case 'cancel':
          clearEdit();
          showInspector(true);
          return;
        case 'new':
          create(k);
          return;
        case 'stock':
          addStock(id);
          return;
        case 'make-resource':
          create('ecResources', { capsuleId: id });
          return;
        case 'bind':
          create('ecBindings', { definitionId: id });
          return;
        case 'promote': {
          const item = v.sc.m.items.get(v.sel.id);
          create('ecBindings', { capsuleId: item.id, key: item.attrs[+id].key });
          return;
        }
        case 'model':
          pick('ecModels', v.modelId);
          return;
        case 'pick':
          pick(k, id, el.dataset.node, !!el.dataset.node && !narrow());
          return;
        case 'override':
          create('ecOverrides', v.sc.overrides.get(id) || { value: v.values.get(id)?.value }, { key: id });
          return;
        case 'add-leg':
        case 'drop-leg':
          F.update(v, at('ec-form'), el.dataset.ec, { k: el.dataset.ec === 'add-leg' ? id : k, id });
          v.dirty = true;
          saveDraft();
          return;
      }
      if (!discard()) return;
      pause();
      switch (el.dataset.ec) {
        case 'view':
          if (v.view !== id) content.scrollTo(0, 0);
          v.view = id;
          v.connect = null;
          render();
          revealEntry();
          return;
        case 'example':
          host.importData(E.ship());
          return;
        case 'clear-log':
          v.filters = {};
          central();
          return;
        case 'recalculate':
          pause();
          calculate();
          hold();
          render();
          return;
        case 'run':
          v.filters = {};
          v.view = 'ledger';
          jump(v.run.events.length - 1);
          host.dismiss();
          return;
        case 'step':
        case 'go-step':
          jump(+id, true, v.view === 'ledger' && el.closest('tr'));
          return;
        case 'start':
          jump(0);
          return;
        case 'prev':
          jump(v.idx - 1);
          return;
        case 'next':
          jump(v.idx + 1);
          return;
        case 'issue': {
          const issue = v.run.issues[0];
          if (issue.index != null) jump(issue.index, true, true);
          else pick(issue.kind, issue.id);
          return;
        }
        case 'connect':
          v.connect = id;
          v.view = 'flow';
          host.dismiss();
          central();
          stage
            .querySelector('.ec-node[data-k=ecStocks]:not(.ec-connecting)')
            ?.focus({ preventScroll: true });
          return;
        case 'disconnect':
          v.connect = null;
          central();
          return;
        case 'positions': {
          const used = new Set(v.sc.stocks.filter((r) => r.resourceId === id).map((r) => r.id));
          showNode(v.d.ecNodes.filter((n) => used.has(n.stockId)));
          return;
        }
        case 'locate-node':
        case 'flow':
          showNode(displayed());
          return;
        case 'locate-item':
          host.locate(id);
          return;
        case 'copy-model': {
          const sel = { k: 'ecModels' };
          save((s, d) => (sel.id = E.copyModel(d, v.modelId, uid)), sel, {
            model: true,
            locate: true,
            message: '已复制模型，资源和数值定义仍然共享'
          });
          return;
        }
        case 'repeat':
          repeat(false);
          return;
        case 'independent':
          repeat(true);
          return;
        case 'unplace':
          unplace();
          return;
        case 'remove':
          remove();
          return;
        case 'inherit':
          save((s, d) => (d.ecOverrides = d.ecOverrides.filter((a) => a.id !== id)), v.sel, {
            message: '已恢复继承'
          });
          return;
        case 'test':
        case 'clear-temp':
        case 'untry': {
          if (el.dataset.ec === 'test') {
            const raw = right.querySelector('[name=testValue]').value;
            const info = v.sc.entry(id);
            const value = E.context(v.sc, v.frame.balances, v.frame.variables, v.temporary).readTyped(
              info.def,
              raw
            );
            v.temporary.set(id, value);
          } else if (id) v.temporary.delete(id);
          else v.temporary.clear();
          calculate();
          if (v.temporary.size) hold();
          render();
          return;
        }
        case 'earlier':
        case 'later': {
          const list = v.sc.rules.map((a) => a.id),
            index = list.indexOf(id),
            offset = el.dataset.ec === 'later' ? 1 : -1;
          list.splice(index, 1);
          list.splice(index + offset, 0, id);
          save(
            (s, d) => {
              const order = new Map(list.map((aid, i) => [aid, i + 1]));
              for (const a of d.ecRules) if (order.has(a.id)) a.order = order.get(a.id);
            },
            { k: 'ecRules', id }
          );
          return;
        }
        case 'show-all':
          save(
            (s, d) =>
              d.ecNodes.push(
                ...E.startLayout(d)
                  .filter((a) => a.modelId === v.modelId)
                  .map((a) => ({ ...a, id: uid() }))
              ),
            v.sel,
            { layout: true }
          );
          graph.fit();
          return;
        case 'arrange':
          save(
            (s, d) => {
              E.organize(d, v.sc, new Set(d.ecNodes.filter((a) => a.modelId === v.modelId).map((a) => a.id)));
            },
            v.sel,
            { layout: true, message: '已重排展示，可撤销' }
          );
          graph.fit();
          return;
      }
    }
    function guard(fn) {
      try {
        fn();
      } catch (err) {
        const output = right.querySelector('.ec-error');
        if (output) {
          output.textContent = err.message;
          output.scrollIntoView({ block: 'nearest' });
        }
        host.toast(err.message);
      }
    }
    function change(e) {
      const target = e.target,
        form = target.closest('#ec-form');
      if (target.name === 'ecDesk') {
        if (discard()) lab.go(target.value);
        else target.value = lab.active() ? v.view : 'flow';
        return;
      }
      if (target.closest('.ec-log-filter')) {
        v.filters[target.name] = target.value;
        central();
        return;
      }
      if (target.name === 'ecModel') {
        if (!discard()) {
          target.value = v.modelId;
          return;
        }
        pick('ecModels', target.value);
      } else if (target.name === 'ecSpeed') {
        v.speed = Number(target.value);
        tick();
      } else if (target.name === 'ecRef') {
        if (!target.value) return;
        const input = v.expression?.isConnected ? v.expression : form.querySelector('[data-expression]');
        if (!input) {
          target.value = '';
          return;
        }
        let text = v.sc.readable('[' + target.value + ']');
        if (/^(curve|query):/.test(target.value))
          text = (target.value.startsWith('curve:') ? 'sample' : 'lookup') + '(' + text + ', 0)';
        input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
        input.focus();
        input.dispatchEvent(new Event('input', { bubbles: true }));
        target.value = '';
      } else if (
        form &&
        ['type', 'kind', 'method', 'capsuleId', 'key', 'definitionId', 'overflow'].includes(target.name)
      ) {
        F.update(v, form, target.name);
        v.dirty = true;
        saveDraft();
      }
    }
    for (const root of [area, tools]) {
      root.addEventListener('click', (e) => {
        const el = e.target.closest('[data-ec]');
        if (el) {
          e.preventDefault();
          guard(() => more(v, el));
        } else if (e.target === stage) {
          host.dismiss();
        }
      });
      root.addEventListener('change', (e) => guard(() => change(e)));
    }
    right.addEventListener('submit', (e) => {
      e.preventDefault();
      if (e.target.id === 'ec-form') guard(() => F.store(v, e.target));
    });
    right.addEventListener('focusin', (e) => {
      if (e.target.dataset.ecOptions) {
        const el = e.target,
          k = el.dataset.ecOptions,
          form = el.closest('form'),
          val = el.value,
          first = el.options[0].textContent;
        el.innerHTML = K.options(
          F.blank(
            E.opFields.choices(v, k, { ...v.sel, ...Object.fromEntries(new FormData(form)) }, el.name),
            first
          ),
          val
        );
        delete el.dataset.ecOptions;
      }
      if (e.target.matches('[data-expression]')) v.expression = e.target;
      if (isField(e.target) && v.playing) {
        pause();
        playbar();
      }
    });
    right.addEventListener('focusout', (e) => {
      if (v.suggest?.input === e.target && !e.relatedTarget?.closest('.ec-hints')) F.closeSuggestions(v);
    });
    right.addEventListener('input', (e) => {
      const f = e.target.closest('#ec-form');
      if (!f || e.target.name === 'ecRef') return;
      if (e.target.name === 'ecRefSearch') {
        f.elements.ecRef.innerHTML = F.refOptions(v, e.target.value);
        return;
      }
      v.dirty = true;
      saveDraft();
      f.querySelector('.ec-error').textContent = '';
      if (e.target.dataset.expression) {
        F.formulaFeedback(v, e.target, f);
        if (!e.isComposing) F.complete(v, e.target);
      }
    });
    left.addEventListener('input', (e) => {
      if (lab.active() || e.target.type !== 'search') return;
      v.query = e.target.value;
      at('ec-list').innerHTML = U.library(v);
    });
    left.addEventListener('dragstart', (e) => {
      const row = e.target.closest('[data-item]');
      if (!row) return;
      e.dataTransfer.setData('application/x-kapsule-item', row.dataset.item);
      e.dataTransfer.effectAllowed = 'copy';
    });
    area.addEventListener('keydown', (e) => {
      if (!K.acceptsKey('economy', e)) return;
      if (e.isComposing || area.hidden || F.keydown(v, e)) return;
      if (lab.active() && lab.keydown(e)) return;
      if (e.key === 'Escape') {
        if (v.connect) {
          v.connect = null;
          central();
        } else if (v.edit || v.dirty) {
          clearEdit();
          showInspector(true);
        } else host.dismiss();
        return;
      }
      if (isField(e.target) || e.target.closest('#guide')) return;
      const mod = e.ctrlKey || e.metaKey;
      const node = e.target.closest('[data-node]');
      if (node) {
        if (mod && e.key.toLowerCase() === 'd') {
          e.preventDefault();
          if (!discard()) return;
          v.sel = { k: node.dataset.k, id: node.dataset.id, nodeId: node.dataset.node };
          guard(() => repeat(false));
          return;
        }
        if (['Backspace', 'Delete'].includes(e.key)) {
          e.preventDefault();
          if (!discard()) return;
          v.sel = { k: node.dataset.k, id: node.dataset.id, nodeId: node.dataset.node };
          guard(unplace);
          return;
        }
        if (e.key.startsWith('Arrow')) {
          e.preventDefault();
          const n = v.sc.m.ecNodes.get(node.dataset.node),
            step = e.shiftKey ? 32 : 8;
          move(
            n.id,
            n.x + ({ ArrowLeft: -step, ArrowRight: step }[e.key] || 0),
            n.y + ({ ArrowUp: -step, ArrowDown: step }[e.key] || 0)
          );
          return;
        }
      }
      if (!mod && e.key.toLowerCase() === 'f' && !stage.hidden) {
        e.preventDefault();
        graph.fit();
        return;
      }
      if (e.key === ' ' && (e.target === stage || node)) {
        e.preventDefault();
        play();
      }
    });

    const location = K.scene(v, 'modelId view library sel speed mapView', 'query filters idx tableLimit temporary draftId');
    return {
      useCapsule(id, point) {
        const resource = v.d.ecResources.find(r => r.capsuleId === id);
        const options = [
          ['resource', resource ? '查看已有资源定义' : '新建资源定义'],
          ['stock', '创建库存']
        ];
        const title = v.sc.m.items.get(id).title;
        const where = graph.dropPoint(point);
        K.form(
          '在数值推演中使用「' + title + '」',
          K.choice('use', '用途', options, where ? 'stock' : 'resource'),
          ({ use }) => {
            if (use === 'stock') addStock(id, where);
            else if (resource) pick('ecResources', resource.id);
            else create('ecResources', { capsuleId: id });
          },
          [['ok', '继续']]
        );
      },
      editingItem() {
        return !lab.active() && !v.edit && v.sel?.k === 'items' && at('ec-form') ? v.sel.id : null;
      },
      replaceDraft(previous, next) {
        if (v.draftId !== previous.key) return;
        if (next) v.pending = structuredClone(next.pending);
        else clearEdit(true);
        if (!area.hidden) showInspector();
      },
      acceptField(name, value) {
        const field = at('ec-form')?.elements.namedItem(name);
        if (!field) return false;
        const previous = field.value, dirty = v.dirty;
        field.value = value;
        if (field.value === value) {
          v.dirty = true;
          if (saveDraft()) return true;
        }
        field.value = previous;
        v.dirty = dirty;
        return false;
      },
      resumeDraft: resume,
      current() {
        const [k, id] = lab.active() ? JSON.parse(lab.selection()[0] || '[]') : [v.sel?.k, v.sel?.id];
        const row = v.sc?.m[k]?.get(id);
        if (!row) return K.paneObject('ecModels', v.sc?.model);
        if (k === 'items') return K.paneObject(k, row, [id]);
        const refs = E.refs(k, row, v.d)
          .filter(([kind]) => kind === 'items')
          .map(([, target]) => target);
        if (k === 'ecStocks') refs.unshift(v.sc.m.ecResources.get(row.resourceId)?.capsuleId);
        if (k === 'ecDefinitions')
          for (const b of v.d.ecBindings) if (b.definitionId === id) refs.push(b.capsuleId);
        return K.paneObject(k, row, refs, { name: E.display(v.sc.m, k, row) });
      },
      draw, reset, leave, imported, selection: lab.selection,
      trial(id) {
        const live = host.get();
        if (!area.hidden && v.modelId === id)
          return v.s === live && !heldRun?.source.changed(live) ? trial() : null;
        // The project object survives in-place edits and undo. Never combine a stale frame with new inputs.
        const last = previewTrial?.result;
        if (last?.state !== live || last.modelId !== id) return null;
        const { source, revision } = previewTrial;
        return (source ? source.changed(live) : revision !== K.playback.revision()) ? null : last;
      },
      capture(disk) {
        return { ...location.capture(disk), camera: graph.capture(), lab: lab.capture(disk) };
      },
      restore(point) {
        clearEdit(true);
        location.restore(point);
        if (point.lab) lab.restore(point.lab);
        graph.restore(point.camera);
        const draft = host.drafts.get(v.draftId);
        if (draft && !conflict(draft)) {
          v.edit = structuredClone(draft.edit);
          v.pending = structuredClone(draft.pending);
          v.afterCreate = draft.afterCreate;
          v.dirty = true;
        } else v.draftId = null;
      },
      locate(t) {
        clearEdit(true);
        v.filters = {};
        v.query = '';
        if (t.modelId && t.modelId !== v.modelId) {
          setModel(t.modelId);
          calculate();
        }
        if (t.kind === 'ecNodes') {
          const { stockId, ruleId } = t.row;
          pick(stockId ? 'ecStocks' : 'ecRules', stockId || ruleId, t.id, true);
        } else if (t.kind === 'ecModels') {
          pick(t.kind, t.id);
          if (t.position) { graph.restore(t.position); graph.render(); }
        }
        else if (t.kind === 'ecOverrides') {
          // Overrides are inspected on the value in its owning model. Opening the edit form creates a draft.
          const { definitionId, bindingId } = t.row;
          v.view = 'values';
          pick(definitionId ? 'ecDefinitions' : 'ecBindings', definitionId || bindingId);
        } else if (E.schema[t.kind]?.extended) {
          const modal = ['ecQueries', 'ecTemplates', 'ecSubjects'].includes(t.kind);
          lab.locate(t.kind, t.id, modal && !t.openTemplate);
        }
        else {
          const node = v.d.ecNodes.find(n => n.ruleId === t.id || n.stockId === t.id);
          v.view = node ? 'flow' : 'values';
          pick(t.kind, t.id, node?.id, true);
        }
      }
    };
  };
})();
