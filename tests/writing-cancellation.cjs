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
      delete document.documentElement.dataset.cancelled;
      const observer = new MutationObserver(() => {
        const modal = document.querySelector('.gw-dialog[open][aria-label="' + label + '"]');
        const progress = modal?.querySelector('progress');
        if (!progress?.value || progress.value >= progress.max) return;
        observer.disconnect();
        document.documentElement.dataset.maxItems = String(progress.max);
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
  const notes = {
    ...sample(0),
    feedback: Array.from({ length: 4800 }, (_, i) => ({
      id: 'note-' + i,
      entryId: original.entries[i % original.entries.length].id,
      message: '请检查气闸编号 ' + i
    }))
  };
  await cancel('核对文案改动', () => fromJson(p, notes, false));
  assert.equal(await p.locator('html').getAttribute('data-max-items'), String(notes.feedback.length));
  await p.locator('#io-input').waitFor();
  assert.deepEqual(await book(p), original);
  await p.keyboard.press('Escape');
  await fromJson(p, notes, false);
  await p.waitForSelector('#exchange [data-io=apply]:enabled');
  assert.match(await p.innerText('#exchange'), /审校建议 · 提示 0 · V1/);
  assert.equal(await p.locator('#exchange .gw-change').count(), 40);
  assert.equal(await p.locator('#exchange .gw-change').first().locator('pre:empty').count(), 0);
  await snapshot(p, 'feedback-preview');
  await p.click('#exchange [data-io=close]');
  const deletions = { ...sample(0), delete: { entries: original.entries.map((e) => e.id) } };
  await cancel('核对文案改动', () => fromJson(p, deletions, false));
  await p.locator('#io-input').waitFor();
  assert.deepEqual(await book(p), original);
  await p.keyboard.press('Escape');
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
    'PASS interrupt text, feedback and deletion previews, find, staged revision batch and editorial checks without touching saved writing'
  );
});
