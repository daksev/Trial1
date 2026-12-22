'use strict';
const fs=require('fs'),assert=require('node:assert/strict');
const {data,score}=require('./table90'),{seed,fit}=require('./crosscheck');
const {profile,base}=require('./pocket_clock');
const {results:old,returnAngle}=require('./return-angle.json');
const {normal,grip}=require('./ordered90.json');
const fast=require('./fast-roll.json');
const jaw=require('./jaw-transfer.json');
assert.equal(jaw.clips,10);
const external=[...fast.train,...fast.valid,...jaw.ids];
assert(!external.some(id=>data.some(x=>x.id===id)));
const C=fast.accepted&&fast.selected.degree===2?fast.selected.coefficient:0;
const prior={...seed,drag:{...seed.drag,C}};
const cache=new Map();
function pool(train){
 const key=train.map(r=>r.id).sort().join('/');
 if(!cache.has(key)){
  const c=fit(train,true);
  const variants={original:c,curved:fit(train,true,prior),direct:{...c,drag:{...c.drag,C}}};
  const all={};
  for(const [name,v] of Object.entries(variants)){
   const cfg=profile({...jaw.adopt?jaw.proposal:base,elasticity:normal,grip},v);
   all[name]={...cfg,returnAngle,tableHz:90,ballMode:'guide',railMode:'swept'};
  }
  cache.set(key,all);
 }
 return cache.get(key);
}
function choose(train){
 const costs={};
 for(const val of train){
  const inner=train.filter(x=>x.id!==val.id);
  for(const [key,c] of Object.entries(pool(inner))){
   const a=score(val,c);
   costs[key]=(costs[key]||0)+Math.log1p(a.endpoint/10)+Math.log1p(a.path/10)+3*a.wrong;
  }
 }
 const model=Object.keys(costs).sort((a,b)=>costs[a]-costs[b])[0];
 return {model,costs,cfg:pool(train)[model]};
}
const folds=data.map(r=>{
 const train=data.filter(x=>x.id!==r.id);
 const f=old.find(x=>x.id===r.id);
 assert.deepEqual(train.map(x=>x.id),f.trainingIDs);
 return {id:r.id,shot:f.shot,trainingIDs:f.trainingIDs,...choose(train)};
});
const results=folds.map((f,i)=>{
 const controls={};
 for(const [k,c] of Object.entries(pool(data.filter(x=>x.id!==f.id))))controls[k]=score(data[i],c);
 return {...f,controls,...score(data[i],f.cfg)};
});
console.table(results.map(r=>({shot:r.shot,model:r.model,path:r.path,endpoint:r.endpoint,wrong:r.wrong})));
fs.writeFileSync('drag-validation.json',JSON.stringify({results,external,C},null,2));

