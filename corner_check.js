'use strict';
const {simulate,dist}=require('./physics'),{approaches}=require('./cushion');
const {seed}=require('./crosscheck');
const faces=require('./table-id.json').geometry.faces;
const cases=approaches().filter(w=>![2,3].includes(w.h));
function check(tips){
 let wrong=0,error=0,returns=0;
 for(const {h,c,u,v,initial,target,pot} of cases){
  const cfg={...seed,cornerTips:tips,bias:0,maxMs:1100,drag:{...seed.drag,gain:0,offset:initial}};
  const o=simulate([[c[0],c[1],'cue']],{angle:Math.atan2(v,u),pull:260},cfg,true);
  if(pot){wrong+=Number(o.balls[0][5]!==h);continue}
  const f=o.frames.find(f=>f[0]*32>=target[2]-c[2])||o.frames.at(-1);
  returns++;
  if(!f[1][0])wrong++;
  error+=f[1][0]?Math.min(65,dist(f[1][0],target)):65;
 }
 return {cases:cases.length,returns,wrong,cappedMean:error/returns};
}
const old=check(null),visual=check(faces);
const result={old,visual,enable:visual.wrong<=old.wrong&&visual.cappedMean<old.cappedMean};
console.log(result);
require('fs').writeFileSync('corner-check.json',JSON.stringify(result,null,2));
