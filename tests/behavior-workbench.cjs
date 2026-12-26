const { open, suite, assert } = require('./support/behavior.cjs');
suite(async (browser) => {
  const { p, cmd, top, behavior, form, status, input, sample, done, locator, reloadHere } = await open(browser);
  const right = '#sb-right',
    bottom = '#sb-bottom',
    left = '#sb-left',
    tools = '#sb-controls';
  const drawer = (k) => cmd('bottom', k, '#sb-status');
  const expand = async (text) => {
    const part = p
      .locator(right + ' details')
      .filter({ has: p.locator('summary').filter({ hasText: text }) })
      .first();
    if (!(await part.evaluate((el) => el.open))) await part.locator('summary').first().click();
  };
  await sample();
  const d = await behavior(),
    first = d.states[0],
    distance = d.behaviorInputs.find((i) => i.kind === 'number');
  const heard = d.behaviorInputs[0];
  await expand('进入步骤');
  await cmd('stepAdd', 'enter', right);
  await form({ kind: 'set', inputId: distance.id, value: 2 });
  await cmd('stepAdd', 'enter', right);
  await form({ kind: 'emit', inputId: heard.id });
  const added = (await behavior()).behaviorSteps.filter((a) => a.when === 'enter');
  assert.deepEqual(
    added.map((a) => a.kind),
    ['set', 'emit']
  );
  await cmd('stepUp', added[1].id, right);
  assert.equal((await behavior()).behaviorSteps.find((a) => a.id === added[1].id).order, 1);
  await cmd('bottom', 'run', tools);
  assert.equal((await status()).live, '巡逻');
  assert.match(await p.innerText(bottom), /下一步发出「听见异响」/);
  await cmd('step');
  assert.equal((await status()).live, '调查');
  assert.match((await status()).reason, /2.*10/);
  assert.match(await p.innerText(bottom), /沿路线巡游（未执行）/);
  await cmd('due');
  assert.equal((await status()).time, 5);
  assert.equal((await status()).live, '返回');
  await cmd('closeBottom');
  assert.equal((await behavior()).behaviorInputs.find((a) => a.id === distance.id).value, 6);
  console.log('PASS step creation, order, emitted event, temporary assignment, named action and timeout');
  await input('initial').uncheck();
  assert(!(await status()).live);
  await drawer('checks');
  assert.match(await p.innerText(bottom), /选择一个初始状态/);
  await cmd('fixInitial', null, bottom);
  await form({ initial: first.id });
  assert.equal((await behavior()).machines[0].initialId, first.id);
  await input('final').check();
  await input('checkScope', bottom).selectOption('all');
  await input('checkPlan', bottom).selectOption(d.behaviorPlans[0].id);
  await input('category', bottom).selectOption('状态机结构');
  await cmd('reviewAll', null, bottom);
  await form({ status: 'ignore', reason: '测试终止路径' });
  assert.equal((await behavior()).behaviorReviews.length, 5);
  await cmd('handled');
  assert.match(await p.innerText(bottom), /测试终止路径/);
  await cmd('reviewAll', null, bottom);
  assert.equal((await behavior()).behaviorReviews.length, 0);
  await cmd('handled');
  await cmd('jumpCheck', null, bottom);
  assert.deepEqual((await status()).selected, ['巡逻']);
  await input('final').uncheck();
  assert.match(await p.innerText(bottom), /没有待处理/);
  await cmd('closeBottom');
  console.log(
    'PASS live check, preview fix, plan and category filters, batch review and restore, locate and correct'
  );
  await expand('显示与引用');
  await input('locked').check();
  const positions = await behavior();
  await cmd('layout', null, tools);
  await cmd('arrange', 'all', '.sb-menu');
  assert.equal((await behavior()).states[0].x, positions.states[0].x);
  await cmd('layout', null, tools);
  await cmd('addMark', 'bookmark', '.sb-menu');
  await form({ value: '第一次调查' });
  const mark = (await behavior()).behaviorMarks[0];
  assert.equal(mark.kind, 'bookmark');
  await cmd('tab', 'outline', left);
  await cmd('mark', mark.id, left);
  assert.equal((await status()).pose.z, mark.zoom);
  await cmd('tab', 'plans', left);
  await cmd('newMachine', null, left);
  await form({ value: '夜间警戒' });
  const extra = (await behavior()).machines[1];
  await cmd('machine', d.machines[0].id, left);
  assert.equal((await status()).machine, '沉船外巡逻');
  await locator('back').click();
  assert.equal((await status()).machine, extra.name);
  await reloadHere();
  assert.equal((await status()).machine, extra.name);
  assert.equal((await behavior()).behaviorMarks[0].name, mark.name);
  console.log('PASS lock, arrange, bookmark, second machine, navigation and reopen');
  await done();
});
