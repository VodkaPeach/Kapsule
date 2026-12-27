const { suite, open, assert, reload, saved } = require('./support/level.cjs');
const { restoreSnapshot } = require('./foundation.cjs');
async function main(b) {
  const { page: p, cmd, state, selected, click, ok, done, sample } = await open(b);
  await sample();
  const picture = async (color) =>
    Buffer.from(
      await p.evaluate((color) => {
        const a = document.createElement('canvas');
        a.width = 60;
        a.height = 40;
        const g = a.getContext('2d');
        g.fillStyle = color;
        g.fillRect(0, 0, 60, 40);
        return a.toDataURL().split(',')[1];
      }, color),
      'base64'
    );
  const file = async (key, name, color) => {
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), cmd(key)]);
    await chooser.setFiles({ name, mimeType: 'image/png', buffer: await picture(color) });
    await p.waitForFunction((name) => editor.sc.d.levelMedia.some((o) => o.name === name), name);
  };
  const fileAction = async (key) => {
    await p.click('#btn-io-menu');
    await p.click('[data-action=' + key + ']');
  };
  const snapshot = async (name) => {
    await fileAction('snapshots');
    await p.fill('dialog[open] [name=name]', name);
    await p.click('dialog[open] button[value=create]');
    await saved(p);
  };
  await file('background', 'A.png', '#2563eb');
  const old = (await selected())[0],
    w = old.w;
  assert.equal(old.kind, 'background');
  await cmd('calibrate');
  await click([22, 18]);
  await click([32, 18]);
  const initial = +(await p.inputValue('dialog[open] [name=value]'));
  await p.fill('dialog[open] [name=value]', String(initial * 2));
  await ok();
  assert(Math.abs((await selected())[0].w / w - 2) < 1e-4);
  await cmd('crop');
  await p.fill('dialog[open] [name=side0]', '25');
  await ok();
  assert(Math.abs((await selected())[0].w / w - 1.5) < 1e-4);
  await p.focus('#ld-board');
  await p.keyboard.press('Escape');
  await file('image', 'B.png', '#0d9488');
  const item = (await selected())[0];
  assert.equal(item.kind, 'image');
  await p.click('#btn-undo');
  assert.equal((await state()).levelDesign.levelMedia.length, 1);
  await p.click('#btn-redo');
  await cmd('uses', (await state()).items.find((i) => i.title === '巡游鱼').id);
  await cmd('go');
  const o = (await selected())[0];
  assert.equal(o.name, '巡游鱼 01');
  await p.locator('#ld-right summary:has-text("外观与名称")').click();
  await p.selectOption('#ld-right [data-key=display]', 'image');
  await file('replaceImage', 'C.png', '#b45309');
  p.once('dialog', (d) => d.accept());
  await cmd('adopt');
  const before = await state(),
    fish = before.items.find((a) => a.id === o.capsuleId);
  assert.equal(fish.appearance.display, 'image');
  assert.equal(fish.appearance.imageId, before.levelDesign.levelMedia[2].id);
  assert.equal((await selected())[0].imageId, undefined);
  await snapshot('独有素材');
  const s = await state();
  assert.equal(s.snapshots[0].data.levelDesign.levelMedia.length, 3);
  await reload(p);
  assert(await p.isVisible('#level-area'));
  assert.deepEqual(await state(), s);
  console.log('PASS image file, calibration, crop, icon adoption, image undo and persistence');
  const archive = await p.evaluate(async () => {
    const s = structuredClone(K.projectView.get());
    const snap = s.snapshots[0].data;
    // Isolate the background in history, while both versions reference the custom icon.
    const unique = s.levelDesign.levelMedia.shift();
    s.levelDesign.objects = s.levelDesign.objects.filter((o) => o.imageId !== unique.id);
    const blob = K.archive.pack(s),
      entries = K.archive.unzip(await blob.arrayBuffer());
    const content = JSON.parse(new TextDecoder().decode(entries.get('project.json')));
    const copy = KapsuleProjects.normalize(await K.archive.unpack(blob));
    await KapsuleProjects.validateMedia([copy, ...copy.snapshots.map((r) => r.data)]);
    const bytes = async (blob) => Array.from(new Uint8Array(await blob.arrayBuffer()));
    return {
      expected: s,
      copy,
      format: content.format,
      media: [...entries.keys()].filter((k) => k.startsWith('media/')),
      history: content.data.snapshots[0].data.levelDesign.levelMedia.map((r) => r.data),
      bytes: await bytes(blob)
    };
  });
  assert.equal(archive.format, 1);
  assert.equal(archive.media.length, 3);
  assert(archive.history.every((k) => archive.media.includes(k)));
  assert.deepEqual(archive.copy, archive.expected);
  await p.setInputFiles('#archive-file', {
    name: '沉船.kapsule',
    mimeType: 'application/zip',
    buffer: Buffer.from(archive.bytes)
  });
  await p.getByText(/已打开工程文件.*沉船/).waitFor();
  assert.equal((await state()).levelDesign.levelMedia.length, 2);
  await fileAction('snapshots');
  await p.selectOption('dialog[open] select[name=restore]', archive.expected.snapshots[0].id);
  await restoreSnapshot(p);
  const restored = await state();
  assert.deepEqual(restored.levelDesign, s.levelDesign);
  assert.equal(restored.snapshots[0].data.levelDesign.levelMedia.length, 2);
  console.log(
    'PASS archive format 1 image deduplication across current and history, restoring snapshot-only background'
  );
  await p.click('[data-area=level]');
  const check = await p.evaluate(() => {
    const s = K.projectView.get(),
      full = WorkspaceIO.exportData(s, 'level'),
      light = WorkspaceIO.exportData(s, 'level', { light: true });
    const target = KapsuleProjects.normalize({
      ...s,
      exchange: undefined,
      levelDesign: LD.empty(),
      items: [],
      groups: [],
      snapshots: []
    });
    const a = WorkspaceIO.preview(target, light),
      b = WorkspaceIO.preview(a.result, full);
    return {
      missing: a.result.levelDesign.levelMedia.filter((r) => !r.data).length,
      recovered: b.result.levelDesign.levelMedia.filter((r) => r.data).length,
      problems: [...a.problems, ...b.problems]
    };
  });
  assert.deepEqual(check, { missing: 3, recovered: 3, problems: [] });
  await done();
  console.log('PASS light transfer, missing media placeholders and offline recovery');
}
suite(main).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
