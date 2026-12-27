'use strict';
(() => {
  const G = window.GW;
  const { btn, esc, box, input, select, grid, actions, title, dialog, fieldData } = G.ui;
  const records = (c) =>
    c.w.entries.filter((e) => !e.archived && e.id !== c.s.id).map((e) => [e.id, title(e, c.idx)]);
  const opt = (rows, none = '请选择') => [['', none], ...rows];
  const num = (k, name, value, extra = '') => input(k, name, value, 'type="number" step="any" ' + extra);
  const local = (c, id) => G.related(c.idx, 'variables', id);
  function branchFields(c, row, n) {
    const vars = local(c, c.s.id)
      .filter((v) => G.numeric.includes(v.type) || v.type === 'state')
      .map((v) => [v.name, v.name]);
    return `<fieldset data-branch><legend>分支 ${n + 1}</legend>${grid(select('ref' + n, '使用文案', opt(records(c)), row.entryId, 'required'), num('priority' + n, '优先级 · 较小值优先', row.priority || 0), select('when' + n, '取值变量', opt(vars, '使用本组变量'), row.when), input('equals' + n, '状态等于', row.equals, 'placeholder="数值区间请留空"'), num('min' + n, '下限', row.min ?? ''), num('max' + n, '上限', row.max ?? ''))}${actions(box('openMin' + n, '不含下限', '1', row.openMin), box('openMax' + n, '不含上限', '1', row.openMax), box('otherwise' + n, '默认分支', '1', row.otherwise), btn('delete-row', '移除', '' + n))}</fieldset>`;
  }
  function taskFields(c, row, n) {
    return `<div data-trigger>${grid(select('trigger' + n, '触发方式', ['单击', '双击', '多次点击', '按住', '长按', '松开', '切换', '方向', '滑动', '拖拽', '自定义'], row.trigger), select('device' + n, '输入设备', opt(Object.entries(G.platforms), '通用'), row.platform), select('target' + n, '表达模板', opt(records(c)), row.entryId, 'required'), btn('delete-row', '移除', '' + n))}</div>`;
  }
  function variableFields(c, v) {
    const numeric = G.numeric.includes(v.type);
    const available = local(c, c.s.id).filter((a) => a.id !== v.id);
    const numbers = opt(available.filter((x) => G.numeric.includes(x.type)).map((a) => [a.name, a.name]));
    let value = '';
    if (['name', 'text'].includes(v.type)) {
      const variants = G.related(c.idx, 'variants', v.ref).filter((x) => x.key !== 'default');
      return (
        grid(
          select('ref', '引用条目', opt(records(c)), v.ref, 'required'),
          select(
            'variant',
            '表达版本',
            [['default', '标准'], ...variants.map((x) => [x.key, x.name])],
            v.variant
          )
        ) + '<p>这里仅读取同语言正式稿。缺少正式稿时会列入交付缺口。</p>'
      );
    }
    if (v.type === 'switch') {
      return (
        select(
          'from',
          '分支取值',
          opt(
            available
              .filter((x) => G.numeric.includes(x.type) || x.type === 'state')
              .map((a) => [a.name, a.name])
          ),
          v.from
        ) +
        '<p>按原始值判断。比例 15% 填 0.15，区间留空的一端不限。</p><div data-extra>' +
        (v.branches || [{}]).map((b, i) => branchFields(c, b, i)).join('') +
        '</div>' +
        btn('add-row', '＋ 分支')
      );
    }
    if (v.type === 'key' || v.type === 'action') {
      const plans = c.p.controls?.plans || [],
        plan = plans.find((a) => a.id === v.plan) || plans[0];
      if (!plan) return '<p class="gw-warning">请先在操作映射中建立控制方案。</p>';
      const targets = c.p.items.filter((a) => c.p.groups.find((g) => g.id === a.groupId)?.fixedRole);
      const bindings = plan.bindings.map((b) => [
        b.id,
        b.base.keys.join(' + ') + ' · ' + b.base.trigger + ' · ' + b.id
      ]);
      return (
        grid(
          select(
            'plan',
            '控制方案',
            plans.map((x) => [x.id, x.name]),
            plan.id
          ),
          select(
            'scene',
            '操作场景',
            opt(
              plan.scenes.map((x) => [x.id, x.name]),
              '通用'
            ),
            v.scene
          ),
          select('action', '目标操作', opt(targets.map((x) => [x.id, x.title])), v.action, 'required'),
          select('platform', '输入设备', Object.entries(G.platforms), v.platform),
          select('model', '手柄型号', ['Xbox', 'PlayStation', 'Switch Pro'], v.model),
          select('strategy', '映射选择', Object.entries(G.policies), v.strategy),
          select('binding', '指定映射', opt(bindings, '未指定'), v.binding),
          select(
            'style',
            '按键显示',
            [
              ['text', '文字'],
              ['icon', '键帽'],
              ['both', '键帽和文字']
            ],
            v.style
          ),
          select('touch', '触屏按钮正式名称', opt(records(c), '未指定'), v.touch),
          input('separator', '替代输入连接词', v.separator ?? ' 或 '),
          input(
            'priority',
            '首选映射标识 · 依次填写',
            (v.priority || []).join('，'),
            'placeholder="可留空，默认采用方案优先级"'
          )
        ) +
        (v.type === 'action'
          ? '<p>表达模板可写成「按 {按键}」或「长按 {按键} {时长} 秒」，需逐条批准。</p><div data-extra>' +
            (v.templates || [{}]).map((a, i) => taskFields(c, a, i)).join('') +
            '</div>' +
            btn('add-row', '＋ 操作表达')
          : '<p>按键改绑会自动更新，触发方式变化后需复核固定措辞。</p>')
      );
    }
    if (v.type === 'ratio')
      value = grid(
        select('from', '分子', numbers, v.from, 'required'),
        select('over', '分母', numbers, v.over, 'required')
      );
    else {
      const timing = v.type === 'input' ? 'runtime' : v.timing || 'simulation';
      let source = '';
      if (timing === 'attribute') {
        const item = c.p.items.find((a) => a.id === v.object);
        source =
          select('object', '胶囊', opt(c.p.items.map((a) => [a.id, a.title])), v.object, 'required') +
          select(
            'field',
            '属性',
            opt((item?.attrs || []).map((a) => [a.key, a.key + ' · ' + a.value])),
            v.field,
            'required'
          );
      } else if (timing === 'economy') {
        const economy = c.p.economy,
          models = economy.ecModels;
        const model = models.find((x) => x.id === v.modelId) || models[0];
        const choices = model
          ? [...window.EC.scene(c.p, model.id, v.planId || '').entries.values()].map((x) => [
              x.key,
              x.name + ' · ' + x.unit
            ])
          : [];
        source =
          select(
            'modelId',
            '推演模型',
            models.map((x) => [x.id, x.name]),
            model?.id,
            'required'
          ) +
          select(
            'planId',
            '推演方案',
            opt(
              economy.ecPlans.map((x) => [x.id, x.name]),
              '基础设计'
            ),
            v.planId
          ) +
          select('field', '取值对象', opt(choices), v.field, 'required');
      } else if (timing !== 'simulation') {
        source =
          input('field', '运行时字段', v.field, 'required placeholder="例如 portable.oxygen"') +
          (timing === 'record'
            ? input('record', '记录时机', v.record, 'required')
            : input('object', '取值对象', v.object, 'placeholder="例如随身瓶"'));
      }
      value = grid(
        select(
          'timing',
          '取值来源',
          v.type === 'input' ? [['runtime', '玩家输入']] : Object.entries(G.timings),
          timing
        ),
        source,
        !['attribute', 'economy'].includes(timing)
          ? input('example', '模拟值', v.example, numeric ? 'type="number" step="any"' : '')
          : '',
        v.type === 'input' ? num('limit', '最多字符', v.limit || 32) : ''
      );
      if (v.type === 'external')
        value += '<p class="gw-warning">外部文本待核验，登记为正式文案后再引用。</p>';
    }
    if (numeric) {
      value +=
        grid(
          select(
            'format',
            '显示格式',
            Object.entries(G.formats),
            v.format || (v.type === 'ratio' ? 'percent' : 'decimal')
          ),
          num('digits', '小数位', v.digits || 0, 'min="0" max="10"'),
          select('round', '取整方式', Object.entries(G.rounding), v.round),
          input('unit', '单位', v.unit),
          num('factor', '单位换算倍数', v.factor || 1, 'min="0.000000000001"'),
          v.format === 'range' ? select('upper', '区间上限变量', numbers, v.upper, 'required') : ''
        ) +
        actions(
          box('group', '千位分隔', '1', v.group),
          box('signed', '显示正号', '1', v.signed),
          box('once', '一次性效果', '1', v.once)
        ) +
        input('literal', '核对正文中的固定值', v.literal, 'placeholder="例如 15%，仅当明确写在正文时检查"');
    }
    return value;
  }
  function read(form, id, entryId) {
    const d = fieldData(form),
      v = { ...d, id, entryId };
    for (const k of ['factor', 'limit', 'digits']) if (k in v) v[k] = Number(v[k]);
    for (const k of ['group', 'signed', 'once']) v[k] = !!d[k];
    if (d.type === 'action' || d.type === 'key') {
      v.priority = (d.priority || '')
        .split(/[,，\n]+/)
        .map((a) => a.trim())
        .filter(Boolean);
      v.templates = [...form.querySelectorAll('[data-trigger]')].map((_, i) => ({
        platform: d['device' + i],
        trigger: d['trigger' + i],
        entryId: d['target' + i]
      }));
    }
    if (d.type === 'switch')
      v.branches = [...form.querySelectorAll('[data-branch]')].map((_, i) => {
        const a = {
          entryId: d['ref' + i],
          when: d['when' + i],
          equals: d['equals' + i],
          priority: Number(d['priority' + i])
        };
        for (const k of ['openMin', 'openMax', 'otherwise']) a[k] = !!d[k + i];
        for (const k of ['min', 'max']) if (d[k + i] !== '') a[k] = Number(d[k + i]);
        return a;
      });
    v.required = !!d.required;
    return v;
  }
  function editVariable(c, id) {
    const old = c.idx.variables.get(id),
      entryId = c.e.id;
    const template = old || { type: 'number' };
    dialog({
      title: old ? '编辑变量' : '新建变量',
      wide: true,
      content:
        grid(
          input('name', '变量名', old?.name, 'required placeholder="例如剩余氧气"'),
          select('type', '类型', Object.entries(G.variableTypes), template.type)
        ) +
        box('required', '每稿必须包含此变量', '1', old?.required) +
        '<div data-var-fields>' +
        variableFields(c, template) +
        '</div>',
      other: old ? btn('remove-var', '移除变量', '', 'gw-danger') : '',
      setup(form, el, fail) {
        const render = (v) => {
          try {
            form.querySelector('[data-var-fields]').innerHTML = variableFields(c, v);
          } catch (e) {
            fail(e);
          }
        };
        form.onchange = (e) => {
          if (
            !['type', 'ref', 'timing', 'modelId', 'planId', 'object', 'plan', 'format'].includes(
              e.target.name
            )
          )
            return;
          const v = read(form, id, entryId);
          if (e.target.name === 'type') render({ type: v.type });
          else {
            if (['timing', 'modelId', 'object'].includes(e.target.name)) v.field = '';
            render(v);
          }
        };
        form.addEventListener('click', (e) => {
          const b = e.target.closest('[data-gw]');
          if (!b) return;
          if (b.dataset.gw === 'remove-var') {
            dialog({
              title: '移除变量',
              content: '<p>现有正文中的占位符会标为未声明，对应的语言标签与语法设置也会移除。</p>',
              submit: '移除',
              save() {
                c.change((t) => t.remove('variables', id));
                el.close();
              }
            });
            return;
          }
          if (!['add-row', 'delete-row'].includes(b.dataset.gw)) return;
          const v = read(form, id, entryId),
            list = v.type === 'action' ? v.templates : v.branches;
          if (b.dataset.gw === 'add-row') list.push({});
          else list.splice(Number(b.dataset.key), 1);
          render(v);
        });
      },
      save(data, form) {
        const v = read(form, id, entryId);
        if (['key', 'action'].includes(v.type)) G.check(v.plan && v.action, '请先选择控制方案和目标操作');
        c.change((t) => G.variable(t, v), '变量已保存');
      }
    });
  }
  function insert(field, name) {
    if (!field) return;
    field.setRangeText('{' + name + '}', field.selectionStart, field.selectionEnd, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.focus();
  }
  function tokenBar(c, id) {
    return `<div class="gw-tokenbar">${actions(...local(c, id).map((v) => btn('token', '{' + v.name + '}', v.id)), btn('form-preview', '预览'))}<div data-form-preview hidden></div></div>`;
  }
  function bindTokenBar(c, form, id, revision) {
    const field = form.elements.text,
      panel = form.querySelector('[data-form-preview]');
    if (!panel) return;
    const draw = () => {
      if (panel.hidden) return;
      const { settings, env } = G.liveInputs(c);
      panel.innerHTML = G.previewBlock(c, { ...revision, text: field.value }, settings, env);
      G.fitPreview(panel, G.projectLayout(c.p, settings));
    };
    for (const b of form.querySelectorAll('[data-gw=token]'))
      b.onclick = () => insert(field, c.idx.variables.get(b.dataset.key).name);
    form.querySelector('[data-gw=form-preview]').onclick = () => {
      panel.hidden = !panel.hidden;
      draw();
    };
    field.addEventListener('input', draw);
    panel.addEventListener('click', (ev) => {
      const action = ev.target.closest('[data-enlarge]');
      if (!action) return;
      dialog({
        title: '界面设计预览',
        content: '<div class="gw-zoom">' + action.previousElementSibling.outerHTML + '</div>',
        wide: true,
        submit: '',
        cancel: '关闭'
      });
    });
  }
  function editExpression(c, id) {
    const old = c.idx.variants.get(id),
      entryId = c.e.id;
    dialog({
      title: old ? '表达要求' : '新增表达版本',
      content:
        grid(
          input('name', '表达名称', old?.name, 'required placeholder="例如手机窄屏"'),
          input('device', '适用设备', old?.device, 'placeholder="留空则通用"'),
          input('media', '适用媒介', old?.media),
          num('limit', '字数上限 · 0 表示不限', old?.limit || 0, 'min="0"'),
          box('required', '超过上限阻止批准', '1', old?.required)
        ) + '<p>同一条目的每种表达分别修订和批准。</p>',
      save(d) {
        const key = old?.key || G.id('form');
        c.change(
          (t) => G.expression(t, { ...d, entryId, key, id, required: !!d.required, limit: +d.limit }),
          '表达已保存',
          false
        );
        c.dispatch('use-expression', key);
      }
    });
  }
  G.plugins.push({
    setup(c) {
      Object.assign(c.handlers, {
        variable: (id) => editVariable(c, id),
        'insert-var': (id) => insert(c.writeField?.(), c.idx.variables.get(id).name),
        expression: (id) => editExpression(c, id),
        'use-expression': (k) => {
          c.s.previewRevision = '';
          c.s.variant = k;
          c.s.revision = '';
          c.s.caret = null;
          c.s.detail = 'preview';
          if (c.s.view === 'review') c.go('write', c.s.id);
          else c.draw();
        }
      });
    }
  });
  Object.assign(G, { tokenBar, bindTokenBar });
})();
