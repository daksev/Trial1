'use strict';
const fs=require('node:fs');
const {test}=require('./reconstruct');
const {evaluate}=require('./motion');
const {reference,scores,models}=require('./offline-scores.json');
const a=require('./audit.json');
const candidate=models[3];
const format=n=>n==null?'Unknown':n.toFixed(1);
const bars=(n,max)=>'<td><div style="background:linear-gradient(90deg,#265051 '+n/max*100+'%,transparent 0)">'+format(n)+'</div></td>';
const details=test.map((r,i)=>{
 const s=evaluate(r,candidate.cfg,true);
 return '<tr><td>'+(169+i)+'</td><td>'+r.key+'</td><td>'+s.known+' / '+s.total+'</td><td>'+format(s.endpoint)+'</td><td>'+format(s.path)+'</td><td>'+s.wrong+'</td><td>'+(s.eligible?'Complete':'Partial')+'</td></tr>';
}).join('');
const src='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Pool | Physics audit</title>'+
'<style>body{background:#101820;color:#eff4f7;font:16px/1.55 Segoe UI,sans-serif;max-width:980px;margin:4vh auto;padding:18px}h1{font-size:34px;margin:12px 0}p,small,th{color:#bbcad5}a,summary,b{color:#81dfcc}h2{font-size:22px;margin-top:32px}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{padding:9px 5px;text-align:right;border-bottom:1px solid #354454}td:first-child,th:first-child{text-align:left}td div{padding:3px 8px}article{border:1px solid #37505e;border-radius:12px;padding:8px 20px;margin-top:20px}summary{cursor:pointer}section{overflow:auto}tr:hover{background:#1d2c37}</style>'+
'<small>POOL / OFFLINE STUDY &nbsp; &middot; &nbsp; 19 DEC 2026</small><h1>How closely did the simulator follow the balls?</h1>'+
'<p>We fitted the first 168 tracked shots and compared four candidates on the next 56. Of those, 40 had complete tracks. The reference is revision 4, frozen before the test period. Both position and path averages use those same 40 shots. Lower is better.</p>'+
'<section><table><tr><th>Physics</th><th>Final position (px)</th><th>Timed path (px)</th><th>Pocket errors</th><th>Combined loss</th></tr>'+
 [{name:'Revision 4',...reference},...scores].map(s=>'<tr><td>'+s.name+'</td>'+bars(s.endpoint,110)+bars(s.path,55)+'<td>'+s.wrong+'</td><td>'+format(s.loss)+'</td></tr>').join('')+
'</table></section><p>Combined loss and pocket counts include usable portions of all 56 shots. A wrong pocket or missing pot adds a 1,500 px error for that ball. Correct pots have no resting coordinate. Stationary balls cannot dilute the average. A shot is the unit of averaging.</p>'+
'<article><h2>What changed</h2><p>The simulator now fits launch speed to pull distance, then estimates slowing from free travel and motion near rest. It uses a speed-dependent drag curve and separate cushion response parameters. The Cushions model has the lowest path error. Its loss is nearly tied with Cue precision. The 10 px goal remains unmet.</p>'+
'<p>All four models saw the same test shots. Selecting the best after this comparison can overstate performance on new games. This is a reconstruction from screen recordings, not a measurement of the internal game engine.</p></article>'+
'<h2>How reliable are the observations?</h2><p>Across '+a.tracked+' shots, '+a.complete+' met the tracking requirements. '+a.unresolved+' of '+a.balls+' starting ball detections lacked a confident outcome. Two cue detectors agreed within '+a.cueP95+' px for 95% of '+a.cuePairs+' matched frames. They share the same video, so this measures agreement, not absolute accuracy.</p>'+
'<p>For 95% of '+a.endingPairs+' matched resting checks, the final centre was within '+format(a.finalP95)+' px of its position three observations earlier. '+a.unstable+' shifted over 6 px. These checks cannot rule out swapped identities.</p>'+
'<p>Of '+a.knownTargets+' resolved targets, '+a.disagree+' appeared to enter a pocket with no corresponding group reward. The fitted physics uses the physical track separately from group scoring. Individual ball numbers were never read. Frame gaps, group classification, cue artwork and occlusion remain possible sources of error.</p>'+
'<p><a href="Pool%20Table.html">Open simulator</a> &nbsp; &middot; &nbsp; <a href="Pool%20tracking%20audit.csv">Tracking checks by shot</a></p>'+
'<details><summary>Inspect all 56 test shots for the Cushions model</summary><section><table><tr><th>Shot</th><th>Type</th><th>Resolved</th><th>Final px</th><th>Path px</th><th>Pocket errors</th><th>Tracking</th></tr>'+details+'</table></section></details>';
fs.writeFileSync('../Pool Physics Audit.html',src);
