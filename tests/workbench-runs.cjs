'use strict';
const { open, suite, assert, upload, reload } = require('./support/behavior.cjs');
const { activate } = require('./foundation.cjs');
const { mixed } = require('./support/workbench.cjs');
const { X } = require('./support/level-model.cjs');
suite(async (browser) => {
  const { p, done } = await open(browser);
  const { SB, PG, LD } = window;
  const s = X.preview(mixed(), SB.testSample()).result;
  const test = s.levelDesign.cases[0],
    site = LD.consume(LD.simulate(s, test, test.seeds[0])).run;
  site.name = '沉船路线实测';
  s.levelDesign.runs.push(site);
  const a = PG.index(s);
  s.progression.growthRuns.push(PG.archiveWalk(a, PG.newWalk(a), '强化走查'));
  const b = s.behavior;
  SB.preserve(s, SB.runCase(s, b.behaviorCases[0].id).sim, '海鳗巡逻记录');
  const exp = new SB.Experiment(s, b.behaviorExperiments[0]);
  while (exp.status === 'running') exp.step();
  exp.save(s, '巡逻对照实验');
  await upload(p, s);
  await p.getByText(/已打开工程文件/).waitFor();
  async function read(title) {
    await p.click('#ia-project');
    await p.click('[data-tool=timeline]');
    await p.selectOption('#ia-time-type', 'run');
    await p.locator('#ia-records [data-record]').filter({ hasText: title }).first().click();
    await p.click('[data-history=run]');
  }
  await read('沉船路线实测');
  assert.equal(await p.inputValue('#ld-bottom [name=reportRecord]'), site.id);
  await read('强化走查');
  assert.match(await p.innerText('dialog[open]'), /当时的结果/);
  await p.keyboard.press('Escape');
  await read('海鳗巡逻记录');
  assert.match(await p.innerText('dialog[open]'), /正在回看保存时的设计/);
  await p.keyboard.press('Escape');
  await read('巡逻对照实验');
  assert.match(await p.innerText('dialog[open]'), /巡逻对照实验/);
  await p.keyboard.press('Escape');
  await activate(p, 'economy');
  await p.selectOption('[name=ecDesk]', 'simulation');
  await p.click('#economy-tools [data-lab=sim-example]');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-sim-setup');
  const rounds = '#ec-right [data-lab-form=simRecord] [name=rounds]';
  await p.fill(rounds, '19');
  for (const [tool, action] of [
    ['exchange', '[data-output=engine]'],
    ['tasks', '[data-task-action=new]']
  ]) {
    await p.click('#ia-project');
    await p.click('[data-tool=' + tool + ']');
    let question = '';
    p.once('dialog', async (d) => {
      question = d.message();
      await d.dismiss();
    });
    await p.click(action);
    assert.match(question, /未提交/);
    assert.equal(await p.inputValue(rounds), '19');
  }
  await p.click('#ec-right [data-lab-form=simRecord] [type=submit]');
  await p.waitForFunction(() => K.projectView.get().economy.ecScenarios.some((r) => r.rounds === 19));
  await p.click('#economy-tools [data-lab=sim-run]');
  await p.click('[data-lab=sim-save]');
  await p.fill('#ec-right [name=title]', '补给存档');
  await p.click('[data-lab-form=simSave] [type=submit]');
  await p.waitForSelector('[data-lab-form=simSave]', { state: 'hidden' });
  await reload(p);
  await read('补给存档');
  await p.waitForSelector('.ec-sim-tick');
  console.log('PASS 从时间线回看关卡与成长走查、行为推演及实验、重开后本机数值存档');
  await done();
});
