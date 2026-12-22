'use strict';
const fs=require('node:fs');
const {recordings}=require('./calibrate');
const {dist}=require('./physics');
function progress(){
 const attempts=new Map(fs.readFileSync('shots.jsonl','utf8').trim().split(/\r?\n/).map(JSON.parse).filter(x=>x.event==='attempt'&&x.forecast&&x.key!=='break').map(x=>[x.id,x]));
 const shots=[];
 for(const r of recordings(true)){
  const a=attempts.get(r.id);if(!a)continue;
  const {revision,xy,scratch}=a.forecast;
  const score=p=>!p?null:p.scratch?1500:dist(p.xy,r.observed);
  const rivals=(a.forecast.rivals||[]).map(v=>({model:v.model,error:score(v),pot:v.sunk.includes(r.target)===!!r.reward}));
  shots.push({id:r.id,revision,rivals,key:r.key,error:scratch?1500:dist(xy,r.observed),xy,observed:r.observed,
    challenger:score(a.forecast.candidate),model:a.forecast.candidate?.model,guide:score(a.forecast.guide),tuned:score(a.forecast.tuned),
    contact:score(a.forecast.contact),hasMarker:!!a.marker,
    pot:a.forecast.sunk? a.forecast.sunk.includes(r.target)===!!r.reward:null,
    altPot:a.forecast.candidate?.sunk?a.forecast.candidate.sunk.includes(r.target)===!!r.reward:null});
 }
 const stats=s=>({n:s.length,mean:s.length?s.reduce((v,r)=>v+r.error,0)/s.length:null,within:s.filter(r=>r.error<10).length});
 const rounds=[];
 for(let i=0;i<shots.length;i+=20){
  const block=shots.slice(i,i+20),s=stats(block);
  rounds.push({...s,passed:s.n===20&&s.mean<10&&block.every(r=>r.revision===block[0].revision)});
 }
 const paired=field=>{
  const valid=shots.filter(s=>s[field]!=null);
  return {original:stats(valid),alternative:stats(valid.map(s=>({error:s[field]})))};
 };
 return {attempts:attempts.size,...stats(shots),rounds,comparison:paired('challenger'),guide:paired('guide'),tuned:paired('tuned'),contact:paired('contact'),shots};
}
module.exports={progress};
if(require.main===module){
 const p=progress();console.log({...p,shots:p.shots.slice(-3)});
}
