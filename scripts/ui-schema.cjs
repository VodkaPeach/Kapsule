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
    [
      ['label', 'sample', 'family', 'icon', 'assetId', 'fontId', 'variant', 'worldId', 'displayId', 'copyId'],
      text
    ],
    [['tint', 'line', 'color'], { type: 'string', pattern: '^(#[a-fA-F0-9]{6})?$' }],
    [['widthMode', 'heightMode'], enumeration('fixed', 'percent', 'fill', 'content')]
  ].flatMap(([keys, value]) => keys.map((k) => [k, value]))
);
Object.assign(values, {
  anchor: { type: 'integer', minimum: 0, maximum: 8 },
  alpha: { ...offset, maximum: 100 },
  relative: enumeration('screen', 'safe', 'parent'),
  interaction: object({
    focus: flag,
    cancel: flag,
    disabled: flag,
    transparent: flag,
    filter: flag,
    group: text,
    tab: text,
    directions: object({ left: id, right: id, up: id, down: id })
  }),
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
    pageId: id,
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
      kind: enumeration('hud', 'control', 'page'),
      pageId: id,
      nodeId: id,
      uiId: id,
      gameId: id,
      deviceId: id,
      rotated: flag,
      planId: id,
      scope: enumeration('scene', 'pair', 'device', 'combo'),
      created: flag,
      values: object(values),
      unset: unset('pageId', 'gameId', 'uiId', 'planId', 'deviceId', 'rotated', 'created')
    },
    ['kind', 'nodeId', 'scope', 'values']
  ]
};
// Read the same registration table as the editor. New fields must opt in to the schema.
global.window = {};
for (const file of [
  'model',
  'layout',
  'relations',
  'library',
  'arrange',
  'audit',
  'resources',
  'values',
  'states',
  'world',
  'pages',
  'focus',
  'walk',
  'input',
  'motion',
  'feedback',
  'teaching',
  'typeset',
  'copy',
  'language',
  'glyphs',
  'checks',
  'scope',
  'delivery'
])
  require('../assets/ui-' + file + '.js');
const ref = (name) => ({ $ref: '#/$defs/' + name });
schema.$defs.uiLook = object(Object.fromEntries(window.UID.inheritable.map((k) => [k, values[k]])));
const look = ref('uiLook');
schema.$defs.uiNode = hud;
specs.uiPlans[0].nodes = list(ref('uiNode'));
const anyObject = { type: 'object' };
const scalar = { type: ['string', 'boolean', 'number'] };
const source = object(
  {
    kind: enumeration(...Object.keys(window.UID.sources)),
    value: scalar,
    capsuleId: id,
    subject: enumeration('fixed', 'player', 'equipment'),
    modelId: id,
    stockId: id,
    key: id,
    definitionId: id,
    bindingId: id,
    objectId: id
  },
  ['kind']
);
const condition = object(
  {
    key: enumeration(...Object.keys(window.UID.conditions)),
    op: enumeration(...Object.keys(window.UID.comparisons)),
    compare: id,
    value: scalar
  },
  ['key', 'op']
);
const states = list(
  object(
    {
      id,
      name: text,
      priority: number,
      match: enumeration('all', 'any'),
      hold: offset,
      repeat: offset,
      when: list(condition),
      until: list(condition),
      values: anyObject
    },
    ['id', 'name', 'when']
  )
);
const point = { type: 'array', items: number, minItems: 2, maxItems: 2 };
const known = (k) => enumeration(...Object.keys(window.UID[k]));
const fraction = { ...offset, maximum: 1 },
  scale = { ...number, minimum: 0.3, maximum: 3 };
const access = object({
  contrast: flag,
  reduced: flag,
  noShake: flag,
  noFlash: flag,
  gentle: flag,
  muted: flag,
  captions: flag,
  direction: flag,
  visualSound: flag,
  noHaptic: flag,
  scale,
  fontScale: scale,
  vibration: fraction,
  vision: enumeration('normal', 'red', 'green', 'blue', 'mono')
});
const tint = { type: 'string', pattern: '^#[a-fA-F0-9]{6}$' };
const target = object({
  pageId: id,
  nodeId: id,
  componentId: id,
  capsuleId: id,
  displayId: id,
  sheetRef: id,
  planRef: id,
  slot: offset
});
const loops = { type: 'integer', minimum: 1, maximum: 10000 };
const frameValues = object({
  x: number,
  y: number,
  alpha: values.alpha,
  angle: number,
  number,
  scale: { ...positive, maximum: 100 },
  fill: fraction,
  mask: fraction,
  color: tint
});
const tracks = list(
  object(
    {
      id,
      name: text,
      channel: known('feedbackChannels'),
      clock: known('feedbackClocks'),
      policy: known('policies'),
      priority: number,
      group: text,
      delay: offset,
      duration: positive,
      strength: fraction,
      interval: offset,
      loops,
      alternate: flag,
      cooldown: offset,
      ttl: offset,
      until: text,
      important: flag,
      disabled: flag,
      interrupt: known('interruptModes'),
      motionId: id,
      preset: known('motionNames'),
      targets: list(target),
      ease: known('easing'),
      step: offset,
      timing: known('orderModes'),
      text,
      copyId: id,
      color: tint,
      effect: enumeration(...Object.keys({ ...window.UID.visuals, ...window.UID.movements })),
      dx: number,
      dy: number,
      wave: known('waves'),
      assetId: id,
      trim: offset,
      direction: text,
      loopAudio: flag
    },
    ['id', 'name', 'channel', 'duration']
  )
);
const growth = enumeration(0, 30, 50, 100);
const types = object({
  languageId: text,
  edition: known('editions'),
  stress: known('extremes'),
  growth,
  mirror: flag,
  target: text
});
const copyKeys = { entryId: id, usageId: id, revisionId: id, variant: text };
const situation = {
  sheetRef: text,
  planRef: text,
  gameRef: text,
  pageId: text,
  previewId: text,
  languageId: text,
  deviceRef: text,
  device: text,
  rotated: flag,
  input: enumeration('touch', 'keyboard', 'gamepad'),
  edition: known('editions'),
  growth
};
const extra = {
  uiLanguages: {
    locale: id,
    direction: enumeration('', 'ltr', 'rtl'),
    mirror: flag,
    fonts: list(object({ fontId: id }, ['fontId']))
  },
  uiCopyLinks: {
    ...copyKeys,
    shortVariant: text,
    feedback: text,
    limit: offset,
    sample: text,
    fit: object(
      {
        order: { ...list(known('fitting')), minItems: 1, uniqueItems: true },
        min: positive,
        maxW: positive,
        maxH: positive,
        lines: { type: 'integer', minimum: 1 }
      },
      ['order']
    ),
    variables: list(
      object({ key: id, kind: known('varTypes'), value: scalar, assetId: id, capsuleId: id, displayId: id }, [
        'key',
        'kind'
      ])
    )
  },
  uiChecks: {
    which: known('checkSets'),
    situations: { ...list(object(situation)), minItems: 1 }
  },
  uiDeliveries: {
    format: known('deliveryFormats'),
    width: enumeration(...window.UID.deliveryWidths),
    ...Object.fromEntries(
      Object.entries(window.UID.deliveryOptions).map(([k, v]) => [k, enumeration(...Object.keys(v))])
    ),
    embed: flag,
    legacyImages: { const: false },
    safe: flag,
    hits: flag,
    all: flag,
    notes: text,
    situations: {
      ...list(
        object({
          ...situation,
          model: enumeration('Xbox', 'Switch Pro', 'PlayStation'),
          flowId: text,
          themeId: text,
          stress: known('extremes')
        })
      ),
      minItems: 1
    }
  },
  uiMotions: {
    frames: {
      ...list(
        object({ at: fraction, ease: known('easing'), values: { ...frameValues, minProperties: 1 } }, [
          'at',
          'values'
        ])
      ),
      minItems: 1
    },
    duration: positive,
    ease: known('easing'),
    alternate: flag,
    loops,
    interrupt: known('interruptModes')
  },
  uiFeedback: {
    trigger: known('effectTriggers'),
    tracks,
    event: text,
    pageId: text,
    routeId: id,
    displayId: id,
    stateId: id,
    phase: enumeration('enter', 'leave'),
    capsuleId: id,
    important: flag,
    description: text,
    exit: flag,
    group: text,
    priority: number,
    disabled: flag,
    repeat: offset,
    clock: known('feedbackClocks'),
    access,
    copyId: id
  },
  uiLessons: {
    steps: list(
      object(
        {
          id,
          name: id,
          complete: known('goals'),
          text,
          copyId: id,
          target,
          mask: flag,
          arrow: flag,
          skip: flag,
          only: flag,
          independent: flag,
          capsuleId: id,
          event: text,
          triggerId: id,
          displayId: id,
          stateId: id,
          request: id
        },
        ['id', 'name', 'complete']
      )
    ),
    repeat: known('recurrence'),
    interrupt: known('interruption'),
    event: text,
    flowId: text,
    startPageId: text,
    description: text,
    disabled: flag
  },
  uiPages: {
    kind: enumeration(...Object.keys(window.UID.pageKinds)),
    nodes: list(ref('uiNode')),
    under: enumeration('keep', 'hide', 'dim', 'blur'),
    time: enumeration('inherit', 'run', 'slow', 'pause'),
    speed: { ...offset, maximum: 1 },
    input: enumeration(...Object.keys(window.UID.inputModes)),
    allow: list(object({ capsuleId: id })),
    policy: enumeration(...Object.keys(window.UID.onTop)),
    group: text,
    priority: number,
    passive: flag,
    exclusive: flag,
    loop: flag,
    defaultNode: text,
    back: enumeration(...Object.keys(window.UID.backModes)),
    backPageId: text,
    navigation: list(
      object({ nav: enumeration(...Object.keys(window.UID.navNames)), capsuleId: id }, ['nav'])
    ),
    description: text,
    badge: text
  },
  uiFlows: {
    nodes: list(object({ pageId: text, x: number, y: number }, ['x', 'y'])),
    startPageId: text,
    description: text
  },
  uiRoutes: {
    trigger: enumeration(...Object.keys(window.UID.triggers)),
    effect: enumeration(...Object.keys(window.UID.effects)),
    flowId: text,
    fromPageId: text,
    anyPage: flag,
    originPageId: text,
    targetPageId: text,
    nodeId: text,
    nav: enumeration(...Object.keys(window.UID.navNames)),
    capsuleId: id,
    event: text,
    delay: offset,
    result: enumeration('success', 'failure', 'waiting'),
    when: list(condition),
    match: enumeration('all', 'any'),
    displayId: id,
    stateId: text,
    phase: enumeration('enter', 'leave'),
    text,
    request: text,
    priority: number,
    disabled: flag,
    closeCount: positive,
    consume: flag,
    gameRef: text,
    option: text,
    direction: text,
    copyId: text
  },
  uiCases: {
    steps: list({ type: 'object', properties: { type: id }, required: ['type'] }),
    flowId: text,
    startPageId: text,
    previewId: text,
    context: anyObject,
    expected: anyObject,
    initial: anyObject
  },
  uiDisplays: {
    sources: object(Object.fromEntries(Object.keys(window.UID.channels).map((k) => [k, source]))),
    format: object({
      kind: enumeration(...Object.keys(window.UID.formats)),
      channel: id,
      unit: text,
      round: enumeration('near', 'down', 'up'),
      precision: { type: 'integer', minimum: 0, maximum: 8 },
      segments: positive,
      smooth: offset,
      delay: offset,
      showDelta: flag,
      deltaTime: offset
    }),
    states
  },
  uiPreviews: {
    modelId: id,
    step: { type: 'integer', minimum: 0 },
    eventId: text,
    overrides: list(object({ displayId: id, values: anyObject }, ['displayId', 'values'])),
    player: anyObject,
    equipment: anyObject,
    flags: list(id),
    event: text,
    elapsed: offset,
    world: anyObject,
    page: text,
    stack: list(anyObject),
    language: text,
    types,
    themeId: id,
    access,
    input: text,
    scenario: text
  },
  uiWorlds: {
    mode: enumeration(...Object.keys(window.UID.worldModes)),
    levelId: id,
    playerId: id,
    journeyId: id,
    floorId: id,
    objectId: id,
    capsuleId: id,
    layerId: id,
    assetId: id,
    occlusion: enumeration('visible', 'known'),
    orientation: enumeration('north', 'player'),
    zoom: positive,
    span: positive,
    shape: enumeration(...Object.keys(window.UID.mapMasks)),
    points: list(point),
    include: list(id),
    cross: flag,
    maxDistance: offset,
    minScale: offset,
    dx: number,
    dy: number,
    fog: flag,
    distance: flag,
    onlyOffscreen: flag,
    state: text,
    side: flag,
    camera: point,
    names: flag,
    zoomMin: positive,
    zoomMax: positive
  },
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
    copyRefs: list(object({ ...copyKeys, lang: id, where: text }, ['entryId', 'revisionId', 'lang']))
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
schema.allOf = schema.allOf.filter((c) => c.if?.properties?.workspace?.const !== 'ui');
const workspaces = schema.allOf.filter((c) => c.if?.properties?.workspace?.const);
const bookmarks = schema.allOf.find((c) => c.if?.required?.includes('sharedBookmarks'));
if (bookmarks && !bookmarks.then.not.anyOf.some((c) => c.required.includes('uiTaskId')))
  bookmarks.then.not.anyOf.push({ required: ['uiTaskId'] });
const rule = structuredClone(workspaces.find((c) => c.if.properties.workspace.const === 'mapping'));
rule.if.properties.workspace.const = 'ui';
const body = rule.then;
const uiScopes = Object.keys(window.UID.exchangeScopes);
body.properties.scope = enumeration(...uiScopes);
props.scope.enum = [...new Set([...props.scope.enum, ...uiScopes])];
props.uiScope = object(
  {
    ids: { ...list(id), minItems: 1, uniqueItems: true },
    include: enumeration(...Object.keys(window.UID.packages))
  },
  ['ids']
);
props.uiTaskId = id;
for (const k of ['uiScope', 'uiTaskId']) {
  for (const c of workspaces) c.then.properties[k] = false;
  delete body.properties[k];
}
body.then.anyOf = keys.map((k) => ({ required: [k] }));
for (const k of ['items', 'groups', 'plans', 'media']) body.properties.delete.properties[k] = false;
for (const [k, [fields, required]] of Object.entries(specs)) {
  props[k] = list({ $ref: '#/$defs/' + k });
  props.delete.properties[k] = list(id);
  schema.$defs[k] = object(fields);
  for (const c of workspaces) {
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
