'use strict';
const fs=require('fs'),path=require('path');
const {simulate,dist}=require('./physics');
const {prepare}=require('./motion');
const read=f=>JSON.parse(fs.readFileSync(f));
function sample(frames,t){
 let a=0,b=frames.length-1;
 while(a+1<b){const m=(a+b)>>1;if(frames[m][0]<=t)a=m;else b=m}
 const f=frames[a],g=frames[b],u=Math.max(0,Math.min(1,(t-f[0])/(g[0]-f[0]||1)));
 return f[1].map((p,i)=>!p?null:!g[1][i]?(u>=1?null:p):p.map((x,j)=>+(x+u*(g[1][i][j]-x)).toFixed(2)));
}
function make(dir,check={},fits={},cross=[],previous=[]){
 const a=read(path.join(dir,'attempt.json')),d=read(path.join(dir,'analysis.json'));
 const q=d.initial[d.q],angle=Math.atan2(a.aim[1]-q[1],a.aim[0]-q[0]);
 const delta=(a.guideAngle??angle)-angle;
 const shot={angle,pull:a.pull,marker:a.marker,guideDelta:Math.atan2(Math.sin(delta),Math.cos(delta))};
 const input=d.initial.map(b=>b.slice(0,4));
 const rows=input.map((b,i)=>({path:d.tracks.flatMap((f,k)=>f[i]?[[d.times[k],...f[i]]]:[]),end:d.tracks.at(-1)[i]}));
 const start=rows[d.q].path.length?prepare({input,shot,tracks:{rows}})?.start:null;
 const approved=require('./reviewed').verify(dir,check[d.id]);
 const fitted=approved&&fits.individual?.[d.id];
 const group=approved&&fits.shared&&fits.ids.includes(d.id)?fits.shared:null;
 const held=approved&&cross.find(x=>x.id===d.id&&!x.trainingIDs.includes(d.id));
 const baseline=approved&&previous.find(x=>x.id===d.id&&!x.trainingIDs.includes(d.id));
 const clock=held&&path.basename(path.dirname(dir))==='first-ten'&&fs.existsSync('clock-validation.json')?
    require('./pocket_clock').profile(read('clock-validation.json').params,held.cfg):null;
 const extra={};
 for(const [name,file] of [['90 Hz rebound','rebound-validation.json'],['90 Hz power study','power-validation.json'],['90 Hz drag trial','drag-validation.json'],['90 Hz ordered','ordered90.json'],['90 Hz unrestricted','table90.json'],['90 Hz spin refit','spin90.json']]){
  if(!clock||!fs.existsSync(file))continue;
  const row=read(file).results.find(r=>r.id===d.id);
  if(!row||row.trainingIDs.includes(d.id)||row.trainingIDs.length!==6)throw Error('Invalid fold '+d.id);
  extra[name]=row;
 }
 const predictions={};
 for(const [name,cfg] of Object.entries({...Object.fromEntries(Object.entries(extra).map(([k,v])=>[k,v.cfg])),'90 Hz side pockets':clock,'Leave one out':held?.cfg,'Previous leave one out':baseline?.cfg,'Rounded jaws':require('./jaws-fit.json').cfg,'Flat cushions':require('./offline-scores.json').models[3].cfg,'Original settings':a.forecast?.frozen,'Shared fit / in sample':group?.cfg,'Backtrack / hindsight':fitted?.cfg})){
  if(!cfg)continue;
  const selected=(name.startsWith('90 Hz ')||name==='Leave one out')?{...shot,...held.guide}:name.startsWith('Backtrack')?fitted.samples[0].shot:shot;
  const o=simulate(input,selected,cfg,true);
  const review=approved?{...approved,shot:selected}:null;
  const motion=review?require('./motion').prepare(review):null;
  const stats=motion?require('./motion').evaluate({...review,motion},cfg):null;
  if(name==='Leave one out'&&stats&&['path','endpoint','wrong'].some(k=>stats[k]!==held[k]))throw Error('Stale crosscheck '+d.id);
  if(extra[name]&&['path','endpoint','wrong'].some(k=>stats[k]!==extra[name][k]))throw Error('Stale '+name+' '+d.id);
  predictions[name]={stats:stats?{path:stats.path,endpoint:stats.endpoint,wrong:stats.wrong}:null,xy:d.times.map(ms=>sample(o.frames,(ms-(start||0))/(cfg.msUnit||39))),
    events:o.events.map(e=>({t:Math.round(e.t*(cfg.msUnit||39)+(start||0)),label:e.wall?'Ball '+e.i+' / '+e.wall:'Contact '+e.i+' + '+e.j}))};
 }
 const speed=d.tracks.map((frame,k)=>frame.map((v,i)=>!v||!k||!d.tracks[k-1][i]?null:Math.round(dist(v,d.tracks[k-1][i])*1000/(d.times[k]-d.times[k-1]))));
 if(approved){d.status='VERIFIED';d.note=check[d.id].note}
 return {...d,launch:start,predictions,speed,pull:a.pull,target:input.findIndex(b=>dist(b,a.target)<8)};
}
function build(batch){
 if(!/^[a-zA-Z0-9-]+$/.test(batch))throw Error('Invalid batch');
 const dir='review/'+batch;
 const optional=name=>fs.existsSync(dir+'/'+name)?read(dir+'/'+name):{};
 const check=optional('approvals.json'),fits=optional('fits.json');
 const previous=fs.existsSync(dir+'/previous-crosscheck.json')?read(dir+'/previous-crosscheck.json'):[];
 const cross=fs.existsSync(dir+'/crosscheck.json')?read(dir+'/crosscheck.json'):[];
 const eligible=Object.keys(check).filter(id=>/^\d+$/.test(id)&&fs.existsSync(dir+'/'+id+'/analysis.json')&&require('./reviewed').verify(dir+'/'+id,check[id]));
 const valid=Array.isArray(fits.ids)&&fits.ids.length===eligible.length&&fits.ids.every(id=>eligible.includes(id));
 const films=fs.readdirSync(dir).filter(id=>/^\d+$/.test(id)&&fs.existsSync(dir+'/'+id+'/analysis.json')).sort().map(id=>make(dir+'/'+id,check,valid?fits:{},cross,previous));
 const src=fs.readFileSync('film.html','utf8').replace('/*DATA*/null',()=>JSON.stringify({batch,films}).replaceAll('<','\\u003c'));
 fs.writeFileSync('../Pool Frame Review.html',src);
 fs.writeFileSync(dir+'/index.html',src.replace('Pool/review/'+batch+'/','./').replace('const base="Pool/review/"+batch+"/"','const base="./"'));
 console.log('Built',films.length,'clips with',films.reduce((n,f)=>n+f.times.length,0),'frames');
}
if(require.main===module)build(process.argv[2]||'first-ten');
module.exports={make,build};
