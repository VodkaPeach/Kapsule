'use strict';
(() => {
  const G = window.GW;
  const { id, valid, check, plain, index } = G;
  const sourceNames = {
    script: 'C# 脚本',
    scene: '场景',
    prefab: '预制体',
    ui: '界面文件',
    locale: '本地化表',
    config: '配置',
    image: '图片文字',
    voice: '语音',
    runtime: '运行时',
    other: '其他来源'
  };
  const findingKinds = {
    literal: '直接写入',
    reference: '文案引用',
    dynamic: '动态拼接',
    unknown: '用途待判断',
    internal: '疑似内部文字',
    temporary: '临时占位',
    free: '即时生成'
  };
  const labels = {
    unregistered: '未登记',
    unknown: '用途待判断',
    pending: '没有正式稿',
    unchecked: '位置待确认',
    older: '仍用旧稿',
    different: '文字不同',
    missing: '原位置未找到',
    unresolved: '引用待核实',
    dynamic: '动态内容待核实',
    wrong: '引用不一致',
    temporary: '临时内容',
    free: '未批准的即时生成',
    duplicate: '疑似重复登记',
    stale: '核验已过期',
    match: '一致',
    excluded: '内部文字已排除',
    removed: '已核实移除',
    manual: '人工核验',
    candidate: '回收改稿待审'
  };
  const canonical = (v) => window.WorkspaceIO.canonical(v);
  const fingerprint = (v) => window.WorkspaceIO.fingerprint(v);
  const unique = (list, field) =>
    Array.isArray(list) && new Set(list.map((v) => v?.[field])).size === list.length;
  const fields = (row, keys) => keys.split(' ').every((k) => typeof row[k] === 'string');
  const knownSource = (k) => Object.hasOwn(sourceNames, k);
  const scopeFor = (o) => [o.project, o.scope].join('\n');
  const locator = (report, h) => [scopeFor(report), h.id].join('\n');
  const meaning = (hit) => {
    const { path, line, ...rest } = hit;
    return canonical(rest);
  };
  const cols = ['scans', 'resolutions', 'proofs', 'destinations', 'deliveryPlans', 'deliveries'];
  G.collections.push(...cols);
  function validateReport(d) {
    check(
      plain(d) &&
        d.type === 'kapsule-writing-report' &&
        d.version === 1 &&
        valid(d.id) &&
        valid(d.engine) &&
        valid(d.project) &&
        valid(d.scope) &&
        valid(d.revision) &&
        typeof d.build === 'string' &&
        typeof d.partial === 'boolean' &&
        valid(d.language) &&
        ['scanner', 'manual', 'ai'].includes(d.source),
      '请使用带工程标识、版本和检查范围的回收报告'
    );
    check(!d.taskId || d.source === 'ai', '带任务标识的报告必须按本机回收任务核对');
    check(
      unique(d.sources, 'key') &&
        d.sources.every(
          (s) =>
            plain(s) &&
            knownSource(s.key) &&
            ['checked', 'incomplete', 'empty', 'failed'].includes(s.status) &&
            Number.isSafeInteger(s.count) &&
            s.count >= 0
        ),
      '来源覆盖记录无效'
    );
    check(
      Array.isArray(d.problems) &&
        d.problems.every(
          (v) => plain(v) && knownSource(v.source) && fields(v, 'path reason') && v.reason.trim()
        ),
      '未知来源说明无效'
    );
    check(
      Array.isArray(d.files) &&
        d.files.every(
          (v) => plain(v) && knownSource(v.source) && typeof v.path === 'string' && valid(v.digest)
        ),
      '文件记录无效'
    );
    check(
      unique(d.findings, 'id') &&
        d.findings.every(
          (h) =>
            plain(h) &&
            valid(h.id) &&
            knownSource(h.source) &&
            Object.hasOwn(findingKinds, h.kind) &&
            fields(h, 'text entryId usageId object field path evidence') &&
            h.path.trim() &&
            Number.isSafeInteger(h.line) &&
            h.line >= 0 &&
            (!h.entryId || valid(h.entryId)) &&
            (!h.usageId || valid(h.usageId)) &&
            valid(h.lang) &&
            valid(h.variant) &&
            (h.text.trim() || ['reference', 'dynamic', 'free'].includes(h.kind))
        ),
      '发现位置缺少标识、文字或使用依据'
    );
    return d;
  }
  function registerReport(t, d, { by, foreign = false, task } = {}) {
    validateReport(d);
    check(foreign || valid(by), '请署名确认记录本次来源与检查范围');
    if (d.source === 'ai' && !foreign) G.authorizeScan(d, task, t.project);
    const { changes, ...report } = structuredClone(d);
    const old = t.idx.scans.get(d.id);
    if (old) {
      check(canonical(report) === canonical(old.report), '同一报告标识对应了不同内容，请重新扫描或另存报告');
      if (!old.foreign || foreign) return old;
    }
    const trusted = !foreign && d.source === 'scanner';
    // An ordinary workspace import can reveal a new gap. It cannot erase a local finding or attest coverage.
    const stamps = {};
    if (!foreign)
      for (const h of report.findings) {
        const u = t.idx.usages.get(h.usageId);
        if (u && !u.archived) stamps[h.id] = u.stamp;
      }
    return t.write('scans', {
      id: report.id,
      report,
      at: t.now,
      by: foreign ? '' : by.trim(),
      foreign,
      stamps,
      trusted
    });
  }
  function equivalent(a, b) {
    return (
      a.project === b.project &&
      a.revision === b.revision &&
      a.build === b.build &&
      (a.scope === b.scope || a.scope === 'all')
    );
  }
  function matchesArea(record, plan) {
    return (
      record.project === plan.project &&
      (record.scope === 'all' || plan.scope === 'all' || record.scope === plan.scope)
    );
  }
  function findings(p, plan) {
    const w = p.writing,
      idx = index(w),
      latest = new Map(),
      observations = new Map(),
      links = new Map(),
      decisions = new Map(),
      rules = new Map();
    const reports = w.scans.filter((s) => matchesArea(s.report, plan));
    for (const v of w.resolutions) {
      if (v.usageId && ['create', 'link'].includes(v.action)) links.set(v.locator, v);
      decisions.set(v.locator, v);
      if (v.action === 'internal' && v.rule) rules.set(v.rule, v);
    }
    for (const scan of reports) {
      const doc = scan.report;
      if (!doc.partial && scan.trusted) latest.set(scopeFor(doc), scan);
      for (const h of doc.findings) {
        const k = locator(doc, h),
          old = observations.get(k);
        if (old && (!scan.trusted || doc.partial) && old.scan.trusted) {
          if (meaning(h) !== meaning(old.hit)) observations.set(k, { scan, hit: h, previous: old });
          continue;
        }
        observations.set(k, { scan, hit: h });
      }
    }
    const confirmed = new Set(),
      mustSync = new Map();
    const rows = [];
    for (const [k, { scan, hit: h, previous }] of observations) {
      const doc = scan.report;
      if (plan.lang && plan.lang !== h.lang) continue;
      const decision = decisions.get(k),
        link = links.get(k),
        last = latest.get(scopeFor(doc));
      const ruleKey = canonical([scopeFor(doc), h.source, h.kind, h.field, h.text, h.evidence]);
      const current = decision?.meaning === meaning(h) ? decision : rules.get(ruleKey);
      const missing = last && last !== scan && !previous && scan.trusted && !doc.partial;
      const id = link?.usageId || h.usageId,
        u = idx.usages.get(id);
      const entryId = u?.entryId || h.entryId,
        r = idx.formal(entryId, h.lang, h.variant);
      const linked = !!(u && !u.archived && link && link.meaning === meaning(h) && link.entryId === entryId);
      const observed = linked ? link.stamp : scan.stamps[h.id];
      const manual =
        current?.action === 'verify' &&
        current.reportId === scan.id &&
        current.stamp === u?.stamp &&
        current.revisionId === r?.id &&
        equivalent(current, plan);
      const known = idx.entries.has(entryId);
      let status;
      if (missing)
        status = decision?.action === 'removed' && decision.reportId === last.id ? 'removed' : 'missing';
      else if (current?.action === 'internal' && ['internal', 'unknown'].includes(h.kind))
        status = 'excluded';
      else if (h.kind === 'free') status = 'free';
      else if (h.kind === 'temporary') status = 'temporary';
      else if (['internal', 'unknown'].includes(h.kind) && !linked) status = 'unknown';
      else if (!id || !u || u.archived || !known) status = 'unregistered';
      else if (
        (h.entryId && h.entryId !== u.entryId && !linked) ||
        (!linked && h.usageId && h.usageId !== u.id)
      )
        status = 'wrong';
      else if (!r) status = 'pending';
      else if (!idx.confirmed(u, r)) status = 'unchecked';
      else if (manual) status = 'manual';
      else if (!scan.trusted || !equivalent(doc, plan) || observed !== u.stamp) status = 'stale';
      else if (h.kind === 'dynamic') status = 'dynamic';
      else if (h.kind === 'reference') status = 'unresolved';
      else if (r.text !== h.text) {
        if (
          current?.action === 'candidate' &&
          idx.status(idx.revisions.get(current.candidateId)) === 'pending'
        )
          status = 'candidate';
        else
          status = idx
            .all(entryId)
            .some(
              (v) =>
                v.lang === h.lang &&
                v.variant === h.variant &&
                v.text === h.text &&
                idx.status(v) === 'approved'
            )
            ? 'older'
            : 'different';
      } else status = 'match';
      const ok = ['match', 'manual', 'excluded', 'removed'].includes(status);
      const row = {
        id: k,
        reportId: scan.id,
        latestId: last?.id || scan.id,
        hit: h,
        doc,
        status,
        ok,
        reason: labels[status],
        name: u?.name || h.path,
        entryId,
        usageId: id || '',
        usage: u,
        revision: r,
        decision,
        current,
        ruleKey
      };
      if (['match', 'manual'].includes(status)) confirmed.add(G.slot(u.id, h.lang, h.variant));
      if (!ok && u && r) mustSync.set(G.slot(u.id, h.lang, h.variant), row);
      rows.push(row);
    }
    return { rows, latest, confirmed, mustSync, reports };
  }
  function suggest(p, h) {
    const idx = index(p.writing);
    return p.writing.entries
      .filter(
        (e) =>
          !e.archived &&
          (e.id === h.entryId || idx.all(e.id).some((r) => r.text === h.text && r.lang === h.lang))
      )
      .map((e) => e.id);
  }
  function resolveFinding(
    t,
    row,
    action,
    { by, note = '', usageId = '', entryId = '', name = '', rule = false } = {}
  ) {
    const { hit: h, doc } = row;
    const scan = t.idx.scans.get(row.reportId);
    check(
      valid(by) && scan && scan.report.findings.some((v) => v.id === h.id && meaning(v) === meaning(h)),
      '工程证据已变化，请重新查看并署名'
    );
    check(
      ['create', 'candidate', 'link', 'correct', 'internal', 'verify', 'removed'].includes(action),
      '未知核对操作'
    );
    let u = t.idx.usages.get(usageId || row.usageId);
    let e = t.idx.entries.get(entryId || u?.entryId || row.entryId);
    let candidateId = '';
    if (action === 'internal') {
      check(
        ['internal', 'unknown'].includes(h.kind) && note.trim(),
        '已知的玩家文字不能排除。请确认用途并写明依据'
      );
    }
    if (action === 'removed') check(row.status === 'missing' && note.trim(), '请提供位置迁移或移除依据');
    if (action === 'create' || action === 'link') {
      if (action === 'create') {
        check(!row.usage || row.usage.archived, '使用位置已登记，请选择接收改稿');
        e = t.entry({
          title: name || h.object || h.field || h.path,
          ...(h.entryId && !t.idx.entries.has(h.entryId) ? { id: h.entryId } : {})
        });
      }
      check(e && !e.archived, '请指定文案条目');
      if (!u || u.archived || (!usageId && u.entryId !== e.id)) {
        u = t.usage({
          ...(h.usageId && !t.idx.usages.has(h.usageId) ? { id: h.usageId } : {}),
          name: name || h.object || h.field || h.path,
          entryId: e.id,
          condition: h.path + ' · ' + h.field
        });
        if (doc.scope !== 'all') G.destination(t, u.id, { scope: doc.scope });
      }
      check(u.entryId === e.id && !u.archived, '条目与位置不一致，请先在使用位置中核对');
    }
    if ((action === 'create' && h.text.trim()) || action === 'candidate') {
      check(u && e && e.id === u.entryId && h.text.trim(), '请选择使用位置和实际文字');
      const origin = canonical(['engine', row.id, meaning(h), e.id]);
      let r = t.w.revisions.find((v) => v.origin === origin);
      if (!r) {
        let batch = t.w.batches.find((v) => v.reportId === scan.id);
        if (!batch)
          batch = t.write('batches', {
            id: id('batch'),
            name: '工程回收 · ' + doc.revision,
            at: t.now,
            source: doc.engine,
            reportId: scan.id
          });
        r = t.revise(e.id, h.text, {
          source: 'engine',
          origin,
          batchId: batch.id,
          author: by,
          lang: h.lang,
          variant: h.variant,
          ai: doc.source === 'ai'
        });
      }
      candidateId = r.id;
    }
    const r = u && t.idx.formal(u.entryId, h.lang, h.variant);
    if (action === 'correct') check(r && !row.ok, '请先取得对应的正式稿');
    if (action === 'verify') {
      check(
        note.trim() &&
          r &&
          t.idx.confirmed(u, r) &&
          ['dynamic', 'unresolved', 'stale', 'unknown'].includes(row.status),
        '请关联已确认的正式稿，并填写实际核验依据'
      );
      check(!['literal', 'unknown'].includes(h.kind) || r.text === h.text, '实际文字不同，请先接入修正');
      check(h.kind !== 'reference' || !h.entryId || h.entryId === r.entryId, '引用标识不同，请先修正');
    }
    const active = action === 'removed' ? t.idx.scans.get(row.latestId).report : doc;
    const record = {
      id: id('resolve'),
      locator: row.id,
      sourceId: scan.id,
      reportId: active.id,
      project: doc.project,
      scope: doc.scope,
      revision: active.revision,
      build: active.build,
      action,
      meaning: meaning(h),
      at: t.now,
      by: by.trim(),
      note: note.trim(),
      usageId: u?.id || '',
      entryId: e?.id || '',
      stamp: u?.stamp || '',
      revisionId: r?.id || '',
      candidateId,
      rule: action === 'internal' && rule ? row.ruleKey : ''
    };
    return t.write('resolutions', record);
  }
  G.features.push({
    validate(p) {
      for (const s of p.writing.scans) {
        const d = validateReport(s.report);
        check(
          s.id === d.id &&
            typeof s.foreign === 'boolean' &&
            typeof s.trusted === 'boolean' &&
            plain(s.stamps) &&
            (!s.trusted || (!s.foreign && valid(s.by) && d.source === 'scanner')),
          '报告来源无效'
        );
      }
      const idx = index(p.writing);
      for (const v of p.writing.resolutions)
        check(
          valid(v.by) &&
            fields(v, 'action note locator meaning') &&
            idx.scans.has(v.reportId) &&
            (!v.candidateId || idx.revisions.has(v.candidateId)),
          '工程核对记录无效'
        );
    }
  });
  Object.assign(G, {
    sourceNames,
    findingKinds,
    findingLabels: labels,
    validateReport,
    registerReport,
    findings,
    resolveFinding,
    suggest,
    meaning,
    equivalent,
    scopeFor
  });
})();

(() => {
  const G = window.GW;
  const { check, valid, id, plain } = G;
  const same = (a, b) => window.WorkspaceIO.canonical(a) === window.WorkspaceIO.canonical(b);
  // A task for reading source files cannot return text edits or checks on the author's behalf.
  function scanTask(owner, plan, { paths, sources, goal = '', language = plan.lang }) {
    check(
      valid(owner) &&
        valid(plan.project) &&
        valid(plan.revision) &&
        valid(plan.scope) &&
        valid(language) &&
        paths.length &&
        paths.every((v) => valid(v) && !v.startsWith('/') && !v.includes('..') && !v.includes('\\')) &&
        sources.length &&
        sources.every((k) => Object.hasOwn(G.sourceNames, k)),
      '请核对任务工程、来源和可读取的相对路径'
    );
    const key = id('scan-task'),
      name = '回收 ' + plan.project + ' · ' + plan.revision;
    const grant = {
      id: key,
      owner,
      type: 'scan',
      name,
      project: plan.project,
      scope: plan.scope,
      revision: plan.revision,
      build: plan.build,
      paths,
      sources,
      language,
      rights: [],
      at: new Date().toISOString(),
      goal
    };
    const packet = {
      type: 'kapsule-writing-scan-task',
      version: 1,
      taskId: key,
      name,
      paths,
      sources,
      language,
      goal,
      rules: [
        '只读指定文件和目录，禁止改动工程。仅报告发现和未核验处。不得批准或代填核验结果。',
        'findings 每项包含 id、path、source、line、object、field、lang、variant、kind、text、entryId、usageId、evidence。不确定的字符串用 unknown，未取得标识时填空字符串。'
      ],
      reply: {
        type: 'kapsule-writing-report',
        id: id('report'),
        version: 1,
        taskId: key,
        source: 'ai',
        engine: 'Unity',
        language,
        project: plan.project,
        revision: plan.revision,
        build: plan.build,
        scope: plan.scope,
        partial: true,
        findings: [],
        problems: [],
        sources: [],
        files: []
      }
    };
    return { grant, packet };
  }
  function authorizeScan(d, g) {
    check(
      g &&
        g.type === 'scan' &&
        d.taskId === g.id &&
        d.project === g.project &&
        d.scope === g.scope &&
        d.revision === g.revision &&
        d.build === g.build &&
        d.language === g.language,
      '未找到原工程的本机回收任务或任务范围不符'
    );
    const permitted = (v) =>
      g.sources.includes(v.source) &&
      v.path &&
      !v.path.includes('\\') &&
      !v.path.split('/').includes('..') &&
      g.paths.some((path) => v.path === path || v.path.startsWith(path.replace(/\/$/, '') + '/'));
    check(
      d.partial &&
        d.findings.every((v) => permitted(v) && v.lang === g.language) &&
        d.files.every(permitted) &&
        d.problems.every(permitted) &&
        d.sources.every((v) => g.sources.includes(v.key) && v.status !== 'checked'),
      '超出只读任务范围，或回传包含未经授权的核验结论'
    );
  }
  G.adapters.set('destinations', {
    export(p, scope, active) {
      const idx = G.index(p.writing);
      return p.writing.destinations.flatMap((v) => {
        const u = idx.usages.get(v.id);
        return u && !u.archived && active.has(u.entryId) ? [{ ...v, entryId: u.entryId }] : [];
      });
    },
    preview({ t, d, add, row }) {
      const { entryId, ...v } = row.value,
        u = t.idx.usages.get(v.id),
        old = t.idx.destinations.get(v.id);
      check(row.id === 'destinations/' + v.id && row.entryId === entryId, '交付信息标识不一致');
      if (same(old, v)) return;
      const reason = !u || u.archived || u.entryId !== entryId ? '请先接收范围内的对应使用位置' : '';
      add('materials', row, old, v, () => G.destination(t, v.id, v), {
        label: '位置交付范围',
        reason,
        conflict: !!old || !!t.idx.formal(entryId)
      });
    }
  });
  G.adapters.set('deliveryPlans', {
    export(p, scope) {
      return scope === 'all' ? p.writing.deliveryPlans : [];
    },
    preview({ t, d, add, row }) {
      check(
        d.scope !== 'selection' && row.id === 'deliveryPlans/' + row.value.id,
        '交付范围不能通过条目选区覆盖'
      );
      const v = { id: row.value.id, ...G.selection(t.w, row.value) },
        old = t.idx.deliveryPlans.get(v.id);
      if (same(old, v)) return;
      const reason = v.usageIds.some((k) => !t.idx.usages.has(k)) ? '本地缺少所选位置' : '';
      add('materials', row, old, v, () => G.savePlan(t, v), { label: '交付方案', conflict: !!old, reason });
    }
  });
  G.adapters.set('scans', {
    export(p, scope) {
      return scope === 'all' ? p.writing.scans.map((v) => v.report) : [];
    },
    preview({ t, d, add, row }) {
      check(d.scope !== 'selection', '完整核对报告不能通过单条选区写入');
      const doc = G.validateReport(row.value),
        old = t.idx.scans.get(doc.id);
      check(row.id === 'scans/' + doc.id, '回收报告标识不一致');
      if (same(old?.report, doc)) return;
      add(
        'materials',
        row,
        '',
        doc.project + ' · ' + doc.revision + ' · ' + doc.findings.length + ' 处发现',
        () => G.registerReport(t, doc, { foreign: true }),
        {
          reason: old ? '同一报告标识对应了不同资料' : '',
          label: '外部回收报告',
          message: '作为待核实的线索保存，不替代本地核验。'
        }
      );
    }
  });
  Object.assign(G, { scanTask, authorizeScan });
})();
