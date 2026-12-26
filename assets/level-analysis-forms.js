'use strict';
(() => {
  const L = window.LD;
  const { block, row, btn, note, item, editDraft, choices, optional } = L;
  const doorStates = { open: '开启', closed: '关闭', locked: '上锁' };
  function optionsFor(c, type, setup) {
    if (type === 'door') return c.objects.filter(([id]) => c.level('passages').some((a) => a.doorId === id));
    if (type === 'area') return c.areas.filter(([id]) => c.m.objects.get(id)?.kind === 'area');
    return c[(setup ? L.setupRefs : L.expectationRefs)[type]];
  }
  function setupForm(a, c) {
    const rows = a.draft.setup.map((s, i) => {
      const k = 'setup.' + i,
        p = k + '.',
        list = optionsFor(c, s.type, true);
      return item(
        i,
        row(
          a.pick(p + 'type', '配置', L.setupNames, true),
          list
            ? a.pick(p + 'ref', '对象', s.ref ? list : optional(list, '请重新选择对象'))
            : a.text(p + 'key', '名称', 'required'),
          ['passage', 'door'].includes(s.type)
            ? a.pick(p + 'value', '状态', doorStates)
            : s.type === 'state'
              ? a.value(p + 'value', '初值')
              : a.num(p + 'value', '初始数量', 'min="0" required')
        ),
        a.actions(k)
      );
    });
    return block('初始配置', rows.join('') + btn('addSetup', '添加初始条件', 'add'));
  }
  function setupChange(key, v, a, c) {
    if (!key.startsWith('setup.') || !key.endsWith('.type')) return false;
    const k = key.slice(0, -5),
      list = optionsFor(c, v, true);
    a.set(k, {
      id: a.get(k).id,
      type: v,
      ...(list ? { ref: list[0]?.[0] || '' } : { key: '' }),
      value: ['passage', 'door'].includes(v) ? 'open' : v === 'state' ? true : 1
    });
    return true;
  }
  const setupAction = (cmd, a, c) => {
    if (cmd === 'addSetup')
      a.draft.setup.push({ id: L.id(), type: 'item', ref: c.items[0]?.[0] || '', value: 1 });
  };
  function expectation(a, c, s, i) {
    const k = 'expects.' + i,
      p = k + '.',
      list = optionsFor(c, s.type, false);
    let body = a.pick(p + 'type', '检查项', L.expectations, true);
    if (list) body += a.pick(p + 'ref', '对象', s.ref ? list : optional(list, '请重新选择对象'));
    if (['goal', 'resource', 'state', 'manual'].includes(s.type))
      body += a.text(p + 'key', s.type === 'manual' ? '判断标准' : '名称', 'required');
    if (s.type === 'state') body += a.value(p + 'value', '预期状态');
    else if (!['exit', 'complete', 'goal', 'manual'].includes(s.type))
      body +=
        a.pick(p + 'cmp', '比较', L.comparisons) +
        a.num(
          p + 'value',
          s.type === 'distance'
            ? '距离（米）'
            : ['exposure', 'safe', 'time', 'multi'].includes(s.type)
              ? '秒数'
              : '数值',
          'required'
        );
    return item(i, row(body), a.order(k));
  }
  function editCase(e, old, next) {
    const { model, trip } = e.chooseRun(),
      c = choices(e.sc);
    if (!c.players.length) {
      e.toast('先添加玩家模型，再保存验证用例');
      e.openDock('trips');
      return;
    }
    if (!old && !next && !c.journeys.length) {
      e.openDock('trips');
      return e.toast('先创建玩家路线方案，或走查一次再转为用例');
    }
    const copy = structuredClone(
      old ||
        next || {
          name: trip?.name || '',
          id: L.id(),
          levelId: e.ui.levelId,
          journeyId: trip?.id,
          playerId: model?.id,
          seeds: [''],
          expects: [{ id: L.id(), type: 'exit' }]
        }
    );
    copy.setup ??= [];
    copy.enabled = copy.enabled !== false;
    copy.seedList = copy.seeds.join('，');
    const draw = (a) => {
      const r = a.draft;
      const player = c.m.players.get(r.playerId);
      const initial = (player?.resources || []).map((v) => v.key + ' ' + v.amount).join(' · ');
      return (
        row(a.text('name', '用例名', 'required'), a.flag('enabled', '启用')) +
        (r.missing?.length ? note('需要重新指定 · ' + r.missing.join('、')) : '') +
        row(
          a.pick('playerId', '玩家模型', r.playerId ? c.players : optional(c.players, '请重新选择玩家'), true),
          a.pick(
            'journeyId',
            '路线方案',
            r.commands?.length
              ? optional(c.journeys, '只按录制操作')
              : r.journeyId
                ? c.journeys
                : optional(c.journeys, '请重新选择方案')
          )
        ) +
        (r.commands?.length
          ? row(
              note('沿用 ' + r.commands.length + ' 次录制操作，遇到人工判断时停止。'),
              btn('usePlan', '改用当前方案', 'route')
            )
          : note('按当前设计运行，' + (initial || '未配置初始资源') + '。')) +
        row(
          a.text('seedList', '种子（逗号分隔）', 'placeholder="沿用生成器"'),
          a.num('limit', '时长上限（秒）', 'placeholder="300" min="0.1" max="3600"')
        ) +
        block(
          '预期结果',
          r.expects.map((s, i) => expectation(a, c, s, i)).join('') + btn('addExpect', '添加预期', 'add')
        ) +
        setupForm(a, c) +
        a.text('notes', '备注')
      );
    };
    return editDraft(
      old ? '编辑验证用例' : '新建验证用例',
      copy,
      draw,
      (r) => {
        r.seeds = r.seedList.trim()
          ? r.seedList
              .trim()
              .split(/[,，\n]/)
              .map((a) => a.trim())
          : [''];
        delete r.seedList;
        if (!r.name.trim()) return '请填写用例名称';
        if (r.enabled) delete r.missing;
        if (!r.journeyId) delete r.journeyId;
        if (!r.setup.length) delete r.setup;
        L.putRecord(e, 'cases', old, r);
        e.ui.caseId = r.id;
        e.openDock('cases');
      },
      {
        buttons: '保存用例',
        changed: (k, v, a) => {
          if (setupChange(k, v, a, c) || !k.endsWith('.type')) return;
          const key = k.slice(0, -5),
            list = optionsFor(c, v, false);
          const x = { id: a.get(key).id, type: v };
          if (list) x.ref = list[0]?.[0] || '';
          if (v === 'resource') x.key = c.m.players.get(a.draft.playerId)?.resources?.[0]?.key || '';
          if (!['exit', 'complete', 'goal', 'manual', 'state'].includes(v)) {
            x.cmp = ['time', 'distance', 'exposure', 'multi', 'danger'].includes(v) ? 'lte' : 'gte';
            x.value = ['item', 'area', 'event', 'passage', 'spawn'].includes(v) ? 1 : 0;
          }
          a.set(key, x);
        },
        action: (cmd, k, a) => {
          setupAction(cmd, a, c);
          if (cmd === 'usePlan') {
            delete a.draft.commands;
            a.draft.journeyId ||= c.journeys[0]?.[0] || '';
          }
          if (cmd === 'addExpect') a.draft.expects.push({ id: L.id(), type: 'goal', key: '' });
        }
      }
    );
  }
  function editBeats(e, plan) {
    if (!plan) return;
    const c = choices(e.sc);
    const steps = optional(
      plan.steps.map((s, i) => [s.id, i + 1 + ' · ' + (s.label || L.steps[s.type])]),
      '不绑定步骤'
    );
    const init = { beats: plan.beats || [], curve: (plan.curve || []).map(([t, y]) => ({ t, y })) };
    const draw = (a) => {
      const beat = (b, i) => {
        const k = 'beats.' + i,
          p = k + '.';
        const route = c.m.routes.get(b.routeId);
        return item(
          i,
          row(
            a.text(p + 'name', '段落', 'required'),
            a.text(p + 'play', '玩法'),
            a.num(p + 'seconds', '预计（秒）', 'min="0"'),
            a.num(p + 'intensity', '主观强度（0–10）', 'min="0" max="10"')
          ) +
            row(a.text(p + 'purpose', '目的'), a.pick(p + 'stepId', '结束步骤', steps)) +
            L.section(
              '关联位置与事件',
              row(
                a.pick(p + 'areaId', '区域', optional(optionsFor(c, 'area'))),
                a.pick(p + 'objectId', '对象', optional(c.objects)),
                a.pick(p + 'triggerId', '事件', optional(c.triggers))
              ) +
                row(
                  a.pick(p + 'routeId', '路线', optional(c.routes), true),
                  route
                    ? a.pick(
                        p + 'pointId',
                        '路线点',
                        optional(
                          route.points.map((v, i) => [
                            v.id,
                            '点 ' + (i + 1) + ' · ' + L.fmt(v.x) + ', ' + L.fmt(v.y)
                          ])
                        )
                      )
                    : ''
                ),
              !!(b.areaId || b.objectId || b.triggerId || route)
            ),
          a.order(k)
        );
      };
      return (
        note(
          '预计时间和主观强度都可留空。实测时长按结束步骤计算，未绑定步骤时取关联事件或位置首次到达的时间。'
        ) +
        block('节奏段落', a.draft.beats.map(beat).join('') + btn('addBeat', '添加段落', 'add')) +
        block(
          '主观预期曲线',
          a.draft.curve
            .map((b, i) =>
              item(
                i,
                row(
                  a.num('curve.' + i + '.t', '时间（秒）', 'min="0" required'),
                  a.num('curve.' + i + '.y', '强度（0–10）', 'min="0" max="10" required')
                ),
                a.actions('curve.' + i)
              )
            )
            .join('') +
            btn('addCurve', '添加预期点', 'add') +
            note('走查报告可以叠加这条曲线，数据只反映当次推演。')
        )
      );
    };
    return editDraft(
      '节奏表 · ' + plan.name,
      init,
      draw,
      (r) => {
        const next = { ...plan };
        for (const b of r.beats) for (const k of Object.keys(b)) if (b[k] === '') delete b[k];
        if (r.beats.length) next.beats = r.beats;
        else delete next.beats;
        if (r.curve.length) next.curve = r.curve.map((o) => [o.t, o.y]);
        else delete next.curve;
        L.putRecord(e, 'journeys', plan, next, '已保存节奏表');
        e.ui.journeyId = next.id;
        e.openDock('trips');
      },
      {
        buttons: '保存节奏表',
        changed: (k, v, a) => {
          if (k.endsWith('.routeId')) a.set(k.replace('routeId', 'pointId'), '');
        },
        action: (cmd, k, a) => {
          if (cmd === 'addBeat') a.draft.beats.push({ id: L.id(), name: '' });
          if (cmd === 'addCurve')
            a.draft.curve.push({ t: a.draft.curve.length ? a.draft.curve.at(-1).t + 5 : 0, y: 5 });
        }
      }
    );
  }
  Object.assign(L, { editCase, editBeats, setupForm, setupChange, setupAction });
})();
