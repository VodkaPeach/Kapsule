'use strict';
(() => {
  const G = window.GW;
  const { check, valid, id, plain, index, slot } = G;
  const canonical = (v) => window.WorkspaceIO.canonical(v);
  const hash = (v) => window.WorkspaceIO.fingerprint(v);
  const dimensions = {
    scope: '里程碑或范围',
    chapter: '章节',
    level: '关卡',
    scene: '场景',
    module: '功能模块',
    platform: '运行平台',
    device: '输入设备',
    media: '媒介'
  };
  const modes = {
    test: '开发预览包',
    correction: '接入校对包',
    release: '正式文案包',
    report: '审核与交付报告'
  };
  const proofTypes = {
    source: '人工核对来源',
    receipt: '接入回执',
    device: '实机核验',
    usage: '核对使用位置'
  };
  const defaults = Object.fromEntries(Object.keys(dimensions).map((k) => [k, k === 'scope' ? 'all' : '']));
  const blankScope = (w) => ({
    name: '本次交付',
    project: '',
    revision: '',
    build: '',
    ...defaults,
    lang: w.language,
    requiredSources: ['script', 'scene', 'prefab', 'ui', 'config', 'locale'],
    usageIds: []
  });
  function selection(w, opt = {}) {
    const p = { ...blankScope(w) };
    for (const k of Object.keys(p))
      if (opt[k] !== undefined) p[k] = Array.isArray(p[k]) ? G.strings(opt[k]) : String(opt[k]).trim();
    check(
      valid(p.scope) && valid(p.lang) && p.requiredSources.every((v) => Object.hasOwn(G.sourceNames, v)),
      '请选择有效的范围、语言和核查来源'
    );
    return p;
  }
  function destination(t, key, update) {
    const u = t.idx.usages.get(key);
    check(u && !u.archived, '使用位置不存在');
    const row = {
      id: key,
      ...defaults,
      variant: 'default',
      placeholder: false,
      ...t.idx.destinations.get(key)
    };
    for (const k of [...Object.keys(dimensions), 'variant'])
      if (update[k] !== undefined)
        row[k] = String(update[k]).trim() || (k === 'variant' ? 'default' : defaults[k]);
    if (Object.hasOwn(update, 'placeholder')) row.placeholder = !!update.placeholder;
    if (canonical(t.idx.destinations.get(key)) !== canonical(row)) {
      // Changes that affect the intended wording or form require a fresh position confirmation.
      if (
        t.idx.destinations.get(key) ||
        row.variant !== 'default' ||
        row.media ||
        row.device ||
        row.scene ||
        row.platform
      )
        t.usage({ id: u.id });
      t.write('destinations', row);
    }
    return row;
  }
  function savePlan(t, opt) {
    const row = selection(t.w, opt);
    check(valid(row.name), '请输入本次交付的名称');
    return t.write('deliveryPlans', { ...row, id: opt.id || id('range') });
  }
  function inScope(idx, u, o) {
    if (u.archived || (o.usageIds.length && !o.usageIds.includes(u.id))) return false;
    const area = idx.destinations.get(u.id);
    return Object.keys(dimensions).every(
      (k) => !area?.[k] || area[k] === 'all' || !o[k] || o[k] === 'all' || area[k] === o[k]
    );
  }
  const current = (v, p) =>
    v.project === p.project &&
    v.scope === p.scope &&
    v.lang === p.lang &&
    v.build === p.build &&
    v.revision === p.revision;
  function proofContent(p, idx, u, r, plan) {
    const dynamic = G.dynamicProof?.(p, r, idx) || '';
    const kind = G.mediaType?.(idx.destinations.get(u.id)?.media || plan.media);
    if (!kind) return dynamic;
    const media = kind === 'voice' ? G.voiceStatus?.(p, r, idx) : G.captionStatus?.(p, r, idx);
    return hash([kind, dynamic, media?.ok ? media.last.id : '']);
  }
  function checkProof(t, o, opts) {
    const plan = selection(t.w, o),
      {
        by,
        note,
        type,
        usageId = '',
        source = '',
        deliveryId = '',
        passed = true,
        condition = '',
        attachments = []
      } = opts;
    check(
      valid(by) &&
        note.trim() &&
        valid(plan.project) &&
        valid(plan.revision) &&
        Object.hasOwn(proofTypes, type),
      '请填写署名、核验依据和具体工程版本'
    );
    const u = t.idx.usages.get(usageId);
    const variant = t.idx.destinations.get(usageId)?.variant || 'default';
    const r = u && t.idx.formal(u.entryId, plan.lang, variant);
    if (['usage', 'device'].includes(type)) check(r && t.idx.confirmed(u, r), '请选择已确认位置及正式稿');
    if (type === 'device')
      check(valid(plan.build) && condition.trim(), '实机核验须记录构建版本和实际操作条件');
    if (type === 'source') check(Object.hasOwn(G.sourceNames, source), '请选择核对来源');
    if (type === 'receipt' || deliveryId) {
      const record = t.idx.deliveries.get(deliveryId);
      check(record && current(record.plan, plan), '回执必须对应本次范围、版本和交付包');
    }
    const reading = {
      id: id('proof'),
      ...plan,
      type,
      at: t.now,
      by: by.trim(),
      note: note.trim(),
      condition: condition.trim(),
      source,
      deliveryId,
      usageId,
      variant,
      revisionId: r?.id || '',
      stamp: u?.stamp || '',
      expression: r ? proofContent(t.project, t.idx, u, r, plan) : '',
      passed: !!passed,
      attachments,
      markers: reportMarkers(t.w, plan, source)
    };
    return t.write('proofs', reading);
  }
  function reportMarkers(w, o, source) {
    return w.scans
      .filter((s) => G.equivalent(s.report, o) && (!source || s.report.sources.some((v) => v.key === source)))
      .map((s) => s.id);
  }
  function examineSources(w, plan, recovery, add) {
    const unverified = [],
      coverage = [];
    const scopes = [...recovery.latest.values()].filter((v) => G.equivalent(v.report, plan));
    for (const [key, label] of Object.entries(G.sourceNames)) {
      const scans = scopes.filter((s) => s.report.sources.some((item) => item.key === key));
      const records = scans.map((s) => s.report.sources.find((v) => v.key === key));
      const problems = scans.flatMap((s) => s.report.problems.filter((v) => v.source === key));
      const proof = w.proofs.findLast(
        (v) =>
          v.type === 'source' &&
          v.source === key &&
          current(v, plan) &&
          canonical(v.markers) === canonical(reportMarkers(w, plan, key))
      );
      const checked =
        records.length && records.every((v) => v.status === 'checked' && v.count > 0) && !problems.length;
      const ok = proof ? proof.passed : !!checked;
      const required = plan.requiredSources.includes(key);
      const reason = proof
        ? proof.passed
          ? '已有人工核对依据'
          : '人工核对未通过'
        : ok
          ? '已扫描'
          : !records.length
            ? '尚未取得当前版本的完整报告'
            : problems.length
              ? problems[0].reason
              : records.some((v) => v.status === 'empty')
                ? '未发现此类文件'
                : '扫描未完成';
      const row = {
        source: key,
        name: label,
        required,
        ok,
        status: proof ? 'proof' : 'source',
        reason,
        problems,
        proofId: proof?.id || '',
        count: records.reduce((n, v) => n + v.count, 0)
      };
      coverage.push(row);
      if (!ok) {
        unverified.push(row);
        if (required || (proof && !proof.passed)) add(row);
      }
    }
    return { coverage, unverified };
  }
  function assess(p, opt = {}) {
    const w = p.writing,
      idx = index(w),
      plan = selection(w, opt),
      recovery = G.findings(p, plan);
    const blocks = [],
      cautions = [],
      positions = [],
      items = [],
      candidates = [],
      evidence = [],
      runtime = [];
    const add = (v) => blocks.push(v);
    const supported = (u) =>
      !G.supportsLanguage ||
      G.supportsLanguage(w, plan.lang, idx.destinations.get(u.id)?.media || plan.media || '界面', idx);
    const selected = w.usages.filter((u) => inScope(idx, u, plan) && supported(u)),
      active = new Set(selected.map((u) => u.id));
    if (!selected.length) add({ name: plan.name, reason: '没有符合范围的使用位置', status: 'empty' });
    for (const k of plan.usageIds)
      if (!active.has(k)) add({ usageId: k, reason: '所选位置已移除或与范围不符', status: 'missing' });
    if (!valid(plan.project) || !valid(plan.revision))
      add({ name: '游戏工程', reason: '尚未指定工程和检查版本', status: 'version' });
    if (!plan.requiredSources.length)
      add({ name: '检查范围', reason: '请明确本次至少一种必查来源', status: 'coverage' });
    const result = examineSources(w, plan, recovery, add);
    const rows = recovery.rows.filter(
      (row) =>
        !row.usage ||
        row.usage.archived ||
        active.has(row.usageId) ||
        (row.entryId && selected.some((u) => u.entryId === row.entryId && u.id === row.usageId))
    );
    for (const row of rows)
      if (!row.ok) {
        const proof =
          row.status === 'stale' &&
          row.revision?.text === row.hit.text &&
          G.equivalent(row.doc, plan) &&
          w.proofs.findLast(
            (v) =>
              v.type === 'usage' &&
              v.usageId === row.usageId &&
              current(v, plan) &&
              v.revisionId === row.revision.id &&
              v.stamp === row.usage?.stamp &&
              canonical(v.markers) === canonical(reportMarkers(w, plan, ''))
          );
        if (proof?.passed) {
          row.ok = true;
          row.status = 'manual';
          row.reason = G.findingLabels.manual;
        } else add(row);
      }
    for (const u of selected) {
      const dest = idx.destinations.get(u.id) || {},
        variant = dest.variant || 'default';
      const r = idx.formal(u.entryId, plan.lang, variant),
        candidate = G.working(idx, u.entryId, plan.lang, variant);
      const base = { usageId: u.id, entryId: u.entryId, lang: plan.lang, variant };
      const issue = (status, reason) => ({ ...base, name: u.name, status, reason });
      const row = {
        ...base,
        name: u.name,
        required: u.required,
        revision: r,
        candidate,
        usage: u,
        destination: dest
      };
      positions.push(row);
      if (candidate)
        candidates.push({
          ...base,
          revisionId: candidate.id,
          text: candidate.text,
          approved: candidate === r
        });
      else if (plan.lang !== w.language) {
        const fallback = idx.formal(u.entryId, w.language, variant);
        candidates.push({
          ...base,
          revisionId: fallback?.id || '',
          text: fallback?.text || '〔缺少译文〕',
          approved: false,
          missing: true,
          fallback: fallback?.lang || ''
        });
      }
      if (!u.required && !r && !rows.some((v) => v.usageId === u.id)) continue;
      const gap = dest.placeholder ? '仍为临时占位内容' : G.gap(p, u, idx, plan.lang, variant);
      if (gap) {
        add(issue('gap', gap));
        continue;
      }
      if (candidate && candidate !== r && G.active(idx, candidate))
        cautions.push(issue('pending', '另有待审改动，交付仍用 V' + r.number));
      const relevant = w.proofs.filter(
        (v) =>
          v.usageId === u.id &&
          v.project === plan.project &&
          v.scope === plan.scope &&
          v.lang === plan.lang &&
          v.variant === variant
      );
      const expression = proofContent(p, idx, u, r, plan);
      const proof = relevant.findLast(
        (v) =>
          v.type === 'usage' &&
          current(v, plan) &&
          v.stamp === u.stamp &&
          v.revisionId === r.id &&
          (v.expression || '') === expression &&
          canonical(v.markers) === canonical(reportMarkers(w, plan, ''))
      );
      if (
        !(proof ? proof.passed : !expression && recovery.confirmed.has(slot(u.id, plan.lang, variant))) &&
        !recovery.mustSync.has(slot(u.id, plan.lang, variant))
      )
        add(issue('unverified', '缺少对应位置、正式稿和工程版本的核对依据'));
      if (proof) evidence.push(proof.id);
      const cases = new Map();
      for (const v of relevant) if (v.type === 'device') cases.set(v.condition, v);
      for (const v of cases.values()) {
        const live =
          current(v, plan) &&
          v.revisionId === r.id &&
          v.stamp === u.stamp &&
          (v.expression || '') === expression;
        runtime.push({
          ...issue('device', v.condition),
          proofId: v.id,
          passed: live && v.passed,
          stale: !live
        });
        if (!v.passed) add(issue('device', '实机未通过，需重新核验 · ' + v.condition));
        else if (!live) cautions.push(issue('stale', '实机依据已过期 · ' + v.condition));
        else evidence.push(v.id);
      }
      const item = { ...base, revisionId: r.id, text: r.text };
      items.push(item);
      for (const f of G.features)
        f.delivery?.({ p, plan, row, r, idx, item, items, add, cautions, evidence, issue });
    }
    return {
      ...result,
      ...recovery,
      rows,
      positions,
      plan,
      blocks,
      cautions,
      items,
      candidates,
      runtime,
      evidence,
      ready: !blocks.length
    };
  }
  function outputWriting(p, opt, kind, { by = '', baseId = '' } = {}) {
    check(Object.hasOwn(modes, kind), '请选择交付用途');
    const a = assess(p, opt),
      { plan, blocks, items } = a;
    const key = (v) => slot(v.usageId || '@' + v.entryId, v.lang, v.variant);
    const pk = id('package'),
      at = new Date().toISOString();
    const data = {
      type: kind === 'report' ? 'kapsule-writing-audit' : 'kapsule-writing-' + kind,
      version: 1,
      id: pk,
      at,
      project: plan.project,
      revision: plan.revision,
      build: plan.build,
      language: plan.lang,
      scope: plan.scope,
      purpose: modes[kind]
    };
    if (kind === 'test') return { data: { ...data, testOnly: true, rows: a.candidates }, assessment: a };
    if (kind === 'report')
      return {
        data: {
          ...data,
          plan,
          ready: a.ready,
          coverage: a.coverage,
          cautions: a.cautions,
          runtime: a.runtime,
          positions: a.positions.map((v) => ({
            usageId: v.usageId,
            entryId: v.entryId,
            name: v.name,
            approvedId: v.revision?.id || '',
            candidateId: v.candidate?.id || ''
          })),
          blocks: blocks.map((v) => ({
            name: v.name,
            reason: v.reason,
            usageId: v.usageId,
            path: v.hit?.path,
            line: v.hit?.line
          })),
          evidence: a.evidence,
          scans: a.reports.map((v) => v.id),
          proofs: p.writing.proofs.filter((v) => current(v, plan))
        },
        assessment: a
      };
    check(valid(by), '请填写交付人署名');
    let rows = items;
    if (kind === 'correction') {
      const gaps = new Set(blocks.map((v) => v.usageId).filter(Boolean));
      rows = items.filter((v) => gaps.has(v.usageId));
      check(rows.length, '没有可用于接入校对的已确认正式稿');
      data.pendingVerification = true;
      data.fixes = blocks
        .filter((v) => v.hit && rows.some((it) => it.usageId === v.usageId))
        .map((v) => ({
          usageId: v.usageId,
          path: v.hit.path,
          line: v.hit.line,
          field: v.hit.field,
          issue: v.status
        }));
    } else {
      check(a.ready, '交付阻断 · ' + (blocks[0]?.reason || '缺少核验依据'));
    }
    const versions = rows.map((v) => ({
      usageId: v.usageId,
      entryId: v.entryId,
      lang: v.lang,
      variant: v.variant,
      revisionId: v.revisionId,
      digest: hash(v)
    }));
    if (baseId) {
      const base = index(p.writing).deliveries.get(baseId);
      const range = ({ name, build, revision, ...rest }) => canonical(rest);
      check(
        kind === 'release' && base?.kind === kind && range(plan) === range(base.plan),
        '增量需要同一范围的正式交付记录'
      );
      const previous = new Map(base.versions.map((v) => [key(v), v.digest])),
        kept = new Set(rows.map(key));
      data.baseline = baseId;
      data.removed = base.versions.filter((v) => !kept.has(key(v))).map(({ digest, ...v }) => v);
      rows = rows.filter((v) => previous.get(key(v)) !== hash(v));
    }
    data.rows = rows;
    const record = {
      id: pk,
      at,
      kind,
      plan,
      by: by.trim(),
      versions,
      baseId,
      scans: a.reports.map((s) => s.id),
      evidence: a.evidence,
      sourceChecks: a.coverage.filter((v) => v.required),
      blocks: blocks.map((v) => ({ usageId: v.usageId || '', reason: v.reason })),
      digest: hash(data)
    };
    const writing = G.change(p, (t) => t.write('deliveries', record));
    return { data, record, writing, assessment: a };
  }
  G.features.push({
    validate(p) {
      const w = p.writing,
        idx = index(w);
      for (const d of w.destinations)
        check(
          idx.usages.has(d.id) &&
            valid(d.variant) &&
            Object.keys(dimensions).every((k) => typeof d[k] === 'string') &&
            typeof d.placeholder === 'boolean',
          '交付位置设置损坏'
        );
      for (const d of w.deliveryPlans) selection(w, d);
      for (const d of w.proofs)
        check(
          valid(d.by) &&
            valid(d.at) &&
            Object.hasOwn(proofTypes, d.type) &&
            typeof d.passed === 'boolean' &&
            typeof d.note === 'string' &&
            d.note.trim() &&
            Array.isArray(d.markers) &&
            (!d.revisionId || idx.revisions.has(d.revisionId)),
          '核验记录无效'
        );
      for (const d of w.deliveries)
        check(
          valid(d.by) &&
            valid(d.at) &&
            plain(d.plan) &&
            ['release', 'correction'].includes(d.kind) &&
            Array.isArray(d.versions) &&
            d.versions.every((v) => {
              const r = idx.revisions.get(v.revisionId);
              return (
                r &&
                r.entryId === v.entryId &&
                r.lang === v.lang &&
                r.variant === v.variant &&
                valid(v.digest)
              );
            }),
          '交付清单无效'
        );
    }
  });
  G.permanent = (old, next) =>
    ['deliveries', 'proofs', 'resolutions'].some((k) => next[k].length > old[k].length) ||
    G.features.some((f) => f.permanent?.(old, next));
  Object.assign(G, {
    dimensions,
    modes,
    proofTypes,
    selection,
    destination,
    savePlan,
    inScope,
    checkProof,
    assess,
    outputWriting
  });
})();
