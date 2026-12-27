'use strict';
(() => {
  const E = window.EC,
    { check, token } = E;
  const same = (a, b) => window.WorkspaceIO.canonical(a) === window.WorkspaceIO.canonical(b);
  const plain = (a) => a !== null && typeof a === 'object' && !Array.isArray(a);
  const allowedHeader = [
    'type',
    'version',
    'workspace',
    'mode',
    'source',
    'name',
    'scope',
    'delete',
    'baseline'
  ];
  const ident = ({ action, k, id, field }) => JSON.stringify([action, k, id, field ?? '']);
  const covers = (list, k, id, field) =>
    list.some((x) => x.k === k && x.id === id && (!field || !x.field || x.field === field));
  function permission(task, a) {
    const { k, id, action, field } = a,
      { policy } = task;
    const denied = covers(policy.protect, k, id, field);
    const visible = Object.hasOwn(task.baseline, token(k, id));
    const forbidden = denied || !E.collections.includes(k) || E.privateFields.has(field);
    if (forbidden) return { permitted: false, protected: true, reason: '受保护内容' };
    if (action === 'add') return { permitted: policy.add.includes(k), reason: '未允许新增这类对象' };
    if (!visible) return { permitted: false, protected: true, reason: '不在原任务读取范围' };
    const permitted = covers(policy[action], k, id, field);
    return { permitted, reason: action === 'remove' ? '未允许删除此对象' : '未开放此字段' };
  }
  function extendAITask(task, op) {
    const spec = permission(task, op);
    check(!spec.protected, '受保护对象不能在回填中放行，请另建任务');
    const { action, k, id, field } = op;
    const next = structuredClone(task);
    if (spec.permitted) return next;
    next.policy[action].push(action === 'add' ? k : { k, id, ...(field ? { field } : {}) });
    E.validatePolicy(next.design, next.policy);
    next.revision++;
    return next;
  }
  function parseReply(task, raw) {
    const value = typeof raw === 'string' ? JSON.parse(raw) : structuredClone(raw);
    check(plain(value), '请粘贴数值工作区增量 JSON');
    const wrapped = value.type === 'kapsule-economy-reply';
    if (wrapped) {
      check(value.version === 1 && value.taskId === task.id, '请核对回填的任务标识和版本');
      for (const k of Object.keys(value))
        check(
          ['type', 'version', 'taskId', 'patch', 'source', 'analysis', 'generate'].includes(k),
          '未知回填字段 ' + k
        );
      for (const k of ['source', 'analysis'])
        if (value[k] != null) check(typeof value[k] === 'string', '外部说明应为文本');
    }
    const a = wrapped ? value.patch : value;
    check(
      plain(a) &&
        a.type === 'kapsule-workspace' &&
        a.version === 1 &&
        a.workspace === 'economy' &&
        a.mode === 'delta',
      '请提供数值工作区 JSON v1 增量'
    );
    check(a.source === task.source, '请沿用原任务的 source');
    for (const key of Object.keys(a))
      check(allowedHeader.includes(key) || E.collections.includes(key), '任务不接受字段 ' + key);
    if (a.delete !== undefined) {
      check(plain(a.delete), 'delete 需要按对象类别列出标识');
      for (const [k, list] of Object.entries(a.delete))
        check(E.collections.includes(k) && Array.isArray(list), '不支持删除 ' + k);
    }
    // The author cannot supply a replacement baseline or rewrite the original policy.
    delete a.baseline;
    if (wrapped && value.generate != null) E.expandProposal(task, a, value.generate);
    return {
      patch: a,
      source: wrapped ? value.source || '外部建议' : '外部建议',
      analysis: wrapped ? value.analysis || '' : ''
    };
  }
  function operations(s, task, patch) {
    const map = E.byId(s),
      result = [],
      seen = new Set();
    const add = (a) => {
      const key = ident(a);
      check(!seen.has(key), '重复变更 ' + key);
      seen.add(key);
      result.push({ ...a, key, ...permission(task, a) });
    };
    for (const k of E.collections) {
      if (patch[k] != null) check(Array.isArray(patch[k]), k + ' 需要数组');
      const known = new Map((task.design[k] || []).map((r) => [r.id, r]));
      const touched = new Set();
      for (const row of patch[k] || []) {
        E.validateRow(k, row, true);
        const id = row.id,
          before = known.get(id),
          current = map[k].get(id);
        check(!touched.has(id), k + ' 中标识重复 · ' + id);
        touched.add(id);
        if (!before && !current) {
          E.validateRow(k, row);
          check(!Object.keys(row).some((field) => E.privateFields.has(field)), '新增内容请去掉私人说明字段');
          add({ action: 'add', k, id, value: row });
          continue;
        }
        const fields = new Set([
          ...Object.keys(row).filter((field) => !['id', 'unset'].includes(field)),
          ...(row.unset || [])
        ]);
        for (const field of fields) {
          if (before && same(before[field], row[field])) continue;
          const op = {
            action: 'write',
            k,
            id,
            field,
            value: row[field],
            before: before?.[field],
            current: current?.[field]
          };
          add(op);
        }
      }
      for (const id of patch.delete?.[k] || []) {
        check(typeof id === 'string' && id.trim() && !touched.has(id), '不能同时编辑和删除相同对象');
        add({ action: 'remove', k, id, before: known.get(id) });
      }
    }
    check(result.length <= 50000, '单次变更超过 50,000 项，请分批提交');
    return result;
  }
  function candidatePatch(task, ops) {
    const delta = {
      type: 'kapsule-workspace',
      version: 1,
      workspace: 'economy',
      mode: 'delta',
      source: task.source,
      baseline: task.baseline
    };
    const data = { ...E.empty(), ...task.design };
    const records = new Map(),
      added = new Set(),
      visible = new Set([
        ...Object.keys(task.baseline),
        ...(task.design.items || []).map((r) => token('items', r.id))
      ]);
    for (const op of ops) {
      const { k, id, action, field, value } = op;
      if (action === 'remove') {
        ((delta.delete ??= {})[k] ??= []).push(id);
        continue;
      }
      const key = token(k, id);
      if (!records.has(key)) {
        const row = action === 'add' ? structuredClone(value) : { id };
        (delta[k] ??= []).push(row);
        records.set(key, { k, row });
      }
      if (action === 'add') {
        added.add(key);
        continue;
      }
      const r = records.get(key).row;
      if (value === undefined) (r.unset ??= []).push(field);
      else r[field] = structuredClone(value);
    }
    const contextRefs = (r, visit) =>
      window.WorkspaceIO.translateEconomyContext({ ...r }, (kind, id) => {
        visit(kind, id);
        return id;
      });
    const known = new Map();
    for (const k of E.collections) {
      const list = task.design[k] || [];
      for (const row of list) {
        known.set(token(k, row.id), row);
        contextRefs(row, (kind, id) => visible.add(token(kind, id)));
      }
      if (delta[k]?.length) data[k] = [...list, ...delta[k].filter((r) => added.has(token(k, r.id)))];
    }
    for (const { k, row } of records.values()) {
      E.validateRow(k, row, !added.has(token(k, row.id)));
      // Names are resolved only by the editor. A task can reference objects solely by the
      // stable keys it was given, including when an expression is attached to an input leg.
      const expressions = [];
      for (const [field, value] of Object.entries(row))
        if (
          E.schema[k].spec?.[field] === 'expr' ||
          [
            'formula',
            'min',
            'max',
            'condition',
            'initial',
            'capacity',
            'minimum',
            'price',
            'duration',
            'amount'
          ].includes(field)
        )
          expressions.push(value);
      if (k === 'ecRules')
        for (const side of ['inputs', 'outputs'])
          for (const leg of row[side] || []) expressions.push(leg.amount);
      for (const expr of expressions)
        if (typeof expr === 'string')
          for (const match of expr.matchAll(/\[([^\[\]]+)\]/g)) {
            const key = match[1];
            check(
              ['x', 'input', 'first', 'last', 'index'].includes(key) ||
                (key.includes(':') && Object.hasOwn(E.expressionRefs, key.split(':')[0])),
              '任务公式必须使用稳定标识 · ' + key
            );
          }
      const readable = (kind, id) => {
        const ref = token(kind, id);
        check(
          visible.has(ref) || added.has(ref),
          k + '[' + row.id + '] 引用了未选入或不可读的对象 · ' + kind + ' ' + id
        );
      };
      contextRefs(row, readable);
      const full = { ...known.get(token(k, row.id)), ...row };
      for (const field of row.unset || []) delete full[field];
      for (const [kind, id] of E.refs(k, full, data)) readable(kind, id);
    }
    return delta;
  }
  function auditResult(s, candidate, task, selected) {
    const before = E.byId(s),
      after = E.byId(candidate),
      blocked = [];
    const expected = new Set(selected.map(ident));
    const inspect = (a) => {
      const p = permission(task, a);
      if (!expected.has(ident(a)) || !p.permitted)
        blocked.push({ ...a, ...p, key: ident(a), reason: '合并会额外改变未选中的内容' });
    };
    for (const k of E.collections) {
      for (const [id, a] of before[k]) {
        const b = after[k].get(id);
        if (!b) {
          inspect({ k, id, action: 'remove' });
          continue;
        }
        for (const field of new Set([...Object.keys(a), ...Object.keys(b)]))
          if (!same(a[field], b[field])) inspect({ k, id, field, action: 'write' });
      }
      for (const id of after[k].keys()) if (!before[k].has(id)) inspect({ k, id, action: 'add' });
    }
    check(same(s.items, candidate.items), '不能通过数值任务改写共享胶囊');
    return blocked;
  }
  function previewProposal(s, task, raw, options = {}) {
    const X = window.WorkspaceIO;
    const context = E.taskContext(s, task.origin),
      changes = E.changedInputs(s, task, context);
    const reply = parseReply(task, raw),
      all = operations(s, task, reply.patch);
    const selection = options.selected ? new Set(options.selected) : null;
    const chosen = all
      .filter((a) => !selection || selection.has(a.key))
      .map((a) => {
        const overrides = options.overrides;
        return a.action === 'write' && overrides && Object.hasOwn(overrides, a.key)
          ? { ...a, value: overrides[a.key] }
          : a;
      });
    const blocked = chosen.filter((a) => !a.permitted);
    const out = {
      task,
      basis: E.taskBasis(context),
      options: structuredClone(options),
      raw: structuredClone(raw),
      ...reply,
      operations: all,
      chosen,
      changes,
      stale: !!changes.length,
      allowed: false,
      blocked,
      issues: [],
      conflicts: [],
      warnings: []
    };
    if (blocked.length || !chosen.length) return out;
    try {
      const delta = candidatePatch(task, chosen);
      const created = (out.options.created ??= {});
      const c = X.preview(s, delta, { decisions: options.decisions || {}, created });
      out.issues = c.problems;
      out.conflicts = c.conflicts;
      out.warnings = c.warnings;
      if (c.problems.length || !c.changed) return out;
      const candidate = X.commitData(s, c);
      const local = chosen.map((a) => (a.action === 'add' ? { ...a, id: c.m.resolve(a.k, a.id) } : a));
      out.local = local;
      blocked.push(...auditResult(s, candidate, task, local));
      if (!blocked.length) {
        out.candidate = candidate;
        out.allowed = true;
      }
    } catch (e) {
      out.issues = [e.message];
    }
    return out;
  }
  Object.assign(E, { proposalKey: ident, extendAITask, previewProposal });
})();
