'use strict';
(() => {
  const encode = (s) => new TextEncoder().encode(s);
  const decode = (b) => new TextDecoder('utf-8', { fatal: true }).decode(b);
  const crcTable = Array.from({ length: 256 }, (_, v) => {
    for (let i = 0; i < 8; i++) v = (v >>> 1) ^ (v & 1 ? 0xedb88320 : 0);
    return v;
  });
  function crc(bytes) {
    let c = -1;
    for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  }
  // Standard ZIP STORE entries. Local and central headers share the same CRC and sizes.
  function zip(entries) {
    const files = [],
      directory = [];
    let offset = 0;
    const le = (value, n = 4) => Array.from({ length: n }, (_, i) => (value >>> (i * 8)) & 255);
    for (const [name, data] of Object.entries(entries)) {
      const key = encode(name),
        bytes = typeof data === 'string' ? encode(data) : data;
      const shared = [
        20,
        0,
        0,
        8,
        0,
        0,
        0,
        0,
        33,
        0,
        ...le(crc(bytes)),
        ...le(bytes.length),
        ...le(bytes.length),
        ...le(key.length, 2),
        0,
        0
      ];
      const header = new Uint8Array([80, 75, 3, 4, ...shared, ...key]);
      files.push(header, bytes);
      directory.push(
        new Uint8Array([80, 75, 1, 2, 20, 0, ...shared, ...Array(10).fill(0), ...le(offset), ...key])
      );
      offset += header.length + bytes.length;
    }
    if (directory.length > 65535 || offset > 0xffffffff) throw Error('文件超出 ZIP 格式容量');
    const count = le(directory.length, 2);
    const end = new Uint8Array([
      80,
      75,
      5,
      6,
      0,
      0,
      0,
      0,
      ...count,
      ...count,
      ...le(directory.reduce((n, h) => n + h.length, 0)),
      ...le(offset),
      0,
      0
    ]);
    return new Blob([...files, ...directory, end], { type: 'application/zip' });
  }
  function unzip(buffer) {
    const data = new DataView(buffer),
      u16 = (i) => data.getUint16(i, true),
      u32 = (i) => data.getUint32(i, true);
    const end = data.byteLength - 22;
    const invalid = () => {
      throw Error('文件不完整或不是支持的 Kapsule ZIP');
    };
    if (end < 0 || u32(end) !== 0x06054b50) invalid();
    let pos = u32(end + 16);
    const files = new Map();
    for (let j = 0; j < u16(end + 10); j++) {
      if (u32(pos) !== 0x02014b50 || u16(pos + 10) !== 0) invalid();
      const local = u32(pos + 42),
        len = u32(pos + 24),
        n = u16(pos + 28);
      if (u32(local) !== 0x04034b50 || u32(local + 22) !== len) invalid();
      const name = decode(new Uint8Array(buffer, pos + 46, n));
      const bytes = new Uint8Array(buffer, local + 30 + u16(local + 26) + u16(local + 28), len);
      if (files.has(name) || crc(bytes) !== u32(pos + 16) || crc(bytes) !== u32(local + 14)) invalid();
      files.set(name, bytes);
      pos += 46 + n + u16(pos + 30) + u16(pos + 32);
    }
    if (pos !== end) invalid();
    return files;
  }
  const bytes = (url) => Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));
  function dataURL(data, type) {
    let raw = '';
    for (let i = 0; i < data.length; i += 16384) raw += String.fromCharCode(...data.subarray(i, i + 16384));
    return 'data:' + (type.includes('/') ? type : 'image/' + type) + ';base64,' + btoa(raw);
  }
  function thumbnail(state) {
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 204;
    const g = canvas.getContext('2d');
    g.fillStyle = '#172134';
    g.fillRect(0, 0, 360, 204);
    g.fillStyle = 'white';
    g.font = '600 18px sans-serif';
    g.fillText(state.meta.title, 16, 30, 325);
    const entries = state.items.slice(0, 9);
    entries.forEach((n, i) => {
      const x = 16 + (i % 3) * 111,
        y = 48 + Math.floor(i / 3) * 38;
      g.fillStyle = state.groups.find((s) => s.id === n.groupId)?.color || '#64748b';
      g.beginPath();
      g.roundRect(x, y, 104, 30, 15);
      g.fill();
      g.fillStyle = 'white';
      g.font = '13px sans-serif';
      g.fillText(n.title, x + 10, y + 20, 84);
    });
    g.fillStyle = '#cbd5e1';
    g.font = '13px sans-serif';
    g.fillText(
      state.items.length +
        ' 个胶囊 · ' +
        state.edges.length +
        ' 条关系 · ' +
        (state.controls?.plans.length || 1) +
        ' 套方案',
      16,
      185
    );
    return bytes(canvas.toDataURL());
  }
  const versions = (data) => [data, ...(data.snapshots || []).map((s) => s.data)];
  function mediaEntries(v) {
    const refs = Object.keys(v.controls?.media || {}).map(id => [v.controls.media, id]);
    for (const row of v.workbench?.images || []) if (row.data) refs.push([row, 'data']);
    for (const row of v.levelDesign?.levelMedia || []) if (row.data) refs.push([row, 'data']);
    for (const row of v.uiDesign?.uiFiles || []) if (row.data) refs.push([row, 'data', row.mime]);
    for (const entry of [...(v.uiDesign?.versions || []), ...(v.uiDesign?.templates || [])]) {
      for (const row of entry.data.media || []) if (row.data) refs.push([row, 'data']);
      for (const row of entry.data.uiFiles || []) if (row.data) refs.push([row, 'data', row.mime]);
    }
    return refs;
  }
  function pack(state, { audio = true } = {}) {
    const data = structuredClone(state),
      entries = { 'thumbnail.png': thumbnail(data) },
      paths = new Map();
    for (const version of versions(data)) {
      for (const [media, id, mime] of mediaEntries(version)) {
        const url = media[id];
        if (!paths.has(url)) {
          const file = 'media/' + paths.size + '.' + (mime ? mime.split('/')[1] : url.split(';')[0].slice(11));
          paths.set(url, file);
          entries[file] = bytes(url);
        }
        media[id] = paths.get(url);
      }
    }
    window.GW?.collectAudio?.(data, entries, audio);
    entries['project.json'] = JSON.stringify({ format: 1, data });
    return zip(entries);
  }
  async function unpack(file) {
    const entries = unzip(await file.arrayBuffer());
    if (!entries.has('project.json') || !entries.has('thumbnail.png')) throw Error('缺少工程或缩略图');
    const { format, data } = JSON.parse(decode(entries.get('project.json')));
    if (format !== 1) throw Error('不支持此工程版本');
    for (const v of versions(data)) {
      for (const [media, id, mime] of mediaEntries(v)) {
        const path = media[id];
        if (!entries.has(path)) throw Error('缺少素材 ' + path);
        const url = dataURL(entries.get(path), mime || path.split('.').pop());
        if (!mime) {
          const img = new Image();
          img.src = url;
          await img.decode();
        }
        media[id] = url;
      }
    }
    if (window.GW?.hasAudio?.(data)) await window.GW.restoreAudio(data, entries);
    return data;
  }
  function download(name, blob) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  function init({ get, load, snapshot, backup }) {
    let target;
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.id = 'archive-file';
    picker.accept = '.kapsule';
    picker.hidden = true;
    document.body.append(picker);
    async function read(file, handle) {
      const owner = get();
      try {
        const raw = await unpack(file);
        if (owner === get()) load(raw, file.name, handle);
      } catch (e) {
        K.toast('工程未打开 · ' + e.message);
      }
    }
    picker.onchange = () => {
      if (picker.files[0]) read(picker.files[0]);
    };
    const types = [{ description: 'Kapsule 完整工程', accept: { 'application/zip': ['.kapsule'] } }];
    async function open() {
      if (window.showOpenFilePicker) {
        try {
          const [handle] = await window.showOpenFilePicker({ types });
          return read(await handle.getFile(), handle);
        } catch (e) {
          if (e.name === 'AbortError') return;
        }
      }
      picker.value = '';
      picker.click();
    }
    async function save(as) {
      const owner = get();
      const audio = window.GW?.hasAudio?.(owner) ? await window.GW.chooseAudio(owner) : true;
      if (audio === null || get() !== owner) return;
      const name = owner.meta.title + (audio ? '' : '-仅录音引用') + '.kapsule';
      const data = audio ? structuredClone(owner) : window.GW.withoutAudio(owner);
      const recorded = audio ? backup(data, '.kapsule') : () => {};
      let blob;
      try {
        if (window.showSaveFilePicker) {
          const handle = (audio && !as && target) || (await window.showSaveFilePicker({ types, suggestedName: name }));
          blob = pack(data);
          const stream = await handle.createWritable();
          await stream.write(blob);
          await stream.close();
          recorded(handle.name,false);
          if (get() === owner) {
            if (audio) target = handle;
            K.toast('已保存 ' + handle.name);
          }
          return;
        }
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
      try {
        download(name, blob || pack(data));
        recorded(name,true);
        K.toast(audio ? '已请求下载完整工程' : '已请求下载不含录音的工程副本');
      } catch (e) {
        K.toast(e.message);
      }
    }
    function history(selected) {
      const list = get().snapshots || [];
      K.form(
        '工程快照',
        K.field('name', '新快照名称') +
          (list.length
            ? K.choice(
                'restore',
                '恢复所有工作区，自动保留当前版本',
                list.map((s) => [
                  s.id,
                  s.name + ' · ' + (Number.isFinite(s.time) && s.time > 0 ? new Date(s.time).toLocaleString() : '未记录时间')
                ]),
                selected
              )
            : ''),
        (d, action) => {
          if (action === 'create' && !d.name.trim()) return '请输入快照名称';
          snapshot(action === 'restore' ? d.restore : null, d.name.trim());
        },
        [['create', '创建快照'], ...(list.length ? [['restore', '恢复所选']] : [])]
      );
    }
    return {
      open,
      save,
      history,
      reset: (handle) => {
        target = handle;
      }
    };
  }
  K.archive = { init, zip, unzip, pack, unpack, bytes, download, crc };
})();
