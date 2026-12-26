const { suite, open, assert } = require('./support/progression.cjs');
suite(async (b) => {
  const { page: p, sample, cmd, form, ok, cancel, close, node, state } = await open(b);
  await sample();
  const root = '.pg-sim-manager',
    dialog = 'dialog[open]';
  const cat = (k) => p.selectOption(root + ' [name=walkCategory]', k);
  const list = async (k) => (await state()).progression[k];
  const select = (k, v) =>
    form()
      .locator('[name=' + k + ']')
      .selectOption(v);
  const fill = (k, v) =>
    form()
      .locator('[name=' + k + ']')
      .fill(String(v));
  const go = (k, id) => cmd(k, id, root);
  const submit = async () => {
    const f = form(),
      count = await p.locator('dialog[open]').count();
    await ok();
    if ((await p.locator('dialog[open]').count()) >= count) throw Error(await f.innerText());
  };
  await cmd('walk');
  await cmd('design');
  await go('copy');
  let profiles = await list('growthProfiles');
  assert.equal(profiles.length, 4);
  assert.equal((await list('growthSeeds')).filter((r) => r.profileId === profiles.at(-1).id).length, 4);
  await go('edit', profiles.at(-1).id);
  await fill('name', '试验下潜');
  await form().locator('[name=members]').first().check();
  await submit();
  await go('add');
  await select('kind', 'xp');
  await fill('amount', 230);
  await submit();
  assert.equal((await list('growthSeeds')).at(-1).kind, 'xp');
  await go('up', (await list('growthSeeds')).at(-1).id);
  assert.equal((await list('growthSeeds')).at(-2).kind, 'xp');
  await cat('growthPlans');
  await go('new');
  await fill('name', '下潜步骤');
  await select('profileId', profiles.at(-1).id);
  await submit();
  await go('add');
  await select('kind', 'start');
  await submit();
  await go('add');
  await select('kind', 'gainXp');
  await fill('amount', 80);
  await submit();
  await go('add');
  await select('kind', 'end');
  await select('outcome', 'death');
  await submit();
  await go('add');
  await select('kind', 'respec');
  await select('scope', 'graph');
  await submit();
  assert.equal((await list('growthSteps')).at(-1).targetId, (await list('growthGraphs'))[0].id);
  await cat('growthSubjects');
  await go('new');
  await fill('name', '备用潜水员');
  await submit();
  await cat('growthOutcomes');
  await go('new');
  await fill('name', '返港');
  await submit();
  const outcome = (await list('growthOutcomes')).at(-1).id;
  await cat('growthSettlements');
  await go('new');
  await select('outcome', outcome);
  await select('target', 'track');
  await select('mode', 'ratio');
  await fill('amount', 40);
  await submit();
  const rule = (await list('growthSettlements')).at(-1);
  assert.equal(rule.outcome, outcome);
  assert.equal(rule.amount, 40);
  assert.equal(rule.targetId, (await list('growthTracks'))[0].id);
  await cat('growthRetentions');
  await go('new');
  await select('kind', 'holding');
  await select('retention', 'run');
  await submit();
  await cat('growthRespecs');
  await go('new');
  await fill('name', '付费洗点');
  await select('gate', 'fee');
  await fill('fee', 2);
  await select('refund', 'ratio');
  await fill('amount', 75);
  await submit();
  const rep = (await list('growthRespecs')).at(-1);
  assert.equal(rep.fee, 2);
  assert.equal(rep.amount, 75);
  await go('add');
  await select('refund', 'fixed');
  await fill('amount', 1);
  await submit();
  assert.equal((await list('growthRefunds')).at(-1).respecId, rep.id);
  await cat('growthResets');
  await go('new');
  await fill('name', '保留图纸');
  await select('scope', 'graph');
  await form().locator('[name=keepIds]').nth(1).check();
  await submit();
  assert.equal((await list('growthResets')).at(-1).keepIds.length, 1);
  await go('close');
  await cancel();
  console.log(
    'PASS authoring, duplicating and ordering profiles, actors, plan operations, custom endings, refunds and named resets'
  );
  await node('获得切割器').click();
  await cmd('rule', 'effect', '#pg-right');
  await select('kind', 'resource');
  await select('target', (await state()).items.find((r) => r.title === '技能点').id);
  await select('policy', 'condition');
  await select('requirePathId', (await list('growthPaths'))[0].id);
  await select('retention', 'permanent');
  await submit();
  const gift = (await list('growthEffects')).at(-1);
  assert.equal(gift.policy, 'condition');
  assert.equal(gift.retention, 'permanent');
  await p.click('#btn-undo');
  await cmd('walk');
  await select('source', 'plan');
  await select('key', { label: '救援与专精改选' });
  await ok();
  for (let i = 0; i < 3; i++) {
    await cmd('walkNext');
    await ok();
  }
  assert.match(await p.innerText('#pg-right'), /原价 4，实付 2/);
  await cmd('walkNext');
  assert.match(await form().innerText(), /释放 1 个名额[\s\S]*实付 2，退 2[\s\S]*165 → 110/);
  await cancel();
  assert.match(await p.innerText('#pg-left'), /165米/);
  await cmd('walkNext');
  await ok();
  assert.match(await p.innerText('#pg-left'), /110米/);
  await cmd('walkBack');
  assert.match(await p.innerText('#pg-left'), /165米/);
  await cmd('walkRespec', undefined, '#pg-right');
  await ok();
  assert.match(await form().innerText(), /实付 2，退 2/);
  await ok();
  await cmd('walkAct');
  await select('kind', 'manual');
  await fill('key', '船长确认');
  await select('truth', 'yes');
  await ok();
  await ok();
  assert.match(await p.innerText('#pg-left'), /船长确认/);
  await cmd('walkSave');
  await ok();
  await cmd('walkLeave');
  await cmd('walk');
  await cmd('history', undefined, dialog);
  await go('read');
  await cmd('resume', undefined, dialog);
  assert.match(await p.innerText('#pg-left'), /船长确认/);
  await close();
  console.log(
    'PASS reward policy, multi-path play, atomic change and undo, respec, judgment and frozen history resume'
  );
});
