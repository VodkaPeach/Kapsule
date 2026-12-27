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
      source: { enum: ['human', 'edit', 'ai', 'rewrite', 'external', 'unknown', 'engine'] },
      baseId: string,
      parents: ids,
      ai: flag,
      group: string
    },
    ['id', 'entryId', 'text']
  )
);
const materialKinds = [
  'manuscripts',
  'destinations',
  'deliveryPlans',
  'scans',
  'variables',
  'variants',
  'previewCases'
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
materials.items.allOf = [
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
const { blank, X } = require('../tests/support/level-model.cjs');
const G = window.GW;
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
