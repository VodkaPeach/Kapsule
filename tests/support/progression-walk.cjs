const { X, P: Projects, blank, assert } = require('./level-model.cjs');
require('../../assets/progression-sample.js');
const P = window.PG;
function setup(customize = () => {}) {
  const file = P.ship();
  customize(file);
  const s = X.preview(blank(), file).result;
  const a = P.index(s),
    d = s.progression;
  const link = (kind, key) => s.exchange.links.find((r) => r.kind === kind && r.key === key)?.id;
  const find = (k, key) => {
    const id = link(k, key);
    assert(id, 'missing id ' + k + '/' + key);
    return a[k].get(id);
  };
  const id = (k) => (key) => find(k, key).id;
  const item = id('growthItems'),
    path = id('growthPaths'),
    resource = id('items'),
    subject = id('growthSubjects'),
    track = id('growthTracks'),
    profile = id('growthProfiles'),
    plan = id('growthPlans');
  const start = (name = '') => P.newWalk(a, { profileId: name ? profile(name) : '' });
  const apply = (w, r, opt = {}) => {
    const v = P.applyWalk(a, w, r, opt);
    assert(v.ok, v.reason);
    return v;
  };
  const reject = (w, r, msg) => {
    const copy = structuredClone(w),
      v = P.applyWalk(a, w, r);
    assert(!v.ok);
    assert.match(v.reason, msg);
    assert.deepEqual(w, copy);
    return v;
  };
  const facts = (w) => P.facts(a, w.state);
  const take = (w, key) => apply(w, { kind: 'take', targetId: path(key) });
  const put = (w, key, amount, operation = 'set') =>
    apply(w, { kind: 'balance', capsuleId: resource(key), amount, operation });
  const level = (w, key) => facts(w).levels[item(key)] || 0;
  const balance = (w, key) => facts(w).balances[resource(key)] || 0;
  const play = (key, count = Infinity) => {
    const w = P.newWalk(a, { planId: plan(key) });
    for (const action of a.steps(w.planId).slice(0, count)) apply(w, action, { plan: true });
    return w;
  };
  return {
    file,
    s,
    d,
    a,
    find,
    item,
    resource,
    path,
    track,
    subject,
    plan,
    profile,
    apply,
    reject,
    facts,
    take,
    put,
    start,
    play,
    level,
    balance
  };
}
module.exports = { setup, P, X, Projects, blank, assert };
