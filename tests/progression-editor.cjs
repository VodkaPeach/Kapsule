const { open, suite, assert, saved, reload, upload, download } = require('./support/progression.cjs');
async function editor(b) {
  const {
    page: p,
    context,
    activate,
    cmd,
    node,
    cap,
    field,
    sample,
    state,
    point,
    drag,
    form,
    ok,
    cancel,
    close
  } = await open(b);
  const initial = await state();
  await cmd('sample');
  await p.click('[data-io=close]');
  assert.deepEqual(await state(), initial);
  await sample();
  const start = await state();
  assert.equal(start.progression.growthGraphs.length, 3);
  const cutter = start.items.find((n) => n.title === '切割器');
  const gear = () => p.locator('.pg-node[aria-label=获得切割器]');
  await gear().click();
  assert.equal(await p.inputValue('[data-field=price]'), '10');
  await p.fill('[data-field=price]', '12');
  await cmd('rule', 'effect', '#pg-right'); // The blur must not swallow the click.
  await form().waitFor();
  await cancel();
  assert.equal((await state()).progression.growthCosts[0].amount, 12);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, start.progression);
  await p.click('#btn-redo');
  assert.equal(await p.inputValue('[data-field=price]'), '12');
  await p.click('#btn-undo');
  await p.addStyleTag({ content: '.brand,.brand-block{visibility:hidden}' });
  await field('#pg-right [data-field=name]', '取得破拆工具');
  await node('取得破拆工具').waitFor();
  assert.equal((await state()).items.find((i) => i.id === cutter.id).title, cutter.title);
  assert.equal(await node('解锁切割器图纸').count(), 1);
  await p.selectOption('[data-field=graph]', { label: '沉船区域解锁' });
  await node('开放货舱探索').click();
  assert.match(await p.innerText('#pg-right'), /取得破拆工具/);
  assert.match(await p.innerText('#pg-right'), /待解析/);
  await cmd('jump', undefined, '#pg-right');
  await node('取得破拆工具').waitFor();
  await cmd('back');
  await node('开放货舱探索').waitFor();
  await p.selectOption('[data-field=graph]', { label: '装备科技树' });
  await cmd('fit', undefined, '#pg-status');
  const original = await state();
  const board = '#pg-board';
  await drag(await point(cap('切割器')), await point(board, 0.34, 0.78));
  await node('切割器').waitFor();
  const next = await state(),
    added = next.progression.growthItems.at(-1);
  assert.equal(added.capsuleId, cutter.id);
  assert.equal(next.progression.growthItems.filter((r) => r.capsuleId === cutter.id).length, 3);
  await drag(await point(node('基础工程学').locator('.pg-out')), await point(node('切割器')));
  const linked = await state();
  assert.equal(linked.progression.growthConditions.length, original.progression.growthConditions.length + 1);
  assert.equal(linked.progression.growthConditions.at(-1).targetId, linked.progression.growthItems[0].id);
  await drag(await point(cap('废金属')), await point('[data-drop=cost]'));
  await form().locator('[name=amount]').fill('10');
  await ok();
  assert.equal((await state()).progression.growthCosts.at(-1).amount, 10);
  await drag(await point(cap('切割器')), await point('[data-drop=effect]'));
  assert.equal(await form().locator('[name=kind]').inputValue(), 'resource');
  await ok();
  const beforeMove = await state(),
    pt = await point(node('切割器'));
  await drag(pt, [pt[0] + 65, pt[1] - 30]);
  assert.notEqual((await state()).progression.growthItems.at(-1).x, added.x);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, beforeMove.progression);
  await cmd('remove');
  await cancel();
  assert.deepEqual((await state()).progression, beforeMove.progression);
  await cmd('remove');
  await ok();
  const after = await state();
  for (const k of ['items', 'instances', 'systems', 'edges', 'cycle', 'levelDesign'])
    assert.deepEqual(after[k], original[k]);
  for (const k of ['growthConditions', 'growthEffects', 'growthCosts', 'growthItems', 'growthPaths'])
    assert.deepEqual(after.progression[k], original.progression[k]);
  await node('取得破拆工具').click();
  await cmd('remove');
  assert.match(await form().innerText(), /沉船区域解锁/);
  await ok();
  const detached = await state();
  assert(detached.progression.growthConditions.some((c) => c.pending?.name === '取得破拆工具'));
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, after.progression);
  await saved(p);
  // WebKit refuses file: navigation when offline. Intercept HTTP(S) during reload.
  if (process.env.LD_WEBKIT) await context.route(/^https?:/, (route) => route.abort());
  else await context.setOffline(true);
  await reload(p);
  await context.setOffline(true);
  await activate();
  assert.deepEqual((await state()).progression, after.progression);
  const out = await download(p);
  assert.deepEqual(out.progression, after.progression);
  if (process.env.LD_WEBKIT) await context.setOffline(false);
  await upload(p, out);
  await p.getByText(/已打开工程文件/).waitFor();
  assert.deepEqual((await state()).progression, after.progression);
  await close();
  console.log(
    'PASS graph edit, focus handoff, rename blind test, matching, drag ports, costs, effects, undo, removal and detached JSON reload'
  );
}
async function manage(b) {
  const { page: p, cmd, field, form, ok, state, apply, close } = await open(b);
  await cmd('new');
  await form().locator('[name=name]').fill('潜水员');
  await ok();
  for (const title of ['基础工程学', '切割器', '废金属']) {
    await cmd('makeCapsule');
    await form().locator('[name=title]').fill(title);
    await ok();
  }
  await cmd('generate');
  const f = form();
  await f.locator('label').filter({ hasText: '基础工程学' }).locator('input').check();
  await f.locator('label').filter({ hasText: '切割器' }).locator('input').check();
  await ok();
  await apply();
  const created = await state();
  assert.equal(created.items.length, 3);
  assert.equal(created.progression.growthItems.length, 2);
  assert.equal(created.progression.growthConditions.length, 1);
  assert.equal(await p.inputValue('[data-field=graph]'), created.progression.growthGraphs.at(-1).id);
  await p.keyboard.press('Control+a');
  await cmd('align', 'align-x');
  const aligned = (await state()).progression.growthItems;
  assert.equal(aligned[0].x, aligned[1].x);
  await p.click('#btn-undo');
  await cmd('manage');
  await cmd('view', undefined, '.pg-manager');
  await cmd('duplicateGraph', created.progression.growthGraphs[1].id, '.pg-manager');
  await ok();
  let copy = await state();
  assert.equal(copy.progression.growthGraphs.length, 3);
  assert.equal(copy.items.length, 3);
  assert.equal(copy.progression.growthConditions.at(-1).targetId, copy.progression.growthItems[2].id);
  const id = copy.progression.growthGraphs.at(-1).id;
  await cmd('settings', id, '.pg-manager');
  await form().locator('[name=folder]').fill('研发');
  await form().locator('[name=tags]').fill('技能，装备');
  await ok();
  const card = p.locator('[data-graph-id="' + id + '"]');
  assert.match(await card.innerText(), /技能 · 装备/);
  await card.locator('[name=pick]').check();
  await cmd('bulk', undefined, '.pg-manager');
  await form().locator('[name=status]').selectOption('ready');
  await ok();
  assert.match(await card.innerText(), /已确认/);
  await cmd('remove', id, '.pg-manager');
  await ok();
  assert.equal((await state()).progression.growthGraphs.length, 2);
  await cmd('close', undefined, '.pg-manager');
  await p.click('#btn-undo');
  assert.equal((await state()).progression.growthGraphs.length, 3);
  await cmd('ai');
  await p.check('#exchange [name=context]');
  assert.match(await p.inputValue('#exchange textarea'), /基础工程学/);
  assert.match(await p.inputValue('#exchange textarea'), /growthEffects/);
  await p.click('[data-io=close]');
  const beforeTemplate = await state();
  await cmd('new');
  await form().locator('[name=name]').fill('材料科技');
  await form().locator('[name=template]').selectOption('tech');
  await ok();
  const tmpl = (await state()).progression;
  assert.equal(tmpl.growthGraphs.at(-1).name, '材料科技');
  assert.equal(tmpl.growthItems.length, beforeTemplate.progression.growthItems.length + 3);
  assert(tmpl.growthConditions.slice(-2).every((c) => c.targetId === tmpl.growthItems.at(-3).id));
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, beforeTemplate.progression);
  await close();
  console.log(
    'PASS creation from existing capsules, generated links, graph duplication, management, batch operations and AI context'
  );
}
suite(async (b) => {
  await editor(b);
  await manage(b);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
