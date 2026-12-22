'use strict';
const fs=require('node:fs');
const {recordings}=require('./calibrate');
const {dist}=require('./physics');
const {prepare}=require('./motion');
const records=fs.readFileSync('shots.jsonl','utf8').trim().split(/\r?\n/).map(JSON.parse);
const outcomes=new Map(records.filter(a=>a.event==='outcome').map(a=>[a.id,a]));
const stats={knownTargets:0,tracked:0,complete:0,balls:0,unresolved:0,uncertain:0,fast:0,disagree:0,cuePairs:0,cueMismatch:0,unstable:0};
const csv=['shot_id,shot,balls,unresolved,uncertain,fast_segments,unstable_endings,cue_samples,cue_disagreements,pot_proxy_disagreement,complete'];
const errors=[],jitter=[];
for(const r of recordings(true)){
 if(r.key==='break'||!r.tracks)continue;
 if(stats.tracked>=224)break;
 const motion=prepare(r);
 if(!motion)continue;
 stats.tracked++;
 const obs=outcomes.get(r.id);
 const cue=new Map(obs.trace.slice(1).map(([time,x,y])=>[time,[x,y]]));
 const balls=motion.rows;
 const missing=balls.filter(b=>!b.known).length,uncertain=balls.filter(b=>b.uncertain).length;
 stats.balls+=balls.length;stats.unresolved+=missing;stats.uncertain+=uncertain;
 let fast=0,bad=0,pairs=0,unstable=0;
 for(const {i,path,end} of r.tracks.rows.map((v,i)=>({...v,i}))){
  for(let n=1;n<path.length;n++){
   const [t,x,y]=path[n],dt=t-path[n-1][0];
   if(dt>=15&&dist([x,y],path[n-1].slice(1))>2.7*dt+8)fast++;
   if(i===motion.q&&cue.has(t)){
    const err=dist([x,y],cue.get(t));errors.push(err);pairs++;bad+=Number(err>8);
   }
  }
  if(end&&path.length>5){
   const delta=dist(path.at(-4).slice(1),end);
   jitter.push(delta);if(delta>6)unstable++;
  }
 }
 const target=balls[r.target];
 stats.knownTargets+=Number(!!target?.known);
 const mismatch=target?.known&&((target.pocket!=null)!==!!r.reward);
 const complete=balls.every(b=>b.known&&(!b.moved||b.samples.length>=2))&&balls.some(b=>b.samples.length);
 stats.complete+=+complete;stats.disagree+=+mismatch;stats.fast+=fast;stats.cuePairs+=pairs;stats.cueMismatch+=bad;stats.unstable+=unstable;
 csv.push(['s'+r.id,r.key,balls.length,missing,uncertain,fast,unstable,pairs,bad,+mismatch,+complete].join(','));
}
const quant=(a,p)=>a.sort((x,y)=>x-y)[Math.floor(p*a.length)];
Object.assign(stats,{cueMedian:quant(errors,.5),cueP95:quant(errors,.95),finalMedian:quant(jitter,.5),finalP95:quant(jitter,.95),endingPairs:jitter.length});
fs.writeFileSync('../Pool tracking audit.csv',csv.join('\n')+'\n');
fs.writeFileSync('audit.json',JSON.stringify(stats,null,2));
console.log(stats);
