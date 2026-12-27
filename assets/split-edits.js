'use strict';
(() => {
  const { $ } = K;
  const caption = {
    'cap-title': '修改胶囊名称',
    'cap-summary': '修改胶囊摘要',
    'cap-notes': '修改胶囊备注',
    'cap-tags': '修改胶囊标签',
    'board-title-input': '修改工程名称',
    'role-tag': '修改实例身份',
    'btn-new-capsule': '新建胶囊',
    'btn-cap-delete': '删除胶囊',
    'btn-auto-layout': '按分组整理',
    'layout-systems': '按系统整理'
  };
  const movement = {
    graph: '移动画布实例',
    level: '移动关卡实例',
    behavior: '移动行为节点',
    ui: '移动界面元素',
    mapping: '移动控件',
    cycle: '移动阶段',
    economy: '移动流向节点',
    progression: '移动成长项'
  };
  const field = 'input,select,textarea,[contenteditable=true]';
  const lookup = `[type=search],#writing-actions [name=column-set],#writing-actions [name=review-status],#pool-search,#pool-group-filter,#perspective,#label-mode,[data-bind=search],
 [data-bind=filter],[data-bfield=query],#guide input,.subbar select,#ld-options input,#ld-bottom [name=walkScrub],
 [data-ui-setting],[data-change=node],[data-change=interfacePlan],[data-change=interfaceDevice],
 [data-change=scene],[data-change=plan],[data-field=graph].pg-switch,[data-field=search],
 [data-lab-field=sideView],[data-lab-field=sideId],[data-bfield=reference], [data-bfield=group], [data-bfield=filter],#ec-playback input,#ec-playback select`;
  const graphBrowse = `[data-panel],[data-tab],[data-shared],[data-filter-group],[data-filter-rel],[data-toggle-group],
 [data-pool-action=locate],[data-jump-edge],[data-jump-node],#btn-goto-groups,#btn-cancel-connect,#cap-references,#btn-jump-own-sys,#to-behavior,#to-mapping,#to-writing,#btn-snap-grid,
 #btn-zoom-in,#btn-zoom-out,#btn-zoom-reset,#btn-fit-view,#btn-mode-select,#guide button,[data-guide]`;
  function labelFor(id, e) {
    const el = e.target;
    if (caption[el.id]) return caption[el.id];
    if (el.matches?.(field)) {
      const label =
        el.getAttribute('aria-label') || el.labels?.[0]?.firstChild?.textContent?.trim() || el.placeholder;
      if (label && label.length <= 18) return '修改' + label;
    }
    if (e.type === 'keydown') {
      if (e.key.startsWith('Arrow')) return movement[id];
      if (['Delete', 'Backspace'].includes(e.key)) return '删除所选对象';
      if (e.ctrlKey || e.metaKey) return { v: '粘贴', x: '剪切', d: '复制所选对象' }[e.key.toLowerCase()];
    }
    if (e.type === 'submit') {
      const title = el.closest('dialog')?.querySelector('h2,strong')?.textContent.trim();
      if (title && title.length <= 30) return title;
    }
    const btn = el.closest?.('button');
    if (btn) {
      const label = (btn.title || btn.getAttribute('aria-label') || btn.innerText || '').trim().split('\n')[0];
      if (label && label.length <= 24 && !/^(确认|确定|应用|保存)$/.test(label)) return label;
    }
    if (e.type === 'pointerup' && el.closest?.('canvas,#canvas-viewport,[data-ui-id]')) return movement[id];
  }
  K.createPaneEdits = ({ active, split, toast, drawArea, project }) => {
    const names = Object.fromEntries(
      [...document.querySelectorAll('[data-area]')].map((b) => [b.dataset.area, b.textContent])
    );
    const locked = split.locked;
    const canChange = (id = active()) => {
      if (!locked(id)) return true;
      toast(names[id] + '为只读参考，解除只读后才能修改');
      return false;
    };
    let event, operation;
    function perform(area, title, fn) {
      const previous = operation;
      operation = { area, title };
      try {
        return fn();
      } finally {
        operation = previous;
      }
    }
    const stop = (e, id) => {
      if (e.cancelable) e.preventDefault();
      e.stopImmediatePropagation();
      canChange(id);
    };
    function protect(e) {
      const el = e.target;
      const id = el.closest?.('.ia-pane[data-pane]')?.dataset.pane;
      if (!id || !locked(id) || el.closest('[data-panel], #guide')) return;
      const control = el.closest(field);
      if (e.type === 'drop' || e.type === 'paste' || e.type === 'cut') {
        if (!control?.matches(lookup)) stop(e, id);
        return;
      }
      if (control && !control.matches(lookup)) {
        if (
          e.type === 'focusin' &&
          control.matches('textarea,input:not([type=checkbox],[type=radio],[type=range])') &&
          !control.readOnly
        ) {
          control.readOnly = true;
          control.dataset.iaReadonly = '';
        }
        if (['input', 'change', 'beforeinput'].includes(e.type)) {
          if (e.type !== 'beforeinput') {
            if (control.type === 'checkbox' || control.type === 'radio')
              control.checked = control.defaultChecked;
            else if (control.matches('select'))
              control.value =
                [...control.options].find((o) => o.defaultSelected)?.value || control.options[0]?.value || '';
            else control.value = control.defaultValue;
          }
          stop(e, id);
        }
        if (
          e.type === 'click' &&
          control.matches('select,input[type=checkbox],input[type=radio],input[type=color],input[type=file]')
        )
          stop(e, id);
      }
      if (e.type === 'click' && id === 'graph' && el.closest('button') && !el.closest(graphBrowse)) stop(e, id);
    }
    for (const type of ['focusin', 'beforeinput', 'change', 'input', 'paste', 'cut', 'drop', 'click'])
      document.addEventListener(type, protect, true);
    for (const type of ['pointerup', 'click', 'keydown', 'change', 'input', 'drop', 'submit'])
      window.addEventListener(
        type,
        (e) => {
          event = e;
          setTimeout(() => {
            if (event === e) event = null;
          }, 0);
        },
        true
      );
    window.addEventListener(
      'keydown',
      (e) => {
        const id = active();
        if (!locked(id) || e.isComposing || e.keyCode === 229 || e.target.closest?.(field + ',dialog,#guide'))
          return;
        const key = e.key.toLowerCase();
        const change =
          e.metaKey || e.ctrlKey
            ? ['z', 'y', 'v', 'x', 'd', 'g'].includes(key)
            : ['backspace', 'delete', 'f2'].includes(key);
        if (change) stop(e, id);
      },
      true
    );
    function action(area = active(), title) {
      const owner = event?.target.id === 'board-title-input' ? 'project' : area;
      const label =
        title ||
        (operation?.area === owner && operation.title) ||
        (event && labelFor(owner, event)) ||
        '修改设计';
      return { area: owner, label: (names[owner] || '工程') + ' · ' + label };
    }
    // Only refresh the other editor after the committing editor has finished its own selection update.
    const queued = new Set();
    function changed(id = active()) {
      const target = split.other(split.includes(id) ? id : active());
      if (!target || queued.has(target)) return;
      const owner = project();
      queued.add(target);
      queueMicrotask(() => {
        queued.delete(target);
        if (owner === project() && split.includes(target)) drawArea(target, true);
      });
    }
    return { canChange, locked, action, changed, perform };
  };
})();
