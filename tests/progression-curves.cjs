const { open, suite, assert, saved, reload } = require('./support/progression.cjs');
async function curves(b) {
  const { page: p, cmd, form, ok, cancel, sample, point, drag, state, close } = await open(b);
  await sample();
  const base = (await state()).progression;
  const choose = (label) => p.locator('#pg-other [data-field=curve]').selectOption({ label });
  const cell = (l) => p.locator('[data-field=curveValue][data-key="' + l + '"]');
  const edit = async (l, value) => {
    await cell(l).fill(String(value));
    await cell(l).press('Tab');
  };
  await cmd('view', 'curves');
  assert.equal(await p.locator('.pg-values tbody tr').count(), 100);
  await p.fill('[name=curveIncome]', '100');
  await p.locator('[name=curveIncome]').press('Tab');
  assert.match(await p.innerText('.pg-curve-totals'), /2575/);
  await cmd('overlay');
  await form().locator('[name=compare]').last().check();
  await form().locator('[name=benefit]').selectOption({ label: '氧气储量增益' });
  await ok();
  assert.equal(await p.locator('#pg-other [data-line]').count(), 2);
  assert.match(await p.innerText('.pg-curve'), /归一/);
  await choose('装备强化成本');
  await edit(5, 17);
  assert.match(await form().innerText(), /氧气瓶强化[\s\S]*已独立配置[\s\S]*深潜装备升级[\s\S]*18 → 17/);
  await cancel();
  assert.deepEqual((await state()).progression, base);
  await edit(5, 17);
  await ok();
  assert.equal((await state()).progression.growthCurves[1].overrides[5], 17);
  await cmd('inheritValue', '5');
  await ok();
  assert.deepEqual((await state()).progression.growthCurves, base.growthCurves);
  await cmd('pasteCurve');
  await form().locator('[name=from]').fill('3');
  await form().locator('textarea').fill('3\t12.3\n4\t14');
  await ok();
  await ok();
  assert.equal(await cell(3).inputValue(), '13');
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression.growthCurves, base.growthCurves);
  await choose('氧气储量增益');
  const target = p.locator('#pg-other circle[data-dot="5"]'),
    q = await point(target);
  await drag(q, [q[0], q[1] - 35]);
  await form().waitFor();
  assert.match(await form().innerText(), /氧气瓶强化/);
  await ok();
  assert(+(await cell(5).inputValue()) > 55);
  await p.click('#btn-undo');
  assert.equal((await state()).progression.growthCurves[2].points[1].value, 55);
  await cmd('curveEdit', '', '#pg-other');
  const f = form();
  await f.locator('[name=name]').fill('下潜循环');
  const kind = f.locator('[name=kind]');
  await kind.selectOption('formula');
  await f.locator('[name=formula]').fill('base + 奖励/0');
  await ok();
  assert.match(await form().locator('[role=alert]').innerText(), /变量/);
  await f.locator('[name=params]').fill('奖励 = 3');
  await ok();
  assert.match(await f.locator('[role=alert]').innerText(), /零/);
  await f.locator('[name=formula]').fill('base + pow(i,2) * 奖励');
  await ok();
  assert.equal(await cell(3).inputValue(), '17');
  await cmd('curveEdit', undefined, '#pg-other');
  await form().locator('[name=kind]').selectOption('segments');
  await form().locator('[name=segments]').fill('1 5 base+i\n6 10 10+i*3');
  await ok();
  assert.equal(await cell(7).inputValue(), '13');
  await cmd('curveEdit', undefined, '#pg-other');
  await form().locator('[name=kind]').selectOption('table');
  await form().locator('[name=values]').fill('1\t2\n2\t4\n3\t8');
  await ok();
  assert.equal(await cell(3).inputValue(), '8');
  await cmd('curveCopy', undefined, '#pg-right');
  await ok();
  assert.equal((await state()).progression.growthCurves.length, 5);
  await cmd('curveDelete', undefined, '#pg-right');
  await ok();
  assert.equal((await state()).progression.growthCurves.length, 4);
  await close();
  console.log(
    'PASS numeric chart, income assumption, overlay, shared confirmation, paste, undo, drag, invalid formula and curve copy'
  );
}
async function ranks(b) {
  const { page: p, cmd, form, ok, cancel, sample, state, close } = await open(b);
  await sample();
  await cmd('tab', 'levels');
  const base = await state(),
    t = base.progression.growthTracks[0],
    dialog = 'dialog[open]';
  await cmd('track', t.id);
  assert.match(await p.innerText(dialog), /引用此等级体系[\s\S]*下潜前[\s\S]*走查步骤/);
  await cmd('advance', undefined, dialog);
  const log = () => p.innerText('.pg-track-result');
  assert.match(await log(), /当前 3 级[\s\S]*70 \/ 200[\s\S]*2 技能点/);
  await cmd('reset', undefined, dialog);
  assert.match(await log(), /当前 1 级/);
  await cmd('add', undefined, dialog);
  await form().locator('[name=capsuleId]').selectOption({ label: '金币' });
  await form().locator('[name=at]').fill('3');
  await form().locator('[name=amount]').fill('12');
  await ok();
  await cmd('advance', undefined, dialog);
  assert.match(await log(), /12 金币/);
  await cmd('edit', undefined, dialog);
  await form().locator('[name=max]').fill('3');
  await form().locator('[name=overflow]').selectOption('convert');
  await form().locator('[name=overflowId]').selectOption({ label: '金币' });
  await ok();
  await cmd('advance', undefined, dialog);
  assert.match(await log(), /82 金币/);
  await cmd('duplicate', undefined, dialog);
  await ok();
  await cmd('close', undefined, dialog);
  const copied = await state();
  assert.equal(copied.progression.growthTracks.length, 3);
  assert.equal(copied.progression.growthRewards.length, 4);
  await cmd('track', '', '#pg-left');
  await form().locator('[name=name]').fill('工程熟练度');
  await form().locator('[name=mode]').selectOption('direct');
  await ok();
  await cmd('advance', undefined, dialog);
  assert.match(await log(), /当前 2 级/);
  await cmd('close', undefined, dialog);
  await cmd('statTest');
  const put = (name, l) => p.fill('.pg-stat-trial [aria-label="' + name + '"]', String(l));
  await put('基础工程学', 1);
  await put('深潜装备升级', 1);
  await put('学会水下切割', 1);
  assert.match(await p.innerText('.pg-stat-results'), /138\s*米/);
  await put('基础工程学', 0);
  await put('勘探专精', 1);
  assert.match(await p.innerText('.pg-stat-results'), /187\s*米/);
  await cmd('close', undefined, dialog);
  await cmd('stat', base.progression.growthStats[0].id);
  await form().locator('[name=unit]').fill('分钟');
  await ok();
  assert.match(await form().locator('[role=alert]').innerText(), /单位不一致/);
  await cancel();
  await cmd('stat', '', '#pg-left');
  await form().locator('[name=capsuleId]').selectOption({ label: '切割器' });
  assert.equal(await form().locator('[name=name]').inputValue(), '切割深度');
  await ok();
  assert.equal((await state()).progression.growthStats.at(-1).unit, '厘米');
  assert.deepEqual((await state()).items, base.items);
  await close();
  console.log(
    'PASS independent levels, overflow conversion, per-level rewards, copying, traces and typed capsule source'
  );
}
async function levels(b) {
  const { page: p, cmd, form, ok, cancel, sample, state, node, close } = await open(b);
  await sample();
  const initial = await state(),
    d = initial.progression,
    tank = d.growthItems.find((n) => n.name === '氧气瓶强化');
  await node(tank.name).click();
  await cmd('tiers', tank.id);
  await cmd('tier', '5');
  assert.match(await p.innerText('#pg-right'), /深海探索认证/);
  await cmd('filterTiers');
  await form().locator('[name=marks]').check();
  await ok();
  assert.equal(await p.locator('button.pg-tier').count(), 1);
  await cmd('filterTiers');
  await form().locator('button[value=reset]').click();
  await cmd('tier', '5');
  assert.equal(await p.locator('#pg-right [data-field=price]').inputValue(), '1');
  await cmd('tryPath');
  await p.locator('dialog [aria-label=深海探索认证]').selectOption('yes');
  await p.fill('dialog [aria-label=潜水员等级]', '3');
  assert.match(await p.innerText('.pg-trial'), /已满足前置条件[\s\S]*稀有核心 还差 1/);
  await cmd('close', undefined, 'dialog');
  await cmd('tier', '3');
  await cmd('tierEdit', '3');
  await form().locator('[name=custom][value=paths]').check();
  await form().locator('[name=custom][value=effects]').check();
  await form().locator('[name=breakpoint]').check();
  await ok();
  await cmd('newPath');
  await form().locator('[name=name]').fill('深海补给');
  await ok();
  await cmd('rule', 'cost');
  await form().locator('[name=target]').selectOption({ label: '废金属' });
  await form().locator('[name=curveId]').selectOption({ label: '装备强化成本' });
  await form().locator('details summary').click();
  await form().locator('[name=overrides]').fill('3 = 14');
  await ok();
  assert.equal(await p.locator('[data-field=price]').inputValue(), '14');
  await cmd('rule', 'condition');
  await form().locator('[name=kind]').selectOption('rank');
  await form().locator('[name=target]').selectOption({ label: '潜水员等级' });
  await form().locator('[name=amount]').fill('3');
  await ok();
  await cmd('rule', 'effect');
  await form().locator('[name=kind]').selectOption('stat');
  await form().locator('[name=factKey]').fill('承压深度');
  await form().locator('[name=statOp]').selectOption('percent');
  await ok();
  const customized = (await state()).progression;
  assert(customized.growthEffects.some((r) => r.at === 3 && r.statOp === 'percent'));
  assert.equal(customized.growthPaths.filter((p) => p.at === 3).length, 2);
  assert(customized.growthConditions.some((r) => r.at === 3 && r.kind === 'rank'));
  await cmd('tier', '4');
  assert.equal(await p.locator('[data-field=price]').inputValue(), '10');
  await cmd('rule', 'condition');
  assert(await form().locator('[name=custom][value=conditions]').isChecked());
  await cancel();
  await cmd('tier', '3');
  await cmd('tierEdit', '3');
  await form().locator('[name=custom][value=paths]').uncheck();
  for (const v of ['costs', 'conditions', 'effects'])
    await form()
      .locator('[value=' + v + ']')
      .uncheck();
  await form().locator('[name=breakpoint]').uncheck();
  await ok();
  const reset = (await state()).progression;
  for (const k of ['growthConditions', 'growthPaths', 'growthCosts', 'growthTiers', 'growthEffects'])
    assert.deepEqual(reset[k], d[k]);
  await cmd('upgrade', tank.id);
  await form().locator('[name=custom][value=maxLevel]').check();
  await form().locator('[name=maxLevel]').fill('7');
  await ok();
  await cmd('shared', tank.ruleId, '#pg-right');
  await form().locator('[name=maxLevel]').fill('12');
  await ok();
  assert.match(await form().innerText(), /氧气瓶强化[\s\S]*已覆盖[\s\S]*深潜装备升级[\s\S]*10 → 12/);
  await ok();
  assert.equal((await state()).progression.growthItems.find((t) => t.id === tank.id).maxLevel, 7);
  await cmd('upgrade', tank.id);
  await form().locator('[name=custom][value=maxLevel]').uncheck();
  await ok();
  assert.equal((await state()).progression.growthItems.find((t) => t.id === tank.id).maxLevel, undefined);
  await cmd('view', 'table');
  await p.check('[name=expandLevels]');
  const lines = p.locator('.pg-sheet tbody tr[data-id="' + tank.id + '"]');
  assert.equal(await lines.count(), 12);
  const line = (l) => p.locator('.pg-sheet tbody tr[data-id="' + tank.id + '"][data-level="' + l + '"]');
  assert.match(await line(5).innerText(), /稀有核心/);
  const amount = (l) => line(l).locator('input[data-column=amount]');
  assert.equal(await amount(3).inputValue(), '8');
  await line(3).locator('input[type=checkbox]').check();
  await line(4).locator('input[type=checkbox]').check();
  await cmd('bulkRows');
  await form().locator('[name=op]').selectOption('add');
  await form().locator('[name=value]').fill('1');
  await ok();
  assert.match(await form().innerText(), /2 处修改[\s\S]*仅覆盖本级/);
  await ok();
  assert.equal(await amount(3).inputValue(), '9');
  assert.equal(await amount(4).inputValue(), '11');
  assert.equal(await amount(5).inputValue(), '1');
  await p.click('#btn-undo');
  assert.equal(await amount(3).inputValue(), '8');
  await amount(5).fill('2');
  await amount(5).press('Enter');
  await ok();
  assert.equal(await amount(5).inputValue(), '2');
  assert.equal(await amount(4).inputValue(), '10');
  await saved(p);
  await p.evaluate(() => PG.validate(K.projectView.get()));
  await close();
  console.log(
    'PASS per-tier path, condition, cost and effect edits, touched tiers, restore, shared rule, protected cost and sheet undo'
  );
}
async function tablet(b) {
  const {
    page: p,
    at,
    form,
    sample,
    state,
    node,
    close
  } = await open(b, { viewport: { width: 390, height: 844 }, hasTouch: true });
  await sample();
  const tap = (k, v, root) => at(k, v, root).tap();
  await node('氧气瓶强化').tap();
  await tap('right');
  await tap('tiers');
  await tap('tier', '5');
  await tap('right');
  assert.match(await p.innerText('#pg-right'), /稀有核心/);
  await tap('dismiss', undefined, '#pg-right');
  await tap('left');
  await tap('tab', 'levels');
  await p.locator('#pg-left .pg-source[data-pg=curveView]').last().tap();
  assert.equal(await p.locator('circle[data-dot="5"]').count(), 1);
  await tap('pasteCurve');
  await form().locator('[name=from]').fill('5');
  await form().locator('textarea').fill('64');
  await form().locator('button[type=submit]').tap();
  assert.match(await form().innerText(), /氧气瓶强化/);
  await form().locator('button[type=submit]').tap();
  assert.equal((await state()).progression.growthCurves[2].overrides[5], 64);
  await p.setViewportSize({ width: 1024, height: 768 });
  await tap('view', 'table');
  await p.locator('input[name=expandLevels]').tap();
  assert.equal(await p.locator('.pg-sheet tbody tr').count(), 23);
  await close();
  console.log('PASS touch, breakpoint, shared curve paste and rotation into tablet sheet');
}
suite(async (b) => {
  await curves(b);
  await ranks(b);
  await levels(b);
  await tablet(b);
});
