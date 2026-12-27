'use strict';
const { ship, P, X } = require('./level-model.cjs');
const { P: Growth } = require('./progression-walk.cjs');
function mixed() {
  let s = ship();
  for (const file of [window.SB.ship(),Growth.ship(),window.EC.labSample()])
    s = X.preview(s,file).result;
  const growth = Growth.capture(s,{
    name:'打捞装备成长',ids:[s.progression.growthGraphs[0].id],source:s.exchange.source
  });
  s.progression.growthTemplates.push(growth);
  return P.normalize(s);
}
async function personal(p) {
  await p.evaluate(async () => {
    const s = K.projectView.get();
    SB.keepPersonal(s,s.behavior.behaviorPlans[0].id,'巡游行为的独立副本');
    const kit = LD.portableKit(s,s.levelDesign.kits[0]);
    kit.name = kit.kit.name = '货舱个人布局';
    await LD.personalKits('put',kit);
    const t = structuredClone(s.progression.growthTemplates[0]);
    t.name = '另一份成长模板';
    t.id = PG.id();
    await PG.shelf('personal','put',t);
  });
}
module.exports = {mixed,personal};
