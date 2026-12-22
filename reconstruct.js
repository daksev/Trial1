'use strict';
const fs=require('node:fs');
const {prepare,evaluate,mean}=require('./motion');
const {dist,rng}=require('./physics');
const {recordings}=require('./calibrate');
const quant=(a,p=.5)=>a.slice().sort((x,y)=>x-y)[Math.floor(p*a.length)];
const rows=recordings(true).filter(r=>r.tracks&&r.key!=='break').slice(0,224);
const base=require('./roll-fit.json').rounds[9].previous;
const train=rows.slice(0,168),test=rows.slice(168);
const [A,B,stop,offset,gain,curve]=require('./roll-law.json');
const initial={...base,drag:{A,B,stop,offset,gain,curve},diameter:45.8,markerWeight:1,msUnit:32};
for(const r of rows)r.motion=prepare(r);
function assess(cfg,set){
 const scores=set.filter(r=>r.motion).map(r=>evaluate(r,cfg,true));
 const endpoints=scores.flatMap(a=>a.balls.filter(b=>b.ok&&b.moved&&b.predicted&&b.end).map(b=>b.error));
 const all=scores.filter(a=>a.eligible);
 const avg=(rs,key)=>mean(rs.map(r=>r[key]).filter(Number.isFinite));
 return {n:scores.length,complete:all.length,loss:avg(scores,'loss'),endpoint:avg(all,'endpoint'),path:avg(all,'path'),wrong:scores.reduce((a,b)=>a+b.wrong,0),
 retainedBalls:endpoints.length,median:quant(endpoints),p90:quant(endpoints,.9),within:endpoints.filter(x=>x<10).length};
}
function cost(cfg){
 let loss=0;
 for(const r of train){
  if(!r.motion)continue;
  const a=evaluate(r,cfg,true);
  const errors=a.balls.filter(b=>b.ok&&b.moved&&b.error!=null).map(b=>Math.min(200,b.error));
  loss+=(mean(errors)||0)+.7*Math.min(200,a.path||0)+a.wrong*65+.05*Math.min(a.loss,500);
 }
 return loss/train.length;
}
function fit(){
 let best=initial,value=cost(best);
 const random=rng(593);
 const knobs={diameter:[44,49,.55],follow:[-.13,.1,.036],bounce:[.78,1,.04],grip:[.02,.6,.07],slide:[.35,1,.12],mouth:[18,50,5],
  left:[.65,1,.05],right:[.65,1,.05],top:[.65,1,.05],bottom:[.65,1,.05],guideWeight:[0,1,.25],markerWeight:[0,1,.18],bias:[-.003,.003,.001]};
 for(let g=0;g<6;g++){
  for(const [key,[a,b,step]] of Object.entries(knobs)){
   const parent=best;
   for(const direction of [-1,1]){
    const cfg={...parent,[key]:Math.max(a,Math.min(b,parent[key]+step*(1-g/7)*direction))};
    const c=cost(cfg);
    if(c<value){value=c;best=cfg}
   }
  }
  for(let i=0;i<20;i++){
   const cfg={...best};
   for(const [key,[a,b,step]] of Object.entries(knobs)){
    if(random()<.7)continue;
    cfg[key]=Math.max(a,Math.min(b,cfg[key]+step*(random()*2-1)*(1-g/7)));
   }
   const c=cost(cfg);
   if(c<value){value=c;best=cfg}
  }
 }
 return best;
}
if(require.main===module){
 const cfg=fit();
 const report={cfg,trainingIDs:train.map(r=>r.id),testIDs:test.map(r=>r.id),train:assess(cfg,train),before:assess(base,test),after:assess(cfg,test)};
 fs.writeFileSync('reconstruction.json',JSON.stringify(report,null,2));
 console.log(cfg,report.train,report.before,report.after);
}
module.exports={train,test,assess,initial,base};
