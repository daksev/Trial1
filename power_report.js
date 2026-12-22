'use strict';
const fs=require('fs'),assert=require('node:assert/strict');
const power=require('./power-study.json'),spin=require('./spin-study.json'),slow=require('./slow-roll.json');
const current=require('./rebound-validation.json'),old=require('./ordered90.json'),test=require('./power-validation.json');
const angle=require('./return-angle.json');
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
const offset=median(slow.map(r=>1010*r.speed+155*r.speed*r.speed-r.remain));
const count=rows=>new Set(rows.map(r=>r.id)).size;
const all=[...power.rows,...spin.video.rows,...spin.rows,...slow];
assert(current.results.every(f=>!all.some(x=>x.id===f.id)&&!f.trainingIDs.includes(f.id)));
const f=x=>x.toFixed(2),pair=x=>'<td class="'+(x.passed?'ok':'fail')+'">'+f(x.endpoint)+' / '+f(x.path)+'</td>';
const table=current.results.map(r=>{
 const a=old.results.find(x=>x.id===r.id),b=test.results.find(x=>x.id===r.id);
 return '<tr><th>'+r.shot+'</th>'+pair(a)+pair(b)+pair(r)+'<td>'+r.wrong+'</td></tr>';
}).join('');
let update='';
if(fs.existsSync('drag-validation.json')){
 const fresh=require('./fresh-power.json'),drag=require('./drag-validation.json'),fast=require('./fast-roll.json'),jaw=require('./jaw-transfer.json');
 const {mean}=require('./motion');
 const local=fresh.rows.filter(r=>r.localCheck&&r.kind!=='break');
 const errors=(rows,k)=>rows.length?mean(rows.map(r=>r[k])).toFixed(4):'unavailable';
 const extra=drag.results.map(r=>'<tr><th>'+r.shot+'</th><td>'+r.model+'</td>'+pair(r)+'</tr>').join('');
 assert(drag.results.every(r=>!drag.external.includes(r.id)&&!r.trainingIDs.includes(r.id)));
 update=`<h2>New phone batch</h2><p>Recorded ${fresh.clips} unranked shots and ${fresh.frames} frames. Local screens found ${fresh.rows.length} usable launch segments, ${fresh.events.length} rebound pairs and ${jaw.prospect.length} simple near-pocket returns. These segments can be useful even when a missing cue frame or a tracking conflict prevents a whole-shot score. The new games are separate from the seven.</p>
 <p>Mean speed errors in px/ms across all measured launches were ${errors(fresh.rows,'pullError')} from swipe alone and ${errors(fresh.rows,'guardedError')} with the cue fallback. For the ${local.length} non-break launches with at least four stable observations, five moving samples and no timing or encoder flag, the corresponding errors were ${errors(local,'pullError')} and ${errors(local,'guardedError')}.</p>
 <p>Mean second-rebound angular error was ${errors(fresh.events,'none')}° without spin and ${errors(fresh.events,'spin')}° with spin. The side-pocket geometry adjustment was ${jaw.adopt?'accepted':'rejected'}. <a href="Pool/review/side-03/index.html">Inspect the new footage</a></p>
 <details><summary>Check the individual launch readings</summary><section><table><tr><th>Recording</th><th>Type</th><th>Swipe error</th><th>Guarded error</th><th>Whole-clip flags</th></tr>${fresh.rows.map(r=>'<tr><th>'+r.id+'</th><td>'+r.kind+'</td><td>'+r.pullError.toFixed(4)+'</td><td>'+r.guardedError.toFixed(4)+'</td><td>'+r.flags.join(', ')+'</td></tr>').join('')}</table></section></details>
 <h2>High-speed drag test</h2><p>The trial estimates curvature from changes in inferred launch speed over straight flights. It uses ${fast.train.length} prior launches and ${fast.valid.length} fresh checks. The local drag correction was ${fast.accepted?'accepted for testing':'rejected'}. The nested model passed ${drag.results.filter(r=>r.passed).length}/7.</p>
 <section><table><tr><th>Shot</th><th>Training choice</th><th>Final / path</th></tr>${extra}</table></section>`;
}
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pool | Launch and spin</title>
<style>body{background:#101b22;color:#e9f2f6;font:16px/1.55 Segoe UI,sans-serif;max-width:980px;padding:4vw;margin:auto}
a,.ok,small{color:#74dfc6}.fail{color:#ffb885}h1{font-size:clamp(28px,4vw,48px);line-height:1.15}p{color:#bdd0d9;max-width:82ch}
section{overflow:auto}table{width:100%;border-collapse:collapse;white-space:nowrap;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:10px;border-bottom:1px solid #2b444e}th:first-child{text-align:left}td:nth-child(4){background:#173439;font-weight:650}h2{margin-top:1.5em}summary{cursor:pointer;color:#74dfc6}</style>
<small>POOL &nbsp; / &nbsp; OFFLINE CALIBRATION &nbsp; / &nbsp; 90 HZ</small>
<h1>${current.results.filter(r=>r.passed).length} of 7 shots below 10 px</h1>
<a href="Pool Frame Review.html">Review the frames</a> &nbsp; / &nbsp; <a href="Pool Collision Audit.html">Earlier collision audit</a>
<p>Each pair gives mean final error / mean trajectory error, in native pixels. Green requires both below 10 and correct pocket outcomes. Averages can hide larger individual errors. The last column counts wrong pocket outcomes for the rebound model.</p>
<section><table><tr><th>Shot</th><th>Prior ordered</th><th>Power study</th><th>Rebound</th><th>Wrong pots</th></tr>${table}</table></section>
<p>The rebound model retains the prior launch law. It uses straight-rail impulse measurements for the side-pocket tips and recalibrates direction on later rail contacts while keeping the fitted rebound speed. The local angle comparison moved from ${f(angle.before)}? to ${f(angle.after)}?. Changing the speed rule increased held-out local position error from ${f(current.fixed)} to ${f(current.held)} px.</p>
<h2>Launch power</h2><p>${power.rows.length} straight launches supplied independent speed estimates. The assumed drag law and nominal swipe speed help infer integer tick counts. On ${power.draw.count} visible cue readings, mean absolute speed error fell from ${power.draw.pullMae.toFixed(4)} to ${power.draw.gatedMae.toFixed(4)} px/ms when using cue draw and falling back to swipe distance for discrepancies over 15%. One false reading makes the unguarded estimate worse at ${power.draw.mae.toFixed(4)} px/ms. The new power family passed ${test.results.filter(r=>r.passed).length}/7, so it remains experimental.</p>
<details><summary>Inspect independent launches</summary><section><table><tr><th>Recording</th><th>Pull</th><th>Draw</th><th>Speed</th><th>Swipe error</th><th>Guarded error</th></tr>${power.rows.map(r=>'<tr><th>'+r.id+'</th><td>'+r.pull+'</td><td>'+(r.draw?f(r.draw)+(r.fallback?' *':''):'missing')+'</td><td>'+r.speed.toFixed(4)+'</td><td>'+r.pullError.toFixed(4)+'</td><td>'+((r.fallback||!r.draw)?r.pullError:r.drawError).toFixed(4)+'</td></tr>').join('')}</table></section><p>* Rejected by the pre-release discrepancy check.</p></details>
<h2>How long does spin persist?</h2>
<p>Eight rebound pairs in ${count(spin.video.rows)} separate recordings gave a best in-sample decay time of ${spin.video.fit[1]} ms. Leaving whole recordings out increased mean angular error from ${f(spin.video.noSpin)}? without spin to ${f(spin.video.held)}? with model selection. Bootstrap fits included zero transfer. The older archive also gave no improvement. The footage supports no precise decay estimate. This method infers rotation indirectly from changes in direction.</p>
<h2>Stopping distance</h2><p>${slow.length} overlapping windows in ${count(slow)} recordings gave a median stopping correction of ${f(offset)} px relative to the integrated drag curve. This is equivalent to a cutoff near ${(offset/1010).toFixed(4)} px/ms, close to the existing model.</p>
${update}<h2>Exclusions</h2><p>Each of the seven shots was excluded from its own fit and inner selection. The benchmark has been inspected during development. A fresh game would give a stronger check. Individual turns can share a table layout.</p>
<a href="Pool/rebound-validation.json">Saved folds</a> &nbsp; / &nbsp; <a href="Pool/CALIBRATION.md">Reproduction notes</a>`;
fs.writeFileSync('../Pool Launch and Spin.html',html);

