const { suite, open, assert, reload } = require('./support/level.cjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const pane = '.ld-delivery ';
const shot = async (p, name) => {
  if (!process.env.LD_SHOTS) return;
  await p.waitForTimeout(120);
  await p.screenshot({ path: path.join(process.env.LD_SHOTS, 'ld06-' + name + '.png') });
};
const download = async (p, fn, k) => {
  const wait = p.waitForEvent('download', { timeout: 30000 });
  await fn();
  const file = await wait,
    name = file.suggestedFilename(),
    data = await fs.readFile(await file.path());
  if (process.env.LD_FILES) await fs.writeFile(path.join(process.env.LD_FILES, k + '-' + name), data);
  return { data, name };
};
async function deliver(b) {
  const { page: p, cmd, state, sample, done, field } = await open(b);
  await sample();
  await p.evaluate(() =>
    editor.edit((d, s) => {
      const results = LD.consume(LD.runCases(s, d.cases));
      d.runs.push(...results.map((a) => a.run));
    }, '保存记录')
  );
  const before = await state();
  const set = (k) => p.selectOption(pane + '[name=format]', k);
  const get = async (k) => {
    await set(k);
    return download(p, () => cmd('deliver'), k);
  };
  await cmd('outputs');
  await shot(p, 'outputs');
  await p.selectOption(pane + '[name=preset]', { index: 1 });
  await set('engine');
  await field(pane + '[name=unit]', 100);
  await shot(p, 'engine');
  const limited = await get('engine');
  const engine = JSON.parse(limited.data);
  assert.equal(engine.type, 'kapsule-engine');
  assert.equal(engine.levels.length, 1);
  assert.equal(engine.levels[0].floors.length, 1);
  assert.equal(engine.levels[0].scale, 100);
  assert(engine.warnings.some((s) => s.includes('局部')));
  assert(!String(limited.data).includes('上甲板'));
  const data = JSON.parse((await get('json')).data);
  assert.equal(data.scope, 'floors');
  assert.equal(data.floors.length, 1);
  assert(!data.runs.length && !data.versions.length);
  await p.selectOption(pane + '[name=preset]', '');
  await set('html');
  for (const view of ['events', 'topology', 'world'])
    await p.check(pane + '[data-bind=takeView][data-key=' + view + ']');
  for (const k of ['ranges', 'grid']) await p.check(pane + '[data-bind=takeFlag][data-key=' + k + ']');
  let cancelled = false;
  const fail = () => {
    cancelled = true;
  };
  p.on('download', fail);
  await set('bundle');
  await cmd('deliver');
  await cmd('cancelFile');
  await p.locator(pane + '[data-ld=deliver]').waitFor();
  await p.waitForTimeout(150);
  p.off('download', fail);
  assert(!cancelled);
  assert.deepEqual((await state()).levelDesign, before.levelDesign);
  console.log('PASS scoped editable file, Godot export, cancellable bundle and unchanged design');
  for (const k of ['svg', 'png', 'pdf', 'md', 'csv', 'xlsx', 'html', 'json', 'engine', 'bundle']) {
    const { data: bytes, name } = await get(k);
    assert(
      name.endsWith(
        k === 'png' || k === 'bundle'
          ? '.zip'
          : k === 'engine'
            ? '.engine.json'
            : k === 'json'
              ? '.level.json'
              : '.' + k
      ),
      name
    );
    if (k === 'svg') {
      const text = String(bytes);
      assert(
        text.includes('有效范围') &&
          text.includes('轻装潜行') &&
          text.includes('氧气 120') &&
          text.includes('世界拓扑')
      );
      assert(text.includes('<clipPath'));
      assert.equal(
        await p.evaluate(
          (s) => !!new DOMParser().parseFromString(s, 'image/svg+xml').querySelector('parsererror'),
          text
        ),
        false
      );
    }
    if (k === 'md') assert.match(String(bytes), /## 沉船残骸[\s\S]*?驾驶室[\s\S]*?检查[\s\S]*?84\.87/);
    if (k === 'pdf')
      assert(bytes.subarray(0, 5).equals(Buffer.from('%PDF-')) && bytes.includes(Buffer.from('/Count 6')));
    if (k === 'csv') assert(String(bytes).startsWith('\ufeff"类别"'));
    if (k === 'xlsx')
      assert(bytes.includes(Buffer.from('关卡交付')) && bytes.includes(Buffer.from('氧气 120')));
    if (k === 'html')
      assert(bytes.includes(Buffer.from('readOnlyViewer')) && !bytes.includes(Buffer.from('res://')));
    if (k === 'bundle')
      for (const key of [
        'level.pdf',
        'sheet-006.png',
        'level.svg',
        'level.html',
        'level.engine.json',
        'level.csv',
        'level.xlsx',
        'level.md'
      ])
        assert(bytes.includes(Buffer.from(key)), key);
    if (k === 'png') assert.equal(bytes.subarray(0, 2).toString(), 'PK');
    if (k === 'json') assert.equal(JSON.parse(bytes).objects.length, 98);
    if (k === 'engine') assert.equal(JSON.parse(bytes).levels[0].floors.length, 2);
  }
  await set('project');
  assert(await p.isDisabled(pane + '[data-ld=deliver]'));
  await p.check(pane + '[data-bind=approveProject]');
  const archive = await download(p, () => cmd('deliver'), 'project');
  assert(archive.name.endsWith('.kapsule'));
  assert(archive.data.includes(Buffer.from('project.json')));
  await cmd('closeOutput');
  assert.deepEqual((await state()).levelDesign, before.levelDesign);
  await done();
  console.log(
    'PASS eleven download choices, SVG parse, six pages, report data and explicit full-project acknowledgement'
  );
}
async function settings(b) {
  const { page: p, cmd, state, sample, done, field } = await open(b, { hasTouch: true });
  await sample();
  await p.evaluate(() => {
    editor.edit((d) => LD.copyLevel(d, d.levels[0], '另一艘船'), '第二关');
    document.documentElement.dataset.theme = 'dark';
    editor.render();
  });
  const get = async () => (await state()).levelDesign;
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => editor.actions.outputs());
  const tap = (selector) =>
    p
      .locator(pane + selector)
      .first()
      .tap();
  await tap('[data-part=添加其他关卡] > summary');
  await tap('[data-bind=takeLevel]');
  assert((await p.innerText(pane + '.ld-proof')).includes('2 关'));
  await tap('[data-bind=takeLevel]');
  await tap('.ld-floor-pick summary');
  await tap('[data-bind=takeLayer]');
  await tap('[data-bind=takeView][data-key=topology]');
  await field(pane + '[name=name]', '设定稿');
  await shot(p, 'touch-config');
  await tap('[data-ld=savePreset]');
  const a = (await get()).deliveries.find((a) => a.name === '设定稿');
  assert.deepEqual(a.views, ['plane', 'topology']);
  assert.equal(a.layerIds.length, 15);
  await cmd('closeOutput');
  await reload(p);
  if (!(await p.locator('#level-area').isVisible())) await p.click('[data-area=level]');
  await p.evaluate((id) => {
    editor.go(id);
    document.documentElement.dataset.theme = 'dark';
    editor.actions.outputs();
  }, a.levelId);
  await p.selectOption(pane + '[name=preset]', a.id);
  assert.equal(await p.locator(pane + '[data-bind=takeLayer]:checked').count(), 15);
  await p.selectOption(pane + '[name=format]', 'engine');
  await shot(p, 'touch-engine');
  await tap('[data-ld=resource]');
  await shot(p, 'touch-resource');
  const refs = '.ld-resource-dialog ',
    key = refs + '[name=key]';
  await p.locator(key).first().fill('res://demo/fish-v2.tscn');
  const original = (await state()).items.find((r) => r.title === '巡游鱼');
  p.once('dialog', async (d) => {
    assert.match(d.message(), /6 个关卡实例/);
    await d.dismiss();
  });
  await cmd('saveRef');
  assert.deepEqual(
    (await state()).items.find((r) => r.id === original.id),
    original
  );
  p.once('dialog', (d) => d.accept());
  await cmd('saveRef');
  assert.equal(
    (await state()).items.find((r) => r.id === original.id).engineRefs[0].key,
    'res://demo/fish-v2.tscn'
  );
  await cmd('closeOutput');
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.click('#btn-undo');
  assert.deepEqual(
    (await state()).items.find((r) => r.id === original.id),
    original
  );
  await p.click('#btn-redo');
  assert.equal(
    (await state()).items.find((r) => r.id === original.id).engineRefs[0].key,
    'res://demo/fish-v2.tscn'
  );
  await done();
  console.log(
    'PASS dark touch configuration, two-level selection, reload, resource impact, cancellation and shared undo/redo'
  );
}
suite(async (b) => {
  await deliver(b);
  await settings(b);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
