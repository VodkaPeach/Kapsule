const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { open, errors, reload, download } = require('./foundation.cjs');
const { action, key, change, dialog, create, view, capsule } = require('./mapping.cjs');
const { field, submit, plan } = require('./touch.cjs');
const row = (id) => '#matrix [data-item="' + id + '"]';
async function matrix(p) {
  await view(p, 'overview');
  const a = await create(p, '闪避'),
    b = await create(p, '格挡');
  await view(p, 'touch');
  await p.selectOption(change('addNode'), '圆形');
  await view(p, 'overview');
  const add = async (id, port, input) => {
    await p.click(row(id) + ' [data-platform=' + port + ']');
    if (input) await p.selectOption(field('slot'), input);
    await p.click('dialog[open] [value=add]');
    await view(p, 'overview');
  };
  await add(a, 'keyboard', '左Shift');
  await add(a, 'gamepad', 'B');
  await add(a, 'touch');
  await p.click(row(a) + ' ' + action('highlight'));
  assert.equal(await p.locator('.device [data-key].highlight:not(.callout)').count(), 3);
  dialog(p, '战斗');
  await p.selectOption(change('sceneCommand'), 'new');
  const combat = await p.inputValue(change('scene'));
  await p.click(row(b) + ' ' + action('require'));
  await p.selectOption(field('status'), '必须映射');
  await p.check(field('scenes') + '[value="' + combat + '"]');
  await submit(p);
  assert.equal(await p.locator(row(b) + ' td.save-error').count(), 3);
  await p.selectOption(change('scene'), '');
  assert.equal(await p.locator(row(b) + ' td.save-error').count(), 0);
  await add(b, 'keyboard', 'E');
  await p.selectOption(change('scene'), combat);
  assert.equal(await p.locator(row(b) + ' td.save-error').count(), 2);
  await p.click(row(b) + ' ' + action('up'));
  assert.equal(await p.locator('#matrix tbody tr').first().getAttribute('data-item'), b);
  await p.click('#matrix [data-value=onlyGap]');
  assert.equal(await p.locator('#matrix tbody tr').count(), 1);
  await reload(p);
  await view(p, 'overview');
  const result = await p.evaluate(
    ({ b, combat }) => {
      const data = structuredClone(K.ctx.state),
        scheme = data.controls.plans[0];
      const req = scheme.requirements[b],
        binding = scheme.bindings.find((r) => r.base.targets.includes(b));
      const gap = (scene, platform = 'keyboard') =>
        K.missing(K.context(data, { scene, model: 'Xbox' }), b, platform);
      const out = [gap(combat), gap('', 'touch')];
      binding.changes[combat] = null;
      out.push(gap(combat));
      req.scenes = [];
      out.push(gap(combat));
      req.excluded = ['touch'];
      out.push(gap(combat, 'touch'));
      data.controls.plans.push(structuredClone(scheme));
      scheme.bindings = [];
      out.push(gap(''));
      return out;
    },
    { b, combat }
  );
  assert.deepEqual(result, [false, false, true, false, false, true]);
  console.log(
    'PASS #17 three-platform matrix, highlight, scoped gaps, disable, unspecified scenes, excluded and other plan'
  );
  return { a, b, combat };
}
async function checks(p, ids) {
  const { a, b } = ids,
    original = await p.inputValue(change('plan'));
  dialog(p, '方案二');
  await p.selectOption(change('planCommand'), 'copy');
  const second = await p.inputValue(change('plan'));
  await p.click(row(b) + ' [data-platform=keyboard]');
  await p.click('dialog[open] [value=edit]');
  await p.selectOption(field('key'), 'Q');
  await submit(p);
  await view(p, 'overview');
  await p.selectOption(change('plan'), original);
  await p.selectOption(change('compare'), second);
  assert.match(await p.textContent(row(b)), /变更.*Q/);
  assert.match(await p.textContent(row(a)), /相同/);
  assert(await p.locator('.device .different').count());
  await p.selectOption(change('compare'), '');
  const graph = await download(p);
  graph.instances = [
    { id: 'first', capsuleId: a, x: 0, y: 0 },
    { id: 'second', capsuleId: b, x: 300, y: 0 }
  ];
  graph.edges = [{ id: 'related', from: 'first', to: 'second', relationTypeId: graph.relationTypes[0].id }];
  await require('./foundation.cjs').upload(p, graph);
  await p.getByText(/已打开工程文件/).waitFor();
  await view(p, 'overview');
  await p.click(row(a) + ' ' + action('highlight'));
  dialog(p, false);
  await p.click(action('suggestIndirect'));
  assert(await p.isDisabled('#btn-undo'));
  dialog(p);
  await p.click(action('suggestIndirect'));
  assert.match(await p.textContent(row(a)), /间接触发/);
  await p.click('#btn-undo');
  assert.equal((await download(p)).edges.length, 1);
  console.log('PASS #18 comparison, highlight, linked mechanisms, cancellation and undo');
  await view(p, 'keyboard');
  await p.dragAndDrop(capsule(a), key('E'));
  await p.click('button[value=append]');
  await p.click('[data-value=checks]');
  const first = p.locator('#checks article').filter({ hasText: '重复绑定' }).first();
  assert.equal(await first.getAttribute('data-level'), '错误');
  dialog(p, '设计保留');
  await first.locator(action('ignore')).click();
  assert.match(await first.textContent(), /设计保留/);
  await first.locator(action('resumeCheck')).click();
  await first.locator(action('spot')).click();
  await p.locator(action('edit')).first().click();
  await p.selectOption(field('key'), 'Q');
  await submit(p);
  assert.equal(
    await p.evaluate(() => K.checks(K.ctx).filter((x) => x.reason.includes('重复绑定')).length),
    0
  );
  await p.click('#btn-undo');
  const levels = await p.evaluate(() => {
    const r = K.ctx.rows.find((r) => r.keys[0] === 'E');
    return [
      {},
      { trigger: '长按' },
      { condition: '附近' },
      { policy: '允许同时触发' },
      { policy: '条件互斥' }
    ].map((d) => K.competition(r, { ...r, ...d })[0]);
  });
  assert.deepEqual(levels, ['错误', '警告', '警告', '提示', '提示']);
  await p.click('[data-value=checks]');
  await first.locator(action('ack')).click();
  await reload(p);
  assert(Object.values((await download(p)).controls.reviews).some((r) => r.resolution === '已确认'));
  console.log(
    'PASS #19 duplicate, timing, uncertain text, declared policies, resolve, undo, ignore and confirm'
  );
}
async function reach(p, ids) {
  await view(p, 'touch');
  const first = (await plan(p)).nodes[0];
  const position = async (x) => {
    await p.click(action('style'));
    await p.fill(field('x'), String(x));
    await p.fill(field('hitW'), '110');
    await p.fill(field('hitH'), '110');
    await submit(p);
  };
  await p.selectOption(change('node'), first.id);
  await position(300);
  await p.selectOption(change('addNode'), '圆形');
  await position(400);
  const overlap = () =>
    p.evaluate(() => K.checks(K.ctx).filter((x) => x.reason.includes('触控范围重叠')).length);
  assert.equal(await overlap(), 1);
  await p.click('[data-value=overlap]');
  await p.click('[data-value=reach]');
  await p.click(action('grip'));
  await p.selectOption(field('mode'), '右手单手');
  await p.fill(field('radius'), '145');
  await submit(p);
  await position(450);
  assert.equal(await overlap(), 0);
  await p.selectOption(change('addNode'), '全屏手势');
  assert.equal(await overlap(), 2);
  await p.click(action('gesture'));
  await p.selectOption(field('start'), '排除其他控件');
  await submit(p);
  assert.equal(await overlap(), 0);
  await reload(p);
  assert.equal((await plan(p)).grip.mode, '右手单手');
  console.log('PASS #20 invisible overlap, moving apart, full-screen exclusion, reach and grip persistence');
}
async function burden(p, ids) {
  const { a, b } = ids;
  await view(p, 'gamepad');
  await p.selectOption(change('slot') + ':visible', 'RS');
  await p.selectOption(change('target'), b);
  await p.click(action('bind'));
  await p.click(capsule(a));
  await p.selectOption(change('frequency'), '高频');
  await p.click('[data-value=heat]');
  await p.click(action('combo'));
  await p.fill(field('name'), '移动射击');
  await p.selectOption(field('items'), [a, b]);
  await submit(p);
  await p.click(action('analysis'));
  assert.match(await p.textContent('dialog[open]'), /右拇指 同时占用/);
  await submit(p);
  await p.click(action('assign'));
  await p.selectOption(field('digit'), '右食指');
  await p.selectOption(field('slots'), 'B');
  await submit(p);
  assert.equal(
    await p.evaluate(() => K.combinations(K.ctx).find((v) => v.platform === 'gamepad').risks.length),
    0
  );
  await reload(p);
  const scheme = await plan(p);
  assert.equal(scheme.frequency[a], 4);
  assert.equal(scheme.frequency[b], undefined);
  assert.equal(scheme.combos[0].name, '移动射击');
  await view(p, 'gamepad');
  await p.click(capsule(a));
  await p.click(action('locate'));
  let warning = '';
  p.once('dialog', (d) => {
    warning = d.message();
    return d.accept();
  });
  await p.click('[data-pick-group=""]');
  assert.match(warning, /操作组合[\s\S]*移动射击/);
  const after = await plan(p);
  assert.deepEqual(after.combos, []);
  assert.equal(after.frequency[a], undefined);
  await p.click('#btn-undo');
  assert.deepEqual(await plan(p), scheme);
  console.log(
    'PASS #21 preset load, unassigned frequency, simultaneous thumb conflict, reassignment and persistence'
  );
}
async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await open(browser);
    const ids = await matrix(page);
    await checks(page, ids);
    await reach(page, ids);
    await burden(page, ids);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
module.exports = { matrix, row };
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
