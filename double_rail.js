'use strict';
const {history}=require('./cushion'),{simulate,dist}=require('./physics');
const {profile,base}=require('./pocket_clock'),fs=require('fs');
const {mean}=require('./motion');
const windows=[];
for(const r of history)for(const b of r.motion.rows){
 if(b.uncertain)continue;
 const hits=r.motion.events.filter(e=>e.i===b.i&&e.wall).sort((a,b)=>a.t-b.t);
 for(let j=1;j<hits.length;j++){
  const a=hits[j-1],z=hits[j];
  if(a.wall===z.wall||z.t-a.t<60||z.t-a.t>950)continue;
  const before=b.points.filter(p=>p[0]<a.t-12).slice(-4);
  const after=b.points.filter(p=>p[0]>z.t+10).slice(0,4);
  if(before.length<4||after.length<3)continue;
  const [t,x,y]=before.at(-1),[start,u,v]=before[0],end=after.at(-1)[0];
  if(r.motion.events.some(e=>e.j!=null&&(e.i===b.i||e.j===b.i)&&e.t>=start&&e.t<=end))continue;
  const dt=t-start,d=Math.hypot(x-u,y-v),s=d/dt;
  if(d<32||dt>320||end-z.t>360||before.some(([,p,q])=>Math.abs((p-u)*(y-v)-(q-v)*(x-u))>2*d))continue;
  const speed=s-.5*dt*s/(1010+310*s);
  windows.push({id:r.id,x,y,speed,angle:Math.atan2(y-v,x-u),after:after.map(([ms,p,q])=>[ms-t,p,q])});
 }
}
function error(w,spinMemory,spinMs,spinDecel,patch={}){
 const c=profile(base);
 const cfg={...c,...patch,spinMemory,spinMs,spinDecel,tableHz:90,ballMode:'guide',railMode:'swept',bias:0,maxMs:w.after.at(-1)[0]+15,drag:{...c.drag,A:1010,B:310,offset:w.speed,gain:0}};
 const o=simulate([[w.x,w.y,'cue']],{angle:w.angle,pull:260},cfg,true);
 return mean(w.after.map(([ms,x,y])=>{
  const j=o.frames.findIndex(f=>f[0]*32>=ms),a=o.frames[j-1],b=o.frames[j];
  if(j<1)return o.sunk.length?75:Math.min(75,dist(o.cue,[x,y]));
  if(!a[1][0]||!b[1][0])return 75;
  const f=(ms/32-a[0])/(b[0]-a[0]);
  return Math.min(75,dist([x,y],a[1][0].map((v,i)=>v+f*(b[1][0][i]-v))));
 }));
}
module.exports={windows,error};
if(require.main===module){
const models=[{spinMemory:0,spinMs:650}];
for(const spinMemory of [.5,1,1.5,2.5])for(const spinMs of [250,650,1500])models.push({spinMemory,spinMs});
if(process.argv.includes('--linear')){
 models.length=1;
 for(const spinMemory of [1,1.5,2.5])for(const spinDecel of [0,.025,.05,.1,.2,.4])models.push({spinMemory,spinDecel});
}
const scores=models.map(m=>windows.map(w=>error(w,m.spinMemory,m.spinMs,m.spinDecel)));
function choose(except){
 const loss=scores.map(es=>mean(es.filter((_,i)=>windows[i].id!==except)));
 return loss.indexOf(Math.min(...loss));
}
if(new Set(windows.map(w=>w.id)).size<3)throw Error('Insufficient independent double rails');
const fixed=mean(scores[0]),held=mean(windows.map((w,i)=>scores[choose(w.id)][i]));
const result={count:windows.length,ids:[...new Set(windows.map(w=>w.id))],fixed,held,fit:models[choose()],enabled:held<fixed,models,scores};
console.log(result.count,result.ids.length,fixed,held,result.fit);
fs.writeFileSync(process.argv.includes('--linear')?'double-linear.json':'double-rail.json',JSON.stringify(result,null,2));


}
