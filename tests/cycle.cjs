const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
const { open, errors, download, upload, reload } = require('./foundation.cjs');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await open(browser),
      go = (cmd) => p.click('#cycle-tools [data-cmd=' + cmd + ']'),
      enter = () => p.click('[data-area=cycle]');
    await enter();
    assert(await p.isDisabled('#cycle-tools [data-cmd=restart]'));
    await go('new');
    await p.fill('#cycle-detail [data-field=name]', '自动化环路');
    await p.click('#cycle-empty [data-cmd=add]');
    assert(await p.isEnabled('#cycle-tools [data-cmd=restart]'));
    await p.fill('#cycle-detail [data-field=name]', '阶段一');
    await go('add');
    const first = p.locator('[data-port]').first(),
      second = p.locator('[data-phase]').nth(1);
    await first.dragTo(second);
    await p.waitForSelector('[data-flow]');
    await p.locator('[data-label] text').dblclick();
    await p.fill('.inline-edge', '继续');
    await p.press('.inline-edge', 'Enter');
    await go('new');
    await p.locator('[data-cmd=member]').first().click();
    const data = await download(p);
    assert.equal(data.cycle.flows[0].label, '继续');
    assert.equal(data.cycle.loops[0].name, '自动化环路');
    assert.equal(data.cycle.phases[0].name, '阶段一');
    assert.equal(data.cycle.loops[1].phases[0], data.cycle.phases[0].id);
    await reload(p);
    assert(await p.isVisible('#cycle-area'));
    assert.deepEqual((await download(p)).cycle, data.cycle);
    console.log('PASS cycle creation, curved flow edit, shared membership and reload');
    data.items.push({ id: 'c', title: '测试', groupId: null, attrs: [], tags: [] });
    data.instances.push(
      { id: 'i', capsuleId: 'c', x: 90, y: 100 },
      { id: 'j', capsuleId: 'c', x: 400, y: 100 }
    );
    data.edges.push({
      id: 'r',
      from: 'i',
      to: 'j',
      relationTypeId: data.relationTypes[0].id,
      label: '',
      notes: ''
    });
    data.systems.push({ id: 's', name: '系统', nodeIds: ['i', 'j'], edgeIds: ['r'], color: '#333333' });
    await upload(p, data);
    await p.waitForSelector('.edge-label-bg');
    await p.locator('.edge-label-bg').dblclick();
    await p.fill('.inline-edge', '条件');
    await p.press('.inline-edge', 'Enter');
    await p.selectOption('#label-mode', { index: 1 });
    assert.equal(await p.textContent('.edge-label-text'), '条件');
    await p.locator('.edge-label-bg').dblclick();
    await p.press('.inline-edge', 'Escape');
    await enter();
    await p.locator('[data-cmd=select]').first().click();
    await p.selectOption('[data-add=systems]', 's');
    await p.selectOption('[data-add=capsules]', 'c');
    await p.click('#cycle-detail [data-ref=system]');
    const preview = async (accept) => {
      p.once('dialog', (d) => {
        assert.match(d.message(), /阶段/);
        return accept ? d.accept() : d.dismiss();
      });
      await p.keyboard.press('Delete');
    };
    await preview(false);
    assert.equal((await download(p)).systems.length, 1);
    await preview(true);
    assert.equal((await download(p)).cycle.phases[0].systems.length, 0);
    await p.click('#btn-undo');
    assert.deepEqual((await download(p)).cycle.phases[0].systems, ['s']);
    await enter();
    await p.click('[data-label] text');
    await p.selectOption('[data-add=media]', 'c');
    await p.click('#cycle-detail [data-ref=item]');
    const beforeDelete = await download(p);
    let warning;
    p.once('dialog', async (d) => {
      warning = d.message();
      await d.accept();
    });
    await p.click('#btn-cap-delete');
    assert.match(warning, /流转/);
    assert.match(warning, /阶段/);
    const removed = await download(p);
    assert.deepEqual(removed.cycle.flows[0].media, []);
    assert.deepEqual(removed.cycle.phases[0].systems, []);
    assert.deepEqual(removed.cycle.phases[0].capsules, []);
    await p.click('#btn-undo');
    assert.deepEqual((await download(p)).cycle, beforeDelete.cycle);
    const dialogs = [];
    const acceptClear = async (d) => {
      dialogs.push(d.message());
      await d.accept();
    };
    p.on('dialog', acceptClear);
    await p.click('#btn-io-menu');
    await p.click('[data-action=clear-board]');
    p.off('dialog', acceptClear);
    assert.equal(dialogs.length, 1);
    assert.match(dialogs[0], /阶段一/);
    const cleared = await download(p);
    assert.deepEqual(cleared.cycle.phases[0].systems, []);
    assert.deepEqual(cleared.cycle.phases[0].capsules, ['c']);
    assert.deepEqual(cleared.cycle.flows[0].media, ['c']);
    await p.click('#btn-undo');
    assert.deepEqual((await download(p)).cycle, beforeDelete.cycle);
    console.log('PASS implicit dissolution and simultaneous removal of multiple references');
    console.log('PASS relation inline edit, reference navigation, cancellation and atomic undo');
    await enter();
    await go('restart');
    assert(await p.isDisabled('#cycle-tools [data-cmd=back]'));
    const originalSize = p.viewportSize();
    for (const width of [375, 768, 1280, 1920]) {
      await p.setViewportSize({ width, height: 800 });
      await p.waitForFunction(() => {
        const board = document.querySelector('#cycle-board').getBoundingClientRect();
        const card = document.querySelector('[data-phase]').getBoundingClientRect();
        return card.left >= board.left && card.right <= board.right;
      });
      assert(
        await p.locator('#cycle-tools').evaluate((el) => el.scrollWidth <= el.clientWidth),
        '工具栏溢出 ' + width
      );
    }
    await p.setViewportSize(originalSize);
    await p.keyboard.press('ArrowRight');
    assert.match(await p.textContent('#cycle-tools'), /已到终点/);
    assert(await p.isDisabled('#cycle-tools [data-cmd=next]'));
    assert.doesNotMatch(await p.textContent('#cycle-detail'), /封闭系统|关键胶囊/);
    await p.keyboard.press('ArrowLeft');
    assert.match(await p.textContent('#cycle-detail'), /继续/);
    await go('fit');
    const transform = () => p.locator('#cycle-svg').evaluate((el) => el.style.transform);
    const fitted = await transform();
    await p.click('#cycle-detail [data-ref=system]');
    await p.waitForSelector('#graph-area:not([hidden])');
    await enter();
    await p.waitForSelector('#cycle-detail [data-ref=system]');
    assert.equal(await transform(), fitted);
    await go('end');
    const checks = await p.evaluate((data) => {
      const c = data.cycle,
        l = c.loops[0],
        a = c.phases[0],
        b = c.phases[1];
      b.kind = 'exit';
      const issues = K.cycleChecks(data).map((i) => i.msg);
      const back = { ...c.flows[0], id: 'back', from: b.id, to: a.id };
      c.flows.push(back);
      l.flows.push('back');
      const closed = K.cycleChecks(data).map((i) => i.msg);
      const branch = { ...back, from: a.id, to: a.id, id: 'branch' };
      c.flows.push(branch);
      l.flows.push('branch');
      l.defaults = ['branch'];
      const w = K.walkStep(c, l, null, 'next');
      return { issues, closed, complete: w.complete };
    }, data);
    assert(!checks.issues.some((t) => t.includes('有进无出')));
    assert(checks.issues.some((t) => t.includes('缺少回流')));
    assert.equal(checks.closed.filter((t) => t.includes('缺少回流')).length, 1);
    assert(checks.complete);
    console.log('PASS walk history, default branch, exit and per-loop reachability');
    data.instances.push({ id: 'k', capsuleId: 'c', x: 200, y: 360 });
    data.systems.push({ id: 's2', name: '乙', color: '#333333', nodeIds: ['k'], edgeIds: [] });
    data.items[0].groupId = data.groups[0].id;
    data.edges[0].label = '已有说明';
    data.edges[0].direction = 'backward';
    await upload(p, data);
    await p.waitForSelector('[data-node-id=k]');
    await p.click('[data-node-id=i] .node-title');
    await p.fill('#role-tag', '角色甲');
    await p.press('#role-tag', 'Tab');
    await p.click('#tab-groups');
    await p.locator('.group-shape').first().selectOption('event');
    assert.equal(await p.locator('.role-tag').count(), 1);
    await p.check('#perspective');
    assert.equal(await p.locator('.origin-link').count(), 2);
    await p.click('#tab-relations');
    await p.click('#merge-types');
    await p.selectOption('.merge-dialog select', { index: 1 });
    await p.locator('.merge-dialog input').first().check();
    assert.match(await p.textContent('.merge-dialog pre'), /角色甲） ← 测试/);
    await p.click('.merge-dialog .primary-sm-btn');
    const merged = await download(p);
    assert.equal(merged.edges[0].direction, 'backward');
    assert.match(merged.edges[0].label, /依赖 · 已有说明/);
    await p.click('#btn-undo');
    assert.deepEqual((await download(p)).edges, data.edges);
    data.edges.push({ ...data.edges[0], id: 'r2', relationTypeId: data.relationTypes[1].id });
    await upload(p, data);
    await p.waitForSelector('.edge-group[data-edge-id=r2]');
    await p.click('#tab-relations');
    await p.click('#merge-types');
    await p.selectOption('.merge-dialog select', { index: 1 });
    await p.locator('.merge-dialog input').first().check();
    assert(await p.isDisabled('.merge-dialog .primary-sm-btn'));
    await p.keyboard.press('Escape');
    console.log('PASS role, shape, origin lines, merge direction, undo and conflict');
    await p.check('#keep-layout');
    await p.click('#layout-systems');
    const arranged = await download(p);
    assert.equal(arranged.instances[1].x - arranged.instances[0].x, 310);
    await p.click('#btn-undo');
    assert.deepEqual((await download(p)).instances, data.instances);
    await p.uncheck('#keep-layout');
    await p.click('#layout-systems');
    const boxes = await p.evaluate(() =>
      Array.from(document.querySelectorAll('[data-system-header]'), (el) =>
        el.parentElement.getBoundingClientRect().toJSON()
      )
    );
    assert.equal(boxes.length, 2);
    assert(boxes[0].right <= boxes[1].left || boxes[0].bottom <= boxes[1].top);
    const file = async (action) => {
      const ready = p.waitForEvent('download');
      await p.click('#btn-io-menu');
      await p.click('[data-action=' + action + ']');
      return require('node:fs').readFileSync(await (await ready).path(), 'utf8');
    };
    const svg = await file('export-svg');
    assert.match(svg, /×3/);
    assert(!svg.includes('origin-link'));
    assert.match(await file('origin-svg'), /origin-link/);
    assert.match(await file('cycle-svg'), /继续/);
    assert.match(await file('export-md'), /核心循环/);
    assert.equal(
      await p.evaluate(
        (s) => new DOMParser().parseFromString(s, 'image/svg+xml').documentElement.localName,
        svg
      ),
      'svg'
    );
    console.log('PASS system bounds, preserve layout, SVG and Markdown');
    data.cycle.phases[0].systems = ['s'];
    data.cycle.phases[0].name = '</script><b>仅循环';
    data.systems[0].notes = '仅关系画布';
    await upload(p, data);
    await p.getByText(/已打开工程文件/).waitFor();
    await enter();
    for (let mask = 1; mask < 8; mask++) {
      await p.click('#btn-io-menu');
      await p.click('[data-action=showcase]');
      for (const [i, k] of ['mapping', 'cycle', 'graph'].entries())
        await p.setChecked('dialog[open] input[name=' + k + ']', !!(mask & (1 << i)));
      assert.equal(await p.isVisible('dialog[open] [name=plan]'), !!(mask & 1));
      const dl = p.waitForEvent('download');
      await p.click('dialog[open] button[value=html]');
      const html = require('node:fs').readFileSync(await (await dl).path(), 'utf8');
      assert.equal(html.includes('仅循环'), !!(mask & 2));
      assert.equal(html.includes('仅关系画布'), !!(mask & 4));
      const view = await browser.newPage({ offline: true });
      view.on('pageerror', (err) => errors.push(err));
      view.setDefaultTimeout(2500);
      await view.setContent(html);
      assert.equal(await view.locator('main:visible').count(), 1);
      if (mask & 2) {
        await view.click('[data-page=cycle]');
        await view.getByText('开始走查').click();
        assert(await view.getByText('← 后退').isDisabled());
        await view.keyboard.press('ArrowRight');
        assert(await view.getByText('前进 →').isDisabled());
        await view.keyboard.press('ArrowLeft');
        assert.equal(await view.locator('#cycle .current').count(), 1);
        if (mask & 4) {
          await view.click('#cycle [data-ref=system]');
          await view.waitForSelector('#graph .current');
          await view.click('[data-page=cycle]');
          await view.waitForSelector('#cycle .current');
        }
      }
      await view.close();
    }
    console.log('PASS seven offline HTML selections, branch return, text escaping');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
