const { open, download, errors, reload } = require('./foundation.cjs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs/promises');
const example = (w, k = 'minimal') =>
  structuredClone(require('../docs/ai/examples/' + k + '.' + w + '.json'));
const btn = (k) => '#exchange [data-io="' + k + '"]';
async function begin(p, source) {
  await p.click('#btn-io-menu');
  await p.click('[data-action=workspace-import]');
  await p.fill('#io-input', typeof source === 'string' ? source : JSON.stringify(source));
  await p.click(btn('check'));
}
async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await open(browser);
    await p.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text) => {
            window.copied = text;
          }
        }
      })
    );
    await begin(p, '{\n  "x": 2,\n}');
    assert.match(await p.textContent('#exchange [role=alert]'), /第 3 行/);
    await p.click(btn('report'));
    assert.match(await p.evaluate(() => window.copied), /第 3 行/);
    const block = (w) => '\n```json\n' + JSON.stringify(example(w)) + '\n```\n';
    await p.fill('#io-input', block('cycle') + block('graph'));
    await p.click(btn('check'));
    assert.equal(await p.locator('#io-blocks option').count(), 3);
    await p.setInputFiles('#exchange input[type=file]', {
      name: 'changed.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"version":5}')
    });
    await p.waitForSelector('#io-size:text("changed.json")');
    await p.click(btn('check'));
    assert.match(await p.textContent('#exchange [role=alert]'), /工程/);
    await p.click(btn('close'));
    console.log('PASS file input, paste, syntax location, fenced blocks and wrong format');
    const apply = async (page) => {
      if (!(await page.isVisible(btn('apply')))) throw Error(await page.innerText('#exchange'));
      await page.click(btn('apply'));
      await page.waitForSelector('#exchange', { state: 'hidden' });
    };
    for (const w of ['graph', 'cycle', 'mapping']) {
      await begin(p, block(w));
      await apply(p);
      assert(await p.isVisible('#' + w + '-area'));
      await p.click('#btn-workspace');
      const raw = await p.inputValue('#exchange textarea');
      assert.equal(JSON.parse(raw).workspace, w);
      await p.click(btn('copy'));
      assert.equal(await p.evaluate(() => window.copied), raw);
      const dl = p.waitForEvent('download');
      await p.click(btn('download'));
      const f = await dl;
      assert(f.suggestedFilename().endsWith('.' + w + '.json'));
      assert.equal(await fs.readFile(await f.path(), 'utf8'), raw);
      await p.click(btn('close'));
      await begin(p, raw);
      assert.match(await p.innerText('#exchange'), /内容已是最新/);
      await p.click(btn('done'));
    }
    await reload(p);
    const data = await download(p);
    assert.equal(data.exchange.records.length, 3);
    assert.equal(data.snapshots.length, 3);
    await p.click('#btn-workspace');
    await p.click(btn('ai'));
    for (const w of ['mapping', 'graph', 'cycle']) {
      await p.selectOption('#exchange [name=workspace]', w);
      const prompt = await p.inputValue('#exchange textarea');
      assert.deepEqual(JSON.parse(prompt.split('最小示例（标识仅作示范）')[1].trim()), example(w));
      assert(!prompt.includes(data.items[0].id));
    }
    await p.check('#exchange [name=context]');
    const context = await p.inputValue('#exchange textarea');
    assert(context.includes(data.exchange.source));
    assert(!/snapshots|notes|data:image/.test(context));
    await p.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    );
    await p.click(btn('prompt'));
    assert.match(await p.textContent('#exchange [role=alert]'), /手动复制/);
    assert.equal(
      await p.locator('#exchange textarea').evaluate((el) => el.selectionEnd - el.selectionStart),
      context.length
    );
    await p.click(btn('history'));
    await p.click(btn('restore-0'));
    await p.click('dialog[open] [value=restore]');
    await p.waitForSelector('dialog[open]', { state: 'hidden' });
    assert.equal((await download(p)).exchange.records.length, 2);
    const corrupt = example('mapping', 'full');
    corrupt.media = [{ id: 'bad', data: 'data:image/png;base64,AAAA' }];
    corrupt.plans[0].nodes[0].icon = 'bad';
    await begin(p, corrupt);
    await p.waitForSelector('#exchange [role=alert] span:text("图片素材损坏")');
    assert(await p.isDisabled(btn('apply')));
    await p.click(btn('edit'));
    assert.equal(JSON.parse(await p.inputValue('#io-input')).media[0].id, 'bad');
    await p.click(btn('close'));
    assert.equal((await download(p)).exchange.records.length, 2);
    const del = { ...example('graph', 'delta'), items: [], delete: { items: ['air'] } };
    await begin(p, del);
    assert(await p.isDisabled(btn('apply')));
    await p.check('[name=confirmDelete]');
    assert(await p.isDisabled(btn('apply')));
    await p.check('[name=confirmItems]');
    await apply(p);
    assert.equal((await download(p)).items.length, 0);
    await p.click('#btn-undo');
    assert.equal((await download(p)).items.length, 1);
    await begin(p, example('cycle'));
    await p.selectOption('#exchange [name=mode]', 'new');
    await apply(p);
    assert.equal((await download(p)).items.length, 0);
    const temp = await open(browser, undefined, () =>
      Object.defineProperty(window, 'indexedDB', { value: null })
    );
    await begin(temp, example('graph'));
    assert(await temp.isDisabled(btn('apply')));
    await temp.check('#exchange [name=temporary]');
    await apply(temp);
    assert.match(await temp.textContent('#save-indicator'), /临时/);
    assert.deepEqual(errors, []);
    console.log('PASS three workspace imports, exports, file naming, replay, reopen and snapshot restore');
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
