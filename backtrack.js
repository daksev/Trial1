'use strict';
// Hindsight fits are diagnostic only. Never export them to the live player.
const fs=require('fs');
const {prepare,evaluate}=require('./motion');
const {rng}=require('./physics');
const {build}=require('./reviewed');
const base=require('./jaws-fit.json').cfg;
function fit(rows,local,seed=base){
 const random=rng(local?885:6654);
 const knobs={bounce:[.84,.99,.025],follow:[-.095,.02,.025],diameter:[44.9,47.5,.4],grip:[.08,.38,.04],
  'jaws.depth':[5,20,3],'jaws.cornerGap':[9,30,4],'jaws.sideGap':[10,30,3],'jaws.elasticity':[.5,.96,.08],
  'drag.gain':[.86,.99,.015],'drag.curve':[.84,1.14,.05],'drag.A':[890,1020,22],'drag.B':[370,560,35],
  left:[.8,1,.04],right:[.8,1,.04],top:[.8,1,.04],bottom:[.8,1,.04]};
 if(local)Object.assign(knobs,{dx:[-2,2,.8],dy:[-2,2,.8],da:[-.003,.003,.0015],power:[-.025,.025,.009]});
 const score=c=>{
  const {dx=0,dy=0,da=0,power=0}=c;
  const samples=rows.map(r=>{
   const shot={...r.shot,pull:r.shot.pull*(1+power),angle:r.shot.angle+da};
   if(shot.marker)shot.marker=[shot.marker[0]+dx,shot.marker[1]+dy];
   const s=evaluate({...r,shot},c);
   return {endpoint:s.endpoint,path:s.path,wrong:s.wrong,shot,loss:s.loss};
  });
  const loss=samples.reduce((n,x)=>n+x.loss,0)/rows.length+Math.hypot(dx,dy)+Math.abs(power)*100+Math.abs(da)*400;
  return {cfg:c,loss,samples};
 };
 let best=score(seed);
 for(let g=0;g<9;g++){
  const scale=1-g*.103;
  const vary=(parent,keys,direction)=>{
   const c=structuredClone(parent);
   for(const name of keys){
    const [a,b,size]=knobs[name],parts=name.split('.'),key=parts.pop(),obj=parts.length?c[parts[0]]:c;
    obj[key]=Math.max(a,Math.min(b,(obj[key]??0)+size*scale*(direction??(random()*2-1))));
   }
   const x=score(c);
   if(x.loss<best.loss)best=x;
  };
  for(const name of Object.keys(knobs)){
   const parent=best.cfg;vary(parent,[name],-1);vary(parent,[name],1);
  }
  for(let n=0;n<28;n++)vary(best.cfg,Object.keys(knobs).filter(()=>random()<.34));
 }
 return best;
}
function train(batch){
 const rows=build(batch).map(r=>({...r,motion:prepare(r)}));
 const file='review/'+batch+'/fits.json';
 const result={ids:rows.map(r=>r.id),shared:rows.length>=3?fit(rows,false):null,individual:{}};
 for(const r of rows){
  const a=fit([r],true),b=result.shared?fit([r],true,result.shared.cfg):a;
  result.individual[r.id]=a.loss<b.loss?a:b;
 }
 fs.writeFileSync(file,JSON.stringify(result,null,2));
 for(let k=0;k<rows.length;k++){
  const id=rows[k].id;
  console.log(id,...[result.shared?.samples[k],result.individual[id].samples[0]].map(x=>x&&[x.endpoint?.toFixed(1),x.path?.toFixed(1),x.wrong]));
 }
}
module.exports={fit};
if(require.main===module)train(process.argv[2]||'first-ten');
