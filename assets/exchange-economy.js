'use strict';
(() => {
  const X = window.WorkspaceIO,
    E = window.EC;
  const { check, token, copy, canonical } = X;
  const owned = E.collections.filter((k) => E.schema[k].refs?.modelId);
  X.selectEconomy = ['ecModels', 'ecDefinitions', 'ecUnits'];
  E.exchangeRules = () =>
    [
      'scope 可用 all、ecModels、ecDefinitions。完整内容用 full。增量用 delta，只列变化。引用现有胶囊时，沿用当前工程的 source 和胶囊 id，可省略已有胶囊行。不要建立重复资源。禁止删除共享胶囊与分组。',
      '每行须有 id。完整行另需下列必填字段。可选字段在增量中用 unset 列表清除。模型只持有库存、规则、局部覆盖和图上展示。库存持有量与钱包收入由本地试算产生，禁止写回。',
      ...E.collections.map(
        (k) =>
          k +
          '（' +
          E.labels[k] +
          '）必填 ' +
          E.schema[k].required.join('、') +
          '。可选 ' +
          E.schema[k].optional.join('、')
      ),
      ...Object.entries(E.enums).map(
        ([field, values]) =>
          field +
          ' 可选 ' +
          Object.entries(values)
            .map(([key, v]) => key + '（' + v + '）')
            .join('、')
      ),
      '属性关联按 capsuleId 和已有的 attrs.key 取值。局部覆盖指定 definitionId 或 bindingId 二选一。字段 value 填原值，formula 只写表达式。百分比 85 表示 85%，概率 0.85 表示八成五。单位允许组合，例如 点/秒。自定义单位先声明，1 个新单位等于 factor 个 base。',
      '引用须使用稳定标识 [def:id]、[attr:id]、[stock:id]。允许四则运算、比较、条件及 min、max、floor、ceil、round，禁止脚本和循环依赖。加减须同量纲。每笔操作按 order 递增执行，先核对全部投入和容量。inputs、outputs 为 {stockId,amount} 数组。转移只允许同资源的两个库存，数量须相等。交易、转换需要投入与产出。event 用于防止重复执行。exit 失败时清空 lossIds 的正余额，成功出售填写 when 为 success。',
      'ecNodes 每行指定 stockId 或 ruleId 二选一并填写 x、y。图上展示不增加库存或执行次数。规则缺少必要配置时显式标为 draft: true，作为草稿保存。scaleLevelId 可关联当前工程的关卡比例。'
    ].join('\n');

  // The capsule chosen in the shared matcher determines the resource identity.
  X.matchEconomy = (local, k, r, mapped) => {
    if (k === 'ecResources' && r.capsuleId)
      return local[k].find((a) => a.capsuleId === mapped('items', r.capsuleId));
    if (k === 'ecBindings' && r.capsuleId && r.key) {
      const objectId = r.objectId ? mapped('objects', r.objectId) : undefined;
      if (r.objectId && !objectId) return;
      return local[k].find(
        (a) => a.capsuleId === mapped('items', r.capsuleId) && a.key === r.key && a.objectId === objectId
      );
    }
    if (k === 'ecOverrides' && r.modelId)
      return local[k].find(
        (a) =>
          a.modelId === mapped('ecModels', r.modelId) &&
          (r.bindingId
            ? a.bindingId === mapped('ecBindings', r.bindingId)
            : r.definitionId && a.definitionId === mapped('ecDefinitions', r.definitionId))
      );
  };
  X.forkEconomy = (k, r, opt, d) =>
    d.mode === 'full' &&
    ((r.modelId && opt.matches?.[token('ecModels', r.modelId)] === '@new') ||
      (r.capsuleId && opt.matches?.[token('items', r.capsuleId)] === '@new'));

  // Optional scene references travel as IDs only. A foreign ID alone cannot identify a local scene.
  X.translateEconomyContext = (r, ref) => {
    if (r.scaleLevelId) r.scaleLevelId = ref('levels', r.scaleLevelId);
    if (r.objectId) r.objectId = ref('objects', r.objectId);
    if (r.edgeIds) r.edgeIds = r.edgeIds.map((id) => ref('edges', id));
  };
  for (const k of E.collections)
    X.adapters[k] = (c, r, prev) => {
      const full = { ...prev, ...r };
      const type = k === 'ecDefinitions' ? full.type : undefined;
      E.translate(k, r, c.ref, type);
      if (k === 'ecOverrides' && r.value && E.valueType(k, { ...prev, ...r }, c.out) === 'capsule')
        r.value = c.ref('items', r.value);
      X.translateEconomyContext(r, (kind, id) => {
        const local = c.ref.maybe(kind, id);
        if (local) return local;
        check(
          !c.m.original[kind].some((a) => a.id === id),
          '外部引用「' +
            id +
            '」与本工程已有对象标识相同，来源未匹配。请先导入关联工作区，或移除此引用后重新关联'
        );
        return id;
      });
      return r;
    };

  function exportEconomy(a, scope, ids) {
    const part = E.empty(),
      wanted = new Set(),
      all = scope === 'all',
      itemIds = new Set();
    const maps = E.byId({ items: a.items, economy: a });
    const include = (k, id) => wanted.add(token(k, id));
    if (all) for (const k of E.collections) for (const r of a[k]) include(k, r.id);
    else {
      for (const id of ids) include(scope, id);
      if (scope === 'ecModels') {
        const models = new Set(ids);
        for (const k of owned) for (const r of a[k]) if (models.has(r.modelId)) include(k, r.id);
      }
    }
    // A Set iterator also visits newly appended dependencies, including nested attributes.
    for (const t of wanted) {
      const [k, id] = JSON.parse(t),
        r = maps[k]?.get(id);
      if (!r) continue;
      if (k === 'items') {
        itemIds.add(id);
        for (const attr of r.attrs || []) if (attr.type === 'capsule' && attr.value) include(k, attr.value);
      } else for (const [target, key] of E.refs(k, r, a)) include(target, key);
    }
    for (const k of E.collections) part[k] = a[k].filter((r) => wanted.has(token(k, r.id)));
    X.dependencies(part, a, itemIds, 'economy');
    return part;
  }
  X.exporters.economy = exportEconomy;

  function targetModels(c) {
    if (c.economyModels) return c.economyModels;
    const models = new Set(c.included.ecModels);
    for (const k of owned)
      for (const r of c.d[k]) {
        const id = r.modelId
          ? c.m.resolve('ecModels', r.modelId)
          : c.m.hits.get(token(k, r.id))?.local?.modelId;
        if (id) models.add(id);
      }
    return (c.economyModels = models);
  }
  X.economyImpact = (c, k, prev, next, users) => {
    if (!['items', 'ecDefinitions', 'ecBindings', 'ecResources', 'ecUnits'].includes(k)) return;
    const data = c.m.original;
    c.ecReverse ??= E.reverse(data);
    const refs = E.dependents(data, k, prev.id, true, c.ecReverse);
    const changed = new Set(
      refs.map(([kind, a]) => (kind === 'ecModels' ? a.id : a.modelId)).filter(Boolean)
    );
    const names = data.ecModels
      .filter((a) => changed.has(a.id) && !targetModels(c).has(a.id))
      .map((a) => a.name);
    const singleTarget =
      c.d.workspace === 'economy' && !targetModels(c).size && changed.size === 1 && c.d.scope === 'all';
    if (names.length && !singleTarget) users.push('经济模型 · ' + names.join('、'));
    else if (c.d.workspace !== 'economy' && refs.length) users.push('数值定义库');
    if (k === 'items')
      for (const b of data.ecBindings) {
        if (
          b.capsuleId === prev.id &&
          (prev.attrs || []).some((a) => a.key === b.key) &&
          !(next.attrs || []).some((a) => a.key === b.key)
        )
          users.push('关联属性 · ' + b.key);
      }
  };
  X.economyConflict = (c, k, before, after) => {
    if (c.d.workspace !== 'economy' || !targetModels(c).size) return;
    const f = c.conflicts.at(-1),
      updates = [];
    if (
      k === 'ecDefinitions' &&
      [...new Set([...Object.keys(before), ...Object.keys(after)])].every(
        (key) => ['formula', 'value'].includes(key) || canonical(before[key]) === canonical(after[key])
      )
    ) {
      if (after.formula || after.value !== undefined)
        updates.push({
          definitionId: after.id,
          ...(after.formula ? { formula: after.formula } : { value: after.value })
        });
    }
    if (k === 'items') {
      for (const a of after.attrs || []) {
        const prev = before.attrs?.find((p) => p.key === a.key);
        if (!prev || prev.value === a.value) continue;
        const incoming = c.d.ecBindings.find(
          (b) => c.m.resolve('items', b.capsuleId) === after.id && b.key === a.key && !b.objectId
        );
        const bindingId = incoming
          ? c.m.resolve('ecBindings', incoming.id)
          : c.out.ecBindings.find((b) => b.capsuleId === after.id && b.key === a.key && !b.objectId)?.id;
        if (bindingId) updates.push({ bindingId, value: a.value });
      }
    }
    if (!updates.length) return;
    f.override = true;
    f.overrideLabel = '仅在导入模型覆盖数值';
    if (f.value === 'override') (c.ecLocal ??= []).push(...updates);
  };

  X.removeEconomyRows = (c, remove) => {
    if (c.d.workspace !== 'economy') return;
    const replace = c.opt.mode === 'replace' && c.d.scope === 'ecModels';
    for (const k of owned)
      for (const row of c.out[k]) {
        if (
          remove.ecModels.has(row.modelId) ||
          (replace && c.included.ecModels.has(row.modelId) && !c.included[k].has(row.id))
        )
          remove[k].add(row.id);
      }
    for (const r of c.out.ecNodes)
      if (remove.ecStocks.has(r.stockId) || remove.ecRules.has(r.ruleId)) remove.ecNodes.add(r.id);
    for (const k of E.collections)
      for (const row of c.out[k]) {
        if (remove[k].has(row.id)) continue;
        for (const [to, id] of E.refs(k, row, c.out))
          check(
            !remove[to]?.has(id),
            E.labels[k] + '「' + (row.name || row.id) + '」仍引用待删除的' + E.labels[to] + ' · ' + id
          );
      }
  };
  X.finishEconomy = (c) => {
    const a = c.out;
    for (const item of c.m.original.items) {
      if (!c.skipped.items.has(item.id)) continue;
      check(
        !E.capsuleUsage(a, new Set([item.id])).length,
        '胶囊「' + item.title + '」仍用于数值推演，请先解除引用'
      );
    }
    for (const b of a.ecBindings) {
      const before = c.m.original.items.find((r) => r.id === b.capsuleId),
        after = a.items.find((r) => r.id === b.capsuleId);
      if (before?.attrs?.some((x) => x.key === b.key))
        check(
          after?.attrs?.some((x) => x.key === b.key),
          '数值推演仍使用属性「' + b.key + '」，请先解除关联'
        );
    }
    for (const patch of c.ecLocal || [])
      for (const modelId of targetModels(c)) {
        const existing = a.ecOverrides.find(
          (r) =>
            r.modelId === modelId && r.definitionId === patch.definitionId && r.bindingId === patch.bindingId
        );
        if (existing) {
          c.warnings.push('该模型已有局部覆盖，保留原值');
          continue;
        }
        const row = { id: X.uid(), modelId, ...copy(patch) };
        a.ecOverrides.push(row);
        c.changes.push({
          k: 'ecOverrides',
          id: row.id,
          title: '模型覆盖 · ' + a.ecModels.find((m) => m.id === modelId)?.name,
          action: '新增',
          after: row
        });
      }
  };

  // Keep recoverable calculation errors visible as drafts. Structural errors have already stopped normalization.
  X.checkEconomy = (c) => {
    const s = c.result,
      d = s.economy;
    const issues = new Set(),
      add = (msg) => issues.add(msg);
    c.economyRuns = [];
    const targets = targetModels(c);
    const models = targets.size ? d.ecModels.filter((r) => targets.has(r.id)) : d.ecModels;
    for (const model of models.length ? models : [null]) {
      const scene = E.scene(s, model?.id);
      for (const u of d.ecUnits)
        try {
          scene.unit(u.name);
        } catch (err) {
          add(err.message);
        }
      for (const [key, v] of E.inspect(scene)) {
        const { row, k } = scene.entries.get(key);
        if (
          v.error &&
          (c.included[k].has(row.id) || row.modelId === model?.id) &&
          !(k === 'ecDefinitions' && row.role === 'attribute' && row.value === undefined && !row.formula)
        )
          add(v.error);
      }
      if (!model) continue;
      const run = E.simulate(scene);
      for (const issue of run.issues) add(model.name + ' · ' + issue.reason);
      c.economyRuns.push({ model, scene, run });
    }
    for (const r of d.ecModels)
      if (r.scaleLevelId && !s.levelDesign.levels.some((a) => a.id === r.scaleLevelId))
        add(r.name + ' · 未匹配关卡比例，格与米的换算需要重新关联');
    for (const r of d.ecRules)
      if (r.edgeIds?.some((id) => !s.edges.some((e) => e.id === id)))
        add(r.name + ' · 说明关系未匹配，推演不依赖这条连线');
    for (const message of issues) c.warnings.push('试算提示 · ' + message);
  };
  X.economyFigure = (c, esc) => {
    const out = c.economyRuns.map(({ model, scene, run }) => {
      const stockLines = scene.stocks
        .map(
          (s) =>
            '<tr><th scope="row">' +
            esc(s.name) +
            '</th><td>' +
            esc(run.initial.get(s.id) ?? '未验证') +
            '</td><td>' +
            esc(run.balances.get(s.id) ?? '未验证') +
            '</td><td>' +
            esc(scene.stockUnit(s)) +
            '</td></tr>'
        )
        .join('');
      const net = run.last.net;
      return (
        '<section class="ec-import"><h4>' +
        esc(model.name) +
        ' · 单局试算</h4>' +
        (stockLines
          ? '<table><thead><tr><th>库存</th><th>初值</th><th>结束时</th><th>单位</th></tr></thead><tbody>' +
            stockLines +
            '</tbody></table>'
          : '') +
        '<p>' +
        scene.rules.length +
        ' 条规则' +
        (net === undefined ? '' : ' · 净收益 ' + esc((net > 0 ? '+' : '') + net + ' ' + run.unit)) +
        (run.issues.length ? ' · 有 ' + run.issues.length + ' 条异常' : '') +
        '</p></section>'
      );
    });
    return out.join('');
  };
})();
