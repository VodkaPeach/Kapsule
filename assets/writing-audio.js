'use strict';
// Only a trusted project or a file picked by its owner can supply playable audio.
(() => {
  const G = window.GW,
    { valid, check } = G;
  G.collections.push('audioFiles');
  const types = {
    wav: 'audio/wav',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    flac: 'audio/flac',
    ogg: 'audio/ogg',
    opus: 'audio/ogg',
    webm: 'audio/webm',
    aiff: 'audio/aiff'
  };
  const extension = (mime) => Object.keys(types).find((k) => types[k] === mime);
  const path = (v) => 'audio/' + v.id.slice(6) + '.' + extension(v.mime);
  const prefix = (mime) => 'data:' + mime + ';base64,';
  const versions = (data) => [data, ...(data.snapshots || []).map((s) => s.data)];
  const files = (data) => versions(data).flatMap((p) => p.writing?.audioFiles || []);
  const hasAudio = (data) => versions(data).some((p) => p.writing?.audioFiles?.length);
  function encode(data, mime) {
    let raw = '';
    for (let i = 0; i < data.length; i += 16384) raw += String.fromCharCode(...data.subarray(i, i + 16384));
    return prefix(mime) + btoa(raw);
  }
  function validate(v) {
    check(
      /^audio-[0-9a-f]{64}$/.test(v.id) &&
        extension(v.mime) &&
        Number.isSafeInteger(v.duration) &&
        v.duration > 0 &&
        Number.isSafeInteger(v.size) &&
        v.size > 0 &&
        typeof v.data === 'string' &&
        v.data.startsWith(prefix(v.mime)) &&
        v.data.length === prefix(v.mime).length + 4 * Math.ceil(v.size / 3),
      '录音素材描述无效或数据损坏'
    );
  }
  function bytes(v) {
    validate(v);
    try {
      return Uint8Array.from(atob(v.data.slice(prefix(v.mime).length)), (c) => c.charCodeAt(0));
    } catch {
      throw Error('录音素材损坏');
    }
  }
  async function identity(data) {
    check(globalThis.crypto?.subtle, '当前浏览器不能校验本地素材，请使用离线版、localhost 或 HTTPS');
    const hash = await crypto.subtle.digest('SHA-256', data);
    return 'audio-' + Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  async function audioDuration(file) {
    const src = URL.createObjectURL(file),
      el = new Audio();
    try {
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => fail(), 30000);
        function fail() {
          clearTimeout(timer);
          reject(Error('录音无法解码，请检查格式或另存为 WAV'));
        }
        el.onerror = fail;
        el.preload = 'metadata';
        el.onloadedmetadata = () => {
          if (!Number.isFinite(el.duration) || el.duration <= 0) return fail();
          clearTimeout(timer);
          resolve(Math.max(1, Math.round(el.duration * 1000)));
        };
        el.src = src;
      });
    } finally {
      el.onerror = null;
      el.onloadedmetadata = null;
      el.removeAttribute('src');
      el.load();
      URL.revokeObjectURL(src);
    }
  }
  async function audioAsset(file, measure = audioDuration) {
    const suffix = file?.name?.split('.').at(-1).toLowerCase(),
      mime = types[suffix];
    check(file?.size && Object.hasOwn(types, suffix), '请选择可播放的录音文件');
    const duration = await measure(file);
    const data = new Uint8Array(await file.arrayBuffer());
    const v = { id: await identity(data), mime, duration, size: data.byteLength, data: encode(data, mime) };
    validate(v);
    return v;
  }
  async function verifyAudio(versions) {
    const seen = new Map();
    for (const p of versions)
      for (const v of p.writing?.audioFiles || []) {
        validate(v);
        const old = seen.get(v.id);
        if (old) check(old.data === v.data && old.mime === v.mime, '快照录音与素材标识不符');
        else {
          const data = bytes(v);
          check(data.length === v.size && (await identity(data)) === v.id, '录音素材损坏，校验未通过');
          seen.set(v.id, v);
        }
      }
  }
  function attachAudio(t, file, required = '') {
    validate(file);
    check(
      !required || required === file.id,
      '所选文件与已登记录音不符。请找到原文件，或登记为新的候选录音。'
    );
    const old = t.idx.audioFiles.get(file.id);
    if (old) {
      check(old.data === file.data, '录音素材标识不符');
      return old;
    }
    return t.write('audioFiles', file);
  }
  function collectAudio(data, entries, include = true) {
    for (const p of versions(data)) {
      const list = p.writing?.audioFiles;
      if (!list) continue;
      if (!include) {
        p.writing.audioFiles = [];
        continue;
      }
      for (const v of list) {
        const key = path(v);
        if (!Object.hasOwn(entries, key)) entries[key] = bytes(v);
        v.data = key;
      }
    }
  }
  function withoutAudio(data) {
    const clone = structuredClone(data);
    collectAudio(clone, {}, false);
    return clone;
  }
  async function restoreAudio(data, entries) {
    const byFile = new Map();
    for (const v of files(data)) {
      const key = path(v);
      check(v.data === key && entries.has(key), '工程包缺少录音素材或路径不符');
      if (!byFile.has(key)) byFile.set(key, encode(entries.get(key), v.mime));
      v.data = byFile.get(key);
    }
    await verifyAudio(versions(data));
    return data;
  }
  function deliveryFiles(p, d) {
    const entries = {},
      idx = G.index(p.writing),
      manifest = structuredClone(d);
    for (const item of manifest.rows || []) {
      if (!item.voice?.mediaId) continue;
      const v = idx.audioFiles.get(item.voice.mediaId);
      check(v, '缺少所采用录音的本地素材');
      item.voice.path = path(v);
      if (!entries[path(v)]) entries[path(v)] = bytes(v);
    }
    entries['writing.json'] = JSON.stringify(manifest, null, 2);
    return entries;
  }
  function audioSummary(data) {
    const map = new Map(files(data).map((v) => [v.id, v.size]));
    return { count: map.size, size: [...map.values()].reduce((a, b) => a + b, 0) };
  }
  function chooseAudio(data) {
    const { count, size } = audioSummary(data);
    return new Promise((resolve) =>
      G.ui.dialog({
        title: '工程备份中的录音',
        content:
          `<p>工程和快照共 ${count} 份本地录音，约 ${(size / 1048576).toFixed(2)} MB。可只保留制作与试听记录，之后用原始文件重新关联。</p>` +
          '<p>仅保留引用会另存一份副本，不会清除当前工程中的音频。</p>',
        submit: '携带录音',
        other: G.ui.btn('skip-audio', '仅保留引用'),
        explicit: true,
        setup(form, el) {
          form.querySelector('[data-gw=skip-audio]').onclick = () => el.close('references');
        },
        close(result) {
          resolve(result === 'saved' ? true : result === 'references' ? false : null);
        }
      })
    );
  }
  G.features.push({
    validate(p) {
      for (const v of p.writing.audioFiles) validate(v);
    }
  });
  Object.assign(G, {
    audioPath: path,
    audioTypes: types,
    hasAudio,
    audioSummary,
    audioAsset,
    verifyAudio,
    attachAudio,
    collectAudio,
    withoutAudio,
    restoreAudio,
    deliveryFiles,
    chooseAudio
  });
})();
