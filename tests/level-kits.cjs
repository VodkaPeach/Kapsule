const { suite, open, assert, reload } = require('./support/level.cjs');
async function main(b) {
  const { page: p, cmd, sample, state, click, selected, ok, done, drag, point, prop } = await open(b);
  const d = async () => (await state()).levelDesign;
  const shot = async (name) => {
    if (process.env.LD_SHOTS) {
      await p.waitForTimeout(100);
      await p.screenshot({ path: process.env.LD_SHOTS + '/' + name + '.png' });
    }
  };
  await sample();
  const base = await d(),
    cargo = base.objects.find((o) => o.name === '货舱');
  await cmd('tab', 'tree');
  await cmd('locate', cargo.id, '#ld-left');
  await p.locator('#ld-right summary').filter({ hasText: '组合复用' }).click();
  await cmd('saveKit');
  await p.fill('dialog[open] [name=name]', '打捞货舱');
  await p.fill('dialog[open] [name=category]', '打捞');
  await ok();
  const kit = (await d()).kits.at(-1);
  assert.equal(kit.name, '打捞货舱');
  await cmd('fit', '', '#ld-status');
  await shot('kits');
  await cmd('placeKit', kit.id);
  await click([30, 23]);
  const rows = await selected(),
    rock = rows.find((o) => o.capsuleId === base.objects.find((a) => a.x === 31 && a.y === 27).capsuleId);
  assert(rock);
  assert.equal(rows.length, kit.members.length);
  assert.equal(rows.filter((r) => r.kind === 'area').length, 1);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Control+z');
  assert.deepEqual((await d()).objects, base.objects);
  await p.keyboard.press('Control+Shift+z');
  await p.evaluate((id) => editor.locate(id), rock.id);
  await prop('x', 34);
  assert.deepEqual((await d()).objects.slice(0, base.objects.length), base.objects);
  assert.equal((await d()).objects.find((o) => o.id === rock.id).x, 34);
  assert.deepEqual((await d()).kits.at(-1), kit);
  await cmd('tab', 'kits');
  await cmd('personal', kit.id);
  await cmd('kitTab', 'local');
  await p.locator('[data-ld=usePersonal]').first().waitFor();
  const count = (await state()).items.length;
  const [dl] = await Promise.all([p.waitForEvent('download'), cmd('personalFile')]);
  assert(dl.suggestedFilename().endsWith('.level-kit.json'));
  await cmd('usePersonal');
  await shot('kchoices');
  await ok();
  assert.equal((await state()).items.length, count);
  assert.equal((await d()).kits.length, 3);
  await p.keyboard.press('Escape');
  await reload(p);
  assert(await p.isVisible('#level-area'));
  await cmd('tab', 'kits');
  await cmd('kitTab', 'local');
  await p.locator('[data-ld=usePersonal]').first().waitFor();
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), cmd('importKit')]);
  await chooser.setFiles(await dl.path());
  await p.selectOption('dialog[open] [name=policy]', 'layout');
  await ok();
  await p.keyboard.press('Escape');
  assert((await d()).kits.at(-1).members.every((r) => r.kind !== 'instance'));
  console.log('PASS kit capture, independent placement and undo, personal IndexedDB, file and policy preview');
  await cmd('manage');
  await cmd('versions', '', 'dialog[open]');
  await cmd('saveSite');
  await p.fill('dialog[open] [name=name]', '前一版');
  await ok();
  assert.equal((await d()).versions.length, 1);
  await p.keyboard.press('Escape');
  const fish = (await d()).objects.find((r) => r.name === '巡游鱼 01');
  await p.evaluate((id) => editor.locate(id), fish.id);
  await prop('x', 35);
  await cmd('defaults');
  await p.fill('dialog[open] [name=v0]', '9');
  p.once('dialog', (v) => v.accept());
  await ok();
  await cmd('manage');
  await cmd('versions', '', 'dialog[open]');
  const detail = await p.innerText('dialog[open]');
  assert.match(detail, /移动/);
  assert.match(detail, /定义已变化/);
  await shot('versions');
  p.once('dialog', (v) => v.accept());
  await cmd('restoreSite');
  assert.equal((await d()).versions.length, 2);
  assert.equal((await d()).objects.find((o) => o.id === fish.id).x, fish.x);
  assert.equal((await state()).items.find((i) => i.id === fish.capsuleId).attrs[0].value, '9');
  await p.click('#btn-undo');
  assert.equal((await d()).objects.find((o) => o.id === fish.id).x, 35);
  await p.click('#btn-redo');
  await reload(p);
  assert.equal((await d()).versions.length, 2);
  await done();
  console.log(
    'PASS graphical single-level comparison, shared default preserved, recovery snapshot and whole undo'
  );
}
suite(main).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
