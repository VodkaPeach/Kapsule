const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { open, errors, reload } = require('./foundation.cjs');
const { action, change, view } = require('./mapping.cjs');
const { plan, field, submit } = require('./touch.cjs');

async function start(page, selector) {
  const box = await page.locator(selector).first().boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  return (dx, dy) => page.mouse.move(x + dx, y + dy, { steps: 5 });
}
const close = (x, y) => assert(Math.abs(x - y) < 1e-5, `${x} vs ${y}`);
const item = async (p) => (await plan(p)).nodes[0];
const opposite = (n, x, y) => {
  const theta = (n.angle * Math.PI) / 180;
  return [
    n.x - (x * n.w * Math.cos(theta) - y * n.h * Math.sin(theta)) / 2,
    n.y - (x * n.w * Math.sin(theta) + y * n.h * Math.cos(theta)) / 2
  ];
};
async function scale(p) {
  await view(p, 'touch');
  await p.selectOption(change('addNode'), '矩形');
  await p.click(action('style'));
  await p.fill(field('angle'), '32');
  await p.fill(field('hitW'), '185');
  await submit(p);
  await p.click(action('hits'));
  await p.click('[data-scale=in]');
  const original = await item(p);
  for (const [x, y] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1]
  ]) {
    await p.keyboard.down('Shift');
    const move = await start(p, '[data-resize="' + x + ',' + y + '"]');
    await move(x * 50, y * 26);
    const feedback = await p.textContent('.touch-feedback');
    assert.match(feedback, /等比例/);
    assert.equal(await p.textContent('.touch-size output'), feedback.split('　')[0]);
    await p.mouse.up();
    await p.keyboard.up('Shift');
    const next = await item(p);
    assert(next.w > original.w);
    close(next.w / next.h, 3);
    assert.equal(next.hitW, 185);
    assert(!next.ratio);
    opposite(original, x, y).forEach((v, i) => close(v, opposite(next, x, y)[i]));
    await p.click('#btn-undo');
    assert.deepEqual(await item(p), original);
  }
  console.log('PASS four rotated corners, fixed opposite point, zoom, hit area and one-step undo');
  const move = await start(p, '[data-resize="1,1"]');
  await move(52, -5);
  const free = await p.textContent('.touch-feedback');
  await p.keyboard.down('Shift');
  assert.match(await p.textContent('.touch-feedback'), /等比例/);
  await p.keyboard.down('Alt');
  assert.match(await p.textContent('.touch-feedback'), /从中心/);
  await p.keyboard.up('Alt');
  await p.keyboard.up('Shift');
  assert.equal(await p.textContent('.touch-feedback'), free);
  await p.keyboard.press('Escape');
  await p.mouse.up();
  assert.equal(await p.locator('.touch-feedback').count(), 0);
  assert.deepEqual(await item(p), original);
  assert(await p.isEnabled('#btn-redo'));
  await p.click('#btn-redo');
  await p.click('#btn-undo');
  await p.keyboard.down('Alt');
  const freeMove = await start(p, '[data-resize="1,1"]');
  await freeMove(32, 2);
  await p.mouse.up();
  await p.keyboard.up('Alt');
  const centered = await item(p);
  assert.notEqual(centered.w / centered.h, 3);
  close(original.x, centered.x);
  close(original.y, centered.y);
  await p.click('#btn-undo');
  console.log(
    'PASS mid-drag Shift and Alt toggles, Escape cancellation preserves redo, centered free resize'
  );
  await p.click(action('ratio'));
  await p.click(action('style'));
  await p.fill(field('h'), '60');
  assert.equal(await p.inputValue(field('w')), '180');
  await p.fill(field('w'), '210');
  assert.equal(await p.inputValue(field('h')), '70');
  await p.fill(field('h'), '55');
  await submit(p);
  const fixed = await item(p);
  assert.equal(fixed.w, 165);
  assert.equal(fixed.h, 55);
  await p.click('[data-value=deviceOverride]');
  const constrained = await start(p, '[data-resize="1,1"]');
  await constrained(3, 42);
  await p.mouse.up();
  const modified = await item(p);
  const local = modified.overrides['975x450'];
  assert(local.h > 55);
  close(local.w / local.h, 3);
  assert.equal(modified.w, fixed.w);
  await p.click('[data-value=deviceOverride]');
  const masked = await start(p, '[data-resize="1,1"]');
  await masked(22, 20);
  await p.mouse.up();
  assert.deepEqual(await item(p), modified);
  await p.click(action('style'));
  assert.equal(await p.inputValue(field('w')), '165');
  await p.click('dialog[open] [data-cancel]');
  await reload(p);
  assert.deepEqual(await item(p), modified);
  console.log('PASS persistent ratio, height and width entry, per-device resize and reopen');
}
async function moveGroup(p) {
  await view(p, 'touch');
  await p.selectOption(change('addNode'), '方形');
  const first = await item(p);
  const move = await start(p, '[data-node]');
  await p.keyboard.down('Shift');
  await move(-105, 32);
  await p.mouse.up();
  await p.keyboard.up('Shift');
  const shifted = await item(p);
  assert(shifted.x < first.x);
  assert.equal(shifted.y, first.y);
  await p.selectOption(change('addNode'), '圆形');
  await p
    .locator('[data-node]')
    .first()
    .click({ modifiers: ['Shift'] });
  assert.equal(await p.locator('[data-frame]').count(), 2);
  const prior = await plan(p);
  await p.keyboard.press('Shift+ArrowDown');
  const nudged = await plan(p);
  assert.deepEqual(
    nudged.nodes.map((n) => n.y),
    prior.nodes.map((n) => n.y + 10)
  );
  await p.click('#btn-undo');
  assert.deepEqual(await plan(p), prior);
  await p.keyboard.press('ArrowLeft');
  assert.equal((await item(p)).x, shifted.x - 1);
  await p.click('#btn-undo');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('[data-resize]').count(), 0);
  await p.click(action('snap'));
  const snap = await start(p, '[data-node]');
  await snap(17, 3);
  assert(await p.locator('.snap-line').count());
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  await p.mouse.up();
  assert.deepEqual(await plan(p), prior);
  await p.fill('#mapping-search', '标签');
  await p.keyboard.press('ArrowDown');
  assert.deepEqual(await plan(p), prior);
  console.log(
    'PASS single-axis move, multi-select, keyboard nudge, snap guides, focus loss and input isolation'
  );
}
async function touchInput(p) {
  await view(p, 'touch');
  await p.selectOption(change('addNode'), '矩形');
  await p.click(action('ratio'));
  const before = await item(p);
  const client = await p.context().newCDPSession(p);
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const touch = (type, touchPoints = []) => client.send('Input.dispatchTouchEvent', { type, touchPoints });
  for (const end of ['touchCancel', 'touchEnd']) {
    const box = await p.locator('[data-resize="1,1"]').boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await touch('touchStart', [{ x, y }]);
    await touch('touchMove', [{ x: x + 48, y: y + 6 }]);
    await p.waitForSelector('.touch-feedback');
    await touch(end);
    await p.waitForSelector('.touch-feedback', { state: 'detached' });
    const after = await item(p);
    if (end === 'touchCancel') assert.deepEqual(after, before);
    else {
      assert(after.w > before.w);
      close(after.w / after.h, 3);
    }
  }
  await p.click('#btn-undo');
  assert.deepEqual(await item(p), before);
  console.log('PASS touch drag, touch cancellation, ratio lock and undo');
}
async function wheel(p) {
  await view(p, 'touch');
  await p.selectOption(change('addNode'), '技能轮盘');
  const move = await start(p, '[data-resize="1,1"]');
  await move(45, 0);
  await p.mouse.up();
  const after = await item(p);
  assert(after.w > after.h);
  const bounds = await p.locator('[data-node] [data-key] path').evaluateAll((paths) => {
    const boxes = paths.map((path) => path.getBBox());
    return ['x', 'y'].map(
      (axis, i) =>
        Math.max(...boxes.map((b) => b[axis] + b[i ? 'height' : 'width'])) -
        Math.min(...boxes.map((b) => b[axis]))
    );
  });
  assert(Math.abs(bounds[0] - after.w) < 0.01 && Math.abs(bounds[1] - after.h) < 0.01);
  await p.click('#btn-undo');
  assert.equal((await item(p)).w, 180);
  console.log('PASS free wheel resize matches the selection bounds and can be undone');
}
async function main() {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    await scale(await open(b));
    await moveGroup(await open(b));
    await touchInput(await open(b));
    await wheel(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
