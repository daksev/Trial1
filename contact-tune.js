'use strict';
const fs=require('node:fs');
const {recordings}=require('./calibrate');
const {simulate,dist,rng}=require('./physics');
const {summary}=require('./fit_roll');
function tune(rows,base){
 const random=rng(7845+rows.length);
 const ranges={range:[950,1700],exponent:[.8,1.9],transition:[20,40],diameter:[45.5,48.5],rail:[.78,.99],slide:[.54,.9],bounce:[.88,1],follow:[-.075,.06],mouth:[21,46],grip:[.13,.6]};
 const loss=cfg=>rows.reduce((v,r)=>{
  const o=simulate(r.input,r.shot,cfg);
  return v+(o.scratch?1500:dist(o.cue,r.observed))+8*(o.sunk.includes(r.target)!==!!r.reward)
 },0)/rows.length;
 let pool=[{cfg:base,loss:loss(base)}];
 for(let g=0;g<72;g++){
  const prior=pool.slice();
  for(let i=0;i<32;i++){
   const take=()=>prior[Math.floor(random()*prior.length)].cfg;
   const source=take(),cfg={...source,markerWeight:1},a=take(),b=take();
   for(const [k,[lo,hi]] of Object.entries(ranges)){
    if(g>0&&random()<.45)continue;
    const delta=random()<.54?(a[k]-b[k])*.62:(hi-lo)*(random()+random()-1)*.21*(1-g/75);
    cfg[k]=Math.max(lo,Math.min(hi,g<2?lo+random()*(hi-lo):source[k]+delta));
   }
   pool.push({cfg,loss:loss(cfg)})
  }
  pool.sort((a,b)=>a.loss-b.loss);pool.length=Math.min(25,pool.length);
 }
 return pool[0].cfg;
}
if(require.main===module){
 const start=require('./contact-fit.json'),rows=recordings(true).filter(s=>start.trainingIDs.includes(s.id)&&s.shot.marker);
 const cfg=tune(rows,start.cfg);
 const model={cfg,trainingIDs:rows.map(r=>r.id),fit:summary(cfg,rows)};
 console.log(cfg,model.fit);
 fs.writeFileSync('contact-tuned.json',JSON.stringify(model,null,2))
}
module.exports={tune};
