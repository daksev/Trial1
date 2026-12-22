'use strict';
const fs=require('fs');
const {prepare,evaluate}=require('./motion');
const {build}=require('./reviewed');
const {prior,history}=require('./cushion');
const archive=require('./archive-cushion.json');
const {execFileSync}=require('child_process');
const seed={...prior,midY:1493,contactLag:8.18,readGuide:true,jaws:archive.best,jawGrip:archive.best.grip};
// Fixed archive estimates for contact geometry and impulse. Fit one common
// cushion response across all walls to limit overfitting on small batches.
function fit(others,walls=false,initial=seed){
 const drag=require('./rolling').estimate(others,initial.drag);
 const scale={A:10,B:12,gain:.008,stop:.004};
 if(walls)Object.assign(scale,{rail:.03,grip:.025,slide:.025});
 function score(delta){
  const cfg=structuredClone({...initial,drag});
  let cost=0;
  for(const [key,d] of Object.entries(delta)){
   if(key==='rail'){
    for(const wall of ['left','right','top','bottom'])cfg[wall]+=scale[key]*d;
   }else if(key in cfg.drag)cfg.drag[key]+=scale[key]*d;
   else cfg[key]+=scale[key]*d;
   if(key==='gain'&&cfg.drag.drawSlope)cfg.drag.drawOffset+=scale[key]*d;
   cost+=.35*d*d;
  }
  if(cfg.drag.stop<.001)return {cost:Infinity};
  for(const r of others){
   const a=evaluate(r,cfg);
   cost+=Math.log1p((a.endpoint/8)**2)+Math.log1p((a.path/6)**2)+a.wrong*3;
  }
  return {cfg,cost,delta};
 }
 let best=score({});
 for(const step of [1,.5,.25,.125,.0625,.03125]){
  for(const name of Object.keys(scale)){
   const d=best.delta;
   for(const sign of [-1,1]){
    const candidate=score({...d,[name]:(d[name]||0)+step*sign});
    if(candidate.cost<best.cost)best=candidate;
   }
  }
 }
 return best.cfg;
}
// Choose how much to fit by predicting each of the training clips using
// the others. A cached fit is identified by its complete training set.
function select(others,cache=new Map()){
 function models(rows){
  const key=JSON.stringify(rows.map(r=>r.id));
  if(!cache.has(key))cache.set(key,{
   archive:seed,
   rolling:{...seed,drag:require('./rolling').estimate(rows,seed.drag)},
   calibrated:fit(rows),
   cushions:fit(rows,true)
  });
  return cache.get(key);
 }
 const losses={};
 for(const validation of others){
  const train=others.filter(r=>r.id!==validation.id);
  for(const [name,cfg] of Object.entries(models(train))){
   const a=evaluate(validation,cfg);
   losses[name]=(losses[name]||0)+Math.log1p(a.endpoint/10)+Math.log1p(a.path/10)+a.wrong*3;
  }
 }
 const model=Object.keys(losses).sort((a,b)=>losses[a]-losses[b])[0];
 return {cfg:models(others)[model],model,losses};
}
function run(batch){
 const rows=build(batch);
 const ids=rows.map(r=>r.id);
 if(rows.length<4||new Set(ids).size!==ids.length)throw Error('Need four or more distinct clips');
 if(JSON.stringify(archive.ids)!==JSON.stringify(history.map(r=>r.id))||
  [...archive.ids,...require('./jaws-fit.json').trainingIDs].some(id=>ids.includes(id)))throw Error('Archive changed or overlaps evaluation');
 const inputs=rows.map(({id,input,target,shot})=>({id,input,target,shot}));
 const guides=JSON.parse(execFileSync('python',['read_guide.py',batch],{input:JSON.stringify(inputs)}));
 for(const r of rows){
  r.shot={...r.shot,...guides[r.id]};
  r.motion=prepare(r);
 }
 const cache=new Map();
 const checks=rows.map(r=>{
  const others=rows.filter(s=>s.id!==r.id);
  const {cfg,model,losses}=select(others,cache);
  const {path,endpoint,wrong,balls,eligible}=evaluate(r,cfg,true);
  if(!eligible||![path,endpoint].every(Number.isFinite))throw Error('Incomplete evaluation '+r.id);
  console.log(r.id,model,endpoint.toFixed(2),path.toFixed(2),wrong);
  return {id:r.id,model,losses,trainingIDs:others.map(s=>s.id),archiveIDs:archive.ids,guide:guides[r.id],cfg,path,endpoint,wrong,
   passed:path<10&&endpoint<10&&!wrong,balls:balls.filter(b=>b.moved||b.error>7)};
 });
 fs.writeFileSync('review/'+batch+'/crosscheck.json',JSON.stringify(checks,null,2));
}
if(require.main===module)run(process.argv[2]||'first-ten');
module.exports={fit,seed,select};
