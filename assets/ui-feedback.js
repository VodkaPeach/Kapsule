'use strict';
window.UID.readerModule(() => {
  const U = window.UID,
    { find, check } = U;
  U.register(
    'uiFeedback',
    '反馈编排',
    ['trigger', 'tracks'],
    [
      'event',
      'pageId',
      'routeId',
      'displayId',
      'stateId',
      'phase',
      'capsuleId',
      'important',
      'description',
      'exit',
      'group',
      'priority',
      'disabled',
      'repeat',
      'clock',
      'access',
      'copyId'
    ]
  );
  U.refs.feedbackId = 'uiFeedback';
  const policies = {
    parallel: '同时播放',
    merge: '合并同类',
    queue: '排队',
    drop: '忙时忽略',
    preempt: '优先抢占',
    replace: '替换',
    cancel: '取消同组'
  };
  const feedbackClocks = { ui: '界面时间', game: '游戏时间' };
  const orderModes = { parallel: '同时', serial: '依次', stagger: '错开' };
  const visuals = { shade: '暗角', blur: '模糊', tint: '色调', flash: '闪烁' };
  const movements = { shake: '震动', zoom: '缩放', offset: '偏移' };
  const waves = { constant: '持续', pulse: '脉冲', double: '双击', rise: '渐强', fall: '渐弱' };
  const ticking = (w, t) => (t.clock === 'game' ? w.gameTime : w.elapsed);
  const mixer = () => ({ jobs: [], serial: 0, last: new Map(), important: [], journal: [], repeats: [] });
  const definition = (c, id) => find(c.design.uiFeedback, id);
  const trackFor = (c, job) => find(definition(c, job.feedbackId)?.tracks, job.trackId);
  const at = (w, job) => job.from + (ticking(w, job) - job.start) * job.direction;
  const group = (r, t) => JSON.stringify([t.channel, t.group || r.group || r.id]);
  const matches = (r, cmd) => {
    if (r.disabled || r.trigger !== cmd.type) return false;
    switch (cmd.type) {
      case 'state':
        return (
          r.displayId === cmd.displayId && r.stateId === cmd.stateId && (r.phase || 'enter') === cmd.phase
        );
      case 'open':
      case 'close':
        return (r.pageId || '') === (cmd.pageId || '');
      case 'route':
        return r.routeId === cmd.routeId;
      case 'action':
        return !!r.capsuleId && r.capsuleId === cmd.capsuleId;
      case 'event':
        return r.event === cmd.event;
      case 'start':
        return true;
      default:
        return false;
    }
  };
  function scheduled(c, t) {
    if (t.channel === 'haptic') return '模拟振动，未试振';
    if (t.channel === 'sound') {
      if (!U.fileFor(c.state, find(c.design.uiAssets, t.assetId))) return '缺少音频，仅预留时长';
      return access(c).muted ? '静音预览' : '已安排试听';
    }
    return t.delay ? '已安排，延迟 ' + t.delay + ' 秒' : '播放';
  }
  function journal(w, r, t, note, why = '') {
    const fx = w.fx;
    const msg = {
      time: w.elapsed,
      clock: t?.clock || 'ui',
      name: r.name,
      feedbackId: r.id,
      trackId: t?.id || '',
      channel: t?.channel || '',
      note: note + (why ? ' · ' + why : '')
    };
    fx.journal.push(msg);
    if (fx.journal.length > 200) fx.journal.shift();
    if (w.trace) U.logWalk(w, r.name + (t ? ' / ' + t.name : '') + ' · ' + msg.note, 'feedback');
  }
  function cancelJob(c, w, job, why, force = false) {
    const t = trackFor(c, job),
      r = definition(c, job.feedbackId);
    if (!t || !r) {
      job.ended = true;
      return;
    }
    const pos = at(w, job);
    if (force || job.queued || pos <= 0 || !t.interrupt || t.interrupt === 'finish') {
      job.ended = true;
      journal(w, r, t, '取消', why);
    } else if (t.interrupt === 'reverse') {
      Object.assign(job, { direction: -1, from: Math.min(pos, U.trackEnd(t)), start: ticking(w, t) });
      journal(w, r, t, '倒放', why);
    } else journal(w, r, t, '从当前进度继续', why);
  }
  function playTrack(c, w, r, t) {
    const fx = w.fx,
      key = group(r, t),
      now = ticking(w, t);
    const busy = fx.jobs.filter((j) => !j.ended && !j.queued && j.group === key);
    const similar = fx.jobs.find((j) => !j.ended && j.feedbackId === r.id && j.trackId === t.id);
    const policy = t.policy || 'parallel';
    const priority = t.priority ?? r.priority ?? 0,
      until = fx.last.get(JSON.stringify([r.id, t.id]));
    if (policy === 'cancel') {
      for (const j of fx.jobs) if (j.group === key && !j.ended) cancelJob(c, w, j, r.name);
      return;
    }
    if (policy === 'merge' && similar) {
      similar.count++;
      similar.start = now;
      journal(w, r, t, '合并', '共 ' + similar.count + ' 次');
      return;
    }
    if (until > now) {
      journal(w, r, t, '冷却中', '还剩 ' + (until - now).toFixed(2) + ' 秒');
      return;
    }
    if (busy.length && policy === 'drop') {
      journal(w, r, t, '忽略', '同组正在播放');
      return;
    }
    let queued = false,
      from = 0;
    if (busy.length) {
      if (policy === 'replace' || (policy === 'preempt' && busy.every((j) => j.priority < priority))) {
        const why = policy === 'replace' ? '替换' : '高优先级抢占';
        for (const j of busy) {
          if (j === similar && t.interrupt === 'continue') from = Math.max(0, at(w, j));
          cancelJob(c, w, j, why, true);
        }
      } else if (policy === 'queue' || policy === 'preempt') queued = true;
    }
    const job = {
      id: ++fx.serial,
      feedbackId: r.id,
      trackId: t.id,
      group: key,
      clock: t.clock || 'ui',
      start: now,
      from,
      direction: 1,
      count: 1,
      priority,
      queued
    };
    fx.jobs.push(job);
    if (!queued) fx.last.set(JSON.stringify([r.id, t.id]), now + (t.cooldown || 0));
    journal(w, r, t, queued ? '排队' : scheduled(c, t), queued ? '同组正在播放' : from ? '续播' : '');
  }
  function triggerFeedback(c, w, r) {
    if (!r || r.disabled) return;
    const fx = (w.fx ??= mixer());
    if (r.important || r.tracks.some((t) => t.important)) {
      const prev = fx.important.at(-1);
      if (
        prev &&
        prev.feedbackId === r.id &&
        r.tracks.some(
          (t) =>
            t.policy === 'merge' &&
            fx.jobs.some((j) => !j.ended && j.feedbackId === r.id && j.trackId === t.id)
        )
      )
        prev.count++;
      else fx.important.push({ feedbackId: r.id, time: w.elapsed, name: r.name, count: 1 });
      if (fx.important.length > 200) fx.important.shift();
    }
    for (const t of r.tracks) if (!t.disabled) playTrack(c, w, r, t);
    fx.jobs = fx.jobs.filter((j) => !j.ended);
  }
  function advanceFeedback(c, w) {
    const fx = w.fx;
    if (!fx) return;
    for (const j of fx.jobs) {
      const t = trackFor(c, j),
        r = definition(c, j.feedbackId);
      if (!t || !r) {
        j.ended = true;
        continue;
      }
      const position = at(w, j);
      if (j.queued) {
        if (t.ttl && position >= t.ttl) {
          j.ended = true;
          journal(w, r, t, '排队失效', '已等待 ' + t.ttl + ' 秒');
        }
      } else if (position < 0 || position >= U.trackEnd(t)) {
        j.ended = true;
        journal(w, r, t, '结束', j.direction < 0 ? '倒放完毕' : '');
      }
    }
    fx.jobs = fx.jobs.filter((j) => !j.ended);
    const playing = new Set(fx.jobs.filter((j) => !j.queued).map((j) => j.group));
    for (const j of fx.jobs.filter((j) => j.queued).sort((a, b) => b.priority - a.priority)) {
      if (playing.has(j.group)) continue;
      const r = definition(c, j.feedbackId),
        t = trackFor(c, j);
      j.start = ticking(w, t);
      j.queued = false;
      playing.add(j.group);
      fx.last.set(JSON.stringify([r.id, t.id]), j.start + (t.cooldown || 0));
      journal(w, r, t, scheduled(c, t), '排队结束');
    }
    for (const repeat of fx.repeats) {
      const r = definition(c, repeat.feedbackId);
      if (!r?.repeat) continue;
      const now = ticking(w, r);
      if (now + 1e-8 >= repeat.next) {
        triggerFeedback(c, w, r);
        repeat.next = now + r.repeat;
      }
    }
  }
  function receive(c, w, cmd) {
    if (!c.design.uiFeedback.length) return;
    const fx = (w.fx ??= mixer());
    if (cmd.type === 'tick') return;
    for (const j of fx.jobs) {
      const t = trackFor(c, j),
        r = definition(c, j.feedbackId);
      if (!t || !r) continue;
      if (cmd.type === 'event' && t.until && t.until === cmd.event) cancelJob(c, w, j, '收到' + cmd.event);
      if (
        cmd.type === 'state' &&
        cmd.phase === 'leave' &&
        r.trigger === 'state' &&
        r.phase !== 'leave' &&
        r.stateId === cmd.stateId &&
        r.displayId === cmd.displayId &&
        r.exit !== false
      )
        cancelJob(c, w, j, '状态解除');
      if (cmd.type === 'close' && r.trigger === 'open' && r.pageId === cmd.pageId && r.exit !== false)
        cancelJob(c, w, j, '页面关闭');
    }
    if (cmd.type === 'state' && cmd.phase === 'leave')
      fx.repeats = fx.repeats.filter((j) => j.stateId !== cmd.stateId || j.displayId !== cmd.displayId);
    if (cmd.type === 'feedback') triggerFeedback(c, w, definition(c, cmd.feedbackId));
    else
      for (const r of c.design.uiFeedback)
        if (matches(r, cmd)) {
          triggerFeedback(c, w, r);
          if (r.repeat > 0 && cmd.type === 'state' && cmd.phase === 'enter') {
            fx.repeats.push({
              feedbackId: r.id,
              stateId: r.stateId,
              displayId: r.displayId,
              next: ticking(w, r) + r.repeat
            });
          }
        }
    fx.jobs = fx.jobs.filter((j) => !j.ended);
  }
  const waveValue = (type, t) =>
    type === 'rise'
      ? t
      : type === 'fall'
        ? 1 - t
        : type === 'pulse'
          ? 0.5 - 0.5 * Math.cos(t * 8 * Math.PI)
          : type === 'double'
            ? t < 0.27 || (t >= 0.5 && t < 0.77)
              ? 1
              : 0
            : 1;
  function access(c) {
    return { ...U.preview(c).access, ...c.settings.access };
  }
  function feedbackFrame(c) {
    const w = c.settings.walk,
      a = access(c),
      test = c.settings.audition;
    const out = { motion: [], screen: [], camera: [], sound: [], haptic: [], messages: [], captions: [] };
    const entries = test
      ? (definition(c, test.feedbackId)?.tracks || [])
          .filter((t) => !t.disabled)
          .map((t) => ({ feedbackId: test.feedbackId, trackId: t.id, id: t.id, count: 1 }))
      : w?.fx?.jobs || [];
    for (const j of entries) {
      if (j.queued || j.ended) continue;
      const t = trackFor(c, j);
      if (!t) continue;
      const pos = test ? (t.clock === 'game' ? (test.gameTime ?? test.elapsed) : test.elapsed) : at(w, j);
      const s = U.sampleTrack(t, pos);
      const strength = (t.strength ?? 1) * (a.gentle ? 0.55 : 1);
      const v = { ...t, ...s, count: j.count, strength, jobId: j.id, feedbackId: j.feedbackId, elapsed: pos };
      if (t.channel === 'motion') {
        out.motion.push(v);
        continue;
      }
      if (!s.playing) continue;
      const message = U.playerText?.(c, t) || t.text || t.name;
      if (t.channel === 'message') out.messages.push({ ...v, text: message });
      if (t.channel === 'sound') {
        const asset = find(c.design.uiAssets, t.assetId);
        const missing = !asset || !U.fileFor(c.state, asset);
        out.sound.push({ ...v, muted: !!a.muted, missing });
        if (a.captions || (a.visualSound && t.important))
          out.captions.push({
            ...v,
            text: (a.direction && t.direction ? t.direction + ' · ' : '') + message
          });
      }
      if (t.channel === 'haptic')
        out.haptic.push({
          ...v,
          strength: a.noHaptic ? 0 : strength * (a.vibration ?? 1) * waveValue(t.wave, s.progress)
        });
      if (t.channel === 'screen' && !(t.effect === 'flash' && (a.noFlash || a.reduced))) out.screen.push(v);
      if (t.channel === 'camera' && !a.reduced && !(t.effect === 'shake' && a.noShake)) out.camera.push(v);
    }
    return out;
  }
  function composeFeedback(c, rows, d) {
    const a = access(c);
    const current = (c.feedback = feedbackFrame(c));
    if (!current.motion.length && !Object.keys(a).length) return;
    const items = new Map(rows.map((r) => [r.id, r]));
    for (const track of current.motion) {
      const m = motionOf(c, track);
      for (const [i, target] of (track.targets || []).entries()) {
        const sample = U.sampleTrack(track, track.elapsed, i);
        const value = U.interpolate(m.frames, sample.progress, track.ease || m.ease || 'linear');
        const key = target.pageId && target.nodeId ? U.pageKey(target.pageId, target.nodeId) : '';
        const list = key && items.has(key) ? [items.get(key)] : rows;
        for (const r of list) if (U.matchesTarget(c, r, target)) U.applyMotion(r.a, value, track.strength, a);
      }
    }
    const scale = a.scale ?? 1,
      font = a.fontScale ?? 1;
    for (const r of rows) {
      const item = r.a;
      if (item.hidden) continue;
      if (scale !== 1) {
        const box = U.viewport(d, item),
          [x, y] = U.anchor(box, item.anchor);
        item.x = x + (item.x - x) * scale;
        item.y = y + (item.y - y) * scale;
        for (const k of ['w', 'h', 'hitW', 'hitH', 'dx', 'dy', 'radius'])
          if (Number.isFinite(item[k])) item[k] *= scale;
      }
      if (item.font) item.font *= font * scale;
      if (a.contrast) {
        item.line = '#ffffff';
        if (['容器', '矩形面板'].includes(item.type)) item.color = '#001221';
        else if (item.hud) item.color = '#fff7a2';
        item.stroke = Math.max(2, item.stroke || 1);
      }
    }
  }
  const motionOf = U.motionOf;
  function feedbackIssues(c) {
    const list = [];
    for (const r of c.design.uiFeedback) {
      const tracks = r.tracks.filter((t) => !t.disabled);
      const issue = (message, severity = '警告', track) =>
        list.push({
          feedbackId: r.id,
          ...(track ? { trackId: track.id, channel: track.channel } : {}),
          message: r.name + ' · ' + message,
          severity
        });
      const visible = tracks.some(
        (t) =>
          t.channel === 'message' ||
          (t.channel === 'motion' &&
            t.strength !== 0 &&
            t.targets?.length &&
            motionOf(c, t).frames.some((f) => Object.keys(f.values).some((k) => k !== 'color')))
      );
      if ((r.important || tracks.some((t) => t.important)) && !visible)
        issue('重要信息缺少文字、图形或其他可见提示');
      for (const t of tracks) {
        if (t.channel === 'sound' && !U.fileFor(c.state, find(c.design.uiAssets, t.assetId)))
          issue(t.name + ' 缺少声音文件', '未验证', t);
        if (t.channel === 'haptic') issue(t.name + ' 需在目标手柄上验证', '未验证', t);
        if (t.channel === 'motion' && !t.targets?.length) issue(t.name + ' 尚未指定动效对象');
      }
    }
    return list;
  }
  U.walkSignals.push(receive);
  U.composers.push(composeFeedback);
  U.validators.push(({ uiDesign: d }) => {
    for (const p of d.uiPreviews) {
      const a = p.access;
      if (a == null) continue;
      check(U.plain(a), '无障碍设置无效');
      for (const [k, name] of [
        ['scale', '整体缩放'],
        ['fontScale', '文字缩放']
      ])
        if (k in a)
          check(Number.isFinite(a[k]) && a[k] >= 0.3 && a[k] <= 3, name + '必须在 30% 至 300% 之间');
      if ('vibration' in a)
        check(Number.isFinite(a.vibration) && a.vibration >= 0 && a.vibration <= 1, '振动强度无效');
      for (const k of [
        'contrast',
        'reduced',
        'noShake',
        'noFlash',
        'gentle',
        'muted',
        'captions',
        'direction',
        'visualSound',
        'noHaptic'
      ])
        if (k in a) check(typeof a[k] === 'boolean', '无障碍开关无效');
      if (a.vision) check(['normal', 'red', 'green', 'blue', 'mono'].includes(a.vision), '色觉模式无效');
    }
    for (const r of d.uiFeedback) {
      check(Object.hasOwn(U.effectTriggers, r.trigger), '反馈触发方式无效');
      if (r.trigger === 'event') check(typeof r.event === 'string' && !!r.event.trim(), '请填写反馈事件名');
      if (r.repeat != null) check(Number.isFinite(r.repeat) && r.repeat >= 0, '反馈重复间隔无效');
      U.unique(r.tracks, '反馈轨道');
      for (const t of r.tracks) {
        check(typeof t.name === 'string' && Object.hasOwn(U.feedbackChannels, t.channel), '反馈轨道类型无效');
        check(Number.isFinite(t.duration) && t.duration > 0, '反馈时长无效');
        if (t.effect)
          check(
            (t.channel === 'screen' && Object.hasOwn(visuals, t.effect)) ||
              (t.channel === 'camera' && Object.hasOwn(movements, t.effect)),
            '画面或镜头效果无效'
          );
        for (const k of ['dx', 'dy', 'priority']) if (k in t) check(Number.isFinite(t[k]), '反馈参数无效');
        for (const k of ['text', 'direction', 'until', 'group'])
          if (k in t) check(typeof t[k] === 'string', '提示文字或分组无效');
        for (const k of ['delay', 'ttl', 'cooldown', 'interval', 'step', 'trim'])
          if (k in t) check(Number.isFinite(t[k]) && t[k] >= 0, '反馈时间无效');
        if ('loops' in t) check(Number.isInteger(t.loops) && t.loops > 0 && t.loops <= 10000, '循环次数无效');
        if ('strength' in t)
          check(Number.isFinite(t.strength) && t.strength >= 0 && t.strength <= 1, '反馈强度无效');
        if (t.targets) check(Array.isArray(t.targets) && t.targets.every((o) => U.plain(o)), '动效对象无效');
        if (t.motionId) check(find(d.uiMotions, t.motionId), '缺少动效预设');
        if (t.color) check(/^#[0-9a-f]{6}$/i.test(t.color), '画面效果颜色无效');
        for (const [k, table] of [
          ['policy', policies],
          ['clock', feedbackClocks],
          ['timing', orderModes],
          ['interrupt', U.interruptModes],
          ['ease', U.easing],
          ['preset', U.motionNames],
          ['wave', waves]
        ])
          if (t[k]) check(Object.hasOwn(table, t[k]), '反馈模式无效');
      }
    }
  });
  Object.assign(U, {
    feedbackFrame,
    triggerFeedback,
    advanceFeedback,
    mixer,
    waveValue,
    access,
    feedbackIssues,
    policies,
    feedbackClocks,
    orderModes,
    visuals,
    movements,
    waves
  });
});
