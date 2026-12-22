'use strict';
const fs=require('node:fs');
const {rng,simulate,dist}=require('./physics');
const {prepare,evaluate,mean,walls}=require('./motion');
const {recordings}=require('./calibrate');
const {progress}=require('./progress');
const {summary}=require('./fit_roll');
const styles=['Balanced','Trajectory','Cue precision','Cushions'];
const ranges={range:[1050,1900,60],exponent:[.8,1.9,.09],transition:[18,43,2.4],diameter:[45.5,49,.55],
 rail:[.6,.99,.05],slide:[.45,1,.08],bounce:[.85,1,.035],follow:[-.065,.11,.025],bias:[-.002,.002,.00065],
 mouth:[24,46,3],msUnit:[22,65,3],grip:[.12,.65,.05],guideWeight:[0,1,.18],markerWeight:[0,1,.18]};
function different(a,b){
 if(!a.length||a.length!==b.length)return false;
 const changes=a.map((x,i)=>x.sunk!==b[i].sunk?40:Math.min(40,dist(x.xy,b[i].xy)));
 return mean(changes)>=2&&changes.filter(d=>d>=2).length>=Math.min(3,a.length);
}
function train(rows,old,seed,preserve){
 const random=rng(seed);
 for(const r of rows)r.motion=prepare(r);
 const bounds={...ranges};
 for(const w of walls)if(rows.filter(r=>r.motion?.events.some(e=>e.wall===w)).length>=3)bounds[w]=[.6,.99,.045];
 function measure(cfg){
  const signature=[],loss=[],paths=[],rails=[],errors=[],ends=[];
  let wrong=0,miss=0;
  for(const r of rows){
   const o=simulate(r.input,r.shot,cfg);
   signature.push({xy:o.cue,sunk:o.sunk.slice().sort().join(',')});
   errors.push(o.scratch?1500:dist(o.cue,r.observed));
   // Table physics predicts pocket entry, not group ownership or turn retention.
   const target=r.motion?.rows[r.target];
   if(target?.known)miss+=Number(o.sunk.includes(r.target)!==(target.pocket!=null));
   if(!r.motion)continue;
   const a=evaluate(r,cfg);
   loss.push(a.loss);wrong+=a.wrong;
   if(a.path!=null)paths.push(a.path);
   if(a.endpoint!=null)ends.push(a.endpoint);
   if(r.motion.events.some(e=>e.wall))rails.push(a.loss);
  }
  const cue=mean(errors),base=mean(loss)??cue,path=mean(paths)??base,penalty=(wrong*110+miss*55)/rows.length;
  const scores=[base+.5*cue,.42*base+path+.25*cue,.25*base+cue,.55*base+.7*(mean(rails)??base)+.33*cue].map(x=>x+penalty);
  return {cfg,signature,scores,metrics:{n:loss.length,endpoint:mean(ends),path:mean(paths),loss:mean(loss),wrong,cue}};
 }
 const champion=measure(old),pool=[champion],selected=[];
 const unique=entry=>[champion,...selected].every(s=>different(s.signature,entry.signature));
 if(fs.existsSync('reconstruction.json')){
  const empirical=measure(JSON.parse(fs.readFileSync('reconstruction.json')).cfg);
  pool.push(empirical);
  if(!preserve&&unique(empirical))selected.push(empirical);
 }
 if(preserve){
  const current=measure(preserve.cfg);
  pool.push(current);
  if(unique(current))selected.push(current);
 }
 for(const file of ['contact-tuned.json','contact-fit.json']){
  if(fs.existsSync(file))pool.push(measure(JSON.parse(fs.readFileSync(file)).cfg));
 }
 function mutate(start,scale){
  const cfg={...start};
  if(cfg.drag){
   cfg.drag={...cfg.drag};
   for(const [key,step] of Object.entries({A:25,B:45,offset:.009,gain:.015,curve:.025})){
    if(random()<.5)cfg.drag[key]=Math.max(.001,cfg.drag[key]+(random()-.5)*scale*step);
   }
  }
  for(const [k,[a,b,step]] of Object.entries(bounds)){
   if(cfg.drag&&['range','exponent','transition','msUnit'].includes(k))continue;
   if(random()<.55)continue;
   const init=cfg[k]??(walls.includes(k)?cfg.rail:k==='msUnit'?39:k==='grip'?.3:0);
   cfg[k]=Math.max(a,Math.min(b,init+step*scale*(random()+random()-1)));
  }
  return cfg;
 }
 // Share simulations across four objectives. Keep the champion in the search
 // as a parent only, never as a validation opponent.
 for(let g=0;g<9;g++){
  const parents=styles.map((_,k)=>pool.slice().sort((x,y)=>x.scores[k]-y.scores[k]).slice(0,4));
  for(const group of parents)for(let j=0;j<5;j++){
   const parent=group[Math.floor(random()*group.length)];
   pool.push(measure(mutate(parent.cfg,1.4-g*.13)));
  }
 }
 for(let k=selected.length;k<styles.length;k++){
  const best=pool.sort((x,y)=>x.scores[k]-y.scores[k]).find(unique);
  if(best)selected.push(best);
 }
 if(!selected.length)throw Error('No distinct predictions found. Retry with additional observations.');
 return {selected,champion};
}
function build(block,preserve=null){
 const ids=new Set(progress().shots.map(x=>x.id));
 const rows=recordings(true).filter(r=>r.key!=='break'&&ids.has(r.id)).slice(-36);
 const state=JSON.parse(fs.readFileSync('roll-fit.json'));
 const {selected,champion}=train(rows,state.cfg,Number(rows.at(-1).id.slice(-9))^block,preserve);
 const now=Date.now();
 const models=selected.map(({cfg,metrics},i)=>({
  name:i===0&&cfg.drag?'Measured drag':styles[i],cfg,created:i===0&&cfg===preserve?.cfg?preserve.created:now+i,
  trainingIDs:rows.map(r=>r.id),motionTraining:{before:champion.metrics,after:metrics},fit:summary(cfg,rows)
 }));
 return {...models[0],baseline:summary(state.cfg,rows),block,models,revision:state.revision};
}
function compare(batch,models,gate){
 const eligible=batch.filter(s=>models.length&&models.every(m=>!m.trainingIDs.includes(s.id)&&s.rivals?.some(x=>x.model===m.created&&Number.isFinite(x.error))));
 const scores=models.map(m=>{
  const paired=eligible.map(s=>{
   const alt=s.rivals.find(x=>x.model===m.created);
   return {...s,pot:s.physicalPot??null,model:m.created,challenger:alt.error,altPot:alt.pot,trialLoss:alt.loss,trialWrong:alt.wrong};
  });
  const result=gate(paired,m);
  const same=paired.every(s=>s.error===s.challenger&&s.pot===s.altPot&&s.loss===s.trialLoss);
  return {...result,created:m.created,name:m.name,promote:result.promote&&!same&&result.tracked>=8};
 });
 const winner=scores.filter(s=>s.promote).sort((a,b)=>a.trialLoss-b.trialLoss||a.candidate-b.candidate)[0];
 return {scores,winner};
}
module.exports={train,build,different,compare};
