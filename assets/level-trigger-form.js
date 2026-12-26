'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const { btn, ib, block, row, item, note, optional, editDraft, choices } = L;
  const natural = 'min="0" required';
  const freshResponse = (type = 'emit', id) => {
    const a = { type };
    if (L.objectOps.has(type))
      a.target = type === 'spawn' ? { kind: 'generator' } : { kind: 'object', ref: id || '' };
    if (['state', 'resource'].includes(type))
      Object.assign(a, { mode: 'set', value: type === 'state' ? true : 0 });
    if (['take', 'give'].includes(type)) a.count = 1;
    if (type === 'delay') a.seconds = 1;
    return a;
  };
  const condition = (op = 'state') =>
    ['all', 'any', 'not'].includes(op)
      ? { op, args: [condition()] }
      : op === 'area' || op === 'text'
        ? { op }
        : {
            op,
            cmp: ['resource', 'item', 'time'].includes(op) ? 'gte' : 'eq',
            value: op === 'door' ? 'open' : op === 'state' ? true : 1
          };
  function eventFields(a, c) {
    const { draft, pick, text, num } = a,
      ev = draft.event,
      t = ev.type;
    let body = pick('event.type', '发生什么', L.events, true);
    if (['enter', 'leave', 'stay'].includes(t)) body += pick('event.objectId', '区域', c.areas);
    if (['interact', 'spawn', 'remove'].includes(t)) {
      body += pick(
        'event.source',
        '事件来源',
        t === 'interact'
          ? { object: '具体实例', capsule: '同一胶囊' }
          : { all: '全部', object: '具体实例', capsule: '同一胶囊' },
        true
      );
      if (ev.source === 'capsule') body += pick('event.capsuleId', '胶囊', c.items);
      else if (ev.source !== 'all') body += pick('event.objectId', '对象', c.objects);
    }
    if (['gain', 'lose'].includes(t)) body += pick('event.itemId', '物品', c.items);
    if (['timer', 'stay'].includes(t))
      body +=
        num('event.seconds', t === 'stay' ? '停留（秒）' : '起始秒数', natural) +
        num('event.interval', '重复间隔（秒）', 'min="0.001" placeholder="留空为单次"');
    if (t === 'arrival') {
      const r = c.m.routes.get(ev.routeId || c.routes[0]?.[0]);
      body +=
        pick('event.routeId', '路线', c.routes, true) +
        pick(
          'event.pointId',
          '路线点',
          optional(
            (r?.points || []).map((p, i) => [p.id, '点 ' + (i + 1) + ' · ' + p.x + ', ' + p.y]),
            '任意路线点'
          )
        );
    }
    if (['state', 'custom'].includes(t))
      body += text('event.key', t === 'state' ? '状态名' : '事件名', 'required');
    if (t === 'interact')
      body +=
        text('event.label', '操作名称', 'placeholder="默认用触发器名称"') +
        num('event.duration', '耗时（秒）', 'min="0"') +
        pick('event.actionId', '动作胶囊', optional(c.items));
    return row(body);
  }
  function renderCondition(a, c, path = 'condition') {
    const { get, pick, text, num, value, area, actions } = a;
    const v = get(path);
    if (!v) return btn('addCondition', '添加条件', 'add', path) + note('没有条件时，事件发生即响应。');
    const group = !!v.args;
    const remove =
      path === 'condition'
        ? ib('clearCondition', 'remove', '移除条件', '', 'danger')
        : actions(path, '移除此条件');
    let body = pick(path + '.op', '判断方式', L.conditions, true);
    const k = v.op;
    if (k === 'area') body += pick(path + '.objectId', '所在区域', c.areas);
    if (k === 'door') body += pick(path + '.objectId', '门实例', c.objects);
    if (k === 'item') body += pick(path + '.itemId', '物品', c.items);
    if (['resource', 'state', 'attribute'].includes(k)) body += text(path + '.key', '名称', 'required');
    if (k === 'text') body += text(path + '.text', '由策划判断', 'required');
    else if (!group && k !== 'area') {
      body += pick(path + '.cmp', '比较', L.comparisons);
      body +=
        k === 'door'
          ? pick(path + '.value', '要求', { open: '开启', closed: '关闭', locked: '上锁' })
          : value(path + '.value', '与此值比较');
    }
    const children = group
      ? v.args.map((_, i) => renderCondition(a, c, path + '.args.' + i)).join('') +
        (k !== 'not' || !v.args.length ? btn('addCondition', '添加子条件', 'add', path + '.args') : '')
      : '';
    return '<div class="ld-condition">' + row(body, remove) + children + '</div>';
  }
  function targetFields(a, c, path, type) {
    const { get, pick, text } = a;
    const can = ['object', 'capsule', 'area', 'tag', 'participant'];
    if (['open', 'close', 'lock', 'enable', 'disable'].includes(type)) can.push('passage');
    if (['enable', 'disable'].includes(type)) can.push('generator', 'trigger');
    const t = get(path);
    let body =
      type === 'spawn'
        ? ''
        : pick(
            path + '.kind',
            '作用于',
            can.map((k) => [k, L.targets[k]]),
            true
          );
    const ref = L.targetTypes[t.kind];
    if (ref)
      body += pick(
        path + '.ref',
        {
          area: '指定区域',
          trigger: '触发器',
          generator: '生成器',
          object: '目标实例',
          capsule: '目标胶囊',
          passage: '通路'
        }[t.kind],
        t.kind === 'area' ? c.areas : c[ref]
      );
    if (t.kind === 'area') body += pick(path + '.capsuleId', '匹配胶囊', optional(c.items, '所有实例'));
    if (t.kind === 'tag') body += text(path + '.tag', '匹配标签', 'required');
    return body;
  }
  function responseFields(a, c, r, i) {
    const k = 'responses.' + i,
      { pick, num, text, value, area } = a;
    let body = pick(k + '.type', '执行操作', L.responses, true);
    if (L.objectOps.has(r.type)) body += targetFields(a, c, k + '.target', r.type);
    if (r.type === 'delay') body += num(k + '.seconds', '延迟秒数', natural);
    if (['give', 'take'].includes(r.type))
      body += pick(k + '.itemId', '物品', c.items) + num(k + '.count', '件数', 'min="1" required');
    if (['state', 'resource'].includes(r.type)) {
      const modes = {
        set: '设为',
        add: '增减',
        formula: '公式求值',
        ...(r.type === 'state' ? { toggle: '切换布尔值' } : {})
      };
      body += text(k + '.key', '名称', 'required') + pick(k + '.mode', '修改方式', modes, true);
      if (r.mode === 'formula') body += text(k + '.formula', '公式', 'placeholder="氧气 - 负重 * 2" required');
      else if (r.mode !== 'toggle') body += value(k + '.value', '值');
    }
    if (['emit', 'goal'].includes(r.type))
      body += text(k + '.key', r.type === 'emit' ? '事件名' : '目标名', 'required');
    if (['custom', 'manual'].includes(r.type))
      body +=
        text(k + '.text', r.type === 'manual' ? '由策划推进' : '仅作说明', 'required') +
        pick(k + '.actionId', '关联胶囊', optional(c.items));
    return item(i, row(body), a.order(k));
  }
  function configure(e, old, objectId, copy) {
    const c = choices(e.sc),
      o = c.m.objects.get(objectId),
      isArea = o?.kind === 'area';
    const base = copy ? { ...structuredClone(copy), id: L.id(), name: copy.name + ' 副本' } : null;
    if (base) {
      delete base.node;
      if (o && base.event.objectId) {
        const id = base.event.objectId;
        base.event.objectId = o.id;
        for (const a of base.responses)
          if (a.target?.kind === 'object' && a.target.ref === id) a.target.ref = o.id;
      }
    }
    const initial = structuredClone(
      old ||
        base || {
          id: L.id(),
          levelId: e.ui.levelId,
          name: o ? e.sc.name(o) + (isArea ? ' · 进入' : ' · 交互') : '触发器 ' + (c.triggers.length + 1),
          enabled: true,
          once: true,
          cooldown: 0,
          event: o ? { type: isArea ? 'enter' : 'interact', objectId: o.id } : { type: 'start' },
          responses: [{ type: 'emit', key: '' }]
        }
    );
    initial.levelId = e.ui.levelId;
    initial.enabled = initial.enabled !== false;
    const ev = initial.event;
    ev.source = ev.capsuleId ? 'capsule' : ev.objectId ? 'object' : 'all';
    for (const a of initial.responses)
      if (a.formula) {
        a.formulaMode = a.mode;
        a.mode = 'formula';
      }
    const draw = (a) => {
      const { text, flag, num, draft } = a;
      return (
        row(
          text('name', '触发器名称', 'required'),
          flag('enabled', '启用'),
          flag('once', '只触发一次'),
          flag('required', '必需机关'),
          num('cooldown', '冷却（秒）', 'min="0"')
        ) +
        (draft.missing?.length ? note('缺少引用，请重新指定后保存。' + draft.missing.join('、')) : '') +
        block('事件', eventFields(a, c)) +
        block('条件', renderCondition(a, c)) +
        block(
          '响应',
          draft.responses.map((r, i) => responseFields(a, c, r, i)).join('') +
            btn('addResponse', '添加响应', 'add') +
            note('从上到下执行。延迟只影响后续响应。开关和显隐仅改变走查状态。')
        ) +
        text('notes', '备注')
      );
    };
    const changed = (path, v, a) => {
      const p = path.slice(0, path.lastIndexOf('.'));
      if (path === 'event.type') {
        const event = { type: v };
        if (v === 'interact') event.source = 'object';
        if (v === 'spawn' || v === 'remove') event.source = 'all';
        if (v === 'timer' || v === 'stay') event.seconds = 1;
        if (o && (isArea ? ['enter', 'stay', 'leave'] : ['interact', 'spawn', 'remove']).includes(v)) {
          event.objectId = o.id;
          event.source = 'object';
        }
        a.set('event', event);
      } else if (path === 'event.source') {
        delete a.draft.event.objectId;
        delete a.draft.event.capsuleId;
      } else if (path === 'event.routeId') delete a.draft.event.pointId;
      else if (path.endsWith('.type')) a.set(p, freshResponse(v, objectId));
      else if (path.endsWith('.op')) a.set(p, condition(v));
      else if (path.endsWith('.kind')) a.set(p, { kind: v });
      else if (path.endsWith('.mode')) {
        const o = a.get(p);
        if (v !== 'formula') delete o.formula;
      }
    };
    function save(next) {
      next.name = next.name.trim();
      delete next.event.source;
      delete next.missing;
      if (!next.name) return '请填写触发器名称';
      for (const r of next.responses) {
        if (r.mode === 'formula') {
          r.mode = r.formulaMode || 'set';
          delete r.value;
        }
        if (r.mode === 'toggle') delete r.value;
        delete r.formulaMode;
      }
      e.ui.graphId = next.id;
      L.putRecord(e, 'triggers', old, next);
    }
    return editDraft(old ? '编辑触发器' : '新建触发器', initial, draw, save, {
      buttons: '保存触发器',
      changed,
      action: (cmd, key, a) => {
        if (cmd === 'addCondition') {
          if (key === 'condition') a.set(key, condition());
          else a.get(key).push(condition());
        }
        if (cmd === 'clearCondition') a.set('condition', undefined);
        if (cmd === 'addResponse') a.draft.responses.push(freshResponse());
      }
    });
  }
  Object.assign(L, { editTrigger: configure, renderCondition });
})();
