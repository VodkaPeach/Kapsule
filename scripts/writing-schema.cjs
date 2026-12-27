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
const materialKinds = ['manuscripts'];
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
schema.allOf = schema.allOf.filter((c) => c.if.properties.workspace.const !== 'writing');
for (const [key, def] of Object.entries(fields)) {
  props[key] = def;
  if (keys.includes(key)) props.delete.properties[key] = ids;
  for (const rule of schema.allOf) {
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
