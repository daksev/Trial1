'use strict';
const fs=require('fs'),assert=require('node:assert/strict');
const {simulate,dist}=require('./physics'),{prepare,evaluate}=require('./motion');
const inputs=require('./overlay-data/inputs.json'),observations=require('./overlay-data/observations.json');
const {geometry,timing}=require('./table-id.json'),{results,archive,ids}=require('./rebound-validation.json');
const verified=require('./review/first-ten/verified.json');
const write=(k,v)=>fs.writeFileSync('overlay-data/'+k+'.json',JSON.stringify(v,null,2));
const rows=inputs.filter(x=>x.benchmark).map(r=>{
 const f=results.find(x=>x.id===r.id),v=verified.find(x=>x.id===r.id);
 assert.deepEqual(f.trainingIDs,verified.filter(x=>x.id!==r.id).map(x=>x.id));
 assert(!archive.includes(r.id)&&!ids.includes(r.id));
 const x={...v,input:r.input,shot:r.shot};
 const a=evaluate({...x,motion:prepare(x)},f.cfg,true);
 for(const k of ['endpoint','path','wrong'])assert.equal(a[k],f[k]);
 const m=observations.find(x=>x.id===r.id);
 const paths=m.tracks[0].map((_,i)=>m.tracks.map(frame=>frame[i]));
 const o=simulate(r.input,r.shot,f.cfg,true);
 assert(o.events.length&&o.steps<30000);
 return {...r,cfg:f.cfg,paths,stats:{path:f.path,endpoint:f.endpoint,wrong:f.wrong},events:o.events.map(e=>({...e,ms:e.t*f.cfg.msUnit}))};
});
assert.equal(rows.length,7);
write('table',{screen:[1264,2780],crop:[190,670,880,1650],clockHz:timing.clock,estimatedHz:timing.pooled,geometry,bounds:rows[0].cfg.bounds,diameter:rows[0].cfg.diameter});
write('models',results.map(({id,trainingIDs,cfg})=>({id,trainingIDs,cfg})));
write('predictions',rows.map(({id,events,stats,input,shot,cfg})=>{
 const o=simulate(input,shot,cfg,true);
 return {id,events,stats,rest:o.balls.map(b=>b[5]<0?b.slice(0,2):null),pockets:o.balls.map(b=>b[5]),samples:o.frames.map(([t,xy])=>[+(t*cfg.msUnit).toFixed(3),xy])};
}));
// Direction measurements use only separate side clips, never the benchmark.
// A straight early segment must be visible before the intended first contact.
const residuals=[];
for(const r of inputs.filter(x=>x.batch.startsWith('side-')&&x.kind!=='break')){
 const m=observations.find(v=>v.id===r.id),q=r.input[r.cue];
 if(!m.firstMotion)continue;
 const dir=r.shot.marker||r.aim,limit=dist(q,dir)-55;
 const pts=[];
 for(const frame of m.tracks.slice(m.firstMotion)){
  const p=frame[r.cue];if(!p||dist(p,q)>limit||dist(p,q)>450)break;
  pts.push([p[0]-q[0],p[1]-q[1]]);
 }
 if(pts.length<4||Math.hypot(...pts.at(-1))<100)continue;
 const a=Math.atan2(pts.reduce((s,p)=>s+p[1],0),pts.reduce((s,p)=>s+p[0],0));
 if(pts.some(([x,y])=>Math.abs(x*Math.sin(a)-y*Math.cos(a))>1.5))continue;
 const b=Math.atan2(dir[1]-q[1],dir[0]-q[0]);
 residuals.push({id:r.id,kind:r.kind,frames:pts.length,errorDeg:Math.atan2(Math.sin(a-b),Math.cos(a-b))*180/Math.PI});
}
write('aim-check',residuals);
const sorted=residuals.map(x=>Math.abs(x.errorDeg)).sort((a,b)=>a-b);
const angle=sorted[Math.ceil(.9*sorted.length)-1];
console.log(sorted.length,angle,sorted.at(-1));
const physics=fs.readFileSync('physics.js','utf8').split('module.exports=')[0];
const html=fs.readFileSync('overlay_view.html','utf8').replace('/*ENGINE*/',()=>physics).replace('/*DATA*/null',()=>JSON.stringify({rows,angle,n:sorted.length}).replaceAll('<','\\u003c'));
fs.writeFileSync('../Pool Prediction Lab.html',html);

