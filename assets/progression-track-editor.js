'use strict';
(() => {
  const P = window.PG;
  const {
    esc,
    btn,
    ib,
    heading,
    input,
    memo,
    select,
    row,
    note,
    check,
    form,
    pairs,
    dialog,
    bind,
    numeric,
    readMap,
    mapText,
    constraints,
    readLimits,
    binding,
    readBinding,
    calculation
  } = P.ui;
  const fmt = P.fmt;
  P.modules.push((e) => {
    const { ui, actions } = e;
    const capsules = () => [['', '选择胶囊'], ...pairs(e.s.items)];
    function editTrack(id, copy = false) {
      const old = e.a.growthTracks.get(id);
      const r = old ? structuredClone(old) : P.create('growthTracks', { name: '' });
      if (copy) {
        r.id = P.id();
        r.name += ' 副本';
      }
      const f = form(
        old && !copy ? '编辑等级体系' : '新建等级体系',
        input('name', '体系名称', r.name, 'text', '', 'required') +
          row(
            select('owner', '进度归属', Object.entries(P.holders), r.owner),
            select('retention', '保留方式', Object.entries(P.retention), r.retention)
          ) +
          row(
            numeric('start', '起始等级', r.start, 0, '', true),
            numeric('max', '等级上限 · 0 表示不限', r.max, 0, '', true)
          ) +
          select(
            'mode',
            '升级方式',
            [
              ['experience', '积累经验'],
              ['direct', '直接提升等级']
            ],
            r.mode
          ) +
          '<div class="pg-track-xp">' +
          row(
            input('xpName', '经验类型', r.xpName, 'text', '', 'required'),
            numeric('amount', '固定经验需求', r.amount, 0.000001)
          ) +
          binding(e.d, r, false) +
          check('continuous', '经验足够时连续升级', r.continuous) +
          select('overflow', '满级后', Object.entries(P.overflows), r.overflow) +
          '<div class="pg-convert">' +
          row(
            select('overflowId', '转换为', capsules(), r.overflowId),
            numeric('rate', '每点经验可换', r.rate, 0.000001)
          ) +
          '</div></div>',
        (v) => {
          try {
            Object.assign(r, {
              name: v.name.trim(),
              owner: v.owner,
              retention: v.retention,
              start: +v.start,
              max: +v.max,
              mode: v.mode,
              continuous: !!v.continuous,
              amount: +v.amount,
              xpName: v.xpName.trim(),
              overflow: v.mode === 'direct' ? 'stop' : v.overflow,
              overflowId: v.overflow === 'convert' && v.mode !== 'direct' ? v.overflowId : '',
              rate: +v.rate
            });
            delete r.pending;
            readBinding(v, r);
            if (v.mode === 'direct') {
              r.curveId = '';
              delete r.parameters;
              delete r.overrides;
            } else if (!r.max || r.max > r.start) P.nextExperience(e.a, r, r.start + 1);
            const error = e.revise((d, a) => {
              if (old && !copy) d.growthTracks[d.growthTracks.indexOf(a.growthTracks.get(id))] = r;
              else {
                d.growthTracks.push(r);
                if (copy)
                  for (const x of a.rewards(id))
                    d.growthRewards.push({ ...structuredClone(x), id: P.id(), trackId: r.id });
              }
            });
            if (error) return error;
            track(r.id);
          } catch (err) {
            return err.message;
          }
        },
        '保存体系'
      );
      const change = () => {
        f.querySelector('.pg-track-xp').hidden = f.elements.mode.value === 'direct';
        f.querySelector('.pg-convert').hidden = f.elements.overflow.value !== 'convert';
        f.elements.amount.closest('label').hidden = !!f.elements.curveId.value;
      };
      f.onchange = change;
      change();
    }
    function reward(id, key) {
      const old = e.a.growthRewards.get(key);
      const r = old ? structuredClone(old) : P.create('growthRewards', { trackId: id });
      const f = form(
        old ? '编辑升级奖励' : '添加升级奖励',
        select('capsuleId', '资源或装备', capsules(), r.capsuleId || '', '', 'required') +
          row(
            numeric('at', '发放等级 · 0 表示每级', r.at, 0, '', true),
            numeric('amount', '奖励数量', r.amount, 0.000001)
          ) +
          binding(e.d, r, false),
        (v) => {
          try {
            const t = e.a.growthTracks.get(id);
            if (+v.at && (+v.at <= t.start || (t.max && +v.at > t.max)))
              return '发放等级须高于起始等级且不超过上限';
            Object.assign(r, { capsuleId: v.capsuleId, at: +v.at, amount: +v.amount });
            delete r.pending;
            readBinding(v, r);
            const p = P.point(e.a, r, r.at || t.start + 1, {}, P.resourceUnit(e.a.items.get(r.capsuleId)));
            if (p.value < 0) return '奖励数量不能为负数';
            const issue = e.saveDefinition('growthRewards', r);
            if (issue) return issue;
            track(id);
          } catch (err) {
            return err.message;
          }
        },
        '保存奖励'
      );
      const change = () => {
        f.elements.amount.closest('label').hidden = !!f.elements.curveId.value;
      };
      f.onchange = change;
      change();
    }
    function track(id) {
      const t = e.a.growthTracks.get(id);
      if (!t) return editTrack();
      const direct = t.mode === 'direct';
      const cap = t.max || '不限',
        users = e.a.uses('growthTracks', id);
      const description =
        P.holders[t.owner] +
        ' · ' +
        t.start +
        ' 级起 · 上限 ' +
        cap +
        ' · ' +
        (direct ? '直接升级' : P.overflows[t.overflow]);
      const upcoming = e.a
        .rewards(id)
        .map((r) =>
          row(
            btn(
              'editReward',
              (r.at ? r.at + ' 级' : '每级') +
                ' · ' +
                (e.a.caption('items', r.capsuleId) || '待解析') +
                ' × ' +
                (e.a.caption('growthCurves', r.curveId) || r.amount),
              '',
              r.id,
              'pg-wide pg-flat'
            ),
            ib('dropReward', '移除奖励', 'remove', r.id, 'pg-danger')
          )
        )
        .join('');
      const d = dialog(
        t.name,
        note(description) +
          row(
            btn('edit', '编辑', 'sliders'),
            btn('duplicate', '复制', 'copy'),
            btn('remove', '移除', 'remove', '', 'pg-danger')
          ) +
          (!direct
            ? t.curveId
              ? btn('curve', e.a.caption('growthCurves', t.curveId), 'link', '', 'pg-wide')
              : note('每级需要 ' + t.amount + t.xpName)
            : '') +
          heading('升级奖励', btn('add', '添加奖励', 'add')) +
          (upcoming || note('还没有设置升级奖励。')) +
          '<section class="pg-section">' +
          heading('连续升级试算') +
          row(
            numeric('trial', direct ? '提升等级数' : '获得' + t.xpName, direct ? 1 : 320, 0, '', direct),
            btn('advance', '试算', 'check', '', 'pg-primary'),
            btn('reset', '重来', 'undo')
          ) +
          '<div class="pg-track-result" role="status"></div></section>' +
          (users.length
            ? heading('引用此等级体系') +
              users
                .map((v) =>
                  v.item
                    ? btn('jump', P.referenceName(e.a, v), 'link', v.item.id, 'pg-wide pg-flat')
                    : note(P.referenceName(e.a, v))
                )
                .join('')
            : '')
      );
      let previous = null,
        log = [];
      const area = d.querySelector('.pg-track-result');
      const show = () => {
        const result = previous || P.startTrack(t);
        const needed =
          (!t.max || result.level < t.max) && !direct ? P.nextExperience(e.a, t, result.level + 1) : 0;
        const earned = new Map();
        for (const r of log) for (const c of r.rewards) earned.set(c.id, (earned.get(c.id) || 0) + c.amount);
        area.innerHTML =
          heading('当前 ' + result.level + ' 级' + (result.level === t.max ? ' · 已满级' : '')) +
          (direct
            ? ''
            : note(
                '累计 ' +
                  fmt(result.total) +
                  ' ' +
                  t.xpName +
                  ' · 当前 ' +
                  fmt(result.current) +
                  (needed ? ' / ' + fmt(needed) : '') +
                  (result.overflow ? ' · 已处理溢出 ' + fmt(result.overflow) : '')
              )) +
          [...earned].map(([k, v]) => note('共获得 ' + fmt(v) + ' ' + e.a.caption('items', k))).join('') +
          log
            .slice()
            .reverse()
            .map((r) =>
              note(
                '+' +
                  r.amount +
                  (direct ? ' 级' : t.xpName) +
                  ' · ' +
                  (r.up.length ? '升至 ' + P.ui.ranges(r.up) + ' 级' : '等级未变') +
                  (r.rewards.length
                    ? ' · ' +
                      r.rewards
                        .slice(0, 10)
                        .map((c) => c.level + ' 级 ' + e.a.caption('items', c.id) + ' × ' + fmt(c.amount))
                        .join('、') +
                      (r.rewards.length > 10 ? '…' : '')
                    : '')
              )
            )
            .join('');
      };
      const attempt = (fn) => () => {
        try {
          fn();
          show();
        } catch (err) {
          area.innerHTML = note(err.message, 'pg-warning');
        }
      };
      const leave =
        (fn) =>
        (...args) => {
          d.close();
          fn(...args);
        };
      bind(d, {
        advance: attempt(() => {
          const el = d.querySelector('[name=trial]');
          if (!el.reportValidity()) return;
          const amount = el.valueAsNumber,
            r = P.advance(e.a, t, previous, amount);
          log.push({ ...r, amount });
          previous = r.state;
        }),
        reset: attempt(() => {
          previous = null;
          log = [];
        }),
        edit: leave(() => editTrack(id)),
        duplicate: leave(() => editTrack(id, true)),
        remove: leave(() => e.removeDefinition('growthTracks', t)),
        curve: leave(() => actions.curveView(t.curveId)),
        jump: leave(e.jump),
        add: leave(() => reward(id)),
        editReward: leave((k) => reward(id, k)),
        dropReward: leave((k) => e.removeDefinition('growthRewards', e.a.growthRewards.get(k)))
      });
      attempt(() => {})();
    }
    function stat(id) {
      const old = e.a.growthStats.get(id);
      const r = old ? structuredClone(old) : P.create('growthStats', { name: '' });
      const impact = old
        ? [...e.d.growthEffects, ...e.d.growthConditions].filter(
            (t) => ['stat', 'attribute'].includes(t.kind) && t.key === old.name
          )
        : [];
      const f = form(
        old ? '编辑属性叠加规则' : '新建属性叠加规则',
        input('name', '属性名称', r.name, 'text', '', 'required') +
          select('capsuleId', '基础值来源', [['', '手工指定'], ...pairs(e.s.items)], r.capsuleId) +
          '<div class="pg-attr-key"></div>' +
          numeric('base', '基础值', r.base) +
          select('order', '计算顺序', Object.entries(P.orders), r.order) +
          note('直接设值最先计算，上下限最后应用。') +
          constraints(r) +
          (impact.length
            ? note('修改后同步影响 ' + impact.length + ' 条属性条件或效果。改名将一并更新引用。')
            : '') +
          (old ? btn('remove', '移除规则', 'remove', '', 'pg-danger') : ''),
        (v) => {
          try {
            const next = readLimits(v, {
              ...r,
              name: v.name.trim(),
              capsuleId: v.capsuleId,
              attrKey: v.attrKey || '',
              base: +v.base,
              order: v.order
            });
            delete next.pending;
            P.statBase(e.a, next);
            return e.revise((d, a) => {
              if (old) {
                Object.assign(a.growthStats.get(id), next);
                if (old.name !== next.name)
                  for (const t of [...d.growthEffects, ...d.growthConditions])
                    if (['stat', 'attribute'].includes(t.kind) && t.key === old.name) t.key = next.name;
              } else d.growthStats.push(next);
            });
          } catch (err) {
            return err.message;
          }
        },
        '保存规则'
      );
      const fill = () => {
        const c = e.a.items.get(f.elements.capsuleId.value),
          box = f.querySelector('.pg-attr-key');
        f.elements.base.closest('label').hidden = !!c;
        if (!c) {
          box.innerHTML = '';
          return;
        }
        const { attrs, units, errors } = P.baseAttributes(c);
        const options = Object.keys(attrs).map((k) => [k, k + ' · ' + attrs[k] + units[k]]);
        box.innerHTML =
          (options.length
            ? select('attrKey', '胶囊属性', options, r.attrKey || r.name)
            : note('这枚胶囊没有可读的数值属性。', 'pg-warning')) +
          errors.map((t) => note(t, 'pg-warning')).join('');
        const change = () => {
          const key = f.elements.attrKey?.value;
          if (!key) return;
          if (!f.elements.name.value) f.elements.name.value = key;
          if (!old || c.id !== old.capsuleId || key !== old.attrKey) f.elements.unit.value = units[key] || '';
        };
        if (f.elements.attrKey) f.elements.attrKey.onchange = change;
        change();
      };
      f.elements.capsuleId.onchange = fill;
      fill();
      bind(f, {
        remove: () => {
          f.closest('dialog').close();
          e.removeDefinition('growthStats', r);
        }
      });
    }
    function statTest() {
      const items = new Set(
        e.d.growthEffects.filter((r) => r.kind === 'stat' && r.duration === 'while').map((r) => r.itemId)
      );
      const nodes = e.d.growthItems.filter((n) => items.has(n.id));
      const facts = (ui.statTrial ??= { levels: {}, attributes: {} });
      const d = dialog(
        '试算属性叠加',
        note('填写各成长项的等级，0 表示尚未取得。只试算持续效果。') +
          '<div class="pg-stat-levels">' +
          nodes
            .map((n) =>
              input(
                'level',
                n.name,
                facts.levels[n.id] || 0,
                'number',
                n.id,
                'required min="0" max="' + Math.min(10000, P.ceiling(P.config(e.a, n))) + '" step="1"'
              )
            )
            .join('') +
          '</div>' +
          (!nodes.length ? note('还没有持续的属性增益。可在成长项的取得效果中添加。') : '') +
          memo('attributes', '其他属性 · 每行如 协会声望 = 50', mapText(facts.attributes), 2) +
          '<div class="pg-stat-results" role="status"></div>',
        'pg-stat-trial'
      );
      const update = () => {
        const results = d.querySelector('.pg-stat-results');
        try {
          const levels = {};
          for (const el of d.querySelectorAll('[name=level]')) {
            if (!el.checkValidity()) throw Error('请检查「' + el.getAttribute('aria-label') + '」的等级');
            levels[el.dataset.key] = el.valueAsNumber;
          }
          Object.assign(facts, { levels, attributes: readMap(d.querySelector('[name=attributes]').value) });
          const rows = P.computeStats(e.a, facts);
          results.innerHTML =
            rows.errors.map((t) => note(t, 'pg-warning')).join('') +
            [...rows.results]
              .map(
                ([key, out]) =>
                  '<section class="pg-section">' +
                  heading(
                    key + ' · ' + (out.error ? '等待处理' : fmt(out.value, out.rule) + (out.rule.unit || ''))
                  ) +
                  calculation(out) +
                  '</section>'
              )
              .join('') +
            nodes
              .filter((n) => levels[n.id] > 0 && !rows.effects.some((r) => r.itemId === n.id))
              .map((n) => note(n.name + ' · 持续效果暂停或条件待确认', 'pg-warning'))
              .join('');
        } catch (err) {
          results.innerHTML = note(err.message, 'pg-warning');
        }
      };
      d.oninput = update;
      update();
    }
    Object.assign(actions, { track, stat, statTest });
  });
})();
