'use strict';
const {
  browserTest,
  assert,
  action,
  form,
  field,
  fromJson,
  book,
  snapshot,
  view
} = require('./support/writing-browser.cjs');
const { sample } = require('./writing-batch.cjs');
browserTest(async (p) => {
  p.setDefaultTimeout(5500);
  const cancel = async (title, trigger) => {
    // Cancel after the first real chunk. A cross-process round trip can exceed the entire run on fast devices.
    await p.evaluate((label) => {
      const observer = new MutationObserver(() => {
        const modal = document.querySelector('.gw-dialog[open][aria-label="' + label + '"]');
        const progress = modal?.querySelector('progress');
        if (!progress?.value || progress.value >= progress.max) return;
        observer.disconnect();
        modal.querySelector('footer [data-gw=cancel]').click();
        document.documentElement.dataset.cancelled = label;
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['value']
      });
    }, title);
    await trigger();
    await p.waitForFunction((label) => document.documentElement.dataset.cancelled === label, title);
    await p.locator('.gw-dialog[aria-label="' + title + '"]').waitFor({ state: 'detached' });
  };
  const before = await book(p);
  await cancel('核对文案改动', () => fromJson(p, sample(4800), false));
  await p.locator('#io-input').waitFor();
  assert.deepEqual(await book(p), before);
  await p.keyboard.press('Escape');
  await fromJson(p, sample(2000));
  const original = await book(p);
  assert.equal(original.revisions.length, 2000);
  assert(!original.decisions.length);
  await view(p, 'library');
  await action(p, 'table-tools');
  await form(p, 'replace');
  await field(p, 'from').fill('氧气');
  await field(p, 'to').fill('供氧');
  await cancel('查找正文', () => form(p, 'submit'));
  assert.deepEqual(await book(p), original);
  await form(p, 'submit');
  await p.locator('.gw-dialog[open] [data-differences]').waitFor();
  await cancel('查找替换', () => form(p, 'submit'));
  assert.deepEqual(await book(p), original);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await view(p, 'standards');
  await action(p, 'rule-tab', 'inspection');
  await cancel('本机文案审校', () => action(p, 'run-inspection'));
  assert.deepEqual(await book(p), original);
  console.log(
    'PASS interrupt file comparison, find, staged revision batch and editorial checks without touching saved writing'
  );
});
