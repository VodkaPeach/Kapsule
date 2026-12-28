'use strict';
const fs = require('node:fs/promises');
const { X, L, P, blank } = require('./support/level-model.cjs');
const { suite, open, assert, saved, reload, upload, download } = require('./support/level.cjs');
const { activate } = require('./foundation.cjs');

// Adapt the playable wreck sample. A bulkhead obstructs the escape route after the alarm.
function fixture() {
  const f = L.ship();
  Object.assign(f.levels[0], { name: '沉船货舱', unit: '格', meters: 0.25 });
  f.items.push({
    id: 'wall',
    title: '隔断墙',
    attrs: [],
    appearance: { blockPlayer: true, shape: 'rect', use: '墙体', w: 1, h: 3 }
  });
  for (const i of f.items) {
    i.engineRefs = [{ engine: 'Unity', key: 'Salvage/' + i.id }];
    if (i.id === 'box') {
      i.title = '可破坏货箱';
      i.attrs = [{ key: '耐久', value: '40', type: 'integer' }];
      i.engineRefs = [{ engine: 'Godot', key: 'res://crate.tscn' }];
    }
  }
  const objects = L.byId(f.objects);
  objects.get('fish-a').attrs = { 移动速度: '1.2' };
  objects.get('ray-a').attrs = { 移动速度: '0.6' };
  objects.get('box-1').attrs = { 耐久: '10' };
  const base = { floorId: 'hold', layerId: 'hold5', kind: 'instance' };
  f.objects.push(
    { ...base, id: 'partition', capsuleId: 'wall', x: 48, y: 30.75, angle: 15, notes: '留出撤离通道' },
    { ...base, id: 'reserve', capsuleId: 'box' }
  );
  f.items.at(-1).summary = '分隔主舱与撤离通道';
  f.routes[0].points[0].notes = '转身前停留';
  f.cases[0].expects[0].notes = '必须带回遗物';
  const s = X.preview(blank(), f).result;
  s.meta.title = 'Ubel Unlimited Co. · 沉船打捞';
  const d = s.levelDesign;
  const result = L.consume(L.runCases(s, [d.cases[0]]))[0];
  assert.equal(result.status, 'fail');
  assert.match(result.reason, /受阻.*隔断墙/);
  d.runs.push(result.run);
  return P.normalize(s);
}
const s = fixture(),
  d = s.levelDesign,
  run = d.runs[0];
const id = (key) => s.exchange.links.find((a) => a.kind === 'objects' && a.key === key).id;
const wall = id('partition');
const item = s.items.find((a) => a.title === '隔断墙');
const proposal = (context) => ({
  ...X.defaults,
  workspace: 'level',
  mode: 'delta',
  scope: context.data.scope,
  source: context.source,
  baseline: context.data.baseline,
  objects: [{ id: wall, y: 36 }]
});
{
  const before = structuredClone(s);
  const task = (opt = {}) => L.taskPacket(L.scene(s), { task: 'repair', ...opt });
  const minimal = task().context;
  assert(!minimal.walkSummary);
  assert.doesNotMatch(
    JSON.stringify(minimal.data),
    /"notes"|"summary"|"engineRefs"|留出撤离通道|Salvage\/wall/
  );
  const full = task({ includeNotes: true, includeEngineRefs: true, walkRunId: run.id });
  const { guard, context } = full;
  const { data, walkSummary: summary } = context;
  assert.deepEqual(data.journeys[0].beats, d.journeys[0].beats);
  assert.deepEqual(data.cases[0].expects, d.cases[0].expects);
  assert.equal(data.routes[0].points[0].notes, '转身前停留');
  assert.equal(data.objects.find((o) => o.id === wall).notes, '留出撤离通道');
  assert.equal(data.items.find((a) => a.id === item.id).summary, item.summary);
  const key = X.token('items', item.id);
  assert.deepEqual(data.baseline[key], guard.baseline[key]);
  assert(guard.baseline[key].engineRefs && guard.baseline[key].summary);
  assert(!minimal.data.baseline[key].engineRefs && !minimal.data.baseline[key].summary);
  assert(!data.runs && !data.reviews && !data.versions && !data.deliveries);
  assert.equal(summary.id, run.id);
  assert.equal(summary.player.id, run.model.id);
  assert.equal(summary.journey.id, run.journey.id);
  assert.equal(summary.seed, run.seed);
  assert.equal(summary.status, 'blocked');
  assert.equal(summary.reason, run.result.blocked);
  assert.equal(summary.time, run.result.time);
  assert.equal(summary.exposure, run.result.exposure);
  assert.equal(summary.resources[0].value, run.result.resources[0].value);
  assert(summary.highlights.some((a) => a.type === 'rule' && a.ruleId));
  assert.equal(summary.highlights.at(-2).stepId, 's11');
  assert.equal(summary.highlights.at(-1).type, 'blocked');
  assert.doesNotMatch(JSON.stringify(summary), /"frames"|"inputs"|"steps"|"log"|"notes"/);
  assert(!task({ walkRun: { ...run, levelId: 'other' } }).context.walkSummary);
  assert(!task({ walkRunId: 'missing' }).context.walkSummary);
  assert(!task({ task: 'create', walkRun: run }).context.walkSummary);
  const long = structuredClone(run);
  long.result.log.unshift({ type: 'warning', t: 0, text: '暴露超标' });
  long.result.log.push(...Array.from({ length: 40 }, (_, t) => ({ type: 'step', t: t + 31, text: '等待' })));
  const { highlights } = task({ walkRun: long }).context.walkSummary;
  assert.equal(highlights.length, 24);
  assert.equal(highlights[0].type, 'warning');
  assert(highlights.some((a) => a.type === 'blocked'));
  assert(highlights.some((a) => a.type === 'rule'));
  const preview = (patch) => X.preview(s, { ...proposal(context), ...patch }, { guard });
  assert.throws(() => preview({ walkSummary: summary }), /不支持的字段 walkSummary/);
  for (const patch of [
    { runs: [run] },
    { items: [{ id: item.id, engineRefs: [] }] },
    { delete: { runs: [run.id] } }
  ])
    assert.throws(() => preview(patch), /保护/);
  const changed = structuredClone(s);
  changed.levelDesign.objects.find((a) => a.id === wall).notes = '本机修改';
  const conflict = X.preview(
    changed,
    { ...proposal(context), baseline: {}, objects: [{ id: wall, notes: '外部修改' }] },
    { guard }
  );
  assert.equal(conflict.conflicts.length, 1);
  assert.deepEqual(s, before);
  console.log(
    'PASS opt-in task context, scoped walk facts, protected history, resource keys and local baseline'
  );
}
{
  const options = { ...L.deliveryOptions(L.scene(s)), unit: 100, engine: ' uNiTy ' };
  const pkg = L.deliverySlice(s, options);
  const { mapped, missing, placed, unplaced } = L.deliveryMapping(pkg);
  const file = L.engineData(pkg);
  assert.equal(mapped.length, 10);
  assert.deepEqual(
    missing.map((i) => i.id),
    file.unmapped
  );
  assert.deepEqual(
    missing.map((i) => i.title),
    ['可破坏货箱']
  );
  assert.deepEqual([placed, unplaced], [27, 1]);
  const layerIds = options.layerIds.filter((k) => k !== d.objects.find((a) => a.id === wall).layerId);
  const part = L.deliverySlice(s, { ...options, layerIds });
  assert.equal(L.deliveryMapping(part).unplaced, 0);
  assert(!part.state.items.some((i) => i.id === item.id));
  const all = L.deliverySlice(s, { ...options, engine: '' });
  assert.deepEqual(L.deliveryMapping(all).missing, []);
  assert.deepEqual(L.engineData(all).definitions.find((i) => i.id === item.id).resources, item.engineRefs);
}
function checkEngine(file, project) {
  assert.equal(file.version, 1);
  assert.deepEqual(file.unmapped, []);
  const level = file.levels[0];
  assert.equal(level.scale, 25);
  assert.equal(level.floors[0].height, d.floors[0].height * 25);
  const objects = L.byId(level.floors.flatMap((f) => f.objects));
  const items = L.byId(project.items);
  for (const key of ['partition', 'fish-a', 'ray-a', 'box-1', 'reserve']) {
    const obj = d.objects.find((o) => o.id === id(key)),
      row = objects.get(obj.id);
    assert.equal(row.capsuleId, obj.capsuleId);
    assert.equal(row.placed, key !== 'reserve');
    assert.deepEqual(row.position, row.placed ? [obj.x * 25, obj.y * 25] : null);
    assert.equal(row.rotation, obj.angle ?? 0);
    assert.equal(row.resource, items.get(obj.capsuleId).engineRefs.find((a) => a.engine === 'Unity').key);
    assert.deepEqual(row.overrides.attributes, obj.attrs || {});
    for (const [k, v] of Object.entries(obj.attrs || {}))
      assert.equal(row.attributes.find((a) => a.key === k).value, v);
  }
  assert.deepEqual(objects.get(wall).size, [25, 75]);
}
async function checkLayout(p, selector, name) {
  const el = p.locator(selector);
  assert(await el.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), name);
  if (process.env.LD_SHOTS) await el.screenshot({ path: process.env.LD_SHOTS + '/p0-' + name + '.png' });
}
async function roundTrip(b, file, expected) {
  const { page: p, done } = await open(b);
  await p.setInputFiles(file.name.endsWith('.json') ? '#file-input-json' : '#archive-file', file);
  await p.getByText(/已打开工程文件/).waitFor();
  await reload(p);
  assert.deepEqual(await download(p), expected);
  await done();
}
const readTask = async (p) =>
  JSON.parse((await p.inputValue('.ld-task-output textarea')).split('本次任务数据').at(-1));
async function walkChoices(b) {
  const { page: p, sample, cmd, state, done } = await open(b);
  await sample();
  const show = () => p.evaluate(() => editor.actions.levelTask('analysis'));
  await show();
  assert(await p.isDisabled('[name=walkRunId]'));
  await checkLayout(p, '.ld-task-window', 'empty');
  await p.keyboard.press('Escape');
  await cmd('walk');
  await show();
  await p.selectOption('[name=walkRunId]', { index: 1 });
  assert.equal((await readTask(p)).walkSummary.time, 0);
  await p.keyboard.press('Escape');
  await cmd('walkReport');
  await show();
  assert.match(await p.innerText('[name=walkRunId]'), /临时/);
  await p.selectOption('[name=walkRunId]', { index: 1 });
  assert.equal((await readTask(p)).walkSummary.status, 'unfinished');
  await p.selectOption('.ld-task-window [name=task]', 'create');
  assert(!(await readTask(p)).walkSummary);
  assert.equal((await state()).levelDesign.runs.length, 0);
  await done();
}
suite(async (b) => {
  await walkChoices(b);
  const { page: p, state, done, cmd, field } = await open(b);
  await upload(p, s);
  await p.getByText(/已打开工程文件/).waitFor();
  await saved(p);
  await activate(p, 'level');
  const before = await state();
  assert.equal(before.version, 12);
  assert.deepEqual(before.levelDesign, d);
  await p.evaluate(() => editor.actions.levelTask('repair'));
  const task = () => readTask(p);
  assert.equal(await p.inputValue('[name=walkRunId]'), '');
  assert.equal(await p.isChecked('[name=includeNotes]'), false);
  assert.equal(await p.isChecked('[name=includeEngineRefs]'), false);
  await p.check('[name=includeEngineRefs]');
  assert.doesNotMatch(JSON.stringify((await task()).data), /"notes"|"summary"/);
  await p.check('[name=includeNotes]');
  await p.selectOption('[name=walkRunId]', run.id);
  const context = await task();
  assert.equal(context.walkSummary.reason, run.result.blocked);
  assert.deepEqual(context.data.items.find((i) => i.id === item.id).engineRefs, item.engineRefs);
  assert.match(await p.innerText('.ld-task-hint'), /省略图片、快照。走查记录「.*」仅附摘要/);
  await checkLayout(p, '.ld-task-window', 'task');
  await p.setViewportSize({ width: 375, height: 844 });
  await checkLayout(p, '.ld-task-window', 'task-375');
  await p.uncheck('[name=includeEngineRefs]');
  assert.doesNotMatch(JSON.stringify((await task()).data), /"engineRefs"/);
  await p.check('[name=includeEngineRefs]');
  if (process.env.LD_FILES)
    await fs.writeFile(
      process.env.LD_FILES + '/walk-task.txt',
      await p.inputValue('.ld-task-output textarea')
    );
  await cmd('apply', null, '.ld-task-window');
  await p.fill('#io-input', JSON.stringify(proposal(context)));
  await p.click('[data-io=check]');
  await p.locator('.ld-review').waitFor();
  assert.deepEqual((await state()).levelDesign, before.levelDesign);
  await p.click('[data-io=apply]');
  await p.locator('#exchange').waitFor({ state: 'hidden' });
  const moved = await state();
  assert.deepEqual(
    moved.levelDesign.objects,
    d.objects.map((o) => (o.id === wall ? { ...o, y: 36 } : o))
  );
  assert.deepEqual(moved.levelDesign.runs, d.runs);
  assert.deepEqual(moved.items, before.items);
  assert.equal(L.consume(L.runCases(moved, [d.cases[0]]))[0].status, 'pass');
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.click('#btn-undo');
  assert.deepEqual((await state()).levelDesign, d);
  console.log(
    'PASS blocked walkthrough, task dialog, delta preview, targeted change, successful rerun and one undo'
  );

  await p.evaluate(() => LD.openDelivery(editor, 'engine'));
  await field('.ld-delivery [name=unit]', '100');
  await field('.ld-delivery [name=engine]', 'Unity');
  const proof = p.locator('.ld-proof');
  assert.match(await proof.innerText(), /已对应 10 \/ 11 种胶囊[\s\S]*已布置 27 个，待布置 1 个/);
  assert.match(
    await proof.innerText(),
    /1 格 = 0.25 米 = 25 引擎单位[\s\S]*原点 \(0, 0\).*X 向右.*Y 向下.*顺时针.*高度/
  );
  await checkLayout(p, '.ld-delivery', 'missing');
  await proof.locator('.ld-unmapped button').click();
  await cmd('addRef');
  await p.locator('.ld-resources [name=engine]').last().fill('Unity');
  await p.locator('.ld-resources [name=key]').last().fill('Salvage/Crate');
  p.once('dialog', (dialog) => dialog.accept());
  await cmd('saveRef');
  await proof.getByText('外部资源标识已填齐').click();
  assert.equal(await proof.locator('.ld-unmapped').count(), 0);
  await p.setViewportSize({ width: 375, height: 844 });
  await p.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  await proof.evaluate((el) => el.scrollIntoView());
  await checkLayout(p, '.ld-delivery', 'mapped-375');
  await checkLayout(p, '.ld-proof', 'proof-375');
  await proof.getByText(/可破坏货箱.*Salvage\/Crate/).click();
  assert.equal(await p.locator('.ld-resources [name=key]').last().inputValue(), 'Salvage/Crate');
  await cmd('closeEditor');
  await p.setViewportSize({ width: 1440, height: 900 });
  const wait = p.waitForEvent('download');
  await cmd('deliver');
  const engine = await fs.readFile(await (await wait).path());
  checkEngine(JSON.parse(engine), await state());
  await p.selectOption('.ld-delivery [name=format]', 'bundle');
  assert.match(await proof.innerText(), /已对应 11 \/ 11 种胶囊/);
  await cmd('closeOutput');
  console.log('PASS mapping gaps, editing unmapped and mapped keys, engine JSON and bundle coverage');

  const expected = JSON.parse(JSON.stringify(await state()));
  const exportFile = async (action, mimeType) => {
    const pending = p.waitForEvent('download');
    await p.click('#btn-io-menu');
    await p.click('[data-action=' + action + ']');
    const file = await pending;
    return { name: file.suggestedFilename(), mimeType, buffer: await fs.readFile(await file.path()) };
  };
  const json = await exportFile('export-json', 'application/json');
  const archive = await exportFile('archive-as', 'application/zip');
  assert.deepEqual(JSON.parse(json.buffer), expected);
  if (process.env.LD_FILES) {
    await fs.writeFile(process.env.LD_FILES + '/ubel.engine.json', engine);
    await fs.writeFile(process.env.LD_FILES + '/ubel.json', json.buffer);
    await fs.writeFile(process.env.LD_FILES + '/ubel.kapsule', archive.buffer);
  }
  await done();
  await roundTrip(b, archive, expected);
  await roundTrip(b, json, expected);
  console.log('PASS complete v12 project in two clean sessions, .kapsule and project JSON with reload');
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
