const { assert, suite, open, download } = require('./support/behavior.cjs');
suite(async (browser) => {
  const {
    p,
    cmd,
    top,
    form,
    ok,
    point,
    drag,
    pick,
    node,
    input,
    fill,
    status,
    state,
    behavior,
    done,
    reloadHere
  } = await open(browser);
  const empty = await state();
  assert.equal(empty.version, 12);
  await cmd('tab', 'caps');
  await cmd('newCapsule');
  await form({ title: '沿船尾巡游', groupId: { label: '动作' } });
  const action = (await state()).items.find((a) => a.title === '沿船尾巡游');
  assert(action);
  await cmd('newCapsule');
  await form({ title: '巡游鱼' });
  const fish = (await state()).items.find((a) => a.title === '巡游鱼');
  await cmd('capsule', fish.id);
  await form({ name: '警戒巡逻' });
  const names = ['巡逻', '调查', '追踪', '搜索', '返回'];
  const coords = [
    [-320, -140],
    [0, -140],
    [320, -140],
    [320, 115],
    [0, 115]
  ];
  for (const [i, name] of names.entries()) {
    await p.mouse.dblclick(...(await point(coords[i])));
    await form({ name });
  }
  const initial = await behavior();
  assert.equal(initial.behaviorBindings.length, 1);
  assert.equal(initial.behaviorBindings[0].capsuleId, fish.id);
  assert(initial.behaviorBindings[0].primary);
  assert.deepEqual(
    initial.states.map((n) => n.name),
    names
  );
  assert.equal(initial.machines[0].initialId, initial.states[0].id);
  await cmd('fit');
  await cmd('tab', 'caps');
  await pick('巡逻');
  await cmd('capsule', action.id);
  assert.equal((await behavior()).behaviorSteps[0].capsuleId, action.id);
  assert.deepEqual((await state()).instances, empty.instances);
  // Use one physical port drag, then the explicit connect tool, including a return edge.
  await drag(await node('巡逻', 192, 50), await node('调查'));
  await form({ event: '听见异响' });
  for (const [i, event] of [
    [1, '发现玩家'],
    [2, '失去目标'],
    [3, null],
    [4, '到达路线']
  ]) {
    await cmd('tool', 'connect');
    await pick(names[i]);
    await pick(names[(i + 1) % 5]);
    if (event) await form({ event });
    else await form({ kind: 'timeout', seconds: 4 });
  }
  assert.equal((await behavior()).transitions.length, 5);
  await cmd('tab', 'outline');
  for (const [name, value] of [
    ['距离', 6],
    ['范围', 10]
  ]) {
    await cmd('newInput', 'number');
    await form({ name, value });
  }
  await top('view', 'list');
  const rows = p.locator('#sb-table tbody tr');
  assert.equal(await rows.count(), 5);
  await rows.nth(0).locator('[data-sb=inspectLine]').click();
  await input('edgeCondition').selectOption('compare');
  await input('compareId').selectOption({ label: '范围' });
  const first = (await behavior()).transitions[0];
  assert(first.inputId && first.compareId);
  assert.equal(first.op, 'lte');
  await rows.nth(0).locator('[data-sb=quick]').click();
  await form({ edgeOp: 'lt' });
  assert.equal((await behavior()).transitions[0].op, 'lt');
  await fill('linePriority', 85, '#sb-table tbody tr:first-child');
  await fill('lineEvent', '看见潜水员', '#sb-table tbody tr:nth-child(2)');
  const design = await behavior();
  assert.equal(design.transitions[0].priority, 85);
  assert.equal(design.behaviorInputs.find((a) => a.id === design.transitions[1].eventId).name, '看见潜水员');
  await cmd('clear', null, '#sb-table');
  for (let i = 0; i < 2; i++) await rows.nth(i).locator('[name=tickLine]').check();
  await fill('batchNumber', 72);
  assert.deepEqual(
    (await behavior()).transitions.slice(0, 2).map((t) => t.priority),
    [72, 72]
  );
  await p.click('#btn-undo');
  assert.deepEqual(await behavior(), design);
  await p.click('#btn-redo');
  assert.deepEqual(
    (await behavior()).transitions.slice(0, 2).map((t) => t.priority),
    [72, 72]
  );
  await p.click('#btn-undo');
  await rows.nth(0).locator('[data-sb=showLine]').click();
  assert.equal((await status()).view, 'graph');
  assert.equal(await input('priority').inputValue(), '85');
  await cmd('fit');
  await cmd('bottom', 'run', '#sb-controls');
  assert.equal((await status()).live, '巡逻');
  for (const name of names.slice(1).concat(names[0])) {
    if (name === '调查') await cmd('fire', first.eventId);
    else if (name === '返回') await cmd('due');
    else await cmd('step');
    assert.equal((await status()).live, name);
  }
  assert.equal((await status()).time, 4);
  await cmd('bottom', 'inputs', '#sb-bottom');
  await fill('runValue', 14, '#sb-bottom');
  await cmd('bottom', 'run', '#sb-bottom');
  await cmd('step');
  assert.equal((await status()).live, '巡逻');
  assert.match((await status()).reason, /14.*10/);
  await cmd('restart');
  await cmd('step');
  assert.equal((await status()).live, '调查');
  assert.deepEqual(await behavior(), design);
  const exportFile = await download(p);
  assert.deepEqual(exportFile.behavior, design);
  assert.deepEqual(exportFile.levelDesign, empty.levelDesign);
  assert.deepEqual(exportFile.progression, empty.progression);
  const old = await status();
  await reloadHere();
  const next = await status();
  assert.deepEqual(await behavior(), design);
  assert.deepEqual(next.pose, old.pose);
  assert.deepEqual(next.lines, old.lines);
  assert(!next.live && !next.bottom);
  console.log(
    'PASS empty plan, two shared capsules, five hand-drawn states, physical port, graph / table, batch undo, temporary run, export and reopen'
  );
  await p.keyboard.press('Control+k');
  await input('query', 'dialog').fill('看见潜水员');
  await cmd('result', null, '.sb-results');
  await cmd('back');
  assert.deepEqual((await status()).lines, old.lines);
  await cmd('fit');
  await pick('调查');
  await p.keyboard.down('Shift');
  await pick('追踪');
  await p.keyboard.up('Shift');
  await p.keyboard.press('Control+c');
  await p.keyboard.press('Control+v');
  await ok();
  assert.equal((await behavior()).states.length, 7);
  assert.equal((await behavior()).transitions.length, 6);
  await p.click('#btn-undo');
  assert.deepEqual(await behavior(), design);
  await cmd('layout');
  await cmd('arrange', 'all', '.sb-menu');
  assert.notDeepEqual((await behavior()).states, design.states);
  await p.click('#btn-undo');
  assert.deepEqual(await behavior(), design);
  await cmd('tab', 'plans');
  await cmd('copyPlan');
  await form({ value: '胆小型' });
  assert.equal((await behavior()).behaviorPlans.length, 2);
  assert.equal((await behavior()).transitions.length, 10);
  await p.click('#btn-undo');
  assert.deepEqual(await behavior(), design);
  await done();
  console.log('PASS search and return, copy internal transitions, arrangement and independent plan copy');
});
