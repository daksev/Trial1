'use strict';
const {data,score}=require('./table90'),{evaluate}=require('./motion');
const {results}=require('./drag-validation.json');
const rows=results.map(({id,shot,cfg})=>{
 const r=data.find(x=>x.id===id),s=score(r,cfg);
 const balls=evaluate(r,cfg,true).balls.filter(b=>b.moved).sort((a,b)=>b.error-a.error);
 const sensitivity={};
 for(const key of ['marker','cue','target','pull']){
  const trials=[];
  for(const sign of [-1,1])for(let axis=0;axis<(key==='pull'?1:2);axis++){
   const x={...r,shot:structuredClone(r.shot),input:structuredClone(r.input)};
   if(key==='pull')x.shot.pull+=sign;
   else if(key==='marker')x.shot.marker[axis]+=sign;
   else x.input[key==='cue'?x.input.findIndex(b=>b[2]==='cue'):r.target][axis]+=sign;
   trials.push(score(x,cfg));
  }
  sensitivity[key]=Math.max(...trials.map(t=>t.endpoint));
 }
 return {shot,...s,worst:balls[0]?.i,error:balls[0]?.error,...sensitivity};
});
console.table(rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(2):v]))));
