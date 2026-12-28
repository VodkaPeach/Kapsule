'use strict';
window.LD.readerModule(() => {
  const L = window.LD,
    { xy, byId, placed, round, dist } = L;
  // Generated rows are immutable batches. Reusing their arrays avoids cloning the entire map at every tick.
  function save(q) {
    const { groups, ...rest } = q;
    return { ...structuredClone(rest), groups };
  }
  function fresh(model, seed, s) {
    const hero = s.items.find((i) => i.id === model.capsuleId);
    const attrs = new Map(hero?.attrs?.map((a) => [a.key, L.scalarInput(a.value)]) || []);
    for (const [k, v] of Object.entries(model.attributes || {})) attrs.set(k, v);
    const items = new Map();
    for (const row of model.inventory || []) items.set(row.itemId, (items.get(row.itemId) || 0) + row.count);
    return {
      modelId: model.id,
      seed,
      levelId: model.levelId,
      floorId: model.floorId,
      t: 0,
      pos: xy(model),
      angle: 0,
      mode: model.modes[0].id,
      items,
      states: new Map(Object.entries(model.states || {})),
      attributes: attrs,
      resources: new Map((model.resources || []).map((v) => [v.key, v.amount])),
      regions: new Set(),
      areaId: '',
      known: new Set(model.known || []),
      goals: new Set(),
      removed: new Set(),
      hidden: new Set(),
      disabled: new Set(),
      enabled: new Set(),
      doors: new Map(),
      paths: new Map(),
      generators: new Map(),
      groups: [],
      entered: new Map(),
      fired: new Map(),
      initialized: new Set(),
      queue: [],
      serial: 0,
      pc: 0,
      step: null,
      pending: null,
      portalBack: null,
      manual: 0,
      distance: 0,
      moving: 0,
      waiting: 0,
      interacting: 0,
      transit: 0,
      exited: false,
      finished: false,
      block: '',
      last: '',
      eventCount: 0,
      logEnd: 0,
      inputEnd: 0
    };
  }
  function indexEvents(d) {
    const index = new Map();
    for (const a of d.triggers) {
      const key = a.levelId + '/' + a.event.type;
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(a);
    }
    return index;
  }
  class Walk {
    constructor(
      s,
      { levelId, floorId, playerId, journeyId, seed, player, start, journey, setup = [], vision = false } = {}
    ) {
      this.s = s;
      this.d = s.levelDesign;
      this.maps = Object.fromEntries([...L.collections, 'items'].map((k) => [k, byId(this.d[k] || s[k])]));
      this.journey = journey || this.maps.journeys.get(journeyId);
      const stored = player || this.maps.players.get(playerId ?? this.journey?.playerId);
      const sc = L.scene(s, levelId || stored?.levelId || this.journey?.levelId, stored?.floorId || floorId);
      if (!sc.level) throw Error('请先创建关卡');
      if (stored && stored.levelId !== sc.level.id) throw Error('玩家起点不在本关');
      if (this.journey && (this.journey.levelId !== sc.level.id || this.journey.enabled === false))
        throw Error('请先修复或启用玩家路线方案');
      this.model = L.player(sc, stored);
      if (start) Object.assign(this.model, start);
      this.vision = vision;
      this.setup = structuredClone(setup);
      this.seed = seed ?? '';
      this.index = indexEvents(this.d);
      this.geometryCache = new Map();
      this.pathCache = new Map();
      this.version = 0;
      this.restart();
    }
    restart() {
      const q = (this.q = fresh(this.model, this.seed, this.s));
      if (!window.SB?.joinWalk && this.s.behavior?.behaviorOverrides?.some((a) => a.walk && !a.objectSource))
        throw Error('实例行为未加载，无法验证联合走查。请重新打开工程后再试。');
      this.joint = window.SB?.joinWalk?.(this);
      this.frames = [];
      this.cursor = -1;
      this.log = [];
      this.inputs = [];
      this.inputTick = 0;
      this.checkpoints = [];
      this.version++;
      for (const o of this.d.objects) if (o.enabled === false) q.disabled.add(o.id);
      for (const r of [...this.d.triggers, ...this.d.generators]) if (r.enabled === false) q.disabled.add(r.id);
      for (const a of this.d.passages) {
        q.paths.set(a.id, a.initial || 'open');
        if (a.doorId) q.doors.set(a.doorId, a.initial || 'open');
      }
      for (const a of this.setup) {
        if (a.type === 'item') q.items.set(a.ref, a.value);
        else if (a.type === 'state') q.states.set(a.key, a.value);
        else if (a.type === 'resource') q.resources.set(a.key, a.value);
        else this.setDoor(a.ref, a.value, a.type === 'passage');
      }
      this.initial = { resources: new Map(q.resources), items: new Map(q.items) };
      this.note('start', '开始走查 · ' + this.model.name);
      this.startLevel();
      this.regions(this.model.areaId);
      this.drain();
      this.store('开始', true);
    }
    get sc() {
      return this.geometry().sc;
    }
    get level() {
      return this.maps.levels.get(this.q.levelId);
    }
    get floor() {
      return this.maps.floors.get(this.q.floorId);
    }
    get atEnd() {
      return this.cursor === this.frames.length - 1;
    }
    get ready() {
      return !this.q.pending && !this.q.exited;
    }
    get canAuto() {
      return this.ready && !this.q.finished && !!this.journey && !this.q.block;
    }
    get currentMode() {
      return this.model.modes.find((a) => a.id === this.q.mode) || this.model.modes[0];
    }
    disabled(o) {
      return this.q.removed.has(o.id) || this.q.disabled.has(o.id) || o.id === this.model.objectId;
    }
    geometry(floor = this.q.floorId) {
      if (!this.geometryCache.has(floor)) {
        const sc = L.scene(this.s, this.maps.floors.get(floor).levelId, floor);
        this.geometryCache.set(
          floor,
          L.walkGeometry(sc, (o) => this.disabled(o), this.joint?.controlled)
        );
      }
      const g = this.geometryCache.get(floor);
      g.update(this.q, this.version);
      return g;
    }
    actors(floor = this.q.floorId) {
      return this.geometry(floor).update(this.q, this.version);
    }
    observe() {
      if (this.observed !== this.version) {
        this.observed = this.version;
        this.environment = L.surroundings(this);
      }
      return this.environment;
    }
    rules(type) {
      return this.index.get(this.q.levelId + '/' + type) || [];
    }
    entities(levelId = this.q.levelId) {
      const m = new Map();
      for (const f of this.d.floors)
        if (f.levelId === levelId) {
          const sc = this.geometry(f.id).sc,
            actors = this.actors(f.id);
          for (const o of sc.rows) if (!this.q.removed.has(o.id)) m.set(o.id, actors.get(o.id) || o);
          for (const [id, o] of actors) m.set(id, o);
        }
      return m;
    }
    object(id) {
      const o = this.maps.objects.get(id);
      if (o) return this.actors(o.floorId).get(id) || this.geometry(o.floorId).sc.map.get(id);
      return this.actors().get(id);
    }
    name(id) {
      const o = this.object(id);
      return o ? this.sc.name(o) : this.maps.items.get(id)?.title || id;
    }
    note(type, text, data = {}) {
      const q = this.q;
      this.log.push({ type, text, t: q.t, levelId: q.levelId, floorId: q.floorId, p: q.pos, ...data });
      q.last = text;
      q.logEnd = this.log.length;
    }
    problem(msg) {
      if (this.q.block !== msg) this.note('blocked', msg);
      this.q.block = msg;
      return false;
    }
    // Elapsed time alone cannot identify which zero-duration operations have run.
    // Only truncate a command when the chosen frame actually splits it.
    pastInputs() {
      const list = this.inputs.slice(0, this.q.inputEnd);
      if (list.length && this.frames[this.cursor + 1]?.q.inputEnd === this.q.inputEnd) {
        const { at, action } = list.at(-1);
        const seconds = Math.max(0, this.q.t - at);
        list[list.length - 1] = {
          at,
          action:
            action.type === 'advance'
              ? { ...action, seconds, horizon: action.horizon ?? action.seconds, ticks: this.inputTick }
              : { ...action, limit: seconds }
        };
      }
      return list;
    }
    branch() {
      if (this.atEnd) return;
      this.inputs = this.pastInputs();
      this.frames.length = this.cursor + 1;
      this.log.length = this.q.logEnd;
      this.checkpoints = this.checkpoints.filter((a) => a.index <= this.cursor);
    }
    store(label, operation = false) {
      const q = this.q,
        prev = this.frames[this.cursor];
      const event = !prev || prev.q.eventCount !== q.eventCount || prev.q.logEnd !== q.logEnd;
      const view = this.observe();
      const exposure = view.risks.map((o) => o.id);
      const frame = {
        t: q.t,
        inputTick: this.inputTick || 0,
        q: save(q),
        operation,
        event,
        exposure,
        label: label || (event ? q.last : '')
      };
      if (this.vision) frame.sight = L.visibleArea(this.geometry().world, q, this.model);
      this.frames.push(frame);
      this.cursor++;
      return frame;
    }
    restore(index) {
      if (!this.frames[index]) return false;
      this.cursor = index;
      this.q = save(this.frames[index].q);
      this.inputTick = this.frames[index].inputTick;
      this.joint?.restore();
      this.version++;
      return true;
    }
    seek(t) {
      let l = 0,
        r = this.frames.length;
      while (l < r) {
        const m = (l + r) >> 1;
        if (this.frames[m].t <= t) l = m + 1;
        else r = m;
      }
      return this.restore(Math.max(0, l - 1));
    }
    stepBack(kind = 'operation') {
      if (kind === 'operation' && this.frames[this.cursor].from != null)
        return this.restore(this.frames[this.cursor].from);
      let i = this.cursor - 1;
      while (i > 0 && !this.frames[i][kind]) i--;
      return this.restore(i);
    }
    stepForward(kind = 'operation') {
      if (!this.atEnd) {
        let i = this.cursor + 1;
        while (i < this.frames.length - 1 && !this.frames[i][kind]) i++;
        return this.restore(i);
      }
      if (kind === 'event' || (this.journey && !this.q.finished)) return this.until(kind);
      return this.perform({ type: 'wait', seconds: 1 });
    }
    checkpoint(name = '存档点 ' + (this.checkpoints.length + 1)) {
      const a = { name, index: this.cursor, t: this.q.t };
      this.checkpoints.push(a);
      return a;
    }
    record(action) {
      this.inputTick = 0;
      this.inputs.push({ at: this.q.t, action: structuredClone(action) });
      this.q.inputEnd = this.inputs.length;
    }
  }
  L.Walk = Walk;
});
