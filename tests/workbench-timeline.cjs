'use strict';
const { open, suite, assert, upload, reload, saved } = require('./support/behavior.cjs');
const { mixed } = require('./support/workbench.cjs');
const { edit } = require('./foundation.cjs');
function example() {
  const s = mixed(),
    { LD, PG, SB } = window;
  s.meta.title = '沉船打捞';
  const l = s.levelDesign.levels[0],
    g = s.progression.growthGraphs[0];
  const old = LD.capture(s, l.id, '初版货舱');
  old.time = Date.parse('2020-07-08T09:30:00');
  s.levelDesign.versions.push(old, LD.capture(s, l.id, '近期货舱'));
  SB.saveVersion(s, s.behavior.behaviorPlans[0].id, '初版巡游');
  s.progression.growthVersions.push(
    PG.capture(s, {
      name: '成长草案',
      scope: 'growthGraphs',
      ids: [g.id],
      version: true
    })
  );
  const { snapshots, ...data } = s;
  const time = Date.now() - 1000;
  s.snapshots = [
    { id: 'before', name: '导入前 · 关卡设计', time, autoImport: true, data: structuredClone(data) },
    { id: 'undated', name: '无日期的旧进度', data: structuredClone(data) }
  ];
  s.exchange.records.unshift({
    time,
    name: '沉船局部变更',
    workspace: 'level',
    mode: 'merge',
    layout: 'keep',
    counts: { 新增: 3 },
    snapshot: 'before'
  });
  l.name = '新版货舱';
  g.name = '导入后调整的成长图';
  return s;
}
suite(async (browser) => {
  const { p, done } = await open(browser);
  const timeline = async () => {
    await p.click('#ia-project');
    await p.click('[data-tool=timeline]');
    await p.waitForSelector('#ia-timeline');
  };
  const choose = async (name) =>
    p.locator('#ia-records [data-record]').filter({ hasText: name }).first().click();
  const state = () =>
    p.evaluate(() => {
      const s = K.projectView.get();
      return {
        title: s.meta.title,
        level: s.levelDesign.levels[0].name,
        graph: s.progression.growthGraphs[0].name,
        saves: s.snapshots?.map((x) => x.name) || [],
        versions: s.levelDesign.versions.map((x) => x.name)
      };
    });
  const s = example();
  await upload(p, s);
  await p.getByText(/已打开工程文件/).waitFor();
  await p.click('#btn-io-menu');
  await p.click('[data-action=snapshots]');
  assert.match(await p.textContent('dialog[open] [name=restore]'), /无日期的旧进度 · 未记录时间/);
  await p.keyboard.press('Escape');
  await timeline();
  await choose('无日期的旧进度');
  assert.match(await p.innerText('#ia-record'), /未记录时间/);
  await p.fill('#ia-time-until', '2030-01-01');
  assert.equal(await p.locator('#ia-records').getByText('无日期的旧进度').count(), 0);
  await p.click('#ia-time-clear');
  await p.selectOption('#ia-time-area', 'level');
  await p.selectOption('#ia-time-type', 'version');
  const rows = p.locator('#ia-records [data-record]');
  assert.equal(await rows.count(), 2);
  await p.fill('#ia-time-until', '2020-07-08');
  assert.equal(await rows.count(), 1);
  await p.fill('#ia-time-object', '不存在');
  assert.equal(await rows.count(), 0);
  await p.fill('#ia-time-object', '新版货舱');
  await choose('初版货舱');
  await p.click('[data-history=compare]');
  assert.equal(await p.inputValue('dialog[open] select[name=site]'), s.levelDesign.versions[0].id);
  p.once('dialog', (d) => d.accept());
  await p.click('dialog[open] [data-ld=restoreSite]');
  await saved(p);
  const local = await state();
  assert.equal(local.level, s.snapshots[0].data.levelDesign.levels[0].name);
  assert.equal(local.graph, '导入后调整的成长图');
  assert.match(local.versions[0], /恢复前/);
  await timeline();
  await choose('初版巡游');
  await p.click('[data-history=compare]');
  assert.match(await p.innerText('dialog[open]'), /初版巡游.*版本对照/);
  await p.keyboard.press('Escape');
  await timeline();
  await choose('成长草案');
  await p.click('[data-history=compare]');
  assert.match(await p.innerText('dialog[open]'), /成长草案/);
  await p.keyboard.press('Escape');
  await timeline();
  await choose('沉船局部变更');
  assert.match(await p.innerText('#ia-record'), /新增 3/);
  await p.click('[data-history=related]');
  assert.match(await p.innerText('#ia-record'), /所有工作区/);
  p.once('dialog', (d) => d.accept('找回旧关卡'));
  await p.click('[data-history=fork]');
  await p.waitForFunction(() => K.projectView.get().meta.title === '找回旧关卡');
  assert.notEqual((await state()).graph, local.graph);
  await p.click('#btn-projects');
  await p.locator('#project-list [data-command=open]').filter({ hasText: '沉船打捞' }).first().click();
  await p.waitForFunction(() => K.projectView.get().meta.title === '沉船打捞');
  assert.deepEqual(await state(), local);
  await edit(p, '#board-title-input', '稍后修改的工程');
  await timeline();
  await choose('导入前 · 关卡设计');
  p.once('dialog', (d) => d.dismiss());
  await p.click('[data-history=restore]');
  assert.equal((await state()).title, '稍后修改的工程');
  await saved(p);
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'projects') {
        IDBObjectStore.prototype.put = put;
        throw Error('快照写入失败');
      }
      return put.apply(this, args);
    };
  });
  p.once('dialog', (d) => d.accept());
  await p.click('[data-history=restore]');
  await p.locator('#toast').getByText('快照写入失败').waitFor();
  assert.equal((await state()).title, '稍后修改的工程');
  assert.deepEqual((await state()).saves, local.saves);
  await timeline();
  await choose('导入前 · 关卡设计');
  p.once('dialog', (d) => d.accept());
  await p.click('[data-history=restore]');
  await p.waitForFunction(() => K.projectView.get().meta.title === '沉船打捞');
  await reload(p);
  const restored = await state();
  assert.match(restored.saves[0], /恢复前 · 稍后修改的工程/);
  assert.notEqual(restored.graph, local.graph);
  console.log('PASS 时间线四类筛选和定向比较，局部恢复隔离，导入关联、快照新建、整份恢复和恢复前备份');
  await done();
});
