'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  function outputs(notify = () => {}) {
    const voices = new Map();
    let device,
      run = 0;
    function clear() {
      for (const v of voices.values()) v.audio.pause();
      voices.clear();
    }
    function sync(c, play) {
      if (!play || document.hidden) {
        clear();
        return;
      }
      const needed = new Set();
      for (const t of c.feedback?.sound || []) {
        if (t.muted || t.missing || !t.strength) continue;
        const s = c.settings,
          game = t.clock === 'game';
        const rate = s.walk
          ? game
            ? U.timeScale(c, s.walk)
            : 1
          : game && s.holdGame
            ? 0
            : Number(s.fxSpeed || 1);
        if (rate <= 0) continue;
        const speed = Math.min(4, Math.max(0.25, rate));
        const key = JSON.stringify([t.jobId, t.assetId, t.seq, speed]);
        needed.add(key);
        if (voices.has(key)) continue;
        const asset = U.find(c.design.uiAssets, t.assetId);
        const data = U.fileFor(c.state, asset);
        if (!data) continue;
        const audio = new Audio(data);
        const offset = Math.max(0, t.time + (t.trim || 0));
        audio.volume = Math.min(1, t.strength);
        audio.loop = !!t.loopAudio;
        audio.playbackRate = speed;
        audio.currentTime = asset.duration && t.loopAudio ? offset % asset.duration : offset;
        const v = { audio };
        voices.set(key, v);
        audio
          .play()
          .then(() => {
            if (voices.get(key) === v) notify(t, '已开始播放');
          })
          .catch(() => {
            if (voices.get(key) === v) notify(t, '未播放，请检查音频格式或浏览器限制');
          });
      }
      for (const [key, v] of voices)
        if (!needed.has(key)) {
          v.audio.pause();
          voices.delete(key);
        }
    }
    function stopVibration() {
      run++;
      const current = device;
      device = null;
      if (current?.reset) Promise.resolve(current.reset()).catch(() => {});
    }
    async function vibrate(t, access) {
      stopVibration();
      if (access.noHaptic || access.vibration === 0) return '已关闭振动';
      if (!navigator.getGamepads) return '此浏览器不支持手柄试振，当前仅显示波形';
      const pad = Array.from(navigator.getGamepads()).find(
        (p) => p?.connected && p.vibrationActuator?.playEffect
      );
      if (!pad) return '没有可试振的手柄，当前仅显示波形';
      const serial = run;
      device = pad.vibrationActuator;
      const ms = Math.max(30, Math.min(3000, t.duration * 1000));
      const steps = Math.min(24, Math.ceil(ms / 55));
      try {
        for (let i = 0; i < steps; i++) {
          if (serial !== run || document.hidden) return '已停止试振';
          const q = Math.min(
            1,
            (t.strength ?? 1) * (access.vibration ?? 1) * U.waveValue(t.wave, (i + 0.5) / steps)
          );
          const result = await device.playEffect('dual-rumble', {
            duration: Math.ceil(ms / steps),
            startDelay: 0,
            weakMagnitude: q,
            strongMagnitude: q * 0.75
          });
          if (result !== 'complete') return '手柄未完成试振，请重新检查连接';
        }
        return '手柄已执行试振，请核对实际触感';
      } catch {
        return '手柄不支持当前试振方式，当前仅显示波形';
      } finally {
        if (serial === run) device = null;
      }
    }
    const stop = () => {
      clear();
      stopVibration();
    };
    return { sync, stop, vibrate, clear };
  }
  U.outputs = outputs;
});
