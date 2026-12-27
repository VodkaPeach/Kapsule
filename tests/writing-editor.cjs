'use strict';
const {
  browserTest,
  assert,
  activate,
  action,
  book,
  confirm,
  download,
  field,
  form,
  fromJson,
  official,
  pop,
  reload,
  sel,
  snapshot,
  upload,
  view
} = require('./support/writing-browser.cjs');
browserTest(async (p) => {
  const click = (key, id, scope) => action(p, key, id, scope);
  const fill = (key, v) => field(p, key).fill(v);
  const save = () => form(p, 'submit');
  const displayed = async () => p.innerText('#writing-stage');
  assert.match(await displayed(), /第一条/);
  await snapshot(p, 'empty');
  await click('new-usage');
  await fill('name', '探索 HUD');
  await fill('condition', '氧气低于 15%');
  await save();
  assert.match(await displayed(), /待撰写/);
  await click('fill');
  await fill('text', '氧气不足，请尽快返回。');
  await fill('title', '低氧告警');
  await p.locator(pop + 'details summary').click();
  await fill('folder', '系统提示/生存/氧气');
  await fill('context', '附近没有补给站');
  await fill('limit', '14');
  await form(p, 'cancel');
  await reload(p);
  await p.click('#ia-drafts');
  await p.click('[data-draft=resume]');
  assert.equal(await field(p, 'text').inputValue(), '氧气不足，请尽快返回。');
  await snapshot(p, 'draft');
  await save();
  const initial = await book(p),
    e = initial.entries[0],
    v1 = initial.revisions[0],
    u = initial.usages[0];
  assert.equal(initial.folders.length, 3);
  assert.equal(u.entryId, e.id);
  assert.equal(v1.state, 'draft');
  await click('review', v1.id, '#writing-stage ');
  await click('approve');
  await field(p, 'by').fill('沈清');
  await field(p, 'by').press('Enter');
  assert.equal((await book(p)).decisions.length, 0);
  await save();
  assert.equal((await official(p, e.id)).text, v1.text);
  await view(p, 'usage');
  assert.match(await displayed(), /使用位置待确认/);
  await click('confirm');
  await confirm(p);
  assert.deepEqual(await p.evaluate(() => GW.gaps(K.projectView.get())), []);
  await view(p, 'library');
  await p.locator('.gw-table td[data-col=text]').dblclick();
  const editor = p.locator('.gw-table textarea');
  await editor.fill('先别保存');
  await editor.dispatchEvent('compositionstart');
  await editor.press('Enter');
  assert.equal((await book(p)).revisions.length, 1);
  await editor.dispatchEvent('compositionend');
  await editor.press('Escape');
  assert.equal((await book(p)).revisions.length, 1);
  await click('favorite');
  await p.click('#btn-undo');
  assert.equal((await book(p)).entries[0].favorite, false);
  assert.equal((await book(p)).decisions.length, 2);
  await p.click('#btn-redo');
  assert.equal((await book(p)).entries[0].favorite, true);
  const response = {
    type: 'kapsule-workspace',
    workspace: 'writing',
    version: 1,
    name: '设备改稿',
    source: 'offline',
    texts: [
      {
        id: 'v2',
        entryId: e.id,
        text: '氧气已耗尽！请立即寻找附近的补给站！',
        source: 'rewrite',
        baseId: v1.id,
        approved: true
      }
    ]
  };
  await fromJson(p, response, false);
  await snapshot(p, 'incoming');
  await p.click('#exchange [data-io=apply]');
  await p.locator('#exchange').waitFor({ state: 'hidden' });
  assert.equal((await official(p, e.id)).id, v1.id);
  await snapshot(p, 'compare');
  await click('approve');
  await save();
  assert(await field(p, 'note').evaluate((el) => el.validity.valueMissing));
  assert.equal((await book(p)).decisions.length, 2);
  await form(p, 'cancel');
  await click('return');
  await fill('note', '附近没有补给站，请指示撤离');
  await save();
  assert.equal((await book(p)).decisions.at(-1).action, 'return');
  await view(p, 'library');
  await click('todo', 'returned');
  await click('edit-approve');
  await fill('text', '氧气不足，请立即撤离。');
  await save();
  await field(p, 'positions').check();
  await confirm(p);
  const approved = await official(p, e.id);
  assert.equal(approved.number, 3);
  const backup = await download(p);
  assert.equal(backup.writing.decisions.length, 4);
  await view(p, 'library');
  await click('detail', 'history');
  await click('withdraw', approved.id);
  await fill('note', '路线变化');
  await save();
  assert.equal(await official(p, e.id), undefined);
  await click('restore', v1.id);
  await confirm(p);
  assert.equal((await official(p, e.id)).id, v1.id);
  await reload(p);
  await activate(p, 'writing');
  assert.equal((await book(p)).decisions.length, 6);
  await upload(p, backup);
  await form(p, 'read');
  assert.equal(await p.locator('.gw-dialog[open]').count(), 2);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  assert.equal((await book(p)).decisions.length, 6);
  await upload(p, backup);
  await form(p, 'trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  assert.equal((await official(p, e.id)).id, approved.id);
  assert.equal((await book(p)).decisions.length, 4);
  await view(p, 'library');
  await snapshot(p, 'library');
  for (const [width, height] of [
    [1024, 768],
    [820, 1024],
    [390, 844],
    [320, 568]
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
    });
    await snapshot(p, 'library-' + width);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.match(await p.innerText('#writing-foot'), /轻触/);
  await click('review', 'v2', '#writing-stage ');
  await snapshot(p, 'review-mobile');
  console.log('PASS registration, drafts, IME guard, versioned approval, restore, signed review, widths');
});
