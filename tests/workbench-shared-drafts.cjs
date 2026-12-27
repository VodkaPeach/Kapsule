'use strict';
const {
  splitProject,
  suite,
  assert,
  activate,
  reload,
  saved,
  download,
  edit,
  ready
} = require('./support/split.cjs');
suite(async (browser) => {
  const { p, pane, beside, state, focus, done } = await splitProject(browser, {
    viewport: { width: 2340, height: 1030 }
  });
  await activate(p, 'graph');
  await beside('economy');
  const initial = await state(),
    cap = initial.items.find((r) => r.title === '打捞遗物' && r.attrs.length);
  const selected = async () => (await state()).items.find((r) => r.id === cap.id);
  await p.click(`.pool-capsule[data-item-id="${cap.id}"]`);
  await p.click('#ec-left [data-ec=category][data-id=items]');
  await p.locator(`#ec-left .ec-capsule[data-item="${cap.id}"] [data-ec=pick]`).first().click();
  const ec = pane('economy'),
    graph = pane('graph'),
    other = ec.locator('#ec-form [name=title]'),
    title = graph.locator('#cap-title');
  const graphValue = graph.locator('.attr-val-input').first();
  const buttons = (side, field, act) => side.locator(`[data-shared-field="${field}"] [data-shared="${act}"]`);
  await other.fill('蓝瓷碗');
  await buttons(graph, 'title', 'return').waitFor();
  assert.equal(await title.inputValue(), cap.title);
  await buttons(graph, 'title', 'return').click();
  assert(await other.evaluate((el) => el === document.activeElement));
  await buttons(graph, 'title', 'take').click();
  assert.equal(await title.inputValue(), '蓝瓷碗');
  assert.equal(await focus(), 'graph');
  await title.fill('蓝釉瓷碗');
  assert.equal((await selected()).title, cap.title);
  assert.match(await p.innerText('#ia-drafts'), /1/);
  await ec.locator('#ec-form [name=attr0]').fill('302');
  assert.equal((await selected()).attrs[0].value, cap.attrs[0].value);
  await buttons(graph, 'title', 'apply').click();
  assert.equal((await selected()).title, '蓝釉瓷碗');
  assert.equal(await other.inputValue(), '蓝釉瓷碗');
  assert.equal(await ec.locator('[name=attr0]').inputValue(), '302');
  await buttons(graph, 'attr0', 'take').click();
  await graphValue.fill('309');
  await buttons(ec, 'attr0', 'return').click();
  assert(await graphValue.evaluate((el) => el === document.activeElement));
  await buttons(ec, 'attr0', 'take').click();
  assert.equal(await ec.locator('[name=attr0]').inputValue(), '309');
  await edit(p, '#cap-summary', '左舷的残骸');
  assert.equal(await ec.locator('[name=attr0]').inputValue(), '309');
  assert.equal((await selected()).summary, '左舷的残骸');
  await ec.locator('#ec-form [type=submit]').click();
  assert.equal((await selected()).attrs[0].value, '309');
  assert.equal(await graphValue.inputValue(), '309');
  assert.equal((await selected()).summary, '左舷的残骸');
  assert(await p.isHidden('#ia-drafts'));
  await other.fill('仅本机');
  await buttons(graph, 'title', 'take').click();
  await title.fill('待复核瓷片');
  assert(!JSON.stringify(await download(p)).includes('待复核瓷片'));
  await reload(p);
  await buttons(graph, 'title', 'apply').waitFor();
  assert.equal(await title.inputValue(), '待复核瓷片');
  assert.equal((await selected()).title, '蓝釉瓷碗');
  await buttons(graph, 'title', 'discard').click();
  assert.equal(await title.inputValue(), '蓝釉瓷碗');
  assert(await p.isHidden('#ia-drafts'));
  console.log('PASS 数值和画布共用一份胶囊字段草稿，双向跳转与接续、按字段分别提交、重开恢复、不随工程导出');
  await done();
});
