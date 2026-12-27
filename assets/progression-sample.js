'use strict';
(() => {
  const P = window.PG;
  const base = () => ({
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'progression',
    source: 'kapsule-wreck-growth'
  });
  P.minimal = () => ({
    ...base(),
    source: 'basic-study',
    growthGraphs: [{ id: 'tech', name: '科技树' }],
    growthItems: [
      { id: 'study', art: 'basics', name: '基础工程学' },
      { id: 'plan', name: '切割器图纸' }
    ],
    growthConditions: [{ id: 'requires-study', pathId: 'plan', targetId: 'study' }]
  });
  P.ship = () => ({
    ...base(),
    name: '沉船打捞',
    scope: 'all',
    mode: 'full',
    groups: [
      { id: 'gear', name: '潜水装备', color: '#197ab3' },
      { id: 'supplies', name: '物资', color: '#ab6116' },
      { id: 'abilities', name: '作业能力', color: '#187b64' }
    ],
    items: [
      {
        id: 'cutter',
        title: '切割器',
        groupId: 'gear',
        attrs: [{ key: '切割深度', value: '4', type: 'quantity', unit: '厘米' }]
      },
      { id: 'scrap', title: '废金属', groupId: 'supplies', attrs: [{ key: '计量单位', value: '块' }] },
      { id: 'oxygen', title: '氧气瓶', groupId: 'gear' },
      {
        id: 'suit',
        title: '深潜装备',
        groupId: 'gear',
        attrs: [{ type: 'quantity', key: '承压深度', value: '100', unit: '米' }]
      },
      { id: 'core', title: '稀有核心', groupId: 'supplies' },
      { id: 'cut', title: '水下切割', groupId: 'abilities' },
      { id: 'point', title: '技能点', groupId: 'supplies' },
      { id: 'gold', title: '金币', groupId: 'supplies' }
    ],
    growthGraphs: [
      {
        id: 'tech',
        name: '装备科技树',
        description: '研究制造图纸，准备进入沉船的装备。',
        tags: ['下潜准备'],
        folder: '沉船打捞'
      },
      { id: 'skills', name: '潜水员技能树', folder: '沉船打捞' },
      {
        id: 'access',
        name: '沉船区域解锁',
        description: '取得探索资格后，在关卡设计中检查实际通行。',
        folder: '沉船打捞'
      }
    ],
    growthZones: [
      { id: 'training', graphId: 'skills', name: '潜水专精', color: '#0b9488', notes: '按任务需要选择专精' }
    ],
    growthCurves: [
      {
        id: 'xp',
        name: '潜水员升级经验',
        kind: 'linear',
        start: 2,
        count: 100,
        base: 100,
        step: 50,
        unit: '经验',
        precision: 0,
        display: 0
      },
      {
        id: 'metal-cost',
        name: '装备强化成本',
        kind: 'linear',
        start: 1,
        count: 10,
        base: 5,
        step: 1.5,
        overrides: { 2: 5 },
        unit: '块',
        precision: 0,
        display: 0,
        round: 'ceil'
      },
      {
        id: 'supply',
        name: '氧气储量增益',
        kind: 'keys',
        points: [
          { level: 1, value: 10 },
          { level: 5, value: 55 },
          { level: 10, value: 120 }
        ],
        interpolation: 'smooth',
        unit: '升'
      }
    ],
    growthShared: [
      { id: 'gear-ten', name: '装备十级强化', upgrade: 'finite', owner: 'object', maxLevel: 10 }
    ],
    growthTracks: [
      { id: 'diver', name: '潜水员等级', owner: 'actor', start: 1, max: 101, curveId: 'xp', xpName: '经验' },
      { id: 'base', name: '基地研发等级', mode: 'direct', max: 5 }
    ],
    growthRewards: [{ id: 'points', trackId: 'diver', capsuleId: 'point', amount: 1 }],
    growthStats: [
      { id: 'depth', name: '承压深度', attrKey: '承压深度', capsuleId: 'suit', unit: '米' },
      { id: 'air', name: '氧气储量', base: 60, unit: '升' }
    ],
    growthTiers: [
      {
        id: 'tank-five',
        itemId: 'tank',
        level: 5,
        custom: ['conditions', 'costs'],
        breakpoint: true,
        notes: '稀有核心强化'
      }
    ],
    growthLimits: [{ id: 'speciality', graphId: 'skills', name: '潜水专精', max: 1 }],
    growthBookmarks: [
      { id: 'base', graphId: 'tech', name: '基础研究与制造', pose: { x: 60, y: 112, z: 0.85 } }
    ],
    growthItems: [
      { id: 'study', art: 'basics', name: '基础工程学', graphId: 'tech', x: 0, y: 80 },
      {
        id: 'blueprint',
        art: 'basics',
        name: '解锁切割器图纸',
        graphId: 'tech',
        capsuleId: 'cutter',
        x: 264,
        y: 0
      },
      { id: 'get', art: 'cutter', name: '获得切割器', graphId: 'tech', capsuleId: 'cutter', x: 528, y: 0 },
      {
        id: 'tank',
        ruleId: 'gear-ten',
        art: 'tank',
        name: '氧气瓶强化',
        graphId: 'tech',
        capsuleId: 'oxygen',
        x: 264,
        y: 168
      },
      {
        id: 'deep',
        ruleId: 'gear-ten',
        art: 'suit',
        name: '深潜装备升级',
        graphId: 'tech',
        capsuleId: 'suit',
        x: 528,
        y: 168
      },
      {
        id: 'skill',
        owner: 'actor',
        art: 'cut',
        name: '学会水下切割',
        graphId: 'skills',
        capsuleId: 'cut',
        x: 0,
        y: 0
      },
      { id: 'hold', art: 'hold', required: true, name: '开放货舱探索', graphId: 'access', x: 0, y: 0 },
      {
        id: 'salvage',
        owner: 'actor',
        graphId: 'skills',
        name: '打捞专精',
        zoneId: 'training',
        limitIds: ['speciality'],
        x: 330,
        y: -92,
        art: 'basics'
      },
      {
        id: 'survey',
        owner: 'actor',
        graphId: 'skills',
        name: '勘探专精',
        zoneId: 'training',
        limitIds: ['speciality'],
        x: 330,
        y: 100,
        art: 'suit'
      }
    ],
    growthPaths: [
      { id: 'research', itemId: 'study', name: '完成研究' },
      { id: 'draft', itemId: 'blueprint', name: '绘制图纸' },
      { id: 'make', itemId: 'get', name: '自行制造' },
      { id: 'buy', itemId: 'get', name: '商店购买', notes: '商店达到 2 级后出售' },
      {
        id: 'rescue',
        itemId: 'get',
        name: '任务奖励',
        mode: 'external',
        notes: '完成救援后，由船长授予切割器'
      },
      { id: 'salvage', itemId: 'salvage', name: '选择打捞专精' },
      { id: 'survey', itemId: 'survey', name: '选择勘探专精' },
      { id: 'renown', itemId: 'salvage', name: '协会特权', purpose: 'active' },
      { id: 'improve', itemId: 'tank', name: '扩容' },
      { id: 'reinforce', itemId: 'deep', name: '耐压强化' },
      { id: 'learn', itemId: 'skill', name: '学习技能' },
      { id: 'unlock', itemId: 'hold', name: '准备就绪', mode: 'auto' }
    ],
    growthConditions: [
      { id: 'understand', pathId: 'draft', kind: 'item', targetId: 'study' },
      { id: 'design', pathId: 'make', kind: 'item', targetId: 'blueprint' },
      { id: 'upgrade', pathId: 'improve', kind: 'item', targetId: 'study' },
      { id: 'air', pathId: 'reinforce', kind: 'item', targetId: 'tank', amount: 3 },
      { id: 'certified', pathId: 'improve', kind: 'quest', key: '深海探索认证', at: 5 },
      { id: 'rank', pathId: 'improve', kind: 'rank', targetId: 'diver', amount: 3, at: 5 },
      { id: 'practice', pathId: 'learn', kind: 'item', targetId: 'get' },
      { id: 'explore', pathId: 'unlock', kind: 'item', targetId: 'get' },
      { id: 'shop', pathId: 'buy', kind: 'number', key: '商店等级', value: 2 },
      { id: 'rescued', pathId: 'rescue', kind: 'quest', key: '救援任务', value: true },
      { id: 'restore', pathId: 'renown', kind: 'attribute', key: '协会声望', value: 50 },
      { id: 'know-how', pathId: 'salvage', kind: 'item', targetId: 'skill' },
      { id: 'licence', pathId: 'salvage', kind: 'group', operator: 'any' },
      {
        id: 'rescue-history',
        pathId: 'salvage',
        parentId: 'licence',
        kind: 'quest',
        key: '救援任务',
        value: true
      },
      { id: 'trust', pathId: 'salvage', parentId: 'licence', kind: 'manual', key: '获得船长信任' },
      { id: 'sonar', pathId: 'survey', kind: 'item', targetId: 'skill' }
    ],
    growthCosts: [
      { id: 'metal', pathId: 'make', capsuleId: 'scrap', amount: 10 },
      { id: 'bottle', pathId: 'improve', capsuleId: 'scrap', amount: 5, curveId: 'metal-cost' },
      { id: 'rare', pathId: 'improve', capsuleId: 'core', amount: 1, at: 5 },
      {
        id: 'suit-cost',
        curveId: 'metal-cost',
        parameters: { base: 12 },
        pathId: 'reinforce',
        capsuleId: 'scrap',
        amount: 12
      },
      { id: 'tuition', pathId: 'learn', capsuleId: 'point', amount: 1 },
      { id: 'survey-fee', pathId: 'survey', capsuleId: 'point', amount: 4 },
      { id: 'money', pathId: 'buy', capsuleId: 'gold', amount: 500 }
    ],
    growthEffects: [
      { id: 'tool', itemId: 'get', kind: 'grant', capsuleId: 'cutter' },
      { id: 'skill-earned', itemId: 'skill', kind: 'ability', capsuleId: 'cut' },
      { id: 'power', itemId: 'salvage', kind: 'stat', duration: 'while', key: '打捞效率', value: 10 },
      {
        id: 'oxygen-growth',
        itemId: 'tank',
        kind: 'stat',
        key: '氧气储量',
        value: 10,
        curveId: 'supply',
        unit: '升',
        duration: 'while'
      },
      {
        id: 'research-depth',
        itemId: 'study',
        kind: 'stat',
        key: '承压深度',
        value: 5,
        statOp: 'percent',
        unit: '%',
        duration: 'while'
      },
      {
        id: 'suit-depth',
        itemId: 'deep',
        kind: 'stat',
        key: '承压深度',
        value: 20,
        statOp: 'add',
        unit: '米',
        duration: 'while'
      },
      {
        id: 'cut-depth',
        itemId: 'skill',
        kind: 'stat',
        key: '承压深度',
        value: 10,
        statOp: 'percent',
        unit: '%',
        duration: 'while'
      },
      {
        id: 'survey-depth',
        itemId: 'survey',
        kind: 'stat',
        key: '承压深度',
        value: 150,
        statOp: 'set',
        unit: '米',
        priority: 1,
        duration: 'while'
      },
      { id: 'guild-award', itemId: 'salvage', kind: 'resource', capsuleId: 'point', amount: 2 },
      { id: 'hold-open', itemId: 'hold', kind: 'area', targetId: 'cargo', notes: '通行仍需在关卡中验证' }
    ],
    growthSubjects: [
      { id: 'lin', kind: 'actor', name: '潜水员阿林' },
      { id: 'hui', kind: 'actor', name: '潜水员小惠' },
      { id: 'tank-a', kind: 'object', name: '一号氧气瓶', capsuleId: 'oxygen' },
      { id: 'tank-b', kind: 'object', name: '二号氧气瓶', capsuleId: 'oxygen' }
    ],
    growthProfiles: [
      { id: 'factory', name: '已掌握图纸 · 8 块废金属', actorId: 'lin', objectId: 'tank-a' },
      { id: 'quest', name: '已完成救援 · 专精半价', actorId: 'hui', objectId: 'tank-b' },
      {
        id: 'voyage',
        name: '下潜前 · 230 经验',
        actorId: 'lin',
        objectId: 'tank-a',
        members: ['lin', 'tank-a']
      }
    ],
    growthSeeds: [
      { id: 'basic', profileId: 'factory', kind: 'grantItem', targetId: 'study' },
      { id: 'blueprint', profileId: 'factory', kind: 'grantItem', targetId: 'blueprint' },
      { id: 'eight', profileId: 'factory', kind: 'balance', capsuleId: 'scrap', amount: 8 },
      { id: 'skillpoint', profileId: 'factory', kind: 'balance', capsuleId: 'point', amount: 1 },
      { id: 'rescue', profileId: 'quest', kind: 'quest', key: '救援任务', value: true },
      { id: 'award', profileId: 'quest', kind: 'balance', capsuleId: 'point', amount: 3 },
      { id: 'renown', profileId: 'quest', kind: 'attribute', key: '协会声望', amount: 50 },
      { id: 'half', profileId: 'quest', kind: 'discount', targetId: 'survey', amount: 50 },
      { id: 'start', profileId: 'voyage', kind: 'xp', targetId: 'diver', subjectId: 'lin', amount: 230 },
      { id: 'inventory', profileId: 'voyage', kind: 'balance', capsuleId: 'scrap', amount: 10 },
      { id: 'carry', profileId: 'voyage', scope: 'carry', kind: 'balance', capsuleId: 'scrap', amount: 10 }
    ],
    growthOutcomes: [{ id: 'resurface', name: '紧急上浮' }],
    growthRetentions: [{ id: 'supply', kind: 'balance', capsuleId: 'scrap', retention: 'outcome' }],
    growthSettlements: [
      {
        id: 'saved-xp',
        outcome: 'death',
        target: 'track',
        targetId: 'diver',
        source: 'earned',
        mode: 'ratio',
        amount: 25
      },
      {
        id: 'insured',
        outcome: 'resurface',
        target: 'balance',
        capsuleId: 'scrap',
        source: 'spent',
        mode: 'ratio',
        amount: 50
      }
    ],
    growthRespecs: [
      { id: 'normal', name: '保护后续进度' },
      { id: 'linked', name: '连带退回', depend: 'cascade' }
    ],
    growthRefunds: [{ id: 'skillpoint', respecId: 'normal', capsuleId: 'point', refund: 'full' }],
    growthResets: [
      { id: 'season', name: '新赛季', scope: 'all', keepIds: ['study'], convertId: 'guild-award', amount: 1 }
    ],
    growthPlans: [
      { id: 'work', name: '补足材料并制造', profileId: 'factory' },
      { id: 'specialize', name: '救援与专精改选', profileId: 'quest' },
      { id: 'sortie', name: '一次下潜与撤离', profileId: 'voyage' }
    ],
    growthSteps: [
      { id: 'replenish', planId: 'work', kind: 'balance', capsuleId: 'scrap', operation: 'add', amount: 2 },
      { id: 'make', planId: 'work', kind: 'take', targetId: 'make' },
      { id: 'reward', planId: 'specialize', kind: 'take', targetId: 'rescue' },
      { id: 'learn', planId: 'specialize', kind: 'take', targetId: 'learn' },
      { id: 'survey', planId: 'specialize', kind: 'take', targetId: 'survey' },
      {
        id: 'change',
        planId: 'specialize',
        kind: 'swap',
        targetId: 'survey',
        pathId: 'salvage',
        ruleId: 'normal'
      },
      { id: 'leave', planId: 'sortie', kind: 'start' },
      { id: 'spend', planId: 'sortie', kind: 'balance', capsuleId: 'scrap', operation: 'sub', amount: 4 },
      { id: 'loot', planId: 'sortie', kind: 'balance', capsuleId: 'scrap', operation: 'add', amount: 8 },
      { id: 'experience', planId: 'sortie', kind: 'gainXp', targetId: 'diver', amount: 80 },
      { id: 'finish', planId: 'sortie', kind: 'end', outcome: 'success' }
    ],
    growthCases: [
      { id: 'manufacture', name: '补足两块再制造', graphId: 'tech', category: '制造', planId: 'work' },
      {
        id: 'entrance',
        name: '任务授予与货舱资格',
        category: '路线',
        graphId: 'access',
        profileIds: ['quest']
      },
      { id: 'specialist', name: '专精改选', category: '路线', graphId: 'skills', planId: 'specialize' },
      { id: 'return', name: '撤离后结算', category: '结算', graphId: 'skills', planId: 'sortie' }
    ],
    growthChecks: [
      { id: 'supplied', caseId: 'manufacture', step: 1, kind: 'balance', capsuleId: 'scrap', value: 10 },
      { id: 'tool', caseId: 'manufacture', kind: 'obtained', targetId: 'get', value: true },
      { id: 'left', caseId: 'manufacture', kind: 'balance', capsuleId: 'scrap', value: 0 },
      { id: 'cabin', caseId: 'entrance', kind: 'route', targetId: 'hold', pathId: 'rescue', value: true },
      { id: 'learn', caseId: 'specialist', step: 2, kind: 'ability', capsuleId: 'cut', value: true },
      { id: 'mutex', caseId: 'specialist', kind: 'limit', targetId: 'speciality', value: 1 },
      { id: 'gift', caseId: 'specialist', kind: 'rewards', targetId: 'guild-award', value: 1 },
      { id: 'rank', caseId: 'return', kind: 'rank', targetId: 'diver', value: 3 },
      { id: 'saved', caseId: 'return', kind: 'xp', targetId: 'diver', value: 310 },
      { id: 'ending', caseId: 'return', kind: 'outcome', outcome: 'success' }
    ],
    growthRefs: [{ kind: 'objects', id: 'cargo', name: '沉船残骸 / 货舱', source: 'kapsule-wreck' }]
  });
  P.deltaSample = () => ({ ...base(), mode: 'delta', growthCosts: [{ id: 'metal', amount: 12 }] });
  P.walkSample = () => ({
    ...P.minimal(),
    growthProfiles: [{ id: 'ready', name: '已完成研究' }],
    growthSeeds: [{ id: 'basic', profileId: 'ready', kind: 'grantItem', targetId: 'study' }],
    growthPlans: [{ id: 'research', name: '研究图纸', profileId: 'ready' }],
    growthSteps: [{ id: 'draw', planId: 'research', kind: 'take', targetId: 'plan' }]
  });
  P.walkDelta = () => ({
    ...base(),
    mode: 'delta',
    growthSeeds: [{ id: 'eight', amount: 10 }],
    growthSettlements: [{ id: 'saved-xp', amount: 40 }]
  });
  P.caseSample = () => ({
    ...P.walkSample(),
    growthCases: [{ id: 'proof', name: '已研究图纸', planId: 'research' }],
    growthChecks: [{ id: 'drawn', caseId: 'proof', kind: 'obtained', targetId: 'plan', value: true }]
  });
  P.caseDelta = () => ({
    ...base(),
    mode: 'delta',
    growthItems: [{ id: 'get', required: true }],
    growthChecks: [{ id: 'left', compare: 'gte', value: 0 }]
  });
  P.context = (s, source) => {
    const a = P.index(s),
      out = { source };
    for (const k of ['groups', 'items', 'levels', 'objects', ...P.collections]) {
      if (['growthRuns', 'growthReviews', 'growthTemplates', 'growthVersions', 'growthPresets'].includes(k))
        continue;
      out[k] = [...a[k].values()].map((r) => {
        if (P.walkKinds.includes(k)) return structuredClone(r);
        const v = { id: r.id, name: a.caption(k, r.id) };
        if (k === 'items') {
          v.title = r.title;
          delete v.name;
          v.groupId = r.groupId;
        }
        if (k === 'groups') v.fixedRole = r.fixedRole;
        if (k === 'objects') v.levelId = a.floors.get(r.floorId)?.levelId;
        for (const key of [
          'graphId',
          'required',
          'itemId',
          'pathId',
          'kind',
          'capsuleId',
          'targetId',
          'mode',
          'amount',
          'parentId',
          'operator',
          'compare',
          'key',
          'value',
          'high',
          'purpose',
          'limitIds',
          'zoneId',
          'max',
          'duration',
          'ruleId',
          'at',
          'level',
          'curveId',
          'owner',
          'upgrade',
          'maxLevel',
          'retention',
          'stack',
          'statOp',
          'priority',
          'unit',
          'trackId',
          'attrKey',
          'policy',
          'requirePathId',
          'parameters',
          'overrides'
        ])
          if (Object.hasOwn(r, key)) v[key] = r[key];
        if (
          [
            'growthCurves',
            'growthShared',
            'growthTracks',
            'growthTiers',
            'growthRewards',
            'growthStats'
          ].includes(k)
        )
          return structuredClone(r);
        return v;
      });
    }
    return out;
  };
  P.aiRules = [
    '成长图用 growthGraphs，成长项用 growthItems，各自有 id 和 name。成长项用 graphId 指向所属图，可用 capsuleId 引用已有胶囊。同一胶囊可复用，进度按成长项分别取得。x、y 可省略。',
    'growthPaths 每条途径以 itemId 归属成长项，mode 为 manual、auto 或 external。完整文件省略某项的途径时自动建立同 id 的主动取得途径。',
    'growthConditions 和 growthCosts 用 pathId 指向途径。普通前置全部满足，kind 为 item 时以 targetId 指向另一成长项，holding 时以 capsuleId 指向持有的胶囊。成本用 capsuleId、正数 amount 表示消耗。',
    'growthEffects 用 itemId 指向成长项。kind 为 grant、ability、resource 或 access 时用 capsuleId，分别授予装备、能力、资源或区域胶囊探索资格。kind 为 level、area 时用 targetId 指向关卡或区域，另在 growthRefs 列出 kind 为 levels 或 objects、id 和 name。只授予探索资格，不改变通行性。',
    '同一成长项的各条取得途径分别配置条件和成本。purpose 为 active 的一条只判断持续生效，不能收费。kind 为 group 时用 operator 指定 all、any、not 或 atLeast，atLeast 的 amount 为下限。子条件以 parentId 指向同一途径上的组。',
    '数值比较 compare 用 eq、ne、gt、gte、lt、lte 或 between，区间上限 high。item、holding、balance 用 amount。playerLevel、experience 用 value。attribute、counter、quest、exploration、flag、enum、number、manual 用 key 写名称，value 为数值、布尔或枚举值，manual 仅写问题。效果 raise 用 targetId 和 amount，stat、state 用 key 和 value。可指定 duration 为 once 或 while。',
    '成长项的 limitIds 指向本图 growthLimits 的互斥组，max 是最多可选数。zoneId 指向本图 growthZones 的视觉分区。growthBookmarks 保存位置 pose 与筛选 filter。均有 id、graphId 和 name。',
    '成长项的 upgrade 选 once、finite、unlimited、repeat，owner 选 global、actor、object。ruleId 引用 growthShared，单项同名字段覆盖。growthTiers 用 itemId、level、breakpoint 与 custom 声明单级独立的 paths、conditions、costs、effects，子记录用 at 指定该级。独立途径包含前置和成本。',
    'growthTracks 指定起始 start、上限 max、经验类型 xpName、mode 为 experience 或 direct，overflow 选 stop、store、convert。growthRewards 以 trackId、capsuleId、amount 定义奖励，at 为 0 表示每级。体系前置 rank 和效果 experience、advance 用 targetId 和 amount。',
    'growthCurves 设 start、count、base、step、rate、exponent。kind 可选 linear、geometric、power、exponential、logarithm、sigmoid、formula、table、keys、segments。用 formula、values、points、segments 提供对应数据。成本、属性、经验与奖励用 curveId 引用，parameters 覆盖参数，overrides 按等级写独立数值。共享定义修改影响多个使用方。',
    'growthStats 以 name 匹配 stat 的 key。基础值可指定 base，或用 capsuleId 与 attrKey 引用胶囊原有 attrs。statOp 选 set、add、percent、multiply、lower、upper。set 先取最高 priority，同级冲突须处理。单位 unit 与计算、显示精度 precision、display 分离。',
    'growthSubjects 定义 actor 或 object。growthProfiles 指定 actorId、objectId、members 与 startRun。growthSeeds 以 profileId 归属起点，scope 为 base、carry 或 run。balance、holding、ability 用 capsuleId，grantItem、xp、rank、discount 用 targetId。数量用 amount，布尔与枚举用 value。discount 表示折后支付百分比。',
    'growthPlans 以 profileId 选择起点，growthSteps 按数组顺序执行。take 指向具体途径，switch 切换模拟对象，gainXp 和 advance 指向等级体系，均用 targetId。start 开局，end 指定 outcome。手动操作借用起点字段，operation 选 set、add 或 sub。',
    'growthItems 的 required 表示必须可达。growthCases 指定 name、graphId、category、planId 和 profileIds，growthChecks 用 caseId、kind、step、compare、value 定义原步骤的预期。step 为 0 表示起点，-1 表示最终。route 预期可用 pathId 限定必经途径。不要用手动授予证明可达，不替换既有用例的步骤。growthReviews 只由策划确认。',
    'growthOutcomes 新增命名结局。growthRetentions 按胶囊指定保留方式。growthSettlements 指定 outcome、source（brought、earned、spent）、target、mode（keep、drop、ratio、fixed、convert、effect）。growthRespecs 和 growthRefunds 管理洗点与分资源退款。growthResets 定义 scope、keepIds 和奖励。growthRuns 只由走查保存，保留当时的结果，不重写历史。',
    '局部导出以 growthScope.focus 列出所选集合及标识，growthRange 区间含 from 和 to。保留随附依赖，不改选区外内容。成长任务按本机记录确定范围，保留 growthTaskId 和 source，只返回 mode 为 delta 的实际改动。',
    '逐级增量在 growthEdits 中逐行写 kind、id、field、level 和 value。growthCosts、growthEffects、growthRewards、growthTracks、growthCurves 支持 overrides。growthCurves 另支持 points、values 和文字 markers。恢复继承或移除关键点时只写 clear 为 true，values 不能清除。不要同时改整列。',
    '成长模板 growthTemplates 和单图快照 growthVersions 保存 name、description、created、file 与 bindings。file 由工作台生成，包含独立范围的完整成长文件，不嵌套历史。沿用绑定，修改名称或说明时省略 file、bindings。',
    'growthPresets 按 id 和 name 保存交付设置。format 选 html、png、svg、pdf、md、csv、xlsx、json 或 engine。scope 为 all 时 ids 为空，另可选 growthGraphs、growthBranches、growthZones、growthItems、growthTracks、growthCurves 或 growthRange，ids 填对应标识，分支填起点。等级区间另填 rangeKind（growthItems、growthTracks 或 growthCurves）、from 和 to。',
    '交付设置的 density 选 compact、standard 或 detail，levels 选 all、marks 或 first，fold 选 open、closed 或 saved，foldedIds 填折叠分区标识。legend、costs、effects 默认开启，includeNotes、checks、report 默认关闭，均用布尔值。引擎 values 选 formula 或 levels。只有可编辑工作区文件可以导回。',
    '已有工程用同一 source 和稳定 id。只引用胶囊时无需返回 items。禁止删除共享胶囊。缺少外部目标保留来源和名称，等待手动解析。'
  ].join('\n');
})();
