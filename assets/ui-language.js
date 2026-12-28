'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  const textual = new Set(['文字', '数字', '按钮', '提示', '图标加文字', '物品格', '目标标记']);
  const stressText = {
    item: '经修复的深潜作业专用全封闭式循环供氧装置',
    username: 'DeepSea_0123456789_沉船打捞队',
    digits: '9,999,999,999,999.99',
    subtitle: '收到求救信号。\n检查剩余氧气和返程时间。\n确认后再进入船舱。'
  };
  const tasks = (c, t) =>
    !!(
      t.languageId ||
      t.stress !== 'normal' ||
      t.growth ||
      t.mirror ||
      c.settings.types ||
      U.preview(c).types
    );
  function typography(c, rows, d) {
    const t = U.types(c),
      trial = tasks(c, t);
    if (!trial && !c.design.uiCopyLinks.length) return;
    for (const { a, n } of rows) {
      if (a.hidden) continue;
      if (t.mirror) {
        a.x = d.w - a.x;
        if (a.dx) a.dx = -a.dx;
        if (a.angle) a.angle = -a.angle;
        if (a.clipBox) a.clipBox = { ...a.clipBox, x: d.w - a.clipBox.x - a.clipBox.w };
        if (a.copies) a.copies = a.copies.map((o) => ({ ...o, x: d.w - o.x }));
      }
      if (!a.copyId && (!trial || !textual.has(a.type))) continue;
      const link = U.copyOf(c, a),
        style = link?.fit || {};
      const src = link ? U.resolveCopy(c, link, t) : null;
      const name = a.label || U.find(c.state.items, a.capsuleId)?.title || a.type;
      const sample = src?.text || link?.sample || a.sample || name;
      let text = sample;
      if (Object.hasOwn(stressText, t.stress) && (!t.target || t.target === U.viewId(c, n)))
        text = stressText[t.stress];
      const offset = ['提示', '图标加文字'].includes(a.type) ? 45 : Math.min(10, a.w * 0.06);
      const pad = a.type === '文字' ? 0 : Math.min(6, a.w * 0.04);
      const px = a.type === '文字' ? 0 : offset + pad;
      const fontIds = [
        ...new Set([...(t.language?.fonts || []).map((o) => o.fontId), a.fontId].filter(Boolean))
      ];
      a.fonts = fontIds;
      let measure = U.measureFor?.(c, a);
      const box = { font: a.font || 16, w: Math.max(1, a.w - px), h: a.h };
      const result = U.typeset(
        text,
        box,
        { ...style, ...(style.maxW ? { maxW: Math.max(1, style.maxW - px) } : {}) },
        {
          tokens: src?.parts ? undefined : U.tokens(c, link, a),
          parts: src?.parts,
          shortParts: src?.shortParts,
          growth: src?.parts || (t.target && t.target !== U.viewId(c, n)) ? 0 : t.growth,
          direction: t.direction,
          elapsed: U.preview(c).elapsed ?? c.settings.walk?.elapsed ?? c.settings.audition?.elapsed ?? 0,
          short: src?.short,
          approved: !!src?.shortRevision && !src.shortGap,
          measure
        }
      );
      result.x = a.type === '文字' ? 0 : result.direction === 'rtl' ? pad : offset;
      a.copy = src;
      a.textWrapped = true;
      a.print = result;
      if (!textual.has(a.type)) {
        a.label = result.value;
        if (!a.hud) a.sample = result.value;
      } else {
        a.sample = result.value;
        a.w = result.w + px;
        a.h = result.h;
        if (a.clipBox) {
          const box = a.clipBox;
          if (
            a.x - a.w / 2 < box.x ||
            a.y - a.h / 2 < box.y ||
            a.x + a.w / 2 > box.x + box.w ||
            a.y + a.h / 2 > box.y + box.h
          )
            a.overflow = true;
        }
      }
    }
  }
  function languageIssues(c, rows, add) {
    const inspected = new Set();
    for (const r of rows) {
      const a = r.a,
        print = a.print,
        src = a.copy,
        title = a.label || a.type;
      if (a.hidden) continue;
      const report = (type, msg, severity = '警告') => add(type, r, title + ' · ' + msg, severity);
      if (a.copyId && !src) report('文案', '缺少文案引用', '错误');
      if (print) {
        if (print.overflow) report('文字', '文字放不下，保留全文', '错误');
        if (print.broken) report('文字', '请检查行首或行尾标点');
        if (print.unknown.length)
          report('变量', '未赋值的变量 ' + [...new Set(print.unknown)].join('、'), '错误');
        if (print.truncated) report('文字', '已省略，检查全文入口', '提示');
        if (src?.missing)
          report('文案', src.status + (src.fallback ? '，已回退至原文或正式稿' : ''), '未验证');
        else if (src && !src.approved) report('文案', '当前试排版本未获批准', '未验证');
        if (src?.gap) report('位置', src.gap, '未验证');
        if (src?.status === '正式稿' && src.changed) report('文案', '另有更新的稿件', '提示');
        const link = U.copyOf(c, a);
        if (link?.limit && U.letters(print.value).length > link.limit)
          report('文字', '超出 ' + link.limit + ' 字限制');
        if (a.fonts?.length) U.fontProblems?.(c, a, report);
      }
      for (const id of [a.assetId, a.fontId]) {
        if (!id || inspected.has(id)) continue;
        inspected.add(id);
        const asset = U.find(c.design.uiAssets, id);
        for (const ref of asset?.copyRefs || []) {
          const status = U.embeddedStatus(c, ref);
          if (status.status !== '使用当前正式稿')
            report(
              '素材内文案',
              asset.name + ' · ' + ref.lang + ' · ' + status.status,
              status.stale ? '错误' : '未验证'
            );
        }
      }
    }
  }
  U.composers.push(typography);
  U.inspectors.push(languageIssues);
  Object.assign(U, { textual, stressText });
});
