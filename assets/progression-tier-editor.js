'use strict';
(() => {
  const P = window.PG;
  const { esc, btn, ib, row, note, heading, select, input, memo, check, pairs, form, numeric, bind } = P.ui;
  const labels = {
    upgrade: '升级模式',
    maxLevel: '等级上限',
    owner: '进度归属',
    retention: '保留方式',
    stack: '高级效果'
  };
  const choices = {
    upgrade: P.upgrades,
    owner: P.holders,
    retention: P.retention,
    stack: { replace: '替换低级效果', accumulate: '逐级累加' }
  };
  const summary = (c) =>
    P.holders[c.owner] + ' · ' + (c.upgrade === 'finite' ? c.maxLevel + ' 级上限' : P.upgrades[c.upgrade]);
  const control = (k, v) =>
    k === 'maxLevel'
      ? numeric(k, labels[k], v, 1, '', true)
      : select(k, labels[k], Object.entries(choices[k]), v);
  const read = (v, k) => (k === 'maxLevel' ? +v[k] : v[k]);
  const display = (r, k) => choices[k]?.[r[k]] ?? r[k];
  P.modules.push((e) => {
    const { ui, actions, fields } = e;
    function shared(id, clone = false) {
      const old = e.a.growthShared.get(id);
      const r = old ? structuredClone(old) : P.create('growthShared', { name: '' });
      if (clone) {
        r.id = P.id();
        r.name += ' 副本';
      }
      const users = old && !clone ? e.a.ruleUsers(id) : [];
      const f = form(
        old && !clone ? '编辑共享成长规则' : '新建共享成长规则',
        input('name', '规则名称', r.name, 'text', '', 'required') +
          P.configKeys.map((k) => control(k, r[k])).join('') +
          (old && !clone
            ? row(
                btn('duplicate', '复制为独立规则', 'copy'),
                btn('remove', '移除', 'remove', '', 'pg-danger')
              )
            : ''),
        (v) => {
          if (!P.valid(v.name)) return '请填写规则名称';
          r.name = v.name.trim();
          for (const k of P.configKeys) r[k] = read(v, k);
          if (!users.length) return e.saveDefinition('growthShared', r);
          const changes = P.configKeys.filter((k) => r[k] !== old[k]);
          const details = users
            .map((n) => {
              const fields = changes.filter((k) => !Object.hasOwn(n, k));
              const local = P.configKeys.filter((k) => Object.hasOwn(n, k));
              return (
                heading(n.name) +
                note(
                  fields.map((k) => labels[k] + ' ' + display(old, k) + ' → ' + display(r, k)).join('，') ||
                    '配置不变'
                ) +
                (local.length
                  ? note(local.map((k) => labels[k]).join('、') + '已覆盖，仍沿用独立设置。')
                  : '')
              );
            })
            .join('');
          form(
            '核对共享规则 · ' + r.name,
            note(users.length + ' 个成长项正在使用。') + details,
            () => e.saveDefinition('growthShared', r),
            '更新共享规则'
          );
        },
        users.length ? '核对影响' : '保存规则'
      );
      bind(f, {
        duplicate: () => {
          f.closest('dialog').close();
          shared(id, true);
        },
        remove: () => {
          f.closest('dialog').close();
          e.removeDefinition('growthShared', old);
        }
      });
    }
    function configure(id) {
      const n = e.a.growthItems.get(id),
        a = e.a;
      const f = form(
        '升级与归属 · ' + n.name,
        select('ruleId', '规则来源', [['', '独立设置'], ...pairs(e.d.growthShared)], n.ruleId || '') +
          '<div class="pg-inherit"></div><div class="pg-source-actions"></div>' +
          note('降低上限会保留范围外的等级设计，恢复上限后可继续使用。'),
        (v, action, data) => {
          const custom = new Set(data.getAll('custom'));
          const rule = v.ruleId;
          return e.revise((d, base) => {
            const current = base.growthItems.get(id);
            if (rule) current.ruleId = rule;
            else delete current.ruleId;
            for (const k of P.configKeys) {
              if (!rule || custom.has(k)) current[k] = read(v, k);
              else delete current[k];
            }
          });
        },
        '保存设置'
      );
      const paint = () => {
        const rule = a.growthShared.get(f.elements.ruleId.value);
        const c = P.config(a, n);
        f.querySelector('.pg-inherit').innerHTML =
          P.configKeys
            .map((k) => {
              const local = !rule || (rule.id === n.ruleId && Object.hasOwn(n, k));
              return (
                '<div class="pg-row">' +
                control(k, local ? c[k] : rule[k]) +
                (rule ? check('custom', '独立', local, k) : '') +
                '</div>'
              );
            })
            .join('') + (rule ? note('勾选「独立」只改这一项，取消勾选后恢复继承。') : '');
        f.querySelector('.pg-source-actions').innerHTML = rule
          ? row(btn('change', '编辑共享规则', 'sliders'), btn('detach', '转为独立设置', 'copy'))
          : btn('saveShared', '另存为共享规则', 'copy');
        for (const box of f.querySelectorAll('[name=custom]')) {
          const update = () => {
            const el = f.elements[box.value];
            el.disabled = !box.checked;
            if (!box.checked) el.value = rule[box.value];
          };
          box.onchange = update;
          update();
        }
      };
      bind(f, {
        change: () => {
          f.closest('dialog').close();
          shared(f.elements.ruleId.value);
        },
        detach: () => {
          const before = P.configKeys.map((k) => f.elements[k].value);
          f.elements.ruleId.value = '';
          paint();
          P.configKeys.forEach((k, i) => (f.elements[k].value = before[i]));
        },
        saveShared: () => {
          if (!f.reportValidity()) return;
          const v = Object.fromEntries(new FormData(f));
          form(
            '保存并关联共享规则',
            input('name', '规则名称', n.name + ' · 升级规则', 'text', '', 'required'),
            (v2) => {
              if (!P.valid(v2.name)) return '请填写规则名称';
              const r = P.create('growthShared', { name: v2.name.trim() });
              for (const k of P.configKeys) r[k] = read(v, k);
              const error = e.revise((d, a) => {
                d.growthShared.push(r);
                const current = a.growthItems.get(id);
                current.ruleId = r.id;
                for (const k of P.configKeys) delete current[k];
              });
              if (error) return error;
              f.closest('dialog').close();
            },
            '保存并关联'
          );
        }
      });
      f.elements.ruleId.onchange = paint;
      paint();
    }
    function choose(level, id = e.item?.id) {
      if (!id) return;
      ui.tierId = id;
      ui.level = +level || 0;
      ui.edges = new Set();
      ui.edgePath = '';
      e.pick();
      e.refreshCards();
      e.render();
    }
    function customize(id, level, initial = '') {
      const n = e.a.growthItems.get(id),
        t = e.a.tier(id, level);
      const f = form(
        n.name + ' · ' + level + ' 级',
        check('breakpoint', '标记为突破点', t?.breakpoint) +
          memo('notes', '本级说明', t?.notes || '', 2) +
          heading('本级独立配置') +
          Object.entries(P.categories)
            .map(([k, label]) => check('custom', label, t?.custom.includes(k) || initial === k, k))
            .join('') +
          note(
            '勾选后复制当前内容，可在右栏独立编辑。取消勾选会清除该类覆盖，恢复默认规则。独立途径包含前置和成本。'
          ),
        (v, action, data) => {
          const custom = data.getAll('custom');
          const err = e.revise((d) => {
            P.setTier(d, id, level, custom, { breakpoint: !!v.breakpoint, notes: v.notes.trim() });
          });
          if (err) return err;
          choose(level, id);
        },
        '应用本级配置'
      );
      const paths = f.querySelector('[name=custom][value=paths]');
      const update = () => {
        for (const key of ['costs', 'conditions']) {
          const box = f.querySelector('[name=custom][value=' + key + ']');
          if (paths.checked) box.checked = true;
          box.disabled = paths.checked;
        }
      };
      paths.onchange = update;
      update();
    }
    e.selectionIndex = (base, n) => {
      if (!n || ui.selected.size !== 1 || ui.tierId !== n.id || P.config(base, n).upgrade === 'once') {
        ui.tierId = '';
        ui.level = 0;
        ui.tierRange = null;
        return base;
      }
      if (!ui.level) return base;
      ui.level = Math.min(ui.level, P.ceiling(P.config(base, n)));
      return P.atLevel(base, n.id, ui.level, { design: true });
    };
    e.levelFields = (pathId) =>
      e.a.at &&
      e.a.growthPaths.get(pathId)?.purpose !== 'active' &&
      e.a.growthPaths.get(pathId)?.itemId === e.a.subject
        ? { at: e.a.at }
        : {};
    e.canEditTier = (cat, pathId) => {
      const a = e.a,
        p = a.growthPaths.get(pathId);
      if (
        !a.at ||
        (p && (p.itemId !== a.subject || p.purpose === 'active')) ||
        a.override?.custom.includes(cat)
      )
        return true;
      customize(a.subject, a.at, cat);
      return false;
    };
    e.costText = (r, id, level) => {
      const c = e.atValue(r, level || r.at || (e.a.subject === id ? e.a.at : 0) || 1);
      return (
        c.error || e.targetTitle('growthCosts', r) + ' × ' + P.fmt(c.amount, e.a.growthCurves.get(r.curveId))
      );
    };
    e.nodeLevel = (n) => {
      const c = P.config(e.a, n);
      if (c.upgrade === 'once') return '';
      const level = n.id === e.a.subject ? e.a.at : 0;
      const flag = e.a.tiers(n.id).some((t) => t.breakpoint && (!level || level === t.level));
      return (
        '<span class="pg-limit-mark">' +
        (level
          ? level + ' 级'
          : c.upgrade === 'finite'
            ? c.maxLevel + ' 级'
            : c.upgrade === 'repeat'
              ? '可重复'
              : '无上限') +
        (flag ? ' ◆' : '') +
        '</span>'
      );
    };
    e.tierPanel = (n) => {
      const a = e.a,
        c = P.config(a, n),
        level = a.subject === n.id ? a.at : 0;
      const t = level && a.override;
      return (
        '<section class="pg-section pg-tier-info">' +
        heading('升级与归属', ib('upgrade', '设置升级与归属', 'sliders', n.id)) +
        row(
          note(summary(c)),
          c.upgrade !== 'once'
            ? btn('tiers', ui.tierId === n.id ? '收起等级' : '展开等级', 'layers', n.id)
            : ''
        ) +
        (n.ruleId
          ? btn('shared', a.caption('growthShared', n.ruleId), 'link', n.ruleId, 'pg-flat pg-wide')
          : '') +
        (level
          ? heading(
              level + ' 级' + (t?.breakpoint ? ' · 突破点' : ''),
              btn('tierEdit', '单独配置', 'sliders', level)
            ) +
            note(
              t?.custom.length
                ? '独立配置 · ' + t.custom.map((k) => P.categories[k]).join('、')
                : '本级沿用默认规则。'
            ) +
            (t?.notes ? note(t.notes) : '') +
            btn('tier', '返回默认规则', 'back', '0', 'pg-flat pg-wide')
          : '') +
        '</section>'
      );
    };
    function rail() {
      if (ui.view !== 'graph' || !e.item || ui.tierId !== e.item.id) {
        if (e.bottom.querySelector('.pg-tier-rail')) {
          e.bottom.replaceChildren();
          e.bottom.hidden = true;
        }
        return;
      }
      const n = e.item,
        a = e.a.root || e.a,
        c = P.config(a, n),
        limit = P.ceiling(c);
      const center = ui.level || 1;
      const range = ui.tierRange || {},
        start = range.from || 1,
        stop = Math.min(limit, range.to || Infinity);
      const first = Math.max(start, Math.min(center - 5, stop - 11));
      const shown = range.marks
        ? a
            .tiers(n.id)
            .filter((t) => t.breakpoint && t.level >= start && t.level <= stop)
            .map((t) => t.level)
            .sort((a, b) => a - b)
        : Array.from(
            { length: Math.max(0, Math.min(stop - (range.to ? start : first) + 1, range.to ? 1000 : 12)) },
            (_, i) => (range.to ? start : first) + i
          );
      const list = [];
      for (const l of shown) {
        const scope = P.atLevel(a, n.id, l, { design: true }),
          t = scope.override;
        const p = scope.paths(n.id)[0];
        const price =
          scope
            .costs(p.id)
            .map((r) => e.costText(r, n.id, l))
            .join('、') || '无成本';
        const detail = t?.notes || price;
        const description = [
          P.summary(scope, p.id),
          price,
          ...scope.effects(n.id).map((r) => e.effectText(r, l)),
          t?.notes
        ]
          .filter(Boolean)
          .join(' · ');
        list.push(`<button type="button" data-pg="tier" data-value="${l}" class="pg-tier" aria-pressed="${ui.level === l}" title="${esc(description)}">
          <b>${l} 级${t?.breakpoint ? ' ◆' : t?.custom.length ? ' *' : ''}</b><span class="pg-cut">${esc(detail)}</span></button>`);
      }
      const before = e.bottom.querySelector('.pg-tier-list')?.scrollLeft || 0;
      e.bottom.hidden = false;
      e.bottom.innerHTML =
        '<div class="pg-tier-rail">' +
        row(
          btn('tier', '默认规则', '', '0', 'pg-flat', '', 'aria-pressed="' + !ui.level + '"'),
          input(
            'tierGo',
            '查看等级',
            ui.level || '',
            'number',
            n.id,
            'min="1" step="1" placeholder="等级" ' + (Number.isFinite(limit) ? 'max="' + limit + '"' : '')
          ),
          btn('tierEdit', '配置', 'sliders', center),
          ib('filterTiers', '筛选等级与突破点', 'search', '', range.marks || range.to ? 'pg-on' : ''),
          ib('tiers', '收起等级', 'close', n.id)
        ) +
        '<div class="pg-tier-list">' +
        (list.join('') || note('当前区间没有突破点。')) +
        '</div></div>';
      const scroller = e.bottom.querySelector('.pg-tier-list'),
        current = scroller.querySelector('[aria-pressed=true]');
      scroller.scrollLeft = before;
      if (current && current.offsetLeft + current.offsetWidth > scroller.scrollLeft + scroller.clientWidth)
        scroller.scrollLeft = current.offsetLeft + current.offsetWidth - scroller.clientWidth;
      if (current && current.offsetLeft < scroller.scrollLeft) scroller.scrollLeft = current.offsetLeft;
    }
    e.extras.push(rail);
    e.filterFields.push(
      (q) =>
        row(
          select('owner', '进度归属', [['', '不限'], ...Object.entries(P.holders)], q.owner || ''),
          select('upgrade', '升级模式', [['', '不限'], ...Object.entries(P.upgrades)], q.upgrade || '')
        ) +
        row(
          input('minLevel', '可达等级至少', q.minLevel || '', 'number', '', 'min="1" step="1"'),
          select(
            'retention',
            '保留方式',
            [['', '不限'], ['inherit', '随成长图'], ...Object.entries(P.retention).slice(1)],
            q.retention || ''
          )
        ) +
        check('breakpoints', '有突破点', q.breakpoints)
    );
    e.extraFilters.push((n, q) => {
      const c = P.config(e.a, n);
      return (
        (!q.owner || q.owner === c.owner) &&
        (!q.upgrade || q.upgrade === c.upgrade) &&
        (!q.minLevel || P.ceiling(c) >= +q.minLevel) &&
        (!q.retention || q.retention === (c.retention || 'inherit')) &&
        (!q.breakpoints || e.a.tiers(n.id).some((t) => t.breakpoint))
      );
    });
    Object.assign(actions, {
      shared: (id) => shared(id),
      upgrade: configure,
      tier: (l) => choose(l),
      tierEdit: (l) => customize(e.item.id, +l),
      tiers: (id) => {
        const open = ui.tierId !== id;
        ui.level = 0;
        ui.tierRange = null;
        ui.tierId = open ? id : '';
        e.pick();
        e.refreshCards();
        e.render();
        if (open) {
          if (ui.view !== 'graph') actions.view('graph');
          e.host.dismiss();
        }
      }
    });
    actions.filterTiers = () => {
      const n = e.item,
        cap = P.ceiling(P.config(e.a, n)),
        q = ui.tierRange || {};
      form(
        '筛选等级与突破点',
        row(
          numeric('from', '起始级', q.from || 1, 1, Number.isFinite(cap) ? cap : '', true),
          numeric('to', '结束级', Math.min(q.to || 100, cap), 1, Number.isFinite(cap) ? cap : '', true)
        ) +
          check('marks', '只看突破点', q.marks) +
          note('每次最多显示 1000 级。'),
        (v, op) => {
          if (op === 'reset') {
            ui.tierRange = null;
            choose(0);
            return;
          }
          if (+v.from > +v.to || +v.to - +v.from >= 1000) return '请选择连续的 1 至 1000 级';
          ui.tierRange = { from: +v.from, to: +v.to, marks: !!v.marks };
          const l = v.marks
            ? e.a
                .tiers(n.id)
                .filter((t) => t.breakpoint && t.level >= +v.from && t.level <= +v.to)
                .sort((a, b) => a.level - b.level)[0]?.level
            : +v.from;
          choose(l || 0);
        },
        [
          ['ok', '应用'],
          ['reset', '清除筛选']
        ]
      );
    };
    fields.tierGo = (l) => {
      ui.tierRange = null;
      choose(l);
    };
  });
})();
