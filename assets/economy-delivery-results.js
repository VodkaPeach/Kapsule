'use strict';
(() => {
  const E = window.EC,
    B = E.labUI,
    D = E.deliveryUI;
  D.bindResults = (L, current, { valid, switchTab, changed }) => {
    const { v, host, fields, actions, forms, panels, commit, open, state } = L;
    function engine() {
      const st = current();
      E.check(st.cfg.format === 'engine' && st.cfg.examples, '请先生成带验证样例的引擎数据');
      return E.engineDelivery(v.s, st.cfg);
    }
    function compare() {
      const st = current();
      st.compareError = '';
      st.filterResults = '';
      st.pages.diffs = 0;
      try {
        E.check(st.raw.trim(), '请先提供开发端结果 JSON');
        const file = engine();
        st.preview = file;
        st.comparison = E.compareDelivery(file, st.raw);
        if (st.comparison.failed) st.filterResults = 'failed';
      } catch (e) {
        st.comparison = null;
        st.compareError = e instanceof SyntaxError ? '无法读取 JSON，请核对括号、引号和逗号。' : e.message;
      }
      L.center();
      L.content.querySelector('.ec-delivery-verdict')?.scrollIntoView({ block: 'nearest' });
    }
    fields.deliveryVerdict = (el) => {
      const st = current();
      st.filterResults = el.value;
      st.pages.diffs = 0;
      L.center();
    };
    fields.deliveryText = (el, e) => {
      if (e.type !== 'input') return;
      const st = current();
      st.raw = el.value;
      st.comparison = null;
      st.compareError = '';
      L.content.querySelector('.ec-delivery-verdict')?.remove();
      L.content.querySelector('.ec-delivery-input .ec-warn')?.remove();
    };
    fields.deliveryFile = async (el, e) => {
      const file = el.files?.[0],
        st = current(),
        project = host.project();
      if (!file || e.type !== 'change') return;
      const token = (st.reading = {});
      const raw = await file.text();
      if (!valid(st, project) || st.reading !== token || st.tab !== 'compare') return;
      st.raw = raw;
      compare();
    };
    fields.deliveryEngine = (el) => {
      const a = v.sc.m.items.get(state.panel.id);
      el.form.elements.key.value = window.LD.engineKey(a, el.value);
    };
    actions['delivery-engine'] = () => {
      const c = current().cfg;
      c.format = 'engine';
      c.examples = true;
      delete c.batchIdForReport;
      delete c.tableIdForReport;
      delete c.curveIdForReport;
      changed();
    };
    actions['delivery-template'] = () => {
      const file = engine();
      E.downloadData(file.name, 'economy.results', E.engineTemplate(file));
      window.WorkspaceIO.rememberSource();
    };
    actions['delivery-compare'] = compare;
    actions['delivery-verdict'] = () => {
      const result = E.compareDelivery(engine(), current().raw);
      E.downloadData(current().cfg.name, 'economy.comparison', {
        type: 'kapsule-economy-engine-comparison',
        version: 1,
        ...result
      });
    };
    actions['delivery-cell'] = (rowId, el) => {
      const row = L.data('ecRows', rowId),
        column = L.data('ecColumns', el.dataset.column);
      E.check(row && column && column.tableId === row.tableId, '原单元格已移除，请重新核对');
      L.grid.reset();
      L.go('ecTables', row.tableId);
      const grid = L.grid.main(),
        i = grid.rows.findIndex((a) => a.id === row.id),
        j = grid.cols.findIndex((a) => a.id === column.id);
      if (j < 0) return open('column', { key: column.id });
      if (i < 0) return host.toast('请检查行的可见范围');
      L.grid.focusCell(i, j);
    };
    actions['delivery-map'] = (id) => open('deliveryMap', { id });
    panels.deliveryMap = ({ id }) => D.mapping(v, current(), id);
    forms.deliveryMapping = (data) => {
      const engine = B.raw(data, 'engine'),
        key = B.raw(data, 'key'),
        id = state.panel.id;
      E.check(engine && data.has('shared'), '请填写引擎名称并确认更新共享胶囊');
      commit((s) => {
        const a = s.items.find((r) => r.id === id);
        E.check(a, '此胶囊已移除');
        const refs = (a.engineRefs || []).filter(
          (r) => r.engine.trim().toLowerCase() !== engine.toLowerCase()
        );
        if (key) refs.push({ engine, key });
        window.LD.assetRefs(refs);
        if (refs.length) a.engineRefs = refs;
        else delete a.engineRefs;
      }, '已更新共享胶囊的资源对应');
      switchTab('preview');
    };
  };
})();
