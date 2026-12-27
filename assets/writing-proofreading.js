'use strict';
(() => {
  const G = window.GW;
  const topics = {
    language: '基础语言',
    terms: '术语一致性',
    voice: '角色语言',
    world: '世界观',
    knowledge: '角色知情',
    spoiler: '剧情泄露',
    mechanics: '机制一致性',
    variables: '动态变量',
    clarity: '表达效率',
    repeat: '内容重复',
    style: '风格与套话'
  };
  const labels = ['工程通用', '文案分类', '表达者', '场景与情绪', '条目例外'];
  function priority(v, e, x, r) {
    if (
      !v.enabled ||
      (v.language && v.language !== r.lang) ||
      (v.category && v.category !== e.category) ||
      (v.speaker && v.speaker !== e.speaker) ||
      (v.audience && v.audience !== e.listener) ||
      (v.stage && v.stage !== x.stage) ||
      (v.scene && v.scene !== x.scene) ||
      (v.emotion && v.emotion !== (x.emotion || e.tone))
    )
      return -1;
    return v.scene || v.stage || v.emotion ? 3 : v.speaker || v.audience ? 2 : v.category ? 1 : 0;
  }
  function disclosure(rule, x) {
    const matches = rule.disclosure.filter(
      (a) =>
        (!a.stage || a.stage === x.stage) &&
        (!a.scene || a.scene === x.scene) &&
        (!a.condition || a.condition === x.condition)
    );
    const score = (a) => [a.stage, a.scene, a.condition].filter(Boolean).length;
    matches.sort((a, b) => score(b) - score(a));
    if (matches.length > 1 && score(matches[0]) === score(matches[1]))
      return { public: '', reveal: false, conflict: true };
    return matches[0] || { public: '', reveal: false };
  }
  function knowledge(rule, speaker, stage) {
    return (
      rule.knowledge.find((a) => a.speaker === speaker && a.stage === stage) ||
      rule.knowledge.find((a) => a.speaker === speaker && !a.stage)
    );
  }
  function activeStandards(p, r, idx = G.index(p.writing)) {
    const e = idx.entries.get(r.entryId),
      x = G.contextOf(idx, r.entryId);
    if (!e || !idx.standards.size) return [];
    const all = [];
    for (const rule of idx.standards.values()) {
      const rank = priority(rule, e, x, r);
      if (rank < 0) continue;
      if (
        ['term', 'world', 'document', 'example'].includes(rule.kind) &&
        !G.translationTerm?.(p, idx, r, rule) &&
        !x.links.includes(rule.id) &&
        !rule.capsules.some((k) => e.refs.includes(k)) &&
        !rule.representative.includes(r.id) &&
        !G.termWords(rule).some((word) => r.text.includes(word))
      )
        continue;
      const exception = G.related(idx, 'waivers', e.id).findLast((a) => a.stamp === rule.stamp);
      const waived = exception && !exception.revoke;
      all.push({ rule, rank, waived, exception, label: labels[rank] });
    }
    all.sort((a, b) => b.rank - a.rank);
    for (const a of all) {
      const other =
        a.rule.subject && all.find((b) => b.rank > a.rank && !b.waived && b.rule.subject === a.rule.subject);
      if (other) a.overridden = other.rule.name;
      a.basis = a.waived
        ? '条目例外 · ' + a.exception.by + ' · ' + a.exception.note
        : a.overridden
          ? '一般要求由「' + a.overridden + '」覆盖' + (a.rule.hard ? '，硬性约束仍生效' : '')
          : a.label;
    }
    return all;
  }
  function notesFor(p, r, idx = G.index(p.writing), applicable = activeStandards(p, r, idx)) {
    const e = idx.entries.get(r.entryId),
      x = G.contextOf(idx, r.entryId);
    const out = [];
    const note = (topic, quote, message, suggestion, a, level = 'warn', confidence = '需人判断') => {
      const start = quote ? r.text.indexOf(quote) : -1;
      const basis = a ? a.rule.name + ' · R' + a.rule.number + ' · ' + a.basis : '本机文字检查';
      out.push({
        topic,
        level,
        start,
        end: start < 0 ? -1 : start + quote.length,
        quote,
        message,
        basis,
        suggestion,
        confidence,
        ruleId: a?.rule.id || '',
        ruleStamp: a?.rule.stamp || ''
      });
    };
    for (const id of x.links)
      if (!idx.standards.has(id))
        note('world', '', '关联资料缺失 · ' + id, '重新选择语境中的资料', null, 'info');
    for (const a of applicable) {
      if (a.waived) continue;
      const v = a.rule,
        field =
          v.kind === 'term'
            ? 'terms'
            : v.kind === 'voice'
              ? 'voice'
              : v.kind === 'world'
                ? 'world'
                : v.kind === 'system'
                  ? 'mechanics'
                  : v.kind === 'format'
                    ? 'language'
                    : 'style';
      const hard = v.hard ? 'block' : 'warn';
      if (a.overridden && !v.hard) continue;
      for (const w of v.banned)
        if (r.text.includes(w))
          note(
            field,
            w,
            '禁用表达「' + w + '」',
            v.kind === 'term' ? '改用「' + v.name + '」' : v.example || '按此规则调整措辞',
            a,
            hard,
            '精确命中'
          );
      if (v.limit && [...r.text].length > v.limit)
        note(
          field,
          '',
          '超过「' + v.name + '」的 ' + v.limit + ' 字要求',
          '缩短正文或选择适用的表达版本',
          a,
          hard,
          '精确计数'
        );
      if (a.overridden) continue;
      const counterpart = G.translationTerm?.(p, idx, r, v);
      if (
        counterpart &&
        ![v.name, ...v.aliases, v.full, v.short].some((word) => word && r.text.includes(word))
      )
        note(
          'terms',
          '',
          '请核对「' + counterpart.name + '」的标准译法「' + v.name + '」',
          '结合语境核对标准译法或允许别名',
          a
        );
      for (const w of [...v.avoid, ...v.historic])
        if (r.text.includes(w)) {
          const kept = G.related(idx, 'wording', r.entryId).some(
            (k) => k.stamp === v.stamp && k.revisionId === r.id
          );
          note(
            field,
            w,
            (v.historic.includes(w) ? '仍使用旧称' : '不推荐使用') + '「' + w + '」',
            v.kind === 'term' ? '建议改用「' + v.name + '」' : v.example || '核对' + v.name + '的用语',
            a,
            kept ? 'info' : 'warn',
            '精确命中'
          );
        }
      if (v.kind === 'world' || v.kind === 'document') {
        const reveal = disclosure(v, x),
          belief = knowledge(v, e.speaker, x.stage);
        if (reveal.conflict) note('spoiler', '', '同一阶段存在冲突的揭露条件', '检查场景、阶段和条件组合', a);
        for (const q of v.clues)
          if (r.text.includes(q)) {
            if (!reveal.reveal)
              note(
                'spoiler',
                q,
                '可能提前揭露「' + v.name + '」 · ' + (x.stage || '未指定阶段'),
                '本阶段可透露的内容为 ' + (reveal.public || '尚未指定，请先确认范围'),
                a
              );
            if (e.speaker && !belief?.knows)
              note(
                'knowledge',
                q,
                e.speaker + ' 可能尚不知情' + (belief?.belief ? '，当前相信「' + belief.belief + '」' : ''),
                '结合' + G.intentions[x.intent] + '核对这句台词',
                a
              );
            if (belief?.knows && x.intent === 'hide')
              note('knowledge', q, '角色计划隐瞒，但台词可能暴露真相', '检查有意隐瞒的分寸', a);
          }
        for (const q of v.contradicts)
          if (r.text.includes(q)) {
            const allowed = belief?.belief.includes(q) || ['lie', 'quote', 'guess'].includes(x.intent);
            note(
              'world',
              q,
              allowed ? '角色认知或意图与事实有差异' : '可能与「' + v.name + '」的设定矛盾',
              allowed ? '按当前意图复核' : '核对设定的有效阶段与事实',
              a,
              allowed ? 'info' : 'warn'
            );
          }
        if (v.status !== 'confirmed')
          note('world', '', v.name + ' · ' + G.standardStates[v.status], '请核对引用是否适用', a, 'info');
      }
    }
    return out;
  }
  function reviewCopies(p, revisions, topicsWanted = Object.keys(topics), seen = new Map()) {
    const idx = G.index(p.writing),
      out = [],
      duplicates = topicsWanted.includes('repeat');
    const add = (r, k, quote, message, suggestion, level = 'info') => {
      if (!topicsWanted.includes(k)) return;
      const at = r.text.indexOf(quote);
      out.push({
        entryId: r.entryId,
        revisionId: r.id,
        topic: k,
        start: at,
        end: at + quote.length,
        quote,
        message,
        suggestion,
        level,
        basis: topics[k],
        confidence: '请核对'
      });
    };
    if (duplicates && !seen.size)
      for (const r of new Set([...idx.latest.values(), ...idx.official.values()])) {
        if (!G.active(idx, r) && idx.official.get(G.track(r)) !== r) continue;
        const k = normalized(r);
        if (k && !seen.has(k)) seen.set(k, r);
      }
    for (const r of revisions) {
      for (const v of G.issues(p, r, idx)) {
        const topic =
          v.topic ||
          (/长度|字数|超过|超出/.test(v.message)
            ? 'clarity'
            : /胶囊|映射/.test(v.message)
              ? 'mechanics'
              : 'variables');
        if (topicsWanted.includes(topic))
          out.push({
            revisionId: r.id,
            entryId: r.entryId,
            topic,
            suggestion: '对照来源与语境核实',
            confidence: '请核对',
            basis: topics[topic],
            ...v
          });
      }
      for (const [re, k, what, why] of [
        [
          /[，。！？]{2,}|的的|地地|得得|在在|己经|帐蓬/u,
          'language',
          '疑似重复用字或标点',
          '结合语气核对原句'
        ],
        [
          /让我们一起|毋庸置疑|踏上.{0,8}之旅|难以言喻|无与伦比|众所周知/u,
          'style',
          '可能是套话，不能据此判断作者',
          '换成角色会说的具体情况'
        ],
        [/补给站|复活点|安全屋/u, 'mechanics', '核对当前场景中是否存在目标', '查看位置与可用条件']
      ]) {
        const m = r.text.match(re);
        if (m && (k !== 'mechanics' || !p.items.some((e) => e.title.includes(m[0]))))
          add(r, k, m[0], what, why);
      }
      const e = idx.entries.get(r.entryId);
      if (e.category === '状态告警' && r.text.length > 28)
        add(r, 'clarity', r.text.slice(0, 12), '紧急提示可能太长', '把行动指令移到开头');
      if (duplicates) {
        const other = seen.get(normalized(r));
        if (other && other.entryId !== r.entryId)
          add(
            r,
            'repeat',
            r.text,
            '与「' + idx.entries.get(other.entryId).title + '」相同或仅标点、数字有差异',
            '确认需要共享表达，或独立说明差异'
          );
      }
    }
    return out;
  }
  function normalized(r) {
    const s = r.text.toLowerCase().replace(/[\s\p{P}\d]/gu, '');
    return s ? r.lang + '\n' + s : '';
  }
  G.features.push({
    issues(p, r, idx, out) {
      if (idx.standards.size || idx.writingContexts.size) out.push(...notesFor(p, r, idx));
    },
    seen(p, r, idx) {
      if (!idx.standards.size && !idx.writingContexts.size) return;
      return [
        G.contextOf(idx, r.entryId),
        activeStandards(p, r, idx).map((a) => [a.rule.stamp, a.exception?.id, a.basis])
      ];
    },
    review(t, r, d) {
      const applied = activeStandards(t.project, r, t.idx);
      if (applied.length)
        d.standards = applied.map((a) => ({
          id: a.rule.id,
          stamp: a.rule.stamp,
          number: a.rule.number,
          basis: a.basis
        }));
      if (t.idx.writingContexts.size) d.context = G.contextOf(t.idx, r.entryId);
    },
    gap(p, u, r, idx) {
      if (!idx.standards.size || !/[{}]/.test(r.text)) return '';
      const view = G.renderCopy(p, r, {}, idx);
      for (const target of [...view.dependencies, { ...r, text: view.text }]) {
        const block = notesFor(p, target, idx).find((a) => a.level === 'block');
        if (block) return '动态文案 · ' + block.message;
      }
      return '';
    }
  });
  Object.assign(G, {
    priority,
    disclosure,
    knowledge,
    activeStandards,
    ruleNotes: notesFor,
    reviewCopies,
    topics
  });
})();
