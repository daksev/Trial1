'use strict';
const fs=require('node:fs');
const {progress}=require('./progress');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const write=(f,v)=>{const tmp=f+'.'+process.pid+'.tmp';fs.writeFileSync(tmp,JSON.stringify(v,null,2));fs.renameSync(tmp,f)};
function gate(block,model){
 const matched=block.filter(r=>r.model===model.created&&r.challenger!=null&&!model.trainingIDs.includes(r.id));
 const mean=k=>matched.reduce((a,r)=>a+r[k],0)/(matched.length||1);
 const labeled=matched.filter(r=>r.pot!=null&&r.altPot!=null);
 const active=mean('error'),candidate=mean('challenger');
 const potGain=labeled.reduce((s,r)=>s+Number(r.altPot)-Number(r.pot),0);
 const pairs=matched.filter(r=>Number.isFinite(r.loss)&&Number.isFinite(r.trialLoss));
 const sum=k=>pairs.reduce((s,r)=>s+r[k],0);
 const better=pairs.length?pairs.length>=8&&sum('trialLoss')<.97*sum('loss')&&sum('trialWrong')<=sum('wrong')&&candidate<=active*1.05:candidate<.97*active;
 return {n:matched.length,active,candidate,potGain,tracked:pairs.length,loss:sum('loss'),trialLoss:sum('trialLoss'),promote:matched.length>=12&&better&&potGain>=0};
}
function refresh(){
 if(!fs.existsSync('roll-fit.json')||!fs.existsSync('shots.jsonl'))return;
 const p=progress(),cfg=read('roll-fit.json'),completed=Math.floor(p.n/20);
 p.fullTable=require('./fulltable').report(p,fs.existsSync('calibration-progress.json')?read('calibration-progress.json').fullTable:null);
 const done=p.fullTable.passed;
 const trial=fs.existsSync('challenger.json')?read('challenger.json'):null;
 const paired=p.shots.slice(20*Math.max(0,p.rounds.length-1)).filter(r=>r.trialLoss!=null&&trial&&r.model===trial.created&&!trial.trainingIDs.includes(r.id));
 p.fullTable.comparison=paired.length?{n:paired.length,active:paired.reduce((v,r)=>v+r.loss,0)/paired.length,candidate:paired.reduce((v,r)=>v+r.trialLoss,0)/paired.length}:null;
 const result={shots:p.n,mean:p.mean,block:p.rounds.at(-1),done};
 const competitive=process.env.POOL_LEAGUE==='1'||!!trial?.models;
 const league=competitive?require('./league'):null;
 if(trial?.models){
  const batch=p.shots.slice(trial.start,trial.start+20);
  p.league={...league.compare(batch,trial.models,gate),start:trial.start,n:batch.length};
 }
 const finish=competitive?trial?.models&&p.league.n===20&&cfg.leagueEnd!==trial.start+20:completed>(cfg.processed||0);
 if(!done&&finish){
  const batch=competitive?p.shots.slice(trial.start,trial.start+20):p.shots.slice(20*(completed-1),20*completed);
  const c=competitive?trial.models.find(m=>m.created===p.league.winner?.created):trial;
  const decision=competitive?p.league.winner||{promote:false}:c?gate(batch,c):{promote:false};
  const item={completed,decision,checked:batch.map(r=>r.id),previous:cfg.cfg,scores:p.league?.scores};
  if(decision.promote){
   cfg.cfg=c.cfg;cfg.revision=(cfg.revision||1)+1;cfg.trainingIDs=c.trainingIDs;
  }
  if(competitive)cfg.leagueEnd=trial.start+20;
  cfg.processed=completed;(cfg.rounds??=[]).push(item);write('roll-fit.json',cfg);
  result.decision=decision;
 }
 if(!done&&competitive&&(!trial?.models||cfg.leagueEnd===trial.start+20)){
  const next=league.build(completed);
  write('challenger.json',{...next,start:p.n});
  p.league={...league.compare([],next.models,gate),start:p.n,n:0};
 }else if(!done&&!competitive&&(!trial||trial.block!==completed&&completed>0)){
  const c=require('./challenger').build();
  write('challenger.json',{...c,block:completed});
 }
 if(p.league){
  p.league.last=cfg.rounds?.filter(x=>x.scores).at(-1)?.decision;
  delete p.fullTable.comparison;
 }
 write('calibration-progress.json',p);
 require('./accuracy').render(p);
 if(fs.existsSync('table.html'))require('./desktop');
 return result;
}
module.exports={gate,refresh};
if(require.main===module)console.log(refresh());
