'use strict';
(() => {
  const { $, esc } = K;
  const titles = {
    capsules: '胶囊库', media: '素材库', templates: '模板库',
    timeline: '历史与版本', exchange: '导入与导出', tasks: 'AI 任务'
  };

  K.createProjectTools = host => {
    const { active, name, body, panel, getState, go, reveal, commands } = host;
    const links = () => `<section class="ia-tools"><h3>工程</h3>${Object.entries(titles).map(([id, label]) =>
      `<button data-tool="${id}">${label}</button>`).join('')}</section>`;
    const run = (key, label) => `<button data-run="${key}">${label}</button>`;
    function open(id) {
      const home = id === 'project';
      $('#ia-heading').textContent = home ? '工程管理面板' : titles[id];
      $('#ia-query').hidden = true;
      $('#ia-home').hidden = home;
      const state = getState();
      const scope = `<p class="ia-scope">${esc(state.meta.title)} <span>／</span> ${name(active())}</p>`;
      body.innerHTML = scope;
      if (home) {
        body.insertAdjacentHTML('beforeend', `<div class="ia-home">${links()}</div>
          <div class="ia-row"><button data-command-local="library">打开工程库</button>
          ${run('archive-save', '保存完整工程')}${run('export-json', '保存工程 JSON')}</div>`);
      } else if (id === 'capsules') {
        capsules(state);
      } else if (id === 'media') {
        const pictures = [
          ...state.levelDesign.levelMedia.map(m => [m.name, m.data, '关卡设计']),
          ...Object.entries(state.controls?.media || {}).map(([key, url]) => [key, url, '操作映射与界面设计'])
        ];
        body.insertAdjacentHTML('beforeend', `<div class="ia-pictures">${pictures.map(([label, url, place]) =>
          `<figure>${url ? `<img src="${esc(url)}" alt="">` : '缺图'}<figcaption>${esc(label)} · ${place}</figcaption></figure>`
        ).join('') || '<p>当前工程没有图片。可在关卡设计里添加底图，或为触屏控件设置图标。</p>'}</div>`);
      } else if (id === 'templates') {
        body.insertAdjacentHTML('beforeend', `<div class="ia-options">
          <button data-command-local="layouts">设备布局模板<small>操作映射 · 键鼠、手柄与触屏</small></button>
          <button data-command-local="kits">关卡组合模板<small>关卡设计 · 工程 ${state.levelDesign.kits.length} 份及本机个人模板</small></button>
        </div>`);
      } else if (id === 'timeline') {
        body.insertAdjacentHTML('beforeend', `<div class="ia-options">${run('snapshots', '工程快照 · ' + (state.snapshots || []).length)}
          ${run('workspace-history', '工作区导入记录')}</div>`);
      } else if (id === 'tasks') {
        body.insertAdjacentHTML('beforeend', `<div class="ia-options">${run('workspace-ai', '复制 AI 生成规范')}
          ${run('workspace-import', '导入工作区 JSON 并预览差异')}</div>`);
      } else if (id === 'exchange') {
        const groups = new Map();
        for (const c of commands()) {
          if (['clear-board', 'batch-add', 'snapshots'].includes(c.action)) continue;
          if (!groups.has(c.scope)) groups.set(c.scope, []);
          groups.get(c.scope).push(run(c.action, esc(c.title)));
        }
        body.insertAdjacentHTML('beforeend', `<div class="ia-domains">${[...groups].map(([label, rows]) =>
          `<section><h3>${esc(label)}</h3>${rows.join('')}</section>`).join('')}</div>`);
      }
      body.scrollTop = 0;
      if (!panel.open) panel.showModal();
      (body.querySelector('input,button') || $('#ia-close')).focus({ preventScroll: true });
    }

    function capsules(state) {
      const groups = new Map(state.groups.map(group => [group.id, group.name]));
      const select = active() === 'cycle' ? $('#cycle-detail [data-add=capsules], #cycle-detail [data-add=media]') : null;
      const available = new Set([...(select?.options || [])].map(o => o.value));
      const action = select?.dataset.add === 'media' ? '作为流转媒介' : '引用到当前阶段';
      body.insertAdjacentHTML('beforeend', `<div class="ia-capsule-head">
        <input id="ia-capsule-query" type="search" class="field-input" aria-label="搜索胶囊库" placeholder="名称、摘要或 #标签">
        <select id="ia-group" class="field-input" aria-label="选择胶囊分组"><option value="*">全部分组</option>
          ${[...groups].map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join('')}
          <option value="">未分组</option>
        </select>
        <button data-command-local="new">新建胶囊</button>
        <button data-command-local="groups">管理分组</button>
        ${run('batch-add', '批量粘贴')}
      </div><div id="ia-capsules"></div>`);
      const filter = $('#ia-capsule-query');
      const group = $('#ia-group');
      const list = $('#ia-capsules');
      function render() {
        const terms = filter.value.trim().toLowerCase().split(/\s+/);
        const records = state.items.filter(item =>
          (group.value === '*' || group.value === (item.groupId || '')) &&
          terms.every(term => term.startsWith('#')
            ? item.tags.some(tag => tag.toLowerCase() === term.slice(1))
            : `${item.title} ${item.summary || ''}`.toLowerCase().includes(term)));
        list.innerHTML = records.map(item =>
          `<div class="ia-row" data-item="${esc(item.id)}">
            <button data-edit-item><span>${esc(item.title)}</span><small>${esc(groups.get(item.groupId) || '未分组')}</small></button>
            ${available.has(item.id) ? `<button data-use-capsule>${action}</button>` : ''}
          </div>`).join('') || `<p>${state.items.length ? '未找到匹配的胶囊' : '胶囊库为空'}</p>`;
      }
      list.onclick = e => {
        const id = e.target.closest('[data-item]')?.dataset.item;
        if (!id || !e.target.closest('button')) return;
        if (e.target.closest('[data-use-capsule]')) {
          if (!select?.isConnected || !available.has(id)) return;
          panel.close();
          select.value = id;
          if (select.value === id) select.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
        go('graph');
        if (active() === 'graph') host.manageCapsule(id);
      };
      filter.oninput = group.onchange = render;
      render();
    }

    $('#ia-home').onclick = () => open('project');
    body.addEventListener('click', e => {
      const action = e.target.closest('[data-command-local]')?.dataset.commandLocal;
      if (!action) return;
      if (action === 'library') {
        panel.close();
        return $('#btn-projects').click();
      }
      const to = action === 'layouts' ? 'mapping' : action === 'kits' ? 'level' : 'graph';
      go(to);
      if (active() !== to) return;
      if (action === 'new') return $('#btn-new-capsule').click();
      if (action === 'groups') {
        reveal('right');
        return $('#tab-groups').click();
      }
      reveal('left');
      if (action === 'layouts') return $('[data-resource=templates]').click();
      const tab = $('#ld-left [data-ld=tab][data-val=kits]');
      if (tab) tab.click();
      else host.toast('请先选择或新建关卡');
    });
    return { links, open };
  };
})();
