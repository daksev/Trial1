'use strict';
const fs=require('node:fs'),path=require('node:path');
const {Worker}=require('node:worker_threads');
process.chdir(__dirname);
const {fit}=require('./calibrate');
const lanes=Math.min(4,Math.max(1,require('node:os').availableParallelism()-2));
const write=(name,data)=>{fs.writeFileSync(name+'.tmp',JSON.stringify(data));fs.renameSync(name+'.tmp',name)};
function merge(a,b){
 for(const [k,v] of Object.entries(b)){
  if(typeof v==='number')a[k]=(a[k]||0)+v;
  else merge(a[k]??={},v);
 }
}
async function batch(index,n,training,control=false){
 const result={};
 const jobs=Array.from({length:lanes},(_,j)=>new Promise((resolve,reject)=>{
  const worker=new Worker(path.join(__dirname,'arena.js'),{workerData:[index*10+j,n,cal.cfg,policy,training,control]});
  worker.on('message',resolve);worker.on('error',reject);
  worker.on('exit',code=>{if(code)reject(Error('Worker exited '+code))});
 }));
 for(const part of await Promise.all(jobs))merge(result,part);
 return result;
}
const t=Date.now();
const cal=fit();write('calibration.json',cal);
const previous=fs.existsSync('sim-policy.json')?JSON.parse(fs.readFileSync('sim-policy.json')):{policy:{},epoch:0};
const policy=previous.policy;
const stats={started:new Date(t),workers:lanes,train:{},geometry:{},control:{},calibration:cal.summary,simulations:cal.count};
async function main(){
 const epoch=previous.epoch;
 for(let i=1;i<=10;i++){
  const r=await batch(epoch+i,100,true);
  merge(policy,r.stats);merge(stats.train,r.summary);stats.simulations+=r.summary.sims;
  write('sim-policy.json',{policy,epoch:epoch+i});
  console.log('Self-play',stats.train.games,stats.simulations,'simulations');
  write('sim-run.json',stats);
 }
 for(const key of ['geometry','control']){
  const r=await batch(100000+epoch+(key==='control'?2:1),100,false,key==='control');
  stats[key]=r.summary;stats.simulations+=r.summary.sims;
  console.log(key,r.summary);
 }
 stats.seconds=(Date.now()-t)/1000;write('sim-run.json',stats);
 console.log(stats.simulations,'total simulations in',stats.seconds,'seconds');
 if(fs.existsSync('viewer.html'))require('./render')();
}
main().catch(e=>{console.error(e);process.exitCode=1});
