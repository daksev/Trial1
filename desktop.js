'use strict';
const fs=require('node:fs');
process.chdir(__dirname);
const read=name=>fs.readFileSync(name,'utf8');
const lib=['physics','arena'].map(name=>'const '+name+'=(()=>{const module={exports:{}},require=()=>physics;\n'+read(name+'.js')+'\nreturn module.exports})();').join('\n');
const live=fs.existsSync('live-physics.json')?JSON.parse(read('live-physics.json')):null;
const data={cfg:live?.active||require('./physics').defaults,version:live?.version||0,rows:require('./calibrate').recordings(true).map(({tracks,rivals,frozen,trial,...r})=>r),policy:fs.existsSync('sim-policy.json')?JSON.parse(read('sim-policy.json')).policy:{}};
if(fs.existsSync('roll-fit.json')){
 const {cfg,trainingIDs,revision=1}=JSON.parse(read('roll-fit.json'));
 data.rolling={cfg,trainingIDs,revision};
 if(fs.existsSync('challenger.json'))data.trial=JSON.parse(read('challenger.json'));
 if(fs.existsSync('offline-scores.json'))data.offline=JSON.parse(read('offline-scores.json')).models;
 if(data.offline&&fs.existsSync('jaws-fit.json')){
  const {trainingIDs,cfg}=JSON.parse(read('jaws-fit.json'));
  data.offline.push({name:'Rounded jaws',trainingIDs,cfg});
 }
 if(fs.existsSync('contact-tuned.json'))data.contact=JSON.parse(read('contact-tuned.json'));
}
const source=read('table.html').replace('/*ENGINE*/',()=>lib).replace('/*LIB*/null',()=>JSON.stringify(lib)).replace('/*DATA*/null',()=>JSON.stringify(data).replaceAll('<','\\u003c'));
fs.writeFileSync('../Pool Table.html',source);
if(require.main===module)console.log('Pool Table ready with',data.rows.length,'recordings and model',data.version);

