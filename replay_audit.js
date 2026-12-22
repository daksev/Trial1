'use strict';
// Post-prediction diagnostics. Never feed an alternate simulation back to fitting.
const {simulate,dist}=require('./physics');
const fs=require('node:fs'),assert=require('node:assert/strict');
const root='review/first-ten/';
const rows=require('./'+root+'verified.json');
const checks=require('./'+root+'crosscheck.json');
const old=require('./'+root+'previous-crosscheck.json');
const clips=fs.readdirSync(root).filter(id=>/^\d+$/.test(id)).sort();
const report=rows.map(r=>{
 const c=checks.find(x=>x.id===r.id),before=old.find(x=>x.id===r.id);
 const shot={...r.shot,...c.guide};
 const o=simulate(r.input,shot,c.cfg,true);
 assert(o.steps<30000);
 const impacts=o.events.map(e=>({ms:Math.round(e.t*c.cfg.msUnit),from:e.i,to:e.wall??e.j,at:e.at}));
 const sensitivity=[-.5,.5].map(dx=>{
  const input=structuredClone(r.input);
  input[r.target][0]+=dx;
  const alt=simulate(input,shot,c.cfg);
  return {dx,pocketChanged:alt.balls.some((b,i)=>o.balls[i][5]!==b[5]),
   maxRestShift:Math.max(...alt.balls.map((b,i)=>b[5]<0&&o.balls[i][5]<0?dist(b,o.balls[i]):0))};
 });
 const metrics=({endpoint,path,wrong})=>({endpoint,path,wrong});
 return {shot:1+clips.indexOf(r.id),id:r.id,before:metrics(before),after:metrics(c),passed:c.passed,impacts,sensitivity,
  balls:c.balls.map(({i,predicted,end,error,path})=>({i,predicted,end,error,path}))};
});
fs.writeFileSync(root+'audit.json',JSON.stringify(report,null,2));
console.table(report.map(x=>({shot:x.shot,prior:x.before.endpoint.toFixed(2),final:x.after.endpoint.toFixed(2),path:x.after.path.toFixed(2),wrong:x.after.wrong,passed:x.passed})));
