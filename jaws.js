'use strict';
const fs=require('fs');
const {test,train,assess}=require('./reconstruct');
const {evaluate}=require('./motion');
const {holes,dist,rng,simulate}=require('./physics');
const base=require('./offline-scores.json').models[3].cfg;
const rows=train.filter(r=>r.motion.rows.some(t=>t.moved&&t.points.some(([ms,x,y])=>holes.some(h=>dist(h,[x,y])<130))));
const random=rng(4282);
let best=Infinity,model;
for(let i=0;i<145;i++){
 const jaws={sideGap:10+random()*20,cornerGap:10+random()*23,radius:20+random()*14,elasticity:.52+random()*.4,depth:7+random()*14};
 const cfg={...base,jaws};
 let score=0;
 for(const r of rows){
  const a=evaluate(r,cfg);
  score+=a.loss;
 }
 if(score<best){best=score;model=cfg}
}
const result={cfg:model,trainingIDs:train.map(r=>r.id),reference:assess(base,test),after:assess(model,test)};
fs.writeFileSync('jaws-fit.json',JSON.stringify(result,null,2));
console.log(rows.length,model.jaws,result.reference,result.after);
for(const n of [178,204]){
 const r=test[n-169],s=evaluate(r,model,true);
 console.log(n,s.path,s.endpoint,simulate(r.input,r.shot,model,true).events.map(e=>e.wall));
}
