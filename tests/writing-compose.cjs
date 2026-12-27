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
  reload,
  activate,
  view
} = require('./support/writing-browser.cjs');
const { sample } = require('./writing-batch.cjs');
browserTest(async (p) => {
  p.setDefaultTimeout(4500);
  const click = (key, id) => action(p, key, id);
  const rows = p.locator('#writing-stage [name=writing]');
  await fromJson(p, sample(3));
  await view(p, 'library');
  await p.check('[name=select-page]');
  await view(p, 'write');
  await click('new-chapter');
  await field(p, 'name').fill('水下无线电');
  await field(p, 'mode').selectOption('dialogue');
  await form(p, 'submit');
  assert.equal(await rows.count(), 3);
  const before = await book(p),
    ids = before.manuscripts[0].parts.map((v) => v.entryId);
  const item = rows.nth(2);
  await p.locator('#writing-stage [name=speaker]').nth(2).fill('接线员');
  await p.locator('#writing-stage [name=direction]').nth(2).fill('压低声音');
  const text = '立即上浮！氧气告急。';
  await item.fill(text);
  await item.press('ArrowLeft');
  await snapshot(p, 'dialogue');
  await reload(p);
  await activate(p, 'writing');
  assert.equal(await item.inputValue(), text);
  assert.equal((await book(p)).revisions.length, 3);
  await click('save-text');
  const w = await book(p);
  assert.deepEqual(w.revisions.slice(0, 3), before.revisions);
  assert.equal(w.revisions.length, 4);
  assert.equal(w.revisions[3].entryId, ids[2]);
  assert.equal(w.entries.find((e) => e.id === ids[2]).speaker, '接线员');
  assert.equal(w.manuscripts[0].parts[2].direction, '压低声音');
  await item.press('Control+Enter');
  assert.equal(await rows.count(), 4);
  await rows.last().fill('收到，正在上浮。');
  await click('save-text');
  assert.equal((await book(p)).revisions.length, 5);
  await click('send-page');
  assert.equal((await book(p)).decisions.at(-1)?.action, 'submit');
  await view(p, 'write');
  await item.focus();
  await item.evaluate((el) => {
    el.setSelectionRange(5, 5);
    el.dispatchEvent(new Event('select'));
  });
  await click('split', ids[2]);
  await form(p, 'submit');
  assert.equal(await rows.count(), 5);
  await click('join', ids[2]);
  await form(p, 'submit');
  assert.equal(await rows.count(), 4);
  assert.equal(await item.inputValue(), text);
  await click('move-up', ids[2]);
  assert.equal(await rows.nth(1).inputValue(), text);
  await click('reading');
  assert.equal(await rows.count(), 0);
  assert.doesNotMatch(await p.innerText('#writing-stage'), /压低声音/);
  await click('reading');
  await view(p, 'library');
  await click('table-tools');
  await form(p, 'replace');
  await field(p, 'from').fill('氧气');
  await field(p, 'to').fill('供氧');
  await form(p, 'submit');
  await p.locator('.gw-dialog[open] [data-differences]').waitFor();
  await snapshot(p, 'replace');
  const old = await book(p);
  await form(p, 'submit');
  const after = await book(p);
  assert.ok(after.revisions.length > old.revisions.length);
  assert.equal(after.decisions.length, old.decisions.length);
  await p.click('#btn-undo');
  assert.deepEqual(await book(p), old);
  await p.click('#btn-redo');
  assert.deepEqual(await book(p), after);
  await click('table-tools');
  await form(p, 'paste');
  await field(p, 'raw').fill('船长日志\t"昨夜有雾。\n船员失踪。"\t日志');
  await field(p, 'mode').selectOption('sheet');
  await form(p, 'submit');
  await p.locator('.gw-dialog[open] [data-differences]').waitFor();
  await form(p, 'submit');
  const last = (await book(p)).revisions.at(-1);
  assert.equal(last.text, '昨夜有雾。\n船员失踪。');
  await view(p, 'write');
  await click('reading-style');
  await field(p, 'font').fill('20');
  await field(p, 'theme').selectOption('dark');
  await form(p, 'submit');
  await snapshot(p, 'journal');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForFunction(() => {
    const el = document.querySelector('#writing-stage [name=writing]');
    return el && innerWidth === 390 && getComputedStyle(el).fontSize === '20px';
  });
  await snapshot(p, 'phone');
  assert.equal(await rows.first().inputValue(), last.text);
  // Navigation may replace this node during a responsive reflow. Read the connected editor in one frame.
  await p.waitForFunction((text) => {
    const field = document.querySelector('#writing-stage [name=writing]');
    return field?.isConnected && field.value === text && getComputedStyle(field).fontSize === '20px';
  }, last.text);
  await click('aside', 'left');
  await click('manuscript', before.manuscripts[0].id);
  await snapshot(p, 'phone-dialogue');
  console.log(
    'PASS radio script, individual edits, draft resume, split, join, replace, undo/redo, journal and phone'
  );
});
