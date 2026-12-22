'use strict';
// A separate near-pocket experiment. Fit on local impacts, never on a seven-shot endpoint.
const fs=require('fs'),{simulate,dist}=require('./physics'),{seed}=require('./crosscheck');
const {geometry:g,timing}=require('./table-id.json');
const read=f=>JSON.parse(fs.readFileSync(f));
const dirs=fs.readdirSync('review').filter(d=>d.startsWith('side-'));
const tests=require('./side-events.json').filter(w=>Math.abs(w.gap)<52);
const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];
function estimateSpeed(w){
 const dir=dirs.find(d=>fs.existsSync('review/'+d+'/'+w.id));
 const r=read('review/'+dir+'/'+w.id+'/analysis.json');
 const p=r.tracks.slice(w.frame-7,w.frame).map(f=>f[w.ball]);
 const h=1000/timing.clock;
 const speeds=[];
 let tick=0;
 for(let j=p.length-1;j>0;j--){
  const s=dist(p[j-1],p[j]),v=median(speeds)||w.speed;
  const n=Math.max(1,Math.round(s/(v*h)));
  const u=s/(n*h);
  speeds.push(u*Math.exp(-(tick+n/2)*h/(1010+310*u)));
  tick+=n;
 }
 return median(speeds);
}
for(const w of tests)w.speed=estimateSpeed(w);
function profile({span,radius,depth,hz,elasticity,grip,push},cfg=seed){
 const xL=g.faces[0].x,xR=g.faces[1].x,midY=(g.faces[0].ends[1]+g.faces[0].ends[2])/2;
 return {...cfg,cornerTips:require('./corner-check.json').enable?g.faces:undefined,midY,sideDepth:depth,sideTick:hz?1000/hz:0,sideNose:{xL,xR,radius,span,elasticity,grip,push}};
}
function replay(w,params){
 const cfg={...profile(params),bias:0,maxMs:820,drag:{...seed.drag,A:1010,B:310,gain:0,offset:w.speed}};
 const o=simulate([[...w.start,'cue']],{angle:Math.atan2(w.u[1],w.u[0]),pull:260},cfg,true);
 const hit=o.events.filter(e=>e.t*32<(w.dt||800));
 const last=hit.at(-1),sunk=o.balls[0][5]>=0;
 if(w.pot)return {loss:sunk?0:60,sunk};
 if(!last||sunk)return {loss:60,sunk};
 const v=last.outgoing.map(x=>x/Math.hypot(...last.outgoing));
 const angle=Math.acos(Math.min(1,Math.max(-1,v[0]*w.v[0]+v[1]*w.v[1])))*180/Math.PI;
 const point=t=>o.frames.find(f=>f[0]*32>=t)?.[1][0]||o.cue;
 const end=dist(point(w.dt),w.end);
 let loss=Math.min(60,100*dist(v,w.v)+end*.25);
 if(w.rattle)loss=.5*loss+.5*w.ms.reduce((sum,t,i)=>sum+Math.min(60,dist(point(t),w.middle[i])),0)/w.ms.length;
 return {loss,sunk,angle,end,hits:hit.length};
}
const base={span:(g.faces[0].ends[2]-g.faces[0].ends[1])/2,radius:seed.diameter/2,depth:seed.diameter,hz:timing.clock,elasticity:.885,grip:.24,push:1};
module.exports={estimateSpeed,tests,profile,replay,base};
if(require.main===module)for(const w of tests)console.log(w.frame,w.speed,replay(w,base));

