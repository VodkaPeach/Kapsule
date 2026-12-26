'use strict';
(() => {
  const P = window.PG;
  const { esc, btn, ib, heading, check, input, row, memo, note, select, pairs, form, dialog, bind, drop } =
    P.ui;
  P.modules.push((e) => {
    const { ui, actions, fields } = e;
    const groupTitle = (c) => P.groupLabel(c, e.a.children(c.id).length);
    function ruleFields(k, kind, original) {
      const r = original?.kind === kind ? original : { kind };
      let html = '';
      if (k === 'growthConditions') {
        if (P.keys[kind])
          html += input(
            'factKey',
            kind === 'manual' ? '判断内容' : P.keys[kind] + '名称',
            r.key || '',
            'text',
            '',
            'required'
          );
        if (kind === 'manual')
          return html + note('需要人工判断。其他条件已能确定结论时，走查会略过这个问题。');
        const bool = P.booleans.includes(kind);
        const opts = Object.entries(P.comparisons).filter(
          ([op]) => (!bool && kind !== 'enum') || ['eq', 'ne'].includes(op)
        );
        html += select('compare', '比较方式', opts, P.comparator(r));
        if (bool)
          html += select(
            'factValue',
            '要求',
            [
              ['true', '是'],
              ['false', '否']
            ],
            String(r.value ?? true)
          );
        if (kind === 'enum') html += input('factValue', '枚举值', r.value ?? '', 'text', '', 'required');
        if (P.quantities.includes(kind))
          html += input('factValue', '比较值', r.value ?? 1, 'number', '', 'required step="any"');
        if (!bool && kind !== 'enum')
          html += input('high', '区间上限', r.high ?? '', 'number', '', 'step="any"');
      }
      if (k === 'growthEffects') {
        if (kind === 'stat' || kind === 'state') {
          const stat = kind === 'stat';
          html += input('factKey', stat ? '属性名称' : '状态名称', r.key || '', 'text', '', 'required');
          if (!stat)
            html += select(
              'stateType',
              '值类型',
              [
                ['string', '文字'],
                ['boolean', '布尔'],
                ['number', '数值']
              ],
              typeof r.value
            );
          html += input(
            'factValue',
            stat ? '属性数值' : '设为',
            r.value ?? (stat ? 1 : ''),
            stat ? 'number' : 'text',
            '',
            'required step="any"'
          );
          if (!stat) html += note('布尔值可填 true、false、是或否。');
        }
        html += select(
          'duration',
          '生效时间',
          [
            ['once', '取得时发放'],
            ['while', '持有且生效时持续提供']
          ],
          r.duration || (kind === 'stat' ? 'while' : 'once')
        );
      }
      return html;
    }
    function mountRule(f) {
      const c = f.elements.compare,
        h = f.elements.high;
      if (!c || !h) return;
      c.onchange = () => {
        h.required = c.value === 'between';
        h.disabled = !h.required;
        h.closest('label').hidden = h.disabled;
      };
      c.onchange();
    }
    function readRule(k, props, v, data, original) {
      if (v.factKey !== undefined) {
        props.key = v.factKey.trim();
        if (!P.valid(props.key)) return '请填写名称或判断内容';
      }
      if (v.duration) props.duration = v.duration;
      const kind = props.kind;
      if (v.factValue !== undefined) {
        const value = v.factValue.trim();
        if (!value) return '请填写具体值';
        if (P.booleans.includes(kind) || v.stateType === 'boolean') {
          if (!['true', 'false', '是', '否'].includes(value)) return '请输入 true、false、是或否';
          props.value = ['true', '是'].includes(value);
        } else if (P.quantities.includes(kind) || kind === 'stat' || v.stateType === 'number') {
          props.value = Number(value);
          if (!Number.isFinite(props.value)) return '请填写有效数字';
        } else props.value = value;
      }
      if (v.compare) props.compare = v.compare;
      if (v.compare === 'between') {
        props.high = Number(v.high);
        if (!Number.isFinite(props.high) || props.high < P.expected(props)) return '上限应大于或等于下限';
      } else if (original?.high !== undefined) props.high = null;
      if (v.dest && original?.pathId !== v.dest) props.parentId = '';
    }
    function extraEffectText(r) {
      const name = r.pending ? '待解析 · ' + r.pending.name : e.a.caption('growthItems', r.targetId);
      const prefix = r.duration === 'while' ? '持续 · ' : '';
      if (r.kind === 'stat') return prefix + r.key + ' ' + (r.value >= 0 ? '+' : '') + r.value;
      if (r.kind === 'state') return prefix + r.key + ' → ' + r.value;
      if (r.kind === 'raise') return prefix + name + ' +' + r.amount + ' 级';
      if (prefix)
        return (
          prefix +
          P.effects[r.kind] +
          ' · ' +
          e.targetTitle('growthEffects', r) +
          (['resource', 'grant'].includes(r.kind) ? ' × ' + r.amount : '')
        );
    }
    function pathPanel(n, p) {
      const paths = e.a.paths(n.id);
      const title = paths.length === 1 ? '取得途径' : paths.length + ' 条取得途径 · 任一即可';
      return (
        '<section class="pg-section">' +
        heading(
          title,
          ib('editPath', '编辑途径', 'sliders', p.id) +
            ib('newPath', '添加取得途径', 'add') +
            (paths.length > 1 ? ib('deletePath', '移除此途径', 'remove', p.id) : '')
        ) +
        row(
          select('path', '当前途径', pairs(paths), p.id),
          select('mode', '取得方式', Object.entries(P.modes), p.mode, p.id)
        ) +
        (p.notes ? note(p.notes) : '') +
        (p.mode === 'auto' && e.a.costs(p.id).length
          ? note('有支付成本，走查时需主动确认。', 'pg-warning')
          : '') +
        row(
          btn(
            'upstream',
            '追溯前置',
            'link',
            n.id,
            'pg-flat',
            '追溯所选途径',
            'data-path="' + esc(p.id) + '"'
          ),
          btn('tryPath', '试判条件', 'check', p.id, 'pg-flat')
        ) +
        '</section>'
      );
    }
    function pathForm(id, active = false) {
      const p = e.a.growthPaths.get(id),
        n = e.item;
      if (!active && e.canEditTier && !e.canEditTier('paths', id)) return;
      form(
        p ? '编辑途径' : active ? '设置持续生效条件' : '添加取得途径',
        input(
          'name',
          active ? '条件名称' : '途径名称',
          p?.name || (active ? '持续生效' : ''),
          'text',
          '',
          'required'
        ) +
          (active
            ? note('持续生效条件只控制效果的暂停和恢复，已取得记录始终保留。')
            : select('mode', '取得方式', Object.entries(P.modes), p?.mode || 'manual')) +
          memo('notes', '来源或说明', p?.notes || '', 2),
        (v) => {
          if (!P.valid(v.name)) return '请填写名称';
          e.edit((d) => {
            const r =
              p || P.create('growthPaths', { itemId: n.id, ...(!active && e.a.at ? { at: e.a.at } : {}) });
            Object.assign(r, { name: v.name.trim(), mode: v.mode || 'auto', notes: v.notes.trim() });
            if (active) r.purpose = 'active';
            else ui.pathId = r.id;
            if (!p) d.growthPaths.push(r);
          });
        },
        p ? '保存' : '添加'
      );
    }
    function deletePath(id) {
      const p = e.a.growthPaths.get(id),
        active = p.purpose === 'active';
      if (!active && e.canEditTier && !e.canEditTier('paths', id)) return;
      if (!active && e.a.paths(p.itemId).length < 2) return e.toast('请保留至少一条取得途径');
      const impact = P.walkRemoval(e.a, { growthPaths: new Set([id]) });
      form(
        active ? '移除持续生效条件' : '移除取得途径',
        note(
          '「' +
            e.item.name +
            '」将移除「' +
            p.name +
            '」。' +
            (active ? '持有后持续效果将保持生效。' : '其他取得途径和共同效果保留。')
        ) +
          note(P.summary(e.a, p.id), 'pg-warning') +
          impact.pending
            .map((ref) => note(P.referenceName(e.a, ref) + ' · 移除后待解析', 'pg-warning'))
            .join('') +
          (impact.warning ? note(impact.warning, 'pg-warning') : '') +
          e.a
            .costs(id)
            .map((c) => note(e.targetTitle('growthCosts', c) + ' × ' + c.amount))
            .join(''),
        () => impact.warning || e.edit((d) => P.removeRows(d, { growthPaths: new Set([id]) })),
        '确认移除'
      );
    }
    function conditionList(p) {
      const active = p.purpose === 'active';
      const roots = e.a.roots(p.id);
      const render = (c) =>
        c.kind === 'group'
          ? `<details open class="pg-rule-group"><summary>${esc(groupTitle(c))} · ${e.a.children(c.id).length} 条</summary>
         ${e.a.children(c.id).map(render).join('') || note('尚无子条件，结果待确认。')}
        </details>`
          : e.ruleLine('growthConditions', c);
      const list =
        roots.map(render).join('') || note(active ? '暂无持续限制。' : '无前置。拖入胶囊可要求持有。');
      const tools =
        (roots.length ? ib('groups', '编辑条件组', 'layers', p.id) : '') +
        ib(
          active ? 'addActive' : 'rule',
          active ? '添加持续生效条件' : '添加前置条件',
          'add',
          active ? p.id : 'condition'
        ) +
        (active ? ib('deletePath', '移除持续生效限制', 'remove', p.id) : '');
      return drop(
        active ? 'active' : 'condition',
        active ? '持续生效条件' : roots.length > 1 ? '前置条件 · 全部' : '前置条件',
        list +
          (active ? btn('tryPath', '试判生效条件', 'check', p.id, 'pg-flat') : '') +
          (roots.length > 1 || roots.some((c) => c.kind === 'group')
            ? btn('groups', '编排条件组', 'layers', p.id, 'pg-wide')
            : ''),
        tools
      );
    }
    function activationPanel(n) {
      const active = e.a.activePath(n.id);
      return active
        ? conditionList(active)
        : btn('newActive', '设置持续生效条件', 'add', '', 'pg-flat pg-wide');
    }
    function upstream(id, b) {
      const a = e.a,
        focus = b?.dataset.path || '',
        key = a.growthItems.get(id);
      if (!key) return;
      const seen = new Set();
      function visit(n, depth) {
        const repeat = seen.has(n.id);
        const go = btn(
          'go',
          a.caption('growthGraphs', n.graphId) + ' / ' + n.name + (e.progressText?.(n) || ''),
          'focus',
          n.id,
          'pg-flat'
        );
        if (repeat || depth > 18 || seen.size >= 400)
          return go + note(repeat ? '上文已列出此项。' : '请跳转到来源继续查看。');
        seen.add(n.id);
        return (
          '<div class="pg-branch">' +
          go +
          a
            .paths(n.id)
            .filter((p) => !focus || depth || p.id === focus)
            .map((p) => {
              const bill = a.costs(p.id).map((r) => e.costText(r, p.itemId));
              const children = a
                .conditions(p.id)
                .filter((r) => r.kind === 'item' && r.targetId)
                .map((r) => a.growthItems.get(r.targetId));
              return (
                '<details open><summary>' +
                esc(p.name + ' · ' + P.modes[p.mode]) +
                '</summary>' +
                note(P.summary(a, p.id)) +
                (bill.length ? note('成本 ' + bill.join('、')) : '') +
                children.map((c) => visit(c, depth + 1)).join('') +
                '</details>'
              );
            })
            .join('') +
          '</div>'
        );
      }
      const d = dialog('追溯前置 · ' + key.name, visit(key, 0), 'pg-route');
      bind(d, {
        go: (k) => {
          d.close();
          e.jump(k);
        }
      });
    }
    function tryPath(id) {
      const p = e.a.growthPaths.get(id),
        a = P.atLevel(e.a, p.itemId, e.a.at || 1);
      try {
        a.costs(id);
      } catch (err) {
        return e.toast(err.message);
      }
      const leaves = a.conditions(id).filter((c) => c.kind !== 'group');
      const costs = a.costs(id),
        facts = {
          levels: {},
          ranks: {},
          balances: {},
          holdings: {},
          manual: {},
          attributes: {},
          variables: {},
          quests: {},
          explorations: {},
          counters: {}
        };
      const rows = new Map();
      function field(c) {
        const category =
          {
            item: 'levels',
            rank: 'ranks',
            holding: 'holdings',
            balance: 'balances',
            quest: 'quests',
            exploration: 'explorations',
            counter: 'counters',
            attribute: 'attributes',
            manual: 'manual'
          }[c.kind] || 'variables';
        const scalar = ['experience', 'playerLevel'].includes(c.kind);
        const key = scalar ? c.kind : c.targetId || c.capsuleId || c.key;
        const token = JSON.stringify([category, key]);
        if (c.pending || rows.has(token)) return '';
        const name = 'r' + rows.size;
        rows.set(token, { c, name, category, key, scalar });
        const label = c.targetId
          ? c.kind === 'rank'
            ? a.caption('growthTracks', c.targetId)
            : a.caption('growthItems', c.targetId) + '等级'
          : c.capsuleId
            ? a.caption('items', c.capsuleId) + ' · ' + P.conditions[c.kind]
            : c.key || P.conditions[c.kind];
        if (P.booleans.includes(c.kind))
          return select(
            name,
            label,
            [
              ['', '待确认'],
              ['yes', '是'],
              ['no', '否']
            ],
            ''
          );
        return input(
          name,
          label,
          '',
          c.kind === 'enum' ? 'text' : 'number',
          '',
          'placeholder="未给定" step="any"'
        );
      }
      const html =
        note('临时输入只用于本次判断。未取得的成长项和未填写的持有数量按零计算。') +
        note(P.summary(a, id)) +
        leaves.map(field).join('') +
        costs.map((r) => field({ ...r, kind: 'balance' })).join('') +
        '<div class="pg-trial" role="status"></div>';
      const d = dialog('试判条件 · ' + p.name, html);
      const refresh = () => {
        for (const { name, category, key, c, scalar } of rows.values()) {
          const value = d.querySelector('[name=' + name + ']').value;
          const obj = scalar ? facts : facts[category];
          if (value === '') delete obj[key];
          else
            Object.defineProperty(obj, key, {
              value: P.booleans.includes(c.kind)
                ? value === 'yes'
                : c.kind === 'enum'
                  ? value
                  : Number(value),
              configurable: true,
              enumerable: true
            });
        }
        const r = P.evaluatePath(a, p, facts);
        const label =
          r.state === null
            ? '待确认'
            : r.state
              ? p.purpose === 'active'
                ? '持续生效'
                : '已满足前置条件'
              : '未满足条件';
        d.querySelector('.pg-trial').innerHTML =
          heading(label) +
          r.pending.map((c) => note(e.conditionText(c), 'pg-warning')).join('') +
          r.costs
            .map((c) =>
              note(
                c.pending
                  ? '成本待解析'
                  : a.caption('items', c.id) + (c.missing ? ' 还差 ' + c.missing : ' 足够'),
                c.missing ? 'pg-warning' : ''
              )
            )
            .join('');
      };
      d.oninput = refresh;
      d.onchange = refresh;
      refresh();
    }
    Object.assign(e, {
      ruleFields,
      mountRule,
      readRule,
      extraEffectText,
      pathPanel,
      conditionList,
      activationPanel
    });
    Object.assign(actions, {
      newPath: () => pathForm(),
      newActive: () => pathForm('', true),
      deletePath,
      editPath: (id) => pathForm(id),
      addActive: (id) => e.rule('condition', null, '', '', id),
      upstream,
      tryPath
    });
    fields.path = (id) => {
      ui.pathId = id;
      e.pick();
      e.refreshCards();
      e.render();
    };
  });
})();
