'use strict';
(() => {
  const U = window.UID;
  const kind = (k) => (U.imageKinds.includes(k) ? '图片' : k === '字体' ? '字体' : '声音');
  // One binary may back multiple independent assets. Repair only the absent binary.
  function missingFiles(state) {
    const out = new Map();
    const add = (type, id, name, asset) => {
      const key = JSON.stringify([type, id]);
      if (!out.has(key)) out.set(key, { key, type, id, names: [], assets: [] });
      const row = out.get(key);
      if (asset) row.assets.push(asset);
      for (const n of [asset?.filename, asset?.name, name])
        if (n && !row.names.includes(n)) row.names.push(n);
    };
    for (const a of U.unavailable(state)) {
      const id = a.mediaId || a.fileId;
      if (id)
        add(
          kind(a.kind),
          id,
          a.mediaId ? state.controls?.missing?.[id] : U.find(state.uiDesign.uiFiles, id)?.name,
          a
        );
    }
    for (const [id, name] of Object.entries(state.controls?.missing || {}))
      if (!state.controls?.media?.[id]) add('图片', id, name);
    return Array.from(out.values());
  }
  function matchFiles(rows, files) {
    const normal = (name) => name?.normalize().toLowerCase();
    const suggestions = rows.map((r) => {
      const names = r.names.map(normal);
      const options = files
        .map((f, i) => (kind(f.kind) === r.type && names.includes(normal(f.filename)) ? i : -1))
        .filter((i) => i >= 0);
      return options.length === 1 ? options[0] : -1;
    });
    return suggestions.map((i) => (suggestions.indexOf(i) === suggestions.lastIndexOf(i) ? i : -1));
  }
  function repairFiles(c, pairs) {
    const rows = new Map(missingFiles(c.state).map((m) => [m.key, m]));
    const edits = [];
    for (const { key, file } of pairs) {
      const r = rows.get(key);
      U.check(r, '待补齐的文件已变化，请重新匹配');
      rows.delete(key);
      U.check(file && kind(file.kind) === r.type, '文件类型与原素材不符');
      const data = file.data;
      U.check(
        typeof data === 'string' && /^data:(image|audio|font)\/[a-z0-9+-]+;base64,[a-z0-9+/]+=*$/i.test(data),
        '文件内容无效'
      );
      if (r.type === '图片') {
        U.check(/^data:image\/(jpeg|png|webp);/i.test(data), '图片类型不支持');
        const controls = c.state.controls;
        U.check(controls && Object.hasOwn(controls.missing || {}, r.id), '图片引用已变化');
        edits.push(() => {
          Object.defineProperty((controls.media ??= {}), r.id, {
            value: data,
            enumerable: true,
            writable: true,
            configurable: true
          });
          Object.defineProperty((controls.mediaNames ??= {}), r.id, {
            value: file.filename || r.names[0] || r.id,
            enumerable: true,
            writable: true,
            configurable: true
          });
          delete controls.missing[r.id];
        });
      } else {
        const ref = U.find(c.design.uiFiles, r.id);
        U.check(ref && data.startsWith('data:' + ref.mime + ';'), '文件类型与原文件不符，请用原格式补齐');
        edits.push(() => (ref.data = data));
      }
      edits.push(() => {
        for (const a of r.assets) Object.assign(a, U.keep(file, ['duration', 'width', 'height', 'filename']));
      });
    }
    for (const edit of edits) edit();
    return pairs.length;
  }
  Object.assign(U, { mediaKind: kind, missingFiles, matchFiles, repairFiles });
})();
