'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  const { check, plain, find } = U;
  U.register('uiMotions', '界面动效', ['frames'], ['duration', 'ease', 'alternate', 'loops', 'interrupt']);
  U.refs.motionId = 'uiMotions';
  const channels = {
    motion: '界面动效',
    message: '文字提示',
    sound: '声音',
    screen: '画面效果',
    camera: '镜头',
    haptic: '手柄触觉'
  };
  const effectTriggers = {
    manual: '手动播放',
    event: '游戏事件',
    open: '页面打开',
    close: '页面关闭',
    state: '状态变化',
    action: '映射动作',
    route: '界面响应',
    start: '开始走查'
  };
  const interruptModes = { finish: '立即结束', reverse: '从当前位置倒放', continue: '从当前进度继续' };
  const easing = {
    linear: '匀速',
    slowIn: '加速',
    slowOut: '减速',
    smooth: '先慢后快再慢',
    step: '保持到下一帧'
  };
  const curve = (key, t) =>
    key === 'smooth'
      ? t * t * (3 - 2 * t)
      : key === 'slowIn'
        ? t * t
        : key === 'slowOut'
          ? 1 - (1 - t) ** 2
          : key === 'step'
            ? +(t === 1)
            : t;
  const motionKeys = {
    x: '水平偏移',
    y: '垂直偏移',
    alpha: '不透明度 %',
    scale: '缩放倍数',
    angle: '旋转角度',
    fill: '填充比例',
    number: '滚动数字',
    mask: '遮罩比例',
    color: '颜色'
  };
  const presets = {
    fade: ['淡入', { alpha: 0 }, { alpha: 100 }],
    out: ['淡出', { alpha: 100 }, { alpha: 0 }],
    slide: ['从下方滑入', { y: 85, alpha: 0 }, { y: 0, alpha: 100 }],
    pop: ['轻弹', { scale: 0.8, alpha: 40 }, { scale: 1.06, alpha: 100 }, { scale: 1 }],
    shake: ['左右摆动', { x: 0 }, { x: -9 }, { x: 8 }, { x: -5 }, { x: 0 }],
    rotate: ['旋转', { angle: 0 }, { angle: 360 }],
    pulse: ['颜色脉冲', { color: '#ff8978' }, { color: '#fff1dd' }, { color: '#ff8978' }],
    fill: ['进度填充', { fill: 0 }, { fill: 1 }],
    count: ['数字滚动', { number: 0 }, { number: 100 }],
    reveal: ['遮罩展开', { mask: 0 }, { mask: 1 }]
  };
  const motionNames = Object.fromEntries(Object.entries(presets).map(([key, v]) => [key, v[0]]));
  const builtins = Object.fromEntries(
    Object.entries(presets).map(([key, [name, ...values]]) => [
      key,
      {
        name,
        ease: 'smooth',
        frames: values.map((values, i, rows) => ({ at: i / (rows.length - 1), values }))
      }
    ])
  );
  const preset = (key = 'fade') =>
    structuredClone(Object.hasOwn(builtins, key) ? builtins[key] : builtins.fade);
  const motionOf = (c, t) =>
    find(c.design.uiMotions, t.motionId) ||
    (Object.hasOwn(builtins, t.preset) ? builtins[t.preset] : builtins.fade);
  const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const mixColor = (a, b, t) =>
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.round(mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), clamp(t)))
          .toString(16)
          .padStart(2, '0')
      )
      .join('');
  // Sparse keyframes affect only the channels they explicitly declare.
  function interpolate(frames, time, ease = 'linear') {
    const channels = new Map();
    for (const frame of frames) {
      for (const [k, value] of Object.entries(frame.values)) {
        if (!channels.has(k)) channels.set(k, []);
        channels.get(k).push({ at: frame.at, value, ease: frame.ease });
      }
    }
    const result = {};
    for (const [k, keys] of channels) {
      const next = keys.findIndex((f) => f.at >= time);
      if (next <= 0) {
        result[k] = (next === 0 ? keys[0] : keys.at(-1)).value;
        continue;
      }
      const a = keys[next - 1],
        b = keys[next];
      const t = curve(a.ease || ease, clamp((time - a.at) / (b.at - a.at)));
      result[k] = k === 'color' ? mixColor(a.value, b.value, t) : mix(a.value, b.value, t);
    }
    return result;
  }
  const offset = (track, index) =>
    track.timing === 'serial'
      ? index * track.duration
      : track.timing === 'stagger'
        ? index * (track.step ?? 0.1)
        : 0;
  const cycle = (t) => t.duration + offset(t, Math.max(0, (t.targets?.length || 1) - 1));
  const trackEnd = (t) =>
    (t.delay || 0) +
    cycle(t) * Math.max(1, t.loops || 1) +
    (t.interval || 0) * Math.max(0, (t.loops || 1) - 1);
  function sampleTrack(t, elapsed, index = 0) {
    const local = elapsed - (t.delay || 0),
      length = cycle(t),
      period = length + (t.interval || 0),
      last = (t.loops || 1) - 1;
    const seq = clamp(Math.floor(local / period), 0, last);
    const position = local - seq * period;
    const played = position - offset(t, index);
    const done = local >= length + period * last;
    const progress = clamp(played / t.duration);
    return {
      progress: t.alternate && seq % 2 ? 1 - progress : progress,
      playing: played >= 0 && played < t.duration,
      seq,
      done,
      time: played
    };
  }
  function validFrames(frames) {
    check(Array.isArray(frames) && frames.length > 0, '需要至少一个关键帧');
    let last = -1;
    for (const f of frames) {
      check(
        plain(f) && Number.isFinite(f.at) && f.at >= 0 && f.at <= 1 && f.at > last && plain(f.values),
        '关键帧时间必须递增且在 0 到 1 之间'
      );
      check(!f.ease || Object.hasOwn(easing, f.ease), '关键帧缓动无效');
      last = f.at;
      check(Object.keys(f.values).length, '关键帧缺少动画属性');
      for (const [k, v] of Object.entries(f.values)) {
        check(
          Object.hasOwn(motionKeys, k) &&
            (k === 'color' ? typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) : Number.isFinite(v)),
          '关键帧属性无效'
        );
        if (['mask', 'fill', 'alpha'].includes(k))
          check(v >= 0 && v <= (k === 'alpha' ? 100 : 1), '关键帧比例越界');
        if (k === 'scale') check(v > 0 && v <= 100, '关键帧缩放无效');
      }
    }
  }
  function motionTarget(c, n) {
    return n.pageId
      ? { nodeId: n.id, pageId: n.pageId }
      : n.hud
        ? { nodeId: n.id, sheetRef: c.sheet.id }
        : { nodeId: n.id, planRef: c.scheme.id };
  }
  function matchesTarget(c, r, o) {
    if (
      (o.pageId && o.pageId !== r.n.pageId) ||
      (o.sheetRef && o.sheetRef !== c.sheet.id) ||
      (o.planRef && o.planRef !== c.scheme?.id)
    )
      return false;
    if (
      (o.componentId && o.componentId !== r.a.componentId) ||
      (o.capsuleId && o.capsuleId !== r.a.capsuleId) ||
      (o.displayId && o.displayId !== r.a.displayId)
    )
      return false;
    if (o.nodeId && (o.nodeId !== r.n.id || (o.pageId || '') !== (r.n.pageId || ''))) return false;
    if (o.nodeId && !o.pageId && ((o.sheetRef && !r.n.hud) || (o.planRef && r.n.hud))) return false;
    if (o.slot && (!U.controlKeys?.(r.n) || o.slot >= U.controlKeys(r.n).length)) return false;
    return !!(o.nodeId || o.pageId || o.componentId || o.capsuleId || o.displayId);
  }
  function applyMotion(a, v, strength = 1, access = {}) {
    const k = access.reduced ? 0 : strength;
    a.x += (v.x || 0) * k;
    a.y += (v.y || 0) * k;
    a.angle += (v.angle || 0) * k;
    if (v.scale != null) {
      const scale = mix(1, v.scale, k);
      for (const key of ['w', 'h', 'font', 'radius']) if (Number.isFinite(a[key])) a[key] *= scale;
    }
    if (v.alpha != null) a.alpha *= mix(1, v.alpha / 100, strength);
    if (v.color) a.color = mixColor(a.color || '#ffffff', v.color, strength);
    if (v.mask != null) a.mask = mix(1, v.mask, k);
    if (v.number != null) {
      const f = a.display?.format;
      a.sample = f ? U.formatValue(v.number, f, a.display.max) : String(Math.round(v.number));
    }
    if (v.fill != null) {
      a.fillRatio = clamp(v.fill);
    }
  }
  U.validators.push(({ uiDesign: d }) => {
    for (const m of d.uiMotions) {
      validFrames(m.frames);
      check(!m.ease || Object.hasOwn(easing, m.ease), '动效缓动无效');
      check(m.duration == null || (Number.isFinite(m.duration) && m.duration > 0), '动效时长无效');
    }
  });
  Object.assign(U, {
    motionKeys,
    motionNames,
    preset,
    easing,
    curve,
    trackEnd,
    sampleTrack,
    motionOf,
    motionTarget,
    matchesTarget,
    applyMotion,
    interpolate,
    validFrames,
    interruptModes,
    feedbackChannels: channels,
    effectTriggers
  });
});
