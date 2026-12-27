'use strict';
const { suite, open, assert } = require('./support/behavior.cjs');
suite(async (browser) => {
  const { p, cmd, top, locator, input, fill, form, behavior, done, reloadHere } = await open(browser);
  const ctrl = '#sb-controls',
    chart = '#sb-chart';
  await top('newPlan');
  await form({ kind: 'tree', name: '应急排水' });
  await cmd('treeAdd', 'selector', chart);
  await form({ name: '选择处理方式' });
  await cmd('treeAdd', null, ctrl);
  await form({ type: 'action', name: '启动主泵' });
  await input('treeResult').selectOption('custom');
  await fill('chart-result', '主泵已开启');
  await cmd('treeAdd', null, ctrl);
  await form({ type: 'action', name: '启动备用泵' });
  await input('treeResult').selectOption('custom');
  await fill('chart-result', '备用泵已开启');
  const [root, first, second] = (await behavior()).behaviorNodes;
  assert(first.parentId === root.id && second.parentId === root.id);
  const dragBefore = async (a, b, vertical) => {
    const src = p.locator(chart + ' [data-sb-move][data-id="' + a + '"]'),
      dst = p.locator(chart + ' [data-sb-move][data-id="' + b + '"]');
    const box = await src.boundingBox(),
      other = await dst.boundingBox();
    if (process.env.LD_WEBKIT) return;
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await p.mouse.down();
    const x = other.x + (vertical ? other.width / 2 : 12),
      y = other.y + (vertical ? 5 : 21);
    await p.mouse.move(x, y, { steps: 12 });
    await p.mouse.move(x + 1, y);
    await p.mouse.up();
  };
  if (process.env.LD_WEBKIT) await cmd('itemMove', '-1');
  else await dragBefore(second.id, first.id, false);
  let d = await behavior();
  assert(d.behaviorNodes[2].order < d.behaviorNodes[1].order);
  await cmd('bottom', 'run', ctrl);
  await cmd('treeStep');
  assert.match(await p.innerText('#sb-bottom'), /备用泵已开启/);
  await cmd('closeBottom');
  await cmd('newMachine', null, '#sb-tabs');
  await form({ value: '水位判断', kind: 'rules' });
  await cmd('ruleColumn', 'in', chart);
  await form({ type: 'number', name: '液位' });
  await cmd('ruleColumn', null, ctrl);
  await form({ type: 'text', role: 'out', name: '指令' });
  await cmd('ruleNew', null, ctrl);
  await form({ name: '警戒水位' });
  await fill('ruleCell', '[20, 60)', chart);
  const cell = p.locator(chart + ' [name=ruleCell]').nth(1);
  await cell.fill('启动泵');
  await cell.press('Tab');
  await cmd('ruleNew', null, ctrl);
  await form({ name: '停止', fallback: true });
  await cmd('bottom', 'run', ctrl);
  await fill('ruleInput', 32, '#sb-bottom');
  await cmd('ruleTry');
  assert.match(await p.innerText('#sb-bottom'), /启动泵/);
  await cmd('closeBottom');
  await cmd('newMachine', null, '#sb-tabs');
  await form({ value: '积水报警', kind: 'sequence' });
  await cmd('actorNew', null, ctrl);
  await form({ name: '传感器' });
  await cmd('actorNew', null, ctrl);
  await form({ name: '水泵' });
  const actors = (await behavior()).behaviorActors;
  await cmd('messageNew', null, ctrl);
  await form({ name: '启动泵', fromId: actors[0].id, toId: actors[1].id });
  await input('timingMode', ctrl).selectOption('exact');
  await cmd('messageNew', null, ctrl);
  await form({ name: '间隔', kind: 'wait', duration: 2 });
  await cmd('messageNew', null, ctrl);
  await form({ name: '已排水', kind: 'return', fromId: actors[1].id, toId: actors[0].id });
  assert.match(await p.innerText(chart), /2 秒/);
  const design = await behavior();
  await reloadHere();
  assert.deepEqual(await behavior(), design);
  await cmd('switchChart', design.machines[0].id);
  assert.equal(
    await locator('chartPick', first.id, chart)
      .innerText()
      .then((s) => s.includes('启动主泵')),
    true
  );
  await done();
  console.log(
    'PASS empty project, build independent tree, reorder and evaluate, typed rule cells, timed return and reopen'
  );
});
