'use strict';
(() => {
  const X = window.WorkspaceIO,
    { esc } = K;
  const { select, box, button, bytes } = X.ui;
  const scopes = (X.scopeNames = {
    all: '整个工作区',
    ecModels: '指定经济模型',
    ecDefinitions: '指定数值定义',
    ecTables: '指定数值表',
    ecCurves: '指定数值曲线',
    ecPlans: '指定数值方案',
    ecScenarios: '指定推演方案',
    ecStrategies: '指定玩家策略',
    ecBatches: '指定独立实验',
    ecCases: '指定数值验证用例',
    ecStudies: '指定参数实验',
    ecRecipes: '指定生产配方',
    ecStores: '指定商店',
    ecOffers: '指定商品',
    ecDrops: '指定掉落表',
    ecEndings: '指定结束结果',
    ecBins: '指定容器',
    ecTemplates: '指定属性模板',
    ecQueries: '指定查表规则',
    ecSubjects: '指定情境取值',
    behaviorPlans: '指定行为方案',
    machines: '指定状态图',
    behaviorInputs: '指定事件或参数',
    behaviorScenes: '指定测试场景',
    behaviorCases: '指定验证用例',
    behaviorExperiments: '指定批量实验',
    behaviorRecords: '指定推演记录',
    behaviorResults: '指定实验结果',
    levels: '指定关卡',
    ...window.PG.exchangeScopes,
    ...window.UID.exchangeScopes,
    routes: '路线',
    generators: '生成器',
    triggers: '事件链',
    players: '玩家模型',
    journeys: '玩家路线方案',
    cases: '验证用例',
    runs: '走查记录',
    reviews: '检查处理',
    floors: '空间层',
    layers: '图层',
    areas: '区域',
    selection: '框选实例',
    systems: '指定封闭系统',
    loops: '指定环路',
    plans: '指定控制方案'
  });
  const list = (rows, key, ids) =>
    '<div class="io-grid">' +
    rows.map((a) => box(key, X.name(a), ids.includes(a.id), a.id)).join('') +
    '</div>';
  function economyLists(data) {
    const groups = X.allowed.economy.filter(k => data[k]?.length);
    const links = window.EC.deliveryReferences(data);
    const context = links.length ? '<p>只保留标识，换工程后请核对' +
      esc([...new Set(links.map(a => a.name))].join('、')) + '的对应关系（共 ' + links.length + ' 项）。</p>' : '';
    if (data.ecScope?.external.length) groups.unshift('external');
    const title = data.ecScope?.external.length
      ? '核对随附对象 · ' + data.ecScope.external.length + ' 项需原工程支持'
      : '核对随附对象';
    return context + '<details data-economic-lists><summary>' + esc(title) + '</summary>' + groups.map(k => {
      const title = k === 'external' ? '需原工程支持或重新对应' : X.labels[k];
      const count = k === 'external' ? data.ecScope.external.length : data[k].length;
      return '<details data-economic-list="' + k + '"><summary>' + esc(title) + ' · ' + count +
        '</summary><div></div></details>';
    }).join('') + '</details>';
  }
  // Opening the dialog should not build tens of thousands of row labels.
  function bindEconomyLists(body, data, state) {
    let index;
    for (const el of body.querySelectorAll('details[data-economic-list]')) {
      const k = el.dataset.economicList;
      const entries = k === 'external' ? data.ecScope.external : data[k];
      const container = el.querySelector('div'), size = 50;
      let offset = 0;
      const label = r => {
        if (k === 'external') return X.labels[r.kind] + ' · ' + r.name;
        if (k === 'groups' || data.mode === 'delta') return X.name(r);
        index ??= window.EC.byId(state);
        return window.EC.display(index, k, r);
      };
      function show() {
        const list = entries.slice(offset, offset + size);
        const pager = entries.length > size
          ? '<div class="io-row">' + (offset ? button('earlier', '上一页') : '') +
            (offset + 1) + '–' + (offset + list.length) + ' / ' + entries.length +
            (offset + size < entries.length ? button('later', '下一页') : '') + '</div>'
          : '';
        container.innerHTML = pager + '<p>' + list.map(r => esc(label(r))).join('、') + '</p>';
      }
      el.ontoggle = () => { if (el.open) show(); };
      container.onclick = e => {
        const action = e.target.closest('button')?.dataset.io;
        if (!action) return;
        offset += action === 'earlier' ? -size : size;
        show();
      };
    }
  }

  // Keep scope defaults local to the editor that initiated the export.
  X.localRange = (host,w,rows) => {
    const valid = (kind,ids) => {
      if (!ids?.length) return [];
      const set = new Set(ids);
      return (rows[kind] || []).filter(r=>set.has(r.id)).map(r=>r.id);
    };
    const one = (scope,id) => id && valid(scope,[id]).length ? {scope,ids:[id]} : {};
    const selection = (ids,fallback={}) => ids.length ? {scope:'selection',ids} : fallback;
    if (w==='graph') return selection(valid('instances',host.selection()),one('systems',host.system()));
    if (w==='cycle') return one('loops',host.cycle());
    if (w==='mapping') return one('plans',host.mapping());
    if (w==='ui') {
      const current = host.ui();
      const scope = current.view === 'flow' ? 'uiFlows' : current.view === 'feedback' ? 'uiFeedback'
        : valid('uiPages', current.uiPages).length ? 'uiPages' : 'uiPlans';
      return one(scope, current[scope]?.[0]);
    }
    if (w==='level') {
      const a=host.level();
      return selection(valid('objects',a.ids),one('levels',a.id));
    }
    if (w==='progression') {
      const a=host.progression();
      return selection(valid('growthItems',a.ids),one('growthGraphs',a.id));
    }
    if (w==='behavior') {
      const a=host.behavior();
      return selection(a.ids,one('behaviorPlans',a.behaviorPlans));
    }
    if (w==='economy') return selection(host.economy());
    if (w==='writing') return selection(host.writing());
    return {};
  };
  function omittedLayouts(a, opt) {
    const plans = new Set(opt.scope === 'all' ? a.plans.map(p => p.id) : opt.ids);
    const sheets = new Set(a.uiPlans.filter(p => plans.has(p.sourceId)).map(p => p.id));
    const layouts = a.uiLayouts.filter(r => plans.has(r.planId) || sheets.has(r.uiId));
    if (!layouts.length) return;
    const games = new Map(a.gameScenes.map(g => [g.id, g.name]));
    const devices = new Map(a.uiDevices.map(d => [d.id, d.name]));
    const labels = new Set();
    for (const r of layouts) {
      if (r.uiId) sheets.add(r.uiId);
      const device = devices.get(r.deviceId) || r.deviceId?.replace(/^@/, '');
      labels.add([games.get(r.gameId), device, r.rotated && '旋转'].filter(Boolean).join(' · ') || '方案搭配');
    }
    return { ids: [...sheets], count: layouts.length, labels: [...labels].join('、') };
  }
  X.ui.export = (s) => {
    const { host, page, body, at, notice, clipboard, $ } = s,
      state = host.state(),
      a = X.rows(state);
    const opt = { scope: 'all', tree: 'only', ids: [], attachments: [], source: host.source() };
    if (s.options?.local) Object.assign(opt, X.localRange(host, s.w, a));
    if (s.options?.transfer?.area === s.w) {
      const {scope, ids} = s.options.transfer;
      if (scope) Object.assign(opt, {scope, ids:ids || []});
    }
    if (s.options?.economy && s.w === 'economy') Object.assign(opt, s.options.economy);
    if (s.options?.growth && s.w === 'progression') Object.assign(opt, s.options.growth);
    if (s.w === 'behavior' && s.options?.behaviorExport) Object.assign(opt, s.options.behaviorExport);
    if (s.levelIds && s.w === 'level') {
      opt.scope = 'levels';
      opt.ids = s.levelIds;
    }
    let data,
      basis = '';
    function render() {
      const scroll = body.scrollTop;
      const w = s.w,
        scope = opt.scope;
      const origins = [
        ...new Set((state.exchange?.links || []).filter((l) => l.workspace === w).map((l) => l.source))
      ];
      const bases = [
        ['', '完整内容'],
        ...origins.map((o) => ['o' + o, '上次同步 · ' + o]),
        ...(state.snapshots || []).map((t) => [
          's' + t.id,
          '快照 · ' + t.name + ' · ' + new Date(t.time).toLocaleString('zh-CN')
        ])
      ];
      let fields =
        '<div class="io-grid">' +
        select('workspace', '工作区', Object.entries(X.names), w) +
        select(
          'scope',
          '导出范围',
          X.scopes[w].map((k) => [k, w === 'economy' && k === 'selection' ? '当前数值选区' : ['level', 'progression', 'behavior', 'writing'].includes(w) && k === 'selection' ? '当前选区' : scopes[k]]),
          scope
        ) +
        select('basis', '内容与比较基准', bases, basis) +
        '</div>';
      if (w === 'level') {
        if (scope === 'cases')
          fields += '<p>同时带上用例所在关卡的地形、对象、通路、事件、巡逻和生成规则，供接收方重跑。</p>';
        a.areas = a.objects.filter((o) => o.kind === 'area');
        fields += window.LD.scopeUI.options(a, opt);
        fields += box('light', '精简图片，保留素材标识与布局', opt.light);
        if (['all', 'levels'].includes(scope) && (a.versions.length || a.runs.length))
          fields += box('history', '包含关卡快照、历史胶囊定义和走查记录', opt.history);
      }
      if (w === 'progression') fields += window.PG.scopeOptions(a, opt);
      else if (!['all', 'selection'].includes(scope))
        fields += a[scope].length
          ? list(a[scope], 'ids', opt.ids)
          : '<p>还没有可选的' + (X.labels[scope] || scopes[scope]) + '。</p>';
      if (scope === 'selection' && w === 'economy') fields +=
        '<p>组合选区只允许合并。可在数值推演的「交付」中追加内容或逐项排除依赖。</p>' +
        select('dependencies','随附内容',[['auto','计算所需的定义与数据'],['picked','只带所选内容和外部标识']],opt.dependencies || 'auto');
      if (scope === 'selection' && w === 'graph') fields += box('expand', '扩选到完整封闭系统', opt.expand);
      if (scope === 'loops')
        fields += select(
          'tree',
          '包含层级',
          [
            ['only', '仅选中环路'],
            ['children', '含全部子环路'],
            ['family', '完整父子层级']
          ],
          opt.tree
        );
      if (w === 'ui')
        fields += box('light', '精简素材，保留引用和布局，省略图片、字体和声音文件', opt.light) +
          (scope==='all'?'<p>包含界面设计及搭配所用的控制方案、输入绑定和胶囊。仅携带引用到的素材。</p>':
           select('uiInclude','随附内容',Object.entries(window.UID.packages),opt.uiInclude||'linked'));
      if (w === 'mapping')
        fields +=
          box('light', '精简素材，保留名称和位置，省略图片', opt.light) +
          box('usedOnly', '只带方案实际使用的胶囊', opt.usedOnly);
      const omitted = w === 'mapping' && omittedLayouts(a, opt);
      if (omitted)
        fields += '<p class="io-warning">操作映射 JSON 不含 ' + omitted.count + ' 处布局调整（' +
          esc(omitted.labels) + '）。</p>' + button('withLayouts', '改用界面 JSON，保留布局');
      let message = '',
        src = '';
      try {
        opt.origin = basis.startsWith('o') ? basis.slice(1) : undefined;
        opt.snapshot = basis.startsWith('s') ? basis.slice(1) : undefined;
        data = basis ? X.delta(state, w, opt) : X.exportData(state, w, opt);
        if (data.uiScope) fields += '<p>选中 '+data.uiScope.ids.length+' 项。'+(data.uiScope.include==='only'?'需在原工程或已匹配依赖的工程中合并。':'导入时可检查共享定义的其他使用位置。')+'</p>';
        if (w === 'writing') {
          fields += '<p>稿件需要接收方重新审核。规范先进入建议列表。胶囊只传标识。</p>';
          if (scope === 'all' && state.writing.standards?.length) fields += box('privateStandards', '包含内部设定、揭露范围与规范私注', opt.privateStandards);
        }
        if (w === 'level') fields += window.LD.scopeUI.manifest(data);
        if (w === 'economy') fields += economyLists(data);
        if (w === 'progression') fields += window.PG.scopeManifest(a, data, opt, state);
        if (w === 'behavior' && !basis) {
          if (scope === 'behaviorPlans') {
            if (a.behaviorPlans.some(r => (r.baseId || r.baseRef) && opt.ids.includes(r.id))) {
              fields += box('independent','导出为独立方案，合并当前生效的继承内容',opt.independent);
              if (!opt.independent) fields += box('omitParents','只保留父方案引用与局部覆盖，省略父方案定义',opt.omitParents);
            }
            const offered = opt.excludeCases?.length || opt.omitHistory
              ? X.exportData(state,w,{...opt,excludeCases:[],omitHistory:false}) : data;
            if (offered.behaviorCases.length) fields += '<details '+(opt.expandCases?'open':'')+
              '><summary>随附用例 · '+data.behaviorCases.length+' / '+offered.behaviorCases.length+'</summary>'+
              '<p>取消用例后，依赖它的批量实验和所有历史存档也会省略。</p>'+
              list(offered.behaviorCases,'sbCases',data.behaviorCases.map(a=>a.id))+'</details>';
            if ([...window.SB.archiveKinds,'behaviorVersions'].some(k=>offered[k].length)&&!opt.excludeCases?.length)
              fields += box('omitHistory','省略方案快照、推演记录与实验结果',opt.omitHistory);
            if (data.behaviorPartial) fields += '<p>这份文件只用于合并，接收方原有的用例与存档会保留。</p>';
          }
          if (['machines','selection'].includes(scope))
            fields += box('omitCalls','仅保留调用引用，省略未选择的子行为',opt.omitCalls);
          const refs = window.SB.pending(data).filter(v=>v.hint!=='baseRef'||v.k==='behaviorPlans');
          if (refs.length) fields += '<details><summary>待接回的外部引用 · '+refs.length+'</summary>'+
            refs.map(a=>'<p>'+esc(window.SB.externalKind(a)+' · '+a.ref.name)+'</p>').join('')+'</details>';
          const omitted = a.states.length - data.states.length;
          const offered = opt.excludeCapsules?.length ? X.exportData(state, w, {...opt, excludeCapsules: []}).items : data.items;
          const attached = data.items.map(i => i.id);
          if (offered.length) fields += '<details ' + (opt.expandCapsules ? 'open' : '') +
            '><summary>随附胶囊 · ' + attached.length + ' / ' + offered.length + '</summary>' +
            '<p>取消勾选只保留来源、标识和名称。随附胶囊的属性所引用的胶囊也会一起带上。</p>' +
            list(offered, 'capsules', attached) + '</details>';
          fields += '<p>省略 ' + omitted + ' 个状态。实例覆盖仅含关卡对象标识。' +
            (scope === 'selection' ? '仅带两端均入选的转换。' : '') + '</p>';
        }
        if (!basis && w === 'cycle') {
          const systems = a.systems.filter((t) => data.refs.some((r) => r.kind === 'system' && r.id === t.id));
          if (systems.length)
            fields +=
              '<div class="io-list"><strong>附带封闭系统的完整内容</strong>' +
              list(systems, 'attachments', opt.attachments) +
              '</div>';
        }
        const counts = X.kinds.filter((k) => data[k]?.length).map((k) => X.labels[k] + ' ' + data[k].length);
        if (w === 'writing') counts.push(...window.GW.fileCounts(data));
        if (!basis && state.workbench?.bookmarks?.some(b => b.target.area === w)) {
          fields += box('sharedBookmarks', '附带范围内的共享书签', opt.sharedBookmarks);
          if (opt.sharedBookmarks) counts.push('共享书签 ' + (data.sharedBookmarks?.length || 0));
        }
        if (data.growthEdits?.length) counts.push('逐级修改 ' + data.growthEdits.length);
        if (basis) counts.push('删除 ' + Object.values(data.delete).flat().length);
        src = JSON.stringify(data, null, 2);
        message = counts.join(' · ') + '　' + bytes(src);
        if (w === 'graph' && scope !== 'all' && !basis)
          message +=
            '。已省略 ' +
            ['instances', 'edges', 'systems']
              .map((k) => X.labels[k] + ' ' + (a[k].length - data[k].length))
              .join('、');
        if (basis && counts.length === 1 && !Object.values(data.delete).flat().length) {
          message = '与所选基准相比没有变化。';
          src = '';
        }
      } catch (e) {
        message = e.message;
      }
      page(
        fields +
          '<p>' +
          esc(message) +
          '</p>' +
          (src ? '<label>工作区 JSON v1<textarea readonly spellcheck="false"></textarea></label>' : ''),
        src ? button('copy', '复制 JSON') + button('download', '下载 JSON', true) : ''
      );
      if (omitted) at('withLayouts').onclick = () => {
        s.w = 'ui';
        s.options = { transfer: { area: 'ui', scope: 'uiPlans', ids: omitted.ids } };
        body.scrollTop = 0;
        X.ui.export(s);
      };
      if (w === 'economy' && data) bindEconomyLists(body, data, state);
      body.scrollTop = scroll;
      body.onclick = (e) => {
        const el = e.target.closest('[data-less]');
        if (el) {
          opt.extend.splice(+el.dataset.less, 1);
          render();
        }
      };
      body.onchange = (e) => {
        const el = e.target,
          key = el.name;
        if (key === 'workspace') {
          s.w = el.value;
          s.options = undefined;
          s.levelIds = undefined;
          return X.ui.export(s);
        }
        if (w === 'progression' && window.PG.scopeChange(body, opt, el)) return render();
        if (w === 'level' && window.LD.scopeUI.change(opt, el)) return render();
        if (w === 'behavior' && key === 'sbCases') {
          opt.expandCases = true;
          opt.excludeCases = Array.from(body.querySelectorAll('[name=sbCases]:not(:checked)'), el => el.value);
          return render();
        }
        if (w === 'behavior' && key === 'independent') opt.omitParents = false;
        if (w === 'behavior' && key === 'capsules') {
          opt.expandCapsules = true;
          opt.excludeCapsules = Array.from(body.querySelectorAll('[name=capsules]:not(:checked)'), el => el.value);
          return render();
        }
        if (key === 'scope') {
          if (w === 'behavior') Object.assign(opt,{excludeCapsules:[],excludeCases:[],independent:false,omitHistory:false,omitParents:false,omitCalls:false});
          if (w === 'economy') {
            opt.exclude = [];
            opt.dependencies = 'auto';
          }
          if (w === 'progression') opt.extra = {};
          if (w === 'level') window.LD.scopeUI.clear(opt);
          opt.scope = el.value;
          opt.ids =
            opt.scope === 'selection'
              ? w === 'writing' ? host.writing() : w === 'level'
                ? host.level().ids
                : w === 'progression' ? host.progression().ids
                : w === 'economy' ? host.economy() : w === 'behavior' ? host.behavior().ids : host.selection()
              : w === 'progression' && opt.scope === 'growthGraphs' && host.progression().id ? [host.progression().id]
              : w === 'progression' && ['growthItems', 'growthBranches'].includes(opt.scope) ? host.progression().ids
              : w === 'ui' && host.ui()[opt.scope] ? host.ui()[opt.scope].filter(id=>a[opt.scope].some(r=>r.id===id))
              : w === 'behavior' && host.behavior()[opt.scope] ? [host.behavior()[opt.scope]]
              : w === 'level' && opt.scope === 'levels' && host.level().id
                ? [host.level().id]
                : opt.scope === 'systems' && host.system()
                  ? [host.system()]
                  : [];
          opt.attachments = [];
        } else if (key === 'basis') basis = el.value;
        else if (['ids', 'attachments'].includes(key))
          opt[key] = Array.from(body.querySelectorAll('[name=' + key + ']:checked'), (n) => n.value);
        else if (key) opt[key] = el.type === 'checkbox' ? el.checked : el.value;
        render();
      };
      if (!src) return;
      const field = $('textarea');
      field.value = src;
      field.oncopy = () => host.rememberSource();
      at('copy').onclick = () => {
        host.rememberSource();
        clipboard(field);
      };
      at('download').onclick = () => {
        host.rememberSource();
        K.archive.download(state.meta.title + '.' + w + '.json', new Blob([src], { type: 'application/json' }));
        notice.textContent = '已请求下载 ' + X.names[w] + ' JSON';
      };
    }
    render();
  };
})();
