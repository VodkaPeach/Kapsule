'use strict';
(() => {
  const U = window.UID,
    { choice, number, $ } = K;
  const { B, part, uiNote: note, decide, checkBox, grid, line } = U;
  const switches = {
    contrast: '高对比度',
    reduced: '减少动态效果',
    noShake: '关闭镜头震动',
    noFlash: '关闭闪烁',
    gentle: '降低视觉刺激',
    muted: '静音',
    captions: '声音字幕',
    direction: '标明声音方向',
    visualSound: '重要声音增加文字提示',
    noHaptic: '关闭手柄振动'
  };
  const scales = { scale: '整体缩放 %', fontScale: '文字缩放 %', vibration: '振动强度 %' };
  function accessForm(a) {
    return (
      grid(
        choice('vision', '色觉模拟', Object.entries(U.vision), a.vision || 'normal'),
        ...Object.entries(scales).map(([k, label]) =>
          number(k, label, Math.round((a[k] ?? 1) * 100), k === 'vibration' ? 0 : 30, 1)
        )
      ) +
      grid(...Object.entries(switches).map(([k, title]) => checkBox(k, title, a[k]))) +
      line('缩放范围为 30% 至 300%。色觉模拟供设计对照，需在目标设备复核。')
    );
  }
  function readAccess(d) {
    U.check(
      +d.scale <= 300 && +d.fontScale <= 300 && +d.vibration <= 100,
      '整体与文字缩放上限为 300%，振动强度上限为 100%'
    );
    return {
      vision: d.vision,
      ...Object.fromEntries(Object.keys(scales).map((k) => [k, +d[k] / 100])),
      ...Object.fromEntries(Object.keys(switches).map((k) => [k, !!d[k]]))
    };
  }
  Object.assign(U, { readAccess, accessForm });
  U.editors.push((E) => {
    const { s, host, draw } = E;
    const status = new Map();
    const output = U.outputs((t, text) => {
      status.set(t.id, text);
      if (text.includes('未播放')) host.toast(text);
    });
    const access = () => {
      E.dispatch('freeze');
      const a = U.access(E.c);
      decide(
        '无障碍预览',
        accessForm(a),
        (d, key) => {
          const next = key === 'reset' ? {} : readAccess(d);
          if (s.walk) E.walkCommand({ type: 'preview', changes: { access: next } });
          else if (s.view === 'preview') {
            E.preview().access = next;
            draw();
          } else {
            s.access = next;
            draw();
          }
        },
        [
          ['ok', '预览'],
          ['reset', '恢复默认']
        ]
      );
    };
    const accessButton = () => B('access', 'eye', '无障碍');
    E.extend('previewTools', accessButton);
    E.extend('walkTools', accessButton);
    E.extend('feedbackTools', accessButton);
    E.on('view', (from, to) => {
      if (to !== 'feedback') delete s.access;
    });
    E.on('stop', output.stop);
    E.on('freeze', output.stop);
    E.on('rewind', output.stop);
    E.on('paint', () => output.sync(E.c, !!s.playing || !!E.walkPlaying?.()));
    E.on('audioStop', output.stop);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) E.dispatch('freeze');
    });
    E.outputStatus = (id) => status.get(id);
    E.output = output;
    E.actions.access = access;
  });
})();
