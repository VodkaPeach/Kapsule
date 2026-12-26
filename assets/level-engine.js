'use strict';
(() => {
  const L = window.LD;
  const clean = ({ notes, node, color, hidden, locked, layerId, order, bundle, imageId, ...rest }) => rest;
  const withoutUI = ({ pinned, ...a }) => a;
  function engineData({ state: s, opt, issues }) {
    const d = s.levelDesign,
      items = L.byId(s.items),
      unit = opt.unit,
      engine = opt.engine.trim();
    const warnings = [...issues],
      missing = L.unmappedItems(s.items, engine),
      resource = (id) => L.engineKey(items.get(id), engine);
    const definitions = s.items.map((i) => ({
      id: i.id,
      name: i.title,
      tags: i.tags,
      attributes: i.attrs.map(withoutUI),
      ...(engine ? { resource: resource(i.id) || null } : { resources: i.engineRefs || [] })
    }));
    const levels = d.levels.map((l) => {
      const at = (k) => d[k].filter((r) => r.levelId === l.id);
      const factor = l.meters * unit;
      const length = (v) => (v == null ? undefined : v * factor);
      const point = ([x, y]) => [length(x), length(y)];
      const locate = (o) => ({ ...clean(o), x: length(o.x), y: length(o.y) });
      const routePoint = (p) => ({ ...locate(p), speed: length(p.speed) });
      const range = (r) => {
        const { color, opacity, ...shape } = r;
        if (r.disabled) return { id: r.id, disabled: true };
        for (const k of ['radius', 'inner', 'dx', 'dy', 'w', 'h']) if (k in r) shape[k] = length(r[k]);
        if (r.points) shape.points = r.points.map(point);
        return shape;
      };
      const used = new Set();
      for (const k of ['triggers', 'portals', 'passages', 'patrols', 'generators', 'players'])
        for (const row of at(k))
          L.references(k, row, (type, id) => {
            if (type === 'objects') used.add(id);
          });
      function entity(raw) {
        const item = items.get(raw.capsuleId),
          o = L.effective(raw, item),
          placed = L.placed(o);
        const roles = L.deliveryBlocks(o);
        const result = {
          id: o.id,
          kind: o.kind,
          name: L.title(o, items),
          areaId: o.areaId || undefined,
          capsuleId: o.capsuleId,
          ...(engine && item ? { resource: resource(item.id) || null } : {}),
          placed,
          position: placed ? point(L.xy(o)) : null,
          size: [length(o.w), length(o.h)],
          rotation: o.angle,
          flipX: !!o.flipX,
          flipY: !!o.flipY,
          shape: o.shape || o.kind,
          use: o.use,
          terrainSpeedFactor: o.speed,
          blocks: roles,
          thickness: length(o.thickness),
          closed: !L.open(o),
          outline: placed ? L.envelope(o).map(point) : [],
          ranges: (o.ranges || []).map(range),
          attributes: (item?.attrs || []).map((a) => ({ ...withoutUI(a), value: L.attrValue(o, a) })),
          overrides: {
            attributes: raw.attrs || {},
            ranges: raw.ranges?.map(range),
            ...Object.fromEntries(
              ['w', 'h', 'angle', 'shape', 'use', 'speed', ...Object.keys(L.roles)]
                .filter((k) => Object.hasOwn(raw, k))
                .map((k) => [k, ['w', 'h'].includes(k) ? length(raw[k]) : raw[k]])
            )
          }
        };
        if (!placed) warnings.push(l.name + ' · ' + result.name + ' 待布置');
        return result;
      }
      const floors = at('floors').map((f) => {
        const rows = d.objects.filter(
          (o) =>
            o.floorId === f.id &&
            (used.has(o.id) ||
              (!L.optionalMark(o) &&
                (![
                  'background',
                  'image',
                  'curve',
                  'pen',
                  'line',
                  'polyline',
                  'rect',
                  'ellipse',
                  'polygon'
                ].includes(o.kind) ||
                  (o.use && o.use !== '普通') ||
                  o.ranges?.length ||
                  L.deliveryBlocks(o).length)))
        );
        const objects = rows.map(entity);
        return {
          id: f.id,
          name: f.name,
          height: length(f.height),
          objects,
          areaIds: objects.filter((o) => o.kind === 'area').map((o) => o.id),
          wallIds: objects.filter((o) => o.kind === 'wall').map((o) => o.id),
          blockerIds: objects.filter((o) => o.blocks.length).map((o) => o.id)
        };
      });
      const generators = at('generators');
      const kitIds = new Set(
        generators.flatMap((g) => g.pool.filter((p) => p.type === 'kit').map((p) => p.ref))
      );
      const resources = new Set(
        generators.flatMap((g) => g.pool.filter((p) => p.type === 'cap').map((p) => p.ref))
      );
      const templates = d.kits
        .filter((k) => kitIds.has(k.id))
        .map((k) => ({
          id: k.id,
          name: k.name,
          members: k.members.map(entity),
          passages: (k.links || []).map(clean)
        }));
      const prototypes = [...resources].map((id) =>
        entity({ id, kind: 'instance', capsuleId: id, x: 0, y: 0 })
      );
      return {
        id: l.id,
        name: l.name,
        view: l.view,
        capsuleId: l.capsuleId,
        sourceUnit: l.unit,
        metersPerUnit: l.meters,
        scale: factor,
        boundary: l.boundary?.map(point),
        floors,
        portals: at('portals').map(locate),
        passages: at('passages').map(clean),
        routes: at('routes').map((r) => ({
          ...clean(r),
          speed: length(r.speed ?? 1),
          points: r.points.map(routePoint),
          path: L.routePath(r).map(point)
        })),
        patrols: at('patrols').map((p) => ({ ...clean(p), speed: length(p.speed) })),
        generators: generators.map((g) => ({ ...locate(g), gap: length(g.gap), points: g.points?.map(point) })),
        templates,
        prototypes,
        triggers: at('triggers').map(clean),
        players: at('players').map((p) => ({
          ...locate(p),
          ...Object.fromEntries(
            ['w', 'h', 'sight', 'reach', 'hearing', 'screenW', 'screenH'].map((k) => [k, length(p[k])])
          ),
          modes: p.modes.map((a) => ({ ...a, speed: length(a.speed) }))
        }))
      };
    });
    return {
      type: 'kapsule-engine',
      version: 1,
      engine,
      coordinates: {
        origin: [0, 0],
        x: 'right',
        y: 'down',
        anchor: 'center',
        rotation: 'clockwise-degrees',
        zero: 'right',
        time: 'seconds',
        height: 'up',
        unitsPerMeter: unit,
        geometry: 'engine-units',
        speeds: 'engine-units/second',
        attributes: 'declared-units',
        rangeOffsets: 'local',
        templatePositions: 'relative',
        outlines: 'world',
        openLines: 'centerline-with-thickness'
      },
      levels,
      definitions,
      unmapped: missing.map((i) => i.id),
      warnings
    };
  }
  L.engineData = engineData;
})();
