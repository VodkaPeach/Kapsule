'use strict';
(() => {
  const P = window.PG,
    {
      btn,
      ib,
      heading,
      note,
      row,
      select,
      pairs,
      options,
      esc,
      calculation,
      dialog,
      walkLines: lines
    } = P.ui;
  const info = (key, value, action = '') =>
    '<div class="pg-walk-pair"><span>' + esc(key) + '</span><b>' + esc(value) + '</b>' + action + '</div>';
  const section = (title, body, action = '') =>
    '<section class="pg-section">' + heading(title, action) + body + '</section>';
  const close = () => ib('dismiss', '收起侧栏', 'close', '', 'pg-mobile');
  const conditionValue = (v) => (v === undefined ? '未设置' : v === true ? '是' : v === false ? '否' : v);
  function conditions(a, rows, pending = []) {
    return rows
      .map((c) => {
        const r = c.rule,
          flag = c.state === true ? '已满足' : c.state === false ? '未满足' : '待确认';
        const title = P.conditionText(a, r);
        const link = r.kind === 'item' && r.targetId ? ib('jump', '定位' + title, 'focus', r.targetId) : '';
        const current =
          r.kind === 'group'
            ? c.yes + ' / ' + c.children.length
            : c.actual === undefined
              ? '当前值未设置'
              : '当前 ' + conditionValue(c.actual) + (['rank', 'item'].includes(r.kind) ? ' 级' : '');
        let gap = '';
        const expected = P.expected(r);
        if (
          c.state === false &&
          P.comparator(r) === 'gte' &&
          Number.isFinite(c.actual) &&
          expected > c.actual
        )
          gap = ' · 还差 ' + P.walkRound(expected - c.actual);
        return (
          '<div class="pg-walk-cond">' +
          info(title, flag, link) +
          (r.pending ? note(r.pending.source, 'pg-warning') : note(current + gap)) +
          (r.kind === 'manual' && pending.includes(r)
            ? row(
                btn('walkJudge', '满足', 'check', r.key, '', '', 'data-choice="yes"'),
                btn('walkJudge', '不满足', 'close', r.key, '', '', 'data-choice="no"')
              )
            : '') +
          (c.children?.length
            ? '<div class="pg-walk-nest">' + conditions(a, c.children, pending) + '</div>'
            : '') +
          '</div>'
        );
      })
      .join('');
  }
  function costs(a, items, fix = true) {
    return items
      .map((c) => {
        if (c.pending) return note('成本待解析 · ' + c.pending.name, 'pg-warning');
        const id = c.id,
          unit = P.resourceUnit(a.items.get(id)),
          name = a.caption('items', id);
        const price = c.amount === c.base ? '' : '原价 ' + c.base + unit + ' · 实付 ' + c.rate + '%';
        return (
          '<div class="pg-walk-cost">' +
          info(
            name,
            c.available + ' / ' + c.amount + (unit ? ' ' + unit : ''),
            fix && c.missing > 0
              ? ib('walkPatch', '补充' + name, 'add', id, '', 'data-gap="' + esc(c.missing) + '"')
              : ''
          ) +
          (price ? note(price) : '') +
          (c.missing > 0 ? note('还差 ' + c.missing + (unit ? ' ' + unit : ''), 'pg-warning') : '') +
          '</div>'
        );
      })
      .join('');
  }
  P.modules.push((e) => {
    const { ui, actions } = e;
    const chrome = e.chrome,
      library = e.library,
      inspector = e.renderInspector,
      hidden = e.hidden,
      dim = e.dim,
      card = e.cardInfo,
      node = e.nodeState;
    function quote(n) {
      const w = ui.walk;
      if (!w.quotes.has(n.id)) {
        try {
          w.quotes.set(n.id, P.quote(e.a, w.state, n, w.facts));
        } catch (err) {
          w.quotes.set(n.id, { error: err.message });
        }
      }
      return w.quotes.get(n.id);
    }
    e.nodeState = (n) => {
      if (!ui.walk) return node?.(n);
      const s = quote(n);
      return s.error ? { text: '计算待处理', style: 'warning' } : P.walkStatus(e.a, n, s);
    };
    const aSubject = (s) => e.a.subjectName(s.subject);
    e.cardInfo = (n) => {
      if (!ui.walk) return card?.(n);
      const s = quote(n);
      if (s.error) return { condition: s.error };
      const path =
        s.paths.find((p) => p.state === true && p.affordable) ||
        s.paths.find((p) => p.state === true) ||
        s.paths[0];
      const gap = path?.costs.find((c) => c.missing > 0);
      return {
        condition: s.reached
          ? aSubject(s) + ' · ' + (s.active ? '生效中' : s.active === null ? '待确认' : '暂停')
          : s.blocked
            ? P.explain(e.a, s, path)
            : path.path.name +
              ' · ' +
              (path.state ? '前置满足' : path.state === null ? '待确认' : '前置未满足'),
        mode: s.obtained
          ? '当前 ' + s.level + ' 级'
          : s.paths.length > 1
            ? s.paths.length + ' 条途径'
            : P.modes[path.path.mode],
        price: s.reached
          ? path.path.name
          : gap
            ? e.a.caption('items', gap.id) + ' ' + gap.available + '/' + gap.amount
            : path.costs
                .map((c) => (c.pending ? '待解析' : e.a.caption('items', c.id) + ' × ' + c.amount))
                .join('、')
      };
    };
    e.hidden = (n) => !ui.walk && hidden?.(n);
    e.dim = (n) => !ui.walk && dim?.(n);
    function left() {
      const a = e.a,
        w = ui.walk,
        q = w.state,
        f = w.facts;
      const subject = (kind, label) => {
        const current = q[kind + 'Id'],
          list = a.d.growthSubjects.filter((r) => r.kind === kind && P.participates(q, r.id));
        const values = pairs(list);
        if (!P.participates(q, current)) return info(label, '本局未携带');
        if (!list.some((r) => r.id === current)) values.unshift([current, a.subjectName(current)]);
        return values.length > 1
          ? select('walkSubject', label, values, current, kind)
          : info(label, a.subjectName(current));
      };
      const profile = a.growthProfiles.get(q.profileId);
      const tracks = a.d.growthTracks
        .map((r) => {
          const state = f.tracks[r.id];
          if (!state) return '';
          const title = r.name + (r.mode === 'direct' ? '' : ' · ' + state.total + ' ' + r.xpName);
          return (
            '<div>' +
            info(title, state.level + ' 级', ib('walkGain', '提升' + r.name, 'add', r.id)) +
            '</div>'
          );
        })
        .join('');
      const bag = (map, kind, unit = true) =>
        Object.entries(map)
          .filter(([, v]) => v !== false)
          .map(([id, v]) =>
            info(
              a.caption('items', id) || '已移除的胶囊',
              v === true ? '已获得' : v + (unit ? P.resourceUnit(a.items.get(id)) : ''),
              kind
                ? ib(
                    'walkPatch',
                    '修改' + a.caption('items', id),
                    'sliders',
                    id,
                    '',
                    'data-kind="' + kind + '"'
                  )
                : ''
            )
          )
          .join('');
      const attributes = Object.entries(f.attributes)
        .map(([key, v]) => {
          const result = f.stats.results.get(key);
          return info(
            key,
            P.fmt(v, result?.rule) + (result?.rule.unit || ''),
            result ? ib('walkStat', '查看' + key + '的计算', 'inspect', key) : ''
          );
        })
        .join('');
      const stock = bag(q.book.balances, 'balance');
      const gear =
        bag(q.book.holdings, 'holding', false) +
        bag(f.abilities, '') +
        Object.entries(f.access)
          .filter(([, v]) => v)
          .map(([id]) => {
            const [kind, key, pending] = JSON.parse(id),
              label = pending
                ? a.d.growthEffects.find(
                    (r) => r.kind === kind && r.pending?.source === key && r.pending.key === pending
                  )?.pending.name
                : a.caption({ level: 'levels', area: 'objects', access: 'items' }[kind], key);
            return info(label || pending || key, '探索资格');
          })
          .join('');
      const facts = ['variables', 'quests', 'manual', 'counters', 'explorations']
        .map((field) =>
          Object.entries(f[field])
            .map(([k, v]) => info(k, conditionValue(v)))
            .join('')
        )
        .join('');
      return (
        heading(
          q.phase === 'run'
            ? '第 ' + q.run + ' 局 · 局内'
            : '局外' + (q.run ? ' · 已结束 ' + q.run + ' 局' : ''),
          close()
        ) +
        note(profile?.name || '从零开始') +
        row(subject('actor', '角色'), subject('object', '装备')) +
        (tracks ? section('等级与经验', tracks) : '') +
        section('资源余额', stock || note('暂无资源。'), ib('walkAct', '手动干预', 'sliders')) +
        (gear ? section('装备、能力与资格', gear) : '') +
        (attributes ? section('当前属性', attributes) : '') +
        (facts ? section('状态与判断', facts) : '') +
        btn('walkRespec', '洗点与重置', 'reset', e.item?.id || '', 'pg-wide')
      );
    }
    function pathPanel(s, p, n) {
      const a = e.a;
      const ready = p.state === true && p.affordable && !s.absent;
      const reason = s.absent ? P.explain(a, s, p) : '';
      const label =
        p.path.mode === 'external'
          ? '模拟外部授予'
          : p.costs.some((c) => c.amount > 0)
            ? '支付并' + (s.obtained ? '升级' : '取得')
            : s.obtained
              ? '提升一级'
              : '取得';
      const command = s.blocked
        ? btn('walkSwap', '预览改选', 'route', p.path.id, 'pg-wide')
        : btn(
            'walkTake',
            label,
            'play',
            p.path.id,
            'pg-wide' + (ready ? ' pg-primary' : ''),
            '',
            ready ? '' : 'disabled'
          );
      const badge =
        p.state === null
          ? '待确认'
          : !p.state
            ? '前置未满足'
            : !p.affordable
              ? p.costs.some((c) => c.pending)
                ? '成本待解析'
                : '有资格 · 资源不足'
              : '有资格';
      return section(
        p.path.name,
        info(P.modes[p.path.mode], badge) +
          (p.children.length ? conditions(a, p.children, s.blocked ? [] : p.pending) : note('无前置条件')) +
          costs(a, p.costs) +
          (p.path.notes ? note(p.path.notes) : '') +
          (reason ? note(reason, 'pg-warning') : '') +
          command
      );
    }
    function right() {
      const a = e.a,
        w = ui.walk,
        n = e.item;
      if (!n) {
        const available = e.nodes.filter((n) => quote(n).payable);
        return (
          heading('本图可取得 ' + available.length + ' 项', close()) +
          note('点选成长项查看条件和成本。') +
          available.map((n) => btn('jump', n.name, 'focus', n.id, 'pg-wide')).join('') +
          (w.choices.length
            ? section(
                '等待选择',
                w.choices
                  .map((r) =>
                    btn('jump', a.caption('growthItems', r.id) + ' · ' + r.reason, 'focus', r.id, 'pg-wide')
                  )
                  .join('')
              )
            : '')
        );
      }
      const s = quote(n);
      const title = heading(n.name, close());
      if (s.error) return title + note(s.error, 'pg-warning');
      const decision = w.choices.find((r) => r.id === n.id);
      const guard = a.activePath(n.id),
        active = guard && s.obtained ? P.evaluatePath(a, guard, w.facts) : null;
      const data =
        info(a.subjectName(s.subject), e.nodeState(n).text) +
        (s.obtained
          ? note(
              '当前 ' +
                s.level +
                ' 级 · ' +
                (s.active === null ? '生效条件待确认' : s.active ? '生效中' : '暂时失效')
            )
          : '') +
        (decision ? note(decision.reason, 'pg-warning') : '') +
        (s.blocked
          ? note(P.explain(a, s, s.paths[0]), 'pg-warning') +
            s.exclusive
              .flatMap((v) => v.chosen)
              .map((r) => btn('jump', r.name, 'focus', r.id, 'pg-wide pg-flat'))
              .join('')
          : '');
      const detail = s.reached ? '' : s.paths.map((p) => pathPanel(s, p, n)).join('');
      const lv = s.reached ? s.level : s.level + 1;
      let effects = '';
      try {
        effects = P.atLevel(a, n.id, lv, { design: true })
          .effects(n.id)
          .map((r) => note(e.effectText(r, lv)))
          .join('');
      } catch (err) {
        effects = note(err.message, 'pg-warning');
      }
      const paid = w.state.book.paid
        .filter((r) => r.subject === s.subject && r.itemId === n.id)
        .flatMap((r) =>
          r.paid.map((c) =>
            note(r.level + ' 级 · ' + a.caption('items', c.id) + ' 原价 ' + c.base + '，实付 ' + c.amount)
          )
        )
        .join('');
      return (
        title +
        data +
        (active ? section('持续生效条件', conditions(a, active.children, active.pending)) : '') +
        detail +
        (effects ? section(s.reached ? '取得效果' : '第 ' + lv + ' 级效果', effects) : '') +
        (paid ? section('支付记录', paid) : '') +
        row(
          s.obtained ? btn('walkRespec', '洗点与重置', 'reset', n.id) : '',
          btn('walkGrant', '手动设级', 'sliders', n.id)
        )
      );
    }
    function bottom() {
      const w = ui.walk,
        a = e.a,
        history = w.log[w.cursor - 1],
        planned = w.plan;
      const mark = btn('walkMark', '存档点' + (w.marks.length ? ' ' + w.marks.length : ''), 'bookmark');
      const choices = w.choices
        .filter((r) => r.id)
        .map((r) =>
          btn('jump', a.caption('growthItems', r.id) + ' · ' + r.reason, 'focus', r.id, 'pg-wide pg-flat')
        )
        .join('');
      const progress = planned
        ? '<div class="pg-walk-plan">' +
          ib(
            'walkPlay',
            w.playing ? '暂停' : '播放方案',
            w.playing ? 'pause' : 'play',
            '',
            'pg-primary',
            w.next ? '' : 'disabled'
          ) +
          btn('walkNext', '下一步', 'right', '', '', '', w.next ? '' : 'disabled') +
          '<span class="pg-cut">' +
          esc(
            planned.name +
              ' · ' +
              w.position +
              '/' +
              (w.guide?.steps || a.steps(w.planId)).length +
              '　' +
              (w.next ? '下一步 ' + P.walkTitle(a, w.next) : '已完成')
          ) +
          '</span></div>'
        : '';
      const summary = w.error
        ? note(w.error, 'pg-warning')
        : history
          ? '<span class="pg-cut">' +
            esc(history.title + ' · ' + (history.events.at(-1)?.text || '无后续变化')) +
            '</span>'
          : note('点选成长项，查看取得途径。');
      return (
        '<div class="pg-walk-rail">' +
        progress +
        '<div class="pg-walk-history">' +
        ib('walkBack', '回退一步', 'undo', '', '', w.cursor ? '' : 'disabled') +
        ib('walkForward', '恢复一步', 'redo', '', '', w.cursor < w.log.length ? '' : 'disabled') +
        btn('walkHistory', '第 ' + w.cursor + ' 步', 'list', '', 'pg-flat', '查看走查历史') +
        summary +
        '</div>' +
        (choices ? '<div class="pg-walk-choices">' + choices + '</div>' : '') +
        '<div class="pg-walk-buttons">' +
        select(
          'walkMode',
          '推进方式',
          [
            ['action', '按操作'],
            ['effect', '按效果']
          ],
          w.detail ? 'effect' : 'action'
        ) +
        mark +
        btn('walkSave', '保存记录', 'bookmark') +
        ib('walkReset', '重新开始', 'reset') +
        ib('walkRecheck', '重新检查自动取得', 'inspect') +
        '</div></div>'
      );
    }
    e.top.unshift(() => btn('walk', '走查', 'walk', '', 'pg-walk-launch', '开始成长走查'));
    e.chrome = () => {
      if (!ui.walk) return chrome();
      const w = ui.walk,
        run = w.state.phase === 'run';
      e.area.classList.add('pg-walking');
      e.bar.classList.add('pg-walking');
      e.bar.innerHTML =
        btn('walkLeave', '退出走查', 'back', '', 'pg-walk-mode', '退出走查') +
        (w.changed ? '<span class="ia-run-version" title="设计已更新，当前显示原结果">原版本</span>' + btn('walkLatest', '用最新设计重跑', 'walk') : '') +
        '<select class="pg-switch" aria-label="切换成长图" data-field="graph">' +
        options(pairs(e.d.growthGraphs), ui.graphId) +
        '</select>' +
        btn('walkLaunch', '换起点', 'route', '', 'pg-walk-mode', '更换走查起点') +
        '<span class="pg-spacer"></span>' +
        btn('walkAct', '手动干预', 'sliders', '', 'pg-walk-mode', '手动干预') +
        btn(
          run ? 'walkEnd' : 'walkStart',
          run ? '结算' : '开始新局',
          run ? 'cases' : 'play',
          '',
          'pg-primary pg-walk-start'
        );
      e.toolbar.innerHTML = '';
      e.status.innerHTML =
        btn('left', '进度', 'panelL', '', 'pg-mobile') +
        '<select class="pg-walk-small" aria-label="切换成长图" data-field="walkGraph">' +
        options(pairs(e.d.growthGraphs), ui.graphId) +
        '</select>' +
        ib('walkAct', '手动干预', 'sliders', '', 'pg-walk-small') +
        btn('walkHistory', '走查历史', 'list', '', 'pg-walk-log') +
        '<span class="pg-spacer"></span>' +
        ib('zoom', '缩小', 'minus', '0.8') +
        ib('zoom', '放大', 'add', '1.25') +
        ib('fit', '显示整张成长图', 'fit') +
        btn('right', '途径', 'panelR', '', 'pg-mobile');
    };
    e.library = () => {
      if (ui.walk) e.left.innerHTML = left();
      else library();
    };
    e.renderInspector = () => {
      if (!ui.walk) return inspector?.();
      e.right.innerHTML = right();
      return true;
    };
    e.extras.push(() => {
      if (!ui.walk) return;
      e.toolbar.hidden = true;
      e.bottom.hidden = false;
      e.bottom.innerHTML = bottom();
    });
    e.fields.walkGraph = e.fields.graph;
    actions.walkStat = (key) => {
      const v = ui.walk.facts.stats.results.get(key);
      if (v) dialog(key + ' · 属性计算', calculation(v));
    };
    e.walkRecordInfo = (r) => {
      const last = r.snapshots.at(-1),
        lookup = (k, id) => r.bindings.find((b) => b.kind === k && b.key === id)?.name || id;
      return (
        info('完成步骤', r.log.length) +
        info('总局数', r.state.run) +
        Object.entries(last.balances)
          .map(([id, v]) => info(lookup('items', id), v))
          .join('') +
        Object.entries(last.levels)
          .map(([id, v]) => info(lookup('growthItems', id), v + ' 级'))
          .join('') +
        Object.entries(last.tracks)
          .map(([id, v]) => info(lookup('growthTracks', id), v.level + ' 级 · ' + v.total + ' 经验'))
          .join('') +
        Object.entries(last.attributes)
          .map(([key, v]) => info(key, v))
          .join('')
      );
    };
  });
})();
