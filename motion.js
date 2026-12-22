'use strict';
const {simulate,dist,rails,holes}=require('./physics');
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const clip=(x,l,h)=>Math.max(l,Math.min(x,h));
const walls=['left','right','top','bottom'];
const xy=p=>p.slice(1);
function interpolate(path,t){
 let lo=0,hi=path.length-1;
 if(t<path[0][0]||t>path[hi][0])return null;
 while(hi-lo>1){let m=(lo+hi)>>1;if(path[m][0]<t)lo=m;else hi=m}
 const a=path[lo],b=path[hi];
 if(b[0]-a[0]>170)return null;
 return [1,2].map(k=>a[k]+(b[k]-a[k])*(t-a[0])/(b[0]-a[0]||1));
}
// Estimate release from measured initial travel, independently of model parameters.
function prepare(r){
 if(!r.tracks||r.tracks.rows.length!==r.input.length)return null;
 const q=r.input.findIndex(b=>b[2]==='cue'),p=r.tracks.rows[q].path;
 const k=p.findIndex(v=>dist(xy(v),r.input[q])>7);
 if(k<1)return null;
 const a=p[k],b=p[k+1],v=b?dist(xy(a),xy(b))/(b[0]-a[0]):0;
 let start=clip(a[0]-dist(xy(a),r.input[q])/clip(v,.45,2),p[k-1][0],a[0]);
 // Regulate the launch estimate against jitter in the first two frames.
 const span=r.shot.marker?dist(r.shot.marker,r.input[q]):Infinity;
 const first=[];
 for(const point of p.slice(k,k+7)){
  const d=dist(xy(point),r.input[q]);
  if(d>span-6||point[0]-a[0]>270||first.length&&d<=first.at(-1)[1])break;
  first.push([point[0]-a[0],d]);
 }
 if(first.length>=3){
  const mt=mean(first.map(x=>x[0])),md=mean(first.map(x=>x[1]));
  const slope=mean(first.map(([t,d])=>(t-mt)*(d-md)))/mean(first.map(([t])=>(t-mt)**2));
  if(slope>.3)start=clip(a[0]+mt-md/slope,p[k-1][0],a[0]);
 }
 const events=[],rows=r.tracks.rows.map(({path,end,pocket,uncertain},i)=>{
  const origin=r.input[i];
  // A decorative cue can briefly reappear over a pocket long after a pot.
  // Require a continuous approach and an absent resting detection.
  if(!end&&!uncertain&&pocket==null){
   for(let j=3;j<path.length;j++){
    if(j+1<path.length&&path[j+1][0]-path[j][0]<240)continue;
    const h=holes.findIndex(h=>dist(xy(path[j]),h)<74&&dist(xy(path[j-3]),h)>dist(xy(path[j]),h)+12&&path[j][0]-path[j-3][0]<240);
    if(h>=0){pocket=h;path=path.slice(0,j+1);break}
   }
  }
  const points=path.filter(t=>t[0]>start+1).map(([t,x,y])=>[t-start,x,y]);
  const moved=points.some(t=>dist(xy(t),origin)>7);
  const known=!uncertain&&(!!end||pocket!=null);
  const samples=[];
  if(!uncertain&&moved)for(let j=1;j<points.length-1;j++){
   const [t,x,y]=points[j],a=points[j-1],b=points[j+1];
   const u=t-a[0],w=b[0]-t;
   if(Math.min(u,w)<15||Math.max(u,w)>165)continue;
   const vin=[(x-a[1])/u,(y-a[2])/u],out=[(b[1]-x)/w,(b[2]-y)/w];
   if(Math.max(Math.hypot(...vin),Math.hypot(...out))<.055)continue;
   samples.push({t,x,y,u,w,vin,out});
   for(let h=0;h<4;h++){
    const axis=h>>1,sign=h%2?1:-1;
    if(vin[axis]*sign<.065||out[axis]*sign>-.065||Math.abs([x,y][axis]-rails[h])>26)continue;
    const at=[x,y],dt=(rails[h]-at[axis])/vin[axis];
    at[axis]=rails[h];at[1-axis]+=clip(dt,0,w/2)*vin[1-axis];
    events.push({i,t,at,wall:walls[h],ratio:Math.abs(out[axis]/vin[axis])});
   }
  }
  return {i,known,moved,points,end,pocket,samples,uncertain};
 });
 // A velocity discontinuity near another ball is evidence of contact.
 for(const row of rows)for(const {t,x,y,vin,out,w} of row.samples){
  if(dist(vin,out)<.14)continue;
  for(const other of rows){
   if(other.i===row.i||other.uncertain||!other.points.length)continue;
   const z=interpolate(other.points,t);
   if(!z||dist(z,[x,y])>115)continue;
   const earlier=interpolate(other.points,t-34);
   if(!earlier)continue;
   const velocity=z.map((a,h)=>(a-earlier[h])/34);
   const dx=z[0]-x,dy=z[1]-y,vx=vin[0]-velocity[0],vy=vin[1]-velocity[1];
   const vv=vx*vx+vy*vy,dot=dx*vx+dy*vy;
   const disc=dot*dot-vv*(dx*dx+dy*dy-47*47);
   if(dot<=0||disc<0||vv<.01)continue;
   const dt=(dot-Math.sqrt(disc))/vv;
   if(dt< -6||dt>w+8)continue;
   const after=interpolate(other.points,t+w);
   if(!after||dist(after,z.map((v,h)=>v+w*velocity[h]))<3)continue;
   if(events.some(e=>e.j!=null&&[e.i,e.j].includes(row.i)&&[e.i,e.j].includes(other.i)&&Math.abs(t-e.t)<135))continue;
   events.push({i:row.i,j:other.i,t:t+dt,at:[x+dt*vin[0],y+dt*vin[1]],other:z.map((v,h)=>v+dt*velocity[h])});
  }
 }
 return {rows,events,q,start};
}
function evaluate(r,cfg,details=false){
 const m=r.motion,o=simulate(r.input,r.shot,cfg,true),scale=cfg.msUnit??39;
 let cursor=0;
 function at(i,ms){
  const t=ms/scale,f=o.frames;
  while(cursor&&f[cursor][0]>t)cursor--;
  while(cursor+1<f.length&&f[cursor+1][0]<=t)cursor++;
  const a=f[cursor],b=f[cursor+1]||a,x=a[1][i],y=b[1][i];
  if(!x||!y)return x;
  const u=(t-a[0])/(b[0]-a[0]||1);
  return [x[0]+u*(y[0]-x[0]),x[1]+u*(y[1]-x[1])];
 }
 const endpoints=[],paths=[],velocity=[],drag=[],impacts=[],balls=[];
 let wrong=0,known=0;
 for(const {i,known:ok,moved,end,pocket,samples,uncertain} of m.rows){
  const pred=o.balls[i],sunk=pred[5]>=0;
  let error=null;
  if(ok){
   known++;
   if(sunk!==(pocket!=null)||sunk&&pred[5]!==pocket){wrong++;error=1500}
   else if(end)error=dist(end,pred);
   if(error!=null&&(moved||error>7))endpoints.push(error);
  }
  const path=[];
  if(!uncertain)for(const {t,x,y,u,w,vin,out} of samples){
   const a=at(i,t-u),b=at(i,t),c=at(i,t+w);
   path.push(b?dist([x,y],b):1500);
   if(a&&b&&c){
    const pv=[(b[0]-a[0])/u,(b[1]-a[1])/u],nv=[(c[0]-b[0])/w,(c[1]-b[1])/w];
    velocity.push(dist(vin,pv));
    drag.push(Math.abs(Math.hypot(...vin)-Math.hypot(...out)-Math.hypot(...pv)+Math.hypot(...nv))*2/(u+w));
   }
  }
  if(path.length)paths.push(mean(path));
  if(details)balls.push({i,ok,moved,end,pocket,predicted:sunk?null:pred.slice(0,2),predictedPocket:pred[5],error,path:mean(path),samples:path.length});
 }
 for(const e of m.events){
  const candidates=o.events.filter(v=>e.wall?v.wall===e.wall&&e.i===v.i:v.j!=null&&[v.i,v.j].includes(e.i)&&[v.i,v.j].includes(e.j));
  const nearest=candidates.sort((a,b)=>Math.abs(a.t*scale-e.t)-Math.abs(b.t*scale-e.t))[0];
  const delta=nearest?dist(e.at,nearest.i===e.i?nearest.at:nearest.other):null;
  impacts.push({...e,delta,ms:nearest?nearest.t*scale-e.t:null});
 }
 const endpoint=mean(endpoints),path=mean(paths),speed=mean(velocity),decel=mean(drag);
 const contact=mean(impacts.map(e=>e.delta==null?120:Math.min(120,e.delta+Math.abs(e.ms)*.18)));
 const loss=(endpoint||0)+.38*(path||0)+60*(speed||0)+3000*(decel||0)+.2*(contact||0)+wrong*80;
 return {known,total:m.rows.length,wrong,endpoint,path,speed,decel,loss,balls,impacts,eligible:known===m.rows.length&&endpoint!=null&&path!=null&&m.rows.every(b=>!b.moved||b.samples.length>=2)};
}
module.exports={prepare,evaluate,mean,walls};
