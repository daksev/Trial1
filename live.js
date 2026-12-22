'use strict';
const fs=require('node:fs');
const {defaults,simulate,dist,rng}=require('./physics');
const {recordings,compare}=require('./calibrate');
const {options,inspect}=require('./arena');
const file='live-physics.json';
const read=()=>fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;
function replay(rows,state){
 const summary={},tests=[];
 for(const r of rows.slice(-40)){
  const index=rows.indexOf(r);
  const split=index<state.trained?'Earlier':'Fresh';
  const base=compare(r,defaults),sim=compare(r,state.active,true);
  tests.push({...r,base,sim,split});
  const a=summary[split]??={n:0,base:{meanError:0},sim:{meanError:0,matched:0}};
  a.n++;a.base.meanError+=base.error;a.sim.meanError+=sim.error;a.sim.matched+=+(sim.pot===!!r.reward);
 }
 for(const a of Object.values(summary))for(const k of ['base','sim'])a[k].meanError=Math.round(a[k].meanError/a.n);
 const cal={tests,summary,live:state};
 const stats=JSON.parse(fs.readFileSync('sim-run.json','utf8'));
 const tmp='../Pool Physics.html.tmp';
 fs.writeFileSync(tmp,fs.readFileSync('viewer.html','utf8').replace('/*DATA*/null',()=>JSON.stringify({cal,stats})));
 fs.renameSync(tmp,'../Pool Physics.html');
}
const bounds={range:[1300,3600],exponent:[1,2.4],rail:[.62,.92],bounce:[.88,.995],diameter:[45.8,48],mouth:[24,46],follow:[-.05,.14],slide:[.48,1]};
function score(cfg,rows){
 let err=0,loss=0,hits=0;
 for(const r of rows){
  const trace=r.path?.length>0;
  const v=compare(r,cfg,trace);
  err+=v.error;loss+=v.loss;hits+=Number(v.pot===!!r.reward);
  if(trace){
   const cue=r.input.findIndex(b=>b[2]==='cue');
   let total=0;
   for(const [x,y] of r.path){
    let best=250*250;
    for(const frame of v.frames){
     const p=frame[1][cue];
     if(p)best=Math.min(best,(x-p[0])**2+(y-p[1])**2);
    }
    total+=Math.sqrt(best);
   }
   loss+=.6*total/r.path.length;
  }
 }
 return {error:err/rows.length,loss:loss/rows.length,hits};
}
function fit(active,rows){
 const random=rng(439+rows.length);
 const subset=rows.slice(-32);
 const variants=subset.flatMap(r=>[0,.0016,-.0016].map(bias=>({...r,shot:{...r.shot,angle:r.shot.angle+bias}})));
 let best=active,value=score(active,variants).loss;
 for(let i=0;i<240;i++){
  const cfg={};
  for(const [k,[a,b]] of Object.entries(bounds)){
   const v=i<100?a+random()*(b-a):(best[k]??1)+(random()-.5)*(b-a)*.16;
   cfg[k]=Math.max(a,Math.min(b,v));
  }
  const l=score(cfg,variants).loss;
  if(l<value){value=l;best=cfg}
 }
 return best;
}
function update(){
 const rows=recordings().filter(x=>x.key!=='break');
 let state=read();
 if(!state){
  if(rows.length<6)return {version:0,usable:rows.length,validation:0,rounds:0};
  const n=Math.min(9,rows.length);
  state={version:0,active:defaults,candidate:fit(defaults,rows.slice(0,n)),trained:n,history:[]};
 }
 if(rows.length<state.trained)throw Error('Shot history shortened. Restore the original log.');
 for(;;){
  const held=rows.slice(state.trained,state.trained+6);
  state.seen=rows.length;
  state.validation=held.length?{n:held.length,active:score(state.active,held),candidate:score(state.candidate,held)}:{n:0};
  if(held.length<6)break;
  const {active:a,candidate:b}=state.validation;
  const promote=b.error<a.error*.97&&b.loss<a.loss&&b.hits>=a.hits;
  state.history.push({...state.validation,from:state.trained,ids:held.map(r=>r.id),promote,cfg:state.candidate});
  if(promote){state.version++;state.active=state.candidate}
  state.trained+=6;
  state.candidate=fit(state.active,rows.slice(0,state.trained));
 }
 state.updated=new Date();
 const tmp=file+'.'+process.pid+'.tmp';
 fs.writeFileSync(tmp,JSON.stringify(state,null,2));fs.renameSync(tmp,file);
 try{replay(rows,state)}catch(e){console.error('Replay unavailable',e.message)}
 return {version:state.version,usable:rows.length,validation:state.validation.n,rounds:state.history.length};
}
function kickAim(q,p,cfg){
 const axis=[266,996].includes(p.aim[0])?0:1,along=1-axis;
 const aim=p.aim.slice(),rail=aim[axis];
 const a=Math.abs(q[axis]-rail),b=Math.abs(p.target[axis]-rail);
 if(a<5||b<5)return null;
 aim[along]=Math.round(q[along]+(p.target[along]-q[along])*a/(a+b*(cfg.slide??1)/cfg.rail));
 if([[226,696],[1035,696],[213,1492],[1050,1492],[226,2283],[1035,2283]].some(h=>dist(h,aim)<90))return null;
 return aim;
}
function position(o,kind){
 const remaining=o.balls.filter(b=>b[5]<0);
 const cue=remaining.find(b=>b[2]==='cue');
 if(!cue)return 0;
 // The geometry planner expects the cue first. Camera ordering varies.
 const table=[cue,...remaining.filter(b=>b!==cue)];
 if(!table.some(b=>b[2]===kind)&&kind!=='open')kind='black';
 const next=options(table,kind)[0];
 if(!next||next.cost>=6)return 0;
 const clearance=Math.min(cue[0]-266,996-cue[0],cue[1]-739,2245-cue[1]);
 return Math.exp(-.6*next.cost)*(clearance<40?.5:1);
}
function select({board,plans},legacy=false){
 const state=read(),cfg=state?.active||defaults;
 const roll=!legacy&&fs.existsSync('roll-fit.json')?JSON.parse(fs.readFileSync('roll-fit.json')):null;
 const input=board.balls;
 let random=rng(207);
 let top=-Infinity,choice=null;
 for(const p of plans){
  if(!legacy)random=rng(207);
  const breaking=p.key==='break';
  const target=input.findIndex(b=>b[2]!=='cue'&&dist(b,p.target)<(breaking?22:6));
  if(target===-1&&p.key!=='break')continue;
  const aim=p.key==='kick'?kickAim(board.cue,p,cfg):p.aim;
  if(!aim)continue;
  // Avoid burying the cue in the guide ring when the two balls touch.
  if(dist(board.cue,aim)<48||(!breaking&&p.key!=='kick'&&dist(board.cue,p.target)<91))continue;
  const angle=Math.atan2(aim[1]-board.cue[1],aim[0]-board.cue[0]);
  let hits=0,pots=0,scratches=0,early=0,nominal,fouls=0,leave=0;
  const n=legacy?15:36;
  for(let i=0;i<n;i++){
   const noise=()=>i?(random()+random()-1):0;
   const base=roll&&!breaking&&i%2===1?roll.cfg:!legacy&&i%4===2?(state?.history?.filter(h=>h.promote).at(-2)?.cfg||defaults):cfg;
   const model={...base,diameter:base.diameter+.55*noise(),mouth:base.mouth+3*noise(),rail:base.rail+.028*noise(),range:base.range*(1+.07*noise())};
   const o=simulate(input,{angle:angle+(legacy?.006:.010)*noise(),pull:p.pull*(1+.03*noise())},model);
   if(!i)nominal=o.cue.map(Math.round);
   hits+=Number(o.first>=0&&(breaking||o.first===target));
   pots+=Number(breaking?o.sunk.some(j=>['stripe','solid'].includes(input[j][2])):o.sunk.includes(target));
   scratches+=Number(o.scratch);
   early+=Number(board.kind!=='black'&&p.key!=='break'&&o.sunk.some(j=>input[j][2]==='black'));
   if(!legacy&&!breaking){
    const r=inspect(o,board.kind);
    if(r.foul)fouls++;
    else if(r.continueTurn&&!r.black){
     leave+=position(o,board.kind==='open'?input[r.made[0]][2]:board.kind);
    }else if(!r.black&&board.kind!=='open'){
     leave-=.55*position(o,board.kind==='solid'?'stripe':'solid');
    }
   }
  }
  const value=p.prior+(hits+2.4*pots-(legacy?3:6)*scratches-4*early-2*fouls+1.15*leave)/n;
  if(value>top){
   top=value;choice={...p,aim,physics:{version:state?.version||0,rolling:roll?.revision,nominal,hits,pots,scratches,fouls,position:+(leave/n).toFixed(3),trials:n}};
  }
 }
 return choice;
}
module.exports={select,update,score,fit,kickAim};
if(require.main===module){
 if(process.argv.includes('--update')){
  const result=update();
  try{result.pc=require('./adaptive').refresh()}catch(e){result.pcError=e.message}
  console.log(JSON.stringify(result));
 }else console.log(JSON.stringify(select(JSON.parse(fs.readFileSync(0,'utf8')))));
}

