'use strict';
const fs=require('fs'),{data,score}=require('./table90'),{mean}=require('./motion');
const {video}=require('./spin-study.json'),{normal,grip,results:previous,archive,ids}=require('./ordered90.json');
const assert=require('node:assert/strict');
assert(video.rows.every(r=>ids.includes(r.id)));
function angle({approach:a,exit:b},c){
 const vt=Math.sign(a)*Math.max(Math.abs(a)*c.slide,Math.abs(a)-c.grip);
 return Math.abs(Math.atan(vt/c.normal)-Math.atan(b/.947))*180/Math.PI;
}
function fit(rows,exclude){
 const rails=require('./table-contacts.json').rows.filter(x=>x.id!==exclude);
 const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
 const normal=median(rails.map(x=>x.e)),grip=median(rails.filter(x=>x.ratio>.5).map(x=>x.grip));
 const best={normal,grip,slide:.61};
 let min=Infinity,params;
 for(let k=-6;k<=6;k++)for(let j=-5;j<=5;j++){
  const c={normal,grip:grip+k*.005,slide:.61+j*.02};
  const v=mean(rows.map(r=>angle(r,c)))+.002*(j*j+k*k);
  if(v<min){min=v;params=c}
 }
 return params||best;
}
const local=video.rows.map(r=>{
 const train=video.rows.filter(x=>x.id!==r.id);
 return {id:r.id,prior:angle(r,{normal:.885,grip:.24,slide:.61}),estimate:angle(r,fit(train,r.id))};
});
const before=mean(local.map(a=>a.prior)),after=mean(local.map(a=>a.estimate));
const returnAngle=after<before?fit(video.rows):undefined;
const frozen=previous.map(({shot,id,cfg,trainingIDs})=>{
 assert(![...archive,...ids,...trainingIDs].includes(id));
 // Coefficients from the independent straight rail samples. No fitted spin
 // transferred when the local leave-one-game-out angle test fails.
 const sideNose={...cfg.sideNose,elasticity:normal,grip};
 return {shot,id,trainingIDs,cfg:{...cfg,sideNose,returnAngle}};
});
const results=frozen.map(f=>({...f,...score(data.find(r=>r.id===f.id),f.cfg)}));
console.log(before,after,returnAngle);
console.table(results.map(r=>({shot:r.shot,endpoint:r.endpoint,path:r.path,wrong:r.wrong})));
fs.writeFileSync('return-angle.json',JSON.stringify({results,archive,ids,before,after,local,returnAngle},null,2));

