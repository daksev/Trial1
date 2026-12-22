'use strict';
const {prepare,evaluate,mean,walls}=require('./motion');
const {recordings}=require('./calibrate');
const knobs={range:35,exponent:.04,transition:1,diameter:.3,bounce:.02,follow:.015,rail:.025,slide:.025,grip:.025,mouth:3,msUnit:2,bias:.001,guideWeight:.1,markerWeight:.15,left:.025,right:.025,top:.025,bottom:.025};
function diagnose(r,base){
 let best=base.loss,change=null;
 for(const [key,step] of Object.entries(knobs)){
  const value=r.frozen[key]??(walls.includes(key)?r.frozen.rail:key==='msUnit'?39:0);
  for(const d of [-step,step]){
   if(key.endsWith('Weight')&&(value+d<0||value+d>1))continue;
   const loss=evaluate(r,{...r.frozen,[key]:value+d}).loss;
   if(loss<best){best=loss;change={key,delta:d,gain:base.loss-loss}}
  }
 }
 return change;
}
function block(shots){
 const revision=shots.at(-1)?.revision;
 const valid=shots.filter(x=>x.eligible&&x.revision===revision);
 const batch=valid.slice(-20);
 const endpoint=mean(batch.map(x=>x.endpoint)),path=mean(batch.map(x=>x.path));
 return {revision,attempted:shots.length,n:batch.length,endpoint,path,passed:batch.length===20&&endpoint<10&&path<10&&batch.every(x=>x.revision===batch[0].revision&&x.wrong===0)};
}
function report(p,previous){
 const saved=new Map((previous?.rows||[]).map(x=>[x.id,x]));
 const shots=new Map(p.shots.map(s=>[s.id,s]));
 const rows=[];
 for(const r of recordings(true)){
  const shot=shots.get(r.id);
  if(!shot||!r.frozen||!r.tracks)continue;
  if(previous?.version===4&&saved.has(r.id)){rows.push(saved.get(r.id));continue}
  r.motion=prepare(r);
  if(!r.motion){rows.push({id:r.id,revision:shot.revision,total:r.input.length,known:0,eligible:false,impacts:[],balls:[]});continue}
  const a=evaluate(r,r.frozen,true),b=r.trial?evaluate(r,r.trial):null;
  const target=r.motion.rows[r.target];
  const targetPot=target?.known?target.pocket!=null:null;
  const rivals=(r.rivals||[]).map(v=>{
   const alt=evaluate(r,v.cfg);
   return {model:v.model,loss:alt.loss,wrong:alt.wrong,pot:targetPot==null?null:v.sunk.includes(r.target)===targetPot};
  });
  rows.push({id:r.id,revision:shot.revision,rivals,physicalPot:targetPot==null?null:(a.balls[r.target].predictedPocket>=0)===targetPot,...a,trialLoss:b?.loss,trialWrong:b?.wrong,change:diagnose(r,a)});
 }
 for(const s of p.shots){
  const r=rows.find(x=>x.id===s.id);
  if(r?.rivals?.length)s.physicalPot=r.physicalPot;
  if(r)for(const alt of s.rivals||[]){
   const score=r.rivals?.find(x=>x.model===alt.model);
   if(score)Object.assign(alt,score);
  }
  if(r)Object.assign(s,{loss:r.loss,trialLoss:r.trialLoss,wrong:r.wrong,trialWrong:r.trialWrong});
 }
 const result=block(rows);
 const success=previous?.success|| (result.passed?{...result,ids:rows.filter(r=>r.eligible).slice(-20).map(r=>r.id)}:null);
 return {version:4,...result,passed:!!success,success,rows};
}
module.exports={block,report};
