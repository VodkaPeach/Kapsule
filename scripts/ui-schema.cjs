// Run from the repository root. Keep the workspace v1 collection boundaries disjoint.
const fs = require('node:fs');
const file = 'docs/ai/workspace.schema.json';
const schema = JSON.parse(fs.readFileSync(file, 'utf8'));
const id = { type: 'string', minLength: 1 },
  text = { type: 'string' },
  flag = { type: 'boolean' };
const number = { type: 'number' },
  positive = { ...number, exclusiveMinimum: 0 },
  offset = { ...number, minimum: 0 };
const list = (items) => ({ type: 'array', items });
const object = (properties, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false
});
const enumeration = (...values) => ({ enum: values });
const unset = (...keys) => list(enumeration(...keys));
const values = Object.fromEntries(
  [
    [['x', 'y', 'angle', 'dx', 'dy', 'z'], number],
    [['w', 'h', 'font', 'hitW', 'hitH'], positive],
    [['radius', 'minW', 'minH', 'maxW', 'maxH', 'limit', 'stroke'], offset],
    [['scale', 'ratio', 'locked', 'hidden', 'gradient', 'shadow', 'noText'], flag],
    [['label', 'sample', 'family', 'icon'], text],
    [['tint', 'line', 'color'], { type: 'string', pattern: '^(#[a-fA-F0-9]{6})?$' }],
    [['widthMode', 'heightMode'], enumeration('fixed', 'percent', 'fill', 'content')]
  ].flatMap(([keys, value]) => keys.map((k) => [k, value]))
);
Object.assign(values, {
  anchor: { type: 'integer', minimum: 0, maximum: 8 },
  alpha: { ...offset, maximum: 100 },
  relative: enumeration('screen', 'safe', 'parent')
});
const hud = {
  type: 'object',
  properties: { id, hud: { const: true }, type: id, capsuleId: id, parentId: id, ...values }
};
const specs = {
  gameScenes: [
    { id, name: text, links: list(object({ planId: id, sceneId: id }, ['planId', 'sceneId'])) },
    ['name', 'links']
  ],
  uiPlans: [
    {
      id,
      name: text,
      sourceId: id,
      recommendedId: id,
      nodes: list(hud),
      legacy: flag,
      backgrounds: { type: 'object' },
      extra: { type: 'object' },
      unset: unset('sourceId', 'recommendedId', 'legacy', 'nodes', 'backgrounds', 'extra')
    },
    ['name']
  ],
  uiDevices: [
    {
      id,
      name: text,
      w: positive,
      h: positive,
      left: offset,
      right: offset,
      top: offset,
      bottom: offset,
      round: offset,
      cut: enumeration('无', '刘海', '开孔', '灵动岛')
    },
    ['name', 'w', 'h', 'left', 'right', 'top', 'bottom', 'round', 'cut']
  ],
  uiLayouts: [
    {
      id,
      kind: enumeration('hud', 'control'),
      nodeId: id,
      uiId: id,
      gameId: id,
      deviceId: id,
      rotated: flag,
      planId: id,
      scope: enumeration('scene', 'pair', 'device', 'combo'),
      created: flag,
      values: object(values),
      unset: unset('gameId', 'uiId', 'planId', 'deviceId', 'rotated', 'created')
    },
    ['kind', 'nodeId', 'scope', 'values']
  ]
};
const keys = Object.keys(specs),
  props = schema.properties;
if (!props.workspace.enum.includes('ui')) props.workspace.enum.push('ui');
schema.allOf = schema.allOf.filter((c) => c.if.properties.workspace.const !== 'ui');
const rule = structuredClone(schema.allOf.find((c) => c.if.properties.workspace.const === 'mapping'));
rule.if.properties.workspace.const = 'ui';
const body = rule.then;
body.properties.scope = enumeration('all');
body.then.anyOf = keys.map((k) => ({ required: [k] }));
for (const k of ['items', 'groups', 'plans', 'media']) body.properties.delete.properties[k] = false;
for (const [k, [fields, required]] of Object.entries(specs)) {
  props[k] = list({ $ref: '#/$defs/' + k });
  props.delete.properties[k] = list(id);
  schema.$defs[k] = object(fields);
  for (const c of schema.allOf) {
    c.then.properties[k] = false;
    c.then.properties.delete.properties[k] = false;
  }
  delete body.properties[k];
  delete body.properties.delete.properties[k];
  body.anyOf.push({ required: [k] });
  body.then.properties[k] = list({ required, properties: { unset: false } });
}
body.then.properties.uiPlans.items.oneOf = [{ required: ['nodes'] }, { required: ['sourceId'] }];
schema.allOf.push(rule);
fs.writeFileSync(file, JSON.stringify(schema, null, 2) + '\n');
