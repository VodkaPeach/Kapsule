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
const { p: project, main, by } = require('./writing-captions.cjs');
const { fixture } = require('./support/writing-audio.cjs');
const fs = require('node:fs/promises');
browserTest(async (p) => {
  p.setDefaultTimeout(6500);
  const click = (k, v) => action(p, k, v),
    inside = (k, v) => form(p, k, v),
    el = (n) => field(p, n),
    save = () => inside('submit');
  await upload(p, project);
  await inside('trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  await view(p, 'production');
  await click('open-channel', main.id);
  await click('production-tab', 'voice');
  await click('voice-script');
  await el('actor').fill('台词组');
  await el('character').fill('老潜水员');
  await el('expected').fill('5.8');
  await el('emotion').fill('焦急');
  await el('direction').fill('压低声音');
  await form(p, 'cancel');
  await click('voice-script');
  assert.equal(await el('direction').inputValue(), '压低声音');
  await snapshot(p, 'script');
  await save();
  assert.equal((await book(p)).voicePlans[0].expected, 5800);
  await click('register-take');
  await el('actor').fill('外部试音');
  await el('fileName').fill('one.mp3');
  await el('duration').fill('5.7');
  await save();
  const first = (await book(p)).takes.at(-1);
  await click('listen', first.id);
  await el('decision').selectOption('redo');
  await el('note').fill('末句漏词');
  await el('by').fill(by);
  await save();
  assert.match(await p.locator('#writing-stage').innerText(), /需重录/);
  await click('register-take');
  await el('actor').fill('离线语音工具');
  await el('source').selectOption('ai');
  await el('file').setInputFiles(fixture());
  await save();
  await p.locator(pop.trim()).waitFor({ state: 'hidden' });
  const w = await book(p),
    local = w.takes.at(-1);
  assert.equal(local.source, 'ai');
  assert.equal(local.fileName, 'radio-1.wav');
  assert.equal(local.duration, 5800);
  assert.equal(w.audioFiles.length, 1);
  assert.equal(w.hearings.length, 1);
  assert.match(await p.locator('#writing-stage .gw-heading').first().innerText(), /已录制/);
  await click('listen', local.id);
  await el('decision').selectOption('adopt');
  await el('by').fill(by);
  await el('note').fill('本地测试信号，仅验证流程');
  await el('heard').check();
  await save();
  await p
    .locator(pop + '.gw-error')
    .getByText(/播放|试听/)
    .waitFor();
  await p.locator(pop + 'audio').evaluate((el) => el.play());
  await p.waitForFunction(() => document.querySelector('.gw-dialog[open] audio')?.currentTime > 0.2);
  assert.equal(await p.locator(pop + '.gw-error').isVisible(), false);
  assert.equal(
    await p
      .locator(pop + '.gw-body')
      .first()
      .evaluate((el) => getComputedStyle(el).whiteSpace),
    'pre-wrap'
  );
  await snapshot(p, 'hearing');
  await save();
  assert.equal((await book(p)).hearings.at(-1).action, 'adopt');
  await snapshot(p, 'adopted');
  await click('production-tab', 'captions');
  await click('edit-track');
  await el('takeId').selectOption(local.id);
  await save();
  await click('seek-cue', '2');
  await p.waitForFunction(
    () => Math.abs(document.querySelector('#writing-stage audio')?.currentTime - 2) < 0.3
  );
  await snapshot(p, 'linked');
  await click('production-tab', 'list');
  const result = p.waitForEvent('download');
  await click('production-sheet', 'csv');
  const content = await fs.readFile(await (await result).path(), 'utf8');
  assert.match(content, /压低声音/);
  assert.match(content, /AI 合成/);
  assert.match(content, /末句漏词/);
  await p.selectOption('#writing-actions [name=prodType]', 'review');
  assert.equal(await p.locator('.gw-job').count(), 1, 'retimed channel still needs review');
  await p.selectOption('#writing-actions [name=prodType]', 'voice');
  await p.fill('#writing-actions [name=prodQuery]', '不存在');
  assert.equal(await p.locator('.gw-job').count(), 0);
  await p.fill('#writing-actions [name=prodQuery]', 'radio-1');
  assert.equal(await p.locator('.gw-job').count(), 1);
  await snapshot(p, 'queue');
  await p.setViewportSize({ width: 390, height: 844 });
  await click('open-channel', main.id);
  await click('production-tab', 'voice');
  await snapshot(p, 'phone');
  await click('listen', local.id);
  await snapshot(p, 'phone-hearing');
  await inside('cancel');
  await reload(p);
  await activate(p, 'writing');
  assert.equal((await book(p)).hearings.at(-1).takeId, local.id);
  const broken = await p.evaluate(() => {
    const x = structuredClone(K.projectView.get());
    x.writing.audioFiles = [];
    return x;
  });
  await upload(p, broken);
  await inside('trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  await view(p, 'production');
  await click('production-tab', 'list');
  await click('open-channel', main.id);
  await click('production-tab', 'voice');
  await click('relink-take', local.id);
  await el('file').setInputFiles(fixture(5.8, 'wrong.wav', 12));
  await save();
  await p
    .locator(pop + '.gw-error')
    .getByText(/不符/)
    .waitFor();
  await el('file').setInputFiles(fixture());
  await save();
  await p.locator(pop.trim()).waitFor({ state: 'hidden' });
  assert.equal((await book(p)).audioFiles[0].id, local.mediaId);
  console.log(
    'PASS external retake, local AI source, real playback, deliberate adoption, linked seek, production CSV, missing file and exact relink'
  );
});
