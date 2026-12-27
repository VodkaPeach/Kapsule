// Regenerate only the behavior part of the shared workspace schema from the browser data model.
// From the repository root: node scripts/behavior-schema.cjs
'use strict';
const { readFileSync, writeFileSync } = require('node:fs');
const { X } = require('../tests/support/level-model.cjs');
const B = window.SB,
  file = 'docs/ai/workspace.schema.json',
  s = JSON.parse(readFileSync(file, 'utf8'));
const ref = (name) => ({ $ref: '#/$defs/' + name });
const id = ref('behaviorId'),
  list = (items) => ({ type: 'array', items }),
  number = { type: 'number' };
const object = (properties, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false
});
const types = {
  id,
  ref: ref('behaviorRef'),
  name: { type: 'string', pattern: '\\S' },
  text: { type: 'string' },
  number,
  seconds: { type: 'number', minimum: 0 },
  positive: { type: 'number', exclusiveMinimum: 0 },
  boolean: { type: 'boolean' },
  value: ref('behaviorValue'),
  color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
  literal: ref('behaviorValue'),
  strings: { ...list({ type: 'string' }), uniqueItems: true },
  whole: { type: 'integer', minimum: 0 },
  props: { type: 'object', propertyNames: id, additionalProperties: ref('behaviorValue') },
  blueprint: ref('behaviorBlueprint'),
  external: object({ source: id, key: id, name: { type: 'string', pattern: '\\S' } }),
  points: list({ ...list(number), minItems: 2, maxItems: 2 }),
  ids: { ...list(id), uniqueItems: true },
  overrides: list(object({ inputId: id, value: ref('behaviorValue') }))
};
const profile = object({ name: types.name, initialId: id, values: types.overrides }, ['name', 'values']);
const open = (properties) => ({ ...object(properties), additionalProperties: true });
const stamp = { op: types.whole, time: types.seconds };
const status = { enum: Object.keys(B.verdicts) };
Object.assign(types, {
  identityMap: list(object({ kind: { enum: ['items', 'groups', ...B.blueprintKinds] }, key: id, id })),
  path: list(id),
  literals: list(types.value),
  profiles: list(profile),
  dimensions: list(object({ inputId: id, values: { ...list(types.value), minItems: 1 } })),
  trace: open({
    scene: id,
    ...stamp,
    seed: types.text,
    commands: list(open({ ...stamp, kind: { enum: ['inject', 'answer', 'timer', 'walk'] } })),
    events: list(open({ ...stamp, kind: id, text: types.text }))
  }),
  report: open({
    config: {
      ...open({ planId: id, caseIds: types.ids, profiles: list(profile) }),
      required: ['planId', 'caseIds']
    },
    samples: list(
      open({
        name: types.text,
        status,
        variation: { type: 'object', properties: { profile, params: types.overrides } },
        results: list(open({ status, reason: types.text }))
      })
    ),
    stats: { type: 'object' }
  })
});
s.$defs.behaviorValue = {
  anyOf: [{ type: ['number', 'boolean', 'string'] }, object({ x: number, y: number }), types.strings]
};
s.$defs.behaviorBlueprint = object(
  { root: id, ...Object.fromEntries(['items', 'groups', ...B.blueprintKinds].map((k) => [k, list(ref(k))])) },
  ['root', 'behaviorPlans']
);
const behavior = s.allOf.find((c) => c.if.properties.workspace.const === 'behavior').then;
const typed = {
  event: false,
  number,
  integer: { type: 'integer' },
  direction: number,
  time: types.seconds,
  flag: types.boolean,
  point: object({ x: number, y: number }),
  objects: types.strings
};
behavior.then.properties.behaviorInputs.items.oneOf = B.fields.behaviorInputs.kind.map((k) => ({
  properties: { kind: { const: k }, value: typed[k] ?? types.text },
  ...(k === 'event' ? {} : { required: ['value'] })
}));
const stateStep = behavior.then.properties.behaviorSteps.items.oneOf.find((a) => a.required.includes('stateId'));
stateStep.properties.when.enum = B.fields.behaviorSteps.when.filter((k) => k !== 'effect');
const block = s.allOf.filter((c) => c.then !== behavior);
s.properties.behaviorPartial = { const: true };
for (const c of block) c.then.properties.behaviorPartial = false;
behavior.else.properties.behaviorPartial = false;
(behavior.then.dependentSchemas ??= {}).behaviorPartial = {
  required: ['scope'],
  properties: { scope: { const: 'behaviorPlans' } }
};
behavior.properties.scope.enum = X.scopes.behavior;
s.properties.scope.enum = [...new Set([...s.properties.scope.enum, ...X.scopes.behavior])];
for (const k of B.collections) {
  s.properties[k] = list(ref(k));
  s.properties.delete.properties[k] = ref('behaviorIdList');
  for (const c of block) {
    c.then.properties[k] = false;
    c.then.properties.delete.properties[k] = false;
  }
  if (!behavior.anyOf.some((a) => a.required.includes(k))) behavior.anyOf.push({ required: [k] });
  const properties = { id };
  for (const [key, t] of Object.entries(B.fields[k])) {
    if (!Array.isArray(t) && !types[t]) throw Error(k + '.' + key + ' needs schema for ' + t);
    properties[key] = Array.isArray(t) ? { enum: t } : types[t];
  }
  const fields = X.behaviorOptional[k];
  if (fields.length) properties.unset = { ...list({ enum: fields }), uniqueItems: true };
  const def = (s.$defs[k] = { type: 'object', properties, additionalProperties: false });
  for (const [hint, key] of B.hints(k))
    if (properties[hint])
      (def.allOf ??= []).push({ if: { required: [hint] }, then: { properties: { [key]: { const: '' } } } });
  const full = (behavior.then.properties[k] ??= { items: { properties: { unset: false } } });
  full.items.required = B.needs[k].filter((name) => B.sceneKinds.includes(k) || !['x', 'y'].includes(name));
  behavior.else.properties[k] = { items: { required: ['id'] } };
}
writeFileSync(file, JSON.stringify(s, null, 2) + '\n');
