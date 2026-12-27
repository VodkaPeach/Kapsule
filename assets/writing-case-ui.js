'use strict';
(() => {
  const G = window.GW;
  const { btn, box, select, esc, actions, grid, input, dialog, area, fieldData, when } = G.ui;
  const presets = {
    '宽屏 HUD': { width: 600, height: 84, font: 22, scale: 100, lines: 2 },
    手机竖屏: { width: 230, height: 76, font: 17, scale: 100, lines: 3 },
    背包告警: { width: 180, height: 58, font: 18, scale: 100, lines: 2, noEllipsis: true },
    大字号: { width: 320, height: 110, font: 18, scale: 150, lines: 3 }
  };
  const opt = (rows, none = '通用') => [['', none], ...rows];
  const row = (v) => [v.id, v.name];
  const numeric = ['width', 'height', 'font', 'scale', 'minFont', 'lines', 'seconds', 'rate'];
  function screenFields(c, l) {
    const design = c.p.uiDesign,
      plans = c.p.controls?.plans || [];
    const U = window.UID;
    const nodes = l.sheet && U ? U.context(c.p, { ...l }) : null;
    const devices = [...design.uiDevices.map(row), ...Object.keys(U.presets).map((k) => [k, k])];
    return grid(
      select('sheet', '界面方案', opt(design.uiPlans.map(row), '模拟容器'), l.sheet),
      l.sheet
        ? select('plan', '搭配控制方案', opt(plans.map(row), '默认'), l.plan) +
            select('game', '游戏场景', opt(design.gameScenes.map(row)), l.game) +
            select('device', '设计设备', opt(devices, '默认'), l.device) +
            select(
              'node',
              '界面组件',
              opt(
                U.visibleNodes(nodes).map((n) => [
                  U.viewId(nodes, n),
                  [n.label, n.type, n.id].filter(Boolean).join(' · ')
                ]),
                '选择组件'
              ),
              l.node,
              'required'
            ) +
            box('rotated', '横竖屏互换', '1', l.rotated)
        : ''
    );
  }
  function optionsDialog(c) {
    const { settings: l, env } = G.liveInputs(c);
    const vars = G.related(c.idx, 'variables', c.s.id);
    const sources = vars.filter((v) => v.timing);
    const controls = vars.filter((v) => v.type === 'key' || v.type === 'action');
    const scenes = new Map(
      (c.p.controls?.plans || [])
        .filter((p) => controls.some((v) => v.plan === p.id))
        .flatMap((p) => p.scenes.map(row))
    );
    const num = (k, label) => input(k, label, l[k], 'type="number" min="0" step="any" required');
    const entry = c.e;
    dialog({
      title: '预览设备与输入',
      wide: true,
      content:
        actions(...Object.keys(presets).map((k) => btn('preset', k, k))) +
        '<div data-ui-layout>' +
        screenFields(c, l) +
        '</div>' +
        grid(
          num('width', '宽度 px'),
          num('height', '高度 px'),
          num('font', '字号 px'),
          num('scale', '字号缩放 %'),
          num('minFont', '最小字号 px'),
          num('lines', '最多行数'),
          input('family', '字体', l.family, 'required'),
          input('bg', '背景', l.bg, 'type="color"'),
          input('color', '文字颜色', l.color, 'type="color"'),
          num('seconds', '停留秒数 · 0 为不限'),
          num('rate', '每秒可读字数'),
          box('noEllipsis', '禁止省略', '1', l.noEllipsis),
          box('wrap', '允许换行', '1', l.wrap)
        ) +
        '<p>选用界面组件时，宽高和字号跟随实际布局。字体与阅读速度按此处设置估算。</p>' +
        (controls.length
          ? '<h3>操作映射</h3>' +
            grid(
              select('scene', '操作场景', [['@', '按变量设置'], ['', '通用'], ...scenes], env.scene ?? '@'),
              select('platform', '输入设备', opt(Object.entries(G.platforms), '按变量设置'), env.platform),
              select('model', '手柄型号', opt(['Xbox', 'PlayStation', 'Switch Pro'], '按变量设置'), env.model)
            )
          : '') +
        (sources.length
          ? '<h3>模拟输入</h3>' +
            grid(
              ...sources.map((v, i) =>
                input(
                  'sample' + i,
                  v.name,
                  env.values[v.id] ?? env.values[v.name] ?? '',
                  `data-input-var="${esc(v.id)}" placeholder="${esc(v.example || '保留取值来源')}"`
                )
              )
            )
          : ''),
      other: btn('clear-env', '恢复默认'),
      setup(form, el) {
        const update = () => {
          form.querySelector('[data-ui-layout]').innerHTML = screenFields(c, {
            ...fieldData(form),
            rotated: form.elements.rotated?.checked
          });
        };
        form.onchange = (e) => {
          if (['sheet', 'plan', 'game', 'device', 'rotated'].includes(e.target.name)) update();
        };
        form.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (b?.dataset.gw === 'clear-env') {
            c.s.preview = null;
            c.draw();
            el.close();
          }
          if (b?.dataset.gw === 'preset') {
            form.elements.sheet.value = '';
            update();
            for (const [k, v] of Object.entries({ noEllipsis: false, ...presets[b.dataset.key] }))
              if (typeof v === 'boolean') form.elements[k].checked = v;
              else form.elements[k].value = v;
          }
        });
      },
      save(d) {
        G.check(c.e === entry, '当前条目已变化');
        for (const k of numeric) d[k] = Number(d[k]);
        for (const k of ['rotated', 'noEllipsis', 'wrap']) d[k] = !!d[k];
        const values = {};
        sources.forEach((v, i) => {
          if (d['sample' + i] !== '') values[v.id] = d['sample' + i];
        });
        const cfg = { values };
        if (d.scene !== undefined && d.scene !== '@') cfg.scene = d.scene;
        for (const k of ['platform', 'model']) if (d[k]) cfg[k] = d[k];
        c.s.preview = { settings: G.layoutSettings(d), env: G.environment(cfg) };
        c.s.previewRevision = '';
        c.draw();
      }
    });
  }
  function cases(c) {
    return G.related(c.idx, 'previewCases', c.s.id);
  }
  function caseTools(c) {
    const list = cases(c);
    return `<h3>预览用例 ${btn('preview-case', '＋ 用例')}</h3>${list.map((x) => `<div class="gw-var">${btn('case-open', x.name, x.id)}<small>${esc(G.caseState(c.p, x))}</small>${btn('case-run', '重跑', x.id)}</div>`).join('')}${list.length ? actions(btn('rerun-cases', '重跑本条全部用例')) : ''}`;
  }
  function saveDialog(c, old) {
    const r = G.liveRevision(c);
    G.check(r?.id, '请先保存正文');
    G.check(c.idx.revisions.get(r.id)?.text === r.text, '请先保存正文，再记录用例');
    const { settings, env } = G.liveInputs(c);
    const text = G.renderCopy(c.p, r, env).text;
    dialog({
      title: old ? '更新用例' : '保存预览用例',
      content:
        input('name', '用例名称', old?.name, 'required placeholder="例如手机低氧告警"') +
        area('expected', '预期文案', old?.expected ?? text) +
        actions(
          box('checkText', '核对完整措辞', '1', old?.checkText ?? true),
          box('formal', '使用当前正式稿', '1', old?.formal),
          box('required', '交付前必须通过', '1', old?.required)
        ) +
        '<p>保存本次设备、模拟输入与显示要求。用例只检查文本和排版，不能批准文案或确认实机效果。</p>',
      submit: '保存并运行',
      save(d) {
        c.change((t) => {
          const a = G.previewCase(t, {
            id: old?.id,
            entryId: r.entryId,
            name: d.name,
            lang: r.lang,
            variant: r.variant,
            settings,
            env,
            expected: d.expected,
            checkText: !!d.checkText,
            formal: !!d.formal,
            required: !!d.required
          });
          G.recordCase(t, a.id, G.evaluateCase(t.project, a, G.measureCopy));
        }, '已保存并测量');
      }
    });
  }
  function openCase(c, id) {
    const a = c.idx.previewCases.get(id);
    const history = c.w.caseRuns.filter((v) => v.caseId === a.id).reverse();
    dialog({
      title: a.name,
      content: `<p>${esc(a.lang)} · ${a.formal ? '正式稿' : '当前工作稿'} · ${esc(G.caseState(c.p, a))}</p>${a.checkText ? '<p class="gw-body">预期　' + esc(a.expected) + '</p>' : ''}
   ${history
     .slice(0, 20)
     .map(
       (r) =>
         `<article class="gw-history"><h3>${when(r.at)} · ${r.passed ? '通过' : '需处理'}</h3><p class="gw-body">${esc(r.text)}</p>${r.notes.map((s) => '<p class="gw-warning">' + esc(s) + '</p>').join('')}<small>${esc(r.metric.environment)}</small></article>`
     )
     .join('')}`,
      submit: '载入预览',
      other: btn('replace-case', '用当前条件更新') + btn('remove-case', '移除用例', '', 'gw-danger'),
      setup(form, el) {
        form.querySelector('[data-gw=replace-case]').onclick = () => {
          el.close();
          c.dispatch('preview-case', a.id);
        };
        form.querySelector('[data-gw=remove-case]').onclick = () =>
          dialog({
            title: '移除预览用例',
            content: '<p>既往运行结果保留在工程里。该用例将不再参与交付检查。</p>',
            submit: '移除',
            save() {
              c.change((t) => t.remove('previewCases', id));
              el.close();
            }
          });
      },
      save() {
        c.s.preview = { settings: a.settings, env: a.env };
        c.s.language = a.lang;
        c.s.variant = a.variant;
        c.s.revision = '';
        c.s.previewRevision = a.formal ? c.idx.formal(a.entryId, a.lang, a.variant)?.id : '';
        c.draw();
      }
    });
  }
  function run(c, list) {
    G.check(list.length, '尚无预览用例');
    let bad = 0;
    c.change((t) => {
      for (const test of list) {
        const result = G.evaluateCase(c.p, test, G.measureCopy);
        if (!result.passed) bad++;
        G.recordCase(t, test.id, result);
      }
    });
    c.toast('已运行 ' + list.length + ' 条 · ' + bad + ' 条需处理');
  }
  G.plugins.push({
    setup(c) {
      Object.assign(c.handlers, {
        'preview-settings': () => optionsDialog(c),
        'preview-case': (id) => saveDialog(c, c.idx.previewCases.get(id)),
        'case-open': (id) => openCase(c, id),
        'case-run': (id) => run(c, [c.idx.previewCases.get(id)]),
        'rerun-cases': () => run(c, cases(c))
      });
    }
  });
  G.caseTools = caseTools;
})();
