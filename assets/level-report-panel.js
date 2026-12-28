'use strict';
(() => {
  const L = window.LD,
    { esc, $ } = K;
  const { btn, ib, select, primary, hook, fmt, note } = L;
  const tabs = { overview: '统计', curves: '节奏曲线', events: '事件位置', compare: '对照' };
  const legends = {
    path: '橙色段为暴露，蓝点为当前时刻。',
    heat: '颜色越深，停留越久。',
    exposure: '颜色越深，累计暴露越久。',
    uses: '圆点标出交互位置。',
    events: '圆点标出触发、通行与目标位置。',
    resources: '橙色为消耗，绿色为补充或物品变化。'
  };
  function install(e) {
    const { ui, actions, changes } = e;
    const active = () => ui.dock === 'reports';
    const saved = (id) => e.sc.d.runs.some((a) => a.id === id);
    const records = () => {
      const all = new Map((ui.trials || []).map((r) => [r.id, r]));
      for (const r of e.sc.d.runs) all.set(r.id, r);
      return [...all.values()].filter((a) => a.levelId === ui.levelId).sort((a, b) => b.time - a.time);
    };
    const lookup = (id) => records().find((a) => a.id === id);
    const main = () => lookup(ui.runView?.id);
    const selected = () => [main(), ...ui.runView.compare.map(lookup)].filter(Boolean);
    function remember(r) {
      if (saved(r.id)) return;
      ui.trials ??= [];
      if (!ui.trials.some((a) => a.id === r.id)) ui.trials.push(r);
    }
    const enter = (r) => {
      ui.runView = {
        id: r?.id || '',
        tab: 'overview',
        index: (r?.result.frames.length || 1) - 1,
        resource: 0,
        metric: 'coverage',
        map: 'path',
        subject: true,
        compare: []
      };
    };
    L.openRun = id => show(lookup(id));
    function show(r, resume) {
      remember(r);
      enter(r);
      ui.resumeTrial = resume;
      e.openDock('reports');
      requestAnimationFrame(() => {
        if (active()) e.fit([]);
      });
    }
    function currentRecord({ w, mode }) {
      const r = L.recordRun(w);
      r.mode = mode;
      if (mode !== 'route' && !r.inputs.some((a) => a.action.auto)) {
        r.journey = null;
        r.name = (mode === 'topology' ? '拓扑走查' : '自由走查') + ' · ' + r.model.name;
      }
      return r;
    }
    function fromWalk() {
      const p = ui.walk;
      if (!p) return;
      e.pauseWalk();
      const { w, mode } = p;
      const r = currentRecord(p);
      show(r, {
        id: r.id,
        updated: e.sc.level.updated,
        // The walk owns a snapshot. The resume guard tracks the project that opened it.
        source: e.host.get(),
        w,
        mode,
        view: p.view,
        rate: p.rate,
        showRanges: p.showRanges,
        trail: p.trail,
        follow: p.follow
      });
    }
    const open = actions.openDock;
    actions.openDock = (k) => {
      if (k === 'reports' && ui.walk) return fromWalk();
      open(k);
    };
    e.rememberRun = remember;
    e.openRun = show;
    hook(e, 'walkExtra', () => btn('walkReport', '报告', 'report'), 'html');
    const render = () => {
      e.renderDock();
      e.invalidate();
    };
    function label(r) {
      return (
        (saved(r.id) ? '已保存' : '临时') +
        ' · ' +
        r.name +
        ' · ' +
        L.seedText(r.seed) +
        ' · ' +
        new Date(r.time).toLocaleTimeString('zh-CN', { hour12: false })
      );
    }
    e.walkRecords = () => {
      const list = records().map((run) => {
        const time = new Date(run.time).toLocaleString('zh-CN', { hour12: false });
        const seed = run.seed == null || run.seed === '' ? '沿用生成器' : '种子 ' + run.seed;
        return { run, label: [time, seed, saved(run.id) ? '已保存' : '临时', run.name].join(' · ') };
      });
      if (ui.walk) {
        const run = currentRecord(ui.walk);
        if (run.levelId === ui.levelId) list.unshift({ run, label: '当前走查 · ' + run.name });
      }
      return list;
    };
    const menu = (list, extra = false) => [
      ...(extra ? [['', '添加对照记录']] : []),
      ...list.map((a) => [a.id, label(a)])
    ];
    function comparison(runs) {
      const list = records().filter((a) => !runs.some((r) => r.id === a.id));
      return (
        '<div class="ld-toolbar">' +
        (runs.length < 4 && list.length
          ? select('reportCompare', '添加对照记录', menu(list, true), '', '', true)
          : '') +
        runs
          .map((r, i) =>
            i
              ? btn(
                  'dropCompare',
                  String.fromCharCode(65 + i) + ' · ' + r.name,
                  'close',
                  r.id,
                  'ld-truncate',
                  '移出对照 · ' + label(r)
                )
              : ''
          )
          .join('') +
        '</div>' +
        L.compareRuns(runs)
      );
    }
    const resumable = (r) =>
      ui.resumeTrial?.id === r.id &&
      ui.resumeTrial.source === e.sc.s &&
      ui.resumeTrial.updated === e.sc.level.updated;
    function html() {
      let r = main();
      if (!r) {
        r = records()[0];
        if (r) enter(r);
        else
          return (
            '<div class="ld-toolbar">' +
            primary('walk', '开始走查', 'walk') +
            btn('cases', '执行用例', 'cases') +
            '</div>' +
            note('走查时点「报告」，或从验证结果查看一次推演。保存后可随工程重开。')
          );
      }
      const p = ui.runView,
        runList = p.tab === 'compare' ? selected() : [r];
      const frames = r.result.frames;
      const changed = saved(r.id);
      const f = L.historicalFloor(r, e.sc.floor.id);
      const options = r.floors.filter((a) => e.sc.d.floors.some((b) => b.id === a.live));
      const components = [
        select('reportRecord', '走查记录', menu(records()), r.id, '', true),
        !changed ? primary('saveReport', '保存记录', 'bookmark') : '',
        resumable(r) ? btn('resumeWalk', '返回走查', 'walk') : '',
        btn('reportCase', '转为用例', 'cases'),
        btn('cases', '验证用例', 'check'),
        changed ? ib('renameRun', 'text', '重命名记录') : '',
        ib('deleteRun', 'remove', changed ? '删除记录' : '丢弃临时结果', r.id, 'danger')
      ];
      const view = Object.entries(tabs)
        .map(([k, v]) => btn('reportTab', v, '', k, L.on(k === p.tab)))
        .join('');
      const switchMap = select('reportMap', '地图显示', Object.entries(L.reportMapModes), p.map, '', true);
      const resource =
        p.map === 'resources' && r.result.resources.length
          ? select(
              'reportResource',
              '资源',
              r.result.resources.map((a, i) => [String(i), a.name]),
              String(p.resource),
              '',
              true
            )
          : '';
      const floors =
        options.length > 1 || (!f && options.length)
          ? select(
              'reportFloor',
              '空间层',
              L.optional(
                options.map((a) => [a.live, a.name]),
                '选择空间层'
              ),
              e.sc.floor.id,
              '',
              true
            )
          : '';
      const info = [
        '设计推演',
        r.model.name,
        r.journey?.name || r.name,
        '种子 ' + L.seedText(r.seed),
        r.setup?.length ? r.setup.length + ' 项初始条件' : '',
        changed ? '历史轨迹叠加在当前底图' : '临时结果，关闭工程前请保存'
      ];
      const details =
        p.tab === 'compare'
          ? comparison(runList)
          : p.tab === 'curves'
            ? L.curves(r, p)
            : p.tab === 'events'
              ? L.ledger(r, p)
              : L.overview(r);
      return (
        '<div class="ld-toolbar ld-record-tools">' +
        components.join('') +
        '</div>' +
        note(info.filter(Boolean).join(' · ')) +
        '<div class="ld-toolbar ld-report-tabs">' +
        view +
        '<span class="ld-fill"></span>' +
        floors +
        switchMap +
        resource +
        '</div>' +
        '<div class="ld-report-time"><input type="range" name="reportTime" aria-label="轨迹时刻" min="0" max="' +
        (frames.length - 1) +
        '" value="' +
        p.index +
        '"><output class="ld-mono">' +
        fmt(frames[p.index].t, 2) +
        ' / ' +
        fmt(r.result.time, 2) +
        ' 秒</output></div>' +
        note(
          f
            ? legends[p.map] + (runList.length > 1 ? ' 虚线为对照轨迹。' : '')
            : '当前层与历史轨迹没有对应关系。'
        ) +
        details
      );
    }
    function save() {
      const record = main();
      L.request(
        saved(record.id) ? '重命名走查记录' : '保存走查记录',
        '记录名称',
        record.name,
        (name) => {
          if (saved(record.id))
            e.edit((d) => (d.runs.find((r) => r.id === record.id).name = name), '记录已更名', false);
          else {
            const copy = structuredClone({ ...record, name });
            for (const a of copy.floors) if (!e.sc.d.floors.some((f) => f.id === a.live)) a.live = '';
            L.records.runs.verify(copy);
            e.edit((d) => d.runs.unshift(copy), '已保存走查记录', false);
            ui.trials = ui.trials.filter((a) => a.id !== copy.id);
          }
        },
        'text',
        '保存当时的模型、方案、种子、操作和结果。之后修改关卡，可在「用例」中重跑。'
      );
    }
    function focus(live, point) {
      const p = ui.runView;
      if (live && live !== ui.floorId) {
        const f = e.sc.d.floors.find((a) => a.id === live);
        if (!f) return;
        if (f.levelId !== ui.levelId) {
          e.toast('目标在另一关卡，请在记录中查看当时的位置');
          return;
        }
        e.go(f.levelId, f.id, [], true);
        ui.runView = p;
        e.openDock('reports');
      }
      if (point) e.setPose({ x: point[0], y: point[1], z: Math.max(e.camera().z, 12 / e.sc.level.grid) });
      else e.fit([]);
      render();
    }
    function scrub(el) {
      const p = ui.runView,
        r = main();
      p.index = Number(el.value);
      delete p.log;
      const f = r.result.frames[p.index];
      el.nextElementSibling.textContent = fmt(f.t, 2) + ' / ' + fmt(r.result.time, 2) + ' 秒';
      e.invalidate();
    }
    e.docks.reports = {
      name: '报告',
      icon: 'report',
      height: 365,
      enter: () => {
        if (!main()) enter(records()[0]);
      },
      leave: () => {
        delete ui.resumeTrial;
      },
      html,
      mount: (root) => {
        const input = root.querySelector('[name=reportTime]');
        if (input) {
          input.oninput = () => scrub(input);
          input.onchange = () => {
            if (ui.runView.tab === 'curves') render();
          };
          input.onkeydown = (ev) => ev.stopPropagation();
        }
      }
    };
    Object.assign(actions, {
      reports: () => (ui.walk ? fromWalk() : e.openDock('reports')),
      walkReport: fromWalk,
      resumeWalk: () => {
        const a = ui.resumeTrial;
        if (a && resumable(main())) e.startWalk(a.mode, { ...a, walk: a.w });
      },
      saveReport: save,
      renameRun: save,
      deleteRun: (id) => {
        const permanent = saved(id),
          r = main();
        if (!confirm((permanent ? '删除记录' : '丢弃临时结果') + '「' + r.name + '」？')) return;
        ui.trials = (ui.trials || []).filter((a) => a.id !== id);
        if (permanent) e.edit((d) => (d.runs = d.runs.filter((a) => a.id !== id)), '已删除记录', false);
        enter(records()[0]);
        render();
      },
      reportCase: () => {
        const r = main(),
          v = L.caseFromRun(
            r,
            r.journey && (r.result.finished || r.result.exited) && r.inputs.every((a) => a.action?.auto)
          );
        if (!e.players().some((a) => a.id === v.playerId)) {
          v.playerId = '';
          (v.missing ??= []).push('玩家模型 · ' + r.model.name);
        }
        if (r.journey && !e.journeys().some((a) => a.id === v.journeyId)) {
          delete v.journeyId;
          (v.missing ??= []).push('路线方案 · ' + r.journey.name);
        }
        L.editCase(e, null, v);
      },
      reportTab: (k) => {
        ui.runView.tab = k;
        render();
      },
      dropCompare: (id) => {
        const p = ui.runView;
        p.compare = p.compare.filter((v) => v !== id);
        render();
      },
      reportEvent: (index) => {
        const r = main(),
          v = r.result,
          log = v.log[index],
          p = ui.runView;
        const i = v.frames.findIndex((a) => a.floorId === log.floorId && a.t >= log.t);
        p.index = i < 0 ? v.frames.length - 1 : i;
        p.log = +index;
        const to = r.floors.find((f) => f.id === log.floorId)?.live;
        if (!to) {
          e.toast('此记录对应的空间层已移除');
          render();
          return;
        }
        focus(to, log.p);
      }
    });
    Object.assign(changes, {
      reportRecord: (id) => {
        enter(lookup(id));
        render();
      },
      reportCompare: (id) => {
        if (id) ui.runView.compare.push(id);
        render();
      },
      reportFloor: (id) => {
        if (id) focus(id);
      },
      reportMap: (key) => {
        const p = ui.runView;
        p.map = key;
        delete p.log;
        if (['uses', 'events', 'resources'].includes(key)) p.tab = 'events';
        render();
      },
      reportResource: (key) => {
        ui.runView.resource = +key;
        render();
      },
      reportMetric: (v) => {
        ui.runView.metric = v;
        render();
      },
      reportSubject: (v) => {
        ui.runView.subject = v;
        render();
      }
    });
    hook(e, 'paintExtra', (g, c, opt) => {
      if (active() && main())
        L.paintReport(g, c, opt, e.sc, ui.runView, ui.runView.tab === 'compare' ? selected() : [main()]);
    });
    e.quickActions.reports = { label: '走查报告', icon: 'report' };
  }
  L.modules.push(install);
})();
