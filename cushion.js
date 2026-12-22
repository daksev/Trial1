'use strict';
// Reconstruct short approaches in the old archive independently of launch,
// cut and subsequent impacts. The seven video clips never enter this fit.
const {simulate,dist,holes,rng}=require('./physics');
const {train,test}=require('./reconstruct');
const history=train.concat(test);
const bounds=[264,996,739,2246];
const [A,B,stop,offset,gain,curve]=require('./roll-law.json');
const prior={...require('./jaws-fit.json').cfg,drag:{A,B,stop,offset,gain,curve},bounds,precise:true,splitRails:true,smoothJaw:true,coupled:4,
 diameter:45.8,bounce:.99,follow:0,markerWeight:1,slide:.61,grip:.24,left:.885,right:.885,top:.885,bottom:.885};
function approaches(){
 const out=[];
 for(const r of history)for(const b of r.tracks.rows){
  if(b.uncertain)continue;
  const p=b.path.map(([t,x,y])=>[x,y,t]);
  for(let i=4;i<p.length;i++){
   const h=holes.findIndex(v=>dist(v,p[i])<94);
   if(h<0||dist(holes[h],p[i-1])<94)continue;
   const a=p[i-4],c=p[i],d=dist(a,c),dt=c[2]-a[2];
   if(d<30||dt>470||dt<60)continue;
   const u=(c[0]-a[0])/d,v=(c[1]-a[1])/d;
   if(p.slice(i-3,i).some(z=>Math.abs((z[1]-a[1])*u-(z[0]-a[0])*v)>2))continue;
   const speed=d/dt,initial=speed-.5*dt*speed/(A+B*speed);
   const target=p.slice(i+1).find(z=>dist(z,holes[h])>115);
   const pot=b.pocket===h&&!target;
   if(!pot&&(!target||target[2]-c[2]>950))continue;
   out.push({h,c,u,v,initial,target,pot});
  }
 }
 return out;
}
function fit(){
 const cases=approaches();
 function cost(params,side){
  let sum=0;
  const cfg={...prior,bias:0,jaws:params,jawGrip:params.grip};
  for(const {h,c,u,v,initial,target,pot} of cases){
   if((h===2||h===3)!==side)continue;
   const o=simulate([[c[0],c[1],'cue']],{angle:Math.atan2(v,u),pull:260},{...cfg,drag:{...prior.drag,offset:initial,gain:0}},true);
   if(pot){sum+=o.balls[0][5]===h?0:45;continue}
   const f=o.frames.find(f=>f[0]*32>=target[2]-c[2])||o.frames.at(-1);
   sum+=f[1][0]?Math.min(65,dist(f[1][0],target)):65;
  }
  return sum;
 }
 const random=rng(113);
 let best,score=Infinity;
 for(let i=0;i<380;i++){
  const p={radius:22+random()*5,depth:7+random()*18,elasticity:.72+random()*.2,grip:random()*.27};
  let val=0;
  for(const side of [true,false]){
   const k=side?'sideGap':'cornerGap';
   let gap,loss=Infinity;
   for(let j=0;j<20;j++){
    p[k]=(side?14:7)+j;
    const c=cost(p,side);
    if(c<loss){loss=c;gap=p[k]}
   }
   p[k]=gap;val+=loss;
  }
  if(val<score){score=val;best=p}
 }
 // Refine subpixel geometry against archive approaches only.
 for(const step of [.5,.25,.125,.0625]){
  for(let pass=0;pass<3;pass++)for(const key of Object.keys(best)){
   const current=best;
   for(const direction of [-1,1]){
    const p={...current,[key]:current[key]+direction*step*(['grip','elasticity'].includes(key)?.05:1)};
    if(p[key]<0||p.elasticity>1)continue;
    const value=cost(p,true)+cost(p,false);
    if(value<score){score=value;best=p}
   }
  }
 }
 // Marginalize over the old tracker's integer centres and approach
 // angle uncertainty. Recalculate the middle pocket only. The visible
 // midpoint of both side openings is y=1493 on this table skin.
 const sideCases=cases.filter(x=>[2,3].includes(x.h));
 const risks=[];
 for(let gap=15;gap<=32;gap+=.125){
  const cfg={...prior,midY:1493,bias:0,jaws:{...best,sideGap:gap},jawGrip:best.grip};
  let risk=0;
  for(const {h,c,u,v,initial,target,pot} of sideCases){
   for(const jitter of [-2,-1,0,1,2]){
    const o=simulate([[c[0]-v*jitter,c[1]+u*jitter,'cue']],{angle:Math.atan2(v,u),pull:260},{...cfg,drag:{...prior.drag,offset:initial,gain:0}},true);
    const f=pot?null:o.frames.find(f=>f[0]*32>=target[2]-c[2])||o.frames.at(-1);
    const error=pot?(o.balls[0][5]===h?0:45):f[1][0]?Math.min(65,dist(f[1][0],target)):65;
    risk+=error*[1,4,6,4,1][jitter+2]/16;
   }
  }
  risks.push({gap,risk});
 }
 const side=risks.sort((a,b)=>a.risk-b.risk)[0];
 best.sideGap=side.gap;
 console.log(cases.length,score,best,side);
 require('fs').writeFileSync('archive-cushion.json',JSON.stringify({ids:history.map(r=>r.id),cases:cases.length,initialScore:score,best,side},null,2));
}
if(require.main===module)fit();
module.exports={prior,history,approaches};
