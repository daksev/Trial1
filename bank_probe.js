'use strict';
// A direct cue approach avoids magnification of the aiming error at a cut.
const fs=require('fs'),{simulate,dist}=require('./physics');
const cfg={...require('./cushion').prior,midY:1493,jaws:require('./archive-cushion.json').best,
 jawGrip:require('./archive-cushion.json').best.grip,bias:0};
function bank(s,rejected){
 // The hollow aim ring can be detected as a coloured object at the rail.
 s={...s,balls:s.balls.filter(b=>b[2]==='cue'||Math.min(b[0]-264,996-b[0],b[1]-739,2246-b[1])>5||b[3]>.3)};
 const q=s.balls.find(b=>b[2]==='cue');
 if(!q||s.kind==='black')return null;
 const choices=[];
 for(const x of [264,996])for(const sign of [-1,1])for(let gap=34;gap<=49;gap++){
  const aim=[x,1493+gap*sign];
  if(rejected.some(r=>dist(r,aim)<4)||dist(q,aim)<180||Math.abs(q[0]-x)<.42*dist(q,aim))continue;
  const angle=Math.atan2(aim[1]-q[1],x-q[0]);
  for(const pull of [Math.round(132+.225*dist(q,aim)),Math.min(470,Math.round(291+.2*dist(q,aim)))]){
  const o=simulate(s.balls,{angle,pull},cfg,true);
  const a=o.events[0],b=o.events[1],target=s.balls[o.first];
  if(!a||a.wall!=='jaw'||!b||o.scratch||!o.railAfter&&!o.sunk.length||!target||o.sunk.some(i=>s.balls[i][2]==='black'))continue;
  if(target[2]==='black'||s.kind!=='open'&&s.kind!==target[2]||dist(a.at,b.at)<125)continue;
  choices.push({key:'kick',target:target.slice(0,2),aim,pocket:null,pull,offset:0,approach:aim,
   cost:pull/500+(b.j==null?.6:0)+Math.abs(gap-41)*.05+dist(q,aim)/1200-.5*o.sunk.includes(o.first)});
  }
 }
 return choices.sort((a,b)=>a.cost-b.cost)[0]||null;
}
if(require.main===module)console.log(JSON.stringify(bank(...JSON.parse(fs.readFileSync(0,'utf8')))));
module.exports=bank;
