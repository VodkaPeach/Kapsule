'use strict';
(() => {
  const G = window.GW;
  const { id, valid, check, plain, slot } = G;
  const taskTypes = {
    draft: '起草',
    rewrite: '改写',
    revision: '按意见返修',
    inspect: '审校',
    translate: '翻译',
    terms: '术语整理'
  };
  const targetKey = (r) => slot(r.entryId, r.lang, r.variant);
  function prepare(p, owner, request) {
    const w = p.writing,
      idx = G.index(w);
    const { name, type, goal, revisions = [], usages = [], entries = [], referenceNames = [] } = request;
    check(valid(owner) && valid(name) && Object.hasOwn(taskTypes, type), '请填写任务名称并检查工程');
    const taskId = id('task'),
      rights = [],
      targets = [];
    const fields =
      type === 'inspect' || type === 'terms'
        ? ['feedback', ...(type === 'inspect' && request.allowText ? ['text'] : [])]
        : ['text', 'feedback'];
    const known = new Set();
    function include(e, r, position) {
      const lang = (type === 'translate' ? request.lang : r?.lang) || w.language;
      const variant = r?.variant || 'default';
      const entryId = e?.id || id('text');
      const right = {
        entryId,
        lang,
        variant,
        baseId: r?.id || '',
        usageId: position?.id || '',
        stamp: position?.stamp || '',
        fields
      };
      const scope = targetKey(right);
      if (known.has(scope)) return;
      if (type === 'revision') check(r && idx.status(r) === 'returned', '只能将已退回的候选送交返修');
      if (type === 'translate')
        check(lang !== w.language && r?.lang === w.language, '请指定译入语言和主要创作语言的原文');
      check(!e?.archived, '已归档的条目不能进入任务');
      const target = {
        entryId,
        lang,
        variant,
        baseId: r?.id || '',
        title: e?.title || position?.name || '',
        text: r?.text || ''
      };
      if (e)
        for (const key of [
          'category',
          'speaker',
          'listener',
          'tone',
          'purpose',
          'duration',
          'limit',
          'context'
        ])
          if (e[key]) target[key] = e[key];
      if (request.includeContext === false) delete target.context;
      target.positions = (position ? [position] : idx.positions(entryId)).map(
        ({ id, name, condition, required }) => ({ id, name, condition, required })
      );
      if (type === 'revision')
        target.instructions = (idx.history.get(r.id) || [])
          .filter((d) => ['return', 'comment'].includes(d.action))
          .map((d) => d.note);
      right.title = target.title;
      known.add(scope);
      rights.push(right);
      targets.push(target);
    }
    for (const k of revisions) {
      const r = idx.revisions.get(k);
      check(r, '任务的原稿已变化');
      include(idx.entries.get(r.entryId), r);
    }
    for (const k of entries) {
      const e = idx.entries.get(k);
      check(e, '引用条目不存在');
      include(e, idx.newest(k, request.sourceLang || w.language, request.variant || 'default'));
    }
    for (const k of usages) {
      const u = idx.usages.get(k);
      check(u && !u.archived, '使用位置已变化');
      include(idx.entries.get(u.entryId), idx.newest(u.entryId), u);
    }
    check(rights.length, '请选择需要处理的正文或使用位置');
    const at = new Date().toISOString();
    const grant = { id: taskId, owner, name, type, goal: goal || '', at, rights, referenceNames };
    const packet = {
      type: 'kapsule-writing-task',
      version: 1,
      taskId,
      name,
      goal: goal || '',
      purpose: taskTypes[type],
      targets,
      fields,
      references: request.references || [],
      rules: [
        '只返回 reply 结构的 JSON，保留 taskId。仅可填写各目标允许的字段。遗漏项留给策划，不代表删除。',
        '按目标的 entryId、lang、variant 和 baseId 标明改写依据。每稿用独立 id。不要写批准记录、签名、位置确认或删除操作。',
        'feedback 每项包含 id、entryId、lang、variant、原文片段 quote、问题 message、依据 basis 和建议 suggestion。'
      ],
      reply: {
        type: 'kapsule-workspace',
        version: 1,
        workspace: 'writing',
        scope: 'all',
        mode: 'delta',
        taskId,
        name,
        batch: { name, agent: '', model: '', generatedAt: '' },
        texts: [],
        feedback: []
      }
    };
    for (const feature of G.features) feature.task?.(p, request, packet, grant);
    return { grant, packet };
  }
  // Local grants never come from the packet. Resolve the base, comparison group and role locally.
  function authorize(p, d, opt) {
    if (!d.taskId) {
      check(!opt.grant && !opt.expectedTask, '回传缺少本机任务标识');
      return null;
    }
    const grant = opt.grant;
    check(
      grant &&
        grant.id === d.taskId &&
        grant.owner === opt.targetProject &&
        (!opt.expectedTask || opt.expectedTask === grant.id),
      '缺少本机原工程的任务授权，不能按文件自报权限接收'
    );
    const idx = G.index(p.writing);
    const rights = new Map(grant.rights.map((r) => [targetKey(r), r]));
    opt.rightFor = (row) =>
      rights.get(slot(row.entryId, row.lang || d.language || p.writing.language, row.variant || 'default'));
    return (kind, row) => {
      const right = opt.rightFor(row),
        area = kind === 'texts' ? 'text' : kind === 'feedback' ? 'feedback' : '';
      if (!right || !area || !right.fields.includes(area)) return '超出本机任务允许的条目、语种或字段';
      const base = right.baseId && idx.revisions.get(right.baseId),
        u = idx.usages.get(right.usageId);
      if (right.baseId && (!base || base.entryId !== right.entryId)) return '原稿已不存在，无法核实任务依据';
      if (
        right.usageId &&
        (!u || u.stamp !== right.stamp || u.archived || (u.entryId && u.entryId !== row.entryId))
      )
        return '原使用位置已变化，请重新安排任务';
      return '';
    };
  }
  const authorizedBase = (opt, row) => opt.rightFor?.(row)?.baseId;
  function incomingTarget(t, row, opt, apply = false) {
    const right = opt.rightFor?.(row),
      u = t.idx.usages.get(right?.usageId);
    if (!right || !u || u.entryId || u.archived || u.stamp !== right.stamp) return;
    const entry = { id: row.entryId, title: u.name, refs: u.owner ? [u.owner] : [] };
    if (apply) {
      t.entry(entry);
      t.usage({ id: u.id, entryId: entry.id });
    }
    return entry;
  }
  function* acceptFeedback({ t, d, opt, add, ensureBatch }) {
    const known = new Set(t.w.batches.flatMap((b) => (b.feedback || []).map((v) => v.origin)));
    const ids = new Set(),
      scope = new Set(d.ids);
    for (const row of d.feedback) {
      yield;
      check(
        plain(row) &&
          valid(row.id) &&
          !ids.has(row.id) &&
          valid(row.entryId) &&
          (row.lang === undefined || valid(row.lang)) &&
          (row.variant === undefined || valid(row.variant)) &&
          typeof row.message === 'string' &&
          row.message.trim(),
        '每项反馈需有标识、对应文案和内容'
      );
      ids.add(row.id);
      if (d.scope === 'selection') check(scope.has(row.entryId), '审校建议超出所选条目范围');
      const origin = JSON.stringify([d.taskId || d.source, row.id, window.WorkspaceIO.fingerprint(row)]);
      if (known.has(origin)) continue;
      const entry = t.idx.entries.get(row.entryId);
      const revision =
        t.idx.revisions.get(authorizedBase(opt, row)) ||
        t.idx.newest(row.entryId, row.lang || d.language || t.w.language, row.variant);
      const note = {
        id: row.id,
        entryId: row.entryId,
        origin,
        revisionId: revision?.id || ''
      };
      for (const key of ['quote', 'message', 'basis', 'suggestion', 'confidence', 'category'])
        note[key] = typeof row[key] === 'string' ? row[key] : '';
      const line = add(
        'feedback',
        row,
        note.quote,
        note.message,
        () => {
          const batch = ensureBatch();
          (batch.feedback ??= []).push(note);
        },
        {
          label: '审校建议',
          reason: !entry ? '缺少对应条目' : !revision ? '该语种或表达版本尚无对应稿件' : ''
        }
      );
      line.title = entry?.title || row.entryId;
      line.revision = revision;
      line.feedback = note;
      if (line.selected) line.targetId = note.revisionId;
    }
  }
  G.features.push({
    validate(p) {
      for (const b of p.writing.batches) {
        if (b.feedback)
          check(
            Array.isArray(b.feedback) &&
              b.feedback.every(
                (f) => plain(f) && valid(f.id) && valid(f.entryId) && typeof f.message === 'string'
              ),
            '反馈记录无效'
          );
        if (b.range)
          check(
            Array.isArray(b.range) && b.range.every((v) => valid(v) || (plain(v) && valid(v.entryId))),
            '批次范围无效'
          );
      }
    }
  });
  Object.assign(G, { taskTypes, prepare, authorize, authorizedBase, incomingTarget, acceptFeedback });
})();
