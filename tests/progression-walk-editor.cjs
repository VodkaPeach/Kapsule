const { open, suite, assert, reload, download } = require('./support/progression.cjs');
async function walk(b, viewport) {
  const touch = viewport.width <= 960;
  const {
    page: p,
    cmd,
    at,
    node,
    form,
    ok,
    cancel,
    close,
    sample,
    state,
    drag,
    point,
    activate
  } = await open(b, { viewport, hasTouch: touch });
  await sample();
  const initial = await state(),
    d = initial.progression;
  const id = (k, name) => d[k].find((r) => r.name === name).id;
  const side = async (k) => {
    if (touch) await cmd(k, undefined, '#pg-status');
  };
  const dismiss = async (k) => {
    if (touch) await cmd('dismiss', undefined, '#pg-' + k);
  };
  const right = () => p.innerText('#pg-right'),
    left = () => p.innerText('#pg-left');
  const launch = async () => {
    await cmd('walk', undefined, '#progression-tools');
    await ok();
  };
  await launch();
  assert.match(await right(), /8 \/ 10 块[\s\S]*还差 2 块/);
  if (touch) await node('获得切割器').tap();
  if (!touch) {
    const orig = await point(node('获得切割器'));
    await drag(orig, [orig[0] - 45, orig[1] + 25]);
    await p.keyboard.press('Delete');
    assert.deepEqual((await state()).progression, d);
  }
  assert(await at('walkTake', undefined, '#pg-right').isDisabled());
  await cmd('walkPatch', undefined, '#pg-right');
  assert.equal(await form().locator('[name=amount]').inputValue(), '2');
  await ok();
  assert.match(await form().innerText(), /手动干预/);
  await ok();
  await side('right');
  await cmd('walkTake', undefined, '#pg-right');
  assert.match(await form().innerText(), /废金属 10 → 0块[\s\S]*自动取得[\s\S]*通行须在关卡中验证/);
  await cancel();
  assert.match(await right(), /10 \/ 10 块/);
  await dismiss('right');
  await cmd('walkMark');
  await ok();
  await p.selectOption('#pg-bottom [data-field=walkMode]', 'effect');
  await side('right');
  await cmd('walkTake', undefined, '#pg-right');
  assert(await form().locator('[type=submit]').isDisabled());
  for (let j = 0; j < 15 && (await form().locator('[type=submit]').isDisabled()); j++) await cmd('after');
  assert.match(await form().innerText(), /自动取得/);
  await ok();
  assert.match(await left(), /切割器/);
  assert.match(await right(), /实付 10/);
  if (!touch) {
    await p.keyboard.press('Control+z');
    assert.match(await right(), /10 \/ 10 块/);
    await p.keyboard.press('Control+Shift+z');
    assert.match(await right(), /实付 10/);
  }
  await cmd('walkMark');
  await cmd('restore', '0');
  assert.match(await right(), /10 \/ 10 块/);
  assert.deepEqual((await state()).progression, d);
  await cmd('walkLaunch');
  await form().locator('[name=source]').selectOption('plan');
  await form().locator('[name=key]').selectOption({ label: '一次下潜与撤离' });
  await ok();
  await cmd('walkPlay');
  await p.locator('.pg-walk-preview[open]').waitFor();
  assert.match(await form().innerText(), /手动干预/);
  await ok();
  assert.match(await p.innerText('#pg-bottom'), /2\/5/);
  await cmd('walkNext');
  await ok();
  await cmd('walkNext');
  await ok();
  await cmd('walkMark');
  await ok();
  await cmd('walkEnd');
  const outcome = form().locator('[name=outcome]');
  for (const [v, total] of [
    ['death', 250],
    ['abandon', 230],
    ['success', 310],
    ['death', 250]
  ]) {
    await outcome.selectOption(v);
    assert.match(await form().innerText(), new RegExp('230 → ' + total));
  }
  await cancel();
  assert.match(await left(), /310 经验/);
  await cmd('walkEnd');
  await form().locator('[name=outcome]').selectOption('death');
  await ok();
  assert.match(await left(), /250 经验/);
  assert.match(await left(), /6块/);
  assert.match(await p.innerText('#pg-bottom'), /5\/5/);
  await cmd('walkMark');
  await cmd('restore', '0');
  assert.match(await left(), /310 经验/);
  await cmd('walkEnd');
  await ok();
  assert.match(await left(), /14块/);
  await cmd('walkSave');
  await form().locator('[name=name]').fill('撤离记录');
  await ok();
  const saved = await state();
  assert.equal(saved.progression.growthRuns.length, 1);
  assert.deepEqual({ ...saved.progression, growthRuns: [] }, d);
  assert.deepEqual(saved.items, initial.items);
  await cmd('walkLeave');
  assert.equal(await p.locator('#pg-bottom:visible').count(), 0);
  if (!touch) {
    await p.click('#btn-undo');
    assert.equal((await state()).progression.growthRuns.length, 0);
    await p.click('#btn-redo');
    assert.equal((await state()).progression.growthRuns.length, 1);
    const file = await download(p);
    assert.equal(file.progression.growthRuns[0].name, '撤离记录');
    await reload(p);
    await activate();
  }
  await cmd('walk');
  await form().locator('[name=source]').selectOption('record');
  await ok();
  assert.match(await left(), /310 经验/);
  assert.match(await left(), /14块/);
  await cmd('walkStart');
  await ok();
  assert.match(await left(), /第 2 局/);
  await cmd('walkHistory', undefined, '#pg-bottom');
  assert.match(await p.innerText('dialog[open]'), /开始新局/);
  await cmd('close', undefined, 'dialog[open]');
  await close();
  console.log(
    'PASS ' +
      viewport.width +
      ' walkthrough, read-only canvas, payment frames, marks, playback, alternate outcomes and continue recorded state'
  );
}
suite(async (b) => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 320, height: 640 }
  ])
    await walk(b, viewport);
});
