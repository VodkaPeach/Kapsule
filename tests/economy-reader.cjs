'use strict';
const { chromium, webkit } = require('playwright'),
  fs = require('node:fs'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url');
const { X, blank, assert } = require('./support/level-model.cjs'),
  E = window.EC;
function sample() {
  const b = blank(),
    s = X.commitData(b, X.preview(b, E.deliverySample()));
  const spec = { ...s.economy.ecBatches[0], runs: 12, rounds: 3 },
    rows = E.experiments(s, spec).rows;
  const archive = {
    meta: { name: '原版经营', engine: 'experiments', state: 'done' },
    payload: { design: s, spec, engine: 'experiments' },
    rows
  };
  const report = E.deliveryReport(s, { name: '沉船打捞平衡报告', samples: '2', detail: true }, [archive]);
  report.tables[0].rows[0].name = '</script><img src=x onerror="window.bad=1">';
  return E.offlineEconomy(report);
}
async function read(p, file, shot = async () => {}) {
  const errors = [],
    requests = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (r) => {
    if (!/^(file|data):/.test(r.url())) requests.push(r.url());
  });
  p.setDefaultTimeout(4000);
  // Playwright WebKit blocks even file: navigation under setOffline. Deny the network before opening it.
  await p.route(/^https?:/, (route) => route.abort('internetdisconnected'));
  await p.goto(pathToFileURL(file).href);
  await p.context().setOffline(true);
  const tab = (key) => p.click('nav [data-view=' + key + ']'),
    text = () => p.innerText('main');
  const verify = async () => {
    await p.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          !window.bad &&
          !document.querySelector('img[src=x]')
      )
    );
  };
  await p.waitForSelector('[data-view=model]');
  assert.match(await text(), /635金币/);
  await verify();
  await shot('model');
  await p.locator('.filters button').last().click();
  assert.match(await text(), /关联操作/);
  await p.selectOption('#model', '5');
  assert.match(await text(), /27金币/);
  await p.selectOption('#model', '6');
  assert.match(await text(), /28金币/);
  await p.locator('figure button').first().click();
  await verify();
  await tab('table');
  assert.match(await text(), /<img src=x/);
  await p.fill('input[type=search]', '45.5');
  assert.equal(await p.locator('#found tbody tr').count(), 1);
  await p.selectOption('#table', '4');
  await p.fill('input[type=search]', '回收率');
  assert.match(await text(), /85%/);
  await verify();
  await tab('plans');
  assert.match(await text(), /28金币\s+24金币\s+-4金币/);
  await p.selectOption('#right', '2');
  assert.match(await text(), /28金币\s+31金币\s+3金币/);
  await verify();
  await shot('plans');
  await tab('curve');
  await p.selectOption('#curve', '1');
  await verify();
  await tab('analysis');
  assert.match(await text(), /累计净收益/);
  await verify();
  await shot('analysis');
  await tab('replay');
  await p.selectOption('#replay', '6');
  await p.getByText('下一步', { exact: true }).click();
  assert.match(await p.innerText('#frame'), /28金币/);
  await p.selectOption('#replay', '0');
  await p.locator('[type=range]').press('End');
  assert.match(await p.innerText('#frame'), /635金币/);
  await verify();
  await shot('replay');
  await p.selectOption('#replay', '7');
  assert.match(await p.locator('#replay option:checked').textContent(), /样本 2/);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
}
module.exports = { read, sample };
if (require.main === module)
  (async () => {
    const dir = fs.mkdtempSync(path.join(process.cwd(), '.reader-test-')),
      file = path.join(dir, '平衡报告.html');
    const b = await (process.env.LD_WEBKIT ? webkit : chromium).launch(
      process.env.LD_WEBKIT ? {} : { channel: 'chrome' }
    );
    try {
      fs.writeFileSync(file, sample());
      for (const [width, height, colorScheme] of [
        [1366, 820, 'light'],
        [390, 844, 'dark']
      ]) {
        const p = await b.newPage({
          offline: !process.env.LD_WEBKIT,
          viewport: { width, height },
          colorScheme,
          hasTouch: width < 500
        });
        await read(
          p,
          file,
          process.env.KAPSULE_READER_SHOTS
            ? (key) =>
                p.screenshot({
                  path: path.join(process.env.KAPSULE_READER_SHOTS, 'reader-' + key + '-' + width + '.png')
                })
            : undefined
        );
        await p.close();
      }
      console.log(
        'PASS independent offline file, figures, stock filters, lookup, plans, replay, malicious markup, wide and mobile'
      );
    } finally {
      await b.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
