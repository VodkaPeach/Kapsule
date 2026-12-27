'use strict';
(() => {
  const G = window.GW;
  const { check, index, valid, id } = G;
  function parseTable(input, delimiter = '\t') {
    const rows = [];
    let field = '',
      row = [],
      quoted = false;
    const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch !== '"') field += ch;
        else if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else if (ch === '"' && !field) quoted = true;
      else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        field = '';
        row = [];
      } else field += ch;
    }
    check(!quoted, '表格文字的引号没有闭合');
    if (field || row.length) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }
  const quoted = (text, delimiter) => {
    const s = String(text ?? '');
    return s.includes(delimiter) || /["\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  };
  const tableText = (rows, delimiter = '\t') =>
    rows.map((row) => row.map((v) => quoted(v, delimiter)).join(delimiter)).join('\r\n');
  function working(idx, key, lang, variant = 'default') {
    const list = idx.versions.get(G.slot(key, lang, variant));
    return (
      list?.findLast((r) => ['draft', 'pending'].includes(idx.status(r))) ||
      idx.formal(key, lang, variant) ||
      list?.at(-1)
    );
  }
  function patch(
    p,
    e,
    data,
    { lang = p.writing.language, variant = 'default', original, source = 'edit' } = {}
  ) {
    const idx = index(p.writing),
      r = e && (original || working(idx, e.id, lang, variant)),
      before = {},
      after = {};
    for (const [k, v] of Object.entries(data)) {
      check(
        [
          'title',
          'category',
          'folder',
          'tags',
          'refs',
          'speaker',
          'text',
          'purpose',
          'tone',
          'listener',
          'context',
          'limit',
          'duration',
          'reference'
        ].includes(k),
        '不支持批改字段 ' + k
      );
      const old = k === 'text' ? r?.text || '' : e?.[k];
      if (JSON.stringify(v) !== JSON.stringify(old)) {
        before[k] = old ?? '';
        after[k] = v;
      }
    }
    if (!Object.keys(after).length) return;
    return {
      entryId: e?.id || '',
      revisionId: r?.id || '',
      source,
      lang,
      variant,
      before,
      after,
      positions: e ? idx.positions(e.id) : [],
      token: r ? G.seen(p, r.id) : JSON.stringify(e || null)
    };
  }
  function replacements(p, rows, opt) {
    const seen = new Set(),
      out = [],
      idx = index(p.writing);
    check(typeof opt.from === 'string' && opt.from, '请填写要查找的文字');
    const pattern = opt.regex ? new RegExp(opt.from, 'gu') : null;
    for (const e of rows) {
      if (e.archived || seen.has(e.id)) continue;
      seen.add(e.id);
      const r = working(idx, e.id, opt.lang || p.writing.language, opt.variant);
      if (!r) continue;
      const text = pattern ? r.text.replace(pattern, opt.to) : r.text.replaceAll(opt.from, () => opt.to);
      if (text !== r.text) out.push(patch(p, e, { text }, { ...opt, original: r }));
    }
    return out;
  }
  function bulkPlan(p, plan, by, name = '批量改稿') {
    const t = G.transaction(p),
      idx = index(p.writing),
      batchId = id('batch'),
      keys = new Set();
    check(plan.length, '没有需要写入的改动');
    let batch;
    function append(row) {
      const { entryId, revisionId, after, token, lang, variant, source } = row;
      const existing = idx.entries.get(entryId),
        original = idx.revisions.get(revisionId);
      const current = existing ? (original ? G.seen(p, original.id) : JSON.stringify(existing)) : 'null';
      check(token === current && (!entryId || (existing && !existing.archived)), '稿件已变化，请重新预览');
      const key = G.slot(entryId, lang, variant);
      check(!entryId || !keys.has(key), '同一条目和语言出现多次，请合并修改');
      keys.add(key);
      const { text, ...meta } = after;
      const e = t.entry(existing ? { ...meta, id: entryId } : meta);
      if (text !== undefined) {
        if (!batch)
          batch = t.write('batches', { id: batchId, name, at: t.now, source: '人工批量修改', range: [] });
        batch.range.push(e.id);
        t.revise(e.id, text, {
          lang,
          variant,
          author: by,
          batchId,
          source: source === 'external' ? 'external' : original ? 'edit' : 'human',
          baseId: revisionId,
          submit: true
        });
      }
      return e;
    }
    return { t, append };
  }
  function bulk(p, rows, by, name) {
    const b = bulkPlan(p, rows, by, name);
    rows.forEach(b.append);
    return b.t.w;
  }
  function duplicates(p, rows, lang = p.writing.language, variant = 'default') {
    const idx = index(p.writing),
      buckets = new Map(),
      hits = [];
    const normalize = (s) =>
      s
        .normalize('NFKC')
        .toLocaleLowerCase()
        .replace(/[\s\p{P}]/gu, '');
    for (const e of rows) {
      const r = working(idx, e.id, lang, variant),
        v = normalize(r?.text || '');
      if (!v) continue;
      const keys = new Set([v.slice(0, 3), v.slice(-3)]),
        previous = new Set();
      for (const k of keys) for (const other of buckets.get(k) || []) previous.add(other);
      for (const other of previous) {
        const longer = Math.max(other.v.length, v.length);
        if (Math.abs(other.v.length - v.length) > longer * 0.22) continue;
        let same = 0;
        for (let i = 0; i < Math.min(v.length, other.v.length); i++) if (v[i] === other.v[i]) same++;
        if (v === other.v || same / longer >= 0.78) {
          hits.push({ a: other.r, b: r, exact: r.text === other.r.text });
          break;
        }
      }
      for (const k of keys) {
        if (!buckets.has(k)) buckets.set(k, []);
        const bucket = buckets.get(k);
        if (bucket.length < 24) bucket.push({ r, v });
      }
    }
    return hits;
  }
  Object.assign(G, { parseTable, tableText, working, patch, replacements, bulkPlan, bulk, duplicates });
})();

(() => {
  const G = window.GW;
  const { check, valid, id, working } = G;
  const table = 'manuscripts';
  G.collections.push(table);
  function validate(m, idx) {
    check(
      valid(m.id) && valid(m.name) && ['long', 'dialogue'].includes(m.mode) && Array.isArray(m.parts),
      '篇章资料无效'
    );
    const used = new Set();
    for (const part of m.parts) {
      check(
        part &&
          idx.entries.has(part.entryId) &&
          typeof part.direction === 'string' &&
          !used.has(part.entryId),
        '篇章引用无效或重复'
      );
      used.add(part.entryId);
    }
  }
  function manuscript(t, data) {
    const old = t.idx.manuscripts.get(data.id);
    const row = { id: id('chapter'), name: '新篇章', mode: 'long', parts: [], ...old, ...data };
    row.parts = row.parts.map((v) => ({ entryId: v.entryId, direction: v.direction || '' }));
    validate(row, t.idx);
    return t.write(table, row);
  }
  function lines(t, key, i) {
    const m = t.idx.manuscripts.get(key);
    check(m?.parts[i], '篇章或所在段落已变化');
    const parts = m.parts.slice(),
      entry = t.idx.entries.get(parts[i].entryId);
    const text = working(t.idx, entry.id, t.w.language);
    check(text, '请先保存正文');
    return { m, parts, entry, text };
  }
  function split(t, key, i, offset, author) {
    const { m, parts, entry, text } = lines(t, key, i);
    const a = text.text.slice(0, offset),
      b = text.text.slice(offset);
    check(a.trim() && b.trim() && !/[\uD800-\uDBFF]$/.test(a), '请将光标放在两句之间');
    const e = t.entry({
      ...entry,
      id: id('text'),
      title: entry.title ? entry.title + ' · 续' : '',
      favorite: false
    });
    const opts = { baseId: text.id, author, submit: true };
    t.revise(entry.id, a, opts);
    t.revise(e.id, b, opts);
    parts.splice(i + 1, 0, { entryId: e.id, direction: '' });
    return manuscript(t, { id: m.id, parts });
  }
  function joinParts(t, key, i, author) {
    const { m, parts, entry, text } = lines(t, key, i);
    const next = parts[i + 1],
      other = next && working(t.idx, next.entryId, t.w.language);
    check(other, '请先保存下一句正文');
    t.revise(entry.id, text.text + (m.mode === 'dialogue' ? '' : '\n') + other.text, {
      baseId: text.id,
      parents: [other.id],
      author,
      submit: true
    });
    parts[i] = {
      entryId: entry.id,
      direction: [parts[i].direction, next.direction].filter(Boolean).join(' / ')
    };
    parts.splice(i + 1, 1);
    return manuscript(t, { id: m.id, parts });
  }
  function arrange(t, key, index, to) {
    const rows = t.idx.manuscripts.get(key).parts.slice();
    check(to >= 0 && to < rows.length && rows[index], '目标位置无效');
    rows.splice(to, 0, ...rows.splice(index, 1));
    return manuscript(t, { id: key, parts: rows });
  }
  G.features.push({
    validate(p) {
      const idx = G.index(p.writing);
      for (const m of p.writing.manuscripts) validate(m, idx);
    }
  });
  G.adapters.set(table, {
    export(p, scope, active) {
      return p.writing.manuscripts.flatMap((m) => {
        const parts = m.parts.filter((v) => active.has(v.entryId));
        if (!parts.length && scope === 'selection') return [];
        return [{ ...m, entryId: parts[0]?.entryId || '', parts }];
      });
    },
    preview({ t, d, row, add }) {
      const { id: key, name, mode, parts } = row.value,
        old = t.idx.manuscripts.get(key);
      check(valid(key) && row.id === table + '/' + key && Array.isArray(parts), '篇章标识或内容不符');
      const scope = new Set(d.ids);
      if (d.scope === 'selection')
        check(
          parts.every((part) => scope.has(part.entryId)),
          '篇章超出选区'
        );
      const missing = parts.some((part) => !t.idx.entries.has(part.entryId));
      let incoming = { id: key, name, mode, parts };
      if (d.scope === 'selection' && old) {
        // Keep every position outside the selection, including the order of interleaved lines.
        const incomingIds = new Set(parts.map((part) => part.entryId));
        let cursor = 0;
        const merged = old.parts.map((part) => (incomingIds.has(part.entryId) ? parts[cursor++] : part));
        incoming = { ...old, parts: merged.concat(parts.slice(cursor)) };
      }
      if (old && window.WorkspaceIO.canonical(old) === window.WorkspaceIO.canonical(incoming)) return;
      add('materials', row, old?.name, incoming.name, () => manuscript(t, incoming), {
        conflict: !!old,
        label: '篇章',
        reason: missing ? '请先接收篇章引用的条目' : ''
      });
    }
  });
  Object.assign(G, { manuscript, split, joinParts, arrange });
})();
