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
    [['label', 'sample', 'family', 'icon', 'assetId', 'fontId', 'variant'], text],
    [['tint', 'line', 'color'], { type: 'string', pattern: '^(#[a-fA-F0-9]{6})?$' }],
    [['widthMode', 'heightMode'], enumeration('fixed', 'percent', 'fill', 'content')]
  ].flatMap(([keys, value]) => keys.map((k) => [k, value]))
);
Object.assign(values, {
  anchor: { type: 'integer', minimum: 0, maximum: 8 },
  alpha: { ...offset, maximum: 100 },
  relative: enumeration('screen', 'safe', 'parent'),
  imageMode: object(
    {
      fit: enumeration('contain', 'cover', 'stretch', 'native', 'tile', 'nine', 'frames'),
      mask: enumeration('none', 'round', 'circle'),
      x: offset,
      y: offset,
      w: offset,
      h: offset,
      border: offset,
      overlay: text,
      amount: { ...offset, maximum: 100 },
      cols: positive,
      rows: positive,
      rate: positive
    },
    ['fit']
  )
});
const hud = {
  type: 'object',
  properties: {
    id,
    hud: { const: true },
    type: id,
    capsuleId: id,
    parentId: id,
    componentId: id,
    partId: id,
    placementId: id,
    styleId: id,
    ownProps: list(id),
    arrange: { type: 'object' },
    ...values
  }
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
      themeId: id,
      sourceId: id,
      recommendedId: id,
      nodes: list(hud),
      legacy: flag,
      backgrounds: { type: 'object' },
      extra: { type: 'object' },
      unset: unset('themeId', 'sourceId', 'recommendedId', 'legacy', 'nodes', 'backgrounds', 'extra')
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
// Read the same registration table as the editor. New fields must opt in to the schema.
global.window = {};
for (const file of ['model', 'layout', 'relations', 'library', 'arrange', 'audit', 'resources'])
  require('../assets/ui-' + file + '.js');
const ref = (name) => ({ $ref: '#/$defs/' + name });
schema.$defs.uiLook = object(Object.fromEntries(window.UID.inheritable.map((k) => [k, values[k]])));
const look = ref('uiLook');
schema.$defs.uiNode = hud;
specs.uiPlans[0].nodes = list(ref('uiNode'));
const extra = {
  uiComponents: {
    parts: list(object({ id, node: ref('uiNode'), parent: id }, ['id', 'node'])),
    variants: list(
      object(
        {
          id,
          name: text,
          parts: list(object({ partId: id, omit: flag, dx: number, dy: number, values: look }, ['partId']))
        },
        ['id', 'name', 'parts']
      )
    )
  },
  uiStyles: { values: look },
  uiThemes: { rules: list(object({ styleId: id, values: look }, ['styleId', 'values'])) },
  uiWaivers: { stamp: id },
  uiAssets: {
    kind: enumeration(...window.UID.assetKinds),
    fileId: id,
    mediaId: id,
    tags: list(text),
    source: text,
    author: text,
    license: text,
    notes: text,
    filename: text,
    distribute: flag,
    width: offset,
    height: offset,
    duration: offset,
    resolutions: list(object({ assetId: id }, ['assetId'])),
    regions: list(
      object({ name: text, x: offset, y: offset, w: positive, h: positive }, ['name', 'x', 'y', 'w', 'h'])
    ),
    copyRefs: list({ type: 'object' })
  },
  uiFiles: { mime: id, data: text }
};
for (const [k, { required, optional }] of Object.entries(window.UID.records)) {
  const fields = { id, name: text, ...extra[k] };
  for (const key of [...required, ...optional])
    if (!fields[key]) throw Error('Missing UI schema property ' + k + '.' + key);
  if (optional.length) fields.unset = unset(...optional);
  specs[k] = [fields, required];
}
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
