'use strict';
const fs=require('fs'),{simulate,dist}=require('./physics');
const {data,score}=require('./table90'),ordered=require('./ordered90.json');
const spin=require('./spin90.json'),all=require('./table90.json'),double=require('./double-rail.json');
const f=x=>x.toFixed(2);
const rows=ordered.results.map(a=>{
 const r=data.find(x=>x.id===a.id),c=a.cfg;
 const sim=s=>simulate(r.input,r.shot,{...c,drag:{...c.drag,offset:c.drag.offset*s,gain:c.drag.gain*s,drawOffset:c.drag.drawOffset*s,drawSlope:c.drag.drawSlope*s}},true);
 const ref=sim(1);
 const shifts=[1-spin.scatter,1+spin.scatter].map(s=>{
  const o=sim(s);
  const shift=Math.max(...o.balls.map((b,i)=>b[5]<0&&ref.balls[i][5]<0?dist(b,ref.balls[i]):0));
  return f(shift)+(o.balls.some((b,i)=>b[5]!==ref.balls[i][5])?' *':'');
 });
 const old=all.results.find(x=>x.id===a.id);
 const alt=score(r,{...c,...double.fit});
 const refit=spin.results.find(x=>x.id===a.id);
 const pair=x=>'<td class="'+(x.passed?'ok':'fail')+'">'+f(x.endpoint)+' / '+f(x.path)+'</td>';
 console.log(a.shot,shifts);
 return {main:'<tr><th>'+a.shot+'</th>'+pair(old.base)+pair(old)+pair(a)+pair(alt)+pair(refit)+'</tr>',
 detail:'<details><summary>Shot '+a.shot+' &nbsp; &middot; &nbsp; '+ref.events.length+' impacts &nbsp; &middot; &nbsp; '+a.model+'</summary><p>'+ref.events.map(e=>f(e.t*c.msUnit)+' ms &nbsp; #'+e.i+' &rarr; '+(e.wall||'#'+e.j)).join('<br>')+'</p><p>Excluded '+a.id+'<br>Fit on '+a.trainingIDs.join(', ')+'</p></details>',
 shift:'<tr><th>'+a.shot+'</th><td>'+shifts.join('</td><td>')+'</td></tr>'};
});
const out=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pool | Collision audit</title><style>
body{margin:auto;max-width:1100px;background:#0d171d;color:#edf3f5;font:16px/1.55 Segoe UI,sans-serif;padding:4vw}h1{font-size:clamp(28px,4vw,48px);line-height:1.12;letter-spacing:-.03em}p{color:#bbccd2;max-width:78ch}a,.ok,small{color:#75e0bd}.fail{color:#ffb87d}small{letter-spacing:.13em}section{overflow:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}td,th{white-space:nowrap;padding:10px;text-align:right;border-bottom:1px solid #29404a}th:first-child{text-align:left}td:nth-child(4){background:#173439;font-weight:650}summary{cursor:pointer;padding:9px 0}details{border-bottom:1px solid #29404a}details p{overflow-wrap:anywhere}h2{margin-top:1.6em}
</style><small>POOL &nbsp; / &nbsp; OFFLINE REPLAY &nbsp; / &nbsp; 90 HZ</small>
<h1>${ordered.results.filter(x=>x.passed).length} of 7 shots below 10 px</h1>
<p>Each cell shows mean final error / mean path error in native pixels. Green requires both below 10 and every pocket outcome correct. The ordered solver matched every pocket outcome. These are averages per shot. Individual balls and frames can miss by more.</p>
<a href="Pool Frame Review.html">Step through the recordings</a> &nbsp; &middot; &nbsp; <a href="Pool Geometry and Timing.html">Check the timing evidence</a>
<section><table><tr><th>Shot</th><th>Side only</th><th>Unrestricted</th><th>Ordered</th><th>Added spin</th><th>Spin refit</th></tr>${rows.map(r=>r.main).join('')}</table></section>
<p>The simulator advances on an 11.11 ms clock. The ordered family resolves first contact and straight rails inside a tick, then checks secondary balls at tick boundaries or projects their contact normal to that boundary. The unrestricted family can process a rail before an earlier ball impact. The 90 Hz rate is inferred from visible motion.</p>
<p>The spin experiment used 15 two-rail sequences from 14 older shots. Capped mean position error fell from ${f(double.fixed)} to ${f(double.held)} px in grouped validation. Added spin applies that fit directly. Spin refit recalibrates the launch and cushions together. No columns are combined to pick a winner for each shot.</p>
<h2>How much does launch speed matter?</h2>
<p>The spread in observed-to-estimated speed ratios on ${require('./launch90.json').length} independent launches was ${f(spin.scatter*100)} percentage points. The table shows the largest change in a surviving ball's predicted endpoint in pixels when speed alone changes by that fraction. An asterisk marks a changed pocket result. This stress test is separate from the scores and gives no confidence interval.</p>
<section><table><tr><th>Shot</th><th>Slower</th><th>Faster</th></tr>${rows.map(r=>r.shift).join('')}</table></section>
<h2>Predicted contacts and training IDs</h2>
<p>Times start at release. Numbers identify tracked balls. A jaw is the rounded end of a cushion.</p>${rows.map(r=>r.detail).join('')}
<h2>Validation limits</h2><p>Each ordered fit excludes its test shot. Within the six remaining shots, each candidate trains on five and predicts the sixth. The chosen rule is refitted on six. The archive and separate side clips supply calibration. Pre-release guides enter the prediction. Recorded motion aligns playback and scores it. The benchmark informed development, so a fresh batch is needed to evaluate generalization.</p>
<a href="Pool/ordered90.json">Fold settings and controls</a> &nbsp; &middot; &nbsp; <a href="Pool/CALIBRATION.md">Reproduction notes</a>`;
fs.writeFileSync('../Pool Collision Audit.html',out);

