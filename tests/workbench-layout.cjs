'use strict';
const {
  splitProject,
  suite,
  assert,
  activate,
  reload,
  saved,
  download,
  edit,
  ready
} = require('./support/split.cjs');
suite(async (browser) => {
  const { p, focus, pane, pair, beside, ld, done } = await splitProject(browser, { hasTouch: true });
  await activate(p, 'level');
  await ld.click([52, 32]);
  const original = await download(p);
  const sel = (await ld.selected())[0].id;
  await beside('behavior');
  const divider = p.locator('#ia-divider');
  const first = pane('level'),
    second = pane('behavior');
  const value = async () => Number(await divider.getAttribute('aria-valuenow'));
  await divider.press('ArrowRight');
  assert.equal(await value(), 53);
  const h = await divider.boundingBox();
  await p.mouse.move(h.x + h.width / 2, h.y + 35);
  await p.mouse.down();
  await p.mouse.move(855, h.y + 35, { steps: 5 });
  await p.mouse.up();
  assert(Math.abs((await value()) - 59) <= 1);
  await p.tap('#ia-orient');
  assert.equal(await divider.getAttribute('aria-orientation'), 'horizontal');
  assert((await first.boundingBox()).y < (await second.boundingBox()).y);
  await p.tap('#ia-swap');
  assert.deepEqual(await pair(), ['behavior', 'level']);
  await p.tap('#ia-layout');
  await p.fill('#ia-layout-name', '敌人设计');
  await p.click('#ia-save-layout');
  await p.click('#ia-layout-close');
  await p.tap('#ia-max');
  assert((await first.isHidden()) && (await second.isVisible()));
  await p.tap('#ia-flip');
  assert.equal(await focus(), 'level');
  await p.tap('#ia-max');
  assert((await first.isVisible()) && (await second.isVisible()));
  await p.setViewportSize({ width: 390, height: 844 });
  await second.waitFor({ state: 'hidden' });
  assert((await first.isVisible()) && (await second.isHidden()));
  await p.tap('#ia-flip');
  assert.equal(await focus(), 'behavior');
  await p.tap('#ia-flip');
  assert.equal((await ld.selected())[0].id, sel);
  await reload(p);
  assert.deepEqual(await pair(), ['behavior', 'level']);
  assert.equal(await focus(), 'level');
  assert.equal((await ld.selected())[0].id, sel);
  await p.setViewportSize({ width: 1330, height: 800 });
  await divider.waitFor();
  assert.equal(await divider.getAttribute('aria-orientation'), 'horizontal');
  await p.click('#ia-close-split');
  await activate(p, 'graph');
  await p.click('#ia-search');
  await p.click('#ia-layouts');
  await p.locator('#ia-saved-layouts button').filter({ hasText: '敌人设计' }).click();
  assert.deepEqual(await pair(), ['behavior', 'level']);
  assert.equal(await divider.getAttribute('aria-orientation'), 'horizontal');
  assert(Math.abs((await value()) - 59) <= 1);
  assert.deepEqual(await download(p), original);
  await p.click('#ia-layout');
  p.once('dialog', (d) => d.accept());
  await p.locator('[data-remove-layout]').click();
  assert.equal(await p.locator('[data-remove-layout]').count(), 0);
  await p.click('#ia-layout-close');
  console.log('PASS 分隔线键盘和拖动、方向交换、最大化、触屏互换、重开恢复、常用布局存删与工程隔离');
  await done();
});
