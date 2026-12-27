'use strict';
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const { example } = require('./ui-system.cjs');
const hostile =
  '</script><script>window.injected=true</script><img src=https://invalid.invalid/x onerror="window.injected=true">';
async function make(p) {
  return p.evaluate((hostile) => {
    const U = UID,
      s = structuredClone(K.projectView.get()),
      d = s.uiDesign,
      c = U.context(s, { input: 'touch', device: d.uiDevices[0].id, game: d.gameScenes[0].id });
    const bag = s.items.find((r) => r.title === '背包');
    for (const key of ['鼠标右键', '中键'])
      c.scheme.bindings.push({
        id: U.uid(),
        platform: 'keyboard',
        scene: '',
        base: { keys: [key], targets: [bag.id], trigger: '单击' },
        changes: {}
      });
    const choice = U.deliveryChoice(c);
    const low = { ...choice, previewId: d.uiPreviews.find((x) => x.name === '背包打开时缺氧').id };
    s.meta.notes = '从未交付的记录';
    const entry = d.uiPages[0];
    entry.description = hostile;
    const opt = U.newDelivery(c, { name: '打捞安全复核', notes: hostile, situations: [choice, low] });
    const pkg = U.delivery(c, opt);
    return {
      html: U.readerFile(pkg),
      counts: pkg.frames.map((f) => f.layers.filter((l) => l.shown).length),
      expected: pkg.frames.map((f) => f.expected),
      titles: pkg.frames.map((f) => f.title)
    };
  }, hostile);
}
async function offline(b, html, wide = true) {
  const p = await b.newPage({
    viewport: wide ? { width: 1400, height: 850 } : { width: 375, height: 720 },
    hasTouch: true
  });
  p.setDefaultTimeout(4800);
  const net = [];
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) net.push(r.url());
  });
  p.on('pageerror', (e) => {
    errors.push(e);
    console.error(e.message);
  });
  p.on('console', (e) => {
    if (e.type() === 'error') console.error(e.text().slice(0, 150));
  });
  await p.context().setOffline(true);
  await p.setContent(html);
  await p.waitForSelector('#stage [data-ui-node]');
  assert.equal(await p.evaluate(() => window.injected), undefined);
  assert.deepEqual(net, []);
  return p;
}
const node = (t) => '#stage [aria-label="' + t + '"]';
const focus = (p) => p.locator('#stage [data-focused]').first().getAttribute('aria-label');
async function independent(editor, b) {
  const files = [
    require('../docs/ai/examples/flow.ui.json'),
    require('../docs/ai/examples/delivery-delta.ui.json')
  ];
  const html = await editor.evaluate(async (docs) => {
    const X = window.WorkspaceIO,
      U = window.UID;
    const state = docs.reduce((s, file) => {
      const result = X.preview(s, file);
      if (result.problems.length) throw Error(JSON.stringify(result.problems));
      return result.result;
    }, structuredClone(K.projectView.get()));
    const opt = state.uiDesign.uiDeliveries[0];
    const c = U.context(state, { sheet: opt.situations[0].sheetRef });
    const pkg = await U.buildDelivery(c, opt);
    if (pkg.state.controls.plans.length) throw Error('独立界面不应附带无关控制方案');
    return U.readerFile(pkg);
  }, files);
  const p = await offline(b, html);
  assert.equal(await p.inputValue('#reading'), '6');
  assert.equal(await focus(p), '丢弃遗物');
  await p.keyboard.press('Enter');
  assert.equal(await focus(p), '取消');
  await p.selectOption('#event', { label: '缺氧' });
  await p.click('#send');
  assert.equal(await focus(p), '取消');
  assert.match(await p.innerText('#walk'), /缺氧告警/);
  await p.keyboard.press('Backspace');
  assert.equal(await focus(p), '丢弃遗物');
  await p.selectOption('#scene', { index: 1 });
  assert.equal(await focus(p), '取消');
  assert.equal(await p.inputValue('#reading'), '6');
  await p.selectOption('#device', { label: '4:3' });
  await p.selectOption('#input', 'keyboard');
  assert.equal(await focus(p), '取消');
  await p.click('[data-panel=review]');
  assert.match(await p.innerText('#info'), /告警语音/);
  await p.close();
  console.log(
    'PASS published JSON pair to independent offline HTML, 6/120, alert, cancel and return with no control plan'
  );
}
async function run(b) {
  const editor = await open(b);
  await independent(editor, b);
  await example(editor);
  const { html, counts, titles } = await make(editor);
  assert(!html.includes('从未交付的记录'));
  assert(!html.includes(hostile));
  assert(!html.includes('localStorage'));
  assert(!html.includes('indexedDB'));
  assert(html.includes('Content-Security-Policy'));
  const p = await offline(b, html);
  assert.equal(await p.locator('#stage [data-ui-node]').count(), counts[0]);
  assert.deepEqual(await p.locator('#scene option').allTextContents(), titles);
  for (const button of ['right', 'middle']) {
    await p.locator('#stage').click({ button });
    await p.waitForSelector(node('随身背包'), { timeout: 1100 });
    assert.equal(await focus(p), '补氧瓶');
    await p.click('#reset');
  }
  await p.click(node('背包按钮'));
  assert.equal(await focus(p), '补氧瓶');
  for (const k of ['ArrowRight', 'ArrowRight', 'Enter', 'Enter']) await p.keyboard.press(k);
  assert.equal(await focus(p), '取消');
  await p.fill('#reading', '5%');
  await p.click('#change');
  await p.waitForSelector(node('氧气不足'));
  assert.equal(await focus(p), '取消');
  await p.click('#undo');
  await p.waitForSelector(node('氧气不足'), { state: 'detached' });
  await p.selectOption('#event', { label: '缺氧' });
  await p.click('#send');
  await p.waitForSelector(node('氧气不足'));
  assert.equal(await focus(p), '取消');
  const bar = await p.locator(node('快捷道具栏')).boundingBox();
  await p.mouse.click(bar.x + bar.width * 0.1, bar.y + bar.height / 2);
  assert.match(await p.innerText('#status'), /阻断/);
  await p.keyboard.press('Backspace');
  assert.equal(await focus(p), '丢弃');
  await p.click('#undo');
  assert.equal(await focus(p), '取消');
  await p.click('#tick');
  assert.match(await p.innerText('#clock'), /0\.1/);
  await p.click('#play');
  await p.waitForFunction(() => parseFloat(document.querySelector('#clock').textContent) > 0.25);
  await p.click('#play');
  await p.click('#reset');
  await p.waitForSelector(node('随身背包'), { state: 'detached' });
  await p.selectOption('#scene', { index: 1 });
  await p.waitForSelector(node('随身背包'));
  await p.waitForSelector(node('氧气不足'));
  assert.equal(await focus(p), '补氧瓶');
  assert.equal(await p.locator('#stage [data-ui-node]').count(), counts[1]);
  await p.selectOption('#device', { label: '4:3' });
  assert.equal(await p.locator('#stage > svg').getAttribute('viewBox'), '0 0 800 600');
  await p.click('#rotate');
  assert.equal(await p.locator('#stage > svg').getAttribute('viewBox'), '0 0 600 800');
  await p.selectOption('#input', 'keyboard');
  assert(!(await p.locator(node('快捷道具栏')).count()));
  await p.click('[data-panel=review]');
  assert.match(await p.innerText('#info'), /打捞|核对|未验证/);
  await p.click('#theme');
  await p.setViewportSize({ width: 375, height: 720 });
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.click('[data-panel=rules]');
  assert((await p.innerText('#info')).includes('背包'));
  await p.selectOption('#scene', { index: 0 });
  await p.locator(node('背包按钮')).tap();
  assert.equal(await focus(p), '补氧瓶');
  assert.deepEqual(errors, []);
  console.log(
    'PASS self-contained offline walkthrough, scoped content and CSP, prompt, modal focus and blocking, restore, scene, device, input and mobile'
  );
}
module.exports = { make, offline, run };
if (require.main === module)
  (async () => {
    const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
    try {
      await run(b);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
