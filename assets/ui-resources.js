'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { check, find, create } = U;
  const imageKinds = ['图片', '图标', '底图', '纹理', '图集', '序列帧'];
  const fileKinds = ['字体', '音效', '语音', '环境声音'];
  const assetKinds = [...imageKinds, ...fileKinds];
  const fileType =
    /^data:(audio\/(?:wav|x-wav|mpeg|ogg|webm|mp4|aac|flac)|font\/(?:woff2?|ttf|otf));base64,[a-z0-9+/]+={0,2}$/i;
  U.register(
    'uiAssets',
    '工程素材',
    ['kind'],
    [
      'mediaId',
      'fileId',
      'tags',
      'source',
      'author',
      'license',
      'notes',
      'distribute',
      'width',
      'height',
      'resolutions',
      'regions',
      'duration',
      'filename',
      'copyRefs'
    ]
  );
  U.register('uiFiles', '字体与声音文件', ['mime'], ['data']);
  Object.assign(U.refs, { assetId: 'uiAssets', fontId: 'uiAssets', fileId: 'uiFiles', mediaId: 'media' });
  function fileFor(state, asset) {
    if (!asset) return;
    if (asset.mediaId) return state.controls?.media?.[asset.mediaId];
    return find(state.uiDesign.uiFiles, asset.fileId)?.data;
  }
  const unavailable = (state) => state.uiDesign.uiAssets.filter((r) => !fileFor(state, r));
  function storeAsset(c, options, previous) {
    const { data, kind, name } = options;
    const attrs = U.keep(options, [
      'source',
      'author',
      'license',
      'notes',
      'tags',
      'distribute',
      'width',
      'height',
      'duration',
      'filename',
      'regions',
      'resolutions',
      'copyRefs'
    ]);
    attrs.kind = kind;
    check(assetKinds.includes(kind) && name?.trim(), '请填写素材名称并选择类型');
    if (imageKinds.includes(kind)) {
      check(
        /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(data),
        '仅支持 PNG、JPEG 或 WebP 图片'
      );
      const controls = c.state.controls;
      const media = (controls.media ??= {});
      // Separate uploads are separate project images. Archive packing alone deduplicates bytes.
      attrs.mediaId = U.uid();
      media[attrs.mediaId] = data;
      (controls.mediaNames ??= {})[attrs.mediaId] ??= name;
    } else {
      const mime = fileType.exec(data)?.[1];
      check(mime && (kind === '字体') === mime.startsWith('font/'), '文件格式和用途不符');
      const list = c.design.uiFiles;
      attrs.fileId = (list.find((f) => f.data === data) || create(list, name, { mime, data })).id;
    }
    if (!previous) return create(c.design.uiAssets, name, attrs);
    check(
      imageKinds.includes(kind) === imageKinds.includes(previous.kind) &&
        (kind === '字体') === (previous.kind === '字体'),
      '素材类型不能跨类替换'
    );
    const oldFile = previous.fileId;
    if (attrs.mediaId)
      for (const plan of [...U.plans(c.state), ...c.design.uiPlans])
        for (const bg of Object.values(plan.backgrounds || plan.extra || {}))
          if (bg.assetId === previous.id) bg.id = attrs.mediaId;
    delete previous.mediaId;
    delete previous.fileId;
    Object.assign(previous, attrs, { name: name.trim() });
    if (oldFile && !c.design.uiAssets.some((a) => a.fileId === oldFile))
      c.design.uiFiles = c.design.uiFiles.filter((f) => f.id !== oldFile);
    return previous;
  }
  function assetUses(state, id) {
    const out = [];
    function track(row, name) {
      U.references(row, (k, v) => {
        if (k === 'uiAssets' && v === id) out.push(name);
      });
    }
    for (const { n, name } of U.uses(state, () => true)) track(n, name + ' / ' + (n.label || n.type));
    for (const p of [...U.plans(state), ...state.uiDesign.uiPlans])
      track(p.backgrounds || p.extra, p.name + ' / 底图');
    for (const r of state.uiDesign.uiLayouts)
      track(
        r.values,
        U.range[r.scope] + ' / ' + (find(state.uiDesign.gameScenes, r.gameId)?.name || r.nodeId)
      );
    for (const k of Object.keys(U.records))
      if (!['uiFiles', 'uiPages'].includes(k))
        for (const r of state.uiDesign[k] || []) track(r, U.records[k].label + ' / ' + r.name);
    return out;
  }
  function selectImage(c, a, d) {
    let asset = find(c.design.uiAssets, a.assetId);
    if (!asset) return;
    const pixels = a.w * (c.settings.density || 1);
    const list = [asset, ...(asset.resolutions || []).map((v) => find(c.design.uiAssets, v.assetId))]
      .filter((v) => v && fileFor(c.state, v))
      .sort((a, b) => (a.width || 0) - (b.width || 0));
    return list.find((v) => v.width >= pixels) || list.at(-1) || asset;
  }
  function resourceView(c, a, d) {
    if (a.assetId) {
      const asset = selectImage(c, a, d);
      if (asset) {
        a.icon = asset.mediaId;
        a.sourceW = asset.width;
        a.sourceH = asset.height;
      }
    }
    return a;
  }
  U.validateMode = (m) => {
    check(
      U.plain(m) && ['contain', 'native', 'cover', 'stretch', 'tile', 'nine', 'frames'].includes(m.fit),
      '图片呈现方式无效'
    );
    for (const k of ['x', 'y', 'w', 'h', 'border', 'amount'])
      if (m[k] != null)
        check(
          Number.isFinite(m[k]) && m[k] >= 0 && m[k] <= (k === 'amount' ? 100 : 1e6),
          '裁剪或颜色参数超出范围'
        );
    for (const k of ['cols', 'rows', 'rate'])
      if (m[k] != null)
        check(Number.isInteger(m[k]) && m[k] > 0 && m[k] <= (k === 'rate' ? 120 : 4096), '序列帧参数无效');
    check((m.cols || 1) * (m.rows || 1) <= 4096, '单个序列最多 4096 帧');
    if (m.overlay != null) check(/^#[a-f0-9]{6}$/i.test(m.overlay), '叠加颜色无效');
  };
  U.validators.push((state, hasMedia) => {
    for (const p of [...U.plans(state), ...state.uiDesign.uiPlans])
      for (const bg of Object.values(p.backgrounds || p.extra || {}))
        if (bg.assetId)
          check(find(state.uiDesign.uiAssets, bg.assetId)?.mediaId === bg.id, '底图素材引用无效');
    for (const def of state.uiDesign.uiComponents)
      for (const p of def.parts) if (p.node.imageMode) U.validateMode(p.node.imageMode);
    const design = state.uiDesign;
    for (const file of design.uiFiles) {
      check(
        typeof file.mime === 'string' &&
          /^audio\/|^font\//.test(file.mime) &&
          (file.data == null || fileType.exec(file.data)?.[1] === file.mime),
        '声音或字体文件格式无效'
      );
    }
    for (const a of design.uiAssets) {
      check(assetKinds.includes(a.kind), '未知素材类型');
      if (imageKinds.includes(a.kind))
        check(a.mediaId && hasMedia(a.mediaId) && !a.fileId, '图片素材引用无效');
      else {
        const f = find(design.uiFiles, a.fileId);
        check(!a.mediaId && f && (a.kind === '字体') === f.mime.startsWith('font/'), '声音或字体文件不存在');
      }
      if (a.tags) check(Array.isArray(a.tags) && a.tags.every((t) => typeof t === 'string'), '素材标签无效');
      for (const k of ['width', 'height', 'duration'])
        if (a[k] != null) check(Number.isFinite(a[k]) && a[k] >= 0, '素材尺寸或时长无效');
      if (a.regions)
        check(
          Array.isArray(a.regions) &&
            a.regions.every(
              (r) =>
                typeof r.name === 'string' &&
                [r.x, r.y, r.w, r.h].every((v) => Number.isFinite(v) && v >= 0) &&
                r.w > 0 &&
                r.h > 0
            ),
          '图集区域无效'
        );
      if (a.resolutions)
        check(
          Array.isArray(a.resolutions) &&
            a.resolutions.every(
              (v) => v.assetId !== a.id && imageKinds.includes(find(design.uiAssets, v.assetId)?.kind)
            ),
          '清晰度素材无效'
        );
    }
    const ids = new Set(design.uiAssets.map((v) => v.id));
    const validate = (kind, id) => {
      if (kind === 'uiAssets') check(ids.has(id), '素材引用不存在');
    };
    U.references(U.allNodes(state), validate);
    U.references(design.uiLayouts, validate);
    for (const k of Object.keys(U.records)) U.references(design[k], validate);
  });
  U.inspectors.push((c, rows, add) => {
    for (const r of rows)
      for (const k of ['fontId', 'assetId']) {
        const asset = find(c.design.uiAssets, r.a[k]);
        if (asset && !fileFor(c.state, asset))
          add(
            '素材',
            r,
            (r.a.label || r.a.type) + ' · 缺少' + asset.kind + '「' + asset.name + '」',
            '未验证'
          );
      }
  });
  Object.assign(U, {
    imageKinds,
    fileKinds,
    assetKinds,
    fileFor,
    unavailable,
    storeAsset,
    assetUses,
    selectImage,
    resourceView
  });
});
