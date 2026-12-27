'use strict';
(() => {
  const { $, esc } = K;
  K.showTransfers = (host) => {
    const { panel, body, active, getState, go, run, toast } = host;
    const X = window.WorkspaceIO;
    const option = (id, label) => `<option value="${id}">${esc(label)}</option>`;
    const output = (format, label) => `<button data-output="${format}">${label}</button>`;
    body.insertAdjacentHTML(
      'beforeend',
      `<div id="ia-transfer">
      <div class="ia-filters">
        <label>工作区 <select class="field-input" id="ia-transfer-area">${Object.entries(X.names)
          .map(([id, label]) => option(id, label))
          .join('')}</select></label>
        <label>JSON 导出范围 <select class="field-input" id="ia-transfer-scope"></select></label>
      </div>
      <div class="ia-domains" id="ia-purposes"></div>
    </div>`
    );
    const area = $('#ia-transfer-area'),
      scope = $('#ia-transfer-scope'),
      purposes = $('#ia-purposes');
    const s = getState();
    const deliveries = {
      level: s.levelDesign.levels.length && LD,
      progression: s.progression.growthGraphs.length && PG,
      behavior: s.behavior.behaviorPlans.length && SB,
      ui: s.uiDesign.uiPlans.length && UID,
      economy: EC
    };
    const templates = {
      mapping: '<button data-command-local="layouts">设备布局模板导入与导出</button>',
      level: '<button data-command-local="kits">组合模板导入与导出</button>',
      progression: '<button id="ia-growth-templates">成长模板导入与导出</button>'
    };
    const local = X.transferRange(active());
    function draw() {
      const w = area.value,
        label = X.names[w];
      const available = X.scopes[w].filter(
        (key) => key !== 'selection' || (w === active() && local.scope === 'selection')
      );
      scope.innerHTML = available
        .map((k) => option(k, k === 'selection' ? '当前选区' : X.scopeNames[k]))
        .join('');
      scope.disabled = available.length === 1;
      const more = deliveries[w];
      const presentation = {
        graph: run('export-svg', '画布 SVG') + run('origin-svg', '画布 SVG · 含同源透视'),
        cycle: run('cycle-svg', '核心循环 SVG')
      };
      purposes.innerHTML = `<section><h3>完整保存或迁移</h3>
        ${run('archive-save', '保存完整工程')}${run('archive-as', '另存为 .kapsule…')}${run('archive-open', '打开 .kapsule…')}
        ${run('export-json', '保存工程 JSON')}${run('export-json-as', '另存为工程 JSON…')}${run('import-json', '打开工程 JSON…')}
      </section>
      <section><h3>与其他策划交换设计</h3>
        ${run('workspace-export', '导出' + label + ' JSON…')}
        <p>可导出完整内容或仅导出变更。</p>
        ${run('workspace-import', '导入' + label + ' JSON…')}${run('workspace-history', '工作区导入记录')}
      </section>
      <section><h3>交给 AI 修改</h3>
        <button data-tool="tasks">AI 任务与结果回传</button>
        ${run('workspace-ai', '复制' + label + '生成规范…')}
      </section>
      <section><h3>复用设计</h3>
        <button data-tool="templates">浏览模板库</button>${templates[w] || ''}
      </section>
      <section><h3>展示与评审</h3>
        ${more ? output('html', label + '离线 HTML 等…') : presentation[w] || ''}
        ${run('showcase', '工程只读展示与离线 HTML')}${run('export-md', '结构 Markdown')}
      </section>
      <section><h3>交付程序开发</h3>
        ${
          more
            ? w === 'behavior'
              ? output('json', '通用行为数据与验证样例…')
              : output('engine', label + '引擎数据…')
            : w === 'writing'
              ? output('writing', '核对文案与交付范围…')
              : '<p>该工作区暂无程序交付格式。</p>'
        }
      </section>`;
    }
    area.value = active();
    area.onchange = draw;
    purposes.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const w = area.value,
        key = b.dataset.run;
      if (b.dataset.tool === 'tasks') {
        e.stopPropagation();
        return K.showTasks(host, '', w);
      }
      if (['workspace-export', 'workspace-import', 'workspace-ai'].includes(key)) {
        e.stopPropagation();
        panel.close();
        const ids = scope.value === 'selection' ? local.ids : [];
        return X.openTransfer(key.slice(10), { area: w, scope: scope.value, ids });
      }
      if (b.id === 'ia-growth-templates' || b.dataset.output) {
        if (!go(w, { edit: true })) return;
        if (b.id === 'ia-growth-templates') return PG.openShelf('growthTemplates');
        try {
          if (w === 'writing') return GW.openDelivery();
          deliveries[w].deliverFromProject(b.dataset.output);
        } catch (err) {
          toast('无法打开交付预览 · ' + err.message);
        }
      }
    };
    draw();
  };
})();
