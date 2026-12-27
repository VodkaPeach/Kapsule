'use strict';
(() => {
  const { $, esc } = K;
  const sources = {builtin:'内置模板',project:'工程模板',personal:'个人模板'};
  const options = choices => Object.entries(choices).map(([id,label]) =>
    `<option value="${esc(id)}">${esc(label)}</option>`).join('');
  const counts = (rows, labels) => Object.keys(labels).filter(k => rows[k]?.length)
    .map(k => `${labels[k]} ${rows[k].length}`).join('、');
  // Report the owning editor's defaults. The user can still review each match or cancel in its normal form.
  function review(s, entry) {
    const {area,source,row:r,file} = entry;
    const groups = new Map(), current = new Map(s.items.map(i=>[i.id,i]));
    const record = (label,title) => {
      if (!groups.has(label)) groups.set(label,[]);
      groups.get(label).push(title);
    };
    let description, picture = '';
    if (area === 'mapping') {
      const p = r.scheme;
      description = `新增 1 套独立方案，含 ${p.bindings.length} 条映射、${p.nodes?.length || 0} 个触屏元素。也可只使用布局。`;
      for (const a of r.items) {
        const matches = s.items.filter(i=>i.title === a.title && (K.role(s,i) || 'mechanism') === a.role);
        record(matches.length === 1 ? '默认复用' : matches.length ? '同名待选，默认新建' : '默认新建',a.title);
      }
    }
    if (area === 'ui') {
      const U=window.UID,X=window.WorkspaceIO;
      description=`从模板创建独立设计。${counts(r.data,Object.fromEntries(X.uiKinds.map(k=>[k,X.labels[k]])))}。可在下一步调整依赖。`;
      for (const a of U.templateOptions(s,r,source==='project')) {
        record(a.selected==='@new'?'默认新建，可手动复用':'默认复用',X.labels[a.k]+' · '+a.name);
      }
    }
    if (area === 'level') {
      description = `放置 ${r.members.length} 个对象${r.links?.length ? `和 ${r.links.length} 条通道` : ''}。` +
        (file ? '先将组合模板引入工程。' : '选择放置位置后才会新增对象。');
      const portable = file || LD.portableKit(s,r);
      picture = LD.kitPreview(r,portable,460,145);
      for (const {a,candidate,choices} of LD.matchCapsules(s,portable,file ? null : (_,id)=>id)) {
        const ambiguous = choices.filter(i=>i.title === a.title).length > 1;
        record(candidate ? '默认复用' : ambiguous ? '同名待选，默认新建' : '默认新建',a.title);
      }
    }
    if (area === 'progression') {
      const f = r.file;
      const foreign = source === 'personal' && f.source !== window.WorkspaceIO.currentSource();
      const bind = PG.binding(r,foreign);
      description = `模板包含${counts(f,PG.labels)}。放置范围和规则复用方式在下一步选择。`;
      const manual = foreign || (f.items || []).some(i=>!current.has(bind('items',i.id)));
      for (const item of f.items || []) record(manual?'需手动匹配':'默认复用',current.get(bind('items',item.id))?.title || item.title);
    }
    if (area === 'behavior') {
      const data = SB.expandBlueprint(r.data);
      description = `独立引入 ${data.behaviorPlans.length} 份方案、${data.machines.length} 台状态机和 ${data.states.length} 个状态。`;
      for (const dep of SB.dependenciesOf(s,data)) record('默认新建，可手动复用',dep.item.title);
    }
    if (area === 'economy') {
      const definitions = new Map(s.economy.ecDefinitions.map(d=>[d.id,d.name]));
      description = `复用 ${r.definitionIds.length} 项数值定义。选择使用方后可预览关联变化。`;
      for (const id of r.definitionIds) record('数值定义',definitions.get(id));
      for (const id of r.capsuleIds || []) record('已关联的胶囊',current.get(id)?.title);
    }
    return `<p>${esc(description)}</p>${picture ? `<div class="ia-kit-preview">${picture}</div>` : ''}` +
      ([...groups].map(([title,list]) => `<h3>${title} · ${list.length}</h3><p>${esc(list.join('、'))}</p>`).join('') ||
      '<p>无需匹配胶囊。</p>');
  }
  function apply(host, entry) {
    const {area,row,file,source} = entry;
    if (area === 'economy') {
      const target = [...K.eachTarget(host.getState(),area)].find(t=>t.kind==='ecTemplates' && t.id===row.id);
      if (!target) return host.toast('模板已移除');
      host.panel.close();
      return host.navigate({ ...target, openTemplate: true });
    }
    host.go(area);
    if (host.active() !== area) return;
    if (area === 'mapping') K.layoutTemplates.apply(row);
    if (area === 'ui') window.UID.openTemplate(row,source==='project');
    if (area === 'level') LD.openKit(row,file);
    if (area === 'progression') PG.openShelf(source==='personal'?'personal':'growthTemplates',row.id);
    if (area === 'behavior') SB.openPersonal(row);
  }
  K.showTemplateLibrary = host => {
    const {body,getState,name,revision} = host;
    const rows = [], s = getState(), rev = revision();
    const el = document.createElement('section');
    body.append(el);
    el.id = 'ia-template-library';
    let area = '', source = '', type = '', query = '', scroll = 0;
    const add = (area,source,type,row,file) => rows.push({area,source,type,row,file});
    const layout = (r,owner) => add('mapping',owner,r.kind,r);
    const growth = (r,owner) => add('progression',owner,PG.exchangeScopes[r.file.scope] || '成长模板',r);
    for (const t of K.layoutTemplates.builtins) layout(t,'builtin');
    const ui = (r,owner)=>add('ui',owner,window.WorkspaceIO.labels[r.data.scope],r);
    for(const t of s.uiDesign?.templates || [])ui(t,'project');
    for (const t of s.levelDesign.kits) add('level','project','组合模板',t);
    for (const t of s.progression.growthTemplates) growth(t,'project');
    for (const t of s.economy.ecTemplates) add('economy','project','属性模板',t);
    function details(entry) {
      scroll = body.scrollTop;
      let preview, error;
      try { preview = review(s,entry); } catch (e) { error = e.message; }
      el.innerHTML = `<button id="ia-template-back">← 返回模板列表</button>
        <div class="ia-preview"><h2>${esc(entry.row.name)}</h2>
        <small>${name(entry.area)} · ${sources[entry.source]} · ${esc(entry.type)}</small>
        ${error ? `<p>无法预览这份模板。${esc(error)}</p>` : preview}
        <button id="ia-template-use" ${error?'disabled':''}>${
          entry.area === 'level' && !entry.file && s.levelDesign.levels.length ? '选择放置位置' : `在${name(entry.area)}中继续`}</button></div>`;
      body.scrollTop = 0;
      $('#ia-template-use').onclick = () => {
        if (getState() !== s || rev !== revision()) return host.toast('工程已变化，请重新打开模板库。');
        apply(host,entry);
      };
      $('#ia-template-back').onclick = list;
      $('#ia-template-back').focus();
    }
    let ready = false;
    const failed = [];
    function list() {
      const areas = ['mapping','ui','level','progression','behavior','economy'];
      const choices = [...new Set(rows.map(t=>t.type))];
      el.innerHTML = `<div class="ia-capsule-head">
        <input id="ia-template-query" type="search" class="field-input" placeholder="名称、说明或分类" aria-label="搜索模板">
        <select class="field-input" id="ia-template-area" aria-label="模板工作区"><option value="">全部工作区</option>
          ${options(Object.fromEntries(areas.map(a=>[a,name(a)])))}</select>
        <select class="field-input" id="ia-template-source" aria-label="模板归属"><option value="">全部来源</option>${options(sources)}</select>
        <select class="field-input" id="ia-template-type" aria-label="模板类型"><option value="">全部类型</option>
          ${options(Object.fromEntries(choices.map(c=>[c,c])))}</select></div>
        <div id="ia-template-results" data-ready="${ready}"></div>
        <div class="ia-row ia-image-actions">
          <button data-command-local="layouts">管理设备布局模板</button>
          <button data-command-local="kits">管理关卡组合模板</button></div>
        ${failed.length?`<p role="status">${failed.join('、')}的个人模板暂时无法读取。其他模板仍可使用。</p>`:''}`;
      const filter = $('#ia-template-query'), owner = $('#ia-template-source'), kind = $('#ia-template-type'), workspace = $('#ia-template-area');
      const results = $('#ia-template-results');
      filter.value = query;
      workspace.value = area;
      owner.value = source;
      kind.value = type;
      function render() {
        query = filter.value;
        area = workspace.value;
        source = owner.value;
        type = kind.value;
        const terms = query.trim().toLowerCase().split(/\s+/);
        const hits = rows.filter(t => (!area || area===t.area) && (!source || source===t.source) &&
          (!type || type===t.type) && terms.every(term=>[t.row.name,t.row.description,t.row.notes,t.row.category,t.type]
            .join(' ').toLowerCase().includes(term)));
        results.innerHTML = hits.map((t,i)=>`<button data-template="${i}"><span>${esc(t.row.name)}</span>
          <small>${name(t.area)} · ${sources[t.source]} · ${esc(t.type)}</small></button>`).join('') ||
          `<p>${ready?'没有符合条件的模板。':'正在读取本机模板…'}</p>`;
        results.onclick = e => {
          const b = e.target.closest('[data-template]');
          if (b) details(hits[b.dataset.template]);
        };
      }
      filter.oninput = owner.onchange = kind.onchange = workspace.onchange = render;
      render();
      body.scrollTop = scroll;
      filter.focus({preventScroll:true});
    }
    list();
    const sourcesOnDevice = [
      ['mapping',K.layoutTemplates.personal,r=>layout(r,'personal')],
      ['ui',()=>window.UID.shelf('templates'),r=>ui(r,'personal')],
      ['level',()=>LD.personalKits(),f=>add('level','personal','组合模板',f.kit,f)],
      ['progression',()=>PG.shelf('personal'),r=>growth(r,'personal')],
      ['behavior',()=>SB.personal(),r=>add('behavior','personal','行为方案',r)]
    ];
    Promise.all(sourcesOnDevice.map(async ([area,load,insert]) => {
      try { for (const r of await load()) insert(r); }
      catch { failed.push(name(area)); }
    })).then(() => {
      ready = true;
      if (el.isConnected && el.querySelector('#ia-template-results')) list();
    });
  };
})();
