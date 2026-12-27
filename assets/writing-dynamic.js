'use strict';
(() => {
  const G = window.GW;
  function dynamic(p, r, idx) {
    if (
      !/[{}]/.test(r.text) &&
      !G.related(idx, 'variants', r.entryId).length &&
      !G.related(idx, 'variables', r.entryId).some((v) => v.required || v.literal)
    )
      return null;
    return G.renderCopy(p, r, {}, idx);
  }
  function differs(idx, r, view, u) {
    const approved = idx.approvals.get(G.track(r));
    if (!approved || approved.revisionId !== r.id) return false;
    const confirmation =
      u &&
      idx.history
        .get(r.id)
        ?.findLast(
          (d) =>
            d.action === 'confirm' &&
            d.positions.some((v) => v.id === u.id && v.stamp === u.stamp && v.confirmed) &&
            d.approvalId === approved.id
        );
    return ((confirmation || approved).expression || '') !== (view?.signature || '');
  }
  function display(v, item) {
    item.variables = v.variables;
    if (v.dependencies.length)
      item.dependencies = v.dependencies.map(({ entryId, id, lang, variant, text }) => ({
        entryId,
        revisionId: id,
        lang,
        variant,
        text
      }));
    if (v.mappings.length)
      item.mappings = v.mappings.map(({ id, rows }) => ({ id, rows: rows.map(({ source, ...r }) => r) }));
  }
  G.dynamicProof = (p, r, idx) => {
    const v = dynamic(p, r, idx);
    if (!v?.variables.length) return '';
    const item = {};
    display(v, item);
    return window.WorkspaceIO.fingerprint(item);
  };
  G.features.push({
    task(p, request, packet) {
      const idx = G.index(p.writing);
      for (const target of packet.targets) {
        const vars = G.related(idx, 'variables', target.entryId);
        if (vars.length)
          target.variables = vars.map(({ name, type, required }) => ({ name, type, required }));
        const v = G.related(idx, 'variants', target.entryId).find((v) => v.key === target.variant);
        if (v) target.expression = { name: v.name, device: v.device, media: v.media, limit: v.limit };
      }
      if (packet.targets.some((t) => t.variables))
        packet.rules.push(
          '保留已有占位符，按给定变量名使用半角花括号。不得将模拟值、默认按键或内部策划名写入正文。'
        );
    },
    issues(p, r, idx, out) {
      const v = dynamic(p, r, idx);
      if (!v) return;
      out.push(...v.signals);
      if (differs(idx, r, v) && idx.positions(r.entryId).some((u) => differs(idx, r, v, u)))
        out.push({ level: 'warn', message: '变量、表达要求或触发方式已变，请复核使用位置' });
    },
    seen(p, r, idx) {
      const v = dynamic(p, r, idx);
      return v ? [v.signature, v.trace, v.dependencies.map((a) => a.id)] : undefined;
    },
    review(t, r, d) {
      if (!['approve', 'restore', 'confirm'].includes(d.action)) return;
      const v = dynamic(t.project, r, t.idx);
      if (v?.signature) d.expression = v.signature;
      if (d.action === 'confirm') d.approvalId = t.idx.approvals.get(G.track(r)).id;
    },
    gap(p, u, r, idx) {
      const variant = G.related(idx, 'variants', r.entryId).find((v) => v.key === r.variant);
      const dest = idx.destinations.get(u.id);
      if (variant && ['device', 'media'].some((k) => variant[k] && variant[k] !== dest?.[k]))
        return '表达版本与位置设备或媒介不符';
      const view = dynamic(p, r, idx);
      const error = view?.signals.find((a) => a.hold);
      if (error) return error.message;
      if (differs(idx, r, view, u)) return '表达要求、变量或触发方式已变，请复核位置';
      return '';
    },
    delivery({ p, r, idx, item }) {
      const v = dynamic(p, r, idx);
      if (v?.variables.length) display(v, item);
    }
  });
})();
