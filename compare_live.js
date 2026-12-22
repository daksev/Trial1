'use strict';
// Paired simulator comparison on camera boards. Never writes to the shot log.
const {execFileSync}=require('node:child_process');
const {select}=require('./live');
const {simulate,rng,defaults}=require('./physics');
const {inspect,options}=require('./arena');
const rows=JSON.parse(execFileSync('python',['-c',`
import player as p
p.random.seed(123)
p.engine=lambda args,data:data
rows=[]
records=p.history()
for i,r in enumerate(records):
    if r['event']!='attempt' or r['key']=='break':continue
    decision=p.choose(r['before'],records[:i],simulate=True)
    if decision:rows.append(decision)
print(p.json.dumps(rows))
`],{encoding:'utf8'}));
const active=require('./live-physics.json').active;
const summaries=[0,1].map(()=>({pots:0,fouls:0,next:0,scratches:0,n:0}));
let changes=0;
for(const row of rows){
 const plans=[select(row,true),select(row)];
 if(!plans.every(Boolean))continue;
 if(plans[0].pull!==plans[1].pull||String(plans[0].aim)!==String(plans[1].aim))changes++;
 const {cue,balls,kind}=row.board;
 const random=rng(1387+summaries[0].n);
 for(let i=0;i<80;i++){
  const cfg=i%2?active:defaults;
  const env={...cfg,rail:cfg.rail+.08*(random()-.5),range:cfg.range*(.86+.28*random()),diameter:cfg.diameter+1.6*(random()-.5),mouth:cfg.mouth+8*(random()-.5)};
  const bias=(random()+random()-1)*.012,power=.96+.08*random();
  plans.forEach(({aim,pull},j)=>{
   const s=summaries[j];
   const o=simulate(balls,{angle:Math.atan2(aim[1]-cue[1],aim[0]-cue[0])+bias,pull:pull*power},env);
   const r=inspect(o,kind);
   s.n++;s.fouls+=+r.foul;s.scratches+=+o.scratch;
   if(!r.continueTurn||(r.black&&kind!=='black'))return;
   s.pots++;
   if(r.black)return;
   const rest=o.balls.filter(b=>b[5]<0).sort((a,b)=>Number(b[2]==='cue')-Number(a[2]==='cue'));
   const group=kind==='open'?balls[r.made[0]][2]:kind;
   const next=options(rest,rest.some(b=>b[2]===group)?group:'black')[0];
   if(next?.cost<3)s.next++;
  });
 }
}
console.log({boards:rows.length,changes,original:summaries[0],updated:summaries[1]});
