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
  snapshot,
  pop,
  reload
} = require('./support/writing-browser.cjs');
const data = require('../docs/samples/game-writing-salvage.json');
browserTest(async (p) => {
  p.setDefaultTimeout(6200);
  const click = (k, v) => action(p, k, v),
    inside = (k, v) => form(p, k, v);
  await upload(p, data);
  await inside('trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  await p.addStyleTag({ content: '.brand {visibility:hidden!important}' });
  await view(p, 'production');
  await click('production-tab', 'impact');
  const content = await p.locator('#writing-stage').innerText();
  assert.match(content, /录音/);
  assert.match(content, /译文/);
  await snapshot(p, 'impact');
  const old = data.writing.revisions.find((r) => r.text === '气不够了，立即返回补给站。');
  const approved = data.writing.revisions.find((r) => r.text === '气不够了，立即撤离。');
  await click('check-impact', approved.id);
  await p.selectOption('#writing-actions [name=prodScript]', old.id);
  await p.locator('#writing-actions').getByText('修改正文', { exact: true }).click();
  assert.equal(await field(p, 'text').inputValue(), old.text);
  await field(p, 'text').fill('只改历史底稿的草稿');
  await inside('cancel');
  await p.selectOption('#writing-actions [name=prodScript]', approved.id);
  await click('edit-script', approved.id);
  assert.equal(await field(p, 'text').inputValue(), approved.text);
  await inside('cancel');
  await p.selectOption('#writing-actions [name=prodScript]', old.id);
  await click('edit-script', old.id);
  assert.equal(await field(p, 'text').inputValue(), '只改历史底稿的草稿');
  await inside('cancel');
  await p.setViewportSize({ width: 820, height: 1080 });
  await p.selectOption('#writing-actions [name=prodScript]', approved.id);
  await click('production-tab', 'voice');
  await snapshot(p, 'tablet-voice');
  await click('listen', data.writing.takes[0].id);
  assert.match(await p.locator(pop + 'section').innerText(), /逐字核对/);
  await snapshot(p, 'tablet-listen');
  await inside('cancel');
  await click('production-tab', 'captions');
  await click('edit-track');
  await field(p, 'end').fill('00:04.900');
  await inside('submit');
  assert.equal((await book(p)).captionTracks[0].revisionId, approved.id);
  await p.click('#btn-undo');
  assert.equal((await book(p)).captionTracks[0].revisionId, old.id);
  await p.click('#btn-redo');
  assert.equal((await book(p)).captionTracks[0].revisionId, approved.id);
  await view(p, 'standards');
  await click('rule-tab', 'inspection');
  await p.selectOption('#writing-area [name=checkTopic]', 'spoiler');
  await click('run-inspection');
  await p
    .locator('#writing-stage')
    .getByText(/手动打开舱门/)
    .first()
    .waitFor();
  await snapshot(p, 'tablet-issues');
  await view(p, 'delivery');
  await click('delivery-tab', 'export');
  assert(await p.locator('[data-gw=pack][data-key=release]').isDisabled());
  await reload(p);
  await activate(p, 'writing');
  const w = await book(p);
  assert.equal(w.decisions.length, data.writing.decisions.length);
  assert.equal(w.hearings.length, data.writing.hearings.length);
  console.log(
    'PASS shipped project, exact historical script, tablet impact and audition, timing undo/redo, spoiler and missing release evidence'
  );
});
