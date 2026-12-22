'use strict';
// Manual review only. Supply the observed pocket for each disappearing ID.
const fs=require('fs');
const {digest,verify,build}=require('./reviewed');
const [batch,shot,note,...mappings]=process.argv.slice(2);
if(!/^[a-zA-Z0-9-]+$/.test(batch||'')||!Number.isInteger(+shot)||!note)
 throw Error('Usage: node approve.js BATCH SHOT_NUMBER "review note" [trackID=pocket ...]');
const folder='review/'+batch;
const id=fs.readdirSync(folder).filter(x=>/^\d+$/.test(x)).sort()[+shot-1];
if(!id)throw Error('Shot unavailable');
const dir=folder+'/'+id,file=folder+'/approvals.json';
const current=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{};
if(note==='hold')delete current[id];
else{
 const pockets={};
 for(const text of mappings){
  if(!/^\d+=[0-5]$/.test(text))throw Error('Expected trackID=pocket');
  const [i,k]=text.split('=');
  pockets[i]=Number(k);
 }
 const decision={sha256:digest(dir),note,pockets};
 if(!verify(dir,decision))throw Error('Blocked. Inspect clip flags, missing tracks or pocket IDs.');
 current[id]=decision;
}
fs.writeFileSync(file,JSON.stringify(current,null,2));
build(batch);
require('./film').build(batch);
