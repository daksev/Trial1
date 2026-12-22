'use strict';
const fs=require('node:fs');
const {recordings}=require('./calibrate');
const {rng,dist,simulate}=require('./physics');
const {progress}=require('./progress');
const {summary}=require('./fit_roll');
function tune(old,rows,measured){
 const {prepare,evaluate,walls}=require('./motion');
 for(const r of rows)r.motion=prepare(r);
 const random=rng(75434+rows.length);
 const ranges={range:[1050,1900,100],exponent:[.8,1.9,.15],transition:[18,43,4],diameter:[45.5,49,1],rail:[.6,.98,.08],slide:[.52,1,.12],bounce:[.88,1,.04],follow:[-.055,.11,.035],bias:[-.002,.002,.001],mouth:[26,45,5]};
 ranges.msUnit=[22,65,4];
 for(const w of walls)if(rows.filter(r=>r.motion?.events.some(e=>e.wall===w)).length>=3)ranges[w]=[.6,.99,.04];
 function cost(c){
  let total=0;
  for(const r of rows){
   const fine=measured.has(r.id);
   const v=simulate(r.input,r.shot,c);
   const error=v.scratch?1500:dist(v.cue,r.observed);
   total+=(fine?5:1)*(error+14*(v.sunk.includes(r.target)!==!!r.reward))
  }
  return total;
 }
 ranges.grip=[.12,.65,.06];
 ranges.guideWeight=[0,1,.25];
 ranges.markerWeight=[0,1,.25];
 const probe=fs.existsSync('contact-fit.json')?JSON.parse(fs.readFileSync('contact-fit.json','utf8')).cfg:old;
 const tuned=fs.existsSync('contact-tuned.json')?JSON.parse(fs.readFileSync('contact-tuned.json','utf8')).cfg:probe;
 const clockSeeds=rows.some(r=>r.motion)?[32,34,36].flatMap(msUnit=>
  [old,tuned].flatMap(c=>[.15,.85].map(markerWeight=>({...c,msUnit,markerWeight})))):[];
 let pool=[old,probe,tuned,...clockSeeds,{...old,markerWeight:1},...[.15,.18,.21,.3,.45].map(grip=>({...old,grip}))]
   .flatMap(c=>[c,{...c,guideWeight:1},{...c,guideWeight:.5}]).map(cfg=>({cfg,cost:cost(cfg)}));
 pool.push({cfg:old,cost:cost(old)});
 for(let g=0;g<18;g++){
  const prior=pool.slice();
  for(let i=0;i<24;i++){
   const cfg={...prior[Math.floor(random()*prior.length)].cfg};
   for(const [k,[a,b,scale]] of Object.entries(ranges)){
    if(random()<.5)continue;
    cfg[k]=Math.max(a,Math.min(b,(cfg[k]??(k==='grip'?.3:k==='msUnit'?39:walls.includes(k)?cfg.rail:0))+scale*(random()+random()-1)*(1-g/20)));
   }
   pool.push({cfg,cost:cost(cfg)});
  }
  pool.sort((a,b)=>a.cost-b.cost);pool.length=12;
 }
 // Refine one parameter at a time around the best joint fit.
 if(rows.some(r=>r.motion))for(const factor of [.35,.12]){
  for(const [key,[a,b,scale]] of Object.entries(ranges)){
   const current=pool[0].cfg;
   for(const direction of [-1,1]){
    const value=current[key]??(key==='msUnit'?39:walls.includes(key)?current.rail:0);
    const cfg={...current,[key]:Math.max(a,Math.min(b,value+scale*factor*direction))};
    const loss=cost(cfg);
    if(loss<pool[0].cost)pool[0]={cfg,cost:loss};
   }
  }
 }
 return pool[0].cfg;
}
function build(){
 const fresh=new Set(progress().shots.map(r=>r.id));
 const rows=recordings(true).filter(r=>r.key!=='break'&&(fresh.size<15||fresh.has(r.id))).slice(-36);
 const old=JSON.parse(fs.readFileSync('roll-fit.json','utf8')).cfg;
 let cfg=tune(old,rows,fresh);
 const {mean,evaluate}=require('./motion');
 const tracked=rows.filter(r=>r.motion);
 function metrics(params){
  const values=tracked.map(r=>evaluate(r,params));
  const avg=key=>mean(values.map(s=>s[key]).filter(Number.isFinite));
  return {n:tracked.length,endpoint:avg('endpoint'),path:avg('path'),loss:avg('loss'),wrong:values.reduce((sum,v)=>sum+v.wrong,0)};
 }
 const before=metrics(old),after=metrics(cfg);
 if(tracked.length>=4&&(after.loss>=before.loss||after.wrong>before.wrong)){
  const local=tune(old,tracked,fresh),test=metrics(local);
  cfg=test.loss<before.loss&&test.wrong<=before.wrong?local:old;
 }
 const model={motionTraining:{before:metrics(old),after:metrics(cfg)},trainingIDs:rows.map(r=>r.id),cfg,created:Date.now(),baseline:summary(old,rows),fit:summary(cfg,rows)};
 fs.writeFileSync('challenger.tmp',JSON.stringify(model,null,2));fs.renameSync('challenger.tmp','challenger.json');
 return model;
}
if(require.main===module)console.log(build());
module.exports={tune,build};
