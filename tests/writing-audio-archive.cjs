'use strict';
const fs = require('node:fs/promises');
const {
  browserTest,
  assert,
  action,
  form,
  field,
  upload,
  activate,
  view,
  snapshot,
  book,
  open,
  download
} = require('./support/writing-browser.cjs');
const { fixture } = require('./support/writing-audio.cjs');
const { p: base, main, by, entryId, decision, verify, plan } = require('./writing-voice.cjs');
const G = window.GW;
browserTest(async (p, browser) => {
  p.setDefaultTimeout(10500);
  const sample = fixture();
  const file = await p.evaluate(
    async ({ name, content }) => {
      const bytes = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
      return GW.audioAsset(new File([bytes], name, { type: 'audio/wav' }));
    },
    { name: sample.name, content: sample.buffer.toString('base64') }
  );
  assert(Math.abs(file.duration - 5800) < 30);
  const q = structuredClone(base);
  q.writing = G.change(q, (t) => {
    G.attachAudio(t, file);
    G.savePlan(t, plan);
    const take = G.take(t, {
      entryId,
      revisionId: main.id,
      source: 'human',
      actor: '录制样本',
      duration: file.duration,
      mediaId: file.id,
      fileName: sample.name
    });
    decision(t, take, 'adopt', { via: 'local' });
    verify(t);
  });
  await upload(p, q);
  await form(p, 'trust');
  await p.getByText(/已打开工程文件/).waitFor();
  await activate(p, 'writing');
  await p.context().setOffline(true);
  const save = async (cmd, withFiles) => {
    const downloading = p.waitForEvent('download');
    await p.click('#btn-io-menu');
    await p.click('[data-action=' + cmd + ']');
    await p.locator('.gw-dialog[aria-label="工程备份中的录音"]').waitFor();
    if (!withFiles) {
      await snapshot(p, 'backup');
      await p.setViewportSize({ width: 390, height: 844 });
      await snapshot(p, 'backup-mobile');
      await p.setViewportSize({ width: 1440, height: 900 });
    }
    await form(p, withFiles ? 'submit' : 'skip-audio');
    return fs.readFile(await (await downloading).path());
  };
  const record = () =>
    p.evaluate(() => JSON.parse(localStorage.getItem('kapsule.backup.v1.' + WorkspaceIO.currentProject())));
  const archive = await save('archive-as', true);
  const originalRecord = await record();
  assert.equal(originalRecord.format, '.kapsule');
  const lean = await save('archive-as', false);
  assert(archive.length > lean.length + sample.buffer.length * 0.99);
  const noAudio = JSON.parse(await save('export-json', false));
  assert(!noAudio.writing.audioFiles.length);
  assert.deepEqual(await record(), originalRecord);
  await p.click('#save-indicator');
  const status = await p.innerText('#ia-save-detail');
  assert.match(status, /已请求下载.*kapsule/);
  assert.doesNotMatch(status, /仅录音引用/);
  await p.click('#ia-close');
  const original = JSON.parse(await save('export-json', true));
  assert.equal(original.writing.audioFiles.length, 1);
  assert.equal((await record()).format, '工程 JSON');
  assert.equal((await book(p)).audioFiles.length, 1);
  const fromBundle = async (buffer, ok) => {
    const other = await open(browser);
    if (process.env.LD_WEBKIT) await other.route(/^https?:/, (r) => r.abort());
    else await other.context().setOffline(true);
    await other.setInputFiles('#archive-file', {
      name: '带音频.kapsule',
      mimeType: 'application/zip',
      buffer
    });
    try {
      await form(other, 'trust');
    } catch (error) {
      console.log(
        'archive verification',
        await other.evaluate(async () => {
          const file = document.querySelector('#archive-file').files[0];
          try {
            const data = await K.archive.unpack(file);
            return [file.size, data.writing?.takes?.length, document.querySelector('#toast')?.textContent];
          } catch (e) {
            return [file.size, e.message, e.stack?.slice(0, 250)];
          }
        })
      );
      throw error;
    }
    await other.getByText(/已打开工程文件/).waitFor();
    const w = await book(other);
    assert.equal(!!w.audioFiles.length, ok);
    assert.equal(G.assess({ ...q, writing: w }, plan).ready, ok);
    assert.equal(w.hearings.length, q.writing.hearings.length);
    if (ok) assert.equal(w.audioFiles[0].data, file.data);
    await other.close();
  };
  await fromBundle(archive, true);
  await fromBundle(lean, false);
  await view(p, 'delivery');
  await action(p, 'delivery-tab', 'export');
  await action(p, 'pack', 'release');
  assert(await field(p, 'audio').isChecked());
  await field(p, 'by').fill(by);
  const d = p.waitForEvent('download');
  await form(p, 'submit');
  const zip = await fs.readFile(await (await d).path());
  const content = await p.evaluate((base64) => {
    const map = K.archive.unzip(Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0)).buffer);
    const body = JSON.parse(new TextDecoder().decode(map.get('writing.json')));
    const file = map.get(body.rows[0].voice.path);
    return { body, files: map.size, bytes: Array.from(file) };
  }, zip.toString('base64'));
  assert.equal(content.files, 2);
  assert.deepEqual(Buffer.from(content.bytes), sample.buffer);
  assert(!JSON.stringify(content.body).includes('压低声音'));
  console.log(
    'PASS real WAV decode, optional .kapsule and JSON backup, offline re-open across contexts, selected recording release ZIP'
  );
});
