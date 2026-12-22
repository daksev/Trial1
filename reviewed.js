'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {prepare,evaluate}=require('./motion');
const {dist,holes}=require('./physics');
const read=f=>JSON.parse(fs.readFileSync(f));
function digest(dir){
 const h=crypto.createHash('sha256');
 for(const name of ['table.mkv','frames.csv','attempt.json','clip.json','analysis.json']){
  const b=fs.readFileSync(path.join(dir,name));
  h.update(name+':'+b.length+':');h.update(b);
 }
 return h.digest('hex');
}
function verify(dir,approval){
 const d=read(path.join(dir,'analysis.json'));
 const meta=read(path.join(dir,'clip.json'));
 const a=read(path.join(dir,'attempt.json'));
 if(!approval||!approval.note||!approval.sha256||approval.sha256!==digest(dir))return null;
 if(meta.exit!==0||meta.dropped||meta.interrupted||meta.error||meta.frames!==d.times.length||d.tracks.length!==meta.frames)return null;
 if(d.flags.some(x=>x!=='check pocket identity')||a.key==='break'||!d.start||d.id!==a.id||d.id!==path.basename(dir))return null;
 const input=d.initial.map(b=>b.slice(0,4)),q=d.q;
 const target=input.findIndex(b=>dist(a.target,b)<7);
 if(target<0||input[q]?.[2]!=='cue')return null;
 const angle=Math.atan2(a.aim[1]-input[q][1],a.aim[0]-input[q][0]);
 const delta=(a.guideAngle??angle)-angle;
 const shot={angle,pull:a.pull,marker:a.marker,guideDelta:Math.atan2(Math.sin(delta),Math.cos(delta))};
 const rows=[];
 for(let i=0;i<input.length;i++){
  const pts=d.tracks.flatMap((f,k)=>f[i]?[[d.times[k],...f[i]]]:[]);
  if(pts.length<5||pts.some((v,j)=>v[0]!==d.times[j]))return null;
  let pocket=null,end=d.tracks.at(-1)[i];
  if(!end){
   pocket=approval.pockets?.[i];
   if(!d.potted.includes(i)||!Number.isInteger(pocket)||!holes[pocket]||dist(pts.at(-1).slice(1),holes[pocket])>95)return null;
  }
  rows.push({path:pts,end,pocket,uncertain:false});
 }
 const r={id:a.id,key:a.key,input,shot,target,observed:rows[q].end,tracks:{rows,frames:meta.frames},targetPotted:rows[target].pocket!=null};
 const motion=prepare(r);
 if(!motion||!r.observed)return null;
 return r;
}
function build(batch){
 if(!/^[a-zA-Z0-9-]+$/.test(batch))throw Error('Invalid folder');
 const base=path.join('review',batch);
 const approvals=fs.existsSync(path.join(base,'approvals.json'))?read(path.join(base,'approvals.json')):{};
 const accepted=[],stats=[];
 for(const id of fs.readdirSync(base).filter(x=>/^\d+$/.test(x)).sort()){
  const dir=path.join(base,id);
  if(!fs.existsSync(path.join(dir,'analysis.json')))continue;
  const r=verify(dir,approvals[id]);
  if(!r)continue;
  accepted.push(r);
  const x={...r,motion:prepare(r)};
  const score=cfg=>{const s=evaluate(x,cfg);return {endpoint:s.endpoint,path:s.path,wrong:s.wrong}};
  stats.push({id,flat:score(require('./offline-scores.json').models[3].cfg),jaws:score(require('./jaws-fit.json').cfg)});
 }
 fs.writeFileSync(path.join(base,'verified.json'),JSON.stringify(accepted));
 fs.writeFileSync(path.join(base,'validation.json'),JSON.stringify(stats,null,2));
 console.log('Verified',accepted.length,'shots. No live model or phone history changed.');
 return accepted;
}
if(require.main===module)build(process.argv[2]||'first-ten');
module.exports={build,digest,verify};
