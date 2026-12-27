'use strict';
(() => {
  const examples = {
    ui: window.UID.minimal(),
    economy: window.EC.minimal(),
    behavior: window.SB.minimal(),
    level: window.LD.minimal(),
    progression: window.PG.minimal(),
    graph: {
      type: 'kapsule-workspace',
      version: 1,
      workspace: 'graph',
      source: 'demo-graph',
      items: [{ id: 'air', title: '氧气' }],
      instances: [{ id: 'a', capsuleId: 'air' }]
    },
    cycle: {
      type: 'kapsule-workspace',
      version: 1,
      workspace: 'cycle',
      source: 'demo-cycle',
      phases: [
        { id: '搜', name: '搜索' },
        { id: '撤', name: '撤离' }
      ],
      loops: [
        {
          id: 'outer',
          name: '探索',
          phases: ['搜', '撤'],
          start: '搜',
          flows: [
            { from: '搜', to: '撤', label: '氧气不足' },
            { from: '撤', to: '搜', sign: '+' }
          ]
        }
      ]
    },
    mapping: {
      type: 'kapsule-workspace',
      version: 1,
      workspace: 'mapping',
      source: 'demo-mapping',
      items: [{ id: 'dive', title: '下潜', groupId: 'fixed-action' }],
      plans: [
        {
          id: 'p',
          name: '探索',
          bindings: [
            { id: 'key', platform: 'keyboard', base: { keys: ['E'], targets: ['dive'], trigger: '单击' } }
          ]
        }
      ]
    }
  };
  const X = window.WorkspaceIO;
  const rules = {
    ui: 'scope 可取 all，局部交换时用对应集合名（如 uiPlans、uiPages、uiFlows、uiDeliveries），uiScope.ids 列出所选对象，uiScope.include 可取 linked、related 或 only。增量保留原范围和来源。gameScenes 用 links 中的 planId 和 sceneId 明确关联操作场景，同名不能推断为同一场景。uiPlans 以 sourceId 沿用 plans 内 hud 为 true 的展示元素和底图，独立界面用自己的 nodes。共享控件和槽位只保留在 plans[].nodes，槽位输入为控件标识加 /1、/2 等。capsuleId 引用 items，不创建关系实例。x、y 是中心坐标，w、h 为正数。uiDevices 逐台指定宽高、四边安全边距、开孔和圆角。uiLayouts 每条指定 nodeId、kind 和 scope。hud 需要 uiId，control 需要 planId。scene 加 gameId，pair 需要 uiId 和 planId，device 加 deviceId，combo 四项都要。values 仅写明确覆盖的布局属性，created 为 true 表示仅在此范围新增。逐属性优先级为基础、场景、搭配、设备、完整组合。更新时 values 和 nodes 都要给出完整新值。隐藏用 hidden，不改操作绑定。uiComponents.parts 中的 node 是完整 HUD 默认值，实例的 componentId、partId、placementId 标识组件、成员和同组实例。ownProps 仅列出局部修改。uiStyles 用 values，uiThemes.rules 通过 styleId 覆盖样式。图片和字体用 assetId、fontId 引用 uiAssets。图片文件沿用 mediaId，字体与声音用 fileId 引用 uiFiles。缺文件时保留标识，不伪造文件或授权声明。uiDisplays.sources 分开指定 current、max、time、threshold、input、text。按稳定标识读取确切库存和取值对象，无来源时用 literal 示例并说明，不能把未知值填零。states 按原值判断，when 进入、until 解除、priority 控制冲突。uiPreviews 只保存预览条件，uiWorlds 按关卡玩家视野过滤。不得以界面改值覆盖真实推演或补造关卡编号。uiPages 保存复用页面和独有 HUD，uiLayouts.kind 为 page 时用 pageId 和局部 nodeId 定位。uiFlows.nodes 仅排布流程图。uiRoutes 用 trigger、effect 与 when 设置响应，沿用已有动作和槽位。uiCases 保存临时走查步骤与预期状态，操作请求不得直接修改库存。uiFeedback.tracks 时间用秒，strength 为 0 到 1。uiMotions.frames 按 at 升序排列，values 仅填写当前帧的属性。uiLessons.steps 将确认已读与独立操作分开。声音或触觉无法核实时注明待体验。uiCopyLinks 通过 entryId、usageId 与 revisionId 只读引用文案策划，可以用 sample 试排，不接受批准声明。uiLanguages 显式列出试排语言和 fonts 备用顺序。uiChecks 只发送检查条件，不能携带伪造通过结果。uiDeliveries.situations 按交付顺序引用方案、场景、设备和预览条件。新增交付设置只写草稿，将 embed、legacyImages 和 all 设为 false。已有交付状态、工作区范围、分发许可由策划确认。界面文件不能删除工程胶囊、控制方案或素材。',
    progression: window.PG.aiRules,
    economy: window.EC.exchangeRules(),
    behavior: window.SB.rules,
    level:
      'levels 需要 id、name，view 取 top 或 side，unit 默认为米，meters 为一个单位的米数。floors 用 levelId 指向关卡，layers 用 floorId 指向空间层。每张关卡至少一个空间层，每层至少一个图层。objects 每项用 id、kind、floorId、layerId。kind 可用 ' +
      Object.keys(window.LD.kinds).join('、') +
      '。完整文件仅一层时可省略 floorId 与 layerId。instance 必须用 capsuleId 引用已有胶囊或随附 items 中的 id。位置 x、y 为中心，右下为正，w、h 为实际宽高，angle 是顺时针角度。缺坐标的对象留待布置。points 用相对中心的宽高比例点对，通常为 -0.5 至 0.5。areaId 指向同层区域。blockPlayer、blockEnemy、blockSight、blockShot 分别控制四类阻挡。局部属性 attrs 用属性名到文本值的对象，恢复单项属性继承请提交移除对应键后的完整 attrs。清除宽度覆盖写 unset: ["w"]，不能同时提供 w。要修改某次放置只写 objects，禁止改写共享胶囊。' +
      (window.LD.aiRules || ''),
    graph:
      'items 每项需要 title，可用 groupId 引用 groups。instances 用 capsuleId 指向胶囊，roleTag 为局部角色。relationTypes 需要 name，direction 可用 forward、both、none。edges 需要 from、to（不同实例）和 relationTypeId，可用 label 表示动词，方向还可用 backward。systems 需要 name 和非空 nodeIds。一个实例最多属于一个系统，禁止跨边界关系。分组 shape 可用 capsule、event、resource、place。',
    cycle:
      'phases 需要 name，kind 可用 normal、choice、exit。systems 引用封闭系统，capsules 引用 items。外部系统可在 refs 写 {"kind":"system","id":"water","name":"潜水"}。loops 需要 name 和 phases 标识列表，起点 start 在环内，level 可用微、中、外，parent 禁止循环。flows 用 from、to 指向本环阶段，可内嵌在 loops 或顶层定义后按标识引用。label 写条件，sign 用 →、+、−、!，media 最多两枚胶囊，defaults 指向本环流转。',
    mapping:
      'plans 需要 name。scenes 有 id 和 name。bindings 需要 platform（keyboard、gamepad、touch）与 base。base.keys 为非空输入位列表，如 E、A 或触屏 nodes 的 id。base.targets 为动作或道具的标识，可各取一个。items 用 title 和 groupId（fixed-action 或 fixed-item）。trigger 可用单击、双击、多次点击、按住、长按、松开、切换、方向、滑动、拖拽、自定义。scene 留空为通用，changes 按场景标识给出覆盖值或 null 停用。引用素材用 media 中的 id，缺图可只写名称。'
  };
  X.levelRules = rules.level;
  function context(state, w, source) {
    if (w === 'ui') return window.UID.aiContext(state, source);
    if (w === 'behavior') return { source, ...window.SB.context(state, { scope: 'all' }) };
    const rows = X.rows(state),
      out = { source };
    if (w === 'progression') return window.PG.context(state, source);
    const fields = [
      'id',
      'name',
      'title',
      'groupId',
      'fixedRole',
      'capsuleId',
      'from',
      'to',
      'relationTypeId',
      'nodeIds',
      'parent',
      'start',
      'phases',
      'flows',
      'defaults',
      'systems',
      'capsules',
      'media'
    ];
    if (w === 'level')
      fields.push(
        'levelId',
        'floorId',
        'layerId',
        'areaId',
        'view',
        'unit',
        'meters',
        'grid',
        'kind',
        'x',
        'y',
        'w',
        'h',
        'angle',
        'points',
        'attrs',
        'use',
        'blockPlayer',
        'blockEnemy',
        'blockSight',
        'blockShot',
        'appearance',
        'ranges',
        'routeId',
        'objectId',
        'speedAttr',
        'mode',
        'style',
        'speed',
        'offset',
        'direction',
        'delay',
        'source',
        'trigger',
        'regionId',
        'draw',
        'pool',
        'min',
        'max',
        'seed',
        'skipAreas'
      );
    for (const k of [...X.common, ...X[w], ...(w === 'cycle' ? ['systems'] : [])]) {
      if (w === 'mapping' && k === 'media') continue;
      if (w === 'level' && (k === 'levelMedia' || window.LD.records[k]?.history)) continue;
      out[k] = rows[k].map((row) => {
        const stub = Object.fromEntries(fields.filter((f) => Object.hasOwn(row, f)).map((f) => [f, row[f]]));
        if (w === 'level' && k === 'routes') stub.points = row.points.map(({ notes, ...point }) => point);
        if (w === 'level') window.LD.promptRow?.(stub, row, k);
        if (w === 'economy') {
          if (k === 'items') stub.attrs = (row.attrs || []).map(({ key, type }) => ({ key, type }));
          if (X.economy.includes(k)) {
            for (const f of ['modelId', 'resourceId', 'key', 'type', 'role', 'kind', 'unit', 'definitionId', 'bindingId', 'stockId', 'ruleId', 'tableId', 'columnId', 'rowId', 'curveId', 'planId', 'origin', 'field', 'keyId', 'inputUnit', 'studyId', 'batchId', 'scenarioId', 'strategyId', 'metric', 'measure', 'direction', 'cellId', 'pointId'])
              if (Object.hasOwn(row, f)) stub[f] = row[f];
          }
        }
        if (k === 'plans') {
          stub.scenes = row.scenes.map(({ id, name }) => ({ id, name }));
          stub.bindings = row.bindings.map(({ id, platform, base }) => ({
            id,
            platform,
            keys: base.keys,
            targets: base.targets
          }));
        }
        return stub;
      });
    }
    return out;
  }
  X.prompt = (w, state, source) => w === 'writing' ? window.GW.prompt(state, source) :
    [
      '请只返回一个可导入 Kapsule 的' +
        X.names[w] +
        ' JSON 对象。type 固定为 kapsule-workspace，version 为数字 1，workspace 为 ' +
        w +
        '。',
      '从零生成时用新的稳定 source。引用对象请写唯一的中英文 id。不要按名称替代标识。' +
        (w === 'ui' ? '给出游戏画面中元素的中心位置、宽度和高度。' : w === 'economy' ? '可省略整个 ecNodes 数组，由工作台排列展示。' : '可省略坐标和颜色，颜色格式为 #RRGGBB。'),
      rules[w],
      ...(w === 'ui' ? ['完整示例（图片仅列名称）', JSON.stringify(window.UID.fullExample(), (k,v) => k === 'data' ? undefined : v), '打捞场景增量示例', JSON.stringify(window.UID.deltaExample())] : []),
      ...(w === 'progression' ? ['完整示例', JSON.stringify(window.PG.ship()), '增量示例', JSON.stringify(window.PG.deltaSample())] : []),
      ...(w === 'economy' ? [
        '完整示例 · 数值表、曲线、商店、配方、撤离、连续推演、独立实验和验证、参数实验沿用同一组标识',
        JSON.stringify(window.EC.searchSample()),
        '增量示例 · 下列文件分别基于完整示例，按需选取一项',
        JSON.stringify(window.EC.deltaSample()),
        '联动修改', JSON.stringify(window.EC.labDelta()),
        '回收与维修改动', JSON.stringify(window.EC.workshopDelta()),
        '推演条件改动', JSON.stringify(window.EC.voyageDelta()),
        '追加样本量', JSON.stringify(window.EC.fleetDelta()),
        '提高调优目标', JSON.stringify(window.EC.searchDelta()),
        '求解返程氧气的最小示例', JSON.stringify(window.EC.studyMinimal())
      ] : []),
      ...(w === 'behavior' ? ['沉船打捞示例', JSON.stringify(window.SB.ship()), '多图组合示例', JSON.stringify(window.SB.combination()), '验证用例及批量对照', JSON.stringify(window.SB.testSample()), '引擎室走查与事件联动', JSON.stringify(window.SB.jointSample()), '沉船打捞多对象验收及反例', JSON.stringify(window.SB.salvage()), '增量示例', JSON.stringify(window.SB.deltaSample())] : []),
      ...(w === 'level'
        ? [
            '完整示例',
            JSON.stringify(window.LD.ship()),
            '增量示例',
            JSON.stringify(window.LD.deltaSample()),
            ...Object.values(window.LD.specialExamples).flatMap((get) => [
              '专题示例（最小内容与沉船增量）',
              JSON.stringify(get())
            ])
          ]
        : []),
      '修改时沿用 source、id 和已有 baseline。只返回变化时用 mode 为 delta，同名数组按 id 增改。省略字段表示保留，数组字段给出完整新列表。删除只用 delete 对象按集合名列出标识，未获明确要求不得删除。不要重排已有位置。根据错误报告定位对象，只修复指出的问题。',
      '最小示例（标识仅作示范）',
      JSON.stringify(examples[w], null, 2),
      ...(state ? ['本次工程的标识和引用', JSON.stringify(context(state, w, source), null, 2)] : [])
    ].join('\n\n');
  const { button, select, box } = X.ui;
  X.ui.ai = (s) => {
    const { page, body, host, at, $, clipboard } = s;
    page(
      '<div class="io-grid">' +
        select('workspace', '生成规范', Object.entries(X.names), s.w) +
        box('context', '附带当前工程的名称、标识和引用') +
        '</div><p>不附带图片、备注或快照。复制前可检查下方内容。</p><textarea readonly aria-label="AI 生成规范"></textarea>',
      button('prompt', '复制生成规范', true)
    );
    const field = $('textarea'),
      checked = () => $('[name=context]').checked;
    const remember = () => {
      if (checked()) host.rememberSource();
    };
    body.onchange = () =>
      (field.value = X.prompt($('[name=workspace]').value, checked() ? host.state() : null, host.source()));
    body.onchange();
    field.oncopy = remember;
    at('prompt').onclick = () => {
      remember();
      clipboard(field);
    };
  };
})();
