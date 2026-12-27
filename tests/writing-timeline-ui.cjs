'use strict';
const {
  browserTest,
  assert,
  activate,
  action,
  form,
  field,
  view,
  upload,
  book,
  official,
  snapshot,
  pop,
  reload
} = require('./support/writing-browser.cjs');
const { p: project, entryId, main, by } = require('./writing-captions.cjs');
const fs = require('node:fs/promises');
const fresh = structuredClone(project);
fresh.writing.captionTracks = [];
fresh.writing.captionChecks = [];
fresh.writing.proofs = [];
browserTest(async (p) => {
  p.setDefaultTimeout(4400);
  const click = (k, v) => action(p, k, v),
    inside = (k, v) => form(p, k, v),
    el = (n) => field(p, n),
    save = () => inside('submit');
  await upload(p, fresh);
  await inside('trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  await view(p, 'production');
  await click('open-channel', main.id);
  await click('edit-track');
  assert.equal(await el('text').inputValue(), '别再往下潜了……');
  await el('duration').fill('1.8');
  await el('duration').press('Tab');
  assert.match(await el('end').inputValue(), /01.800/);
  await el('text').evaluate((e) => {
    e.focus();
    e.setSelectionRange(2, 2);
  });
  await inside('split-cue');
  assert.equal(await el('text').inputValue(), '往下潜了……');
  await inside('choose-cue', '0');
  await inside('merge-cue');
  assert.equal(await el('text').inputValue(), '别再往下潜了……');
  await inside('choose-cue', '1');
  await el('start').fill('00:01.650');
  await el('end').fill('00:04.500');
  await el('end').press('Tab');
  await p
    .locator(pop + '[data-issues]')
    .getByText(/第 2 段.*重叠/)
    .waitFor();
  await snapshot(p, 'collision');
  await el('start').fill('00:02.000');
  await inside('choose-cue', '2');
  await el('kind').selectOption('sound');
  await el('speaker').fill('环境声');
  await el('accessible').check();
  await el('start').fill('00:04.600');
  await el('end').fill('00:05.800');
  await inside('cancel');
  await click('edit-track');
  assert.equal(await el('speaker').inputValue(), '环境声');
  await snapshot(p, 'editor');
  await save();
  const w = await book(p);
  assert.equal(w.captionTracks[0].cues[2].accessible, true);
  assert.equal(w.revisions.length, 1);
  assert.equal(w.captionChecks.length, 0);
  await click('check-time');
  await el('by').fill(by);
  await el('note').fill('听清中断声。');
  await save();
  assert.equal((await book(p)).captionChecks.length, 1);
  await snapshot(p, 'signed');
  const output = p.waitForEvent('download');
  await click('subtitle-copy', 'vtt');
  const file = await output;
  const text = await fs.readFile(await file.path(), 'utf8');
  assert.match(text, /^WEBVTT/);
  assert.match(text, /00:00:04.600/);
  await click('edit-track');
  await inside('choose-cue', '1');
  await el('text').fill('请立即撤离。');
  await save();
  const changed = await book(p);
  assert.equal(changed.revisions.at(-1).state, 'pending');
  assert.equal((await official(p, entryId)).id, main.id);
  assert.equal(changed.captionChecks.length, 1);
  await click('production-tab', 'impact');
  assert.match(await p.locator('#writing-stage').innerText(), /待审改稿/);
  await snapshot(p, 'impact');
  await click('production-tab', 'list');
  await click('subtitle-import');
  const srt = '1\n00:00:00,000 --> 00:00:03,000\n接线员：不要再下潜了。';
  await el('file').setInputFiles({ name: '回港.srt', mimeType: 'text/plain', buffer: Buffer.from(srt) });
  await save();
  await p.click('#exchange [data-io=apply]');
  await p.locator('#exchange').waitFor({ state: 'hidden' });
  const incoming = await book(p);
  assert.equal(incoming.captionTracks.length, 2);
  assert.equal(incoming.revisions.at(-1).state, 'pending');
  await view(p, 'production');
  await click('production-tab', 'list');
  await click('open-channel', changed.revisions.at(-1).id);
  await p.click('#btn-settings');
  await p.selectOption('#theme', 'dark');
  await p.keyboard.press('Escape');
  await p.setViewportSize({ width: 390, height: 844 });
  await click('edit-track');
  await snapshot(p, 'mobile-editor');
  assert(await p.locator(pop + 'form>section').evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
  await inside('cancel');
  await snapshot(p, 'mobile');
  await reload(p);
  await activate(p, 'writing');
  assert.equal((await book(p)).captionChecks.length, 1);
  console.log(
    'PASS edit, split, merge, collisions, draft recovery, signed VTT, new pending text, SRT import and mobile captions'
  );
});
