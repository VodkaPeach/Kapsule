'use strict';
(() => {
  const G = window.GW,
    { btn, select, input, grid, actions, dialog, esc, title, empty, area, when } = G.ui;
  const pinned = (c) => c.s.pins || [];
  const pictures = (c) => window.KapsuleWorkbench?.pictures(c.p).list || [];
  function reference(c, key) {
    const [type, ...parts] = key.split('/'),
      id = parts.join('/');
    const value =
      type === 'rule'
        ? c.idx.standards.get(id)
        : type === 'capsule'
          ? c.p.items.find((a) => a.id === id)
          : type === 'image'
            ? pictures(c).find((v) => v.id === id)
            : c.idx.revisions.get(id);
    const name =
      type === 'capsule'
        ? value?.title
        : type === 'revision'
          ? title(c.idx.entries.get(value?.entryId), c.idx)
          : value?.name;
    return { type, id, value, name: name || '资料已失效' };
  }
  function pin(c, key) {
    c.s.pins = G.strings([...pinned(c), key]);
    c.s.pin = key;
    if (c.s.view === 'standards') {
      c.toast('已固定到写作参考栏');
      c.remember();
      return;
    }
    c.s.detail = 'references';
    c.draw();
    if (c.narrow) c.host.reveal('right');
  }
  function addReference(c) {
    const list = { rule: '写作规范', revision: '已批准文案', capsule: '关联胶囊', image: '工程图片' };
    const choices = (k) =>
      k === 'rule'
        ? c.w.standards.map((v) => [v.id, v.name])
        : k === 'revision'
          ? [...c.idx.official.values()].map((r) => [
              r.id,
              title(c.idx.entries.get(r.entryId), c.idx) + ' · ' + r.text.slice(0, 45)
            ])
          : k === 'image'
            ? pictures(c).map((v) => [v.id, v.name])
            : c.p.items.map((v) => [v.id, v.title]);
    dialog({
      title: '固定写作参考',
      content:
        select('kind', '资料类型', Object.entries(list)) +
        '<div data-reflist></div><p>只固定在本机，不会随 AI 任务自动发出。</p>',
      setup(form) {
        const load = () =>
          (form.querySelector('[data-reflist]').innerHTML = select(
            'id',
            '资料',
            [['', '请选择'], ...choices(form.elements.kind.value)],
            '',
            'required'
          ));
        form.elements.kind.onchange = load;
        load();
      },
      save(d) {
        pin(c, d.kind + '/' + d.id);
      }
    });
  }
  function insert(c, text) {
    const field = c.writeField?.();
    if (!field) return;
    field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.focus();
  }

  function referencePanel(c) {
    const list = pinned(c),
      key = list.includes(c.s.pin) ? c.s.pin : list[0],
      editing = c.s.view === 'write' && !c.s.reading;
    const tokens = G.related(c.idx, 'variables', c.s.id);
    const bar = actions(btn('add-reference', '＋ 固定资料'), btn('detail', '返回详情', 'context'));
    if (!key)
      return (
        '<div class="gw-section">' +
        bar +
        '<p>选择角色档案、世界观、术语、正式稿、胶囊或截图。切换文案时保留这些页签。</p></div>'
      );
    const { type, value: v, name, id } = reference(c, key);
    let content = '<p>资料已移除。</p>';
    if (v && type === 'rule')
      content =
        G.showRule(c, v) +
        (v.kind === 'term' && editing ? btn('insert-term', '插入术语', id, 'gw-primary') : '');
    if (v && type === 'capsule')
      content = `<h3>${esc(name)}</h3><p>${esc(v.summary)}</p>${v.attrs.map((a) => `<p>${esc(a.key)}　${esc(a.value)}</p>`).join('')}<p class="gw-muted">这里只显示内部策划资料。</p>`;
    if (v && type === 'image')
      content = v.data
        ? `<button type="button" class="gw-photo" data-gw="picture-zoom" data-key="${esc(key)}"><img src="${esc(v.data)}" alt="${esc(name)}"></button>`
        : '<p>图片尚未回填。</p>';
    if (v && type === 'revision') {
      const official = c.idx.official.get(G.track(v)) === v;
      content =
        `<h3>${esc(name)} · V${v.number}</h3><p class="gw-prose">${esc(v.text)}</p>` +
        (!official
          ? '<p class="gw-warning">此版本已不是当前正式稿。</p>'
          : editing
            ? btn('insert-name', '插入名称引用', id)
            : '');
    }
    return `<div class="gw-section gw-pinned">${bar}<nav>${list.map((k) => btn('read-pin', reference(c, k).name, k, '', `aria-pressed="${key === k}"`)).join('')}</nav>${content}${actions(btn('unpin', '取消固定', key))}${editing && tokens.length ? '<h3>插入变量</h3>' + actions(...tokens.map((v) => btn('insert-var', '{' + v.name + '}', v.id))) : ''}</div>`;
  }
  function describeRules(c, k) {
    const r = c.idx.revisions.get(k),
      x = G.contextOf(c.idx, r.entryId),
      all = G.activeStandards(c.p, r);
    dialog({
      title: '本稿依据 · V' + r.number,
      wide: true,
      cancel: '关闭',
      submit: '',
      content:
        `<p>${esc([x.stage, x.scene, x.emotion, G.intentions[x.intent]].filter(Boolean).join(' · '))}</p>` +
        (all.length
          ? all
              .map(
                (a) =>
                  `<details class="gw-history"><summary>${esc(a.rule.name)} · R${a.rule.number}　${esc(a.basis)}</summary>${G.showRule(c, a.rule)}</details>`
              )
              .join('')
          : '<p>当前没有匹配的规范。</p>') +
        G.ruleNotes(c.p, r)
          .map((v) => `<p>${esc(v.message)}　${esc(v.suggestion)}</p>`)
          .join('')
    });
  }
  function decisionHistory(c, d) {
    if (!d.standards?.length) return '';
    return (
      '<details><summary>当时的审核依据 · ' +
      d.standards.length +
      '</summary>' +
      d.standards
        .map((a) => {
          const row = c.idx.editions.get(a.stamp);
          return row
            ? `<details><summary>${esc(row.value.name)} · R${a.number}</summary><p>${esc(a.basis)}</p>${G.showRule(c, row.value)}</details>`
            : '';
        })
        .join('') +
      '</details>'
    );
  }
  function chooseExample(c, k) {
    const r = c.idx.revisions.get(k);
    dialog({
      title: '选入写作范例',
      content:
        grid(
          input('name', '范例名称', c.idx.entries.get(r.entryId).title, 'required'),
          select(
            'original',
            '对照原稿',
            [
              ['', '不选'],
              ...c.idx
                .all(r.entryId)
                .filter((a) => a.id !== k)
                .map((a) => [a.id, 'V' + a.number + ' · ' + a.text.slice(0, 44)])
            ],
            r.baseId
          ),
          area('reason', '修改与选择理由', '', 'required'),
          input('by', '署名', c.by, 'required')
        ) + `<p class="gw-prose">${esc(r.text)}</p>`,
      save(d) {
        c.change((t) => G.chooseExample(t, k, d), '已选入写作范例');
      }
    });
  }
  function setup(c) {
    Object.assign(c.handlers, {
      'pin-rule': (id) => pin(c, 'rule/' + id),
      'read-pin': (k) => {
        c.s.pin = k;
        c.draw();
      },
      'add-reference': () => addReference(c),
      references: () => {
        if (!c.e && c.w.entries.length) c.choose(c.w.entries.find((a) => !a.archived)?.id);
        if (c.s.view === 'standards') c.go('write');
        c.s.detail = 'references';
        c.draw();
        if (c.narrow) c.host.reveal('right');
      },
      unpin: (k) => {
        c.s.pins = pinned(c).filter((a) => a !== k);
        c.s.pin = c.s.pins[0];
        c.draw();
      },
      'picture-zoom': (k) => {
        const { name, value } = reference(c, k);
        dialog({
          title: name,
          content: `<img class="gw-large-photo" src="${esc(value.data)}" alt="${esc(name)}">`,
          wide: true,
          submit: '',
          cancel: '关闭'
        });
      },
      'insert-term': (k) => insert(c, c.idx.standards.get(k).name),
      'insert-name': (k) => {
        const r = c.idx.revisions.get(k);
        G.check(r?.entryId !== c.s.id && r.lang === c.lang, '请选择同一语言的其他文案');
        dialog({
          title: '插入名称引用',
          content:
            input('name', '变量名', '显示名称', 'required') + '<p>后续随本条名称的当前正式稿更新。</p>',
          save({ name }) {
            c.change(
              (t) =>
                G.variable(t, { entryId: c.s.id, name, type: 'name', ref: r.entryId, variant: r.variant }),
              '',
              false
            );
            insert(c, '{' + name + '}');
            c.draw();
          }
        });
      },
      'effective-rules': (k) => describeRules(c, k),
      'choose-example': (k) => chooseExample(c, k)
    });
  }
  const access = (c) => btn('references', '参考资料' + (pinned(c).length ? ' ' + pinned(c).length : ''));
  G.plugins.push({
    setup,
    writeTools: access,
    detail(c, e) {
      const x = G.contextOf(c.idx, e.id),
        r = c.r || c.latest();
      return `<section class="gw-section"><h3>剧情与规范 ${btn('story-context', '编辑', e.id)}</h3><p>${esc([x.stage, x.scene, x.emotion, x.id && G.intentions[x.intent]].filter(Boolean).join(' · '))}</p>${actions(access(c), r ? btn('effective-rules', '本稿依据', r.id) : '', c.formal() ? btn('choose-example', '选作范例', c.formal().id) : '')}</section>`;
    },
    reviewTools(c, r) {
      return actions(
        btn('effective-rules', '本稿依据', r.id),
        access(c),
        btn('story-context', '剧情语境', r.entryId),
        c.idx.status(r) === 'approved' ? btn('choose-example', '选作范例', r.id) : ''
      );
    }
  });
  Object.assign(G, { referencePanel, decisionHistory });
})();
