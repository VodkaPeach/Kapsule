'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    U = E.experimentUI,
    D = E.deliveryUI,
    X = window.WorkspaceIO;
  const { button, line, header, select, note, uid } = B,
    { deliveryKey: key, deliveryItem: item, check } = E;
  const tabs = { scope: '内容', preview: '预览', compare: '核对结果' };
  B.enums.delivery = '交付';
  B.families.delivery = 'delivery';
  B.desks.delivery = {
    model: true,
    matches: (c) => !!c.included.ecDeliveries?.size,
    bar: (v) =>
      '<div class="ec-tabs ec-batch-tabs">' +
      Object.entries(tabs)
        .map(([k, title]) =>
          button('delivery-tab', title, k, '', 'aria-pressed="' + (v.delivery?.tab === k) + '"')
        )
        .join('') +
      '</div>'
  };
  const initial = (r, old) => ({
    cfg: { ...E.deliveryDefaults(), ...structuredClone(r) },
    tab: 'scope',
    kind: 'ecModels',
    filter: '',
    previous: old?.previous || [],
    pages: {},
    selected: [],
    raw: '',
    history: old?.history,
    filterResults: ''
  });
  B.parts.push((L) => {
    const {
      v,
      host,
      left,
      right,
      actions,
      panels,
      views,
      fields,
      forms,
      hooks,
      commit,
      redraw,
      open,
      state
    } = L;
    let st = initial();
    const active = () => v.view === 'delivery';
    const valid = (current, project) => current === st && host.project() === project && active();
    function choose(r) {
      st = initial(r, st);
      st.initialized = true;
      state.panel = null;
      host.dismiss();
      L.render(true);
    }
    function invalidate() {
      st.busy = null;
      st.preview = null;
      st.comparison = null;
      st.design = null;
      st.message = '';
      st.error = '';
      st.problem = '';
      st.compareError = '';
    }
    function checkScope() {
      st.problem = '';
      try {
        st.design = D.usesDesign(st.cfg) ? E.deliveryDesign(v.s, st.cfg) : null;
      } catch (e) {
        st.design = null;
        st.problem = e.message;
      }
    }
    function sync() {
      if (!active()) return;
      if (!st.initialized) {
        st = initial(v.d.ecDeliveries[0], st);
        st.initialized = true;
      }
      if (st.data !== v.d) {
        if (st.data) invalidate();
        const saved = L.data('ecDeliveries', st.cfg.id);
        if (saved && !st.dirty) st.cfg = { ...E.deliveryDefaults(), ...structuredClone(saved) };
        else if (!saved && st.cfg.id) {
          delete st.cfg.id;
          st.dirty = true;
        }
        st.data = v.d;
        if (!v.d[st.kind]?.length) st.kind = E.publicKinds.find((k) => v.d[k].length) || 'ecModels';
        checkScope();
      }
      v.delivery = st;
      if (D.picksRecords(st.cfg) && !st.history && !st.fetching) refresh();
    }
    function library() {
      if (!active()) return false;
      const rows = v.d.ecDeliveries,
        c = st.cfg;
      left.innerHTML =
        '<div id="ec-list"><section class="ec-lab-list">' +
        header('交付配置 · ' + rows.length) +
        (rows.length
          ? rows.map((r) => U.row('delivery-choose', r, r.id === c.id)).join('')
          : note('保存常用的范围与格式，下次可直接生成。')) +
        '</section>' +
        (st.dirty ? note('当前设置尚未保存。') : '') +
        '</div>';
      return true;
    }
    const tools = () =>
      active()
        ? (v.d.ecDeliveries.length
            ? select(
                'deliveryChoose',
                '选择交付配置',
                B.blank(B.pairs(v.d.ecDeliveries), '新配置'),
                st.cfg.id || ''
              )
            : '') +
          button('delivery-new', '新建配置') +
          '<span class="ec-fill"></span>' +
          D.sample()
        : null;
    async function refresh() {
      const current = st,
        project = host.project(),
        token = (st.fetching = {});
      try {
        const list = (await E.records.list(project)).filter(
          (r) => r.kind === 'checkpoint' || (r.kind === 'task' && r.done)
        );
        for (const r of list)
          if (r.engine === 'experiments' && r.subject === undefined)
            r.subject = (await E.records.load(r.id)).spec.id;
        if (!valid(current, project) || token !== st.fetching) return;
        st.history = list;
        st.recordError = '';
        const ids = new Set(list.map((r) => r.id));
        if (st.selected.some((id) => !ids.has(id))) st.recordError = '所选记录已移除，请重新选择。';
        st.selected = st.selected.filter((id) => ids.has(id));
      } catch (e) {
        if (!valid(current, project) || token !== st.fetching) return;
        st.history = [];
        st.recordError = e.message;
      } finally {
        if (current.fetching === token) current.fetching = null;
      }
      if (valid(current, project) && st.tab === 'scope') L.center();
    }
    async function readRecords() {
      if (!D.picksRecords(st.cfg)) return [];
      const result = [],
        project = host.project();
      for (const id of st.selected) {
        const meta = await E.records.meta(id);
        check(meta?.project === project, '本机记录已移除，请刷新后重新选择');
        if (meta.kind === 'checkpoint') result.push({ meta, payload: await E.records.load(id) });
        else {
          const r = await E.tasks.read(id);
          check(r.meta.project === project, '记录属于其他工程');
          result.push(r);
        }
      }
      return result;
    }
    function switchTab(tab) {
      state.panel = null;
      host.dismiss();
      st.tab = tab;
      st.error = '';
      st.message = '';
      st.busy = null;
      if (tab === 'scope') {
        checkScope();
        if (D.picksRecords(st.cfg)) refresh();
      } else if (!st.preview) return build(false);
      redraw();
    }
    function status() {
      const el = L.content.querySelector('.ec-delivery-status');
      if (el) el.outerHTML = D.status(st);
    }
    async function build(download) {
      const current = st,
        project = host.project(),
        token = (st.busy = {});
      const alive = () => valid(current, project) && token === st.busy;
      st.message = '';
      st.error = '';
      st.progress = download ? '准备下载…' : '准备预览…';
      checkScope();
      redraw();
      try {
        check(!st.problem, st.problem);
        const records = await readRecords();
        if (!alive()) return;
        if (download) {
          const file = await E.deliveryFile(
            v.s,
            st.cfg,
            records,
            ({ step }) => {
              if (alive()) {
                st.progress = step;
                status();
              }
            },
            alive
          );
          if (!file || !alive()) return;
          if (['workspace', 'engine'].includes(st.cfg.format)) X.rememberSource();
          K.archive.download(file.name, file.blob);
          st.message = '已请求下载 ' + file.name + ' · ' + E.records.format(file.blob.size);
        } else if (st.tab !== 'compare' || st.cfg.format === 'engine') {
          st.preview = D.prepare(v, st, records);
        }
      } catch (e) {
        if (alive()) st.error = e.message;
      } finally {
        if (alive()) {
          st.busy = null;
          redraw();
        }
      }
    }
    E.deliverFromProject = format => {
      L.go('delivery');
      if (st.cfg.format !== format) {
        st.cfg.format = format;
        changed();
      }
    };
    function changed(full = true) {
      invalidate();
      st.dirty = true;
      st.pages = {};
      checkScope();
      if (st.tab !== 'scope' && full) return switchTab(st.tab);
      if (full) redraw();
      else {
        library();
        L.center();
      }
    }
    function save(copy) {
      const cfg = E.deliveryOptions(v.s, st.cfg);
      if (copy || !cfg.id) cfg.id = uid();
      if (copy && cfg.name === L.data('ecDeliveries', st.cfg.id)?.name) cfg.name += ' 副本';
      commit((_, d) => {
        const i = d.ecDeliveries.findIndex((r) => r.id === cfg.id);
        if (i < 0) d.ecDeliveries.push(cfg);
        else d.ecDeliveries[i] = cfg;
      }, '已保存交付配置');
      st.cfg = structuredClone(cfg);
      st.dirty = false;
      st.tab = 'scope';
      L.render(true);
    }
    function add(keys) {
      const c = st.cfg,
        all = new Set(c.picks.map(key));
      for (const k of keys)
        if (!all.has(k)) {
          all.add(k);
          c.picks.push(item(k));
        }
      c.exclude = c.exclude.filter((r) => !all.has(key(r)));
      changed();
    }
    L.deliverySelection = () => st.cfg.picks.map(key);
    fields.deliveryChoose = (el) => choose(L.data('ecDeliveries', el.value));
    fields.deliveryKind = (el) => {
      st.kind = el.value;
      st.filter = '';
      st.pages.picker = 0;
      L.center();
    };
    fields.deliveryFilter = (el) => {
      st.filter = el.value;
      st.pages.picker = 0;
      const pos = el.selectionStart;
      L.center();
      const next = L.content.querySelector('[data-lab-field=deliveryFilter]');
      if (next) {
        next.focus({ preventScroll: true });
        next.setSelectionRange(pos, pos);
      }
    };
    fields.deliveryList = (el) => {
      st.list = el.value;
      st.pages.manifest = 0;
      L.center();
    };
    fields.deliverySetting = (el, e) => {
      const k = el.dataset.key,
        c = st.cfg;
      if (el.type === 'checkbox' && e.type !== 'change') return;
      const val =
        el.type === 'checkbox'
          ? el.checked
          : el.type === 'number'
            ? el.value === ''
              ? undefined
              : Number(el.value)
            : el.value;
      if (val === undefined || (val === '' && E.deliveryFields[k])) delete c[k];
      else c[k] = val;
      if (k === 'format' && val === 'archive') c.scope = 'all';
      if (k === 'scope' || (k === 'format' && val === 'archive')) {
        c.exclude = [];
        c.picks = [];
        st.picking = false;
        st.list = '';
        for (const field of Object.keys(E.deliveryFields)) delete c[field];
      }
      if (k === 'format') {
        if (!outputTable(val)) delete c.tableIdForReport;
        if (!['png', 'svg'].includes(val)) delete c.curveIdForReport;
        if (!D.picksRecords(c)) delete c.batchIdForReport;
      }
      if (k === 'batchIdForReport' || !D.picksRecords(c)) st.selected = [];
      if (e.type === 'input') {
        invalidate();
        st.dirty = true;
        const title = L.content.querySelector('.ec-delivery-title h2');
        if (k === 'name' && title) title.textContent = c.name || '未命名交付';
        return;
      }
      changed(el.tagName === 'SELECT' || el.type === 'checkbox');
    };
    const outputTable = (f) => ['csv', 'tsv', 'xlsx'].includes(f);
    fields.deliveryMetric = (el, e) => {
      if (e.type !== 'change') return;
      const list = new Set(st.cfg.metrics);
      if (el.checked) list.add(el.value);
      else list.delete(el.value);
      st.cfg.metrics = [...list];
      changed(false);
      el.closest('details').querySelector('summary').textContent = '统计指标 · ' + list.size;
    };
    Object.assign(actions, {
      'delivery-example': () => host.importData(E.deliverySample()),
      'delivery-tab': switchTab,
      'delivery-settings': () => open('delivery'),
      'delivery-new': () => choose(),
      'delivery-choose': (id) => choose(L.data('ecDeliveries', id)),
      'delivery-revert': () => choose(L.data('ecDeliveries', st.cfg.id)),
      'delivery-save': () => save(false),
      'delivery-save-as': () => save(true),
      'delivery-delete': () => {
        const r = L.data('ecDeliveries', st.cfg.id);
        if (!r || !confirm('删除配置「' + r.name + '」？保留设计和实验记录。')) return;
        commit((s, d) => {
          d.ecDeliveries = d.ecDeliveries.filter((a) => a.id !== r.id);
        }, '已删除交付配置');
        choose(v.d.ecDeliveries[0]);
      },
      'delivery-download': () => build(true),
      'delivery-cancel': () => {
        st.busy = null;
        st.message = '已取消生成';
        L.center();
      },
      'delivery-page': (id, el) => {
        st.pages[el.dataset.key] = +id;
        L.center();
      },
      'delivery-add': (k) => add([k]),
      'delivery-previous': () => add(st.previous),
      'delivery-remove': (k) => {
        st.cfg.picks = st.cfg.picks.filter((r) => key(r) !== k);
        changed();
      },
      'delivery-clear': () => {
        st.cfg.picks = [];
        st.cfg.exclude = [];
        changed();
      },
      'delivery-list': () => {
        st.list = st.list ? '' : 'ecModels';
        st.pages.manifest = 0;
        L.center();
      },
      'delivery-picker': () => {
        st.picking = !st.picking;
        L.center();
        if (st.picking) L.content.querySelector('.ec-delivery-picker')?.scrollIntoView({ block: 'nearest' });
      },
      'delivery-exclude': (k) => {
        st.cfg.exclude.push(item(k));
        changed();
      },
      'delivery-restore': (k) => {
        st.cfg.exclude = st.cfg.exclude.filter((r) => key(r) !== k);
        changed();
      },
      'delivery-json': () =>
        X.openEconomy({
          scope: st.cfg.scope,
          ids: st.cfg.picks.map(key),
          dependencies: st.cfg.dependencies,
          exclude: st.cfg.exclude.map(key)
        }),
      'delivery-refresh': refresh,
      'delivery-attach': (id) => {
        st.selected = st.selected.includes(id) ? st.selected.filter((k) => k !== id) : [...st.selected, id];
        st.preview = null;
        st.message = '';
        st.error = '';
        L.center();
      }
    });
    D.bindResults(L, () => st, { valid, switchTab, changed });
    views.delivery = (_, side) => {
      if (side) return note('请将交付切到主视图查看文件和验证结果。');
      if (!E.publicKinds.some((k) => v.d[k].length) && !v.d.ecDeliveries.length && !st.history?.length)
        return (
          '<section class="ec-lab-empty"><h2>生成数值报告与开发数据</h2>' +
          note('选择工程中的经济模型，或载入沉船示例，核对逐件和整笔回收的金额。') +
          line(D.sample() + button('home', '返回模型')) +
          '</section>'
        );
      return (
        '<div class="ec-sim-body ec-batch-body ec-delivery-body" data-keep="delivery-' +
        st.tab +
        '">' +
        D.heading(st) +
        (st.tab === 'scope' ? D.scope(v, st) : D.preview(v, st)) +
        '</div>'
      );
    };
    panels.delivery = () => D.settings(v, st);
    hooks.push({
      sync,
      library,
      tools,
      mounted() {
        if (!active() || st.tab !== 'preview' || st.cfg.format !== 'html' || !st.preview) return;
        const el = L.content.querySelector('.ec-delivery-reader');
        if (el) E.mountDeliveryReport(el, st.preview);
      },
      locate(k, id, r) {
        if (k !== 'ecDeliveries') return false;
        L.go('delivery');
        choose(r);
        return true;
      },
      switch(next) {
        if (next === 'delivery' && !active()) st.previous = L.selection();
        if (active() && next !== 'delivery') {
          invalidate();
          st.data = null;
          st.history = null;
          st.fetching = null;
          st.tab = 'scope';
        }
      },
      imported(c) {
        if (!B.desks.delivery.matches(c)) return;
        st = initial(L.data('ecDeliveries', [...c.included.ecDeliveries][0]));
        st.initialized = true;
        v.view = 'delivery';
      },
      invalidate,
      reset() {
        st = initial();
      },
      suspend() {
        invalidate();
        st.data = null;
        st.history = null;
        st.fetching = null;
      }
    });
  });
})();
