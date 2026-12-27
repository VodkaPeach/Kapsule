'use strict';
(() => {
  const G = window.GW;
  const { esc, btn, box, select, input, dialog, actions, grid, options, badge } = G.ui;
  const split = (s) =>
    G.strings(
      s
        .split(/[,，、\n]/u)
        .map((v) => v.trim())
        .filter(Boolean)
    );
  const each = (c) => G.languages(c.w);
  const enabled = (c) => each(c).filter((row) => row.stage === 'active');
  const other = (c) => enabled(c).filter((row) => row.id !== c.w.language);
  const label = (c, lang) => each(c).find((v) => v.id === lang)?.name || lang;
  function form(c, config, offer) {
    const adding = !config;
    const a = config || {
      id: '',
      name: '',
      direction: 'auto',
      media: [],
      stage: 'active',
      font: '',
      size: 0
    };
    dialog({
      title: offer ? '核对外部语言设置' : adding ? '增加语言' : '编辑语言 · ' + a.name,
      submit: offer ? '采用设置' : '保存',
      content:
        grid(
          input('id', '语言和地区代码', a.id, 'required placeholder="en-US" ' + (!adding ? 'readonly' : '')),
          input('name', '显示名称', a.name, 'required placeholder="英语（美国）"'),
          select('stage', '计划', Object.entries(G.localeStages), a.stage),
          select('direction', '阅读方向', Object.entries(G.localeDirections), a.direction),
          input('font', '预览字体', a.font, 'placeholder="沿用界面组件"'),
          input('size', '字号（px）', a.size || '', 'type="number" min="8" max="160" placeholder="沿用组件"')
        ) +
        input('media', '交付媒介', a.media.join('、'), 'placeholder="界面、字幕、配音"') +
        '<p>留空覆盖全部媒介。名称应与使用位置一致，未指定媒介的位置按界面计算。</p>' +
        (!c.w.revisions.length ? box('primary', '设为主要创作语言', '1', a.id === c.w.language) : '') +
        (offer ? '<p>请检查现有交付范围。采用后会更新本地语言配置。</p>' : ''),
      save(data) {
        c.change(
          (t) => {
            G.locale(
              t,
              {
                ...data,
                id: data.id.trim(),
                name: data.name.trim(),
                media: split(data.media),
                size: Number(data.size)
              },
              { primary: !!data.primary }
            );
            if (offer) t.write('localeOffers', { ...offer, state: 'adopted' });
          },
          '语言设置已保存',
          false
        );
        if (!enabled(c).some((r) => r.id === c.s.language)) c.s.language = '';
        if (!other(c).length && c.s.view === 'localization') c.go('library');
        else c.draw();
      }
    });
  }
  function settings(c) {
    const proposals = c.w.localeOffers.filter((v) => v.state === 'pending');
    const available = each(c);
    const codes = new Set(available.map((v) => v.id));
    const missing = G.strings(Array.from(c.idx.latest.values(), (v) => v.lang).filter((v) => !codes.has(v)));
    const line = (v) =>
      `<b>${esc(v.name)}</b>　<small>${esc(v.id)} · ${esc(v.media.join('、') || '全部媒介')}</small>`;
    dialog({
      title: '工程语言',
      submit: '',
      cancel: '关闭',
      other: btn('add-language', '＋ 增加语言', '', 'gw-primary'),
      content:
        available
          .map(
            (v) =>
              `<div class="gw-history">${line(v)}${actions(badge(v.id === c.w.language ? '主要创作语言' : G.localeStages[v.stage]), btn('change-language', '编辑', v.id), v.stage === 'active' ? btn('use-language', '切换到此语言', v.id) : '')}</div>`
          )
          .join('') +
        (missing.length
          ? '<h3>已收到正文，尚未设置</h3>' + actions(...missing.map((k) => btn('activate-language', k, k)))
          : '') +
        (proposals.length
          ? '<h3>外部语言建议</h3>' +
            proposals
              .map(
                (a) =>
                  `<div class="gw-history">${line(a.value)}${actions(btn('adopt-language', '对照设置', a.id), btn('skip-language', '忽略', a.id))}</div>`
              )
              .join('')
          : '') +
        '<p>有正文后保留原文语种。按需启用译入语言，计划中的语言不会影响其他语言交付。</p>',
      setup(node, el) {
        node.addEventListener('click', (ev) => {
          const { gw, key } = ev.target.closest('button')?.dataset || {};
          if (!gw || !gw.endsWith('-language')) return;
          el.close();
          if (gw === 'use-language') {
            c.s.language = key;
            c.choose(c.s.id);
            c.go(c.s.view === 'localization' && key !== c.w.language ? 'localization' : 'library');
          } else if (gw === 'skip-language') c.change((t) => G.adoptLocale(t, key, { ignore: true }));
          else if (gw === 'adopt-language') {
            const a = c.idx.localeOffers.get(key);
            form(c, a.value, a);
          } else
            form(c, gw === 'activate-language' ? G.defaultLocale(key) : available.find((v) => v.id === key));
        });
      }
    });
  }
  function languageForm(c, k) {
    const vars = G.related(c.idx, 'variables', c.s.id),
      lang = c.lang,
      entryId = c.s.id;
    const item = vars.find((v) => v.id === k) || vars[0];
    G.check(item, '请先在预览中声明变量');
    const info =
      G.related(c.idx, 'languageForms', entryId).find((v) => v.lang === lang && v.variableId === item.id) ||
      {};
    dialog({
      title: label(c, lang) + ' · ' + item.name,
      content:
        grid(
          input('alias', '本地变量标签', info.alias, 'placeholder="' + esc(item.name) + '"'),
          select('grammar', '语法', Object.entries(G.grammars), info.grammar),
          input('choices', '自定义分支', info.choices?.join('、'), 'placeholder="captain、doctor、other"'),
          select('format', '本地格式', Object.entries(G.localizedFormats), info.format),
          input('unit', '单位', info.unit),
          input('currency', '货币代码', info.currency, 'placeholder="USD"')
        ) + '<p>同一个变量可以换标签，仍使用原有取值。日期和时间使用 UTC 秒。</p><p data-grammar-hint></p>',
      setup(form) {
        const demo = () => {
          const names = form.elements,
            kind = names.grammar.value,
            alias = names.alias.value || item.name;
          form.querySelector('[data-grammar-hint]').textContent =
            '正文写法　{' +
            alias +
            (kind
              ? '|' +
                kind +
                '|' +
                G.grammarKeys(kind, lang, split(names.choices.value))
                  .map((k) => k + ':文字')
                  .join('|')
              : '') +
            '}';
        };
        form.addEventListener('input', demo);
        demo();
      },
      save(d) {
        c.change(
          (t) =>
            G.languageForm(t, {
              ...d,
              id: info.id,
              entryId,
              lang,
              variableId: item.id,
              choices: split(d.choices),
              currency: d.currency.toUpperCase()
            }),
          '已保存语言表达'
        );
      }
    });
  }
  G.plugins.push({
    setup(c) {
      c.handlers['language-settings'] = () => settings(c);
      c.handlers['language-form'] = (k) => languageForm(c, k);
      c.handlers['switch-language'] = (k) => {
        c.endEdit?.();
        c.s.language = k;
        c.choose(c.s.id);
        c.draw();
      };
    },
    foot(c) {
      return btn('language-settings', enabled(c).length > 1 ? label(c, c.lang) : '语言设置');
    },
    sidebar(c) {
      return enabled(c).length > 1
        ? `<div class="gw-section"><h3>写作语言</h3>${actions(...enabled(c).map((v) => btn('switch-language', v.name, v.id, '', `aria-pressed="${c.lang === v.id}"`)))}</div>`
        : '';
    },
    detail(c, e) {
      if (enabled(c).length < 2) return '';
      const vars = G.related(c.idx, 'variables', e.id);
      return `<div class="gw-section"><h3>${esc(label(c, c.lang))}</h3>${actions(btn('translate-entry', '对照原文', e.id), ...vars.map((v) => btn('language-form', '{' + v.name + '}', v.id)))}</div>`;
    }
  });
  Object.assign(G, { languageName: label, activeLanguages: enabled, translationLanguages: other });
})();
