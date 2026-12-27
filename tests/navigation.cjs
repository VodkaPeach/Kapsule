'use strict';
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { open, errors } = require('./foundation.cjs');

async function navigation(page) {
  const active = () => page.getAttribute('[data-area][aria-pressed=true]', 'data-area');
  assert.equal(await active(), 'graph');
  await page.getByRole('button', { name: '工作区导航器 · 关系画布' }).click();
  const panel = page.getByRole('dialog', { name: '工作区导航器' });
  assert.match(await panel.textContent(), /系统设计/);
  assert.match(await panel.textContent(), /空间与交互/);
  assert.match(await panel.textContent(), /内容与叙事/);
  assert.match(await panel.textContent(), /文案策划/);
  await panel.getByRole('button', { name: '关卡设计', exact: true }).click();
  assert.equal(await active(), 'level');
  assert(await panel.isHidden());
  await page.getByRole('button', { name: '上一个工作区 · 关系画布' }).click();
  assert.equal(await active(), 'graph');
  await page.getByRole('button', { name: '上一个工作区 · 关卡设计' }).click();
  assert.equal(await active(), 'level');
  assert.deepEqual(errors, []);
  console.log('PASS 分组直达、上一个工作区往返');
}

async function favorites(p) {
  const show = () => p.click('[data-area][aria-pressed=true]');
  const click = name => p.getByRole('button', { name, exact: true }).click();
  const order = () => p.locator('#ia-pins [data-go]').allTextContents();
  await show();
  await click('收藏 · 数值推演');
  await click('收藏 · 关卡设计');
  await click('向前移 · 关卡设计');
  assert.deepEqual(await order(), ['关卡设计', '数值推演']);
  await click('设为新工程默认');
  await click('取消收藏 · 数值推演');
  await p.keyboard.press('Escape');
  for (const id of ['mapping', 'behavior', 'ui', 'graph', 'cycle', 'level']) await p.click(`[data-area=${id}]`);
  await show();
  assert.deepEqual(await p.locator('#ia-recent [data-go]').allTextContents(),
    ['关卡设计', '核心循环', '关系画布', '界面设计', '状态与行为']);
  await p.keyboard.press('Escape');
  await p.click('#btn-projects');
  await p.waitForSelector('#projects[open]:not([inert]) .project-row');
  p.once('dialog', d => d.accept('深海调查'));
  await p.click('#new-project');
  await p.waitForSelector('#app:not([inert])');
  await show();
  assert.deepEqual(await order(), ['关卡设计', '数值推演']);
  assert.equal(await p.locator('#ia-recent [data-go]').count(), 1);
  await p.keyboard.press('Escape');
  await p.click('#btn-projects');
  await p.locator('.project-row').filter({ hasNotText: '深海调查' }).locator('[data-command=open]').click();
  await p.waitForSelector('#app:not([inert])');
  await show();
  assert.deepEqual(await order(), ['关卡设计']);
  await p.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  console.log('PASS 收藏排序、最近五个工作区、继承默认值和按工程隔离');
}

async function keyboard(p) {
  await p.focus('#board-title-input');
  await p.keyboard.press('/');
  assert(await p.isHidden('#ia-panel'));
  await p.focus('#ia-search');
  await p.keyboard.press('/');
  const box = p.getByRole('searchbox', { name: '搜索工作区、对象和操作' });
  await box.fill('关卡');
  await p.keyboard.press('Escape');
  assert.equal(await box.inputValue(), '');
  await box.fill('状态');
  await p.keyboard.press('Enter');
  assert(await p.isVisible('#behavior-area'));
  await p.click('[data-area=cycle]');
  await p.keyboard.press('`');
  assert(await p.isVisible('#behavior-area'));
  await p.click('#btn-settings');
  await p.selectOption('#ia-key', 'F2');
  await p.keyboard.press('Escape');
  await p.keyboard.press('F2');
  assert(await p.isVisible('#cycle-area'));
  await p.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown',
    { key: '/', isComposing: true, bubbles: true })));
  assert(await p.isHidden('#ia-panel'));
  await p.keyboard.press('/');
  await box.fill('另存为工程 JSON');
  assert.match(await p.textContent('#ia-body'), /完整工程/);
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  assert(await p.isHidden('#ia-panel'));
  assert.deepEqual(errors, []);
  console.log('PASS 导航器查找与键盘直达、Esc、输入保护和可配置快捷键');
}

async function projectTools(p) {
  await p.click('[data-area=graph]');
  await p.click('#btn-new-capsule');
  await p.fill('#cap-title', '氧气瓶 <B> & 空气');
  await p.keyboard.press('Tab');
  await p.click('[data-area=cycle]');
  await p.click('#cycle-tools [data-cmd=new]');
  await p.click('#cycle-empty [data-cmd=add]');
  await p.fill('#cycle-detail [data-field=name]', '下潜准备');
  await p.click('#ia-project');
  for (const tool of ['胶囊库', '素材库', '模板库', '历史与版本', '导入与导出', 'AI 任务'])
    assert(await p.getByRole('dialog').getByRole('button', { name: tool, exact: true }).isVisible(), tool);
  await p.click('[data-tool=capsules]');
  await p.fill('#ia-capsule-query', '氧气');
  assert.match(await p.textContent('#ia-body'), /氧气瓶 <B> & 空气/);
  await p.getByRole('button', { name: '引用到当前阶段' }).click();
  assert(await p.isVisible('#cycle-area'));
  assert.equal(await p.inputValue('#cycle-detail [data-field=name]'), '下潜准备');
  assert.match(await p.textContent('#cycle-detail [data-ref=item]'), /氧气瓶/);
  await p.click('#btn-undo');
  assert(await p.isHidden('#cycle-detail [data-ref=item]'));
  await p.click('#btn-redo');
  assert(await p.isVisible('#cycle-detail [data-ref=item]'));
  await p.click('[data-area=cycle]');
  await p.click('[data-tool=exchange]');
  await p.click('[data-run=workspace-export]');
  assert.equal(await p.inputValue('dialog[open] select[name=workspace]'), 'cycle');
  await p.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  console.log('PASS 就地引用胶囊，保留阶段、工程撤销和工作区导出范围');
}

async function responsive(p) {
  for (const [width, height] of [[1440, 900], [1160, 768], [960, 768], [820, 990], [640, 360], [390, 844], [320, 568]]) {
    await p.setViewportSize({ width, height });
    await p.click('#ia-search');
    await p.click('#ia-body [data-go=ui][aria-current]');
    assert(await p.isVisible('#ui-area'));
    await p.click('#ia-search');
    await p.click('#ia-body [data-go=progression][aria-current]');
    assert(await p.isVisible('#progression-area'));
    await p.click('#ia-project');
    await p.click('[data-tool=media]');
    await p.waitForSelector('#ia-panel .ia-pictures');
    await p.click('#ia-home');
    await p.click('[data-tool=templates]');
    await p.click('#ia-close');
    await p.click('#ia-search');
    assert(await p.evaluate(() => {
      const nav = document.querySelector('.workspace-nav').getBoundingClientRect();
      const tab = document.querySelector('[data-area][aria-pressed=true]').getBoundingClientRect();
      const content = document.querySelector('#ia-body');
      return document.documentElement.scrollWidth <= innerWidth &&
        tab.top >= 0 && tab.bottom <= document.querySelector('.topbar').getBoundingClientRect().bottom &&
        tab.left >= nav.left && tab.right <= nav.right + 1 && content.scrollWidth <= content.clientWidth + 1;
    }), String(width));
    await p.keyboard.press('Escape');
  }
  assert.deepEqual(errors, []);
  console.log('PASS 320–1440，导航、空素材和模板、窗格与当前工作区可见');
}

(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    const p = await open(b);
    await navigation(p);
    await favorites(p);
    await keyboard(p);
    await projectTools(p);
    await responsive(p);
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
