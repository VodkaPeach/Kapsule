'use strict';
(() => {
  const fold = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  function terms(text) {
    const words = [];
    const input = fold(text).replace(/[“”]/g, '"');
    for (const [, hash, quoted, word] of input.matchAll(/(#)?(?:"([^"]*)"|([^\s"]+))/g)) {
      const value = (quoted ?? word).trim();
      if (value) words.push({ value, latin: /^[a-zü][a-zü0-9]*$/.test(value) ? value.replaceAll('ü', 'v') : '', mode: hash ? 'tag' : quoted !== undefined ? 'name' : 'text' });
    }
    return words;
  }
  const fields = value => (Array.isArray(value) ? value : [value]).filter(x => typeof x === 'string' && x);
  function build(target, areaName = '') {
    const r = target.row || {};
    const labels = [...fields(r.aliases), ...fields(r.alias), ...fields(r.roleTag), ...fields(target.aliases)];
    const tags = fields(r.tags).map(fold);
    const extra = [target.path, target.label, areaName, ...labels, ...tags, r.summary, target.summary].filter(Boolean).join(' ');
    return { target, name: fold(target.name), extra: fold(extra), tags };
  }
  // Do not flatten the whole project. Binary media, private records and internal identifiers are not text.

  const captions = {
    notes: '备注', note: '备注', description: '说明', text: '正文', body: '正文', condition: '条件',
    formula: '公式', value: '取值', attrs: '属性', message: '提示', instructions: '说明', amount: '数量'
  };
  const privateField = /^(id|uid|x|y|z|width|height|kind|order|createdAt|updatedAt|source|owner|url|blob|base64|binary|media|files|nodes|children|bindings|drafts?|history|snapshots?|versions?|records?|tasks?|revisions?|reviews?|proposals?|requests?|audit|exchange|local)$/i;
  const internalRef = /(?:Ids?|Ref|Refs|History|Tasks|Proposals|Versions|Snapshots)$/;
  function content(row) {
    const parts = [];
    function collect(data, depth, label) {
      if (data == null || depth > 10) return;
      if (typeof data === 'number' || typeof data === 'string') {
        const raw = String(data).trim();
        if (raw && !/^data:/i.test(raw)) parts.push({ raw, text: fold(raw), label });
      } else if (Array.isArray(data)) {
        for (const v of data) collect(v, depth + 1, label);
      } else if (typeof data === 'object') {
        for (const key of Object.keys(data)) {
          if (privateField.test(key) || internalRef.test(key)) continue;
          if (depth === 0 && /^(name|title|alias|aliases|tags|roleTag|summary)$/.test(key)) continue;
          if (key === 'value' && data.type === 'capsule') continue;
          const next = key === 'value' && data.key || captions[key] || label;
          collect(data[key], depth + 1, next);
        }
      }
    }
    collect(row, 0, '');
    return parts;
  }
  function snippet(doc, value, latin) {
    // Search opted-in game copy without indexing author notes, private context or return metadata.
    const { target } = doc;
    const parts = doc.body ??= content(target.area === 'writing'
      ? target.includeBody ? { text: target.row.text } : {}
      : target.row);
    const hit = parts.find(p => p.text.includes(value)) ||
      (latin && parts.find(p => transliterated(p, 'text', latin)));
    if (!hit) return '';
    const at = Math.max(0, hit.text.indexOf(value));
    const start = Math.max(0, at - 18), end = Math.max(58, at + value.length + 22);
    return (hit.label ? hit.label + ' · ' : '') + (start ? '…' : '') +
      hit.raw.slice(start, end) + (hit.raw.length > end ? '…' : '');
  }

  let table;
  const alternate = {
    重: ['复新置启叠试做载跑命绘建排组构', 'chong'],
    长: ['度宽按短途期廊枪剑弓久线时间城矛', 'chang'],
    调: ['整试节高低配速换音', 'tiao'],
    角: ['色', 'jue'],
    弹: ['跳簧奏出射回', 'tan'],
    行: ['列数号间业高首尾', 'hang'],
    解: ['锁除包析', 'jie']
  };
  function readings(text) {
    if (!table) {
      table = [];
      for (const [reading, chars] of Object.entries(K.mandarin))
        for (const c of chars) table[c.charCodeAt(0)] = reading;
    }
    let all = '', initials = '';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      let sound = table[text.charCodeAt(i)];
      if (sound) {
        const rule = alternate[c];
        if (rule && text[i+1] && rule[0].includes(text[i+1])) sound = rule[1];
        if (c === '给' && text[i-1] === '补') sound = 'ji';
        if (c === '乐' && text[i-1] === '音') sound = 'yue';
        if (c === '调' && '查用度'.includes(text[i+1])) sound = 'diao';
        if (c === '长' && '成增'.includes(text[i-1])) sound = 'zhang';
        all += sound;
        initials += sound[0];
      } else {
        all += c;
        initials += c;
      }
    }
    return all + '\n' + initials;
  }
  function transliterated(doc, key, value) {
    const field = key + 'Pinyin';
    return (doc[field] ??= readings(doc[key])).includes(value);
  }
  function match(doc, words, full) {
    let rank = 0, sum = 0, excerpt = '';
    for (const { value, mode, latin } of words) {
      let score;
      if (mode === 'tag') {
        if (!doc.tags.includes(value)) return;
        score = 3;
      } else if (doc.name === value) score = 0;
      else if (mode === 'name') return;
      else if (doc.name.startsWith(value)) score = 1;
      else if (doc.name.includes(value)) score = 2;
      else if (doc.extra.includes(value)) score = 3;
      else if (latin && transliterated(doc, 'name', latin)) score = 4;
      else if (latin && transliterated(doc, 'extra', latin)) score = 5;
      else if (full) {
        excerpt = snippet(doc, value, latin);
        if (!excerpt) return;
        score = 6;
      } else return;
      rank = Math.max(rank, score);
      sum += score;
    }
    return { rank, sum, excerpt };
  }
  const compare = (area, grouped = false) => (a, b) =>
    (grouped && (a.group - b.group)) || a.rank - b.rank || a.sum - b.sum ||
    (b.target.area === area) - (a.target.area === area) ||
    b.recent - a.recent || a.order - b.order;
  K.search = { terms, document: build, match, compare };
})();
