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
      { id: 'suit', title: '深潜装备', groupId: 'gear' },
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
      { id: 'tank', art: 'tank', name: '氧气瓶强化', graphId: 'tech', capsuleId: 'oxygen', x: 264, y: 168 },
      { id: 'deep', art: 'suit', name: '深潜装备升级', graphId: 'tech', capsuleId: 'suit', x: 528, y: 168 },
      { id: 'skill', art: 'cut', name: '学会水下切割', graphId: 'skills', capsuleId: 'cut', x: 0, y: 0 },
      { id: 'hold', art: 'hold', name: '开放货舱探索', graphId: 'access', x: 0, y: 0 },
      {
        id: 'salvage',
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
      { id: 'air', pathId: 'reinforce', kind: 'item', targetId: 'tank' },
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
      { id: 'bottle', pathId: 'improve', capsuleId: 'scrap', amount: 5 },
      { id: 'suit-cost', pathId: 'reinforce', capsuleId: 'scrap', amount: 12 },
      { id: 'tuition', pathId: 'learn', capsuleId: 'point', amount: 1 },
      { id: 'money', pathId: 'buy', capsuleId: 'gold', amount: 500 }
    ],
    growthEffects: [
      { id: 'tool', itemId: 'get', kind: 'grant', capsuleId: 'cutter' },
      { id: 'skill-earned', itemId: 'skill', kind: 'ability', capsuleId: 'cut' },
      { id: 'power', itemId: 'salvage', kind: 'stat', duration: 'while', key: '打捞效率', value: 10 },
      { id: 'hold-open', itemId: 'hold', kind: 'area', targetId: 'cargo', notes: '通行仍需在关卡中验证' }
    ],
    growthRefs: [{ kind: 'objects', id: 'cargo', name: '沉船残骸 / 货舱', source: 'kapsule-wreck' }]
  });
  P.deltaSample = () => ({ ...base(), mode: 'delta', growthCosts: [{ id: 'metal', amount: 12 }] });
  P.context = (s, source) => {
    const a = P.index(s),
      out = { source };
    for (const k of ['groups', 'items', 'levels', 'objects', ...P.collections]) {
      out[k] = [...a[k].values()].map((r) => {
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
          'duration'
        ])
          if (Object.hasOwn(r, key)) v[key] = r[key];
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
    '已有工程用同一 source 和稳定 id。只引用胶囊时无需返回 items。禁止删除共享胶囊。缺少外部目标保留来源和名称，等待手动解析。'
  ].join('\n');
})();
