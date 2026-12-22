'use strict';
// Infer resistance from constant-cadence runs. Never use these estimates
// as inputs to a simulation of the clip they were measured from.
const {dist}=require('./physics');
const median=a=>{const x=a.slice().sort((u,v)=>u-v);return (x[Math.floor(x.length/2)]+x[Math.floor((x.length-1)/2)])/2};
function measure(r){
 const slopes=[],launch=[];
 for(const [i,b] of r.tracks.rows.entries()){
  const p=b.path.map(([t,x,y])=>[x,y,t]);
  const v=p.slice(1).map((a,j)=>dist(a,p[j])*.03);
  for(let j=0;j+6<v.length;j++){
   const a=v.slice(j,j+7),speed=a.reduce((s,x)=>s+x,0)/7;
   if(speed<.04||Math.abs(p[j+7][2]-p[j][2]-700/3)>12||dist(p[j+7],p[j])<.998*speed*700/3)continue;
   const rate=-30*a.reduce((s,x,k)=>s+(k-3)*x,0)/(28*speed);
   const noise=Math.hypot(...a.slice(1).map((x,k)=>x-a[k]+rate*speed/30))/Math.sqrt(6);
   if(noise<.006&&rate>.4&&rate<1.6)slopes.push([speed,1000/rate]);
  }
  if(i!==r.motion.q)continue;
  const start=r.input[i],span=r.shot.marker?dist(r.shot.marker,start):dist(r.input[r.target],start)-46;
  for(let j=0;j<v.length;j++){
   const d=dist(p[j],start),next=dist(p[j+1],start);
   if(next>span-4||d>7&&next<=d)break;
   if(d>7&&next>d&&p[j+1][2]-p[j][2]<44)launch.push([v[j],(d+next)/2]);
  }
 }
 return {slopes,launch,draw:r.shot.draw,x:r.shot.pull/260};
}
function estimate(rows,prior){
 const C=prior.C||0;
 const runs=rows.map(measure),slopes=runs.flatMap(r=>r.slopes).map(([v,tau])=>[v,tau-C*v*v]);
 const bins=[];
 for(let h=0;h<20;h++){
  const group=slopes.filter(([s])=>Math.floor(10*s)===h);
  if(group.length>=3)bins.push([median(group.map(g=>g[0])),median(group.map(g=>g[1]))]);
 }
 if(bins.length<4)return prior;
 const pairs=bins.flatMap(([x,y])=>bins.filter(([a])=>a>x+.25).map(([a,b])=>(b-y)/(a-x)));
 const B=median(pairs),A=median(bins.map(([x,y])=>y-B*x));
 if(!(A>800&&A<1200&&B>100&&B<650))return prior;
 function initial(v,d){
  let z=(Math.sqrt((A+B*v)**2+2*B*d)-A)/B;
  if(C)for(let k=0;k<4;k++){
   const error=(z-v)*(A+B*(z+v)/2+C*(z*z+v*z+v*v)/3)-d;
   z-=error/(A+B*z+C*z*z);
  }
  return z;
 }
 const points=runs.filter(r=>r.launch.length>=3).map(({launch,x,draw})=>[x,median(launch.map(([v,d])=>initial(v,d))),draw]);
 if(points.length<3)return prior;
 const slopesX=points.flatMap(([x,y])=>points.filter(([a])=>a>x+.15).map(([a,b])=>(b-y)/(a-x)));
 const gain=median(slopesX);
 if(!(gain>.6&&gain<1.4))return prior;
 const offset=median(points.map(([x,y])=>y-gain*x));
 const law={...prior,A,B,curve:1,gain,offset};
 const visible=points.filter(p=>p[2]>0);
 if(visible.length>=3){
  const gradients=visible.flatMap(([,v,d])=>visible.filter(p=>p[2]>d+12).map(([,w,e])=>(w-v)/(e-d)));
  const slope=median(gradients);
  if(slope>0&&Number.isFinite(slope)){
   law.drawSlope=slope;
   law.drawOffset=median(visible.map(([,v,d])=>v-d*slope));
  }
 }
 return law;
}
module.exports={estimate};
