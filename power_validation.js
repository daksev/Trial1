'use strict';
// Candidate definitions fixed before outer predictions. The cache key is the
// complete training set. A guide enters only through pre-release features.
const {data,score}=require('./table90'),{pool}=require('./ordered90');
const {draw,pull,rows}=require('./power-study.json'),spin=require('./spin-study.json');
const {results:baseline,archive,ids}=require('./ordered90.json');
const assert=require('node:assert/strict'),fs=require('fs');
const groups=spin.video.rows;
assert([...rows,...groups].every(x=>ids.includes(x.id)));
assert(spin.rows.every(r=>archive.includes(r.id)));
assert(data.every(x=>![...archive,...ids].includes(x.id)));
const [spinMemory,spinMs]=spin.video.fit;
const sidePower={gain:pull.slope*260,offset:pull.intercept,drawOffset:draw.intercept,drawSlope:draw.slope};
const blend=(cfg,w)=>{
 const drag={...cfg.drag};
 for(const [k,v] of Object.entries(sidePower))if(Number.isFinite(drag[k]))drag[k]+=w*(v-drag[k]);
 return {...cfg,drag};
};
const sets=new Map();
function family(train){
 const key=train.map(r=>r.id).sort().join('/');
 if(sets.has(key))return sets.get(key);
 const {ordered,nose,rubber}=pool(train);
 const candidates={};
 for(const [surface,c] of Object.entries({ordered,nose,rubber})){
  for(const [power,w] of Object.entries({original:0,pooled:.5,separate:1})){
   const cfg=blend(c,w);
   candidates[surface+'-'+power]=cfg;
   candidates[surface+'-'+power+'-spin']={...cfg,spinMemory,spinMs};
  }
 }
 sets.set(key,candidates);
 return candidates;
}
function select(train){
 const costs={};
 for(const val of train){
  const inner=train.filter(x=>x.id!==val.id);
  for(const [key,c] of Object.entries(family(inner))){
   const a=score(val,c);
   costs[key]=(costs[key]||0)+Math.log1p(a.endpoint/10)+Math.log1p(a.path/10)+3*a.wrong;
  }
 }
 const model=Object.keys(costs).sort((a,b)=>costs[a]-costs[b])[0];
 return {model,costs,cfg:family(train)[model]};
}
function run(){
 const folds=data.map(r=>{
  const train=data.filter(x=>x.id!==r.id);
  const old=baseline.find(x=>x.id===r.id);
  assert.deepEqual(train.map(x=>x.id),old.trainingIDs);
  return {id:r.id,shot:old.shot,trainingIDs:train.map(x=>x.id),...select(train)};
 });
 const results=folds.map((f,i)=>{
  const controls={};
  for(const [k,c] of Object.entries(family(data.filter(x=>x.id!==f.id))))controls[k]=score(data[i],c);
  return {...f,controls,...score(data[i],f.cfg)};
 });
 console.table(results.map(r=>({shot:r.shot,model:r.model,path:r.path,endpoint:r.endpoint,wrong:r.wrong})));
 console.table(Object.keys(results[0].controls).map(name=>({name,pass:results.filter(x=>x.controls[name].passed).length,wrong:results.reduce((a,x)=>a+x.controls[name].wrong,0)})));
 fs.writeFileSync('power-validation.json',JSON.stringify({results,archive,ids},null,2));
}
if(require.main===module)run();
module.exports={select,family,blend};

