'use strict';
(() => {
  const L = window.LD,
    X = window.WorkspaceIO,
    { esc } = K;
  const { select, button } = X.ui;
  const colors = { add: '#0e9866', remove: '#dc3c43', move: '#2563eb', edit: '#d29100', conflict: '#9333ea' };
  const labels = { add: '新增', remove: '删除', move: '移动', edit: '属性', conflict: '冲突' };
  const modes = [
    ['overlay', '空间叠加'],
    ['side', '左右并排'],
    ['list', '变更清单']
  ];
  const fmt = (p) => '(' + L.fmt(p.x) + ', ' + L.fmt(p.y) + ')';
  const fc = (o, f) => o && o.floorId === f && L.placed(o);
  const titles = {
    x: '横坐标',
    y: '纵坐标',
    angle: '朝向',
    w: '宽',
    h: '高',
    attrs: '属性',
    name: '名称',
    notes: '备注',
    areaId: '所属区域',
    layerId: '图层',
    floorId: '空间层',
    points: '点位',
    capsuleId: '胶囊',
    responses: '响应',
    appearance: '默认表现',
    engineRefs: '引擎资源',
    views: '视图',
    color: '颜色',
    enabled: '启用'
  };
  function brief(r) {
    const changes = [];
    if (r.before && r.after && r.moved && L.placed(r.before) && L.placed(r.after))
      changes.push(fmt(r.before) + ' → ' + fmt(r.after));
    else if (L.placed(r.after || r.before)) changes.push(fmt(r.after || r.before));
    if (r.before && r.after)
      for (const k of r.fields.filter((k) => !['x', 'y', 'id'].includes(k))) {
        const label = titles[k] || k;
        const old = r.before[k],
          next = r.after[k];
        const short = (v) => ['string', 'boolean', 'number'].includes(typeof v) && String(v).length <= 24;
        if (k === 'attrs') {
          for (const name of new Set([...Object.keys(old || {}), ...Object.keys(next || {})])) {
            if (old?.[name] !== next?.[name])
              changes.push(name + ' ' + (old?.[name] ?? '继承') + ' → ' + (next?.[name] ?? '继承'));
          }
        } else
          changes.push(
            short(next) && (short(old) || old == null) ? label + ' ' + (old ?? '继承') + ' → ' + next : label
          );
        if (changes.length >= 5) break;
      }
    if (r.issues.length)
      changes.push(
        r.issues
          .map((f) =>
            f.value ? { remote: '采用外部', local: '保留本地', override: '覆盖实例' }[f.value] : '待确认'
          )
          .join('、')
      );
    return changes.join(' · ') || X.labels[r.k];
  }
  function geometry(r, sc, after) {
    const row = after ? r.after : r.before;
    if (!row || !sc) return;
    if (r.k === 'objects') {
      const o = sc.map.get(r.id);
      if (!after || !o || !r.issues.length) return o;
      const hint = { ...o };
      for (const issue of r.issues) {
        const key = JSON.parse(issue.t)[1];
        if (!issue.value && ['x', 'y', 'w', 'h', 'angle'].includes(key) && Number.isFinite(issue.after))
          hint[key] = issue.after;
      }
      return hint;
    }
    if (r.k === 'routes' && sc.floor.id === row.floorId)
      return { line: L.routePath(row), ...L.fromPoints(L.routePath(row)), floorId: row.floorId };
    if (fc(row, sc.floor.id)) return { ...row, kind: 'ellipse', w: 1, h: 1, shape: 'ellipse', angle: 0 };
    if (r.k === 'passages') {
      const p = [row.from, row.to].map((id) => sc.map.get(id));
      if (p.every((o) => o && L.placed(o)))
        return { line: p.map(L.xy), ...L.fromPoints(p.map(L.xy)), floorId: sc.floor.id };
    }
    return sc.map.get(row.event?.objectId || row.event?.areaId || row.doorId || row.objectId || row.areaId);
  }
  function outline(o, c, color, dashed = false, focused = false) {
    if (!o || !L.placed(o)) return '';
    const line = o.line || L.envelope(o);
    const path = L.path(line.map(c.screen), !(o.line || L.open(o)));
    return `<path d="${path}" stroke="${color}" stroke-width="${focused ? 5 : 3}" fill="none" ${dashed ? 'stroke-dasharray="6 4"' : ''}/>`;
  }
  function drawMap(state, ctx, view, entries) {
    const proposal = ctx.result;
    const before = state.levelDesign,
      after = proposal.levelDesign;
    const d = L.byId([...before.floors, ...after.floors]),
      levels = L.byId([...before.levels, ...after.levels]);
    const ids = new Set();
    const obj = L.byId([...before.objects, ...after.objects]);
    for (const row of entries)
      for (const a of [row.before, row.after])
        if (a) {
          const id =
            a.floorId ||
            obj.get(a.event?.objectId || a.doorId || a.objectId || a.event?.areaId || a.areaId)?.floorId;
          if (d.has(id)) ids.add(id);
        }
    if (!ids.size) for (const id of ctx.included.floors) if (d.has(id)) ids.add(id);
    if (!ids.size || view.mode === 'list') return '';
    if (!ids.has(view.floor)) view.floor = [...ids][0];
    const f = d.get(view.floor);
    const scene = (s) => (s.levelDesign.floors.some((q) => q.id === f.id) ? L.scene(s, f.levelId, f.id) : null);
    const a = scene(state),
      b = scene(proposal);
    const pairs = entries
      .filter((r) => !ctx.review.rejected.has(r.key))
      .map((r) => ({ r, p: geometry(r, a, false), q: geometry(r, b, true) }));
    const visible = (o) => fc(o, f.id);
    const selected = pairs.find((x) => view.focus === x.r.key);
    const points = pairs.flatMap((x) => [x.p, x.q]).filter(visible);
    const w = view.mode === 'side' ? 470 : 900,
      h = view.mode === 'side' ? 300 : 345;
    const content = selected ? [selected.p, selected.q].filter(visible) : points;
    const pose = content.length
      ? L.fit(content, w, h, selected ? 86 : 49, Math.max(levels.get(f.levelId)?.grid || 1, selected ? 2 : 1))
      : L.fit([...(a?.visible || []), ...(b?.visible || [])], w, h, 18);
    const draw = (sc, side) => {
      if (!sc) return '<div class="ld-no-plane">此版本没有该空间层</div>';
      const trial = new Map(
        pairs
          .filter(({ r, q }) => r.k === 'objects' && visible(q) && r.issues.some((i) => !i.value))
          .map(({ r, q }) => [r.id, q])
      );
      const frame =
        side === 'before' || !trial.size ? sc : { ...sc, visible: sc.visible.map((o) => trial.get(o.id) || o) };
      return L.boardSVG(frame, {
        w,
        h,
        pose,
        extra: (_, c) => {
          const marks = [];
          for (const { r, p, q } of pairs) {
            const color = colors[r.kind],
              focus = r.key === view.focus;
            if (visible(p) && side !== 'after' && (!q || r.moved || side === 'before' || r.kind === 'conflict'))
              marks.push(outline(p, c, color, !q || side === 'overlay', focus));
            if (visible(q) && side !== 'before')
              marks.push(
                outline(q, c, r.attrs && r.moved && r.kind !== 'conflict' ? colors.edit : color, false, focus)
              );
            if (
              side === 'overlay' &&
              visible(q) &&
              visible(p) &&
              (r.moved || r.kind === 'conflict') &&
              L.dist(L.xy(p), L.xy(q)) > 0.00001
            ) {
              const u = c.screen(L.xy(p)),
                v = c.screen(L.xy(q)),
                angle = L.heading(u, v);
              marks.push(
                `<path stroke="${colors.move}" fill="none" stroke-width="3" d="M${u}L${v}"/><path fill="${colors.move}" transform="translate(${v})rotate(${angle})" d="M0 0L-11 -5L-8 0L-11 5Z"/>`
              );
            }
          }
          return marks.join('');
        }
      });
    };
    const floorPicker =
      ids.size > 1
        ? select(
            'reviewFloor',
            '对照空间层',
            [...ids].map((id) => [id, levels.get(d.get(id).levelId)?.name + ' / ' + d.get(id).name]),
            view.floor
          )
        : '<strong>' + esc(levels.get(f.levelId).name + ' / ' + f.name) + '</strong>';
    const frame = (name, sc, side) => '<div><small>' + name + '</small>' + draw(sc, side) + '</div>';
    return (
      '<div class="io-row">' +
      floorPicker +
      (selected ? button('allMap', '看全部') : '') +
      '</div>' +
      (view.mode === 'side'
        ? '<div class="ld-side-map">' +
          frame('本地', a, 'before') +
          frame(
            pairs.some(({ r }) => r.issues.some((v) => !v.value)) ? '外部提议 · 有冲突' : '导入后',
            b,
            'after'
          ) +
          '</div>'
        : draw(b || a, 'overlay')) +
      '<div class="ld-diff-legend">' +
      Object.keys(labels)
        .map((k) => '<span style="--key:' + colors[k] + '" data-kind="' + k + '">' + labels[k] + '</span>')
        .join('') +
      '</div>'
    );
  }
  function panels(s, c, state, view) {
    const review = c.review;
    if (!review?.rows.length) return '';
    const { rows, rejected, automatic } = review;
    const areas = L.byId([...state.levelDesign.objects, ...review.proposal.levelDesign.objects]);
    const names = new Set(rows.flatMap((a) => a.areas));

    const type = (r) => (r.k === 'objects' ? L.kinds[(r.after || r.before).kind] : X.labels[r.k]);
    const group = (r) => (r.k === 'objects' ? 'objects/' + (r.after || r.before).kind : r.k);
    const selectors = new Map(rows.map((a) => [group(a), type(a)]));
    view.mode ??= state.levelDesign.levels.length ? 'overlay' : 'list';
    view.filtered = rows.filter(
      (r) =>
        (!view.kind || view.kind === group(r)) &&
        (!view.area || r.areas.includes(view.area)) &&
        (!view.change || view.change === r.kind)
    );
    const picked = view.filtered;
    const filters = [
      names.size
        ? select(
            'reviewArea',
            '按区域',
            [['', '全部区域'], ...[...names].map((id) => [id, areas.get(id)?.name || id])],
            view.area || ''
          )
        : '',
      select('reviewKind', '按类型', [['', '全部类型'], ...selectors.entries()], view.kind || ''),
      select('reviewChange', '按变更', [['', '全部变更'], ...Object.entries(labels)], view.change || '')
    ];
    const n = rows.filter((r) => r.selectable && !rejected.has(r.key)).length;
    const describe = rows.filter((r) => r.selectable).length;
    const limit = 80;
    view.page = Math.max(0, Math.min(view.page || 0, Math.ceil(picked.length / limit) - 1));
    const list = picked
      .slice(view.page * limit, (view.page + 1) * limit)
      .map((r, i) => {
        const yes = !rejected.has(r.key);

        const caption = esc(labels[r.kind] + ' · ' + r.name);
        const mark = r.selectable ? (automatic.has(r.key) ? '随依赖跳过' : yes ? '接受' : '拒绝') : '随关联项';
        const key = view.page * limit + i;
        return `<div class="ld-diff-entry ${yes ? '' : 'ld-excluded'}" data-kind="${r.kind}" style="--key:${colors[r.kind]}">
        <label><input type="checkbox" name="includeEntry" data-entry="${key}" ${yes ? 'checked' : ''} ${!r.selectable || automatic.has(r.key) ? 'disabled' : ''}><span>${mark}</span></label>
        <button type="button" data-zoom-entry="${key}" ${r.key === view.focus ? 'aria-pressed="true"' : ''}><strong>${caption}</strong><small>${esc(brief(r))}</small></button></div>`;
      })
      .join('');
    const pages =
      picked.length > limit
        ? '<div class="io-row">' +
          button('priorPage', '上一页') +
          '第 ' +
          (view.page + 1) +
          ' / ' +
          Math.ceil(picked.length / limit) +
          ' 页' +
          button('nextPage', '下一页') +
          '</div>'
        : '';
    const views = modes
      .map(
        ([key, title]) =>
          '<button type="button" class="text-btn" data-review-view="' +
          key +
          '" aria-pressed="' +
          (view.mode === key) +
          '">' +
          title +
          '</button>'
      )
      .join('');
    return (
      '<div class="ld-review io-list"><div class="io-row"><strong>拟应用 ' +
      n +
      ' / ' +
      describe +
      ' 项</strong>' +
      views +
      '</div>' +
      drawMap(state, c, view, picked) +
      '<div class="io-grid">' +
      filters.join('') +
      '</div>' +
      '<div class="io-row">筛选出 ' +
      picked.length +
      ' 项 ' +
      button('includeAll', '接受筛选项') +
      button('omitAll', '拒绝筛选项') +
      '</div>' +
      '<div class="ld-diff-rows">' +
      (list || '<p>没有符合条件的变更。</p>') +
      '</div>' +
      pages +
      '</div>'
    );
  }
  function reviewActions(s, c, opt, view, render) {
    const { body } = s;
    const decide = (rows, yes) => {
      const rejected = new Set(opt.reject);
      for (const a of rows) if (a?.selectable) yes ? rejected.delete(a.key) : rejected.add(a.key);
      opt.reject = [...rejected];
      render();
    };
    body.onclick = (event) => {
      const b = event.target.closest('button');
      if (!b) return;
      if (b.dataset.reviewView) {
        view.mode = b.dataset.reviewView;
        return render();
      }
      if (b.dataset.zoomEntry) {
        const r = view.filtered[+b.dataset.zoomEntry];
        view.focus = r.key;
        view.floor = r.after?.floorId || r.before?.floorId;
        if (view.mode === 'list') view.mode = 'overlay';
        render();
        return;
      }
      switch (b.dataset.io) {
        case 'allMap':
          view.focus = null;
          break;
        case 'omitAll':
        case 'includeAll':
          return decide(view.filtered, b.dataset.io === 'includeAll');
        case 'priorPage':
          view.page--;
          break;
        case 'nextPage':
          view.page++;
          break;
        default:
          return;
      }
      render();
    };
    return (el) => {
      if (el.name === 'includeEntry') {
        decide([view.filtered[+el.dataset.entry]], el.checked);
        return true;
      }
      const k = { reviewKind: 'kind', reviewArea: 'area', reviewFloor: 'floor', reviewChange: 'change' }[
        el.name
      ];
      if (!k) return false;
      view[k] = el.value;
      view.focus = null;
      view.page = 0;
      render();
      return true;
    };
  }
  function placementReport(rows) {
    return (
      '<div class="io-row ld-candidates"><strong>候选布局</strong>' +
      rows
        .map(
          (a) =>
            '<p>' +
            esc(
              a.name +
                ' · ' +
                L.placementModes[a.mode] +
                ' · 种子 ' +
                a.seed +
                ' · 放下 ' +
                a.placed +
                ' / ' +
                a.requested
            ) +
            (a.placed < a.requested
              ? '。' + (a.requested - a.placed) + ' 个待布置，' + esc(a.reasons.join('、') || '没有合适位置')
              : '') +
            '</p>'
        )
        .join('') +
      '</div>'
    );
  }
  Object.assign(L, { reviewUI: { panels, reviewActions, placementReport } });
})();
