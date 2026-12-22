'use strict';
const fs=require('fs');
const clips=require('./side-events.json').filter(w=>Math.abs(w.gap)<52);
const trials=require('./review/first-ten/side-check.json');
const added=require('./review/first-ten/expanded.json');
const baseline=require('./review/first-ten/crosscheck.json');
const traces=require('./pocket-traces.json');
for(const w of clips){
 const root=fs.readdirSync('review').find(x=>x.startsWith('side-')&&fs.existsSync('review/'+x+'/'+w.id));
 const dir='review/'+root+'/'+w.id;
 const d=JSON.parse(fs.readFileSync(dir+'/analysis.json'));
 w.folder='Pool/'+dir+'/frames/';
 w.times=d.times;w.track=traces.find(t=>t.id===w.id)?.track||[];
 w.n=fs.readdirSync('review/'+root).filter(x=>/^\d+$/.test(x)).sort().indexOf(w.id)+1;
 w.batch=root;
}
const scores=trials.results.map((r,i)=>{
 if(baseline[i].id!==r.id||added[i].id!==r.id)throw Error('Mismatched benchmark');
 return [r.shot,...[baseline[i],r,added[i]].map(v=>({a:v.endpoint,b:v.path,ok:v.passed}))];
});
const data={clips,scores,folds:trials.fit.folds};
const html=fs.readFileSync('pocket_report.html','utf8').replace('/*DATA*/null',()=>JSON.stringify(data));
fs.writeFileSync('../Pool Pocket Review.html',html);

