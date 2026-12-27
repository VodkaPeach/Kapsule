'use strict';
(() => {
  const B = window.SB,
    { btn, ib, primary, select, check, pairs, row, note, heading, form, num, labNumber: show } = B,
    { esc } = K;
  const solo = (name, label, opts, value) => select(name, label, opts, value, '', true);
  const line = (label, value, tools = '') =>
    '<div class="sb-lab-line"><span>' +
    esc(label) +
    '</span><strong>' +
    esc(value ?? '—') +
    '</strong>' +
    tools +
    '</div>';
  const filterLog = (a) =>
    !['decision', 'exit', 'enter', 'nodeStart'].includes(a.kind) &&
    !(a.kind === 'step' && a.text.endsWith(' · 说明'));
  const list = (items, render, empty) => items.map(render).join('') || note(empty);
  const labModules = [];
  class Lab {
    constructor(e, selectId) {
      this.pause = this.pause.bind(this);
      this.e = e;
      this.planId = '';
      this.actorId = '';
      this.tab = 'live';
      this.speed = 1;
      this.amount = 1;
      this.unit = 'time';
      this.ranges = true;
      this.tracks = true;
      this.tabs = { live: '现场', objects: '布置', inputs: '输入序列' };
      this.actions = {};
      this.root = B.dialog('独立推演', '', 'sb-lab');
      const d = this.root,
        body = d.querySelector('.ld-content');
      body.innerHTML =
        '<div class="sb-lab-head"></div><div class="sb-lab-body"><main class="sb-lab-main"><div class="sb-lab-controls"></div><div class="sb-lab-scene" tabindex="0"></div><div class="sb-lab-caption"></div><div class="sb-lab-log"></div></main><aside><nav></nav><div class="sb-lab-side"></div></aside></div><div class="sb-lab-notice" role="status" hidden></div>';
      this.el = (key) => d.querySelector('.sb-lab-' + key);
      this.bind();
      const resize = new ResizeObserver(() => {
        if (this.root.open && this.draft) this.renderScene();
      });
      resize.observe(this.el('scene'));
      d.addEventListener('close', () => resize.disconnect());
      for (const install of labModules) install(this);
      const key = this.scenes().find((a) => a.id === selectId)?.id || this.scenes()[0]?.id;
      this.load(key ? B.readScene(e.d, key) : B.setupScene(e.s, e.plan.id));
    }
    scenes() {
      return B.planRows(this.e.d, 'behaviorScenes', this.e.plan.id);
    }
    load(draft) {
      this.draft = draft;
      this.dirty = false;
      this.actorId = draft.objects.find(B.isActor)?.id || '';
      this.planId = '';
      this.restart();
    }
    changed() {
      this.dirty = true;
      this.restart();
    }
    restart() {
      this.pause();
      try {
        this.error = '';
        this.sim = new B.Simulation(this.e.s, this.draft, { history: 100, ...this.options, defer: true });
        this.attach?.();
        this.sim.advance(0);
      } catch (err) {
        this.error = err.message;
        this.sim = null;
      }
      this.render();
    }
    save(copy = false) {
      let id;
      if (
        !this.e.edit((d) => {
          id = B.saveScene(d, this.draft, copy);
        })
      )
        return this.notify('没有保存。请检查场景中的引用、参数和输入。');
      if (!B.find(this.e.d.behaviorScenes, id)) return;
      if (copy) this.load(B.readScene(this.e.d, id));
      else {
        this.dirty = false;
        this.render();
      }
      this.notify(copy ? '已另存场景副本' : '场景已写入工程');
    }
    confirmChange(fn) {
      if (!this.dirty) return fn();
      form(
        '保留场景修改？',
        note('「' + this.draft.scene.name + '」还有未保存的布置或输入。'),
        (_, cmd) => {
          if (cmd === 'save') {
            this.save();
            if (this.dirty) return '请先修正场景';
          }
          fn();
        },
        [
          ['save', '保存后继续'],
          ['discard', '丢弃修改']
        ]
      );
    }
    notify(text) {
      const box = this.el('notice');
      box.hidden = false;
      box.textContent = text;
      clearTimeout(this.hint);
      this.hint = setTimeout(() => {
        box.hidden = true;
      }, 3000);
    }
    move(id, x, y, angle) {
      this.inject({
        receiverId: id,
        kind: 'position',
        name: '移动 ' + this.sim.actor(id).name,
        x: +x.toFixed(3),
        y: +y.toFixed(3),
        angle
      });
    }
    inject(inputs) {
      if (!this.sim) return this.error;
      this.beforeEdit?.();
      this.sim.inject(inputs);
      this.sim.advance(0);
      this.render();
    }
    pause() {
      K.playback?.end(this.pause);
      this.playing = false;
      cancelAnimationFrame(this.frame);
    }
    play() {
      if (!this.sim || this.sim.q.stop || this.sim.q.pending) return;
      this.beforeEdit?.();
      K.playback?.start('behavior', this.pause, () => this.render());
      this.playing = true;
      let last = performance.now();
      const loop = (time) => {
        if (!this.playing || !this.root.open) return;
        if (time - last >= 45) {
          this.sim.advance(Math.min(0.2, (time - last) / 1000) * this.speed);
          last = time;
          if (this.sim.paused || this.sim.q.stop || this.sim.q.pending) this.pause();
          this.render(true);
        }
        if (this.playing) this.frame = requestAnimationFrame(loop);
      };
      this.frame = requestAnimationFrame(loop);
      this.render();
    }
    active() {
      const o = this.sim?.actor(this.actorId) || this.sim?.q.actors[0];
      const r = o && (this.sim.run(o, this.planId) || o.runs[0]);
      return { o, r };
    }
    set(key, html) {
      const root = this.el(key);
      if (root._sbHtml === html) return;
      const top = root.scrollTop,
        left = root.scrollLeft,
        active = document.activeElement;
      const match = root.contains(active) && active.name;
      root._sbHtml = html;
      root.innerHTML = html;
      if (match)
        Array.from(root.querySelectorAll('[name]'))
          .find((v) => v.name === match)
          ?.focus({ preventScroll: true });
      root.scrollLeft = left;
      root.scrollTop = top;
    }
    renderScene() {
      const { o, r } = this.active();
      const space = this.sim?.scene.mode === 'space';
      this.set(
        'scene',
        !this.sim ? note(this.error) : this.sceneView?.() || (space ? B.labMap(this) : B.labLogic(this, o, r))
      );
    }
    renderHead() {
      const scene = this.draft.scene,
        known = this.scenes().some((a) => a.id === scene.id);
      const entries = [...(!known ? [[scene.id, scene.name + '（临时）']] : []), ...pairs(this.scenes())];
      this.set(
        'head',
        solo('scene', '测试场景', entries, scene.id) +
          btn('setup', '场景设置', 'sliders') +
          ib('addScene', 'add', '新建测试场景') +
          ib('copyScene', 'copy', '复制测试场景') +
          (known ? ib('deleteScene', 'remove', '删除测试场景') : '') +
          B.fill +
          primary('saveScene', this.dirty ? '保存修改' : '保存场景', 'check')
      );
    }
    renderControls(tick) {
      if (this.reportVisible?.()) {
        this.set(
          'controls',
          heading(
            '验证结果',
            btn('verifyTab', '返回用例', 'left', 'cases') + btn('verifyTab', '批量实验', 'multi', 'batch')
          )
        );
        return;
      }
      const sim = this.sim;
      if (!sim) {
        this.set('controls', note('请修正右侧标出的场景输入。'));
        return;
      }
      const markup =
        '<output class="sb-lab-time"></output>' +
        primary(
          this.playing ? 'pause' : 'play',
          this.playing ? '暂停' : '播放',
          this.playing ? 'pause' : 'play'
        ) +
        ib('restart', 'reset', '重启推演') +
        ib('back', 'undo', '回退一步') +
        solo(
          'speed',
          '播放倍速',
          Array.from(new Set([0.25, 0.5, 1, 2, 4, 8, 16, this.speed]))
            .map((v) => [v + '', v + '×'])
            .concat([['custom', '自定义']]),
          this.speed + ''
        ) +
        '<span class="sb-lab-spacer"></span>' +
        solo('unit', '单步类型', Object.entries(B.stepUnits), this.unit) +
        (this.unit === 'time'
          ? '<label class="sb-lab-amount"><input name="amount" type="number" step="any" min="0.001" aria-label="推进秒数" value="' +
            this.amount +
            '">秒</label>'
          : '') +
        btn('step', '单步', 'right');
      if (!tick || !this.playing) this.set('controls', markup);
      this.el('time').textContent = sim.q.time.toFixed(2) + ' s';
    }
    render(tick = false) {
      const sim = this.sim,
        { o, r } = this.active(),
        scene = this.draft.scene;
      if (o) this.actorId = o.id;
      if (r) this.planId = r.id;
      if (!tick) this.renderHead();
      this.renderControls(tick);
      this.renderScene();
      const pending = sim?.q.pending,
        stop = sim?.q.stop;
      let caption = '';
      if (pending)
        caption =
          '<strong>' +
          esc(pending.question) +
          '</strong>' +
          primary('yes', pending.kind === 'step' ? '成功' : '成立') +
          btn('no', pending.kind === 'step' ? '失败' : '不成立') +
          (pending.kind === 'step' ? btn('custom', '其他结果') : '');
      else if (stop)
        caption =
          '<span class="sb-lab-stop">' + esc(stop.reason) + '</span>' + btn('restart', '重新开始', 'reset');
      else if (sim)
        caption =
          this.caption?.() ||
          (scene.mode === 'space'
            ? check('ranges', '范围与记忆', this.ranges) +
              check('tracks', '轨迹', this.tracks) +
              '<small>' +
              esc(scene.width || 32) +
              ' × ' +
              esc(scene.height || 18) +
              ' ' +
              esc(scene.unit || '米') +
              ' · 拖动对象或用方向键移动玩家</small>'
            : '<small>纯逻辑 · 种子 ' + esc(sim.q.seed) + ' · 第 ' + sim.q.round + ' 轮</small>') +
            B.fill +
            btn('send', '注入事件', 'event');
      this.root.classList.toggle('sb-show-report', !!this.reportVisible?.());
      this.set(
        'caption',
        (sim?.paused ? '<strong class="sb-paused">断点 · ' + esc(sim.paused.name) + '</strong>' : '') + caption
      );
      this.renderLog();
      const nav = this.root.querySelector('aside nav'),
        tabs = Object.entries(this.tabs)
          .map(([k, v]) => btn('tab', v, '', k, 'sb-plain ' + B.on(this.tab === k)))
          .join('');
      if (nav._markup !== tabs) {
        nav.innerHTML = tabs;
        nav._markup = tabs;
      }
      if (!tick || (this.tab !== 'objects' && this.tab !== 'inputs'))
        this.set(
          'side',
          this.side?.() ??
            (this.tab === 'objects' ? this.objects() : this.tab === 'inputs' ? this.signals() : this.live(o, r))
        );
      this.renderExtra?.();
    }
    renderLog() {
      const entries = this.sim?.log.filter(filterLog).slice(-35).reverse() || [];
      this.set(
        'log',
        heading('执行记录', this.logTools?.() || '') +
          list(
            entries,
            (a) =>
              '<div class="sb-log-line"><time>' +
              show(a.time) +
              ' s</time><small>' +
              esc(this.sim.actor(a.actor)?.name || '推演') +
              '</small><span>' +
              (a.manual ? '手动 · ' : '') +
              esc(a.text) +
              '</span></div>',
            '播放或发送事件后，这里会列出判断和转换。'
          )
      );
    }
    live(o, r) {
      const sim = this.sim;
      if (!sim) return note(this.error) + btn('tab', '检查输入', 'event', 'inputs');
      if (!o) return note('还没有可推演的主体。') + btn('addObject', '添加对象', 'add');
      const q = sim.q;
      const actors = solo('object', '查看对象', pairs(q.actors), o.id);
      const plan = r ? sim.map.behaviorPlans.get(r.id) : null;
      const plans = o.runs.map((a) => sim.map.behaviorPlans.get(a.id));
      const timers = q.timers.filter((t) => t.actor === o.id && t.plan === r?.id);
      const inputs = r ? sim.chart(r.main).inputs.filter((a) => a.kind !== 'event') : [];
      const current =
        r?.path.map((a) => sim.map.states.get(a.at)?.name).join(' › ') || B.statuses[r?.tree.status] || '—';
      const location = scenePosition(o);
      const target = r?.target.known;
      return (
        actors +
        (plans.length > 1 ? solo('actorPlan', '查看行为', pairs(plans), r.id) : '') +
        (r
          ? line('当前状态', current) +
            line('行为', r.enabled ? r.blocked || plan.name : '已停用') +
            (r.path[0] ? line('停留时间', show(q.time - r.path[0].entered) + ' 秒') : '')
          : '') +
        line('位置', location, ib('temp', 'point', '移动或转向', 'position')) +
        (r ? line('目标', target?.name || '无', ib('temp', 'focus', '指定目标', 'target')) : '') +
        (target && Number.isFinite(target.x) ? line('已知位置', scenePosition(target)) : '') +
        row(btn('temp', '临时修改', 'sliders', r ? 'value' : 'position'), btn('write', '写回初值', 'check')) +
        (timers.length
          ? heading('计时器') +
            timers
              .map((t) => line(t.name, show(t.due - q.time) + ' 秒', ib('timer', 'clock', '调整剩余时间', t.uid)))
              .join('')
          : '') +
        (r
          ? heading(
              '参数与变量',
              ['tree', 'rules'].includes(sim.map.machines.get(r.main)?.kind)
                ? btn('sampling', '更新方式', 'clock')
                : ''
            ) + inputs.map((i) => line(i.name, B.fmt(r.values.get(i.id)))).join('')
          : '') +
        (o.channels?.size
          ? heading('占用通道') + [...o.channels].map(([key, a]) => line(key, a.name)).join('')
          : '') +
        this.presets()
      );
    }
    presets() {
      const items = this.draft.signals.filter((a) => a.preset);
      return items.length
        ? heading('常用操作') + row(...items.map((a) => btn('fire', a.name, 'play', a.id)))
        : '';
    }
    objects() {
      return (
        heading('场景布置', btn('addObject', '添加对象', 'add')) +
        list(
          this.draft.objects,
          (a) =>
            line(
              a.name,
              B.stageTypes[a.kind],
              ib('objectEdit', 'sliders', '编辑 ' + a.name, a.id) +
                ib('objectRemove', 'remove', '移除 ' + a.name, a.id)
            ),
          '添加胶囊或临时对象。'
        ) +
        note('编辑布置后会从头推演。拖动对象仅影响现场，写回初值后才更新布置。')
      );
    }
    signals() {
      const items = this.draft.signals
        .slice()
        .sort((a, b) => Number(!!a.preset) - Number(!!b.preset) || a.time - b.time || B.byOrder(a, b));
      return (
        heading('输入序列', ib('batch', 'multi', '批量发送') + btn('send', '添加输入', 'add')) +
        list(
          items,
          (a) =>
            '<div class="sb-lab-signal">' +
            line(
              (a.preset ? '常用' : show(a.time) + ' s') + ' · ' + a.name,
              '',
              ib('fire', 'play', '发送 ' + a.name, a.id) +
                ib('signalEdit', 'sliders', '编辑 ' + a.name, a.id) +
                ib('signalRemove', 'remove', '移除 ' + a.name, a.id)
            ) +
            '<small>' +
            esc(B.find(this.draft.objects, a.receiverId)?.name || '缺少对象') +
            esc(a.count > 1 ? ' · 每 ' + a.interval + ' 秒，共 ' + a.count + ' 次' : '') +
            '</small></div>',
          '添加要定时发送的事件，或保存常用操作。'
        )
      );
    }
    remove(id, object) {
      const draft = this.draft;
      const rows = object ? draft.objects : draft.signals;
      const item = B.find(rows, id);
      const impacted = object
        ? draft.signals.filter((a) => [a.receiverId, a.subjectId, a.sourceId].includes(id))
        : [];
      form(
        '移除「' + item.name + '」',
        note(
          impacted.length ? '同时移除引用此对象的 ' + impacted.length + ' 项输入。' : '本次布置将重新开始推演。'
        ),
        () => {
          if (object) {
            draft.objects = rows.filter((r) => r !== item);
            for (const row of draft.objects)
              for (const k of ['routeId', 'receiverId']) if (row[k] === id) delete row[k];
            draft.signals = draft.signals.filter((a) => !impacted.includes(a));
          } else draft.signals = rows.filter((r) => r !== item);
          this.changed();
        },
        '移除'
      );
    }
    bind() {
      const root = this.root,
        forms = B.labForms;
      B.bindMap(this, this.el('scene'));
      root.oncancel = (ev) => {
        ev.preventDefault();
        this.pause();
        this.confirmChange(() => root.close());
      };
      root.querySelector('[data-ld=close]').onclick = () => {
        this.pause();
        this.confirmChange(() => root.close());
      };
      root.addEventListener('close', () => {
        this.pause();
        clearTimeout(this.hint);
        this.exit?.();
        delete this.e.lab;
      });
      const run = (fn) => {
        try {
          fn();
        } catch (err) {
          this.pause();
          this.notify(err.message);
        }
      };
      root.onchange = (ev) =>
        run(() => {
          const t = ev.target;
          if (t.name === 'scene') {
            const id = t.value;
            t.value = this.draft.scene.id;
            this.pause();
            this.confirmChange(() => this.load(B.readScene(this.e.d, id)));
            return;
          }
          if (t.name === 'unit') {
            this.unit = t.value;
          } else if (t.name === 'amount') {
            this.amount = Math.max(0.001, Math.min(3600, t.valueAsNumber || 1));
            t.value = String(this.amount);
          } else if (t.name === 'object') {
            this.actorId = t.value;
            this.planId = '';
          } else if (t.name === 'actorPlan') {
            this.planId = t.value;
          } else if (t.name === 'speed') {
            if (t.value === 'custom') {
              t.value = String(this.speed);
              this.pause();
              form('自定义倍速', num('speed', '播放倍速', this.speed, 0.01, 100), (v) => {
                this.speed = +v.speed || 1;
                this.render();
              });
            } else this.speed = +t.value;
          } else if (['ranges', 'tracks'].includes(t.name)) this[t.name] = t.checked;
          else this.changeExtra?.(t);
          this.render();
        });
      const respond = (value) => {
        this.beforeEdit?.();
        this.sim.answer(value);
        this.sim.advance(0);
        this.render();
      };
      Object.assign(this.actions, {
        addScene: () => this.confirmChange(() => forms.sceneForm(this, true)),
        setup: () => forms.sceneForm(this),
        saveScene: () => this.save(),
        copyScene: () =>
          B.ask(
            '复制场景',
            '副本名称',
            this.draft.scene.name + ' 副本',
            (name) => {
              this.draft.scene.name = name;
              this.save(true);
            },
            '另存副本'
          ),
        deleteScene: () =>
          form(
            '删除场景',
            note('同时删除「' + this.draft.scene.name + '」的模拟对象和输入序列。可在工程中撤销。'),
            () => {
              if (this.e.edit((d) => B.remove(d, { behaviorScenes: new Set([this.draft.scene.id]) }))) {
                const first = this.scenes()[0];
                this.load(first ? B.readScene(this.e.d, first.id) : B.setupScene(this.e.s, this.e.plan.id));
              }
            },
            '删除'
          ),
        addObject: () => forms.objectForm(this),
        objectEdit: (id) => forms.objectForm(this, id),
        objectRemove: (id) => this.remove(id, true),
        signalEdit: (id) => forms.signalForm(this, id),
        signalRemove: (id) => this.remove(id, false),
        send: () => forms.signalForm(this),
        temp: (kind) => forms.signalForm(this, '', kind),
        batch: () => forms.batchForm(this),
        fire: (id) => {
          const row = B.find(this.draft.signals, id);
          this.inject({ ...row, time: row.preset ? row.time : 0 });
        },
        tab: (key) => {
          this.tab = key;
          this.el('side').scrollTop = 0;
          this.render();
        },
        write: () => forms.writeBack(this),
        timer: (id) => {
          const t = this.sim.q.timers.find((a) => a.uid === +id);
          if (!t) return;
          form(
            t.name,
            num('seconds', '剩余时间（秒）', B.seconds(t.due - this.sim.q.time)),
            (v) => {
              this.beforeEdit?.();
              this.sim.changeTimer(+id, +v.seconds);
              this.render();
            },
            '临时修改'
          );
        },
        yes: () => respond(this.sim.q.pending.kind === 'step' ? 'success' : true),
        no: () => respond(this.sim.q.pending.kind === 'step' ? 'failure' : false),
        custom: () => B.ask('人工判断', '返回结果', '', respond),
        sampling: () => {
          const m = this.sim.map.machines.get(this.active().r.main);
          B.dynamic(
            '行为树与规则表更新',
            m,
            (v) =>
              select('sampling', '更新方式', Object.entries(B.sampling), v.sampling || 'reactive') +
              num('interval', '固定间隔（秒）', v.interval ?? 1, 0.001) +
              note('设置会写入「' + m.name + '」。状态机始终按事件、条件和计时器更新。'),
            (v) => {
              this.e.edit((d) => Object.assign(B.find(d.machines, m.id), v));
              this.restart();
            }
          );
        },
        play: () => this.play(),
        pause: () => this.render(),
        restart: () => this.restart(),
        back: () => {
          if (!this.sim.back()) this.notify('当前已是最早保留的操作。');
          this.render();
        },
        step: () => {
          this.beforeEdit?.();
          this.sim.step(this.unit, this.amount);
          this.render();
        }
      });
      root.onclick = (ev) => {
        const b = ev.target.closest('[data-sb]');
        if (!b) return;
        const cmd = b.dataset.sb;
        if (cmd !== 'tab') {
          this.pause();
          this.renderControls(false);
        }
        run(() => this.actions[cmd]?.(b.dataset.val, b));
      };
    }
  }
  const scenePosition = (o) => show(o.x) + ', ' + show(o.y);
  function install(e) {
    e.actions.lab = (key) => {
      if (!e.plan) return e.toast('请先选择行为方案');
      e.lab = new Lab(e, key);
      return e.lab;
    };
    B.openRun = (id,result) => {
      const lab = e.actions.lab();
      lab?.actions[result ? 'openResult' : 'recall'](id);
    };
    e.actions.salvage = () => window.WorkspaceIO.openData(B.salvage());
    e.actions.testSample = () => window.WorkspaceIO.openData(B.testSample());
    e.actions.labSample = () => window.WorkspaceIO.openData(B.labSample());
  }
  Object.assign(B, { Lab, labModules, labLine: line, labSolo: solo, labList: list });
  B.modules.push(install);
})();
