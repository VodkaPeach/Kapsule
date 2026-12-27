'use strict';
(() => {
  const U = window.UID,
    { choice, number, field, esc, $ } = K;
  const { grid, line, decide, checkBox, when, showWhen, names } = U;
  const targets = (c) => {
    const list = [],
      add = (name, ref) => list.push({ name, ref });
    for (const p of [null, ...c.design.uiPages]) {
      const title = p?.name || '游戏画面';
      if (p) add(title + ' · 全部图层', { pageId: p.id });
      for (const n of U.nodeList(c, p?.id)) add(title + ' / ' + (n.label || n.type), U.motionTarget(c, n));
    }
    for (const o of c.design.uiComponents) add('组件 / ' + o.name, { componentId: o.id });
    for (const o of c.design.uiDisplays) add('显示数据 / ' + o.name, { displayId: o.id });
    return list;
  };
  const firstChoice = (options, ref) =>
    String(
      options.findIndex(
        (v) =>
          Object.keys(ref || {}).length === Object.keys(v.ref).length &&
          Object.keys(v.ref).every((k) => v.ref[k] === ref?.[k])
      )
    );
  const timing = ['duration', 'delay', 'loops', 'interval', 'step', 'priority', 'cooldown', 'ttl'];
  const icons = {
    motion: 'spark',
    sound: 'sound',
    haptic: 'pad',
    camera: 'focus',
    screen: 'screen',
    message: 'text'
  };
  Object.assign(U, { motionTargets: targets, firstChoice, trackIcons: icons });
  U.editors.push((E) => {
    const { s, commit, host } = E;
    const selected = () => E.currentTrack?.();
    function framesDialog(id, edit = true) {
      E.dispatch('freeze');
      const track = selected(),
        m = U.find(E.c.design.uiMotions, id);
      const current = m || U.preset(track?.preset);
      const draft = structuredClone(current.frames);
      let index = 0;
      const frameRow = (frame) => {
        const k = 'f-' + index++ + '-';
        return `<div class="ui-kf" data-prefix="${k}">${number(k + 'at', '时间 %', +((frame.at ?? 0.5) * 100).toFixed(5), 0)}
        ${choice(k + 'ease', '到下一帧', [['', '按轨道'], ...Object.entries(U.easing)], frame.ease || '')}
        <div class="ui-kf-attrs">${Object.entries(U.motionKeys)
          .map(([key, label]) => {
            const value = frame.values[key];
            if (key === 'color')
              return (
                '<div class="ui-color-frame">' +
                checkBox(k + 'tint', '颜色', !!value) +
                U.rgb(k + 'color', '', value || '#61d7ed') +
                '</div>'
              );
            return `<label>${esc(label)}<input type="number" step="any" name="${k + key}" value="${esc(value ?? '')}" placeholder="继承"></label>`;
          })
          .join('')}</div><button type="button" data-drop-kf class="text-btn">移除帧</button></div>`;
      };
      const uses = () =>
        E.c.design.uiFeedback.flatMap((r) =>
          r.tracks.filter((t) => t.motionId === m?.id).map((t) => r.name + ' / ' + t.name)
        );
      const f = decide(
        m && edit ? '编辑动效预设' : '保存动效预设',
        grid(
          field('name', '预设名称', current.name + (m && !edit ? ' · 副本' : '')),
          choice('ease', '缓动', Object.entries(U.easing), current.ease || 'linear')
        ) +
          (m && edit
            ? line('修改后同步更新 ' + uses().length + ' 条轨道。' + uses().slice(0, 4).join('、'))
            : '') +
          line('时间范围为 0 至 100%。未填写的属性沿用相邻关键帧。填充和遮罩使用 0 至 1 的比例。') +
          '<div id="ui-keyframes">' +
          draft.map(frameRow).join('') +
          '</div><button type="button" class="text-btn" data-add-kf>＋ 关键帧</button>',
        (d) => {
          if (!d.name.trim()) return '请填写动效名称';
          const frames = Array.from(f.querySelectorAll('[data-prefix]'), (row) => {
            const k = row.dataset.prefix;
            const values = {};
            for (const key of Object.keys(U.motionKeys)) {
              if (key === 'color') {
                if (d[k + 'tint']) values.color = d[k + 'color'];
                continue;
              }
              if (d[k + key] !== '' && d[k + key] != null) values[key] = +d[k + key];
            }
            return { at: +d[k + 'at'] / 100, ...(d[k + 'ease'] ? { ease: d[k + 'ease'] } : {}), values };
          }).sort((a, b) => a.at - b.at);
          U.validFrames(frames);
          commit((c) => {
            const data = { frames, ease: d.ease },
              motion =
                m && edit
                  ? Object.assign(m, { name: d.name.trim(), ...data })
                  : U.create(c.design.uiMotions, d.name, data);
            if (track?.channel === 'motion' && (!m || !edit || track.motionId === motion.id)) {
              track.motionId = motion.id;
              delete track.preset;
              delete track.ease;
            }
          });
        },
        m && edit ? '更新预设' : '保存并使用'
      );
      f.addEventListener('click', (e) => {
        if (e.target.closest('[data-drop-kf]')) e.target.closest('[data-prefix]').remove();
        if (e.target.closest('[data-add-kf]')) {
          const box = f.querySelector('#ui-keyframes');
          box.insertAdjacentHTML('beforeend', frameRow({ at: 0.5, values: {} }));
          box.lastElementChild.querySelector('input').select();
        }
      });
      f.addEventListener('input', (e) => {
        if (e.target.type === 'color')
          e.target.closest('.ui-color-frame').querySelector('[type=checkbox]').checked = true;
      });
    }
    function trackDialog(track, channel) {
      E.dispatch('freeze');
      const feedback = E.currentFeedback();
      if (!feedback) return E.actions.newFeedback();
      const t = track || { channel, name: U.feedbackChannels[channel], duration: 1, delay: 0 };
      const audio = E.c.design.uiAssets.filter((a) => ['声音', '音效', '环境声音', '语音'].includes(a.kind));
      const options = targets(E.c);
      const chosen = t.targets || E.selected().map((r) => U.motionTarget(E.c, r.n));
      const initialTargets = chosen.map((ref) => firstChoice(options, ref));
      const variants = Object.entries(U.motionNames).map(([k, label]) => ['#' + k, label]);
      const f = decide(
        (track ? '编辑' : '添加') + '反馈轨道',
        grid(
          field('name', '轨道名称', t.name),
          choice('channel', '反馈渠道', Object.entries(U.feedbackChannels), t.channel)
        ) +
          when(
            'channel motion',
            grid(
              choice(
                'motionId',
                '动效预设',
                [...variants, ...names(E.c.design.uiMotions)],
                t.motionId || '#' + (t.preset || 'fade')
              ),
              choice('ease', '缓动', [['', '沿用预设'], ...Object.entries(U.easing)], t.ease || '')
            ) +
              '<label>作用图层，可多选<select size="6" name="targets" multiple>' +
              options
                .map(
                  (v, i) =>
                    `<option value="${i}" ${initialTargets.includes(String(i)) ? 'selected' : ''}>${esc(v.name)}</option>`
                )
                .join('') +
              '</select></label>' +
              grid(
                choice('timing', '多个图层', Object.entries(U.orderModes), t.timing || 'parallel'),
                number('step', '错开秒数', t.step ?? 0.12, 0)
              )
          ) +
          when(
            'channel sound',
            choice(
              'assetId',
              '声音素材',
              [['', '保留时间位置，稍后补齐'], ...names(audio)],
              t.assetId || ''
            ) +
              grid(
                number('trim', '从音频第几秒开始', t.trim || 0, 0),
                checkBox('loopAudio', '片段内循环声音', t.loopAudio),
                field('direction', '声音方向', t.direction || '')
              ) +
              line('在左侧添加本地音频。播放时才会发声，试听结果请在目标设备复核。')
          ) +
          when('channel sound message', field('text', '玩家提示或声音字幕', t.text || '')) +
          when('channel haptic', choice('wave', '振动波形', Object.entries(U.waves), t.wave || 'double')) +
          when(
            'channel screen',
            choice('screen', '画面效果', Object.entries(U.visuals), t.effect || 'shade')
          ) +
          when(
            'channel camera',
            grid(
              choice('camera', '镜头反馈', Object.entries(U.movements), t.effect || 'shake'),
              number('dx', '水平偏移', t.dx ?? 24, -1e4),
              number('dy', '垂直偏移', t.dy ?? 0, -1e4)
            )
          ) +
          when('channel screen message', U.rgb('color', '提示颜色', t.color || '#f27565')) +
          grid(
            number('delay', '开始秒数', t.delay || 0, 0),
            number('duration', '时长（秒）', t.duration),
            number('strength', '强度 %', Math.round((t.strength ?? 1) * 100), 0, 1),
            choice('clock', '计时来源', Object.entries(U.feedbackClocks), t.clock || 'ui'),
            number('loops', '播放次数', t.loops || 1, 1, 1),
            number('interval', '重复间隔（秒）', t.interval || 0, 0),
            checkBox('alternate', '交替倒放', t.alternate),
            checkBox('important', '保留重要提示', t.important)
          ) +
          '<details><summary>排队、抢占与取消</summary>' +
          grid(
            field('group', '同渠道分组', t.group || ''),
            choice('policy', '同时触发', Object.entries(U.policies), t.policy || 'parallel'),
            number('priority', '优先级', t.priority ?? feedback.priority ?? 0, 0, 1),
            number('cooldown', '冷却秒数', t.cooldown || 0, 0),
            number('ttl', '排队有效秒数，0 为不限', t.ttl || 0, 0),
            choice('interrupt', '中断时', Object.entries(U.interruptModes), t.interrupt || 'finish'),
            field('until', '收到此事件时中断', t.until || ''),
            checkBox('disabled', '停用', t.disabled)
          ) +
          '</details>',
        (d, k, fd) => {
          if (!d.name.trim()) return '请填写轨道名称';
          if (+d.strength > 100 || +d.loops > 10000) return '强度最高 100%，播放次数上限为 10000';
          if (+d.duration <= 0 || !Number.isFinite(+d.duration)) return '请填写大于 0 的时长';
          const next = {
            id: t.id || U.uid(),
            name: d.name.trim(),
            channel: d.channel,
            clock: d.clock,
            policy: d.policy,
            group: d.group.trim(),
            interrupt: d.interrupt,
            strength: +d.strength / 100,
            important: !!d.important,
            alternate: !!d.alternate,
            disabled: !!d.disabled
          };
          for (const key of [...timing, 'trim', 'dx', 'dy']) if (d[key] != null) next[key] = +d[key];
          for (const key of ['until', 'text', 'direction', 'color', 'assetId', 'wave', 'ease', 'timing'])
            if (d[key]) next[key] = d[key];
          if (t.copyId && ['message', 'sound'].includes(d.channel)) next.copyId = t.copyId;
          if (d.channel === 'motion') {
            if (d.motionId.startsWith('#')) next.preset = d.motionId.slice(1);
            else next.motionId = d.motionId;
            next.targets = fd.getAll('targets').map((i) => options[i].ref);
            if (!next.targets.length) return '请选择要播放动效的图层';
          }
          if (d.channel === 'sound') next.loopAudio = !!d.loopAudio;
          if (d.screen || d.camera) next.effect = d.screen || d.camera;
          commit(() => {
            if (track) feedback.tracks[feedback.tracks.indexOf(track)] = next;
            else feedback.tracks.push(next);
            s.trackId = next.id;
          });
        },
        track ? '保存' : '添加'
      );
      f.addEventListener('change', (e) => {
        if (e.target.name === 'channel' && !track)
          f.elements.namedItem('name').value = U.feedbackChannels[e.target.value];
        if (e.target.name === 'assetId' && !track) {
          const a = U.find(audio, e.target.value);
          if (a?.duration) f.elements.duration.value = +a.duration.toFixed(3);
        }
        showWhen(f);
      });
      showWhen(f);
    }
    function feedbackDialog(rule) {
      E.dispatch('freeze');
      const d = E.c.design;
      const states = d.uiDisplays.flatMap((o) =>
        (o.states || []).map((v) => [JSON.stringify([o.id, v.id]), o.name + ' / ' + v.name])
      );
      const f = decide(
        rule ? '反馈设置' : '新建反馈',
        grid(
          field('name', '反馈名称', rule?.name || ''),
          choice('trigger', '触发方式', Object.entries(U.effectTriggers), rule?.trigger || 'event')
        ) +
          when('trigger event', field('event', '事件名', rule?.event || '')) +
          when(
            'trigger action',
            choice('capsuleId', '动作或道具', [['', '请选择'], ...U.actionList(E)], rule?.capsuleId || '')
          ) +
          when('trigger open close', choice('pageId', '页面', names(d.uiPages), rule?.pageId || '')) +
          when('trigger route', choice('routeId', '界面响应', names(d.uiRoutes), rule?.routeId || '')) +
          when(
            'trigger state',
            grid(
              choice('state', '状态', states, JSON.stringify([rule?.displayId, rule?.stateId])),
              choice(
                'phase',
                '触发时机',
                [
                  ['enter', '进入'],
                  ['leave', '解除']
                ],
                rule?.phase || 'enter'
              ),
              number('repeat', '每隔几秒重复，0 为不重复', rule?.repeat || 0, 0),
              choice('clock', '重复计时', Object.entries(U.feedbackClocks), rule?.clock || 'ui')
            )
          ) +
          grid(
            number('priority', '默认优先级', rule?.priority || 0, 0, 1),
            checkBox('important', '保留重要历史', rule?.important),
            checkBox('exit', '状态解除或页面关闭时中断', rule?.exit !== false),
            checkBox('disabled', '停用本组反馈', rule?.disabled)
          ) +
          U.note('description', '设计说明', rule?.description || ''),
        (d) => {
          if (!d.name.trim()) return '请填写反馈名称';
          const props = {
            trigger: d.trigger,
            priority: +d.priority,
            important: !!d.important,
            exit: !!d.exit,
            disabled: !!d.disabled,
            description: d.description
          };
          for (const k of ['event', 'capsuleId', 'routeId', 'pageId', 'phase', 'clock'])
            if (d[k]) props[k] = d[k].trim();
          if (d.trigger === 'event' && !props.event) props.event = d.name.trim();
          if (d.trigger === 'state') {
            if (!d.state) return '请先给显示数据添加状态';
            [props.displayId, props.stateId] = JSON.parse(d.state);
            props.repeat = +d.repeat;
          }
          if (
            (['open', 'close'].includes(d.trigger) && !d.pageId) ||
            (d.trigger === 'route' && !d.routeId) ||
            (d.trigger === 'action' && !d.capsuleId)
          )
            return '请先选择反馈来源';
          commit((c) => {
            if (rule)
              c.design.uiFeedback[c.design.uiFeedback.indexOf(rule)] = {
                id: rule.id,
                name: d.name.trim(),
                tracks: rule.tracks,
                ...props
              };
            else {
              s.feedbackId = U.create(c.design.uiFeedback, d.name, { ...props, tracks: [] }).id;
              s.trackId = '';
              s.fxTime = 0;
            }
          });
        },
        rule ? '保存' : '新建'
      );
      f.addEventListener('change', () => showWhen(f));
      showWhen(f);
    }
    Object.assign(E.actions, {
      newFeedback: () => feedbackDialog(),
      editFeedback: () => feedbackDialog(E.currentFeedback()),
      newTrack: (channel) => trackDialog(null, channel || 'motion'),
      editTrack: () => trackDialog(selected()),
      editMotion: (id) => framesDialog(id || selected()?.motionId),
      copyMotion: () => framesDialog(selected()?.motionId, false),
      removeFeedback() {
        const r = E.currentFeedback();
        if (!r || !confirm('删除「' + r.name + '」及 ' + r.tracks.length + ' 条轨道？可复用预设会保留。'))
          return;
        commit((c) => (c.design.uiFeedback = c.design.uiFeedback.filter((v) => v !== r)));
      },
      removeTrack() {
        const r = E.currentFeedback(),
          t = selected();
        if (t && confirm('移除当前轨道「' + t.name + '」？'))
          commit(() => (r.tracks = r.tracks.filter((v) => v !== t)));
      },
      copyTrack() {
        const r = E.currentFeedback(),
          t = selected();
        if (!t) return;
        commit(() => {
          s.trackId = U.uid();
          r.tracks.push({
            ...structuredClone(t),
            id: s.trackId,
            name: t.name + ' · 副本',
            delay: U.trackEnd(t)
          });
        });
      }
    });
  });
})();
