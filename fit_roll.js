'use strict';
const fs=require('node:fs');
const {rng,simulate,dist}=require('./physics');
const {recordings}=require('./calibrate');
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const rows=recordings(true).filter(r=>r.key!=='break');
const train=rows.slice(0,27),test=rows.slice(27);
const baseline=require('./live-physics.json').active;
const bounds={range:[1100,2050],exponent:[1,2.15],transition:[10,39],mouth:[29,44],rail:[.55,.97],slide:[.45,1],diameter:[44,49],bounce:[.88,1],follow:[-.05,.14],bias:[-.002,.002]};
function predict(r,cfg,delta=0){
 const o=simulate(r.input,{...r.shot,angle:r.shot.angle+delta},cfg);
 return {error:o.scratch?1500:dist(o.cue,r.observed),match:o.sunk.includes(r.target)===!!r.reward};
}
function summary(cfg,rs){
 const a=rs.map(r=>predict(r,cfg)),e=a.map(r=>r.error).sort((a,b)=>a-b);
 return {n:a.length,mean:e.reduce((x,y)=>x+y,0)/a.length,median:(e[Math.floor(a.length/2)]+e[Math.floor((a.length-1)/2)])/2,within10:e.filter(x=>x<10).length,matched:a.filter(r=>r.match).length}
}
function fit(seed,precise,penalty){
 const random=rng(seed);
 function cost(c){
  let loss=0;
  for(const r of train){
   const {error,match}=predict(r,c);
   loss+=error+penalty*(!match);
  }
  return loss/train.length;
 }
 let pool=[];
 for(let gen=0;gen<98;gen++){
  const old=pool.slice();
  for(let i=0;i<42;i++){
   const rand=()=>old[Math.floor(random()*old.length)]?.c;
   let a=rand(),b=rand(),d=rand(),c={mouth:36,precise};
   for(const [key,[lo,hi]] of Object.entries(bounds)){
    let v=lo+random()*(hi-lo);
    if(gen)v=random()<.22?old[i].c[key]:(random()<.55?a:old[0].c)[key]+.65*(b[key]-d[key]);
    c[key]=Math.max(lo,Math.min(hi,v));
   }
   pool.push({c,loss:cost(c)});
  }
  pool.sort((a,b)=>a.loss-b.loss);pool.length=42;
 }
 return pool[0].c;
}
function robust(cfg){
 let loss=0;
 for(const r of train)for(const d of [0,0,-.0015,.0015]){
  const p=predict(r,cfg,d);
  loss+=Math.min(p.error,800)+26*(!p.match);
 }
 return loss/(train.length*4);
}
if(!isMainThread)parentPort.postMessage(fit(...workerData));
else if(require.main===module){
 Promise.all([[310,true,18],[95,false,20],[114,true,5],[541,true,0],[18,true,35],[310,false,0]].map(args=>new Promise((resolve,reject)=>{
  const w=new Worker(__filename,{workerData:args});w.on('message',resolve);w.on('error',reject);
 }))).then(configs=>{
  const sorted=configs.map(cfg=>({cfg,loss:robust(cfg)})).sort((a,b)=>a.loss-b.loss);
  const best=sorted[0].cfg;
  const report=cfg=>({training:summary(cfg,train),test:summary(cfg,test),all:summary(cfg,rows)});
  const result={cfg:best,trainingIDs:train.map(r=>r.id),baseline:report(baseline),rolling:report(best)};
  console.log(best,result.baseline,result.rolling);
  fs.writeFileSync('roll-fit.json',JSON.stringify(result,null,2));
 });
}
module.exports={predict,summary};

