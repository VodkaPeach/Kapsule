'use strict';
const { splitProject, suite, assert, activate, edit } = require('./support/split.cjs');
suite(async (browser) => {
  const { p, beside, pane, state, focus, done } = await splitProject(browser, {
    viewport: { width: 2290, height: 930 },
    hasTouch: true
  });
  const fish = (await state()).levelDesign.objects.find((o) => o.name === '巡游鱼 02');
  await activate(p, 'graph');
  await beside('level');
  await p.click(`.pool-capsule[data-item-id="${fish.capsuleId}"]`);
  const original = await p.inputValue('#cap-title');
  await edit(p, '#cap-title', '后舱巡游鱼');
  await p.click('#ia-follow');
  await p.locator('#ia-follow-choose').waitFor();
  const check = async () => {
    const dims = await p.evaluate(() => {
      const bar = document.querySelector('#ia-splitbar');
      const txt = document.querySelector('#ia-undo-label');
      const row = document.querySelector('#ia-split>.ia-pane:not([hidden]) .ia-pane-title');
      return [
        bar.scrollWidth - bar.clientWidth,
        row.scrollWidth - row.clientWidth,
        txt.scrollWidth - txt.clientWidth,
        txt.clientHeight,
        parseFloat(getComputedStyle(txt).fontSize)
      ];
    });
    assert(
      dims.every((n, i) => (i < 3 ? n <= 1 : n >= 11)),
      JSON.stringify(dims)
    );
    assert.match(await p.innerText('#ia-undo-label'), /关系画布.*胶囊名称/);
  };
  for (const width of [820, 390, 320]) {
    await p.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await p.locator('#ia-flip').waitFor();
    await check();
  }
  await p.tap('#ia-follow-choose');
  await p.selectOption('dialog[open] select[name=index]', { index: 1 });
  await p.tap('dialog[open] [value=ok]');
  await p.waitForFunction(() => !document.querySelector('dialog[open]'));
  assert.equal(await focus(), 'graph');
  await p.tap('#ia-flip');
  assert.equal(await focus(), 'level');
  await pane('level').locator('[data-panel=lock]').tap();
  await check();
  await p.tap('#btn-undo');
  assert.equal((await state()).items.find((o) => o.id === fish.capsuleId).title, original);
  await done();
  console.log('PASS 320、390 与 820 触控并排工具可读可点，联动、多处引用、只读和撤销不挤出屏幕');
});
