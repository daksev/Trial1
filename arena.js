'use strict';
const {simulate,holes,dist,defaults,rng}=require('./physics');
function rack(random){
 const colors=Array.from({length:14},(_,i)=>i%2?'solid':'stripe');
 for(let i=13;i>0;i--){let j=Math.floor(random()*(i+1));[colors[i],colors[j]]=[colors[j],colors[i]]}
 colors.splice(4,0,'black');
 const balls=[[630,1905,'cue']];
 for(let i=0;i<5;i++)for(let j=0;j<=i;j++)balls.push([631+(j-i/2)*47.4,1103-i*41.1,colors.shift()]);
 return balls;
}
const allowed=(kind,b)=>kind==='open'?b[2]!=='black'&&b[2]!=='cue':b[2]===kind;
function clear(a,b,balls,skip){
 const x=b[0]-a[0],y=b[1]-a[1],l=x*x+y*y||1;
 for(let i=1;i<balls.length;i++){
  if(i===skip)continue;
  const u=balls[i][0]-a[0],v=balls[i][1]-a[1],t=Math.min(1,Math.max(0,(x*u+y*v)/l));
  if((u-t*x)**2+(v-t*y)**2<46.5**2)return false;
 }
 return true;
}
function options(balls,kind){
 const q=balls[0],plans=[];
 for(let i=1;i<balls.length;i++){
  const b=balls[i];if(!allowed(kind,b))continue;
  const contact=Math.atan2(b[1]-q[1],b[0]-q[0]);
  plans.push({angle:contact,pull:185,key:'contact',cost:(clear(q,b,balls,i)?6:9)+dist(q,b)/2000});
  for(let k=0;k<6;k++){
   const p=holes[k],d=dist(b,p),x=(p[0]-b[0])/d,y=(p[1]-b[1])/d;
   const g=[b[0]-47*x,b[1]-47*y];
   if(g[0]<265||g[0]>997||g[1]<738||g[1]>2246)continue;
   const h=dist(q,g),cos=((g[0]-q[0])*x+(g[1]-q[1])*y)/h;
   if(h<3||cos<.34||!clear(q,g,balls,i)||!clear(b,p,balls,i))continue;
   if((k===2||k===3)&&Math.abs(x)<.55)continue;
   const angle=Math.atan2(g[1]-q[1],g[0]-q[0]);
   const key=(cos<.82?'cut':'straight')+(d+h>850?'-long':'-short');
   plans.push({angle,key,cost:h/1050+d/760+2.7*(1-cos),pull:Math.min(490,138+.125*(h+d/cos))});
  }
 }
 return plans.sort((a,b)=>a.cost-b.cost);
}
function inspect(o,kind){
 const made=o.sunk.filter(i=>allowed(kind,o.balls[i]));
 const black=o.sunk.some(i=>o.balls[i][2]==='black');
 const foul=o.scratch||o.first<0||!allowed(kind,o.balls[o.first])||(!o.sunk.length&&!o.railAfter);
 const continueTurn=!foul&&made.length>0;
 return {made,black,foul,continueTurn};
}
function vary(cfg,rand){
 const r=()=>rand()*2-1;
 return {...cfg,range:cfg.range*(1+.09*r()),rail:cfg.rail+.035*r(),mouth:cfg.mouth+3*r(),
  diameter:cfg.diameter+.55*r(),follow:cfg.follow+.04*r()};
}
function run(id,count,cfg,policy,training,control=false,calibrated=false){
 const rand=rng(18253+id*71537),stats={},summary={games:0,turns:0,sims:0,pots:0,fouls:0,scratches:0,wins:0,losses:0,draws:0};
 function trial(balls,shot,env){
  summary.sims++;
  return simulate(balls,{...shot,angle:shot.angle+(rand()+rand()-1)*.007,pull:shot.pull*(.98+.04*rand())},env);
 }
 function pick(balls,kind,advanced,usePrior){
  const choices=options(balls,kind);
  if(!choices.length)throw Error('Missing target');
  if(!advanced)return choices[0];
  const plans=choices.filter(p=>p.cost<6).slice(0,4);
  if(!plans.length){
   plans.push(...choices.slice(0,2));
   if(choices[0].cost>=9)for(let k=0;k<4;k++)plans.push({angle:rand()*Math.PI*2,pull:260,cost:9,key:'kick'});
  }
  let best=-Infinity,selected;
  for(const plan of plans)for(const offset of [-45,0,45]){
   const key=plan.key+'/'+offset;
   const shot={...plan,pull:plan.pull+offset};
   let total=0;
   const samples=training?3:5;
   for(let j=0;j<samples;j++){
    const o=trial(balls,shot,vary(j%2&&!calibrated?defaults:cfg,rand)),r=inspect(o,kind);
    let value=r.black?(r.continueTurn?3:-4):r.foul?-1.5:r.continueTurn?1:0;
    if(r.continueTurn&&!r.black){
     const next=o.balls.filter(b=>b[5]<0);
     const group=kind==='open'?o.balls[r.made[0]][2]:kind;
     const nextKind=next.some(b=>b[2]===group)?group:'black';
     const future=options(next,nextKind)[0];
     if(future)value+=.45*Math.exp(-future.cost);
    }
    total+=value;
   }
   const row=stats[key]??={n:0,sum:0};row.n+=samples;row.sum+=total;
   const prev=(usePrior&&policy[key])||{n:0,sum:0};
   const score=total/samples+.18*prev.sum/(prev.n+25)-.018*plan.cost;
   if(score>best){best=score;selected=shot}
  }
  return selected;
 }
 for(let g=0;g<count;g++){
  let b=rack(rand),side=g%2,groups=['open','open'],winner=-1;
  const env=vary(calibrated||rand()<.5?cfg:defaults,rand);
  for(let turn=0;turn<70;turn++){
   let kind=groups[side];
   if(kind!=='open'&&!b.some(x=>x[2]===kind))kind='black';
   const shot=turn===0?{angle:-Math.PI/2,pull:520}:pick(b,kind,training||side===0||control,training||side===0);
   const o=trial(b,shot,env),r=inspect(o,kind);
   summary.turns++;summary.pots+=r.made.length;summary.fouls+=+r.foul;summary.scratches+=+o.scratch;
   if(r.black){winner=r.continueTurn?side:1-side;break}
   if(kind==='open'&&r.continueTurn){
    groups[side]=b[r.made[0]][2];groups[1-side]=groups[side]==='solid'?'stripe':'solid';
   }
   b=o.balls.filter(x=>x[2]!=='cue'&&x[5]<0).map(x=>x.slice(0,3));
   let q=o.cue;
   if(r.foul){
    do{q=[310+rand()*640,800+rand()*1380]}while(b.some(x=>dist(x,q)<49));
   }
   b.unshift([...q,'cue']);
   if(!r.continueTurn)side=1-side;
  }
  summary.games++;summary[winner<0?'draws':winner===0?'wins':'losses']++;
 }
 return {summary,stats};
}
module.exports={run,options,inspect,rack};
if(require.main===module){
 const {workerData,parentPort}=require('node:worker_threads');
 parentPort.postMessage(run(...workerData));
}
