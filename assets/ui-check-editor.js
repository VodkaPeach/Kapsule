'use strict';
(() => {
  const U = window.UID,
    { choice, field, esc } = K;
  const { B, part, decide, named, line, bind, button, names, grid, checkBox } = U;
  const title = (v) => [v.name || '本次检查', v.situations.length + ' 种组合'].join(' · ');
  const result = (v) => `<span class="ui-verdict" data-result="${esc(v)}">${esc(v)}</span>`;
  const pickset = (key, choices, current) =>
    '<fieldset class="ui-pickset"><legend>' +
    U.checkAxes[key] +
    '</legend>' +
    choices.map(([id, name]) => checkBox(key, name, current.includes(id), id)).join('') +
    '</fieldset>';
  const memory = new Map();
  // Last results are local evidence. Do not import them as a decision or a new test definition.
  function history(key) {
    if (memory.has(key)) return memory.get(key);
    try {
      const items = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(items))
        return items.filter(
          (v) => v && typeof v.name === 'string' && typeof v.time === 'string' && Array.isArray(v.items)
        );
    } catch {}
    return [];
  }
  function record(key, group, results) {
    if (!group.id) return;
    const data = {
      name: group.name,
      time: new Date().toLocaleString(),
      id: group.id,
      status: U.aggregate(results),
      items: results.map((r) => ({
        title: r.title,
        result: r.result,
        count: r.problems.length,
        first: r.problems.find((p) => p.result !== '已通过')?.message
      }))
    };
    const rows = [data, ...history(key)].slice(0, 15);
    memory.set(key, rows);
    try {
      localStorage.setItem(key, JSON.stringify(rows));
      return true;
    } catch {
      return false;
    }
  }
  U.editors.push((E) => {
    const { s, host, draw, commit } = E;
    const localKey = () => 'kapsule.ui.checks.v1.' + host.project();
    const byId = (id) => U.find(E.c.design.uiChecks, id);
    const status = (group, past) => past.find((v) => v.id === group.id);
    function previous() {
      const rows = history(localKey());
      const body = rows
        .map(
          (r) =>
            `<details><summary>${result(r.status)} ${esc(r.name + ' · ' + r.time)}</summary>${r.items.map((v) => '<p>' + result(v.result) + ' ' + esc(v.title) + ' · ' + esc(v.count) + ' 项' + (v.first ? ' · ' + esc(v.first) : '') + '</p>').join('')}</details>`
        )
        .join('');
      bind(
        decide(
          '本机检查记录',
          '<div class="ui-report">' +
            line('最近 15 次已保存组合的执行摘要。记录保留当时的结论，当前设计请重新检查。') +
            (body || line('还没有执行过已保存的组合。')) +
            button('audit', '选择检查组合') +
            '</div>',
          null,
          '关闭'
        ),
        E
      );
    }
    function audit(id) {
      E.dispatch('freeze');
      const c = E.c,
        d = c.design,
        existing = byId(id),
        past = history(localKey());
      const rows = d.uiChecks
        .map((o) => {
          const last = status(o, past);
          return `<div class="ui-copy-slot"><div>${esc(title(o))}<small>${esc(last ? '上次' + last.status + ' · ' + last.time : '未验证')}</small></div><div>${button('runChecks', '重跑', o.id) + button('audit', '编辑', o.id) + button('dropChecks', '删除', o.id)}</div></div>`;
        })
        .join('');
      const saved = existing?.situations;
      const selected = (k, v) =>
        saved ? saved.map((r) => (k === 'device' ? r.deviceRef || r.device || '' : r[k] || '')) : [v];
      const base = saved?.[0],
        t = U.types(c);
      const options = {
        game: [['', '通用'], ...names(d.gameScenes)],
        device: E.devices(),
        page: [['', '沿用预览'], ...names(d.uiPages)],
        preview: [['', '设计值'], ...names(d.uiPreviews)],
        language: U.languages(c),
        input: [
          ['touch', '触屏'],
          ['keyboard', '键鼠'],
          ['gamepad', '手柄']
        ]
      };
      const labels = {
        game: selected('gameRef', s.game || ''),
        device: selected('device', s.device || ''),
        page: selected('pageId', s.page || ''),
        preview: selected('previewId', s.previewId || ''),
        language: selected('languageId', t.language?.id || ''),
        input: selected('input', s.input || 'touch')
      };
      const f = bind(
        decide(
          '选择要检查的画面',
          '<div class="ui-audit-builder"><div class="ui-copy-form">' +
            (rows ? rows : '') +
            button('auditHistory', '本机检查记录') +
            '</div>' +
            grid(
              field('name', '组合名称', existing?.name || ''),
              choice('which', '检查项目', Object.entries(U.checkSets), existing?.which || 'all')
            ) +
            grid(
              choice('sheet', '界面方案', names(d.uiPlans), base?.sheetRef || c.sheet.id),
              choice('plan', '控制方案', names(U.plans(c.state)), base?.planRef || c.scheme.id)
            ) +
            Object.keys(U.checkAxes)
              .map((key) => pickset(key, options[key], labels[key]))
              .join('') +
            grid(
              choice('growth', '文字长度', [['', '沿用预览'], ...U.growths], String(base?.growth ?? '')),
              choice(
                'edition',
                '文案版本',
                [['', '沿用预览'], ...Object.entries(U.editions)],
                base?.edition || ''
              )
            ) +
            checkBox('rotated', '旋转屏幕', base?.rotated ?? s.rotated) +
            '<strong data-size></strong>' +
            line('先保存可以稍后检查。选择预览条件时可同时核对背包和缺氧告警。') +
            '</div>',
          (data, op, fd) => {
            const dimensions = Object.fromEntries(Object.keys(U.checkAxes).map((k) => [k, fd.getAll(k)]));
            dimensions.rotated = !!data.rotated;
            if (data.growth !== '') dimensions.growth = +data.growth;
            dimensions.edition = data.edition;
            const current = U.context(c.state, { ...s, sheet: data.sheet, plan: data.plan });
            const situations = U.situations(current, dimensions);
            let group = { which: data.which, situations };
            const name = data.name.trim();
            if (op === 'save' || name) {
              if (!name) return '保存组合时请填写名称';
              commit((c) => {
                group = existing
                  ? Object.assign(existing, group, { name })
                  : U.create(c.design.uiChecks, name, group);
              });
            }
            if (op === 'save') return host.toast('已保存 ' + title(group));
            run(group);
          },
          [
            ['save', existing ? '更新组合' : '保存组合'],
            ['ok', '开始检查']
          ]
        ),
        E
      );
      const update = () => {
        const form = new FormData(f);
        const count = Object.keys(U.checkAxes).reduce((n, k) => n * form.getAll(k).length, 1);
        f.querySelector('[data-size]').textContent = count
          ? '共 ' + count.toLocaleString() + ' 种组合'
          : '每组至少选择一项';
      };
      update();
      f.addEventListener('change', update);
    }
    async function run(group) {
      if (!group) return;
      const c = E.c,
        project = host.project(),
        results = [];
      const waivers = new Map(c.design.uiWaivers.map((o) => [o.stamp, o.name]));
      const progress =
        group.situations.length > 10 &&
        decide(
          '正在检查',
          line(title(group)) + '<progress aria-label="检查进度"></progress><output></output>',
          null,
          '停止'
        );
      let last = performance.now();
      for (const v of group.situations) {
        const r = U.checkSituation(c.state, v, group.which, c.trial, waivers);
        results.push(r);
        if (progress && (performance.now() - last >= 18 || results.length === 1)) {
          progress.querySelector('progress').max = group.situations.length;
          progress.querySelector('progress').value = results.length;
          progress.querySelector('output').textContent = results.length + ' / ' + group.situations.length;
          await new Promise(requestAnimationFrame);
          if (!progress.parentElement.open || project !== host.project() || E.c !== c) {
            progress.parentElement.close();
            return;
          }
          last = performance.now();
        }
      }
      if (progress) progress.parentElement.close();
      if (!group.which || group.which === 'all') results.push(U.commonChecks(c));
      const saved = record(localKey(), group, results);
      report(group, results, saved);
    }
    function report(group, groups, saved) {
      const list = [],
        pageSize = 30,
        overall = U.aggregate(groups),
        counts = {};
      for (const r of groups.filter((r) => r.situation)) counts[r.result] = (counts[r.result] || 0) + 1;
      const subset = (items) =>
        items
          .map((g, index) => {
            const problems = g.problems
              .map((p) => {
                const i = list.push({ p, v: g.situation }) - 1;
                const verdict = result(p.result);
                return `<div class="ui-check-row">${verdict}<div><b>${esc(p.severity + ' · ' + p.type)}</b>${esc(p.message)}${p.manual ? '<small>已说明 · ' + esc(p.manual) + '</small>' : ''}</div><div>${
                  (p.id || p.pageId || p.feedbackId || p.assetId || p.caseId || p.copyId
                    ? button('auditLocate', '定位', i)
                    : '') +
                  (p.fix && p.id ? button('auditFix', '预览调整', i) : '') +
                  (!p.manual && p.other && ['遮挡', '触控'].includes(p.type)
                    ? button('auditAllow', '有意重叠', i)
                    : '')
                }</div></div>`;
              })
              .join('');
            return `<details class="ui-check-group" ${index === 0 ? 'open' : ''}><summary>${result(g.result)} ${esc(g.title)} · ${g.problems.length} 项</summary>${problems || line('未发现所选范围内的问题。')}</details>`;
          })
          .join('');
      const f = decide(
        '检查报告 · ' + title(group),
        '<div class="ui-report">' +
          '<div class="ui-language-actions">' +
          '<b>总评 ' +
          result(overall) +
          '</b>' +
          Object.entries(counts)
            .map(([k, n]) => esc(k + ' ' + n + ' 组'))
            .join('　') +
          (groups.some((r) => !r.situation) ? ' · 另含公共检查' : '') +
          button('audit', '修改条件', group.id || '') +
          button('repeatChecks', '重新检查') +
          '</div>' +
          (saved === false ? line('本机空间不足，本次记录仅在当前页面保留。') : '') +
          grid(
            choice(
              'verdict',
              '筛选结果',
              [['', '全部结果'], ...['未通过', '未验证', '已通过'].map((k) => [k, k])],
              ''
            ),
            field('filter', '查找场景、图层或问题')
          ) +
          '<div data-check-content></div><div class="ui-language-actions" data-pager></div>' +
          line('对比度与字形检查供排版参考。声音、振动和真实设备上的触达需分别体验。') +
          '</div>',
        null,
        '完成'
      );
      let page = 0;
      const show = () => {
        list.length = 0;
        const q = f.elements.filter.value.trim().toLowerCase(),
          test = f.elements.verdict.value;
        const items = groups.flatMap((g) => {
          const all = g.title.toLowerCase().includes(q);
          const problems = g.problems.filter(
            (p) =>
              (!test || p.result === test) &&
              (all || (p.type + p.message + p.severity).toLowerCase().includes(q))
          );
          return problems.length || (all && !g.problems.length && (!test || test === g.result))
            ? [{ ...g, problems }]
            : [];
        });
        const el = f.querySelector('[data-check-content]');
        el.innerHTML =
          subset(items.slice(page * pageSize, (page + 1) * pageSize)) || line('没有符合条件的检查结果。');
        f.querySelector('[data-pager]').innerHTML =
          (page ? '<button type="button" class="text-btn" data-step="-1">上一页</button>' : '') +
          (items.length > pageSize ? page + 1 + ' / ' + Math.ceil(items.length / pageSize) : '') +
          ((page + 1) * pageSize < items.length
            ? '<button type="button" class="text-btn" data-step="1">下一页</button>'
            : '');
      };
      show();
      f.addEventListener('input', () => {
        page = 0;
        show();
      });
      f.addEventListener('click', (e) => {
        const step = e.target.closest('[data-step]');
        if (step) {
          page += Number(step.dataset.step);
          show();
          f.querySelector('.modal-body').scrollTop = 0;
        }
      });
      function locate(i) {
        const { v, p } = list[i];
        if (p.caseId) return E.actions.replayWalk(p.caseId);
        if (p.assetId) return E.actions.assetEdit(p.assetId);
        if (p.feedbackId) {
          E.changeView('feedback');
          return E.actions.pickFeedback(p.feedbackId);
        }
        if (p.copyId) return E.actions.copyPlaces(p.copyId);
        if (p.flowId) {
          E.changeView('flow');
          s.flowId = p.flowId;
          s.flowPick = p.pageId || '';
          draw();
          host.reveal('right');
          return;
        }
        if (!v) return;
        const settings = U.contextFor(E.c.state, v).settings;
        const trial = !!(v.previewId || v.languageId || v.growth || v.edition);
        E.changeView(trial ? 'preview' : 'canvas');
        Object.assign(s, U.keep(settings, ['sheet', 'plan', 'game', 'device', 'rotated', 'input', 'page']), {
          scope: v.gameRef ? 'scene' : 'base',
          selected: [p.id],
          tab: 'layers'
        });
        if (trial) {
          E.setPreview(v.previewId || '');
          E.preview().types = { ...E.preview().types, ...settings.types };
          s.input = v.input || 'touch';
        }
        E.fit();
        draw();
        host.reveal('right');
      }
      E.actions.repeatChecks = () => run(group);
      E.actions.auditLocate = locate;
      E.actions.auditAllow = (i) => {
        const { p } = list[i];
        named(
          '记录重叠原因',
          '',
          (name) => {
            commit((c) => U.create(c.design.uiWaivers, name, { stamp: p.stamp }));
            run(group);
          },
          line(p.message + '。相关画面、布局或内容变化后需要重新核对。')
        );
      };
      E.actions.auditFix = (i) => {
        const { p, v } = list[i];
        const c = U.contextFor(E.c.state, v);
        const row = U.compose(c).find((r) => r.id === p.id);
        if (!row || row.a.locked) return host.toast('图层不可编辑');
        const scope = v.gameRef ? 'combo' : 'device';
        const patch = { ...p.fix };
        if (U.types(c).mirror && patch.x != null) patch.x = U.screen(c).w - patch.x;
        decide(
          '移回安全区',
          line(p.message + ' · ' + U.range[scope]) + U.delta(U.project(c, row.n), patch),
          () => {
            commit(() => U.edit(c, row.n, patch, scope));
            locate(i);
            E.setScope(scope);
            E.redraw();
          }
        );
      };
      bind(f, E);
    }
    E.extend('previewLeft', () =>
      part('组合检查', B('audit', 'checks', '选择检查条件') + B('auditHistory', 'list', '本机记录'))
    );
    E.extend('assets', () => part('验收', B('auditHistory', 'list', '本机检查记录')));
    Object.assign(E.actions, {
      audit,
      auditHistory: previous,
      runChecks: (id) => run(byId(id)),
      dropChecks(id) {
        const row = byId(id);
        if (row && confirm('删除检查组合「' + row.name + '」？历史摘要仍保留在本机。'))
          commit((c) => (c.design.uiChecks = c.design.uiChecks.filter((v) => v !== row)));
        audit();
      }
    });
  });
})();
