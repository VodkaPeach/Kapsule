const { suite, open, assert } = require('./support/level.cjs');
async function review(b) {
  const { page: p, sample, state, done } = await open(b);
  await sample();
  const initial = await state();
  const show = async (patch) => {
    await p.click('#btn-workspace');
    await p.click('[data-io=import]');
    await p.fill('#io-input', JSON.stringify(patch));
    await p.click('[data-io=check]');
  };
  const dismiss = () => p.click('[data-io=close]');
  const apply = async () => {
    await p.click('[data-io=apply]');
    await p.locator('#exchange').waitFor({ state: 'hidden' });
  };
  const undo = async () => {
    await p.click('#btn-undo');
    assert.deepEqual((await state()).levelDesign, initial.levelDesign);
  };
  const prompt = await p.evaluate(() => {
    const snapshot = structuredClone(K.projectView.get());
    snapshot.levelDesign.routes[0].points[0].notes = '不能带入的路线点备注';
    return WorkspaceIO.prompt('level', snapshot, 'agent-level-check').split('本次工程的标识和引用').at(-1);
  });
  assert(!prompt.includes('不能带入的路线点备注'));
  const context = JSON.parse(prompt);
  assert.equal(context.patrols[0].routeId, initial.levelDesign.routes[0].id);
  assert.equal(context.generators[0].pool[0].ref, initial.levelDesign.generators[0].pool[0].ref);
  assert(!context.versions && !context.levelMedia);
  const change = async (key, heading, test, remove, afterDelete) => {
    const before = await state();
    const example = await p.evaluate((k) => LD.specialExamples[k](), key);
    const patch = example.delta;
    await show(patch);
    assert.match(await p.innerText('#exchange'), heading);
    await dismiss();
    assert.deepEqual(await state(), before);
    await show(patch);
    await apply();
    const s = await state();
    test(s.levelDesign);
    assert.equal(s.snapshots.length, before.snapshots.length + 1);
    await show(patch);
    assert.match(await p.innerText('#exchange'), /内容已是最新/);
    await p.click('[data-io=done]');
    await undo();
    const deletion = {
      type: patch.type,
      version: 1,
      workspace: 'level',
      source: patch.source,
      mode: 'delta',
      delete: remove
    };
    await show(deletion);
    assert(await p.isDisabled('[data-io=apply]'));
    await dismiss();
    assert.deepEqual((await state()).levelDesign, initial.levelDesign);
    await show(deletion);
    await p.check('#exchange [name=confirmDelete]');
    await apply();
    afterDelete((await state()).levelDesign);
    await undo();
    console.log(
      'PASS ' + key + ' import previews, no-op replay, cancellation, snapshot, confirmed delete and undo'
    );
  };
  await change(
    'dynamics',
    /感知、巡逻与生成/,
    (d) => {
      assert.equal(d.patrols[1].offset, 7);
      assert.equal(d.generators[0].max, 2);
      assert.equal(d.objects.find((o) => o.name === '巡游鱼 01').ranges[0].radius, 9);
    },
    { routes: ['watch'], generators: ['supplies'] },
    (d) => {
      assert.equal(d.generators.length, 0);
      assert.equal(d.routes.length, 1);
      assert.equal(d.patrols.length, 1);
    }
  );
  await change(
    'events',
    /事件与走查/,
    (d) => {
      assert.equal(d.triggers[1].responses[1].seconds, 4);
      assert.equal(d.players[1].reach, 3);
      assert.equal(d.journeys[0].steps[7].seconds, 4.5);
    },
    { triggers: ['alarm'], journeys: ['recover'] },
    (d) => {
      assert.equal(d.triggers.length, 3);
      assert.equal(d.journeys.length, 0);
      assert.equal(d.players.length, 2);
    }
  );
  await change(
    'analysis',
    /验证与节奏/,
    (d) => {
      assert.deepEqual(d.cases[0].seeds, ['7', '23', '41']);
      assert.equal(d.cases[0].setup[0].value, 90);
      assert.equal(d.journeys[0].curve[1][1], 3);
    },
    { cases: ['rescue'] },
    (d) => assert.equal(d.cases.length, 1)
  );
  await done();
}
suite(review).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
