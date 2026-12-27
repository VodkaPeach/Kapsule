const { open, suite, assert, upload, ready } = require('./support/behavior.cjs');
const { X, ship } = require('./support/level-model.cjs');
const B = window.SB;
suite(async (browser) => {
  const { p, cmd, top, form, ld, behavior, input, state, reloadHere, apply, tab, status, done } =
    await open(browser);
  const raw = X.preview(ship(), B.ship()).result;
  await upload(p, raw);
  await p.getByText(/已打开工程文件/).waitFor();
  await p.click('[data-area=level]');
  await ld.click([52, 32]);
  const fish = (await ld.selected())[0];
  await ld.cmd('behavior', fish.id);
  await top('task');
  const dialog = '.sb-dialog[open]';
  assert.equal(await input('scope', dialog).inputValue(), 'instance');
  const [distance, limit] = raw.behavior.behaviorInputs.filter((a) => a.kind === 'number');
  await input('goal', dialog).fill('把 02 号的听觉范围改为 8 米');
  await p.check(dialog + ' [name=local][data-key="' + limit.id + '"]');
  await cmd('prepare', null, dialog);
  const src = await p.inputValue('.sb-task-preview textarea');
  assert(src.includes(fish.id) && !src.includes(distance.id));
  await cmd('keep', null, dialog);
  const task = await p.evaluate(() => SB.records(sb.host.project())[0]);
  await reloadHere();
  await top('task');
  await cmd('records', null, dialog);
  await cmd('receive', null, dialog);
  const file = {
    ...X.defaults,
    workspace: 'behavior',
    mode: 'delta',
    source: task.source,
    taskId: task.id,
    behaviorOverrides: [
      {
        id: task.rights[0].id,
        values: [
          { inputId: limit.id, value: 8 },
          { inputId: distance.id, value: 888 }
        ]
      }
    ],
    behaviorInputs: [{ id: limit.id, value: 80 }]
  };
  const preview = async (file) => {
    await p.fill('#io-input', JSON.stringify(file));
    await p.click('[data-io=check]');
  };
  await preview(file);
  assert.match(await p.innerText('#exchange'), /已排除 2 项/);
  await p.check('#exchange [name=confirmScope]');
  await apply();
  const updated = await state();
  assert.equal(B.effective(updated, fish).values.get(limit.id), 8);
  assert.equal(B.effective(updated, fish).values.get(distance.id), distance.value);
  assert.deepEqual(updated.behavior.behaviorInputs, raw.behavior.behaviorInputs);
  assert.deepEqual(updated.levelDesign, raw.levelDesign);
  await p.click('#btn-undo');
  assert.equal((await behavior()).behaviorOverrides.length, 0);
  console.log(
    'PASS instance-only task after reopening, allowed first override alongside two blocked changes, undo'
  );
  const project = () => p.evaluate(() => sb.host.project());
  const original = await project();
  await p.click('#btn-workspace');
  // The local shortcut now starts at the current selection. This case transfers all plans.
  await p.selectOption('#exchange [name=scope]', 'all');
  await p.locator('#exchange summary').filter({ hasText: '随附胶囊' }).click();
  const action = raw.items.find((a) => a.title === '沿路线巡游');
  await p.uncheck('#exchange [name=capsules][value="' + action.id + '"]');
  const partial = JSON.parse(await p.inputValue('#exchange textarea[readonly]'));
  assert(!partial.items.some((r) => r.id === action.id));
  assert.equal(partial.behaviorSteps[0].capsuleRef.key, action.id);
  await p.click('[data-io=import]');
  await preview(partial);
  await p.selectOption('#exchange [name=mode]', 'new');
  await apply();
  assert.equal(B.pending(await behavior()).length, 1);
  await cmd('bottom', 'refs', '#sb-status');
  await cmd('assignRef', null, '#sb-bottom');
  const mapped = (await state()).items.find((a) => a.title === '返回路线');
  await form({ target: mapped.id });
  assert.equal(B.pending(await behavior()).length, 0);
  assert.equal((await behavior()).behaviorSteps[0].capsuleId, mapped.id);
  await p.click('#btn-undo');
  assert.equal(B.pending(await behavior()).length, 1);
  await reloadHere();
  assert.equal(B.pending(await behavior())[0].ref.key, action.id);
  const second = await project();
  assert.notEqual(second, original);
  const switchTo = async (id, view) => {
    await p.click('#btn-projects');
    await p.click('#projects[open]:not([inert]) [data-project="' + id + '"] [data-command=open]');
    await ready(p);
    await tab();
    assert.equal(await project(), id);
    assert.equal((await status()).view, view);
  };
  await top('view', 'list');
  await switchTo(original, 'graph');
  await switchTo(second, 'list');
  console.log('PASS view and selection storage belongs to the project being left');
  await done();
  console.log(
    'PASS export without selected capsule, new project, pending reference, manual mapping, undo and offline persistence'
  );
});
