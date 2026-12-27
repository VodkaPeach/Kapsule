'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  U.register('uiWaivers', '重叠说明', ['stamp']);
  const inputBox = (a) => [
    a.x + a.dx - a.hitW / 2,
    a.y + a.dy - a.hitH / 2,
    a.x + a.dx + a.hitW / 2,
    a.y + a.dy + a.hitH / 2
  ];
  const overlap = (a, b) =>
    Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) *
    Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const label = (r) => r.a.label || r.a.type;
  function luminance(hex) {
    const v = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722;
  }
  const contrast = (a, b) => {
    if (!a || !b) return;
    const x = luminance(a),
      y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  // A panel under its contents is a backing surface. A panel drawn on top still occludes them.
  function intentional(c, r, q, area) {
    const a = r.a,
      b = q.a;
    if ((r.n.pageId || '') === (q.n.pageId || '')) {
      return (
        !!q.n.pageId &&
        b.hud &&
        !b.interaction?.focus &&
        !b.displayId &&
        !b.copyId &&
        ['矩形面板', '容器'].includes(b.type) &&
        b.w * b.h > a.w * a.h * 1.3 &&
        area >= a.w * a.h * 0.98
      );
    }
    const top = U.pageOf(c, r.n.pageId),
      under = U.pageOf(c, q.n.pageId);
    if (
      !['dim', 'blur'].includes(top?.under) ||
      top.passive ||
      under?.kind === 'alert' ||
      b.type === '提示' ||
      b.displayId
    )
      return false;
    if (!b.hud || b.interaction?.focus) {
      if (U.canPass(top, b.interaction?.actionId) || (top.input === 'allow' && !b.hud)) return false;
    }
    return true;
  }
  const inspectors = [];
  function inspect(c, rows = U.compose(c)) {
    const issues = [],
      d = U.screen(c);
    const visible = rows.filter(
      ({ a }) => !a.hidden && (a.hud || !c.settings.input || c.settings.input === 'touch')
    );
    const textSettings = U.types(c),
      open = U.openFrames(c).map((f) => f.pageId);
    const add = (type, r, message, severity = '警告', other, fix) => {
      const signature = (x) =>
        x && [
          x.n.id,
          x.n.hud,
          x.n.pageId,
          x.a.copy?.revision?.id,
          x.a.print?.size,
          x.a.print?.full,
          x.a.x,
          x.a.y,
          x.a.w,
          x.a.h,
          x.a.z ?? x.i,
          x.a.angle,
          x.a.color,
          x.a.line,
          x.a.alpha,
          x.a.font,
          x.a.label,
          x.a.sample,
          x.a.icon,
          x.a.hitW,
          x.a.hitH,
          x.a.dx,
          x.a.dy
        ];
      const stamp = JSON.stringify([
        c.sheet?.id,
        c.scheme?.id,
        c.game?.id,
        c.settings.device,
        c.settings.rotated || false,
        d.w,
        d.h,
        c.settings.previewId,
        c.settings.page,
        c.settings.lang,
        c.settings.input,
        c.settings.theme,
        open,
        textSettings.locale,
        textSettings.language?.id,
        textSettings.edition,
        type,
        message,
        signature(r),
        signature(other)
      ]);
      issues.push({
        id: r?.id,
        kind: r?.n.hud ? 'hud' : 'control',
        message,
        type,
        severity,
        stamp,
        fix,
        other: other?.id
      });
    };
    const safe = [d.left, d.top, d.w - d.right, d.h - d.bottom];
    const previous = [],
      clipped = new Map();
    for (const r of visible) {
      const a = r.a,
        b = U.visibleBounds(a),
        t = label(r);
      if (a.overflow && a.clipBox && a.parentId) {
        const key = U.scrollKey(r.n);
        if (!clipped.has(key)) clipped.set(key, []);
        clipped.get(key).push(r);
      } else if (a.overflow) add('容器', r, t + ' 超出父容器');
      if (!b) continue;
      if (
        !a.clipBox &&
        (b[0] < safe[0] - 0.01 || b[1] < safe[1] - 0.01 || b[2] > safe[2] + 0.01 || b[3] > safe[3] + 0.01)
      ) {
        const fix = {};
        if (!a.arranged && b[2] - b[0] <= safe[2] - safe[0] && b[3] - b[1] <= safe[3] - safe[1]) {
          if (b[0] < safe[0] || b[2] > safe[2])
            fix.x = a.x + Math.max(0, safe[0] - b[0]) - Math.max(0, b[2] - safe[2]);
          if (b[1] < safe[1] || b[3] > safe[3])
            fix.y = a.y + Math.max(0, safe[1] - b[1]) - Math.max(0, b[3] - safe[3]);
        }
        add(
          '安全区',
          r,
          t + ' 超出安全区' + (a.locked ? '，已锁定' : ''),
          '警告',
          null,
          !a.locked && Object.keys(fix).length ? fix : null
        );
      }
      if (!a.hud) {
        const hit = inputBox(a);
        if (hit[0] < safe[0] || hit[1] < safe[1] || hit[2] > safe[2] || hit[3] > safe[3])
          add('触控', r, t + ' 的触控范围超出安全区');
        if (Math.min(a.hitW, a.hitH) < 36) add('触控', r, t + ' 的触控短边小于 36');
      }
      if (a.w * a.h > d.w * d.h * 0.45 && !a.pageId && a.type !== '容器')
        add('视野', r, t + ' 占据超过 45% 的画面', '提示');
      if (['数字', '文字', '图标加文字', '物品格', '提示'].includes(a.type)) {
        const text = a.sample || a.label || '';
        if (
          !a.textWrapped &&
          [...text].reduce((v, c) => v + (/[ -~]/.test(c) ? 0.57 : 1), 0) * a.font > a.w + 1
        )
          add('文字', r, t + ' 的文字可能超出宽度');
        const ratio = contrast(a.color, a.textBackground || '#102331');
        if (ratio && ratio < 3)
          add('对比度', r, t + ' 文字与参考底色对比度约 ' + ratio.toFixed(1) + '，需复核', '提示');
      }
      if (a.icon && !c.state.controls?.media?.[a.icon]) add('图片', r, t + ' 缺图', '错误');
      for (const q of previous) {
        if (q.n.pageId === r.n.pageId && (q.a.parentId === a.id || a.parentId === q.a.id)) continue;
        const area = overlap(b, q.b);
        if (
          area > Math.min(a.w * a.h, q.a.w * q.a.h) * 0.25 &&
          a.alpha > 10 &&
          q.a.alpha > 10 &&
          !a.transparent &&
          !q.a.transparent &&
          !intentional(c, r, q, area)
        )
          add('遮挡', r, t + ' 覆盖 ' + label(q) + ' 的可见区域', '警告', q);
        if (!a.hud && !q.a.hud && overlap(inputBox(a), inputBox(q.a)) > 0)
          add('触控', r, t + ' 与 ' + label(q) + ' 的触控范围重叠', '警告', q);
      }
      previous.push({ ...r, b });
    }
    for (const list of clipped.values()) {
      const first = list[0],
        parent = visible.find((v) => v.n.id === first.a.parentId && v.n.pageId === first.n.pageId);
      const message =
        list.length === 1
          ? label(first) + ' 超出容器，已裁剪'
          : (parent ? label(parent) : '容器') +
            ' 内有 ' +
            list.length +
            ' 个图层超出可见区域，已裁剪。请检查滚动范围';
      add('容器', parent || first, message, '提示');
    }
    for (const fn of inspectors) fn(c, rows, add);
    return issues;
  }
  function batch(state, settings, filter, patch) {
    const records = [],
      seen = new Set(),
      scope = settings.scope || 'base';
    for (const sheet of state.uiDesign.uiPlans) {
      if (filter.sheet && filter.sheet !== sheet.id) continue;
      const pages =
        filter.page === '#all'
          ? ['', ...state.uiDesign.uiPages.map((p) => p.id)]
          : [filter.page ?? settings.page ?? ''];
      for (const page of pages) {
        const c = U.context(state, { ...settings, page, walk: null, sheet: sheet.id });
        for (const { a, n, id } of U.compose(c)) {
          if ((n.pageId || '') !== page) continue;
          if (
            (filter.selected && !filter.selected.includes(id)) ||
            (filter.type && filter.type !== n.type) ||
            (filter.style && filter.style !== n.styleId) ||
            (filter.capsule && filter.capsule !== n.capsuleId) ||
            (filter.text && ![a.label, n.type, a.sample].join(' ').includes(filter.text)) ||
            (filter.asset && filter.asset !== a.assetId) ||
            (filter.component && filter.component !== n.componentId) ||
            (filter.state && !(a.states || []).includes(filter.state)) ||
            (filter.local &&
              !Object.keys(scope === 'base' ? n.ownProps || [] : U.values(c, n, scope) || {}).length)
          )
            continue;
          const key = U.identity(c, n, scope);
          if (!key) continue;
          const token = U.keyOf(key);
          if (seen.has(token)) continue;
          seen.add(token);
          const keys = Object.keys(patch);
          let reason = a.locked ? '已锁定' : U.mask(c, n, keys, scope) ? '其他范围优先' : null;
          if (
            filter.restore &&
            !keys.some((k) =>
              scope === 'base' ? n.ownProps?.includes(k) : Object.hasOwn(U.values(c, n, scope) || {}, k)
            )
          )
            reason = '已继承';
          const changes = filter.restore ? patch : U.changed(a, patch);
          if (!Object.keys(changes).length) reason = '无需修改';
          const before = U.keep(a, keys);
          records.push({
            c,
            n,
            id,
            name: (n.pageId ? U.pageName(c, n.pageId) : sheet.name) + ' / ' + (a.label || n.type),
            before,
            changes,
            reason,
            scope,
            restore: filter.restore
          });
        }
      }
    }
    return records;
  }
  function applyBatch(records) {
    for (const r of records) {
      if (r.reason || U.project(r.c, r.n).locked) continue;
      if (r.restore) for (const k of Object.keys(r.changes)) U.clear(r.c, r.n, r.scope, k);
      else U.edit(r.c, r.n, r.changes, r.scope);
    }
  }
  Object.assign(U, { inspect, inspectors, batch, applyBatch, contrast, overlap });
});
