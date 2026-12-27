'use strict';
const { assert, suite, ready, saved } = require('./support/level.cjs');
const { serve, edit } = require('./foundation.cjs');

suite(async (browser) => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const p = await context.newPage(),
    errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(6500);
  let target = '',
    attempts = 0;
  try {
    await serve(
      async (url) => {
        await p.goto(url);
        await ready(p);
        const title = '#board-title-input';
        await edit(p, title, '沉船 · 已经保留的快照');
        await saved(p);
        for (const asset of ['assets/level-model.js', 'assets/project-status.js', 'styles.css']) {
          attempts = 0;
          target = asset;
          await p.reload({ waitUntil: 'commit' });
          await ready(p);
          assert(
            attempts === 2 || attempts === 3,
            asset + ' should be fetched again and may be cached on reload'
          );
          assert.equal(await p.inputValue(title), '沉船 · 已经保留的快照');
          assert.equal(await p.evaluate(() => history.state?.kapsuleRetry), undefined);
          assert.deepEqual(errors, []);
        }
        attempts = 0;
        target = 'app.js';
        await p.reload({ waitUntil: 'commit' });
        await p.waitForSelector('#startup-error');
        assert.equal(attempts, 2);
        assert.match(await p.innerText('#startup-error'), /app\.js/);
        assert.equal(await p.evaluate(() => document.querySelector('#app')?.inert), true);
        await p.click('#startup-error button');
        await p.waitForSelector('#startup-error button:enabled');
        assert.equal(attempts, 3);
        target = '';
        await p.click('#startup-error button');
        await ready(p);
        assert.equal(await p.inputValue(title), '沉船 · 已经保留的快照');
        assert.deepEqual(errors, []);
        console.log('PASS 启动时脚本或样式中断只重载一次，连续失败时阻止编辑，可重试并保留工程');
      },
      (asset) => asset === target && (++attempts === 1 || target === 'app.js')
    );
  } finally {
    await context.close();
  }
});
