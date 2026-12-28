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
      input,
      numeric,
      check,
      pairs,
      form,
      dialog,
      bind,
      esc,
      stepForm,
      walkNone: none,
      walkOutcomes: outcomes
    } = P.ui;
  const lines = (events) =>
    '<ol class="pg-event-list">' +
    events.map((v) => '<li data-event="' + esc(v.type) + '">' + esc(v.text) + '</li>').join('') +
    '</ol>';
  const step = (a, r) => (r.kind === 'sync' ? '检查自动取得' : P.walkTitle(a, r));
  const trail = (history, live) =>
    history
      .map(
        (l, i) =>
          '<details class="pg-walk-entry" ' +
          (i === history.length - 1 ? 'open' : '') +
          '><summary>' +
          esc(
            [i + 1 + '', l.run ? '第 ' + l.run + ' 局' : '局外', l.manual ? '手动干预' : '', l.title]
              .filter(Boolean)
              .join(' · ')
          ) +
          '</summary>' +
          lines(l.events) +
          (live ? btn('go', '回到这一步', 'undo', String(i + 1), 'pg-flat') : '') +
          '</details>'
      )
      .join('');
  P.ui.walkLines = lines;
  P.modules.push((e) => {
    const { ui, host, actions, fields } = e;
    let timer,
      writing = false;
    function stop() {
      K.playback?.end(stop);
      clearTimeout(timer);
      if (ui.walk) ui.walk.playing = false;
    }
    function refresh() {
      if (!ui.walk) return;
      const w = ui.walk,
        a = e.a.root || e.a;
      w.facts = P.facts(a, w.state);
      w.quotes = new Map();
      w.next = (w.guide?.steps || a.steps(w.planId))[w.position];
      w.plan = w.guide || a.growthPlans.get(w.planId);
      e.refreshCards();
    }
    function update(id = '') {
      refresh();
      if (id && e.a.growthItems.has(id)) {
        const n = e.a.growthItems.get(id);
        if (n.graphId !== ui.graphId) e.open(n.graphId, [id], true);
        else e.focus([id], true);
      } else e.render();
    }
    function enter(options) {
      const a = e.a.root || e.a;
      const w = P.newWalk(a, options);
      w.start = { profileId: options.profileId, planId: options.planId };
      if (options.guide) w.guide = options.guide;
      stop();
      e.cancel();
      host.dismiss();
      ui.tierId = ui.link = ui.placing = '';
      ui.view = 'graph';
      ui.walk = w;
      ui.tool = 'select';
      e.sync();
      let pick = e.item;
      if (w.next?.kind === 'take') pick = a.growthItems.get(a.growthPaths.get(w.next.targetId)?.itemId);
      if (!pick)
        pick =
          e.nodes.find((n) => {
            try {
              const result = P.quote(a, w.state, n, w.facts);
              return result.state === true && !result.reached;
            } catch {
              return false;
            }
          }) || e.nodes[0];
      update(pick?.id);
      e.fit?.(false);
    }
    function exit() {
      stop();
      delete ui.walk;
      e.area.classList.remove('pg-walking');
      e.bottom.replaceChildren();
      e.bottom.hidden = true;
      e.bar.classList.remove('pg-walking');
      e.cancel();
      host.dismiss();
      e.draw();
      e.refreshCards();
    }
    function launch(mode = 'profile', selected = '') {
      stop();
      let focus = selected;
      const f = form(
        ui.walk ? '更换走查起点' : '成长走查',
        select(
          'source',
          '走查方式',
          [
            ['profile', '自由走查'],
            ['plan', '按方案走查'],
            ...(!ui.walk ? [['target', '按目标找路线']] : []),
            ['record', '从历史结果继续']
          ],
          mode
        ) +
          '<div class="pg-sim-fields"></div>' +
          row(btn('design', '走查设计', 'sliders'), btn('history', '已保存记录', 'list')) +
          note(
            ui.walk
              ? '开始后会替换本次走查及临时存档点。已保存的记录不受影响。'
              : '模拟取得、支付与结算。只有主动保存的记录会写入工程。'
          ),
        (v) => {
          try {
            if (v.source === 'target') {
              e.openVerify('routes', { profileId: v.key });
              return;
            }
            if (v.source !== 'profile' && !v.key)
              return v.source === 'record' ? '请先保存走查记录' : '请先添加走查方案';
            const a = e.a.root || e.a;
            const options =
              v.source === 'record'
                ? { state: P.resumeWalk(a, a.growthRuns.get(v.key)) }
                : v.source === 'profile'
                  ? { profileId: v.key }
                  : { planId: v.key };
            enter(options);
          } catch (err) {
            return err.message;
          }
        },
        '开始走查'
      );
      f.closest('dialog').classList.add('pg-sim-launch');
      const box = f.querySelector('.pg-sim-fields');
      function draw() {
        const m = f.elements.source.value === 'target' ? 'profile' : f.elements.source.value,
          a = e.a.root || e.a;
        const list = m === 'profile' ? a.d.growthProfiles : m === 'plan' ? a.d.growthPlans : a.d.growthRuns;
        const key = focus && list.some((r) => r.id === focus) ? focus : list[0]?.id || '';
        box.innerHTML =
          select(
            'key',
            m === 'profile' ? '走查起点' : m === 'plan' ? '执行方案' : '走查记录',
            m === 'profile'
              ? [...pairs(list), ['', '从零开始']]
              : list.length
                ? pairs(list)
                : [['', '暂无记录']],
            key
          ) + '<div data-description></div>';
        function description() {
          const id = f.elements.key.value;
          focus = id;
          const rows = m === 'plan' ? a.steps(id) : m === 'profile' ? a.seeds(id) : [];
          const profile =
            m === 'plan' ? a.growthProfiles.get(a.growthPlans.get(id)?.profileId) : a.growthProfiles.get(id);
          const lead =
            m === 'plan'
              ? note('起点 · ' + (profile?.name || '从零开始'))
              : m === 'profile' && profile
                ? note([profile.actorId, profile.objectId].filter(Boolean).map(a.subjectName).join(' · '))
                : '';
          box.querySelector('[data-description]').innerHTML =
            lead +
            (m === 'record' && id
              ? note('从第 ' + a.growthRuns.get(id).log.length + ' 步的结果继续，保留原记录。')
              : '') +
            (rows.length
              ? lines(
                  rows.map((r) => ({
                    type: r.kind,
                    text: (r.scope === 'carry' ? '带入 · ' : r.scope === 'run' ? '局内 · ' : '') + step(a, r)
                  }))
                )
              : '');
        }
        f.elements.key.onchange = description;
        description();
      }
      f.elements.source.onchange = () => {
        focus = '';
        f.querySelector('[type=submit]').textContent =
          f.elements.source.value === 'target' ? '选择目标' : '开始走查';
        draw();
      };
      bind(f, {
        design: () =>
          e.manageWalk(f.elements.source.value === 'plan' ? 'growthPlans' : 'growthProfiles', draw),
        history: () => e.manageWalk('growthRuns', draw)
      });
      draw();
    }
    function accepted(result, plan = false) {
      const w = ui.walk;
      P.commitWalk(w, result, plan);
      const action = result.log.action;
      const id =
        action.kind === 'take'
          ? e.a.growthPaths.get(action.targetId)?.itemId
          : action.kind === 'swap'
            ? e.a.growthPaths.get(action.pathId)?.itemId
            : '';
      update(id);
      if (P.ui.narrow()) host.dismiss();
    }
    function preview(action, plan = false, running = false) {
      const w = ui.walk,
        a = e.a.root || e.a;
      const result = P.propose(a, w.state, action, { frames: w.detail });
      if (!result.ok) {
        stop();
        update();
        dialog(
          '操作未执行',
          note(result.reason, 'pg-warning') +
            note('进度、余额和领取记录保持不变。') +
            (result.events.length ? heading('尝试过程') + lines(result.events) : '')
        );
        return;
      }
      if (running && !w.detail && !result.confirmation) {
        accepted(result, plan);
        if (w.next) {
          timer = setTimeout(() => next(true), 650);
        } else {
          stop();
          update();
        }
        return;
      }
      stop();
      update();
      const frames = result.frames;
      const detail = w.detail && frames.length > 1;
      const f = form(
        step(a, action),
        (plan ? note('方案第 ' + (w.position + 1) + ' 步') : '') +
          (detail ? '<div data-frame></div>' : lines(result.events)) +
          (result.manual ? note('这一步会标为手动干预，不能作为路线可达的依据。', 'pg-warning') : ''),
        () => {
          accepted(result, plan);
        },
        action.kind === 'end'
          ? '确认结算'
          : action.kind === 'swap'
            ? '确认改选'
            : result.events.some((v) => v.type === 'payment' && v.amount < 0)
              ? '确认支付'
              : '确认操作'
      );
      f.closest('dialog').classList.add('pg-walk-preview');
      if (!detail) return;
      let pos = 0;
      const root = f.querySelector('[data-frame]');
      function draw() {
        root.innerHTML =
          row(
            ib('before', '上一个效果', 'left', '', '', pos ? '' : 'disabled'),
            '<strong>' + esc('效果 ' + (pos + 1) + ' / ' + frames.length) + '</strong>',
            btn('after', '下一个效果', 'right', '', '', '', pos === frames.length - 1 ? 'disabled' : '')
          ) + lines(result.events.slice(0, pos + 1));
        f.querySelector('[type=submit]').disabled = pos !== frames.length - 1;
        root.lastElementChild.lastElementChild?.scrollIntoView({ block: 'nearest' });
      }
      bind(root, {
        before: () => {
          pos--;
          draw();
        },
        after: () => {
          pos++;
          draw();
        }
      });
      draw();
    }
    function next(running = false) {
      const w = ui.walk;
      if (!w?.next) {
        stop();
        return;
      }
      preview(w.next, true, running);
    }
    function marks() {
      stop();
      const w = ui.walk;
      const f = form(
        '走查存档点',
        input('name', '存档点名称', '第 ' + w.cursor + ' 步', 'text', '', 'required') +
          (w.marks.length
            ? heading('返回到') +
              w.marks
                .map((m, i) =>
                  btn('restore', m.name + ' · 第 ' + m.cursor + ' 步', 'undo', String(i), 'pg-wide')
                )
                .join('')
            : note('返回后可以另选路线或结局。存档点仅用于本次走查。')),
        (v) => {
          if (!P.valid(v.name)) return '请填写存档点名称';
          P.markWalk(w, v.name.trim());
          update();
        },
        '创建存档点'
      );
      bind(f, {
        restore: (i) => {
          P.restoreWalk(w, Number(i));
          update();
          f.closest('dialog').close();
        }
      });
    }
    function history() {
      stop();
      const w = ui.walk;
      const d = dialog(
        '走查历史',
        row(btn('go', '回到起点', 'back', '0'), btn('save', '保存记录', 'bookmark')) + trail(w.log, true)
      );
      bind(d, {
        go: (i) => {
          P.walkTo(w, Number(i));
          update();
          d.close();
        },
        save: () => {
          d.close();
          save();
        }
      });
    }
    function staleReason() {
      const current = host.get();
      const describe = (key, before, after) => {
        if (!before || !after || JSON.stringify(before) === JSON.stringify(after)) return;
        const at = before.findIndex((r, i) => JSON.stringify(r) !== JSON.stringify(after[i]));
        const row = at < 0 ? after[before.length] : before[at];
        const label = window.WorkspaceIO.labels[key] || '走查输入';
        return row?.title || row?.name ? label + '「' + (row.title || row.name) + '」' : label;
      };
      const source = { ...e.s.progression, ...e.s.levelDesign, items: e.s.items, groups: e.s.groups };
      const live = { ...current.progression, ...current.levelDesign, items: current.items, groups: current.groups };
      for (const key of Object.keys(source)) {
        if (key === 'growthRuns' || key === 'runs' || !Array.isArray(source[key])) continue;
        const name = describe(key, source[key], live[key]);
        if (name) return name + '已变化。请用最新设计重跑后再保存。';
      }
      return '走查输入已变化。请用最新设计重跑后再保存。';
    }
    function save() {
      stop();
      const w = ui.walk;
      form(
        '保存走查记录',
        input(
          'name',
          '记录名称',
          (w.plan?.name || e.graph?.name || '成长走查') + ' · ' + w.cursor + ' 步',
          'text',
          '',
          'required autofocus'
        ) + note('保留起点、已执行步骤和当前结果。以后更改规则不会重算这份记录。'),
        (v) => {
          if (w.changed) return staleReason();
          if (!P.valid(v.name)) return '请填写记录名称';
          let error;
          try {
            writing = true;
            const record = P.archiveWalk(e.a, w, v.name.trim());
            error = e.saveDefinition('growthRuns', record);
          } catch (err) {
            error = err.message;
          } finally {
            writing = false;
          }
          if (error) return error;
          e.toast('走查记录已保存');
          w.saved = w.state;
          update();
        },
        '保存'
      );
    }
    P.openRun = showRecord;
    function showRecord(id) {
      const r = e.a.growthRuns.get(id);
      if (!r) return;
      const d = dialog(
        r.name,
        heading('当时的结果', btn('resume', '从结果继续', 'play')) + e.walkRecordInfo(r) + trail(r.log)
      );
      bind(d, {
        resume: () => {
          try {
            const state = P.resumeWalk(e.a, r);
            for (const el of document.querySelectorAll(
              'dialog.pg-sim-manager,dialog.pg-sim-launch,dialog.pg-verify'
            ))
              el.close();
            d.close();
            enter({ state });
          } catch (err) {
            dialog('暂时无法继续', note(err.message, 'pg-warning'));
          }
        }
      });
    }
    function change(opts = {}) {
      stop();
      const { kind = 'balance', ...extra } = opts;
      stepForm(
        e.a,
        {
          title: '手动干预',
          label: '预览变化',
          quick: true,
          kinds: [...Object.keys(P.openings), 'remove', 'event'],
          values: { kind, ...extra }
        },
        (r) => {
          preview(r);
        }
      );
    }
    function deploy() {
      stop();
      const a = e.a,
        w = ui.walk,
        q = w.state;
      let config;
      try {
        config = P.loadout(a, q);
      } catch (err) {
        return dialog('出发配置', note(err.message, 'pg-warning'));
      }
      const carried = config.carry;
      const slots = [],
        skills = [...new Set(Object.values(q.book.abilities).flatMap((v) => Object.keys(v)))];
      const qty = (kind, values) =>
        Object.entries(values)
          .filter(([, v]) => v > 0)
          .map(([id, n]) => {
            slots.push({ kind, capsuleId: id });
            const value = carried
              .filter((v) => v.capsuleId === id && v.kind === kind)
              .reduce((s, v) => s + v.amount, 0);
            return numeric(
              'qty' + slots.length,
              a.caption('items', id) + ' · 可带 ' + n,
              Math.min(n, value),
              0,
              n
            );
          })
          .join('');
      const assets = qty('balance', q.book.balances) + qty('holding', q.book.holdings);
      const choices = [
        ...a.growthSubjects.keys(),
        ...[q.actorId, q.objectId].filter((id) => id.startsWith('@'))
      ];
      form(
        '第 ' + (q.run + 1) + ' 局 · 出发配置',
        heading('角色与装备') +
          choices.map((id) => check('members', a.subjectName(id), config.members.includes(id), id)).join('') +
          (assets ? heading('资源与持有装备') + assets : '') +
          (skills.length
            ? heading('携带能力') +
              skills
                .map((id) =>
                  check(
                    'ability',
                    a.caption('items', id),
                    carried.some((r) => r.kind === 'ability' && r.capsuleId === id),
                    id
                  )
                )
                .join('')
            : '') +
          note('未带入的物资留在局外。全局科技自动继承。'),
        (v, action, data) => {
          const members = data.getAll('members');
          const carry = slots
            .map((r, i) => ({ ...r, amount: Number(v['qty' + (i + 1)]) }))
            .filter((r) => r.amount);
          for (const capsuleId of data.getAll('ability'))
            carry.push({ kind: 'ability', capsuleId, amount: 1 });
          const result = P.propose(a, q, { kind: 'start', members, carry });
          if (!result.ok) return result.reason;
          accepted(result, ui.walk.next?.kind === 'start');
        },
        '开始新局'
      );
    }
    function settle() {
      stop();
      const w = ui.walk,
        a = e.a;
      let result;
      const f = form(
        '第 ' + w.state.run + ' 局 · 结算预览',
        select('outcome', '本局结局', outcomes(a), 'success') + '<div data-summary></div>',
        () => {
          if (!result?.ok) return result?.reason || '无法结算';
          accepted(result, w.next?.kind === 'end');
        },
        '确认结算'
      );
      const show = () => {
        result = P.propose(a, w.state, { kind: 'end', outcome: f.elements.outcome.value });
        f.querySelector('[data-summary]').innerHTML = result.ok
          ? lines(result.events)
          : note(result.reason, 'pg-warning');
        f.querySelector('[type=submit]').disabled = !result.ok;
      };
      f.elements.outcome.onchange = show;
      show();
    }
    function respec(id) {
      stop();
      stepForm(
        e.a,
        {
          title: '洗点与重置',
          kinds: ['respec', 'reset'],
          values: { kind: 'respec', scope: id ? 'level' : 'graph', targetId: id || ui.graphId },
          label: '预览变化'
        },
        (r) => {
          preview(r);
        }
      );
    }
    function swap(id) {
      stop();
      const p = e.a.growthPaths.get(id),
        n = e.a.growthItems.get(p.itemId);
      const selected = [...new Set(P.limits(e.a, n, ui.walk.facts).flatMap((l) => l.chosen))];
      form(
        '改选为' + n.name,
        select('targetId', '退出路线', pairs(selected), selected[0]?.id) +
          select('ruleId', '洗点规则', none(pairs(e.d.growthRespecs), '免费 · 保护后续进度'), ''),
        (v) => {
          preview({ kind: 'swap', ...v, pathId: id });
        },
        '预览改选'
      );
    }
    function leave() {
      stop();
      const w = ui.walk;
      if (w.cursor && w.saved !== w.state)
        form(
          '结束走查',
          note('尚未保存当前结果。退出后会清除本次步骤和临时存档点。'),
          (v, action) => {
            if (action === 'save') save();
            else exit();
          },
          [
            ['save', '保存记录'],
            ['exit', '退出走查']
          ]
        );
      else exit();
    }
    function timeline(by) {
      stop();
      const w = ui.walk,
        action = w.log[by < 0 ? w.cursor - 1 : w.cursor]?.action;
      if (!P.walkTo(w, w.cursor + by)) return;
      const key =
        action?.kind === 'swap'
          ? by < 0
            ? action.targetId
            : e.a.growthPaths.get(action.pathId)?.itemId
          : action?.kind === 'take'
            ? e.a.growthPaths.get(action.targetId)?.itemId
            : '';
      update(key);
    }
    Object.assign(actions, {
      walk: () => launch(),
      walkLaunch: () => launch(),
      walkLatest() {
        if (!confirm('按最新设计从起点走查？当前步骤和临时存档点会清空。')) return;
        const { profileId, planId } = ui.walk.start;
        exit();
        if ((planId && !e.a.growthPlans.has(planId)) || (profileId && !e.a.growthProfiles.has(profileId)))
          return launch();
        enter({ profileId, planId });
      },
      walkLeave: leave,
      walkMark: marks,
      walkHistory: history,
      walkSave: save,
      walkStart: deploy,
      walkEnd: settle,
      walkBack: () => timeline(-1),
      walkForward: () => timeline(1),
      walkNext: () => next(),
      walkPlay: () => {
        const w = ui.walk;
        if (w.playing) {
          stop();
          update();
          return;
        }
        K.playback?.start('progression', stop, update);
        w.playing = true;
        update();
        timer = setTimeout(() => next(true), 450);
      },
      walkReset: () => {
        stop();
        P.restartWalk(e.a, ui.walk);
        update();
      },
      walkAct: () => change(),
      walkPatch: (id, b) =>
        change({
          kind: b.dataset.kind || 'balance',
          capsuleId: id,
          amount: Number(b.dataset.gap || 1),
          operation: 'add'
        }),
      walkGrant: (id) =>
        change({
          kind: 'grantItem',
          targetId: id,
          amount: P.levelOf(e.a, ui.walk.state, e.a.growthItems.get(id)) || 1,
          operation: 'set'
        }),
      walkJudge: (key, b) => preview({ kind: 'manual', key, value: b.dataset.choice === 'yes' }),
      walkTake: (id) => preview({ kind: 'take', targetId: id }),
      walkRespec: respec,
      walkSwap: swap,
      walkGain: (id) => {
        const r = e.a.growthTracks.get(id);
        stepForm(
          e.a,
          {
            title: '提升进度',
            label: '预览变化',
            quick: true,
            kinds: r.mode === 'direct' ? ['advance'] : ['gainXp', 'advance'],
            values: { kind: r.mode === 'direct' ? 'advance' : 'gainXp', targetId: id, amount: 1 }
          },
          (r) => {
            preview(r);
          }
        );
      },
      walkRecheck: () => preview({ kind: 'sync' })
    });
    fields.walkSubject = (id) => {
      stop();
      const out = P.propose(e.a, ui.walk.state, { kind: 'switch', targetId: id });
      if (out.ok) accepted(out);
      else {
        e.toast(out.reason);
        update();
      }
    };
    fields.walkMode = (v) => {
      stop();
      ui.walk.detail = v === 'effect';
      update();
    };
    e.beforeChange.push(() => {
      if (ui.walk?.changed) {
        host.toast(staleReason());
        return false;
      }
      return !ui.walk || writing || !!document.querySelector('dialog.pg-sim-manager[open]');
    });
    e.syncs.push(refresh);
    e.leaves.push(stop);
    e.resets.push(() => {
      e.bottom.hidden = true;
      e.area.classList.remove('pg-walking');
      e.bar.classList.remove('pg-walking');
    });
    Object.assign(e, {
      enterWalk: enter,
      leaveWalk: exit,
      walkRefresh: refresh,
      walkPreview: preview,
      showWalkRecord: showRecord,
      walkPause: stop
    });
  });
})();
