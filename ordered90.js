'use strict';
// Restrict models to ordered entry for rails and first contact, and
// tick-based secondary response. Preserve the unrestricted experiment.
const {data,score}=require('./table90'),{fit}=require('./crosscheck');
const {profile}=require('./pocket_clock'),{params}=require('./clock-validation.json');
const {ids,rows}=require('./table-contacts.json');
const fs=require('fs'),assert=require('node:assert/strict');
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
const normal=median(rows.map(x=>x.e)),grip=median(rows.filter(x=>x.ratio>.5).map(x=>x.grip));
assert(rows.every(r=>ids.includes(r.id))&&ids.every(id=>!data.some(r=>r.id===id)));
const cache=new Map();
function pool(train){
 const key=JSON.stringify(train.map(r=>r.id).sort());
 if(cache.has(key))return cache.get(key);
 const base={...profile(params,fit(train,true)),tableHz:90,ballMode:'guide',railMode:'swept'};
 const measured={left:normal,right:normal,top:normal,bottom:normal,grip};
 const lip={...base.sideNose,elasticity:normal,grip};
 const models={};
 for(const [name,patch] of Object.entries({
  ordered:{},project:{ballMode:'swept',tickNormal:true},half:{separation:.5},
  corners:{tickCorners:true},rubber:{...measured,sideNose:lip},
  nose:{sideNose:lip},flat:measured,
  unified:{...measured,sideNose:lip,tickCorners:true,jaws:{...base.jaws,elasticity:normal},jawGrip:grip}
 }))models[name]={...base,...patch};
 cache.set(key,models);
 return models;
}
function choose(train){
 const costs={};
 for(const val of train){
  for(const [k,c] of Object.entries(pool(train.filter(r=>r.id!==val.id)))){
   const a=score(val,c);
   costs[k]=(costs[k]||0)+Math.log1p(a.endpoint/10)+Math.log1p(a.path/10)+3*a.wrong;
  }
 }
 const model=Object.keys(costs).sort((a,b)=>costs[a]-costs[b])[0];
 return {model,costs,cfg:pool(train)[model]};
}
function run(){
 const initial=require('./table90.json');
 const folds=data.map(row=>{
  const train=data.filter(x=>x.id!==row.id);
  const old=initial.results.find(x=>x.id===row.id);
  return {id:row.id,shot:old.shot,trainingIDs:train.map(r=>r.id),...choose(train)};
 });
 const results=folds.map((f,i)=>{
  const row=data[i],controls={};
  for(const [k,c] of Object.entries(pool(data.filter(x=>x.id!==row.id))))controls[k]=score(row,c);
  return {...f,controls,...score(row,f.cfg)};
 });
 console.table(results.map(r=>({shot:r.shot,model:r.model,path:r.path,endpoint:r.endpoint,wrong:r.wrong})));
 console.table(Object.keys(results[0].controls).map(name=>({name,pass:results.filter(x=>x.controls[name].passed).length,wrong:results.reduce((a,x)=>a+x.controls[name].wrong,0)})));
 fs.writeFileSync('ordered90.json',JSON.stringify({normal,grip,ids,archive:initial.archive,results},null,2));
}
if(require.main===module)run();
module.exports={choose,pool};
