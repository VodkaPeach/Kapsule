'use strict';
const { assert, open, suite, upload } = require('./support/behavior.cjs');
const { X, ship } = require('./support/level-model.cjs');
const { activate, reload } = require('./foundation.cjs');

suite(async browser => {
  const { p, ld, state, done } = await open(browser);
  const raw = X.preview(ship(), window.SB.ship()).result;
  const point = raw.levelDesign.objects.find(o => o.name === '巡游鱼 02');
  const fish = raw.items.find(i => i.id === point.capsuleId);
  fish.tags = ['海底生物'];
  fish.notes = '每次氧气耗尽后允许紧急上浮';
  raw.items.push({ ...fish, tags: ['海底生物园'], notes: '', id: 'other-fish' });
  raw.instances.push({ id: 'a', capsuleId: fish.id, x: 120, y: 100 },
    { id: 'b', capsuleId: fish.id, x: 740, y: 240, roleTag: '货舱守卫' });
  Object.assign(point, { hidden: true, locked: true });
  for (let n = 1; n <= 65; n++) raw.levelDesign.objects.push({
    ...point, id: 'supply-' + n, name: '潜水补给点 ' + String(n).padStart(2,'0'), x: point.x + n / 10,
    hidden: false, locked: false
  });
  await upload(p, raw);
  await p.getByText(/已打开工程文件/).waitFor();
  const search = async q => {
    if (!await p.isVisible('#ia-panel')) await p.click('#ia-search');
    await p.fill('#ia-query', q);
    await p.waitForSelector('#ia-count[data-complete=true]');
  };
  const hits = p.locator('#ia-results [data-hit]');
  const total = async n => assert.equal(await p.getAttribute('#ia-count','data-total'), String(n));
  await search('＃海底生物');
  await total(1);
  for (const width of [1440, 390, 320]) {
    await p.setViewportSize({width,height:780});
    assert(await hits.first().locator('.ia-hit-copy').evaluate(el => el.clientWidth > 95 && el.clientHeight < 145));
  }
  await p.setViewportSize({width: 1440,height:900});
  assert.match(await hits.first().innerText(), new RegExp(fish.title));
  await search('"' + fish.title + '"');
  assert.equal(await p.locator('[data-hit][data-kind=items]').count(), 2);
  await search('紧急上浮');
  await total(0);
  await p.check('#ia-full');
  await p.waitForSelector('#ia-count[data-complete=true]');
  await total(1);
  assert.match(await hits.first().innerText(), /紧急上浮/);
  await p.uncheck('#ia-full');
  await search('cc qsbjd');
  await total(65);
  assert.equal(await hits.count(), 50);
  await p.click('#ia-more');
  assert.equal(await hits.count(), 65);
  await p.fill('#ia-query','qianshuibujidian');
  await p.fill('#ia-query','沉船 巡游鱼 02');
  await p.waitForSelector('#ia-count[data-complete=true]');
  assert.match(await hits.first().innerText(), /巡游鱼 02/);
  await hits.first().click();
  assert.equal((await ld.selected())[0].id, point.id);
  assert((await ld.selected())[0].locked);
  await p.click('#ia-back');
  assert(await p.isVisible('#graph-area'));
  console.log('PASS 搜索全角标签、同名身份、正文、首字母、批次、改词取消、临时显示和返回');

  await p.setViewportSize({width: 1140, height: 610});
  await search('潜水补给点');
  await p.selectOption('#ia-scope', 'level');
  await p.waitForSelector('#ia-count[data-complete=true]');
  await p.selectOption('#ia-sort', 'group');
  await p.waitForSelector('#ia-count[data-complete=true]');
  await total(65);
  await hits.first().click();
  for (let i = 1; i <= 20; i++) {
    if (i > 1) await p.click('#ia-next-hit');
    assert.equal((await ld.selected())[0].id, 'supply-' + i);
    assert.match(await p.innerText('#ia-checks'), new RegExp(i + ' / 65'));
    if (i === 13) {
      await p.click('#ia-return-hits');
      assert.equal(await p.inputValue('#ia-query'),'潜水补给点');
      assert.equal(await p.inputValue('#ia-scope'),'level');
      assert.equal(await p.inputValue('#ia-sort'),'group');
      assert(await p.locator('#ia-body').evaluate(el => el.scrollTop > 0));
      assert.equal(await p.getAttribute('.ia-point','data-hit'),'12');
      await p.keyboard.press('Enter');
    }
  }
  await p.click('#ia-back');
  assert.equal((await ld.selected())[0].id, 'supply-19');
  assert.match(await p.innerText('#ia-checks'), /19 \/ 65/);
  await p.click('#ia-prev-hit');
  assert.equal((await ld.selected())[0].id, 'supply-18');
  assert(await p.isDisabled('#ia-forward'));
  await p.click('#ia-return-hits');
  await p.click('#ia-more');
  await hits.last().click();
  assert.equal((await ld.selected())[0].id, 'supply-65');
  assert(await p.isDisabled('#ia-next-hit'));
  await p.click('#ia-stop-check');
  assert(await p.isHidden('#ia-checks'));
  console.log('PASS 连查 20 处、保留第 13 项和列表位置、后退前进、定位到最后一个结果');
  await search('潜水补给点');
  await hits.first().click();
  const first = (await ld.selected())[0];
  await p.click('#ia-next-hit');
  const removed = (await ld.selected())[0];
  await p.focus('#ld-board');
  await p.keyboard.press('Delete');
  assert(!(await state()).levelDesign.objects.some(o => o.id === removed.id));
  await p.click('#ia-back');
  assert.equal((await ld.selected())[0].id, first.id);
  await p.click('#ia-next-hit');
  await p.waitForFunction(() => document.querySelector('#ia-number').textContent.startsWith('3 /'));
  assert(![first.id, removed.id].includes((await ld.selected())[0].id));
  await p.click('#btn-undo');
  await p.click('#ia-prev-hit');
  await p.waitForFunction(() => document.querySelector('#ia-number').textContent.startsWith('2 /'));
  assert.equal((await ld.selected())[0].id, removed.id);
  await ld.prop('name','补给点已改称 · 新月');
  await search('补给点已改称');
  await total(1);
  await p.click('#ia-close');
  await p.click('#ia-stop-check');
  console.log('PASS 逐项检查提示并跳过已删除目标，撤销恢复原身份，改名后马上可查');

  await activate(p, 'graph');
  await search('#海底生物');
  await p.click('[data-expand-hit]');
  assert.match(await p.innerText('#ia-results'), /关卡设计 · 69 处/);
  await p.click('[data-hits-area=graph] summary');
  await p.locator('[data-hit-ref]').filter({hasText: '货舱守卫'}).click();
  assert(await p.isVisible('.capsule-node[data-node-id="b"].is-selected'));
  await p.click('#ia-return-hits');
  assert(await p.isVisible('[data-hits-area=graph] [data-hit-ref]'));
  await search('货舱守卫');
  await total(1);
  await hits.first().click();
  assert(await p.isVisible('.capsule-node[data-node-id="b"].is-selected'));
  await reload(p);
  assert(await p.isHidden('#ia-checks'));
  console.log('PASS 同一胶囊按工作区汇总引用，展开定位和实例别名直达，重开清空临时搜索');
  await done();
});
