'use strict';
(() => {
  const { $ } = K;
  K.installSplitEdges = ({ active, names, switchTo, snapshot, toast }) => {
    let dragging = '';
    const zone = document.createElement('div');
    zone.id = 'ia-edge';
    zone.hidden = true;
    document.body.append(zone);
    const reset = () => {
      dragging = '';
      zone.hidden = true;
    };
    const nav = $('.workspace-nav');
    for (const button of nav.querySelectorAll('[data-area]')) button.draggable = true;
    nav.addEventListener('dragstart', (e) => {
      const id = e.target.closest('[data-area]')?.dataset.area;
      if (!id || !e.dataTransfer) return;
      dragging = id;
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('application/x-kapsule-area', id);
    });
    nav.addEventListener('dragend', reset);
    function target(e) {
      const pair = snapshot();
      const box = (pair ? $('#ia-split') : $('#' + active() + '-area')).getBoundingClientRect();
      const { x, y, width: w, height: h } = box;
      const dx = e.clientX - x,
        dy = e.clientY - y;
      if (dx < 0 || dy < 0 || dx > w || dy > h) return;
      const horizontal = Math.min(dx, w - dx),
        vertical = Math.min(dy, h - dy);
      if (Math.min(horizontal, vertical) > Math.min(w * 0.25, h * 0.25, 115)) return;
      const stacked = vertical < horizontal;
      const first = stacked ? dy < h / 2 : dx < w / 2;
      const label = stacked ? (first ? '上' : '下') : first ? '左' : '右';
      const peer = pair ? pair.ids[first ? 1 : 0] : active();
      const left = first || stacked ? x : x + w / 2,
        top = first || !stacked ? y : y + h / 2;
      Object.assign(zone.style, {
        left: left + 'px',
        top: top + 'px',
        width: (stacked ? w : w / 2) + 'px',
        height: (stacked ? h / 2 : h) + 'px'
      });
      zone.textContent = peer === dragging ? '两侧请选择不同的工作区' : `${label}侧打开${names[dragging]}`;
      const ids = first ? [dragging, peer] : [peer, dragging];
      return {
        ids,
        vertical: stacked,
        ratio: 0.5,
        locked: pair?.locked.filter((id) => ids.includes(id)) || []
      };
    }
    for (const type of ['dragover', 'drop'])
      document.addEventListener(
        type,
        (e) => {
          if (!dragging) return;
          e.preventDefault();
          e.stopPropagation();
          const pair = target(e);
          zone.hidden = !pair;
          if (type === 'dragover') {
            if (e.dataTransfer) e.dataTransfer.dropEffect = pair ? 'copy' : 'none';
            return;
          }
          const id = dragging;
          reset();
          if (!pair) return;
          if (pair.ids[0] === pair.ids[1]) return toast('两侧请选择不同的工作区');
          switchTo(id, { layout: pair });
        },
        true
      );
  };
})();
