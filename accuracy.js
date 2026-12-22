'use strict';
const fs=require('node:fs');
const px=n=>n==null?'—':n.toFixed(1)+' px';
const html=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function render(p){
 const block=p.rounds.at(-1)||{n:0,mean:null,within:0};
 const recent=p.shots.slice(-20).reverse();
 const paired=[['Challenger','challenger'],['Aiming line','guide'],['Contact circle','contact']].map(([label,key])=>{
  const shots=recent.slice(0,block.n).filter(r=>r[key]!=null&&(key!=='contact'||r.hasMarker));
  const avg=k=>shots.length?shots.reduce((a,r)=>a+r[k],0)/shots.length:null;
  const base=avg('error'),alt=avg(key);
  return '<tr><td>'+label+'</td><td>'+shots.length+'</td><td>'+px(base)+'</td><td class="'+(alt<base?'pass':'')+'">'+px(alt)+'</td><td>'+shots.filter(r=>r[key]<10).length+'</td></tr>';
 }).join('');
 const rows=recent.map((r,i)=>'<tr><td>'+(p.n-i)+'</td><td>'+html(r.key)+'</td><td>'+r.xy.map(Math.round).join(', ')+'</td><td>'+r.observed.map(Math.round).join(', ')+'</td><td class="'+(r.error<10?'pass':'')+'">'+px(r.error)+'</td><td>'+px(r.challenger)+'</td><td>'+px(r.guide)+'</td><td>'+(r.hasMarker?px(r.contact):'—')+'</td></tr>').join('');
 const cards=[['Mean error',px(block.mean)],['Validation shots',block.n+' / 20'],['Within 10 px',block.within],['Overall mean',px(p.mean)]];
 const f=p.fullTable||{rows:[],n:0};
 const maps=require('./overlay').overlays(f.rows.slice(-10).map(x=>x.id));
 const table='<h1>Moving balls &middot; Revision '+(f.revision||1)+' &middot; '+f.n+' / 20 complete shots</h1><div>'+
 [['Final positions',px(f.endpoint)],['Timed paths',px(f.path)],['Recorded shots',f.rows.length],['Goal',f.passed?'Passed':'Collecting']].map(([k,v])=>'<section><small>'+k+'</small><strong>'+v+'</strong></section>').join('')+
 '</div><p>Both averages must be below 10 px on 20 complete shots with one model. A wrong pocket or missed pot costs 1,500 px. Incomplete shots still contribute reliable tracks to training. Expand a shot for individual errors and the most helpful parameter perturbation, an estimate only.</p>'+
 (f.comparison?'<p>Combined loss on '+f.comparison.n+' paired shots in this block &middot; Active '+f.comparison.active.toFixed(1)+' &middot; Challenger '+f.comparison.candidate.toFixed(1)+' &middot; Lower is better. Includes timing, motion and pocket penalties.</p>':'')+
 f.rows.slice(-10).reverse().map(r=>'<details><summary>R'+r.revision+' &middot; '+r.known+'/'+r.total+' resolved &middot; '+px(r.endpoint)+' final &middot; '+px(r.path)+' path &middot; '+r.impacts.length+' impacts &middot; '+(r.eligible?'complete':'partial')+'</summary><p>'+ (r.change?html(r.change.key)+' '+r.change.delta+' reduced loss by '+r.change.gain.toFixed(1):'No clear sensitivity')+'</p>'+
 (maps.get(r.id)||'')+
 '<p>Mean speed error '+((r.speed||0)*1000).toFixed(1)+' px/s &middot; Mean deceleration error '+((r.decel||0)*1e6).toFixed(0)+' px/s&sup2;</p>'+
 r.impacts.map(e=>'<p>'+(e.wall?e.wall+' cushion, ball '+e.i:'Contact '+e.i+' / '+e.j)+' at '+Math.round(e.t)+' ms &middot; '+e.at.map(Math.round).join(', ')+' &middot; '+(e.delta==null?'No predicted match':px(e.delta)+' difference, '+Math.round(e.ms)+' ms timing offset')+'</p>').join('')+
 '<table><tr><th>Ball ID</th><th>Expected</th><th>Observed</th><th>Final</th><th>Path</th><th>Samples</th></tr>'+r.balls.map(b=>'<tr><td>'+b.i+'</td><td>'+(b.predicted?.map(Math.round).join(', ')??'Pocket '+b.predictedPocket)+'</td><td>'+(!b.ok?'Unknown':b.end?.map(Math.round).join(', ')??'Pocket '+b.pocket)+'</td><td>'+px(b.error)+'</td><td>'+px(b.path)+'</td><td>'+b.samples+'</td></tr>').join('')+'</table></details>').join('');
 const contest=p.league?'<h2>Physics candidates &middot; '+p.league.n+' / 20 new shots</h2><table><tr><th>Model</th><th>Paired</th><th>Cue error</th><th>Champion loss</th><th>Trial loss</th><th>Pot agreement gain</th></tr>'+
 p.league.scores.map(s=>'<tr><td>'+html(s.name)+'</td><td>'+s.n+'</td><td>'+px(s.n?s.candidate:null)+'</td><td>'+(s.tracked?(s.loss/s.tracked).toFixed(1):'-')+'</td><td>'+(s.tracked?(s.trialLoss/s.tracked).toFixed(1):'-')+'</td><td>'+s.potGain+'</td></tr>').join('')+
 '</table><p>All candidates face the same unseen shots. Lower loss is better. The previous winner was '+html(p.league.last?.name||'no change')+'.</p>':'';
 const src='<!doctype html><meta charset="utf-8"><script>setInterval(()=>{if(!document.querySelector("details[open]"))location.reload()},15000)</script><title>Pool Studio · Phone accuracy</title>'+
 '<style>body{background:#101419;color:#f6f5ee;font:15px Segoe UI,sans-serif;max-width:1050px;margin:5vh auto;padding:20px}div{display:flex;gap:14px}section{flex:1;background:#1b222a;border:1px solid #36424a;padding:20px;border-radius:12px}strong{display:block;font-size:26px;margin-top:8px}th,td{text-align:right;border-bottom:1px solid #343e49;padding:10px}td:nth-child(2){text-align:left}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}p,th,small{color:#aab8c5}h1{font-size:27px}.pass{color:#72ebca}a{color:#ffca71}</style>'+
 '<small>POOL STUDIO &nbsp; / &nbsp; PHONE CALIBRATION</small>'+contest+table+'<h1>Cue ball &nbsp;·&nbsp; Block '+Math.max(1,p.rounds.length)+'</h1><div>'+
 cards.map(([k,v])=>'<section><small>'+k+'</small><strong>'+v+'</strong></section>').join('')+
 '</div><p>Cue-only diagnostic. '+p.n+' of '+p.attempts+' non-break attempts measured. '+(p.rounds.some(r=>r.passed)?'Target reached.':'Target pending.')+'</p>'+
 '<h2>Same-shot comparison</h2><table><thead><tr><th>Experiment</th><th>Shots</th><th>Active mean</th><th>Trial mean</th><th>Trial under 10 px</th></tr></thead><tbody>'+paired+'</tbody></table><h2>Shot history</h2>'+
 '<table><thead><tr><th>Shot</th><th>Type</th><th>Predicted</th><th>Observed</th><th>Error</th><th>Challenger</th><th>Guide</th><th>Circle</th></tr></thead><tbody>'+rows+'</tbody></table>'+
 '<p>Latest 20 measured shots. Predictions are saved before release. Missing endpoints and unverified outcomes do not count. A false scratch costs 1,500 px. The circle column only includes predictions from a measured pre-shot contact circle.</p><small>Updated '+new Date().toLocaleString()+' · Refreshes every 15 seconds · <a href="Pool%20Table.html">Practice table</a></small>';
 fs.writeFileSync('../Pool Accuracy.html.tmp',src);fs.renameSync('../Pool Accuracy.html.tmp','../Pool Accuracy.html');
}
module.exports={render};

