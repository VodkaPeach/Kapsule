const { open, errors, saved: waitSaved, ready } = require('./foundation.cjs');
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const input = require('../docs/ai/examples/minimal.cycle.json');
async function run() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await open(browser, undefined, () => {
      let io;
      Object.defineProperty(window, 'WorkspaceIO', {
        get: () => io,
        set: (x) => {
          io = x;
          Object.defineProperty(x, 'init', {
            set(fn) {
              this.start = fn;
            },
            get() {
              return (host) => {
                window.host = host;
                this.start(host);
              };
            }
          });
        }
      });
    });
    const apply = (file = input) =>
      p.evaluate(async (data) => {
        const s = host.state(),
          ctx = WorkspaceIO.preview(s, data, { source: host.source() });
        await host.apply(ctx, s, host.revision());
      }, file);
    const state = () => p.evaluate(() => host.state());
    const original = await state();
    await p.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      window.reset = () => {
        IDBObjectStore.prototype.put = put;
      };
      IDBObjectStore.prototype.put = function () {
        throw new DOMException('容量不足', 'QuotaExceededError');
      };
    });
    await assert.rejects(apply(), /容量不足/);
    assert.deepEqual(await state(), original);
    await assert.rejects(apply(require('../docs/ai/examples/full.level.json')), /容量不足/);
    console.log('PASS failed level import preserves shared capsules, geometry and history');
    assert.deepEqual(await state(), original);
    await p.evaluate(() => reset());
    await apply();
    const saved = await state();
    assert.equal(saved.snapshots.length, 1);
    assert.equal(saved.exchange.records.length, 1);
    await apply();
    assert.deepEqual(await state(), saved);
    await p.click('#btn-undo');
    assert.equal((await state()).cycle.phases.length, 0);
    await p.click('#btn-redo');
    assert.deepEqual((await state()).exchange, saved.exchange);
    await waitSaved(p);
    const other = await p.context().newPage();
    await other.goto(p.url());
    await ready(other);
    const before = await state();
    await other.fill('#board-title-input', '其他窗口');
    await other.press('#board-title-input', 'Tab');
    await waitSaved(other);
    const changed = structuredClone(input);
    changed.phases[0].name = '第二次搜索';
    await assert.rejects(
      p.evaluate(async (data) => {
        const s = host.state(),
          ctx = WorkspaceIO.preview(s, data, { source: host.source() });
        await host.apply(ctx, s, host.revision());
      }, changed),
      /其他窗口/
    );
    assert.deepEqual(await state(), before);
    assert.deepEqual(errors, []);
    console.log('PASS concurrent save blocks stale import without a partial snapshot');
    console.log('PASS failed transaction, retry, replay, undo and redo');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
