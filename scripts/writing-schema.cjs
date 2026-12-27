// Rebuild only the writing branch of the shared v1 schema, preserving parallel workspaces.
const fs = require('node:fs');
const path = 'docs/ai/workspace.schema.json';
const schema = JSON.parse(fs.readFileSync(path, 'utf8')),
  props = schema.properties;
const id = {
  type: 'string',
  maxLength: 256,
  pattern: '\\S',
  not: { enum: ['constructor', 'prototype', '__proto__'] }
};
const string = { type: 'string' },
  flag = { type: 'boolean' },
  number = { type: 'number', minimum: 0 };
const list = (items) => ({ type: 'array', items }),
  ids = { ...list(id), uniqueItems: true };
const object = (properties, required = ['id']) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false
});
const entries = list(
  object({
    id,
    title: string,
    folder: string,
    tags: ids,
    category: string,
    refs: ids,
    purpose: string,
    listener: string,
    speaker: string,
    tone: string,
    limit: number,
    duration: number,
    reference: string,
    context: string
  })
);
const usages = list(
  object({ id, name: id, entryId: string, owner: string, condition: string, required: flag }, ['id', 'name'])
);
const texts = list(
  object(
    {
      id,
      entryId: id,
      lang: id,
      variant: id,
      text: string,
      author: string,
      translationOf: id,
      source: { enum: ['human', 'edit', 'ai', 'rewrite', 'external', 'unknown', 'engine'] },
      baseId: string,
      parents: ids,
      ai: flag,
      group: string
    },
    ['id', 'entryId', 'text']
  )
);
const { blank, X } = require('../tests/support/level-model.cjs');
const G = window.GW;
const ruleFields = Object.fromEntries(
  Object.entries(G.parseStandard({ id: 'sample', name: '写作规范' })).map(([key, value]) => [
    key,
    Array.isArray(value) ? ids : typeof value === 'boolean' ? flag : string
  ])
);
const materialKinds = [
  'manuscripts',
  'destinations',
  'deliveryPlans',
  'scans',
  'variables',
  'variants',
  'previewCases',
  'writingContexts',
  'standards',
  'languageForms',
  'locales',
  'captionTracks',
  'voicePlans',
  'takes'
];
const materials = list(
  object(
    {
      id,
      entryId: string,
      kind: materialKinds.length ? { enum: materialKinds } : false,
      value: { type: 'object' }
    },
    ['id', 'kind', 'value']
  )
);
const materialValue = (kind, properties, required) => ({
  if: { properties: { kind: { const: kind } } },
  then: {
    required: ['entryId'],
    properties: {
      value: {
        type: 'object',
        required: ['id', 'entryId', ...required],
        properties: { id, entryId: id, ...properties }
      }
    }
  }
});
const milliseconds = { type: 'integer', minimum: 0, exclusiveMaximum: 360000000 };
const channel = { revisionId: id, lang: id, variant: id };
const cues = list(
  object(
    {
      id,
      start: milliseconds,
      end: { ...milliseconds, minimum: 1 },
      speaker: string,
      role: string,
      kind: { enum: Object.keys(G.soundKinds) },
      text: { type: 'string', pattern: '\\S' },
      before: { type: 'string', pattern: '^[ \\t\\n]*$' },
      simultaneous: flag,
      accessible: flag
    },
    ['id', 'start', 'end', 'text']
  )
);
function productionValue(kind, extra, required) {
  const rule = materialValue(kind, { ...channel, ...extra }, ['revisionId', 'lang', ...required]);
  rule.then.properties.value.additionalProperties = false;
  return rule;
}
materials.items.allOf = [
  productionValue(
    'captionTracks',
    {
      name: id,
      takeId: string,
      cues: { ...cues, minItems: 1 },
      minimumGap: { type: 'integer', minimum: 0 },
      rate: { type: 'number', exclusiveMinimum: 0, maximum: 1000 }
    },
    ['name', 'cues']
  ),
  productionValue(
    'voicePlans',
    {
      character: id,
      actor: string,
      emotion: string,
      pace: string,
      pronunciation: string,
      emphasis: string,
      pauses: string,
      direction: string,
      expected: milliseconds
    },
    ['character']
  ),
  productionValue(
    'takes',
    {
      actor: id,
      source: { enum: Object.keys(G.voiceSources) },
      at: id,
      note: string,
      mediaId: { type: 'string', pattern: '^(?:audio-[0-9a-f]{64})?$' },
      fileName: { ...id, pattern: '^[^\\\\/:]+$' },
      duration: { ...milliseconds, minimum: 1 }
    },
    ['actor', 'source', 'at', 'fileName', 'duration']
  ),
  materialValue(
    'languageForms',
    {
      variableId: id,
      lang: id,
      alias: string,
      grammar: { enum: Object.keys(G.grammars) },
      choices: ids,
      format: { enum: Object.keys(G.localizedFormats) },
      currency: string,
      unit: string
    },
    ['lang', 'variableId']
  ),
  {
    if: { properties: { kind: { const: 'locales' } } },
    then: {
      properties: {
        entryId: { const: '' },
        value: object({
          id,
          name: id,
          stage: { enum: Object.keys(G.localeStages) },
          media: ids,
          direction: { enum: Object.keys(G.localeDirections) },
          font: string,
          size: number
        })
      }
    }
  },

  materialValue(
    'writingContexts',
    {
      stage: string,
      scene: string,
      condition: string,
      emotion: string,
      intent: { enum: Object.keys(G.intentions) },
      links: ids
    },
    []
  ),
  {
    if: { properties: { kind: { const: 'standards' } } },
    then: {
      properties: {
        entryId: { const: '' },
        value: object(
          {
            ...ruleFields,
            id,
            name: id,
            kind: { enum: Object.keys(G.standardKinds) },
            status: { enum: Object.keys(G.standardStates) },
            limit: { type: 'integer', minimum: 0 },
            disclosure: list(
              object({ stage: string, scene: string, condition: string, public: string, reveal: flag }, [])
            ),
            knowledge: list(object({ speaker: id, stage: string, belief: string, knows: flag }, ['speaker']))
          },
          ['id', 'name', 'kind']
        )
      }
    }
  },
  materialValue(
    'variables',
    {
      name: id,
      type: {
        enum: [
          'name',
          'text',
          'number',
          'stock',
          'time',
          'ratio',
          'key',
          'action',
          'input',
          'state',
          'switch',
          'external'
        ]
      },
      timing: { enum: ['simulation', 'runtime', 'record', 'attribute', 'economy'] },
      required: flag,
      example: string,
      limit: number,
      digits: { type: 'integer', minimum: 0, maximum: 10 },
      factor: { type: 'number', exclusiveMinimum: 0 },
      branches: list({
        type: 'object',
        required: ['entryId'],
        properties: {
          entryId: id,
          min: { type: 'number' },
          max: { type: 'number' },
          otherwise: flag,
          openMin: flag,
          openMax: flag
        }
      }),
      templates: list({
        type: 'object',
        required: ['trigger', 'entryId'],
        properties: { entryId: id, trigger: id, platform: string }
      })
    },
    ['name', 'type']
  ),
  materialValue(
    'variants',
    { name: id, key: id, limit: number, required: flag, device: string, media: string },
    ['name', 'key']
  ),
  materialValue(
    'previewCases',
    {
      name: id,
      lang: id,
      variant: id,
      checkText: flag,
      required: flag,
      formal: flag,
      expected: string,
      env: { type: 'object' },
      settings: { type: 'object' }
    },
    ['name']
  )
];
const fields = {
  feedback: list(
    object(
      {
        id,
        entryId: id,
        lang: id,
        variant: id,
        quote: string,
        message: string,
        basis: string,
        suggestion: string,
        confidence: string,
        category: string
      },
      ['id', 'entryId', 'message']
    )
  ),
  entries,
  usages,
  texts,
  materials,
  ids,
  language: id,
  batch: { type: 'object', required: ['name'], properties: { name: id } }
};
const keys = ['entries', 'usages', 'texts', 'materials'];
if (!props.workspace.enum.includes('writing')) props.workspace.enum.push('writing');
schema.allOf = schema.allOf.filter((c) => c.if?.properties?.workspace?.const !== 'writing');
for (const [key, def] of Object.entries(fields)) {
  props[key] = def;
  if (keys.includes(key)) props.delete.properties[key] = ids;
  for (const rule of schema.allOf) {
    if (!rule.if?.properties?.workspace) continue;
    rule.then.properties[key] = false;
    if (keys.includes(key)) rule.then.properties.delete.properties[key] = false;
  }
}
const omit = (obj, except) =>
  Object.fromEntries(
    Object.keys(obj)
      .filter((k) => !except.includes(k))
      .map((k) => [k, false])
  );
const common = [
  'type',
  'version',
  'workspace',
  'name',
  'scope',
  'mode',
  'source',
  'delete',
  'baseline',
  'sharedBookmarks',
  'taskId'
];
schema.allOf.push({
  if: { properties: { workspace: { const: 'writing' } } },
  then: {
    properties: {
      ...omit(props, [...common, ...Object.keys(fields)]),
      scope: { enum: ['all', 'selection'] },
      delete: { properties: omit(props.delete.properties, keys) }
    },
    anyOf: [...keys, 'delete', 'feedback'].map((k) => ({ required: [k] })),
    if: { required: ['scope'], properties: { scope: { const: 'selection' } } },
    then: { required: ['ids'], properties: { ids: { minItems: 1 } } }
  }
});
fs.writeFileSync(path, JSON.stringify(schema, null, 2) + '\n');
const sample = G.sample();
const delta = {
  ...sample,
  mode: 'delta',
  scope: 'selection',
  ids: ['oxygen'],
  entries: [],
  usages: [],
  texts: [
    {
      id: 'oxygen-v2',
      entryId: 'oxygen',
      baseId: 'oxygen-v1',
      source: 'rewrite',
      text: '氧气不足，请寻找附近的补给站！'
    }
  ],
  delete: {}
};
const p = X.preview(blank(), sample);
X.preview(p.result, delta);
for (const [k, d] of Object.entries({
  minimal: {
    type: sample.type,
    version: 1,
    workspace: 'writing',
    entries: [{ id: 'door', title: '打开舱门' }],
    texts: [{ id: 'v1', entryId: 'door', text: '打开舱门' }]
  },
  full: sample,
  production: {
    ...sample,
    source: 'radio-production',
    name: '无线电告警 · 字幕和配音',
    entries: [{ id: 'radio', title: '老潜水员的提醒', category: '字幕与配音', speaker: '老潜水员' }],
    usages: [
      { id: 'radio-text', entryId: 'radio', name: '下潜警告字幕' },
      { id: 'radio-voice', entryId: 'radio', name: '面罩通话' }
    ],
    texts: [
      {
        id: 'warning',
        entryId: 'radio',
        lang: 'zh-CN',
        text: '别再往下潜了……\n氧气不够你游回来。',
        source: 'ai'
      }
    ],
    materials: [
      {
        kind: 'captionTracks',
        id: 'captionTracks/intro',
        entryId: 'radio',
        value: {
          id: 'intro',
          entryId: 'radio',
          lang: 'zh-CN',
          revisionId: 'warning',
          name: '下潜警告',
          takeId: 'take-a',
          cues: [
            { id: 'line-1', speaker: '老潜水员', start: 0, end: 1800, text: '别再往下潜了……' },
            { id: 'line-2', speaker: '老潜水员', start: 2000, end: 4500, text: '氧气不够你游回来。' }
          ]
        }
      },
      {
        kind: 'voicePlans',
        id: 'voicePlans/dispatch',
        entryId: 'radio',
        value: {
          id: 'dispatch',
          entryId: 'radio',
          lang: 'zh-CN',
          revisionId: 'warning',
          character: '老潜水员',
          direction: '压低声音',
          emotion: '担心',
          pace: '略快',
          expected: 4500
        }
      },
      {
        kind: 'takes',
        id: 'takes/take-a',
        entryId: 'radio',
        value: {
          id: 'take-a',
          entryId: 'radio',
          lang: 'zh-CN',
          revisionId: 'warning',
          source: 'ai',
          actor: '语音工具 A',
          fileName: 'radio-a.wav',
          duration: 4500,
          at: '2026-12-26T10:00:00Z',
          note: '演示用外部引用，不附录音'
        }
      }
    ]
  },
  locales: {
    ...sample,
    source: 'tank-i18n',
    name: '获得氧气瓶 · 中英日',
    entries: [{ id: 'tank', title: '获得氧气瓶', category: '物品与技能' }],
    usages: [{ id: 'pickup', entryId: 'tank', name: '取得提示' }],
    texts: [
      { id: 'original', entryId: 'tank', lang: 'zh-CN', text: '获得氧气瓶 × {数量}' },
      {
        id: 'eng',
        entryId: 'tank',
        lang: 'en-US',
        text: 'Obtained {count} {count|plural|one:oxygen tank|other:oxygen tanks}.',
        source: 'ai',
        translationOf: 'original'
      },
      {
        id: 'jpn',
        entryId: 'tank',
        lang: 'ja',
        text: '酸素ボンベを{個数}本入手した。',
        source: 'ai',
        translationOf: 'original'
      }
    ],
    materials: [
      {
        kind: 'variables',
        id: 'variables/number',
        entryId: 'tank',
        value: {
          id: 'number',
          name: '数量',
          entryId: 'tank',
          type: 'stock',
          timing: 'runtime',
          field: 'count',
          example: '2',
          required: true
        }
      },
      ...[
        ['en-US', '英语', 'count'],
        ['ja', '日语', '個数']
      ].flatMap(([lang, name, alias]) => [
        {
          kind: 'languageForms',
          id: 'languageForms/' + lang,
          entryId: 'tank',
          value: {
            id: lang,
            entryId: 'tank',
            variableId: 'number',
            lang,
            alias,
            grammar: lang === 'ja' ? '' : 'plural'
          }
        },
        {
          kind: 'locales',
          id: 'locales/' + lang,
          value: { id: lang, name, stage: 'active', media: ['界面', '字幕'] }
        }
      ])
    ]
  },
  lore: {
    ...sample,
    name: '七号站 · 第一章无线电',
    source: 'chapter-one',
    entries: [{ id: 'crew', title: '普通船员 · 电台记录', category: '角色与对话', speaker: '普通船员' }],
    usages: [{ id: 'first-radio', entryId: 'crew', name: '无线电', condition: '第一次下潜' }],
    texts: [{ id: 'crew-1', entryId: 'crew', text: '听说是设备故障。', source: 'ai' }],
    materials: [
      {
        kind: 'writingContexts',
        id: 'writingContexts/crew',
        entryId: 'crew',
        value: {
          id: 'crew',
          entryId: 'crew',
          stage: '第一章',
          scene: '沉船',
          intent: 'honest',
          links: ['accident']
        }
      },
      {
        kind: 'standards',
        id: 'standards/voice',
        value: {
          id: 'voice',
          name: '老潜水员',
          kind: 'voice',
          phrases: ['赶紧上去'],
          traits: '遇到危险时常用短句'
        }
      },
      {
        kind: 'standards',
        id: 'standards/accident',
        value: {
          id: 'accident',
          name: '七号站事故',
          kind: 'world',
          status: 'confirmed',
          secret: '事故由人引发',
          clues: ['人为事故'],
          disclosure: [{ stage: '第一章', public: '研究站曾发生事故。' }],
          knowledge: [{ speaker: '普通船员', stage: '第一章', belief: '设备故障', knows: false }]
        }
      }
    ]
  },
  dynamic: {
    ...sample,
    name: '沉船打捞 · 氧气读数与条件文案',
    source: 'ship-oxygen',
    entries: [
      { id: 'gauge', title: '随身瓶读数', category: '状态告警' },
      ...['供氧正常', '偏低', '紧急', '耗尽'].map((title, i) => ({ id: 'status-' + i, title }))
    ],
    usages: [{ id: 'air-meter', name: '随身瓶 HUD', entryId: 'gauge' }],
    texts: [
      { id: 'screen', entryId: 'gauge', text: '氧气剩余 {余量} / {容量}（{比例}）{告警}' },
      { id: 'small', entryId: 'gauge', text: '{比例} · {告警}', variant: 'phone' },
      ...['氧气供应正常。', '氧气储量偏低。', '氧气不足，请立即撤离。', '氧气已耗尽。'].map((text, i) => ({
        id: 'branch-' + i,
        entryId: 'status-' + i,
        text
      }))
    ],
    materials: [
      [
        'variables',
        {
          id: 'amount',
          name: '余量',
          type: 'stock',
          timing: 'runtime',
          field: 'portable.current',
          digits: 3,
          example: '17.952'
        }
      ],
      [
        'variables',
        {
          id: 'capacity',
          name: '容量',
          type: 'number',
          timing: 'runtime',
          field: 'portable.capacity',
          example: '120'
        }
      ],
      [
        'variables',
        { id: 'ratio', name: '比例', type: 'ratio', from: '余量', over: '容量', format: 'percent' }
      ],
      [
        'variables',
        {
          id: 'switch',
          name: '告警',
          type: 'switch',
          from: '比例',
          branches: [
            { entryId: 'status-0', min: 0.3, openMin: true },
            { entryId: 'status-1', min: 0.15, max: 0.3 },
            { entryId: 'status-2', min: 0, openMin: true, max: 0.15, openMax: true },
            { entryId: 'status-3', min: 0, max: 0 }
          ]
        }
      ],
      ['variants', { id: 'short', key: 'phone', name: '手机窄屏', device: '手机' }],
      ...[96, 80, 18, 17.952, 0].map((value) => [
        'previewCases',
        {
          id: 'case-' + value,
          name: '余量 ' + value + ' / 120',
          env: { values: { amount: value } },
          settings: { noEllipsis: true, width: 480 }
        }
      ])
    ].map(([kind, v]) => ({
      kind,
      id: kind + '/' + v.id,
      entryId: 'gauge',
      value: { ...v, entryId: 'gauge' }
    }))
  },
  inspection: {
    ...sample,
    name: '沉船打捞 · 交付范围',
    usages: [{ ...sample.usages[0], id: 'hud-oxygen' }],
    materials: [
      {
        kind: 'destinations',
        id: 'destinations/hud-oxygen',
        entryId: 'oxygen',
        value: {
          id: 'hud-oxygen',
          entryId: 'oxygen',
          scope: 'dive',
          platform: 'PC',
          variant: 'default',
          placeholder: false
        }
      },
      {
        kind: 'deliveryPlans',
        id: 'deliveryPlans/dive',
        entryId: '',
        value: {
          id: 'dive',
          name: '潜水试玩',
          project: 'ship',
          scope: 'dive',
          revision: 'r1',
          build: 'pc',
          platform: 'PC',
          lang: 'zh-CN',
          requiredSources: ['script', 'scene', 'ui', 'config', 'locale', 'prefab'],
          usageIds: []
        }
      }
    ]
  },
  dialogue: {
    ...sample,
    name: '沉船打捞 · 水下无线电',
    entries: [
      { id: 'diver', speaker: '潜水员' },
      { id: 'radio', speaker: '接线员' }
    ],
    usages: [],
    texts: [
      { id: 'ask', entryId: 'diver', text: '这里还有人吗？', source: 'ai' },
      { id: 'reply', entryId: 'radio', text: '听得见，请保持通话。', source: 'ai' }
    ],
    materials: [
      {
        kind: 'manuscripts',
        id: 'manuscripts/signal',
        entryId: 'diver',
        value: {
          id: 'signal',
          name: '沉船无线电',
          mode: 'dialogue',
          parts: [
            { entryId: 'diver', direction: '' },
            { entryId: 'radio', direction: '压低声音' }
          ]
        }
      }
    ]
  },
  delta
}))
  fs.writeFileSync('docs/ai/examples/' + k + '.writing.json', JSON.stringify(d, null, 2) + '\n');

const all = (properties) => object(properties, Object.keys(properties));
const source = { enum: Object.keys(G.sourceNames) },
  integer = { type: 'integer', minimum: 0 };
const reportFields = {
  type: { const: 'kapsule-writing-report' },
  version: { const: 1 },
  id,
  project: id,
  scope: id,
  revision: id,
  build: string,
  engine: id,
  source: { enum: ['scanner', 'manual', 'ai'] },
  language: id,
  partial: flag,
  sources: list(
    all({ key: source, status: { enum: ['checked', 'incomplete', 'empty', 'failed'] }, count: integer })
  ),
  files: list(all({ path: string, source, digest: id })),
  problems: list(all({ source, path: string, reason: string })),
  findings: list(
    all({
      id,
      source,
      path: string,
      line: integer,
      object: string,
      field: string,
      entryId: string,
      usageId: string,
      lang: id,
      variant: id,
      kind: { enum: Object.keys(G.findingKinds) },
      text: string,
      evidence: string
    })
  )
};
const scanSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'Kapsule 工程文案回收报告 v1',
  ...object(
    {
      ...reportFields,
      taskId: id,
      filters: list(string),
      changes: all({ previous: id, added: ids, changed: ids, removed: ids })
    },
    Object.keys(reportFields)
  ),
  if: { properties: { source: { const: 'ai' } } },
  then: { required: ['taskId'], properties: { partial: { const: true } } },
  else: { properties: { taskId: false } }
};
fs.writeFileSync('docs/ai/writing-report.schema.json', JSON.stringify(scanSchema, null, 2) + '\n');
