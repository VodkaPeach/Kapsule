'use strict';
(() => {
  const { ui, esc, button, select, choice, options, update, platforms } = K;
  const states = ['未指定', '必须映射', '可选映射', '无需映射', '间接触发'];
  const ports = Object.keys(platforms);
  const requirement = (c, id) =>
    c.scheme.requirements?.[id] || { status: states[0], scenes: [], excluded: [] };
  function applicable(c, id, p) {
    const r = requirement(c, id);
    return !r.excluded.includes(p) && (!r.scenes.length || r.scenes.includes(c.scene));
  }
  function missing(c, id, p) {
    const r = requirement(c, id);
    if (r.status !== '必须映射' || !applicable(c, id, p)) return false;
    const contains = (rows) => rows.some((row) => row.platform === p && row.targets.includes(id));
    if (r.scenes.length) return !contains(c.rows);
    return !['', ...c.scheme.scenes.map((s) => s.id)].some((scene) => contains(K.resolve({ ...c, scene })));
  }
  function cell(c, id, p) {
    const rows = c.rows.filter((r) => r.platform === p && r.targets.includes(id));
    const gap = missing(c, id, p);
    return {
      rows,
      gap,
      status: !applicable(c, id, p) ? '不适用' : gap ? '缺失' : rows.length ? '已映射' : '未配'
    };
  }
  function configure(id) {
    const c = K.ctx,
      r = requirement(c, id);
    const list = (name, choices, selected) =>
      choices
        .map(
          ([k, t]) =>
            `<label><input type="checkbox" name="${name}" value="${esc(k)}" ${selected.includes(k) ? 'checked' : ''}> ${esc(t)}</label>`
        )
        .join('');
    K.form(
      c.title(id) + ' · 映射要求',
      choice('status', '设计意图', states, r.status) +
        '<strong>限定场景 · 未选时检查整个方案</strong>' +
        list('scenes', [['', '通用'], ...c.scheme.scenes.map((s) => [s.id, s.name])], r.scenes) +
        '<strong>不适用的平台</strong>' +
        list('excluded', Object.entries(platforms), r.excluded),
      (v, _, data) => {
        update(() => {
          (c.scheme.requirements ??= {})[id] = {
            ...r,
            status: v.status,
            scenes: data.getAll('scenes'),
            excluded: data.getAll('excluded')
          };
        });
      }
    );
  }
  function ordered(c) {
    const order = c.scheme.order || [];
    return c.items
      .slice()
      .sort((a, b) => (order.indexOf(a.id) + 1 || Infinity) - (order.indexOf(b.id) + 1 || Infinity));
  }
  function reorder(id, dir) {
    const order = ordered(K.ctx).map((n) => n.id),
      i = order.indexOf(id);
    if (!order[i + dir]) return;
    [order[i], order[i + dir]] = [order[i + dir], order[i]];
    update((c) => {
      c.scheme.order = order;
    });
  }
  function editCell(value) {
    const [id, platform] = JSON.parse(value);
    const c = K.ctx,
      existing = cell(c, id, platform).rows;
    const slots = K.inputs(c, platform);
    if (!slots.length) {
      K.show(platform, id);
      K.toast('请先添加触屏控件或将胶囊拖入屏幕');
      return;
    }
    K.form(
      c.title(id) + ' · ' + platforms[platform],
      choice(
        'slot',
        '新增映射',
        slots.map((k) => [k, K.label(c, platform, k)])
      ) +
        (existing.length
          ? choice(
              'existing',
              '已有映射',
              existing.map((r) => [r.id, K.position(c, r) + ' · ' + K.summary(c, r)])
            )
          : ''),
      (d, mode) => {
        if (mode === 'edit') K.actions.edit(d.existing);
        else if (mode === 'view') K.show(platform, id, existing[0]?.keys[0] || '');
        else K.bind(platform, d.slot, id);
      },
      [['add', '添加'], ...(existing.length ? [['edit', '编辑已有']] : []), ['view', '查看设备']]
    );
  }
  function matrix(c) {
    const shown = ui.port ? [ui.port] : ports;
    const body = ordered(c)
      .filter((it) => {
        if (ui.group && it.groupId !== ui.group) return false;
        if (ui.filterStatus && requirement(c, it.id).status !== ui.filterStatus) return false;
        if (ui.onlyGap && !shown.some((p) => missing(c, it.id, p))) return false;
        if (ui.onlyConflict && !K.conflict?.(c, it.id)) return false;
        return true;
      })
      .map((it) => {
        const id = it.id,
          r = requirement(c, id);
        return (
          `<tr data-item="${esc(id)}" class="${id === ui.selected ? 'chosen' : ''}">
        <td><div class="matrix-name">${button('highlight', c.title(id), id)}
        <span class="reorder">${button('up', '↑', id)}${button('down', '↓', id)}</span></div>
        ${button('require', r.status, id)} ${K.extraRow?.(c, it) || ''}</td>` +
          shown
            .map((p) => {
              const { rows, status, gap } = cell(c, id, p);
              const info = rows
                .map(
                  (r) =>
                    '<span class="input-name">' +
                    esc(K.position(c, r)) +
                    '</span> ' +
                    '<span class="input-source">' +
                    esc(r.source) +
                    '</span>' +
                    (r.targets.length === 2 ? '<small>' + esc(K.describe(c, r)) + '</small>' : '') +
                    (ui.expanded
                      ? '<small>' + esc(K.summary(c, r) + ' · 优先级 ' + r.priority) + '</small>'
                      : '')
                )
                .join('<br>');
              return `<td class="${gap ? 'save-error' : ''} ${K.diffClass?.(c, id, p) || ''}">
            <button data-do="cell" data-value="${esc(JSON.stringify([id, p]))}" data-platform="${p}">
            ${status === '不适用' ? status : info || status}${K.diffText?.(c, id, p) || ''}</button></td>`;
            })
            .join('') +
          '</tr>'
        );
      })
      .join('');
    return (
      '<div class="matrix-tools"><strong>操作矩阵</strong>' +
      select(
        'group',
        [['', '全部分组'], ...c.state.groups.filter((g) => g.fixedRole).map((g) => [g.id, g.name])],
        ui.group,
        ''
      ) +
      select('port', [['', '三端'], ...Object.entries(platforms)], ui.port, '') +
      select('filterStatus', [['', '全部要求'], ...states], ui.filterStatus, '') +
      button('toggleMatrix', ui.onlyGap ? '显示全部' : '只看缺失', 'onlyGap') +
      button('toggleMatrix', ui.expanded ? '收起条件' : '展开条件', 'expanded') +
      (K.matrixTools?.(c) || '') +
      '</div><table><thead><tr><th>胶囊与要求</th>' +
      shown.map((p) => '<th>' + platforms[p] + '</th>').join('') +
      '</tr></thead><tbody>' +
      body +
      '</tbody></table>' +
      (body
        ? ''
        : '<p class="section-note">' +
          (c.items.length ? '没有符合当前筛选条件的胶囊。' : '新建动作或道具后，在这里为它分配三端输入。') +
          '</p>')
    );
  }
  Object.assign(K.actions, {
    toggleMatrix(k) {
      ui[k] = !ui[k];
      K.redraw();
    },
    require: configure,
    cell: editCell,
    highlight: (id) => K.show('overview', id),
    up: (id) => reorder(id, -1),
    down: (id) => reorder(id, 1)
  });
  for (const k of ['group', 'port', 'filterStatus'])
    K.changes[k] = (value) => {
      ui[k] = value;
      K.redraw();
    };
  K.panels.push((c) => {
    const box = K.$('#matrix');
    box.hidden = ui.view !== 'overview';
    const top = box.scrollTop;
    box.innerHTML = box.hidden ? '' : matrix(c);
    box.scrollTop = top;
    for (const control of box.querySelectorAll('.reorder button')) {
      control.setAttribute(
        'aria-label',
        (control.dataset.do === 'up' ? '上移' : '下移') + c.title(control.dataset.value)
      );
    }
    if (ui.selected) {
      K.$('#resource-detail').insertAdjacentHTML(
        'beforeend',
        '<section>' +
          button('require', '映射要求 · ' + requirement(c, ui.selected).status, ui.selected) +
          ports.map((p) => '<p>' + platforms[p] + '　' + cell(c, ui.selected, p).status + '</p>').join('') +
          '</section>'
      );
    }
    for (const el of K.$('#resource-list').querySelectorAll('[data-capsule]')) {
      const labels = [];
      const indicators = ports
        .map((p) => {
          const { status } = cell(c, el.dataset.capsule, p);
          const label = platforms[p] + ' ' + status;
          labels.push(label);
          return '<span role="img" aria-label="' + label + '" data-status="' + status + '"></span>';
        })
        .join('');
      el.insertAdjacentHTML('beforeend', '<span class="platforms">' + indicators + '</span>');
      el.title = labels.join(' · ');
    }
  });
  Object.assign(K, { ports, states, requirement, applicable, missing, cell, ordered });
})();
