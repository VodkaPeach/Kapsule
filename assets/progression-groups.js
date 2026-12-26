'use strict';
(() => {
  const P = window.PG;
  const { btn, ib, note, input, select, esc, check, row, heading, form } = P.ui;
  function moveRules(rows, ids, parentId = '') {
    const byId = P.byId(rows);
    const moving = new Set(ids);
    if (!ids.length) return '请先选择条件';
    let target = byId.get(parentId);
    if (parentId && target?.kind !== 'group') return '请拖到条件组或最外层';
    let depth = 0;
    while (target) {
      if (moving.has(target.id)) return '不能将条件组放进自己或自己的子组';
      target = byId.get(target.parentId);
      if (++depth > 64) return '条件组嵌套过深';
    }
    for (const id of ids) {
      const r = byId.get(id);
      if (!r) return '条件已改变，请重新选择';
      if (r.pathId !== (byId.get(parentId)?.pathId || byId.get(ids[0]).pathId))
        return '请选择同一条途径的条件';
    }
    // Moving a group takes its descendants along even if both boxes are marked.
    for (const id of ids) {
      const r = byId.get(id);
      let parent = r.parentId;
      while (parent && !moving.has(parent)) parent = byId.get(parent)?.parentId;
      if (!parent) r.parentId = parentId;
    }
    return '';
  }
  function wrapRules(rows, ids, operator, count) {
    const selected = rows.filter((c) => ids.includes(c.id));
    if (!selected.length) return '请勾选要编组的条件';
    const { parentId = '', pathId } = selected[0];
    if (selected.some((c) => (c.parentId || '') !== parentId || c.pathId !== pathId))
      return '只可将同一层的条件编成一组';
    if (operator === 'atLeast' && (!Number.isInteger(count) || count < 1 || count > selected.length))
      return '至少满足的数量须在 1 至所选项数之间';
    const group = P.create('growthConditions', {
      ...(selected[0].at ? { at: selected[0].at } : {}),
      parentId,
      pathId,
      kind: 'group',
      operator,
      amount: operator === 'atLeast' ? count : 1
    });
    rows.push(group);
    for (const child of selected) child.parentId = group.id;
    return '';
  }
  Object.assign(P, { moveRules, wrapRules });
  P.modules.push((e) => {
    const { ui, actions } = e;
    function groups(pathId) {
      const path = e.a.growthPaths.get(pathId);
      if (!path || (e.canEditTier && !e.canEditTier('conditions', pathId))) return;
      const originals = e.a.conditions(pathId);
      let rows = structuredClone(originals);
      const selected = new Set([...(ui.edges || [])].filter((id) => rows.some((c) => c.id === id)));
      const f = form(
        '编排条件组 · ' + path.name,
        note('勾选同层条件建立一组。拖动可调整嵌套，也能勾选后移入目标组。最外层默认全部满足。') +
          '<div class="pg-nest"></div><div class="pg-move"></div><div class="pg-summary" role="status"></div>',
        () => {
          if (
            rows.some(
              (g) =>
                g.kind === 'group' &&
                (!rows.some((r) => r.parentId === g.id) ||
                  (g.operator === 'atLeast' &&
                    (!Number.isSafeInteger(g.amount) ||
                      g.amount < 1 ||
                      g.amount > rows.filter((r) => r.parentId === g.id).length)))
            )
          )
            return '请调整条件组数量，或拆开没有子条件的组';
          const draft = {
            ...e.d,
            growthConditions: e.d.growthConditions.filter((c) => !originals.includes(c)).concat(rows)
          };
          try {
            P.validate({ ...e.s, progression: draft });
          } catch (err) {
            return err.message;
          }
          ui.edges = new Set();
          e.edit((d) => {
            d.growthConditions = draft.growthConditions;
          });
        },
        '应用条件组'
      );
      f.closest('dialog').classList.add('pg-group-dialog');
      const nest = f.querySelector('.pg-nest'),
        move = f.querySelector('.pg-move'),
        message = f.querySelector('[role=alert]');
      let targetId = '',
        op = 'any',
        count = 2,
        dragId = '';
      const preview = () => {
        const a = P.index({ ...e.s, progression: { ...e.d, growthConditions: rows } });
        f.querySelector('.pg-summary').innerHTML = heading('判断预览') + note(P.summary(a, pathId));
      };
      const draw = () => {
        const render = (r) => {
          const nested = r.kind === 'group';
          const attrs = 'draggable="true" data-drag="' + esc(r.id) + '"';
          const label = check('picked', nested ? '条件组' : e.conditionText(r), selected.has(r.id), r.id);
          if (!nested) return '<div class="pg-leaf" ' + attrs + '>' + label + '</div>';
          const kids = rows.filter((x) => x.parentId === r.id);
          return `<div class="pg-nest-group" data-parent="${esc(r.id)}" ${attrs}>
          <div class="pg-row pg-wrap">${label}
           <select aria-label="判断方式" data-op="${esc(r.id)}">${P.ui.options(Object.entries(P.operators), r.operator)}</select>
           ${r.operator === 'atLeast' ? input('threshold', '下限', r.amount, 'number', r.id, 'required min="1" step="1" max="' + kids.length + '"') : ''}
           ${btn('unwrap', '拆开', '', r.id, 'pg-flat')}</div>
           ${r.operator === 'not' ? note('其中全部成立时不满足。') : ''}${kids.map(render).join('') || note('拖入条件，或拆开空组。')}</div>`;
        };
        nest.innerHTML =
          '<div data-parent="">' +
          rows
            .filter((r) => !r.parentId)
            .map(render)
            .join('') +
          '</div>';
        const choices = rows
          .filter((r) => r.kind === 'group')
          .map((r, i) => [
            r.id,
            i +
              1 +
              ' · ' +
              P.operators[r.operator] +
              ' · ' +
              rows
                .filter((x) => x.parentId === r.id)
                .map(e.conditionText)
                .join('、')
                .slice(0, 24)
          ]);
        move.innerHTML =
          row(
            select('op', '建立新组', Object.entries(P.operators), op),
            op === 'atLeast' ? input('need', '至少满足', count, 'number', '', 'min=1 step=1') : '',
            btn('wrap', '编组', 'layers')
          ) +
          (choices.length
            ? row(select('moveTo', '目标位置', [['', '最外层'], ...choices], targetId), btn('move', '移入'))
            : '');
        preview();
      };
      const finish = (err) => {
        message.textContent = err;
        if (!err) {
          selected.clear();
          targetId = '';
          draw();
        }
      };
      P.ui.bind(
        f,
        {
          wrap: () => finish(wrapRules(rows, [...selected], op, count)),
          move: () => finish(moveRules(rows, [...selected], targetId)),
          unwrap: (id) => {
            const g = rows.find((c) => c.id === id);
            for (const c of rows) if (c.parentId === id) c.parentId = g.parentId || '';
            rows = rows.filter((c) => c.id !== id);
            finish('');
          }
        },
        {
          picked: (yes, id, el) => (yes ? selected.add(el.value) : selected.delete(el.value)),
          moveTo: (value) => (targetId = value),
          op: (value) => {
            op = value;
            draw();
          },
          need: (v) => (count = v),
          threshold: (value, key) => {
            rows.find((x) => x.id === key).amount = value;
            preview();
          }
        }
      );
      nest.onchange = (ev) => {
        const key = ev.target.dataset.op;
        if (!key) return;
        const r = rows.find((x) => x.id === key);
        r.operator = ev.target.value;
        r.amount = 1;
        draw();
      };
      nest.ondragstart = (ev) => {
        dragId = ev.target.closest('[data-drag]')?.dataset.drag;
        if (dragId) ev.dataTransfer.setData('text/plain', dragId);
      };
      nest.ondragover = (ev) => {
        if (dragId) ev.preventDefault();
      };
      nest.ondrop = (ev) => {
        ev.preventDefault();
        if (dragId)
          finish(moveRules(rows, [dragId], ev.target.closest('[data-parent]')?.dataset.parent || ''));
        dragId = '';
      };
      nest.ondragend = () => (dragId = '');
      draw();
    }
    function edgeSelection(link) {
      if (ui.edgePath !== link.path.id) {
        ui.edges = new Set();
        ui.edgePath = link.path.id;
      }
      if (ui.edges.has(link.c.id)) ui.edges.delete(link.c.id);
      else ui.edges.add(link.c.id);
      ui.pathId = link.path.id;
      e.focus([link.to.id]);
      e.hint(ui.edges.size ? '已选 ' + ui.edges.size + ' 条连线，点「编排条件组」或按 G。' : '');
    }
    actions.groups = (id) => {
      e.hint();
      groups(id);
    };
    e.selectEdge = edgeSelection;
    e.highlightEdge = (link) => !!ui.edges?.has(link.c.id);
    e.edgeLabel = ({ c, path }) => {
      const parent = e.a.growthConditions.get(c.parentId);
      const type = parent
        ? P.groupLabel(parent, e.a.children(parent.id).length)
        : e.a.roots(path.id).length > 1
          ? '全部'
          : '';
      return [type, c.amount > 1 ? P.comparisons[P.comparator(c)] + c.amount + '级' : '']
        .filter(Boolean)
        .join(' ');
    };
    e.hotkeys.push((ev, k, mod) => {
      if (k === 'escape') {
        ui.edges = new Set();
        return false;
      }
      if (k !== 'g' || mod || !ui.edges?.size || !e.a.growthPaths.has(ui.edgePath)) return false;
      actions.groups(ui.edgePath);
      return true;
    });
  });
})();
