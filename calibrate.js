'use strict';
const fs=require('node:fs');
const {simulate,defaults,rng,dist}=require('./physics');
function recordings(refined=false){
 const markers=refined&&fs.existsSync('contact-data.json')?JSON.parse(fs.readFileSync('contact-data.json','utf8')):{};
 if(!fs.existsSync('shots.jsonl'))return [];
 const rows=fs.readFileSync('shots.jsonl','utf8').trim().split(/\r?\n/).map(JSON.parse);
 const out=new Map(rows.filter(r=>r.event==='outcome').map(r=>[r.id,r]));
 const samples=[];
 for(const r of rows.filter(r=>r.event==='attempt')){
  const o=out.get(r.id),end=o?.after?.balls?.filter(b=>b[2]==='cue');
  if(end?.length!==1||o.reward==null||!o.moved||o.usable===false)continue;
  const input=refined&&r.measured||r.before.balls;
  const [x,y]=input.find(b=>b[2]==='cue')||r.before.cue;
  const actual=refined&&o.after.measured?.find(b=>b[2]==='cue')||end[0];
  const target=input.findIndex(b=>dist(b,r.target)<6&&b[2]!=='cue');
  if(target<0)continue;
  const shot={angle:Math.atan2(r.aim[1]-y,r.aim[0]-x),pull:r.pull};
  if(refined)shot.marker=r.marker||markers[r.id];
  if(refined&&Number.isFinite(r.guideAngle)){
   const delta=r.guideAngle-shot.angle;
   shot.guideDelta=Math.atan2(Math.sin(delta),Math.cos(delta));
  }
  const path=[];
  let prev;
  for(const [ms,x,y] of o.trace||[]){
   if(prev && dist([x,y],prev.slice(1))>4*(ms-prev[0])+20)continue;
   if(!prev||dist([x,y],prev.slice(1))>12){path.push([x,y]);prev=[ms,x,y]}
  }
  const usable=path.length>=4&&dist(path[0],[x,y])<45&&dist(path.at(-1),end[0])<35;
  samples.push({rivals:r.forecast?.rivals,tracks:o.tracks,frozen:r.forecast?.frozen,trial:r.forecast?.trial,id:String(r.id),key:r.key,input,shot,target,path:usable?path:[],observed:actual.slice(0,2),reward:o.reward});
 }
 return samples;
}
function compare(s,cfg,trace=false){
 const o=simulate(s.input,s.shot,cfg,trace);
 const error=o.scratch?1500:dist(o.cue,s.observed);
 const pot=o.sunk.includes(s.target);
 return {error,pot,loss:Math.min(error,500)+100*(pot!==!!s.reward),predicted:o.cue,scratch:o.scratch,frames:o.frames};
}
function fit(){
 const rows=recordings(),regular=rows.filter(s=>s.key!=='break');
 if(regular.length<6)throw Error('At least six complete non-break recordings required');
 const n=Math.floor(regular.length*.7),training=regular.slice(0,n),random=rng(439);
 let best=defaults,loss=Infinity,count=0;
 // Use common perturbations to discourage solutions reliant on pixel-perfect detections.
 const variants=training.flatMap(s=>[0,-1,1].map(k=>({...s,shot:{...s.shot,angle:s.shot.angle+k*.0015}})));
 for(let i=0;i<1800;i++){
  const cfg=i===0?defaults:{range:1350+random()*2600,exponent:1+random()*1.6,
   rail:.61+random()*.32,bounce:.87+random()*.12,diameter:45.8+random()*2.2,
   mouth:25+random()*22,follow:-.06+random()*.2};
  const cost=variants.reduce((total,s)=>total+compare(s,cfg).loss,0);
  if(cost<loss){loss=cost;best=cfg}
  count+=variants.length;
 }
 const tests=rows.map(s=>({...s,split:s.key==='break'?'Break':training.includes(s)?'Fit':'Holdout',
   base:compare(s,defaults),sim:compare(s,best,true)}));
 const summary={};
 for(const split of ['Fit','Holdout','Break']){
  const subset=tests.filter(s=>s.split===split);
  if(!subset.length)continue;
  const stats=k=>({meanError:Math.round(subset.reduce((a,b)=>a+b[k].error,0)/subset.length),
    matched:subset.filter(s=>s[k].pot===!!s.reward).length});
  summary[split]={n:subset.length,base:stats('base'),sim:stats('sim')};
 }
 return {cfg:best,summary,tests,count:count+tests.length*2};
}
module.exports={fit,compare,recordings};
if(require.main===module){
 const result=fit();console.log(result.cfg,result.summary);
 fs.writeFileSync('calibration.json',JSON.stringify(result));
}
