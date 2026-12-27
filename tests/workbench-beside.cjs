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
  const { p, pane, pair, beside, focus, ld, done } = await splitProject(browser);
  await activate(p, 'level');
  await ld.click([52, 32]);
  const fish = (await ld.selected())[0];
  await ld.cmd('behaviorBeside', fish.id);
  assert.deepEqual(await pair(), ['level', 'behavior']);
  assert.match(await p.innerText('#sb-right'), /巡游鱼 02/);
  await p.click('#ia-back');
  assert.equal(await focus(), 'level');
  assert(await p.isHidden('#ia-split'));
  await activate(p, 'graph');
  await p.click('#ia-project');
  await p.click('[data-tool=capsules]');
  await p.click(`#ia-capsules [data-item="${fish.capsuleId}"] [data-references]`);
  await p
    .locator('[data-references-in=level] .ia-reference-row')
    .filter({ hasText: '巡游鱼 02' })
    .locator('[data-visit-beside]')
    .click();
  assert.equal((await ld.selected())[0].id, fish.id);
  assert.deepEqual(await pair(), ['graph', 'level']);
  await p.click('#ia-back');
  await p.click('#ia-search');
  await p.fill('#ia-query', '巡游鱼 02');
  await p.locator('.ia-hit').filter({ hasText: '巡游鱼 02' }).locator('[data-hit-beside]').first().click();
  assert.equal((await ld.selected())[0].id, fish.id);
  assert.deepEqual(await pair(), ['graph', 'level']);
  await p.click('#ia-back');
  await p.click('#ia-stop-check');
  await p.locator('[data-area=level]').dragTo(p.locator('#graph-area'), { targetPosition: { x: 12, y: 235 } });
  assert.deepEqual(await pair(), ['level', 'graph']);
  await p.click('#ia-close-split');
  await p.locator('[data-area=cycle]').dragTo(p.locator('#level-area'), { targetPosition: { x: 550, y: 8 } });
  assert.deepEqual(await pair(), ['cycle', 'level']);
  assert.equal(await p.getAttribute('#ia-divider', 'aria-orientation'), 'horizontal');
  console.log('PASS 关卡行为、胶囊引用和搜索可在另一侧定位，拖入口到编辑区边缘可左右或上下并排');
  await done();
});
