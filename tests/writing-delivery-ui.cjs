'use strict';
const {
  browserTest,
  assert,
  action,
  form,
  field,
  upload,
  book,
  snapshot,
  reload,
  activate,
  view
} = require('./support/writing-browser.cjs');
const fs = require('node:fs/promises');
const { approved, report, opt, by, change } = require('./writing-delivery.cjs');
const G = window.GW;
browserTest(async (p) => {
  p.setDefaultTimeout(6000);
  const click = (k, id) => action(p, k, id);
  const load = async (doc) => {
    await click('scan-file');
    await field(p, 'report').setInputFiles({
      name: 'scan.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(doc))
    });
    await p.locator('.gw-dialog [data-scan-ready]').waitFor();
    await field(p, 'by').fill(by);
    await form(p, 'submit');
    await p.locator('.gw-dialog[open]').waitFor({ state: 'hidden' });
  };
  const send = async (kind) => {
    await click('pack', kind);
    await field(p, 'by').fill(by);
    const waiting = p.waitForEvent('download');
    await form(p, 'submit');
    return JSON.parse(await fs.readFile(await (await waiting).path(), 'utf8'));
  };
  const proj = change(approved(), (t) => G.savePlan(t, opt));
  await upload(p, proj);
  await form(p, 'trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  await view(p, 'delivery');
  await load(report());
  const start = await book(p);
  assert.equal(start.revisions.length, 3);
  await snapshot(p, 'issues');
  await click('delivery-tab', 'export');
  assert.equal(await p.locator('[data-gw=pack][data-key=release]').isDisabled(), true);
  const fix = await send('correction');
  assert.equal(fix.rows[0].text, '氧气不足，请立即撤离。');
  await click('delivery-tab', 'findings');
  await click('handle-scan', '1');
  await field(p, 'action').selectOption('create');
  await field(p, 'name').fill('背包已满');
  await field(p, 'by').fill(by);
  await form(p, 'submit');
  const adopted = await book(p);
  assert.equal(adopted.revisions.length, 4);
  assert.equal(adopted.decisions.length, 2);
  await click('check-copy', adopted.revisions.at(-1).id);
  await click('approve', adopted.revisions.at(-1).id);
  await field(p, 'by').fill(by);
  await field(p, 'positions').check();
  await form(p, 'submit');
  await view(p, 'delivery');
  await load(report('fixed', '氧气不足，请立即撤离。'));
  await click('delivery-tab', 'coverage');
  await snapshot(p, 'coverage');
  await click('delivery-tab', 'export');
  assert.equal(await p.locator('[data-gw=pack][data-key=release]').isEnabled(), true);
  await snapshot(p, 'ready');
  const pack = await send('release');
  assert.equal(pack.rows.length, 2);
  assert.doesNotMatch(JSON.stringify(pack), /补给站/);
  await reload(p);
  await activate(p, 'writing');
  await click('delivery-tab', 'history');
  assert.equal((await book(p)).deliveries.length, 2);
  assert.match(await p.innerText('#writing-stage'), /正式文案包/);
  await p.setViewportSize({ width: 375, height: 812 });
  await snapshot(p, 'history');
  await click('delivery-tab', 'findings');
  await snapshot(p, 'mobile');
  assert.ok(await p.locator('#writing-stage').evaluate((el) => el.scrollWidth <= el.clientWidth + 2));
  console.log(
    'PASS register report, no autoapproval, correction, adopted entry, signed review, rescan, release, history'
  );
});
