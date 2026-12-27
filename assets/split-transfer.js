'use strict';
(() => {
  const { $, esc } = K;
  const root = () => $('#ia-split');
  const captions = {
    graph: '放置画布实例',
    level: '放置关卡实例',
    progression: '添加成长项',
    behavior: '关联行为胶囊',
    cycle: '添加阶段引用',
    ui: '放置界面元素',
    mapping: '绑定操作',
    economy: '创建库存',
    writing: '关联文案'
  };
  function sourceId(from, el, s) {
    switch (from) {
      case 'level': {
        const r = el.closest('[data-item],[data-tree],[data-layer]');
        if (!r) return;
        return r.dataset.item || s.levelDesign.objects.find((o) => o.id === r.dataset.tree)?.capsuleId || '';
      }
      case 'behavior':
        return el.closest('[data-drag=capsule]')?.dataset.val;
      case 'mapping':
        return el.closest('[data-capsule]')?.dataset.capsule;
      case 'economy':
        return el.closest('[data-item]')?.dataset.item;
      case 'ui':
        return el.closest('[data-ui=capsule]')?.dataset.id;
    }
  }
  K.createSplitTransfer = ({ split, links, focus, edits, editors, project, getState, toast }) => {
    const pane = (id) => split.button(id, 'select')?.closest('.ia-pane[data-pane]');
    let drag;
    function send(from, refs, ev) {
      const to = split.other(from);
      if (!to || !split.includes(from)) return false;
      const hit = ev && document.elementFromPoint(ev.clientX, ev.clientY);
      if (ev && (!hit || !pane(to).contains(hit))) return false;
      if (!edits.canChange(to)) return true;
      const available = getState().items.filter((i) => refs?.includes(i.id));
      if (!available.length) {
        toast('只能复用工程胶囊。连线、图层和其他局部结构保留在原工作区');
        return true;
      }
      const owner = project();
      const point = ev ? { clientX: ev.clientX, clientY: ev.clientY, altKey: ev.altKey, hit } : null;
      const apply = (id) => {
        if (project() !== owner || to !== split.other(from) || !getState().items.some((i) => i.id === id)) {
          toast('胶囊或目标工作区已变化，请重新选择');
          return;
        }
        if (!edits.canChange(to)) return;
        const target = editors[to].useCapsule;
        if (!target) {
          toast(split.names[to] + '暂不接收胶囊');
          return;
        }
        focus(to);
        // A native dialog returns focus to its invoker. Anchor it in the receiving workspace.
        pane(to).focus({ preventScroll: true });
        edits.perform(to, captions[to], () => target(id, point));
        links.schedule();
      };
      if (available.length === 1) apply(available[0].id);
      else
        K.form(
          '选择要复用的胶囊',
          `<label>在${esc(split.names[to])}使用<select class="field-input" name="capsule">${available.map((r, i) => `<option value="${esc(r.id)}">${esc(r.title)}（${i + 1}）</option>`).join('')}</select></label>`,
          ({ capsule }) => {
            setTimeout(() => apply(capsule), 0);
          },
          [['ok', '继续']]
        );
      return true;
    }
    const cross = (from, id, ev) => send(from, id ? [id] : [], ev);
    const src = (el) => el.closest('.ia-pane[data-pane]')?.dataset.pane;
    root().addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-panel=use]');
      if (!b) return;
      const from = src(b);
      send(from, links.current(from)?.refs);
    });
    root().addEventListener(
      'dragstart',
      (ev) => {
        const from = src(ev.target);
        if (!from) return;
        let refs;
        if (ev.target.closest('[data-panel=use]')) {
          refs = links.current(from)?.refs;
          ev.dataTransfer.setData('application/x-kapsule-workbench', JSON.stringify(refs || []));
          ev.dataTransfer.effectAllowed = 'copy';
        } else {
          const id = sourceId(from, ev.target, getState());
          if (id === undefined) return;
          refs = [id];
        }
        drag = { from, refs, owner: project() };
      },
      true
    );
    function clear() {
      drag = null;
      root().querySelector('.ia-receive')?.classList.remove('ia-receive');
    }
    document.addEventListener('dragend', clear, true);
    window.addEventListener('blur', clear);
    for (const type of ['dragover', 'drop'])
      root().addEventListener(
        type,
        (ev) => {
          if (!drag) return;
          const { from, refs, owner } = drag;
          const to = split.other(from),
            target = pane(to);
          const over = target?.contains(ev.target);
          target?.classList.toggle('ia-receive', !!over && type === 'dragover');
          if (type === 'drop') clear();
          if (!over) return;
          ev.preventDefault();
          ev.stopImmediatePropagation();
          if (type === 'dragover')
            ev.dataTransfer.dropEffect = ev.dataTransfer.effectAllowed === 'move' ? 'move' : 'copy';
          else if (owner === project()) send(from, refs, ev);
        },
        true
      );
    return cross;
  };
})();
