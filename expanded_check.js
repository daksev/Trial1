'use strict';
// Separate experiment. Retain the original seven and add only verified new clips.
const {select}=require('./crosscheck'),{build}=require('./reviewed');
const fs=require('fs'),{execFileSync}=require('child_process'),{prepare,evaluate}=require('./motion');
function load(batch){
 const rows=build(batch);
 const inputs=rows.map(({id,input,target,shot})=>({id,input,target,shot}));
 const guides=JSON.parse(execFileSync('python',['read_guide.py',batch],{input:JSON.stringify(inputs)}));
 for(const r of rows){
  r.shot={...r.shot,...guides[r.id]};
  r.motion=prepare(r);
 }
 return rows;
}
const tests=load('first-ten');
const fresh=fs.readdirSync('review').filter(x=>/^side-\d+$/.test(x)&&fs.existsSync('review/'+x+'/approvals.json')).flatMap(load);
const data=tests.concat(fresh);
const archive=require('./archive-cushion.json').ids;
if(new Set(data.map(r=>r.id)).size!==data.length||data.some(x=>archive.includes(x.id)))throw Error('Overlap');
const cache=new Map();
const result=tests.map(r=>{
 const others=data.filter(other=>other.id!==r.id);
 const {cfg,model,losses}=select(others,cache);
 const {path,endpoint,wrong,eligible}=evaluate(r,cfg,true);
 if(!eligible)throw Error('Incomplete clip');
 console.log(r.id,model,endpoint.toFixed(2),path.toFixed(2),wrong);
 return {id:r.id,trainingIDs:others.map(s=>s.id),model,cfg,losses,endpoint,path,wrong,passed:!wrong&&path<10&&endpoint<10};
});
fs.writeFileSync('review/first-ten/expanded.json',JSON.stringify(result,null,2));
