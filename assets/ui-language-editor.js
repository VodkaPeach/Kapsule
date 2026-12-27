'use strict';
(() => {
  const U = window.UID,
    { esc, choice, field } = K,
    { B, button, bind, part, grid, decide, names, checkBox, line, uiNote: note, readingRow: value } = U;
  const languages = (c) => [['', '工程原文'], ...names(c.design.uiLanguages)];
  const growths = [0, 30, 50, 100].map((v) => [String(v), v ? '增长 ' + v + '%' : '原长度']);
  const typeInput = (c, k, t) =>
    grid(
      choice(k + 'lang', '试排语言', languages(c), t.languageId || ''),
      choice(k + 'edition', '文案版本', Object.entries(U.editions), t.edition || 'formal'),
      choice(k + 'growth', '文字长度', growths, String(t.growth || 0)),
      choice(k + 'stress', '极端内容', Object.entries(U.extremes), t.stress || 'normal')
    ) +
    grid(
      choice(
        k + 'mirror',
        '左右布局',
        [
          ['', '按语言设置'],
          ['yes', '镜像'],
          ['no', '保持原位']
        ],
        t.mirror == null ? '' : t.mirror ? 'yes' : 'no'
      ),
      checkBox(k + 'targetOnly', '只拉长所选图层', !!t.target)
    );
  const getTypes = (d, k, target) => ({
    ...(d[k + 'lang'] ? { languageId: d[k + 'lang'] } : {}),
    edition: d[k + 'edition'],
    growth: Number(d[k + 'growth']),
    stress: d[k + 'stress'],
    ...(d[k + 'mirror'] ? { mirror: d[k + 'mirror'] === 'yes' } : {}),
    ...(d[k + 'targetOnly'] && target ? { target } : {})
  });
  const textHints = new Set(['文字', '缺字', '变量', '字体', '文案', '位置', '素材内文案', '安全区', '遮挡']);
  U.editors.push((E) => {
    const { s, commit, host, draw } = E;
    function languageEditor(id, done) {
      const lang = U.find(E.c.design.uiLanguages, id),
        fonts = E.c.design.uiAssets.filter((o) => o.kind === '字体');
      const order = [['', '使用系统字体'], ...names(fonts)];
      const fields = Array.from({ length: Math.max(3, lang?.fonts?.length || 0) }, (_, i) =>
        choice('font' + i, i ? '备用字体 ' + i : '首选字体', order, lang?.fonts?.[i]?.fontId || '')
      );
      const f = decide(
        lang ? '编辑试排语言' : '添加试排语言',
        grid(field('name', '显示名称', lang?.name || ''), field('locale', '语言代码', lang?.locale || '')) +
          line('代码与文案策划对应，例如 zh-CN、en 或 ar。缺少译文时标出回退。') +
          grid(
            choice(
              'direction',
              '阅读方向',
              [
                ['', '按语言判断'],
                ['ltr', '从左到右'],
                ['rtl', '从右到左']
              ],
              lang?.direction || ''
            ),
            checkBox('mirror', '左右镜像布局', lang?.mirror)
          ) +
          '<div class="ui-font-order">' +
          fields.join('') +
          '</div>' +
          line('按顺序尝试已导入的字体，最后使用系统字体。'),
        (d) => {
          if (!d.name.trim() || !/^[a-z]{2,8}(-[a-z0-9]{1,8})*$/i.test(d.locale.trim()))
            return '请填写名称和有效语言代码';
          const ids = fields.map((_, i) => d['font' + i]).filter(Boolean);
          if (new Set(ids).size !== ids.length) return '同一字体只需选择一次';
          const props = {
            locale: d.locale.trim(),
            direction: d.direction,
            mirror: !!d.mirror,
            fonts: ids.map((fontId) => ({ fontId }))
          };
          let result;
          commit((c) => {
            result = lang
              ? Object.assign(lang, { ...props, name: d.name.trim() })
              : U.create(c.design.uiLanguages, d.name, props);
          });
          done?.(result.id);
        },
        lang ? '保存' : '添加'
      );
      f.elements.locale.addEventListener('change', () => {
        if (!lang && /^(ar|fa|he|ur)(-|$)/i.test(f.elements.locale.value)) f.elements.mirror.checked = true;
      });
    }
    function manage() {
      const rows = E.c.design.uiLanguages
        .map((l) => button('editLanguage', l.name + ' · ' + l.locale, l.id))
        .join('');
      bind(
        decide(
          '试排语言',
          line('语言设置只影响游戏画面。正式稿、候选稿和版本记录来自文案策划。') +
            rows +
            button('editLanguage', '＋ 添加语言') +
            button('languageCompare', '并排试排'),
          null,
          '关闭'
        ),
        E
      );
    }
    function compare(initial = {}) {
      E.dispatch('freeze');
      const c = E.c,
        t = { ...U.preview(c).types },
        target = s.selected[0];
      const a = initial.a || { ...t, edition: 'formal', growth: 0, stress: 'normal' },
        b = initial.b || { ...t, growth: t.growth || 50 };
      const side = (k, title, type) =>
        `<section class="ui-types-side"><h3>${title}</h3><div class="ui-types-controls">${typeInput(c, k, type)}</div><div data-figure="${k}"></div></section>`;
      const f = decide(
        '并排试排',
        '<div class="ui-language-actions"><button class="text-btn" type="button" data-lang-add>＋ 语言</button>' +
          button('languages', '字体与方向') +
          button('copyPlaces', '文案使用位置') +
          '</div>' +
          '<div class="ui-compare-grid">' +
          side('a', '对照', a) +
          side('b', '试排', b) +
          '</div>' +
          line('两边沿用同一画面和取值。候选稿及模拟增长只用于核对排版。'),
        (d) => {
          const types = getTypes(d, 'b', target);
          if (s.walk) E.walkCommand({ type: 'preview', changes: { types } });
          else {
            if (s.view !== 'preview') E.changeView('preview');
            E.preview().types = types;
            draw();
          }
        },
        '带入状态预览'
      );
      const read = () => Object.fromEntries(new FormData(f));
      f.querySelector('[data-lang-add]').onclick = () => {
        const values = read();
        f.parentElement.close();
        languageEditor('', (languageId) =>
          compare({
            a: getTypes(values, 'a', target),
            b: { ...getTypes(values, 'b', target), mirror: undefined, languageId }
          })
        );
      };
      const render = (k) => {
        const pane = f.querySelector('[data-figure="' + k + '"]');
        const types = getTypes(read(), k, target);
        const ctx = U.context(c.state, { ...c.settings, types, view: 'preview', runtime: undefined });
        ctx.trial = c.trial;
        const lang = U.types(ctx);
        const title = (lang.language?.name || lang.locale) + ' · ' + U.editions[types.edition];
        const { svg, rows } = U.figure(ctx, { title });
        const problems = U.inspect(ctx, rows).filter((o) => textHints.has(o.type));
        const texts = rows.filter((r) => r.a.print && !r.a.hidden);
        const fallback = texts.filter((r) => r.a.copy?.fallback).length;
        const report = problems.map((o) => `<li>${esc(o.severity + ' · ' + o.message)}</li>`).join('');
        const full = texts
          .map(
            (r) =>
              `<p><b>${esc(r.a.label || r.a.type)}</b>${esc(r.a.copy?.status || '示例')}<br>${esc(r.a.print.full)}</p>`
          )
          .join('');
        pane.innerHTML =
          svg +
          line(
            title + (fallback ? ' · ' + fallback + ' 处回退' : '') + ' · ' + problems.length + ' 项需核对'
          ) +
          (problems.length
            ? '<details><summary>检查明细</summary><ul class="ui-list">' + report + '</ul></details>'
            : '') +
          (full ? '<details><summary>查看全文 · ' + texts.length + '</summary>' + full + '</details>' : '');
      };
      f.addEventListener('change', (e) => render(e.target.name[0]));
      render('a');
      render('b');
      bind(f, E);
      document.fonts?.ready.then(() => {
        if (f.isConnected) {
          render('a');
          render('b');
        }
      });
    }
    const languageButton = () => B('languageCompare', 'type', '并排试排');
    E.extend('previewTools', languageButton);
    E.extend('walkTools', languageButton);
    E.extend('assets', () =>
      part(
        '语言与文案',
        B('languages', 'type', '试排语言') + B('copyPlaces', 'book', '文案使用位置') + languageButton()
      )
    );
    E.extend('previewPanel', () => {
      const t = U.types(E.c),
        r = E.row();
      return part(
        '文字试排',
        value('语言', t.language?.name || t.locale) +
          value('版本', U.editions[t.edition]) +
          (t.growth ? value('文字增长', t.growth + '%') : '') +
          (r?.a.print ? note(r.a.print.full) + (r.a.copy ? note(r.a.copy.status) : '') : '') +
          languageButton() +
          B('languages', 'setup', '语言设置') +
          B('clearTypes', 'reset', '恢复原文')
      );
    });
    Object.assign(E.actions, {
      languageCompare: () => compare(),
      languages: manage,
      editLanguage: (id) => languageEditor(id, manage),
      clearTypes() {
        delete E.preview().types;
        draw();
      }
    });
  });
  Object.assign(U, { languages, growths });
})();
