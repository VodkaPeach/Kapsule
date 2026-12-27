'use strict';
(() => {
  const G = window.GW,
    { btn, box, esc, area, input, actions, fieldData, grid, values, select, title, dialog } = G.ui;
  const split = (s) => G.strings((s || '').split(/[\n、，,]+/));
  const list = (k, label, v) => input(k, label, (v[k] || []).join('、'), 'placeholder="多项用顿号分隔"');
  const wordKeys = ['aliases', 'historic', 'avoid', 'banned', 'phrases', 'clues', 'contradicts'];
  const relKeys = ['capsules', 'related', 'levels', 'representative'];
  const multi = (name, label, items, selected = []) =>
    items.length ? select(name, label, items, selected, 'multiple size="4"') : '';
  function knowledge(v, i) {
    return `<fieldset data-belief><legend>角色 ${i + 1}</legend>${grid(input('who' + i, '表达者', v.speaker, 'required'), input('chapter' + i, '阶段', v.stage), input('belief' + i, '相信的说法', v.belief), box('knows' + i, '知道真相', '1', v.knows))}${btn('remove-belief', '移除认知', i)}</fieldset>`;
  }
  function disclosure(v, i) {
    return `<fieldset data-public><legend>披露范围 ${i + 1}</legend>${grid(input('stage' + i, '剧情阶段', v.stage), input('scene' + i, '场景', v.scene), input('condition' + i, '条件', v.condition), box('reveal' + i, '允许揭露真相', '1', v.reveal), area('public' + i, '此时可向玩家公开的内容', v.public, 'rows="2"'))}${btn('remove-public', '移除范围', i)}</fieldset>`;
  }
  function extra(v) {
    if (v.kind === 'term')
      return grid(
        input('full', '全称', v.full),
        input('short', '缩写', v.short),
        list('aliases', '允许别名', v),
        list('historic', '历史名称', v)
      );
    if (v.kind === 'voice')
      return grid(
        input('identity', '身份', v.identity),
        input('traits', '性格和说话习惯', v.traits),
        input('experience', '经历', v.experience),
        input('culture', '文化背景', v.culture),
        input('address', '称呼方式', v.address),
        list('phrases', '常用词与口头禅', v)
      );
    if (v.kind === 'world' || v.kind === 'document')
      return (
        area('secret', '内部真相', v.secret, 'rows="3"') +
        grid(list('clues', '透露真相的关键词', v), list('contradicts', '与事实冲突的说法', v)) +
        `<div data-declarations>${(v.disclosure || []).map(disclosure).join('')}</div>${btn('add-public', '＋ 披露阶段')}<div data-beliefs>${(v.knowledge || []).map(knowledge).join('')}</div>${btn('add-belief', '＋ 角色认知')}`
      );
    if (v.kind === 'example')
      return grid(
        area('before', '原稿或反例', v.before),
        area('after', '定稿或示例', v.after),
        area('lesson', '选择或修改理由', v.lesson)
      );
    return list('phrases', '推荐用语', v);
  }
  function dataFor(form, old) {
    const d = fieldData(form);
    const v = { ...old, ...d, enabled: !!d.enabled, hard: !!d.hard, limit: Number(d.limit) };
    for (const k of wordKeys) if (k in d) v[k] = split(d[k]);
    for (const k of relKeys) if (form.elements.namedItem(k)) v[k] = values(form, k);
    if (['world', 'document'].includes(v.kind)) {
      v.disclosure = [...form.querySelectorAll('[data-public]')].map((_, i) => ({
        stage: d['stage' + i],
        scene: d['scene' + i],
        condition: d['condition' + i],
        reveal: !!d['reveal' + i],
        public: d['public' + i]
      }));
      v.knowledge = [...form.querySelectorAll('[data-belief]')].map((_, i) => ({
        speaker: d['who' + i],
        stage: d['chapter' + i],
        belief: d['belief' + i],
        knows: !!d['knows' + i]
      }));
    }
    return v;
  }
  function editStandard(c, key) {
    const old = c.idx.standards.get(key),
      kind = c.s.ruleGroup || 'style',
      v = old || { id: G.id('rule'), kind, status: 'confirmed', enabled: true };
    const approved = [...c.idx.official.values()].filter((r) => !c.idx.entries.get(r.entryId).archived);
    const related = grid(
      multi(
        'capsules',
        '关联胶囊',
        c.p.items.map((x) => [x.id, x.title]),
        v.capsules
      ),
      multi(
        'levels',
        '关联关卡',
        c.p.levelDesign.levels.map((x) => [x.id, x.name]),
        v.levels
      ),
      multi(
        'related',
        '关联规则或资料',
        c.w.standards.filter((a) => a.id !== key).map((a) => [a.id, a.name]),
        v.related
      ),
      multi(
        'representative',
        '代表台词与正式稿',
        approved.map((r) => [r.id, title(c.idx.entries.get(r.entryId), c.idx) + ' · ' + r.text.slice(0, 45)]),
        v.representative
      )
    );
    const scope = grid(
      input('category', '文案分类', v.category),
      input('speaker', '表达者', v.speaker),
      input('audience', '接收者', v.audience),
      input('language', '语言代码', v.language),
      input('stage', '剧情阶段', v.stage),
      input('scene', '场景', v.scene),
      input('emotion', '情绪', v.emotion),
      input('subject', '同一要求的主题名', v.subject, 'placeholder="例如撤离方式"')
    );
    dialog({
      title: old ? '修订规范 · R' + old.number : '新建写作规范',
      wide: true,
      content:
        grid(
          select('kind', '资料类型', Object.entries(G.standardKinds), v.kind, old ? 'disabled' : ''),
          input('name', '名称或标准用词', v.name, 'required maxlength="160"'),
          select('status', '资料状态', Object.entries(G.standardStates), v.status),
          box('enabled', '在工程中启用', '1', v.enabled)
        ) +
        area('meaning', '定义、要求或设定正文', v.meaning, 'rows="5"') +
        '<div data-rule-extra>' +
        extra(v) +
        '</div>' +
        grid(
          list('avoid', '不推荐用语', v),
          list('banned', '禁用用语', v),
          input('limit', '字数要求 · 0 为不限', v.limit || 0, 'type="number" min="0" step="1"'),
          box('hard', '将禁用用语和字数上限作为硬性约束', '1', v.hard),
          area('example', '例句、反例与原因', v.example, 'rows="2"')
        ) +
        '<details><summary>适用语境和优先级</summary><p>留空即通用。同主题下优先使用具体语境的建议。硬性要求单独授权例外。</p>' +
        scope +
        '</details>' +
        '<details><summary>关联资料和私人备注</summary>' +
        related +
        area('notes', '私人备注 · AI 任务不携带', v.notes) +
        '</details>' +
        grid(
          input('by', '修订人', c.by, 'required'),
          input('reason', '修订原因', old ? '' : '初次建立', 'required')
        ) +
        '<div data-rule-impact hidden></div>',
      other: btn('check-impact', '查看影响范围'),
      submit: old ? '保存修订' : '建立规范',
      setup(form, el, fail) {
        const extraPanel = form.querySelector('[data-rule-extra]'),
          result = form.querySelector('[data-rule-impact]');
        function reset() {
          result.hidden = true;
        }
        form.oninput = reset;
        form.elements.kind.onchange = () => {
          extraPanel.innerHTML = extra({ kind: form.elements.kind.value });
        };
        form.addEventListener('click', (e) => {
          const b = e.target.closest('[data-gw]');
          if (!b) return;
          const k = b.dataset.gw;
          if (!['check-impact', 'add-public', 'remove-public', 'add-belief', 'remove-belief'].includes(k))
            return;
          const raw = dataFor(form, v);
          if (k === 'check-impact') {
            try {
              const proposal = G.parseStandard(raw),
                hits = G.impact(c.p, proposal);
              const direct = hits.filter((a) => a.direct).length;
              result.innerHTML =
                '<h3>明确关联 ' +
                direct +
                ' 份 · 可能影响 ' +
                (hits.length - direct) +
                ' 份</h3>' +
                hits
                  .slice(0, 80)
                  .map((a) => `<p>${esc(c.idx.entries.get(a.entryId).title)} · ${esc(a.text)}</p>`)
                  .join('') +
                (hits.length > 80 ? '<p>仅列出前 80 份，保存后可分页查看。</p>' : '');
              result.hidden = false;
              result.scrollIntoView({ block: 'nearest' });
            } catch (err) {
              fail(err);
            }
          } else {
            const rows = k.endsWith('public') ? raw.disclosure : raw.knowledge;
            if (k.startsWith('add')) rows.push({});
            else rows.splice(Number(b.dataset.key), 1);
            extraPanel.innerHTML = extra(raw);
            reset();
            if (k.startsWith('add'))
              extraPanel
                .querySelector(
                  k === 'add-public' ? '[data-public]:last-child input' : '[data-belief]:last-child input'
                )
                ?.focus();
          }
        });
      },
      save(data, form) {
        const raw = dataFor(form, v);
        G.check(!old || c.idx.standards.get(key)?.stamp === old.stamp, '规范已有新版本，请重新核对');
        if (old && old.kind === 'term' && raw.name !== old.name)
          G.check(!form.querySelector('[data-rule-impact]').hidden, '请先查看改名的影响范围');
        let next;
        c.change(
          (t) => {
            next = G.standard(t, raw, data);
          },
          '已保存规范',
          false
        );
        c.s.ruleGroup = next.kind;
        c.s.ruleQuery = '';
        c.s.ruleId = next.id;
        c.s.ruleTab = old ? 'impact' : 'library';
        c.s.page = 0;
        c.draw();
      }
    });
  }
  function editWritingContext(c, k) {
    const x = G.contextOf(c.idx, k);
    dialog({
      title: '剧情与写作语境',
      content:
        grid(
          input('stage', '剧情阶段', x.stage),
          input('scene', '场景', x.scene),
          input('emotion', '当前情绪', x.emotion),
          input('condition', '揭露条件', x.condition),
          select('intent', '表达意图', Object.entries(G.intentions), x.intent)
        ) +
        '<fieldset><legend>直接关联的规范与设定</legend><div class="gw-options">' +
        c.w.standards.map((v) => box('links', v.name, v.id, x.links.includes(v.id))).join('') +
        '</div></fieldset>',
      save(data, form) {
        c.change(
          (t) => G.writingContext(t, { ...data, entryId: k, links: values(form, 'links') }),
          '写作语境已保存'
        );
      }
    });
  }
  G.plugins.push({
    setup(c) {
      Object.assign(c.handlers, {
        'new-standard': () => editStandard(c),
        'edit-standard': (id) => editStandard(c, id),
        'story-context': (id) => editWritingContext(c, id)
      });
    }
  });
})();
