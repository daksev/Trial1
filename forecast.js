'use strict';
const fs=require('node:fs');
const {simulate,dist}=require('./physics');
const read=()=>JSON.parse(fs.readFileSync('roll-fit.json','utf8'));
function forecast(input,aim,pull,cfg,angle,guide,marker){
 const [x,y]=input.find(b=>b[2]==='cue');
 angle=angle??Math.atan2(aim[1]-y,aim[0]-x);
 const delta=(guide??angle)-angle;
 const o=simulate(input,{angle,pull,guideDelta:Math.atan2(Math.sin(delta),Math.cos(delta)),marker},cfg);
 return {xy:o.cue.map(x=>+x.toFixed(2)),scratch:o.scratch,sunk:o.sunk};
}
function estimate({input,aim,pull,guide,marker}){
 const state=read();
 const shadow=fs.existsSync('challenger.json')?JSON.parse(fs.readFileSync('challenger.json','utf8')):null;
 const guided=fs.existsSync('guide-check.json')?JSON.parse(fs.readFileSync('guide-check.json','utf8')):null;
 const probe=marker&&fs.existsSync('contact-tuned.json')?JSON.parse(fs.readFileSync('contact-tuned.json','utf8')):shadow;
 const rivals=(shadow?.models||[]).map(m=>({model:m.created,cfg:m.cfg,...forecast(input,aim,pull,m.cfg,null,guide,marker)}));
 return {rivals,frozen:state.cfg,trial:shadow?.cfg,...forecast(input,aim,pull,state.cfg,null,guide,marker),revision:state.revision||1,
  contact:probe?forecast(input,aim,pull,probe.cfg,null,guide,marker):null,
  candidate:shadow?{...forecast(input,aim,pull,shadow.cfg,null,guide,marker),model:shadow.created}:null,
  tuned:guided?forecast(input,aim,pull,guided.cfg,null,guide):null,
  guide:guide==null?null:forecast(input,aim,pull,state.cfg,guide)};
}
if(require.main===module)console.log(JSON.stringify(estimate(JSON.parse(fs.readFileSync(0,'utf8')))));
module.exports={forecast,estimate};
