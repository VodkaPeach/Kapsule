'use strict';
(() => {
  const B = window.SB,
    X = window.WorkspaceIO,
    { button, box } = X.ui,
    { esc } = K;
  function reviewText(c, target, details) {
    const picks = c.taskChoices || [];
    let text = '';
    if (picks.length)
      text += details(
        '接收的修改 · ' + picks.filter((p) => p.on).length + ' / ' + picks.length,
        picks
          .map((p, i) => {
            const label = B.taskLabels[p.f];
            const name = p.name + (label ? ' · ' + label : '');
            return box('behaviorPick', name + ' · ' + p.before + ' → ' + p.after, p.on, String(i));
          })
          .join(''),
        true
      );
    if (c.destination) {
      text += X.ui.select(
        'behaviorDestination',
        '共享修改的应用范围',
        c.destination.options,
        c.destination.value
      );
      if (c.destination.hint) text += '<p>' + esc(c.destination.hint) + '</p>';
    }
    const impacts = c.destination?.impacts || B.impactReport(target, c);
    if (impacts.length) {
      const narrowed = Boolean(c.destination?.hint);
      text += details(
        narrowed ? '对照更新全部使用方时的影响' : '共享影响 · ' + impacts.length,
        impacts.map(esc).join('<br>'),
        !narrowed
      );
    }
    const cases = B.relatedCases(c);
    if (cases.length && c.changed) {
      text +=
        '<div class="io-list">' +
        button('behaviorTests', '先运行相关用例（' + cases.length + '）') +
        '<div id="io-behavior-results" role="status">使用预览中的设计。结果仅供本次核对。</div></div>';
    }
    return text;
  }
  function bindBehaviorReview({ at, $ }, c, opt, render, active) {
    const btn = at('behaviorTests');
    let running = false;
    if (btn)
      btn.onclick = async () => {
        const out = $('#io-behavior-results');
        if (running) {
          running = false;
          btn.disabled = true;
          return;
        }
        running = true;
        const title = btn.textContent;
        btn.textContent = '停止运行';
        out.textContent = '正在运行…';
        const live = () => running && active();
        const show = (rows, total) => {
          out.innerHTML =
            '<strong>已运行 ' +
            rows.length +
            ' / ' +
            total +
            '</strong><br>' +
            rows
              .map((a) =>
                esc(a.name + ' · ' + (B.verdicts[a.status] || '无法执行') + (a.reason ? ' · ' + a.reason : ''))
              )
              .join('<br>');
        };
        try {
          await B.checkCases(c, show, live);
          if (active() && !running) out.append(' · 已停止');
        } catch (e) {
          if (active()) out.textContent = e.message;
        } finally {
          running = false;
          btn.textContent = title;
          btn.disabled = false;
        }
      };
    return (el) => {
      if (el.name === 'behaviorDestination') {
        opt.behaviorDestination = el.value;
        render();
        return true;
      }
      if (el.name !== 'behaviorPick') return false;
      const key = c.taskChoices[+el.value].key;
      const skip = new Set(opt.behaviorSkip || []);
      if (el.checked) skip.delete(key);
      else skip.add(key);
      opt.behaviorSkip = [...skip];
      opt.decisions = {};
      render();
      return true;
    };
  }
  Object.assign(B, { reviewText, bindBehaviorReview });
})();
