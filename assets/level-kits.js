'use strict';
(() => {
  const L = window.LD,
    { esc } = K;
  const { btn, ib, select, field, row, pairs, note, primary, section, divider, form, bind, dialog, hook } = L;
  L.tabs.kits = '模板';
  L.tools.kit = ['组合模板', 'tiles'];
  const entry = 'application/x-kapsule';
  function kitPreview(kit, owner, w = 230, h = 92) {
    const d = L.empty(),
      level = L.addLevel(d, { name: kit.name });
    d.levelMedia = owner.levelDesign?.levelMedia || owner.levelMedia;
    d.objects = kit.members.map((o) => ({
      ...o,
      hidden: false,
      layerId: d.layers[0].id,
      floorId: d.floors[0].id
    }));
    const sc = L.scene({ items: owner.items, groups: owner.groups, levelDesign: d }, level.id);
    const pose = L.fit(sc.visible,w,h,Math.min(h * 0.2,24),sc.level.grid);
    return L.boardSVG(sc, { w, h, pose });
  }
  let db = null;
  async function personal(action, value) {
    if (!db)
      db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('KapsuleLevelTemplates', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('sets', { keyPath: 'id' });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    return new Promise((resolve, reject) => {
      const tx = db.transaction('sets', action ? 'readwrite' : 'readonly'),
        store = tx.objectStore('sets');
      if (action) store[action](value);
      const next = store.getAll();
      tx.oncomplete = () => resolve(next.result);
      tx.onabort = () => reject(tx.error);
    });
  }
  L.personalKits = personal;
  L.kitPreview = kitPreview;
  function makeChoice(prefix, i, choices, selected) {
    return select(prefix + i, '对应胶囊', choices, selected, '', true);
  }
  function install(e) {
    const { ui, actions, host } = e;
    let files = [],
      loadState = 'idle';
    const get = (id) => e.sc.d.kits.find((a) => a.id === id);
    const local = (id) => files.find((a) => a.id === id);
    async function refresh(action, value) {
      try {
        loadState = 'loading';
        files = await personal(action, value);
        loadState = 'loaded';
        if (action) e.toast(action === 'put' ? '已保存到本机模板库' : '已从本机模板库移除');
      } catch (err) {
        loadState = 'error';
        e.toast('本机模板库不可用 · ' + err.message);
      }
      if (e.active() && ui.tab === 'kits') e.left();
    }
    const nameForm = (kit, fn) =>
      form(
        kit ? '编辑组合模板' : '将选区存为组合模板',
        field(
          'name',
          '模板名',
          kit?.name || e.picked().find((o) => o.kind === 'area')?.name || '',
          'text',
          'required'
        ) +
          field('category', '分类', kit?.category || '') +
          note('保存相对位置和内部通路。放置后可逐个改动，不会回写模板。'),
        (v) => {
          if (!v.name.trim()) return '请填写模板名';
          return fn(v.name.trim(), v.category.trim());
        },
        '保存'
      );
    const save = () => {
      if (!e.picked().some(L.placed)) return e.toast('先在平面选择要复用的对象或区域');
      nameForm(null, (name, category) => {
        try {
          const kit = L.makeKit(e.sc, ui.selected, name, category);
          ui.tab = 'kits';
          ui.kitSearch = ui.kitGroup = '';
          ui.personal = false;
          e.edit((d) => d.kits.push(kit), '已存为工程模板');
          host.reveal('left');
        } catch (err) {
          return err.message;
        }
      });
    };
    function begin(id) {
      if (!e.sc.level) return startLevel(id);
      if (!get(id)) return;
      ui.kitId = id;
      e.tool('kit');
    }
    function drop(id, p) {
      const kit = get(id);
      if (!kit) return e.toast('模板已移除');
      try {
        const { rows, links } = L.placeKit(e.sc, kit, p, ui.layerId || ui.solo);
        e.select(
          rows.map((r) => r.id),
          false
        );
        if (!ui.continuous) ui.tool = 'select';
        e.edit(
          (d) => {
            d.objects.push(...rows);
            d.passages.push(...links);
          },
          '已放置「' + kit.name + '」的 ' + rows.length + ' 项内容'
        );
      } catch (err) {
        e.toast(err.message);
      }
    }
    function startLevel(id) {
      const kits = e.sc.d.kits;
      if (!kits.length) return e.toast('先在模板中保存选区或引入个人模板');
      form(
        '从组合模板创建关卡',
        field('name', '关卡名', get(id)?.name || kits[0].name, 'text', 'required') +
          select('kit', '组合模板', pairs(kits), id || kits[0].id),
        (v) => {
          if (!v.name.trim()) return '请填写关卡名';
          try {
            const { state, value } = L.trial(e.sc.s, (s) => {
              const level = L.addLevel(s.levelDesign, { name: v.name.trim() });
              const { rows, links } = L.placeKit(L.scene(s, level.id), get(v.kit), [0, 0]);
              s.levelDesign.objects.push(...rows);
              s.levelDesign.passages.push(...links);
              return level.id;
            });
            e.edit((d, s) => Object.assign(s, state), '已从模板创建关卡', false);
            e.go(value);
          } catch (err) {
            return err.message;
          }
        },
        '创建关卡'
      );
    }
    function resolve(file, saveToLibrary = false) {
      const matches = L.matchCapsules(e.sc.s, file);
      const preview = kitPreview(file.kit, file, 480, 175);
      const rowFor = ({ a, choices, candidate }, i) =>
        section(
          a.title +
            (candidate
              ? ' · ' +
                (window.WorkspaceIO.canonical(a.attrs) === window.WorkspaceIO.canonical(candidate.attrs)
                  ? '可复用'
                  : '属性有差异')
              : ' · 无唯一对应'),
          note('模板属性 · ' + (a.attrs.map((v) => v.key + ' ' + v.value).join('、') || '无')) +
            (candidate
              ? note('本地属性 · ' + (candidate.attrs.map((v) => v.key + ' ' + v.value).join('、') || '无'))
              : '') +
            makeChoice(
              'map',
              i,
              [
                ['@new', '新建独立胶囊'],
                ['@layout', '仅占地布局'],
                ...choices.map((x) => [x.id, x.title + (x === candidate ? ' · 本地' : '')])
              ],
              candidate?.id || '@new'
            ),
          true
        );
      const f = form(
        '引入模板 · ' + file.kit.name,
        preview +
          note('保留现有胶囊的全部定义。选择新建只会让这个模板使用新胶囊。') +
          select(
            'policy',
            '胶囊对应方式',
            [
              ['reuse', '复用同名或新建'],
              ['new', '全部独立新建'],
              ['layout', '仅使用布局'],
              ['manual', '逐个指定']
            ],
            'reuse'
          ) +
          matches.map(rowFor).join(''),
        (v) => {
          try {
            const choice = Object.fromEntries(matches.map(({ a }, i) => [a.id, v['map' + i]]));
            const { state, value } = L.trial(e.sc.s, (s) => L.installKit(s, file, choice).id);
            ui.tab = 'kits';
            ui.kitGroup = ui.kitSearch = '';
            ui.personal = false;
            e.edit((d, s) => Object.assign(s, state), '已加入工程模板', false);
            if (saveToLibrary) refresh('put', { ...file, id: L.id() });
            if (e.sc.level) begin(value);
          } catch (err) {
            return err.message;
          }
        },
        e.sc.level ? '导入并选择位置' : '导入工程模板'
      );
      f.elements.policy.onchange = () => {
        const policy = f.elements.policy.value;
        if (policy !== 'manual')
          matches.forEach(({ candidate }, i) => {
            f.elements['map' + i].value =
              policy === 'new' ? '@new' : policy === 'layout' ? '@layout' : candidate?.id || '@new';
          });
      };
      f.addEventListener('change', (ev) => {
        if (ev.target.name.startsWith('map')) f.elements.policy.value = 'manual';
      });
    }
    function importFile() {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      const owner = e.sc.s;
      input.onchange = async () => {
        if (!input.files[0]) return;
        try {
          const file = L.validateKit(JSON.parse(await input.files[0].text()));
          await window.KapsuleProjects.validateMedia([{ levelDesign: file }]);
          if (e.sc.s === owner) resolve(file, true);
        } catch (err) {
          e.toast('模板未导入 · ' + err.message);
        }
      };
      input.click();
    }
    function card(name, kit, source, id, personal) {
      const view = kitPreview(kit, source);
      return `<article class="ld-kit" ${personal ? '' : 'draggable="true" data-kit="' + esc(id) + '"'}><button data-ld="${personal ? 'usePersonal' : 'placeKit'}" data-val="${esc(id)}" title="${personal ? '核对胶囊后引入' : '拖入平面或点击后放置'}">${view}<strong>${esc(name)}</strong></button>${note([kit.category, kit.members.length + ' 项', kit.links?.length ? kit.links.length + ' 条通路' : ''].filter(Boolean).join(' · '))}${row(personal ? btn('usePersonal', '引入', 'add', id) : btn('placeKit', '放置', 'pin', id), personal ? '' : ib('editKit', 'text', '修改模板名与分类', id), personal ? '' : ib('personal', 'star', '另存为个人模板', id), ib(personal ? 'personalFile' : 'kitFile', 'download', '导出模板', id), ib(personal ? 'removePersonal' : 'removeKit', 'remove', '移除模板', id, 'danger'))}</article>`;
    }
    e.otherTab = () => {
      if (ui.tab !== 'kits') return '';
      if (loadState === 'idle') refresh();
      const localOnly = ui.personal;
      const list = localOnly
        ? files.map((file) => ({ id: file.id, source: file, kit: file.kit }))
        : e.sc.d.kits.map((kit) => ({ id: kit.id, source: e.sc.s, kit }));
      const categories = [...new Set(list.map((r) => r.kit.category).filter(Boolean))];
      return `<div class="ld-padded">${row(btn('kitTab', '工程', '', 'project', L.on(!localOnly)), btn('kitTab', '个人', '', 'local', L.on(localOnly)), ib('importKit', 'add', '导入组合模板文件'))}
        <input class="field-input" type="search" id="ld-kit-search" aria-label="搜索组合模板" placeholder="搜索组合模板" value="${esc(ui.kitSearch || '')}">
        ${row(select('kitGroup', '按分类筛选', [['', '全部分类'], ...categories.map((v) => [v, v])], ui.kitGroup || '', '', true), localOnly ? '' : btn('saveKit', '存入选区', 'add'))}
        ${note(localOnly ? '个人模板保存在本机，可从其他工程引入。' : '拖动模板到平面，或点击后选择位置。')}</div>
        <div class="ld-scroll ld-padded">${
          list
            .filter(
              ({ kit }) =>
                (!ui.kitGroup || kit.category === ui.kitGroup) &&
                [kit.name, kit.category]
                  .join(' ')
                  .toLowerCase()
                  .includes((ui.kitSearch || '').toLowerCase())
            )
            .map(({ id, kit, source }) => card(kit.name, kit, source, id, localOnly))
            .join('') ||
          note(
            localOnly && loadState === 'error'
              ? '本机模板库不可用。可以直接导入模板文件。'
              : '这里还没有相符的组合模板。'
          )
        }</div>`;
    };
    e.afterLeft = () => {
      const search = K.$('#ld-kit-search');
      if (search)
        search.oninput = () => {
          const i = search.selectionStart;
          ui.kitSearch = search.value;
          e.left();
          const el = K.$('#ld-kit-search');
          el.focus();
          el.setSelectionRange(i, i);
        };
    };
    const download = (file) =>
      K.archive.download(
        file.kit.name + '.level-kit.json',
        new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' })
      );
    L.openKit = (kit, file) => file ? resolve(file) : begin(kit.id);
    Object.assign(actions, {
      saveKit: save,
      placeKit: begin,
      kitLevel: startLevel,
      importKit: importFile,
      kitTab: (v) => {
        ui.personal = v === 'local';
        ui.kitGroup = ui.kitSearch = '';
        if (ui.personal) refresh();
        e.left();
      },
      editKit: (id) => {
        const kit = get(id);
        nameForm(kit, (name, category) =>
          e.edit(() => Object.assign(kit, { name, category }), '已更新模板', false)
        );
      },
      removeKit: (id) => {
        if (confirm('移除模板「' + get(id).name + '」和它的快捷栏引用？已放置内容保留。'))
          e.edit((d) => L.clean(d, { kits: new Set([id]) }), '已移除模板', false);
      },
      personal: (id) => refresh('put', L.portableKit(e.sc.s, get(id))),
      removePersonal: (id) => {
        if (confirm('从本机模板库移除「' + local(id).kit.name + '」？工程模板保留。')) refresh('delete', id);
      },
      usePersonal: (id) => resolve(local(id)),
      kitFile: (id) => download(L.portableKit(e.sc.s, get(id))),
      personalFile: (id) => download(local(id))
    });
    e.changes.kitGroup = (v) => {
      ui.kitGroup = v;
      e.left();
    };
    e.changes.kit = begin;
    hook(e, 'batchExtras', () => btn('saveKit', '存为组合模板', 'tiles'), 'html');
    hook(e, 'extraParts', () => section('组合复用', btn('saveKit', '存为组合模板', 'tiles'), false), 'html');
    hook(
      e,
      'viewOptions',
      () =>
        ui.tool === 'kit' &&
        row(
          select('kit', '放置模板', pairs(e.sc.d.kits), ui.kitId, '', true),
          checkBox(),
          btn('cancel', '取消', 'close')
        ),
      'first'
    );
    const checkBox = () => L.check('toggle', '连续放置', ui.continuous, 'continuous');
    hook(
      e,
      'drawSpecial',
      (d) => {
        if (d.tool !== 'kit') return false;
        drop(ui.kitId, d.moved ? d.last : d.first);
        return true;
      },
      'first'
    );
    e.dropExtra = (data, p) => {
      if (data.kit) drop(data.kit, p);
    };
    e.pointerHover = () => ui.tool === 'kit';
    hook(e, 'paintExtra', (g, c, opt) => {
      const kit = ui.tool === 'kit' && get(ui.kitId);
      if (!kit || !ui.cursor) return;
      g.save();
      g.globalAlpha = 0.55;
      for (const o of kit.members)
        L.drawOne(g, e.sc.data({ ...o, x: ui.cursor[0] + o.x, y: ui.cursor[1] + o.y }), e.sc, c, opt);
      g.restore();
    });
    K.$('#ld-left').addEventListener('dragstart', (ev) => {
      const id = ev.target.closest('[data-kit]')?.dataset.kit;
      if (id) {
        ev.dataTransfer.setData(entry, JSON.stringify({ kit: id }));
        ev.dataTransfer.effectAllowed = 'copy';
      }
    });
  }
  L.modules.push(install);
})();
