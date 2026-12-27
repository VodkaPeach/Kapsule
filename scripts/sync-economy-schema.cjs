// Update only the numeric extensions in the two JSON Schema contracts.
'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const { X } = require('../tests/support/level-model.cjs');
const E = window.EC,
  root = path.resolve(__dirname, '../docs/ai');
const file = (name) => path.join(root, name + '.schema.json');
const a = require(file('economy')),
  all = require(file('workspace'));
const id = { type: 'string', minLength: 1 },
  list = { type: 'array', items: id, uniqueItems: true };
const types = {
  selection: {
    type: 'array',
    uniqueItems: true,
    items: {
      type: 'object',
      additionalProperties: false,
      required: ['kind', 'id'],
      properties: { kind: { enum: [...E.publicKinds, 'items'] }, id, columnId: id },
      if: { required: ['columnId'] },
      then: { properties: { kind: { const: 'ecRows' } } }
    }
  },
  id,
  list,
  number: { type: 'number' },
  count: { type: 'integer', minimum: 0 },
  positive: { type: 'number', exclusiveMinimum: 0 },
  text: { type: 'string' },
  bool: { type: 'boolean' },
  expr: a.$defs.ecDefinitions.properties.formula,
  value: a.$defs.ecDefinitions.properties.value
};
function shape(type, required) {
  if (Array.isArray(type)) return { enum: type };
  if (type[0] === '@' || (type === 'text' && required)) return id;
  if (type[0] === '*') return list;
  if (!types[type]) throw Error('Missing schema for ' + type);
  return types[type];
}
const scopes = X.scopes.economy;
for (const schema of [a, all]) {
  const value = schema.$defs.ecDefinitions;
  for (const key of ['suggestMin', 'suggestMax']) value.properties[key] = types.number;
  value.properties.unset.items.enum = E.schema.ecDefinitions.optional;
}
a.properties.scope.enum = scopes;
all.properties.scope.enum = [...new Set([...all.properties.scope.enum, ...scopes])];
for (const k of E.collections) {
  const { label, extended, spec, required, optional } = E.schema[k];
  if (!extended) {
    for (const s of [a, all]) {
      const p = s.$defs[k].properties;
      for (const [key, t] of Object.entries(spec || {})) p[key] = shape(t, false);
      for (const field of E.schema[k].fields)
        if (!spec?.[field] && E.enums[field]) p[field].enum = Object.keys(E.enums[field]);
      if (p.unset) p.unset.items.enum = optional;
    }
    continue;
  }
  const properties = { id: a.$defs.ecModels.properties.id };
  for (const [key, t] of Object.entries(spec)) properties[key] = shape(t, required.includes(key));
  properties.unset = optional.length
    ? { type: 'array', items: { enum: optional }, uniqueItems: true }
    : false;
  const definition = {
    title: label,
    type: 'object',
    properties,
    additionalProperties: false,
    required: ['id']
  };
  for (const s of [a, all]) {
    s.$defs[k] = definition;
    s.properties[k] = { type: 'array', items: { $ref: '#/$defs/' + k } };
    s.properties.delete.properties[k] = list;
  }
  a.then.properties[k] = { type: 'array', items: { required, properties: { unset: false } } };
}
a.anyOf = ['items', 'groups', 'delete', ...E.collections].map((k) => ({ required: [k] }));
a.then.anyOf = E.collections.map((k) => ({ required: [k] }));
const selection = {
  type: 'object',
  required: ['focus', 'external'],
  additionalProperties: false,
  properties: {
    focus: {
      type: 'object',
      minProperties: 1,
      additionalProperties: false,
      properties: Object.fromEntries(E.collections.map((k) => [k, { ...list, minItems: 1 }]))
    },
    external: {
      type: 'array',
      uniqueItems: true,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'id', 'name'],
        properties: { kind: { enum: ['items', ...E.collections] }, id, name: { type: 'string' } }
      }
    }
  }
};
a.properties.ecScope = all.properties.ecScope = selection;
a.properties.ecTargets = all.properties.ecTargets = { ...list, minItems: 1 };
a.allOf = [
  {
    if: { required: ['scope'], properties: { scope: { const: 'selection' } } },
    then: { required: ['ecScope'] },
    else: { properties: { ecScope: false } }
  },
  {
    if: { required: ['ecTargets'] },
    then: {
      required: ['scope'],
      properties: { scope: { enum: ['ecModels', 'ecTables', 'ecCurves', 'ecPlans', 'ecScenarios'] } }
    }
  }
];
a.then.allOf = scopes
  .slice(1)
  .filter((k) => k !== 'selection')
  .map((k) => ({
    if: { properties: { scope: { const: k } }, required: ['scope'] },
    then: { required: [k], properties: { [k]: { minItems: 1 } } }
  }));
for (const rule of all.allOf) {
  const body = rule.then;
  if (rule.if.properties.workspace.const === 'economy') {
    body.properties.scope.enum = scopes;
    for (const key of ['anyOf', 'if', 'then', 'allOf']) body[key] = a[key];
  } else {
    body.properties.ecScope = false;
    body.properties.ecTargets = false;
    for (const k of E.collections) {
      body.properties[k] = false;
      body.properties.delete.properties[k] = false;
    }
  }
}
for (const [name, schema] of [
  ['economy', a],
  ['workspace', all]
])
  fs.writeFileSync(file(name), JSON.stringify(schema, null, 2) + '\n');
