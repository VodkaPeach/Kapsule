const { assert, suite, open } = require('./support/behavior.cjs');
suite(async (browser) => {
  const { p, cmd, top, form, input, fill, apply, done, status, behavior, reloadHere, pick } = await open(browser);
  const click = (k, v) => cmd(k, v, '.sb-config[open]');
  const tab = (k) => click('tab', k);
  const close = () => p.locator('dialog[open] [data-ld=close]').last().click();
  const undo = () => p.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  const cancel = () => p.locator('dialog[open] [data-cancel]').last().click();
  const confirm = async (choice = 'shared') => {
    await p.locator('.sb-shared-approval[open]').waitFor();
    if (choice === 'cancel') await cancel();
    else await form({}, choice);
  };
  const nameOf = async (id) => (await behavior()).states.find((r) => r.id === id).name;
  await top('more');
  await cmd('advanced', null, '.sb-menu');
  await apply();
  const original = await behavior(),
    [normal, shy] = original.behaviorPlans,
    first = original.states[0],
    child = original.states.find((r) => r.baseId === first.id);
  await top('settings');
  await tab('versions');
  await click('save');
  await form({ name: '提交给关卡前', notes: '先看普通型' });
  const ver = (await behavior()).behaviorVersions[0];
  assert(ver.data.states.length);
  await close();
  await fill('name', '未保存改名');
  await confirm('cancel');
  assert.equal(await nameOf(first.id), '巡逻');
  await fill('name', '父方案巡逻');
  await confirm();
  assert.equal(await nameOf(child.id), '父方案巡逻');
  await top('settings');
  await tab('versions');
  await click('compare', ver.id);
  const diff = p.locator('.sb-diff[open]');
  assert.match(await diff.innerText(), /父方案巡逻/);
  for (const mode of ['overlay', 'list', 'side']) {
    await cmd('mode', mode, '.sb-diff');
    await diff.locator('[data-view="' + mode + '"]').waitFor();
  }
  await close();
  await click('restore', ver.id);
  await form();
  await confirm();
  assert.equal(await nameOf(first.id), '巡逻');
  assert.equal((await behavior()).behaviorVersions.length, 2);
  await close();
  await cmd('choosePlan', shy.id, '#sb-left');
  await pick('巡逻');
  await fill('name', '浅水巡逻');
  assert.equal(await nameOf(child.id), '浅水巡逻');
  assert.equal(await nameOf(first.id), '巡逻');
  await cmd('origin', child.id);
  await form();
  assert.equal(await nameOf(child.id), '巡逻');
  await top('settings');
  await tab('versions');
  await click('diffBase');
  assert.match(await diff.innerText(), /追踪时长/);
  await close();
  await click('derive');
  await form({ value: '第三代' });
  assert.equal((await status()).plan, '第三代');
  console.log(
    'PASS shared impact, cancel, update, three diff modes, pre-restore backup and derived field restoration'
  );
  await top('settings');
  await tab('library');
  await click('saveLocal');
  await form({ name: '潜航模板' });
  await close();
  await reloadHere();
  await top('settings');
  await tab('library');
  await click('insert');
  await form({ name: '重用搜索' });
  assert.equal((await status()).plan, '重用搜索');
  assert(!(await behavior()).behaviorPlans.find((r) => r.name === '重用搜索').baseId);
  const last = (await behavior()).behaviorPlans.at(-1);
  await top('settings');
  await tab('library');
  await click('erase');
  await form();
  assert.equal(await p.evaluate(() => SB.personal().length), 0);
  await tab('behaviorInputs');
  await click('new');
  await form({ name: '声源点', kind: 'point', scope: 'local', value: '1, 4' });
  const point = (await behavior()).behaviorInputs.find((a) => a.name === '声源点');
  assert.deepEqual(point.value, { x: 1, y: 4 });
  assert.equal(point.scope, 'local');
  await click('new');
  await form({ name: '警戒任务', kind: 'enum', choices: '警戒,逃离', value: '逃离' });
  assert.equal((await behavior()).behaviorInputs.find((r) => r.name === '警戒任务').value, '逃离');
  await click('newEvent');
  await form({ name: '队友抵达', topic: 'report' });
  const event = (await behavior()).behaviorInputs.find((r) => r.name === '队友抵达');
  await tab('behaviorEventFields');
  await click('new');
  await form({ name: '来源位置', eventId: event.id, kind: 'point', preset: true, value: '2, 5' });
  assert.deepEqual((await behavior()).behaviorEventFields.find((a) => a.eventId === event.id).value, {
    x: 2,
    y: 5
  });
  console.log(
    'PASS local personal library across reload, independent import, remove, coordinate, enum and event fields'
  );
  await tab('behaviorConditions');
  await click('new');
  await form({ name: '声源范围', operator: 'all' });
  const group = (await behavior()).behaviorConditions.find((a) => a.name === '声源范围');
  await click('child', group.id);
  await form({ name: '可调查', operator: 'expr', expression: '[游速] > 0' });
  assert((await behavior()).behaviorConditions.some((c) => c.parentId === group.id && c.operator === 'expr'));
  await tab('behaviorSenses');
  await click('new');
  await form({ name: '畏光', kind: 'vision', gradual: true, levelName: '恐惧', gain: 20, ttl: 15 });
  const sense = (await behavior()).behaviorSenses.find((r) => r.name === '畏光');
  assert.equal(sense.gain, 20);
  assert(!sense.omniscient);
  await tab('behaviorTargets');
  await click('new');
  await form({
    name: '标记目标',
    strategy: 'score',
    weights: '恐惧 = 1.5' + String.fromCharCode(10) + '距离 = -1',
    from_team: true,
    limit: 0
  });
  const target = (await behavior()).behaviorTargets.find((r) => r.name === '标记目标');
  assert.deepEqual(target.weights, { 恐惧: 1.5, 距离: -1 });
  assert(target.sources.includes('team'));
  await tab('behaviorChannels');
  await click('preset', '朝向');
  await form({ mode: 'shared', priority: 64 });
  assert((await behavior()).behaviorChannels.some((c) => c.name === '朝向' && c.priority === 64));
  await tab('behaviorRandoms');
  await click('new');
  await form({ name: '等待秒数', mode: 'range', low: 2, high: 8, integer: true });
  const random = (await behavior()).behaviorRandoms.find((r) => r.name === '等待秒数');
  assert(random.integer);
  assert.equal(random.high, 8);
  await tab('behaviorTeams');
  await click('new');
  await form({ name: '潜航组', sharePosition: true, confidence: 0.25 });
  assert.equal((await behavior()).behaviorTeams.at(-1).confidence, 0.25);
  await close();
  await pick('巡逻');
  await cmd('stepAdd', 'during');
  await form({ kind: 'wait', seconds: 5, randomId: random.id });
  assert.equal((await behavior()).behaviorSteps.at(-1).randomId, random.id);
  await cmd('stepAdd', 'during');
  await form({
    kind: 'emit',
    inputId: event.id,
    receiver: 'nearby',
    radius: 12,
    payload: '来源位置 = {"x":1,"y":2}'
  });
  assert.equal((await behavior()).behaviorSteps.at(-1).radius, 12);
  await undo();
  assert.equal((await behavior()).behaviorSteps.at(-1).kind, 'wait');
  assert.equal((await behavior()).behaviorRandoms.at(-1).planId, last.id);
  console.log(
    'PASS nested condition authoring, senses, score, team, channels, random wait, event payload and undo'
  );
  await cmd('choosePlan', normal.id, '#sb-left');
  await pick('巡逻');
  await fill('name', '旁路');
  await confirm('copy');
  assert.equal(await nameOf(first.id), '巡逻');
  assert.equal(await nameOf(child.id), '巡逻');
  assert((await behavior()).states.some((a) => a.name === '旁路'));
  await reloadHere();
  assert((await behavior()).states.some((a) => a.name === '旁路'));
  await done();
});
