'use strict';
(() => {
  const { $ } = K;
  // A compact pane keeps its existing views mounted. The working position and scroll belong to the editor.
  K.adaptInnerViews = (split) => {
    function adapt(id, container, selector, names) {
      const tabs = document.createElement('nav');
      tabs.className = 'ia-inner-tabs';
      tabs.hidden = true;
      tabs.setAttribute('aria-label', split.names[id] + '内部视图');
      container.before(tabs);
      let chosen = 0;
      function update(reset = false) {
        if (reset === true) chosen = 0;
        const views = [...container.querySelectorAll(selector)].filter((v) => !v.hidden);
        const stacked = container.classList.contains('sb-vertical');
        const space = stacked
          ? container.clientHeight + (tabs.hidden ? 0 : tabs.offsetHeight)
          : container.clientWidth;
        const fold = split.includes(id) && views.length > 1 && space < views.length * (stacked ? 260 : 380);
        if (chosen >= views.length) chosen = 0;
        tabs.hidden = !fold;
        if (fold && tabs.childElementCount !== views.length)
          tabs.replaceChildren(
            ...views.map((view, i) => {
              const b = document.createElement('button');
              b.type = 'button';
              b.dataset.inner = String(i);
              b.textContent = names[i] || '对照 ' + i;
              b.onclick = () => {
                chosen = i;
                update();
              };
              return b;
            })
          );
        for (const [i, b] of [...tabs.children].entries()) b.setAttribute('aria-pressed', String(chosen === i));
        for (const view of container.querySelectorAll(selector))
          view.classList.toggle('ia-inner-hidden', fold && !view.hidden && views[chosen] !== view);
        for (const grip of container.querySelectorAll('.ec-pane-handle'))
          grip.classList.toggle('ia-inner-hidden', fold);
      }
      const observer = new MutationObserver(() => update());
      observer.observe(container, { childList: true });
      if (id === 'behavior') {
        observer.observe($('#sb-reference'), { attributes: true, attributeFilter: ['hidden'] });
        observer.observe(container, { childList: true, attributes: true, attributeFilter: ['class'] });
      }
      new ResizeObserver(() => update()).observe(container);
      return { update, editing: () => tabs.hidden || !chosen };
    }
    const handlers = {
      behavior: adapt('behavior', $('#sb-panes'), ':scope > #sb-primary, :scope > #sb-reference', [
        '编辑图表',
        '对照图表'
      ]),
      economy: adapt('economy', $('#ec-content'), ':scope > .ec-layout > .ec-pane', [
        '主视图',
        '对照 1',
        '对照 2'
      ])
    };
    return {
      sync: (reset) => Object.values(handlers).forEach((v) => v.update(reset)),
      editing: (id) => handlers[id]?.editing() ?? true
    };
  };
})();
