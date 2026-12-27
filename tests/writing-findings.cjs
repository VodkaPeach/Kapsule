'use strict';
const {
  browserTest,
  assert,
  action,
  form,
  field,
  book,
  snapshot,
  view
} = require('./support/writing-browser.cjs');
const { report } = require('./writing-delivery.cjs');
browserTest(async (p) => {
  p.setDefaultTimeout(4200);
  const click = (k, id) => action(p, k, id);
  const sign = async () => {
    await field(p, 'by').fill('周子谦');
    await form(p, 'submit');
  };
  await view(p, 'delivery');
  await click('plan');
  for (const [k, v] of Object.entries({ project: 'ship', scope: 'dive', revision: 'r1', build: 'pc' }))
    await field(p, k).fill(v);
  await form(p, 'submit');
  await click('task-scan');
  await form(p, 'submit');
  const task = JSON.parse(await field(p, 'packet').inputValue());
  assert.ok(task.paths.includes('Assets/Scripts'));
  const result = p.waitForEvent('download');
  await form(p, 'submit');
  await result;
  const h = report().findings[1];
  const incoming = { ...task.reply, findings: [h] };
  const input = (raw) =>
    field(p, 'report').setInputFiles({
      name: '回收.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(raw))
    });
  await click('ai-history');
  await form(p, 'reply', task.taskId);
  await input({ ...incoming, findings: [{ ...h, path: 'Assets/Other/Secret.cs' }] });
  await p.locator('.gw-dialog .gw-error:visible').waitFor();
  assert.match(await p.innerText('.gw-dialog[open]'), /超出只读/);
  await input(incoming);
  await p.locator('.gw-dialog [data-scan-ready]').waitFor();
  await sign();
  const w = await book(p);
  assert.equal(w.scans[0].trusted, false);
  assert.equal(w.revisions.length, 0);
  await p.click('#ia-project');
  await p.click('[data-tool=tasks]');
  await p.click('[data-task="writing-' + task.taskId + '"]');
  await p.waitForSelector('#ia-task-detail [data-task-locate]');
  assert.match(await p.innerText('#ia-task-detail'), /待核实/);
  await p.click('[data-task-locate]');
  assert.equal(JSON.parse(await field(p, 'details').inputValue()).id, incoming.id);
  await p.keyboard.press('Escape');
  await click('delivery-tab', 'findings');
  await click('manual-scan');
  await field(p, 'path').fill('Assets/UI/panel.png');
  await field(p, 'text').fill('测试日志');
  await field(p, 'kind').selectOption('unknown');
  await field(p, 'evidence').fill('仅用于开发者面板');
  await sign();
  await p.check('[name=scan-chosen][value="1"]');
  await click('batch-scan');
  await field(p, 'action').selectOption('internal');
  await field(p, 'note').fill('开发环境专用，无玩家入口');
  await field(p, 'rule').check();
  await sign();
  assert.equal((await book(p)).resolutions.at(-1).action, 'internal');
  await p.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
    document.querySelector('.topbar .brand')?.style.setProperty('visibility', 'hidden');
  });
  await snapshot(p, 'manual');
  await click('delivery-tab', 'coverage');
  await click('proof-source', 'image');
  await field(p, 'note').fill('人工核对图集未含其他玩家正文。');
  await field(p, 'passed').selectOption('pass');
  await sign();
  assert.equal((await book(p)).proofs.length, 1);
  await click('delivery-tab', 'export');
  assert.equal(await p.locator('[data-gw=pack][data-key=release]').isDisabled(), true);
  console.log(
    'PASS actual local scan task, scope denial and retry, manual unresolved source, signed evidence, dark'
  );
});
