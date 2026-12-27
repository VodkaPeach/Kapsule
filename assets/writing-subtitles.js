'use strict';
(() => {
  const G = window.GW,
    { check, valid, id } = G;
  const kinds = { speech: '对白', narration: '旁白', sound: '环境声或音效', music: '音乐提示' };
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  function clockTime(n, separator = '.') {
    check(Number.isSafeInteger(n) && n >= 0 && n < 360000000, '时间应在 0 到 100 小时之间');
    return (
      [pad(Math.floor(n / 3600000)), pad(Math.floor(n / 60000) % 60), pad(Math.floor(n / 1000) % 60)].join(
        ':'
      ) +
      separator +
      pad(n % 1000, 3)
    );
  }
  function timeMs(s) {
    const m = String(s)
      .trim()
      .match(/^(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)(?:[.,](\d{1,3}))?$/);
    check(m && +m[2] < 60, '时间示例 00:01.800');
    return ((+(m[1] || 0) * 60 + +m[2]) * 60 + +m[3]) * 1000 + Number((m[4] || '').padEnd(3, '0'));
  }
  const scriptText = (cues) => cues.map((c, n) => (n ? (c.before ?? '\n') : '') + c.text).join('');
  function readCues(raw) {
    check(Array.isArray(raw) && raw.length, '至少保留一个字幕片段');
    const ids = new Set();
    return raw.map((v, i) => {
      const a = G.recordFields(v, {
        id: '',
        speaker: '',
        role: '',
        kind: 'speech',
        start: 0,
        end: 0,
        text: '',
        before: i ? '\n' : '',
        simultaneous: false,
        accessible: false
      });
      check(valid(a.id) && !ids.has(a.id) && Object.hasOwn(kinds, a.kind), '字幕片段标识重复或类型无效');
      ids.add(a.id);
      check(
        a.text.trim() &&
          !/\r|\n\s*\n/u.test(a.text) &&
          !a.text.startsWith('\n') &&
          !a.text.endsWith('\n') &&
          /^[ \t\n]*$/u.test(a.before) &&
          (!i ? !a.before : true),
        '请检查第 ' + (i + 1) + ' 段的正文和换行'
      );
      check(
        !a.speaker || (valid(a.speaker) && !/[<>\n\r]/.test(a.speaker)),
        '请检查第 ' + (i + 1) + ' 段的说话人'
      );
      check(!a.role || valid(a.role), '说话人标识无效');
      clockTime(a.start);
      clockTime(a.end);
      check(a.end > a.start, '第 ' + (i + 1) + ' 段的结束必须晚于开始');
      return a;
    });
  }
  function splitCue(cues, n, at, ms) {
    const c = cues[n];
    check(c && Number.isInteger(at) && at > 0 && at < c.text.length, '把光标放在需要断开的两个字之间');
    check(ms > c.start && ms < c.end, '拆分时间需要位于片段内');
    if (Intl.Segmenter)
      check(new Intl.Segmenter('zh').segment(c.text).containing(at).index === at, '请选择完整字符之间的断点');
    const a = c.text.slice(0, at),
      b = c.text.slice(at),
      mid = a.trimEnd().length,
      right = b.trimStart();
    const before = c.text.slice(mid, c.text.length - right.length);
    const left = { ...c, text: a.trimEnd(), end: ms };
    const next = { ...c, id: id('cue'), text: right, start: ms, before };
    return readCues([...cues.slice(0, n), left, next, ...cues.slice(n + 1)]);
  }
  function mergeCues(cues, n) {
    const a = cues[n],
      b = cues[n + 1];
    check(a && b, '请选择相邻两段');
    check(
      ['speaker', 'kind', 'role', 'accessible'].every((k) => a[k] === b[k]),
      '先核对两段的说话人、声音类型和无障碍范围'
    );
    const combined = { ...a, text: scriptText([a, b]), end: Math.max(a.end, b.end) };
    return readCues([...cues.slice(0, n), combined, ...cues.slice(n + 2)]);
  }
  function captionIssues(track) {
    const issues = [],
      active = [];
    let lastEnd = 0;
    for (const [i, a] of track.cues.entries()) {
      const add = (level, message) =>
        issues.push({ level, index: i, code: a.id, message: '第 ' + (i + 1) + ' 段 · ' + message });
      if (i && a.start < track.cues[i - 1].start) add('block', '开始时间早于前一段');
      const gap = a.start - lastEnd;
      if (i && gap >= 0 && gap < track.minimumGap) add('warn', '间隔只有 ' + gap + ' 毫秒');
      for (let j = active.length - 1; j >= 0; j--) if (active[j].end <= a.start) active.splice(j, 1);
      const hit = active.find(
        (v) =>
          !(a.simultaneous || v.simultaneous) ||
          !(a.role || a.speaker) ||
          !(v.role || v.speaker) ||
          (a.role || a.speaker) === (v.role || v.speaker)
      );
      if (hit)
        add(
          'block',
          '与「' + hit.text.slice(0, 20) + '」重叠。多人同时发声时，请分别填写说话人并标记同时发声'
        );
      active.push(a);
      lastEnd = Math.max(lastEnd, a.end);
      const rate = ([...a.text.replace(/\s/g, '')].length * 1000) / (a.end - a.start);
      if (rate > track.rate) add('warn', '阅读速度 ' + rate.toFixed(1) + ' 字/秒，建议不超过 ' + track.rate);
    }
    return issues;
  }
  const encode = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const decode = (s) => s.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
  function subtitleText(track, format = 'srt') {
    const vtt = format === 'vtt',
      sep = vtt ? '.' : ',';
    check(vtt || format === 'srt', '请选择 SRT 或 VTT');
    return (
      (vtt ? 'WEBVTT\n\n' : '') +
      track.cues
        .map((a, n) => {
          const name = encode(a.speaker);
          const line = name
            ? vtt
              ? '<v ' + name + '>' + encode(a.text) + '</v>'
              : name + '：' + encode(a.text)
            : encode(a.text);
          return n + 1 + '\n' + clockTime(a.start, sep) + ' --> ' + clockTime(a.end, sep) + '\n' + line;
        })
        .join('\n\n') +
      '\n'
    );
  }
  function parseSubtitles(raw) {
    const text = String(raw)
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .trim();
    const blocks = text.split(/\n[ \t]*\n+/);
    const vtt = /^WEBVTT(?:\s|$)/.test(blocks[0]);
    if (vtt) blocks.shift();
    const rows = [];
    for (const b of blocks) {
      if (vtt && /^(NOTE|STYLE|REGION)(?:\s|$)/.test(b)) continue;
      const lines = b.split('\n');
      if (!lines[0].includes('-->')) lines.shift();
      const match = lines
        .shift()
        ?.trim()
        .match(/^([0-9:.,]+)[ \t]+-->[ \t]+([0-9:.,]+)(?:\s.*)?$/);
      check(match, '第 ' + (rows.length + 1) + ' 段时间无法识别');
      let text = lines.join('\n'),
        speaker = '';
      const tag = vtt
        ? text.match(/^<v(?:\.[^ >]+)*[ \t]+([^<>\n]+)>([\s\S]*)$/)
        : text.match(/^([^：\n]{1,36})：([\s\S]+)$/);
      if (tag) {
        speaker = decode(tag[1]);
        text = vtt ? tag[2].replace(/<\/v>$/, '') : tag[2];
      }
      text = decode(text);
      const sound = /^[［【\[][^］】\]]+[］】\]]$/.test(text);
      rows.push({
        id: 'cue-' + (rows.length + 1),
        start: timeMs(match[1]),
        end: timeMs(match[2]),
        text,
        speaker,
        kind: sound ? 'sound' : 'speech',
        accessible: sound
      });
    }
    return readCues(rows);
  }
  Object.assign(G, {
    clockTime,
    timeMs,
    readCues,
    splitCue,
    mergeCues,
    captionIssues,
    scriptText,
    subtitleText,
    parseSubtitles,
    soundKinds: kinds
  });
})();
