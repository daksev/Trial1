'use strict';
const fs=require('fs'),{data,score}=require('./table90'),{mean}=require('./motion');
const {windows,error}=require('./double_rail');
const {returnAngle,results:prior,archive,ids}=require('./return-angle.json');
const assert=require('node:assert/strict');
assert(windows.every(w=>archive.includes(w.id))&&returnAngle);
const modes=['common','normal','measured'];
const local=windows.map(w=>({
 id:w.id,loss:modes.map(scale=>error(w,0,null,null,{returnAngle:{...returnAngle,scale}}))
}));
function choose(id){
 const train=local.filter(w=>w.id!==id);
 const loss=modes.map((_,k)=>mean(train.map(w=>w.loss[k])));
 return loss.indexOf(Math.min(...loss));
}
const held=mean(local.map(w=>w.loss[choose(w.id)])),fixed=mean(local.map(w=>w.loss[0]));
const scale=modes[held<fixed?choose():0];
const folds=prior.map(({shot,id,cfg,trainingIDs})=>({shot,id,trainingIDs,cfg:{...cfg,returnAngle:{...returnAngle,scale}}}));
const results=folds.map(f=>({...f,...score(data.find(r=>r.id===f.id),f.cfg)}));
console.log({fixed,held,scale});
console.table(results.map(r=>({shot:r.shot,endpoint:r.endpoint,path:r.path,wrong:r.wrong})));
fs.writeFileSync('rebound-validation.json',JSON.stringify({results,archive,ids,fixed,held,scale,local,modes},null,2));

