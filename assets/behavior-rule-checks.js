'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const domain = (t, c) => {
    const cells = t.rules.map((r) => t.get(r, c)).filter((a) => a && a.test !== 'any');
    if (cells.some((a) => ['formula', 'ref'].includes(a.test))) return null;
    if (c.itemType === 'flag') return [false, true];
    if (c.itemType === 'enum') return B.enums(c);
    if (c.itemType === 'number') {
      const ends = [...new Set(cells.flatMap((a) => [a.low, a.high, a.literal]).filter(Number.isFinite))].sort(
        (a, b) => a - b
      );
      if (!ends.length) return [0];
      const values = [ends[0] - 1];
      ends.forEach((v, i) => {
        values.push(v, i + 1 < ends.length ? v / 2 + ends[i + 1] / 2 : v + 1);
      });
      return values;
    }
    return [...new Set(cells.map((a) => a.capsuleId || a.literal).filter((a) => a != null)), Symbol('其他')];
  };
  // Enumerate exactly one witness per partition, including both endpoints of every numeric range.
  function analyzeTable(d, id) {
    const t = B.tableData(d, id),
      issues = [],
      enabled = t.rules.filter((r) => r.enabled !== false),
      rows = enabled.filter((r) => !r.fallback),
      m = t.m.policy || 'first';
    const warn = (r, code, message, level = '警告') => issues.push({ row: r, code, message, level });
    const signature = new Map(),
      fallback = enabled.filter((r) => r.fallback);
    if (!rows.length && !fallback.length) warn(null, 'empty', '没有启用的规则', '错误');
    if (fallback.length > 1) warn(fallback[1], 'fallback', '默认结果有多行，请检查顺序');
    for (const r of rows) {
      const key = JSON.stringify([r.join || 'all', ...t.inputs.map((c) => B.cellText(t.get(r, c)))]);
      if (signature.has(key)) warn(r, 'duplicate', '与「' + signature.get(key) + '」条件重复');
      else signature.set(key, r.name);
      for (const c of t.inputs) {
        const a = t.get(r, c);
        if (
          a?.test === 'range' &&
          (a.low > a.high || (a.low === a.high && !['[]', undefined].includes(a.boundary)))
        )
          warn(r, 'impossible', '「' + c.name + '」的区间为空', '错误');
      }
    }
    for (const r of enabled)
      for (const c of t.outputs) if (!t.get(r, c)) warn(r, 'output-' + c.id, '没有填写「' + c.name + '」的结果');
    const domains = t.inputs.map((c) => domain(t, c));
    const size = domains.reduce((n, vs) => n * (vs?.length || Infinity), 1);
    if (!Number.isFinite(size) || size > 65536 || size * Math.max(1, rows.length) > 1500000) {
      warn(null, 'partial', '输入组合过多或包含运行时引用，重叠和遗漏需用试算复核。', '提示');
      return issues;
    }
    const eligible = new Set(),
      winners = new Set(),
      conflicts = new Set();
    let gap = null;
    const input = new Map();
    for (let i = 0; i < size; i++) {
      let q = i;
      const vs = domains.map((v) => {
        const n = v[q % v.length];
        q = Math.floor(q / v.length);
        return n;
      });
      const hit = rows.filter((r) =>
        t.inputs[r.join === 'any' ? 'some' : 'every']((c, j) => B.matches(t.get(r, c), vs[j], input))
      );
      if (!hit.length) {
        if (!gap && !fallback.length) gap = vs;
        continue;
      }
      if (m === 'priority') hit.sort((a, b) => (b.priority ?? 50) - (a.priority ?? 50) || B.byOrder(a, b));
      for (const r of hit) eligible.add(r);
      if (m === 'priority' || m === 'first') winners.add(hit[0]);
      if (hit.length > 1)
        for (const r of hit.slice(1))
          if (!conflicts.has(r)) {
            conflicts.add(r);
            warn(
              r,
              'overlap',
              '与「' + hit[0].name + '」同时命中' + (m === 'unique' ? '，违反唯一命中' : ''),
              m === 'unique' ? '错误' : m === 'all' || m === 'weighted' ? '提示' : '警告'
            );
          }
    }
    if (gap)
      warn(
        null,
        'gap',
        '没有匹配规则或默认结果 · ' +
          gap
            .map((v, i) => t.inputs[i].name + ' = ' + (typeof v === 'symbol' ? '其他值' : B.showValue(v)))
            .join('，')
      );
    for (const r of rows) {
      if (!eligible.has(r)) warn(r, 'unreachable', '没有满足条件的输入', '错误');
      else if ((m === 'first' || m === 'priority') && !winners.has(r))
        warn(r, 'shadowed', '被其他规则完全遮挡，无法选中');
    }
    return issues;
  }
  B.integrity.push(({ behavior: d }, maps, check) => {
    for (const col of d.behaviorColumns) {
      check(col.itemType !== 'behavior' || col.role === 'out', '行为选择应作为规则结果');
      if (col.inputId)
        check(maps.behaviorInputs.get(col.inputId).kind === col.itemType, '列与关联参数的类型不符');
    }
    for (const c of d.behaviorCells) {
      const col = maps.behaviorColumns.get(c.columnId);
      if (c.capsuleId || c.capsuleRef) check(col.itemType === 'capsule', '胶囊引用应位于胶囊列');
      if (c.test === 'ref' && c.inputId)
        check(maps.behaviorInputs.get(c.inputId).kind === col.itemType, '引用参数的类型与所在列不符');
      if (['lt', 'lte', 'gt', 'gte'].includes(c.test))
        check(col.itemType === 'number' && col.role === 'in', '数值比较应位于数值输入列');
      if (c.test === 'range')
        check(
          col.itemType === 'number' && col.role === 'in' && Number.isFinite(c.low) && Number.isFinite(c.high),
          '区间需要数值条件及上下限'
        );
      if (c.test === 'behavior')
        check(col.role === 'out' && col.itemType === 'behavior', '只有行为结果列可选择行为');
      if (c.literal !== undefined) {
        check(
          typeof c.literal ===
            { flag: 'boolean', number: 'number', enum: 'string', text: 'string' }[col.itemType],
          '规则单元格类型与列不一致'
        );
        if (col.itemType === 'enum') check(B.enums(col).includes(c.literal), '此值不在可用枚举中');
      }
    }
  });
  B.diagnostics.push((s, sc, add) => {
    const m = sc.machine;
    if (B.chartType(m) !== 'rules') return;
    for (const { row, code, message, level } of analyzeTable(s.behavior, m.id))
      B.checkRow(add, '条件规则表', 'behaviorRows', row, code, (row ? row.name + ' · ' : '') + message, level, [
        m.policy || 'first',
        row?.order,
        row?.priority
      ]);
  });
  B.analyzeTable = analyzeTable;
});
