'use strict';
// Separate simple lip contacts from captures and multi-contact rattles.
// Freeze the near-contact state from seven preceding local observations.
const {tests,base,estimateSpeed,replay}=require('./pocket_clock');
const {normal,grip}=require('./ordered90.json');
const {side,clips}=require('./fresh-power.json');
const {mean}=require('./motion');
const fs=require('fs'),assert=require('node:assert/strict');
const reference={...base,elasticity:normal,grip};
const old=tests.filter(x=>x.v&&!x.rattle),fresh=side.filter(x=>x.v&&!x.rattle&&Math.abs(x.gap)<52).map(w=>({...w,speed:estimateSpeed(w)}));
const rows=[...old,...fresh];
assert(rows.every(w=>!fs.existsSync('review/first-ten/'+w.id)));
const candidates=[];
for(let i=-6;i<=6;i++)for(let j=-5;j<=5;j++){
 const c={...reference,span:base.span+.125*i,radius:base.radius+.125*j};
 candidates.push({c,prior:.06*(i*i+j*j),cost:rows.map(w=>{
  const r=replay(w,c);
  return r.hits===1?Math.log1p((r.angle/2)**2)+Math.log1p((r.end/12)**2):10;
 })});
}
const fixed=candidates.find(x=>x.prior===0);
function fit(train){
 const loss=x=>x.prior+train.reduce((s,w)=>s+x.cost[rows.indexOf(w)],0);
 return candidates.reduce((x,y)=>loss(x)<=loss(y)?x:y);
}
const before=mean(fixed.cost),held=mean(rows.map((w,i)=>fit(rows.filter(r=>r.id!==w.id)).cost[i]));
const prospect=fresh.map(w=>({id:w.id,frame:w.frame,prior:replay(w,reference),pred:replay(w,fit(old).c)}));
const supported=fresh.length>0&&mean(prospect.map(x=>x.pred.loss))<mean(prospect.map(x=>x.prior.loss))&&held<before;
const proposal=fit(rows).c;
const decisions=tests.filter(x=>x.pot||x.rattle).every(w=>replay(w,proposal).sunk===!!w.pot);
const adopt=supported&&decisions;
console.log({before,held,proposal,adopt});
console.table(prospect.map(x=>({frame:x.frame,angle:x.prior.angle,adjusted:x.pred.angle,loss:x.prior.loss,newLoss:x.pred.loss})));
const study={clips,ids:rows.map(w=>w.id),before,held,prospect,proposal,decisions,adopt};
if(clips===10){
 const {data,score}=require('./table90'),previous=require('./rebound-validation.json');
 const folds=previous.results.map(({shot,id,cfg,trainingIDs})=>{
  assert(!study.ids.includes(id)&&!trainingIDs.includes(id));
  const sideNose={...cfg.sideNose};
  if(adopt)Object.assign(sideNose,{span:proposal.span,radius:proposal.radius});
  return {shot,id,trainingIDs,cfg:{...cfg,sideNose}};
 });
 study.results=folds.map(f=>({...f,...score(data.find(r=>r.id===f.id),f.cfg)}));
 console.table(study.results.map(({shot,endpoint,path,wrong})=>({shot,endpoint,path,wrong})));
}
fs.writeFileSync('jaw-transfer.json',JSON.stringify(study,null,2));

