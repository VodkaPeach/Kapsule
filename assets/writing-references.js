'use strict';
(() => {
  const G = window.GW,
    { check, valid, plain } = G;
  const canonical = (v) => window.WorkspaceIO.canonical(v);
  // A role sheet, a writing example and a secret are separate grants. The pins on screen grant no access.
  function readingList(p, revisions, type, lang) {
    const idx = G.index(p.writing),
      contexts = revisions
        .filter(Boolean)
        .map((r) => ({ r, e: idx.entries.get(r.entryId), x: G.contextOf(idx, r.entryId) }))
        .filter((a) => a.e);
    const list = [];
    const append = (v, part, name, data, selected = false, restricted = false) => {
      list.push({
        name,
        selected,
        restricted,
        value: { id: v.id, stamp: v.stamp, part },
        data: { name: v.name, kind: G.standardKinds[v.kind], status: G.standardStates[v.status], ...data }
      });
    };
    for (const v of idx.standards.values()) {
      if (!v.enabled) continue;
      const targets = contexts.filter(({ r, e, x }) => G.priority(v, e, x, r) >= 0);
      const match = targets.some(
        ({ r, e, x }) =>
          x.links.includes(v.id) ||
          v.capsules.some((k) => e.refs.includes(k)) ||
          G.termWords(v).some((a) => r.text.includes(a))
      );
      const relevant = targets.length > 0 && v.status === 'confirmed';
      const base = {
        principle: v.meaning,
        phrases: v.phrases,
        avoid: v.avoid,
        banned: v.banned,
        limit: v.limit,
        example: v.example
      };
      const kind = G.standardKinds[v.kind] + ' · ' + v.name;
      if (v.kind === 'world' || v.kind === 'document') {
        const permitted = targets.map(({ x }) => G.disclosure(v, x));
        const publicText =
          permitted.length && permitted.every((a) => a.public === permitted[0].public)
            ? permitted[0].public
            : '';
        if (publicText || (!v.secret && !v.disclosure.length))
          append(v, 'public', kind + ' · 可公开', { public: publicText || v.meaning }, match && relevant);
        if (v.secret && type === 'inspect')
          append(
            v,
            'secret',
            kind + ' · 内部真相',
            {
              truth: v.secret,
              scope: permitted,
              knowledge: targets.map(({ e, x }) => G.knowledge(v, e.speaker, x.stage)).filter(Boolean)
            },
            false,
            true
          );
      } else if (v.kind === 'voice') {
        append(
          v,
          'voice',
          kind,
          {
            ...base,
            speaker: v.speaker,
            identity: v.identity,
            experience: v.experience,
            traits: v.traits,
            culture: v.culture,
            address: v.address
          },
          relevant
        );
      } else if (v.kind === 'term')
        append(
          v,
          'term',
          kind,
          { ...base, full: v.full, short: v.short, aliases: v.aliases, historic: v.historic },
          relevant && match
        );
      else if (v.kind !== 'example')
        append(
          v,
          'guide',
          kind,
          base,
          relevant ||
            (!contexts.length &&
              !v.speaker &&
              !v.scene &&
              !v.stage &&
              !v.category &&
              v.status === 'confirmed')
        );
      for (const k of v.representative) {
        const r = idx.revisions.get(k);
        if (!r || idx.status(r) !== 'approved' || idx.entries.get(r.entryId)?.archived) continue;
        const same = targets.some(({ e }) => e.speaker && e.speaker === idx.entries.get(r.entryId).speaker);
        append(
          v,
          'line/' + k,
          kind + ' · 已批准 V' + r.number,
          { text: r.text, reason: v.lesson },
          relevant && (same || match)
        );
      }
    }
    if (type === 'translate') list.push(...(G.pairReferences?.(p, lang) || []));
    return list;
  }
  function task(p, request, packet, grant) {
    const idx = G.index(p.writing),
      targets = packet.targets.map(
        (a) => idx.revisions.get(a.baseId) || { ...a, lang: a.lang, text: a.text }
      );
    const opts = readingList(p, targets, request.type, request.lang);
    const allowed = new Map(opts.map((a) => [canonical(a.value), a]));
    const chosen = [];
    for (const row of request.references || []) {
      const ref = allowed.get(canonical(row));
      check(ref, '参考资料或授权已变化，请按当前任务重新选择');
      check(
        !ref.restricted || (request.type === 'inspect' && request.allowSecrets === true),
        '审校内部真相需要单独授权'
      );
      chosen.push(ref);
    }
    grant.referenceNames = chosen.map((a) => a.name);
    grant.reads = chosen.map((a) => a.value);
    packet.references = chosen.map((a) => a.data);
    if (request.type === 'inspect') {
      const topics = G.strings(request.topics || []).filter((k) => Object.hasOwn(G.topics, k));
      grant.topics = topics;
      packet.rules.push(
        '审校范围为 ' +
          (topics.length ? topics.map((k) => G.topics[k]).join('、') : '综合审校') +
          '。请逐项标注原句、依据、建议和置信程度。风格不能证明来源。'
      );
    }
    if (chosen.some((a) => a.restricted))
      packet.rules.push('内部真相仅用于审校，不扩大角色所知或玩家可见范围。不得把秘密补入候选。');
    for (const target of packet.targets) {
      const x = G.contextOf(idx, target.entryId);
      if (x.id)
        target.scene = { stage: x.stage, scene: x.scene, emotion: x.emotion, intent: G.intentions[x.intent] };
    }
  }
  function projectRule(v, privateData = false) {
    const next = G.parseStandard(v);
    if (!privateData) {
      next.notes = '';
      next.secret = '';
      next.knowledge = [];
      next.clues = [];
      next.contradicts = [];
      if (['document', 'world'].includes(next.kind) && (v.secret || v.disclosure.length)) {
        next.meaning = '';
        next.disclosure = [];
      }
    }
    return next;
  }
  // Exchange can supply a proposal, never an exception, a historical decision or an active rule.
  G.adapters.set('standards', {
    export: (p, scope, active, opt) =>
      scope === 'all' ? p.writing.standards.map((v) => projectRule(v, !!opt.privateStandards)) : [],
    preview({ row, t, add, d }) {
      const value = G.parseStandard(row.value);
      check(
        !row.entryId && d.scope === 'all' && row.id === 'standards/' + value.id,
        '规范建议越界或标识无效'
      );
      const old = t.idx.standards.get(value.id);
      if (
        old &&
        (canonical(value) === canonical(projectRule(old, true)) ||
          canonical(value) === canonical(projectRule(old)))
      )
        return;
      const origin = window.WorkspaceIO.fingerprint([d.source || '', value]);
      if (t.w.standardOffers.some((a) => a.origin === origin)) return;
      add(
        'materials',
        row,
        old?.name,
        value,
        () =>
          t.write('standardOffers', {
            id: G.id('proposal'),
            origin,
            value,
            source: d.source || '',
            at: t.now,
            state: 'pending',
            base: old?.stamp || ''
          }),
        { label: '待核对规范 · ' + value.name, conflict: !!old, message: '接收后仍需在写作规范中单独采用。' }
      );
    }
  });
  function adopt(t, k, { by, reason, reject = false } = {}) {
    const offer = t.idx.standardOffers.get(k);
    check(offer?.state === 'pending' && valid(by) && reason?.trim(), '请署名并说明采用或忽略的原因');
    const current = t.idx.standards.get(offer.value.id);
    if (!reject) {
      const values = { ...offer.value };
      // Omitted confidential source fields must never clear local data.
      if (current)
        for (const field of ['secret', 'knowledge', 'disclosure', 'clues', 'notes', 'meaning', 'contradicts'])
          if (!values[field].length) values[field] = current[field];
      G.standard(t, values, { by, reason });
    }
    t.write('standardOffers', {
      ...offer,
      state: reject ? 'ignored' : 'adopted',
      by,
      reason,
      decided: t.now
    });
  }
  G.features.push({
    task,
    validate(p) {
      for (const o of p.writing.standardOffers) {
        check(
          plain(o.value) && valid(o.origin) && ['pending', 'ignored', 'adopted'].includes(o.state),
          '规范建议损坏'
        );
        G.parseStandard(o.value);
      }
    }
  });
  Object.assign(G, {
    readingList,
    adopt,
    referenceOptions: (c, rows, type, lang) => readingList(c.p, rows, type, lang)
  });
})();
