'use strict';
(() => {
  const { ui, uid, button, select, esc, form, options, update, redraw } = K;
  const record = (c, id) => c.scheme.bindings.find((b) => b.id === id);
  const sceneName = (p, id) => p.scenes.find((s) => s.id === id)?.name || '通用';
  // Scope keys encode the scene and (only when applicable) the physical controller.
  function scope(c, b) {
    if (b.platform === 'gamepad' && !b.model && c.settings.layer === 'model') {
      return c.scene + '|' + c.settings.model;
    }
    return b.scene === c.scene ? '' : c.scene;
  }
  function resolve(c, includeDisabled = false) {
    const result = [];
    for (const b of c.scheme.bindings) {
      if ((b.scene && b.scene !== c.scene) || (b.model && b.model !== c.settings.model)) continue;
      let value = b.base;
      let source = b.scene ? sceneName(c.scheme, b.scene) + '新增' : c.scene ? '继承通用' : '通用';
      if (b.model) source += ' · ' + b.model;
      let disabled = false;
      const apply = (key, name) => {
        if (!Object.hasOwn(b.changes, key)) return;
        const change = b.changes[key];
        if (change) value = change;
        disabled = !change;
        source = name + (disabled ? '停用' : '覆盖');
      };
      if (c.scene && !b.scene) apply(c.scene, sceneName(c.scheme, c.scene));
      if (b.platform === 'gamepad' && !b.model && !disabled) {
        apply(c.scene + '|' + c.settings.model, c.settings.model);
      }
      if (disabled && !includeDisabled) continue;
      result.push({
        ...value,
        platform: b.platform,
        id: b.id,
        source,
        disabled,
        value,
        priority: value.priority ?? 10
      });
    }
    return result.sort((a, b) => a.priority - b.priority);
  }
  function set(c, b, value) {
    const layer = scope(c, b);
    if (layer) b.changes[layer] = value;
    else if (value) b.base = value;
    else c.scheme.bindings.splice(c.scheme.bindings.indexOf(b), 1);
  }
  function affected(p, bindings) {
    return bindings
      .map((b) =>
        [
          K.platforms[b.platform],
          sceneName(p, b.scene),
          b.base.keys.join('+'),
          ...Object.keys(b.changes).map(
            (k) =>
              sceneName(p, k.split('|')[0]) + ' ' + (k.split('|')[1] || '') + (b.changes[k] ? '覆盖' : '停用')
          )
        ].join(' · ')
      )
      .join('\n');
  }
  K.allowErase = (c, rows) => {
    if (ui.layer !== 'model' && rows.some((r) => r.source === ui.model + '覆盖')) {
      K.toast('请先切换到「仅此型号」处理型号覆盖');
      return false;
    }
    const defs = rows
      .map((r) => record(c, r.id))
      .filter((b) => !scope(c, b) && Object.keys(b.changes).length);
    return !defs.length || confirm('将同时删除以下覆盖与停用记录\n' + affected(c.scheme, defs));
  };
  K.erase = (c, rows) => rows.forEach((r) => set(c, record(c, r.id), null));
  const triggers = [
    '单击',
    '双击',
    '多次点击',
    '按住',
    '长按',
    '松开',
    '切换',
    '方向',
    '滑动',
    '拖拽',
    '自定义'
  ];
  const policies = ['互斥动作', '条件互斥', '允许同时触发'];
  const number = (name, label, value, min = '0.001', step = 'any') =>
    `<label>${label}<input type="number" min="${min}" step="${step}" name="${name}" value="${esc(value)}"></label>`;
  const field = (name, label, value = '') =>
    `<label>${label}<input name="${name}" value="${esc(value)}"></label>`;
  const choice = (name, label, choices, value) =>
    `<label>${label}<select name="${name}">${options(choices, value)}</select></label>`;
  function condition(c, r) {
    return [...(r.refs || []).map(c.title), r.condition].filter(Boolean).join(' 且 ');
  }
  function summary(c, r) {
    return [
      r.trigger,
      r.custom,
      r.duration && r.duration + ' 秒',
      r.interval && '间隔 ' + r.interval + ' 秒',
      condition(c, r),
      r.policy
    ]
      .filter(Boolean)
      .join(' · ');
  }
  K.inputs = (c, platform) => (platform === 'gamepad' ? ['A', 'B', 'X', 'Y'] : []);
  K.editFields = (c, r) =>
    choice(
      'key',
      '输入位',
      K.inputs(c, r.platform).map((k) => [k, K.label(c, r.platform, k)]),
      r.keys[0]
    );
  K.readInput = (v, data) => {
    v.keys = [data.key];
  };
  function edit(id) {
    const c = K.ctx;
    const r = c.rows.find((x) => x.id === id);
    const b = record(c, id);
    const key = scope(c, b);
    if (r.source === ui.model + '覆盖' && ui.layer !== 'model')
      return K.toast('切换到「仅此型号」编辑或恢复型号覆盖');
    const dialog = form(
      (key ? '设置覆盖' : '编辑映射') + ' · ' + K.describe(c, r),
      K.editFields(c, r) +
        choice('trigger', '触发方式', triggers, r.trigger) +
        field('custom', '方向、次数或自定义说明', r.custom) +
        '<div class="form-grid">' +
        number('duration', '时长（秒）', r.duration) +
        number('interval', '间隔（秒）', r.interval) +
        '</div>' +
        '<label>条件引用 · 可多选<select multiple name="refs">' +
        c.state.items
          .map(
            (i) =>
              `<option value="${esc(i.id)}" ${r.refs?.includes(i.id) ? 'selected' : ''}>${esc(c.title(i.id))}</option>`
          )
          .join('') +
        '</select></label>' +
        field('condition', '附加条件', r.condition) +
        choice('policy', '同键判定', policies, r.policy) +
        number('priority', '优先级 · 数字小的优先', r.priority, 1, 1),
      (data, _, fd) => {
        if (!data.priority) return '请输入优先级';
        const value = {
          ...r.value,
          trigger: data.trigger,
          custom: data.custom.trim(),
          condition: data.condition.trim(),
          refs: fd.getAll('refs'),
          policy: data.policy,
          priority: Number(data.priority)
        };
        for (const k of ['duration', 'interval']) {
          if (data[k]) value[k] = Number(data[k]);
          else delete value[k];
        }
        const error = K.readInput(value, data, fd, c, r);
        if (error) return error;
        update(() => set(c, b, value));
        K.show(r.platform, r.targets[0], value.keys[0]);
      }
    );
    K.setupInputs?.(dialog, c, r);
  }
  function manage(type, action) {
    const c = K.ctx;
    const p = c.scheme;
    const plans = type === 'plan';
    const list = plans ? c.controls.plans : p.scenes;
    const current = plans ? p : list.find((s) => s.id === c.scene);
    const label = plans ? '控制方案' : '操作场景';
    if (action !== 'new' && !current) return K.toast('通用操作不可删除或改名');
    if (action === 'delete') {
      if (plans && list.length === 1) return K.toast('至少保留一套方案');
      const bindings = plans ? p.bindings : window.UID.sceneBindings(p,c.scene);
      if (!confirm('删除' + label + '「' + current.name + '」及其布局与下列记录？\n' + affected(p, bindings)))
        return;
      update(() => {
        if (plans) {
          window.UID.detachPlan(c.state, p);
          list.splice(list.indexOf(current), 1);
          ui.plan = list[0].id;
        } else window.UID.removeLocal(c.state, p, c.scene);
        ui.key = ui.game = ui.scene = '';
        ui.editScope = 'base';
        ui.deviceOverride = false;
      });
      return;
    }
    const name = prompt(
      label + '名称',
      action === 'new' ? '' : current.name + (action === 'copy' ? ' · 副本' : '')
    )?.trim();
    if (!name) return;
    update(() => {
      if (action === 'rename') {
        if (!plans) window.UID.renameGame(c.state, window.UID.forLocal(c.state, p.id, c.scene), name);
        else current.name = name;
        return;
      }
      const fresh =
        action === 'copy'
          ? { ...structuredClone(p), id: uid(), name }
          : plans
            ? K.plan(name)
            : { id: uid(), name };
      list.push(fresh);
      if (plans) {
        if (action === 'copy') window.UID.copyPlan(c.state, p, fresh);
        ui.sheet = '';
        ui.plan = fresh.id;
        if (action === 'new') ui.scene = '';
      } else ui.scene = fresh.id;
      ui.editScope = ui.scene ? 'scene' : 'base';
      ui.deviceOverride = false;
      ui.game = ui.key = '';
    });
  }
  const menu = (type, items) =>
    `<label><select class="field-input" data-change="${type}Command" aria-label="管理${type === 'plan' ? '方案' : '场景'}">${options([['', '管理'], ...items], '')}</select></label>`;
  K.toolbar = (c) =>
    select(
      'plan',
      c.controls.plans.map((p) => [p.id, p.name]),
      c.scheme.id,
      '方案 '
    ) +
    menu('plan', [
      ['new', '新建方案'],
      ['copy', '复制方案'],
      ['rename', '改名'],
      ['delete', '删除']
    ]) +
    select('scene', [['', '通用'], ...c.scheme.scenes.map((s) => [s.id, s.name])], c.scene, '场景 ') +
    menu('scene', [
      ['new', '新建场景'],
      ['rename', '改名'],
      ['delete', '删除']
    ]);
  for (const type of ['plan', 'scene']) {
    K.changes[type] = (id) => {
      // Copied plans share scene IDs. context() falls back to general for unrelated plans.
      if (type === 'plan') ui.compare = ui.compareScene = undefined;
      ui[type] = id;
      if (type === 'plan') {
        const plan = K.ctx.controls.plans.find(p => p.id === id);
        const game = K.ctx.layout.game;
        ui.scene = window.UID.localId(game, id) || plan?.scenes.find(s => s.id === ui.scene)?.id || '';
      }
      ui.editScope = ui.scene ? 'scene' : 'base';
      ui.deviceOverride = false;
      ui.game = ui.key = '';
      redraw();
    };
    K.changes[type + 'Command'] = (action, el) => {
      el.value = '';
      if (action) manage(type, action);
    };
  }
  K.card = (c, r) => {
    const b = record(c, r.id),
      layer = scope(c, b);
    const restore = Object.hasOwn(b.changes, layer);
    const position = K.position(c, r);
    const name = K.describe(c, r);
    return `<section class="binding" data-row="${esc(r.id)}">
      <h3><span>${K.platforms[r.platform]}</span> ${esc(position)}${position === name ? '' : '　' + esc(name)}</h3>
      <p>${esc(summary(c, r))} <small>${esc(r.source)} · 优先级 ${r.priority}</small></p>
      ${r.disabled ? '' : button('edit', layer ? '覆盖' : '编辑', r.id) + button('jump', '定位', r.id) + button('remove', layer ? '停用' : '解除', r.id, 'danger')}
      ${restore ? button('restore', '恢复继承', r.id) : ''}</section>`;
  };
  K.panels.push((c) => {
    for (const r of resolve(c, true).filter((r) => r.disabled && r.platform === ui.view)) {
      K.$('#resource-detail').insertAdjacentHTML('beforeend', K.card(c, r));
    }
  });
  Object.assign(K.actions, {
    edit,
    restore(id) {
      update((c) => {
        const b = record(c, id);
        delete b.changes[scope(c, b)];
      });
    }
  });
  Object.assign(K, { resolve, scope, set, record, summary, condition, number, choice, field, sceneName });
})();
