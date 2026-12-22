'use strict';
// Positions in native screen pixels. Speed is expressed in simulation units.
const rails=[266,996,739,2245], holes=[[231,704],[1031,704],[212,1492],[1050,1492],[231,2280],[1031,2280]];
const tableLimits=rails;
const defaults={range:2000,exponent:1.75,rail:.79,bounce:.94,diameter:47,mouth:40,follow:0};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function rng(seed){
 let x=seed|0;
 return ()=>{x=(Math.imul(x,1664525)+1013904223)|0;return (x>>>0)/4294967296};
}
function simulate(input,shot,cfg=defaults,trace=false){
 const rails=cfg.bounds||tableLimits;
 const midY=cfg.midY??1492;
 const n=input.length,balls=input.map(b=>[b[0],b[1],b[2],0,0,-1]);
 const q=balls.findIndex(b=>b[2]==='cue');
 if(q<0||!Number.isFinite(shot.angle)||!(shot.pull>0))throw Error('Missing cue or invalid shot');
 // Below transition speed k, rolling drag scales with speed. Distance to
 // rest is k*v below k and (v²+k²)/2 above k. k=0 is the legacy model.
 const k=cfg.transition||0,range=cfg.range*(shot.pull/260)**cfg.exponent;
 let speed=range<k*k?range/k:Math.sqrt(2*range-k*k);
 // Empirical law in native pixels and milliseconds. Drag is integrated
 // by midpoint velocity with a measured low-speed stopping threshold.
 const law=cfg.drag,unit=cfg.msUnit||39;
 if(law)speed=unit*(law.offset+law.gain*(shot.pull/260)**law.curve);
 if(law?.drawSlope&&shot.draw>0){
  const visual=unit*(law.drawOffset+law.drawSlope*shot.draw);
  if(Math.abs(visual-speed)<.15*speed)speed=visual;
 }
 const mark=cfg.markerWeight&&shot.marker;
 const angle=mark?Math.atan2(mark[1]-balls[q][1],mark[0]-balls[q][0]):shot.angle+(cfg.bias||0)+(cfg.guideWeight||0)*(shot.guideDelta||0);
 balls[q][3]=speed*Math.cos(angle);balls[q][4]=speed*Math.sin(angle);
 const events=[],frames=[],sunk=[],D=cfg.diameter,side=shot.side||0;
 let first=-1,railsHit=0,t=0,next=0,steps=0,railAfter=false;
 const whole=cfg.tableHz===90,precise=whole||!!cfg.precise;
 const tick=whole?1000/90:cfg.sideTick;
 // At each tick all bodies share one clock. Swept modes partition a tick
 // at impact without moving the next boundary or delaying a second hit.
 let stepIndex=0;
 // Approximate residual sidespin as a signed rim speed in the local
 // tangent (-ny,nx). The next cushion sees the remaining slip.
 const repeated=whole&&cfg.returnAngle?balls.map(()=>0):null;
 const spin=whole&&cfg.spinMemory?balls.map(()=>[0,0]):null;
 function tangential(i,b,nx,ny,vn,grip,slide){
  const vt=b[4]*nx-b[3]*ny;
  const [rim,time]=spin[i],elapsed=(t-time)*unit;
  const remaining=cfg.spinDecel!=null?
   Math.sign(rim)*Math.max(0,Math.abs(rim)-cfg.spinDecel*unit*elapsed/1000):
   rim*Math.exp(-elapsed/(cfg.spinMs||650));
  const slip=vt-remaining;
  const drag=Math.sign(slip)*Math.min(Math.abs(slip)*(1-slide),grip*Math.abs(vn));
  spin[i]=[remaining+cfg.spinMemory*drag,t];
  b[3]+=ny*drag;b[4]-=nx*drag;
 }
 function sample(){frames.push([+t.toFixed(4),balls.map(b=>b[5]<0?(precise?b.slice(0,2):[Math.round(b[0]),Math.round(b[1])]):null)])}
 while(speed>.001 && steps++<(precise?30000:9000)){
  if(trace && t>=next){sample();next=t+(precise?.18:.42)}
  if(cfg.maxMs&&t*unit>=cfg.maxMs)break;
  let dt=Math.min(.65,5/speed);

  if(whole&&t*unit>=stepIndex*tick-1e-7)stepIndex++;
  const nextTick=whole?stepIndex*tick/unit:tick?(Math.floor(t*unit/tick+1e-8)+1)*tick/unit:Infinity;
  if(whole)dt=nextTick-t;
  else if(tick&&(!cfg.sideNose||balls.some(a=>a[5]<0&&(a[3]||a[4])&&Math.abs(a[1]-midY)<95&&
      (a[0]<rails[0]+15||a[0]>rails[1]-15))))dt=Math.min(dt,nextTick-t);
  // Split a step at the first swept circle or cushion contact. Re-evaluate
  // velocities after impact, including in a tightly packed break.
  const sweepBalls=!whole||cfg.ballMode==='swept'||(cfg.ballMode==='guide'&&first<0);
  const sweepRails=!whole||cfg.railMode==='swept'||(cfg.railMode==='guide'&&first<0);
  if(precise&&(sweepBalls||sweepRails)){
   if(whole)dt=Math.min(dt,5/speed);
   for(let i=0;i<n;i++){
    const [x,y,,vx,vy,pocket]=balls[i];
    if(pocket>=0||(!vx&&!vy))continue;
    if(sweepRails&&cfg.splitRails){
     if(cfg.jaws){
      const offset=Math.min(x-rails[0],rails[1]-x),end=Math.min(y-rails[2],rails[3]-y);
      if((!tick&&offset<6&&Math.abs(y-midY)<65)||(!(whole&&cfg.tickCorners)&&offset<65&&end<65&&Math.min(offset,end)<6)){
       dt=Math.min(dt,.1/Math.hypot(vx,vy));
      }
     }
     // Stop at the boundary once. Past it the rounded pocket nose has
     // its own collision geometry, so allow free motion through the gap.
     if(vx){const h=((vx>0?rails[1]:rails[0])-x)/vx;if(h>0)dt=Math.min(dt,h+.0001)}
     if(vy){const h=((vy>0?rails[3]:rails[2])-y)/vy;if(h>0)dt=Math.min(dt,h+.0001)}
    }
    if(sweepRails&&vx&&!cfg.jaws)dt=Math.min(dt,Math.max(0,((vx>0?rails[1]:rails[0])-x)/vx)+.0001);
    if(sweepRails&&vy&&!cfg.jaws)dt=Math.min(dt,Math.max(0,((vy>0?rails[3]:rails[2])-y)/vy)+.0001);
    if(!sweepBalls)continue;
    for(let j=0;j<n;j++){
     const b=balls[j];
     if(i===j||b[5]>=0||Math.abs(b[0]-x)>D+10||Math.abs(b[1]-y)>D+10)continue;
     const dx=b[0]-x,dy=b[1]-y,u=vx-b[3],v=vy-b[4],dot=dx*u+dy*v;
     if(dot<=0)continue;
     const gap=dx*dx+dy*dy-D*D,disc=dot*dot-gap*(u*u+v*v);
     if(disc>=0)dt=Math.min(dt,Math.max(0,gap/(dot+Math.sqrt(disc)))+.0001);
    }
   }
  }
  t+=dt;
  for(let i=0;i<n;i++){
   const b=balls[i];if(b[5]>=0)continue;
   let vx=b[3],vy=b[4];
   if(!vx&&!vy)continue;
   const v=Math.sqrt(vx*vx+vy*vy);
   let h=Math.min(dt,v),f=h*(1-h/(2*v));
   if(law){
    const u=v/unit,ms=dt*unit;
    const mid=u-.5*ms*u/(law.A+law.B*u+(law.C||0)*u*u);
    const dv=ms*mid/(law.A+law.B*mid+(law.C||0)*mid*mid);
    const fraction=Math.min(1,Math.max(0,(u-law.stop)/dv));
    f=dt*fraction*(1-.5*fraction*dv/u);
    h=fraction<1?v:dv*unit;
   }else if(k&&v-dt<k){
    const u=Math.min(v,k),linear=v-u;
    const w=u*Math.exp(-(dt-linear)/k);
    h=v-(w*k<.15?0:w);
    f=(linear*(v+u)*.5+k*(u-w))/v;
   }
   b[0]+=vx*f;b[1]+=vy*f;
   b[3]*=1-h/v;b[4]*=1-h/v;
   const x=b[0],y=b[1];
   const lr=x<rails[0]||x>rails[1],ud=y<rails[2]||y>rails[3];
   // Independent side faces reconstructed from the visible cushion ends.
   // Test both tips even when the centre moves beyond the nominal rail.
   const lip=cfg.sideNose;
   if(lip&&Math.abs(y-midY)<lip.span+lip.radius+2&&
      (x<lip.xL+lip.radius+1||x>lip.xR-lip.radius-1)){
    if(tick&&t<nextTick-1e-8)continue;
    const right=x>631,sx=right?1:-1,sy=y>midY?1:-1;
    const face=right?lip.xR:lip.xL,dx=x-face;
    const along=Math.abs(y-midY);
    const dy=sy*Math.min(0,along-lip.span);
    const len=Math.hypot(dx,dy);
    if(dx*sx+lip.radius>=cfg.sideDepth){
     b[5]=right?3:2;b[3]=b[4]=0;sunk.push(i);continue;
    }
    if(len<lip.radius&&len>0){
     const nx=dx/len,ny=dy/len,vn=b[3]*nx+b[4]*ny;
     const push=lip.push*(lip.radius-len);
     b[0]+=push*nx;b[1]+=push*ny;
     if(vn<0){
      const incoming=b.slice(3,5);
      const keep=Math.max(cfg.slide,1-lip.grip*Math.abs(vn/(b[3]*ny-b[4]*nx)));
      if(spin){
         tangential(i,b,nx,ny,vn,lip.grip,cfg.slide);
         b[3]-=(1+lip.elasticity)*vn*nx;b[4]-=(1+lip.elasticity)*vn*ny;
        }else{
        b[3]=keep*b[3]-(keep+lip.elasticity)*vn*nx;
      b[4]=keep*b[4]-(keep+lip.elasticity)*vn*ny;}
      if(repeated)repeated[i]++;
      if(trace)events.push({t,i,wall:dy?'jaw':right?'right':'left',at:b.slice(0,2),incoming,outgoing:b.slice(3,5)});
      railsHit++;if(first>=0)railAfter=true;
     }
    }
    continue;
   }
   if(whole&&!sweepRails&&t<nextTick-1e-8)continue;
   if(lr||ud){
    const right=x>631,low=y>midY;
    const corner=Math.min(x-rails[0],rails[1]-x)+Math.min(y-rails[2],rails[3]-y);
    // Rounded cushion noses in ball-centre space. Crossing the nominal rail
    // inside an opening is not a pot until the ball reaches the throat.
    if(cfg.jaws){
     const {radius,sideGap,cornerGap,elasticity,depth}=cfg.jaws;
     const sx=right?1:-1,sy=low?1:-1;
     const dx=(x-rails[right?1:0])*sx,dy=(y-rails[low?3:2])*sy;
     const middle=lr&&Math.abs(y-midY)<sideGap+radius;
     if(middle&&tick&&t<nextTick-1e-8)continue;
     const tips=cfg.cornerTips;
     const useLip=tips&&!middle;
     const endY=useLip?tips[right?1:0].ends[low?3:0]:0;
     const endX=useLip?tips[low?3:2].ends[right?1:0]:0;
     const open=useLip?((lr&&(y-endY)*sy>0)||(ud&&(x-endX)*sx>0)):middle||(lr&&-dy<cornerGap+radius)||(ud&&-dx<cornerGap+radius);
     if(open){
      if(whole&&cfg.tickCorners&&t<nextTick-1e-8)continue;
      const throat=middle?dx:(dx+dy)*Math.SQRT1_2;
      if(throat>=(middle?(cfg.sideDepth??depth):depth) || (throat>0&&v<.3) || (cfg.splitRails&&Math.max(dx,dy)>2*radius)){
       b[5]=(middle?2:low?4:0)+Number(right);
       b[3]=b[4]=0;sunk.push(i);continue;
      }
      const horizontal=middle||dx>=dy;
      const along=middle?Math.abs(y-midY):horizontal?-dy:-dx;
      const normal=useLip?(horizontal?(x-tips[right?1:0].x)*sx:(y-tips[low?3:2].y)*sy):(horizontal?dx:dy)-radius;
      const offset=useLip?(horizontal?(endY-y)*sy:(endX-x)*sx):along-(middle?sideGap:cornerGap)-radius;
      const d=Math.hypot(normal,offset);
      if(d<radius&&d>0){
       let nx=sx*(horizontal?normal:-offset)/d;
       let ny=sy*(middle?offset:horizontal?-offset:normal)/d;
       b[0]+=nx*(radius-d+.001);b[1]+=ny*(radius-d+.001);
       if(middle&&cfg.jawLag){
        const vv=b[3]*b[3]+b[4]*b[4],dot=b[3]*nx+b[4]*ny;
        // Project the contact normal to a delayed solver tick, keeping
        // penetration correction at the original swept surface.
        if(dot<0){
         const tau=Math.min(cfg.jawLag/unit,-.85*d*dot/vv);
         const u=d*nx+tau*b[3],w=d*ny+tau*b[4],len=Math.hypot(u,w);
         nx=u/len;ny=w/len;
        }
       }
       const vn=b[3]*nx+b[4]*ny;
       if(vn<0){
        const incoming=b.slice(3,5);
        // The circular nose joins the straight rubber tangentially. Blend
        // material coefficients so crossing the seam cannot change speed abruptly.
        const blend=cfg.smoothJaw?Math.min(1,Math.abs(offset)/radius):1;
        const wall=horizontal?(right?'right':'left'):(low?'bottom':'top');
        const e=elasticity*blend+(1-blend)*(cfg[wall]??cfg.rail);
        const grip=(cfg.jawGrip||0)*blend+(1-blend)*(cfg.grip||0);
        const keep=grip?Math.max(cfg.slide,1-grip*Math.abs(vn/(b[3]*ny-b[4]*nx))):1;
        if(spin){
         tangential(i,b,nx,ny,vn,grip,cfg.slide);
         b[3]-=(1+e)*vn*nx;b[4]-=(1+e)*vn*ny;
        }else{
        b[3]=keep*b[3]-(keep+e)*vn*nx;b[4]=keep*b[4]-(keep+e)*vn*ny;}
        if(repeated)repeated[i]++;
        if(trace)events.push({t,i,wall:'jaw',at:b.slice(0,2),incoming,outgoing:b.slice(3,5)});
        railsHit++;if(first>=0)railAfter=true;
       }
      }
      continue;
     }
    }else if(corner<cfg.mouth || (lr&&Math.abs(y-midY)<cfg.mouth*.86)){
     b[5]=(corner<cfg.mouth?(low?4:0):2)+Number(right);
     b[3]=b[4]=0;sunk.push(i);continue;
    }
    // At a glancing strike the normal impulse can only remove a limited
    // amount of tangential velocity. Keep the old response for older fits.
    const tangent=(v,normal)=>cfg.grip==null||!v?(cfg.slide??1):
      Math.max(cfg.slide??1,1-cfg.grip*Math.abs(normal/v));
    const wall=lr?(right?'right':'left'):(low?'bottom':'top');
    const rebound=cfg[wall]??cfg.rail;
    const incoming=trace||repeated?b.slice(3,5):null;
    const residual=whole&&!sweepRails?(cfg.railResidual??0)*rebound:0;
    if(lr){const face=right?rails[1]:rails[0];b[0]=face+(face-x)*residual;if(spin)tangential(i,b,right?-1:1,0,b[3],cfg.grip,cfg.slide);else b[4]*=tangent(b[4],b[3]);b[3]*=-rebound;if(i===q)b[4]+=side*Math.abs(b[3])*(right?1:-1)}
    if(ud){const face=low?rails[3]:rails[2];b[1]=face+(face-y)*residual;if(spin)tangential(i,b,0,low?-1:1,b[4],cfg.grip,cfg.slide);else b[3]*=tangent(b[3],b[4]);b[4]*=-rebound;if(i===q)b[3]+=side*Math.abs(b[4])*(low?-1:1)}
    // Local angle estimates use speed ratios. Preserve the separately
    // calibrated rebound speed so a direction update cannot add energy.
    if(repeated&&repeated[i]++>0&&!side&&lr!==ud){
     const {normal,grip,slide}=cfg.returnAngle;
     const j=lr?0:1,k=1-j;
     const vn=-normal*incoming[j],vt=Math.sign(incoming[k])*Math.max(
      slide*Math.abs(incoming[k]),Math.abs(incoming[k])-grip*Math.abs(incoming[j]));
     const common=Math.hypot(b[3],b[4])/(Math.hypot(vn,vt)||1);
     const ratio=cfg.returnAngle.scale==='normal'?rebound/normal:
      cfg.returnAngle.scale==='measured'?1:common;
     b[3+j]=vn*ratio;b[3+k]=vt*ratio;
    }
    if(trace)events.push({t,i,wall,at:b.slice(0,2),incoming,outgoing:b.slice(3,5)});
    railsHit++;if(first>=0)railAfter=true;
   }
  }
  if(sweepBalls||t>=nextTick-1e-8){
  // Resolve only approaching contacts. A second pass handles a packed rack.
  for(let pass=0;pass<2;pass++){
   let contacts=0;
   for(let i=0;i<n;i++){
    const a=balls[i];if(a[5]>=0||(!a[3]&&!a[4]))continue;
    for(let j=0;j<n;j++){
     if(i===j)continue;
     const b=balls[j];if(b[5]>=0||(j<i&&(b[3]||b[4])))continue;
     let x=b[0]-a[0];if(x>D||x< -D)continue;
     let y=b[1]-a[1],r=x*x+y*y;if(r>D*D||r<.0001)continue;
     const d=Math.sqrt(r);x/=d;y/=d;
     if(mark&&first<0&&(i===q||j===q)&&dist(mark,balls[q])<12){
      const target=i===q?b:a,sign=i===q?1:-1;
      const span=dist(mark,target);
      if(span>41&&span<51){
       const w=cfg.markerWeight;
       x=(1-w)*x+w*sign*(target[0]-mark[0])/span;
       y=(1-w)*y+w*sign*(target[1]-mark[1])/span;
       if(cfg.readGuide&&Number.isFinite(shot.contactAngle)){
        x=sign*Math.cos(shot.contactAngle);y=sign*Math.sin(shot.contactAngle);
       }
       const scale=Math.hypot(x,y);x/=scale;y/=scale;
      }
     }
     // Approximate a discrete contact check by projecting the normal to
     // the middle of the next update. Cap at closest approach so a grazing
     // pair cannot turn into a separating pair. Keep the swept entry time.
     if(sweepBalls&&first>=0&&(cfg.contactLag||cfg.tickNormal)){
      const vx=a[3]-b[3],vy=a[4]-b[4];
      const lag=Math.min(whole&&cfg.tickNormal?Math.max(0,nextTick-t):cfg.contactLag/unit,.85*d*(x*vx+y*vy)/(vx*vx+vy*vy||1));
      if(lag>0){
       x=x*d-lag*vx;y=y*d-lag*vy;
       const length=Math.hypot(x,y);x/=length;y/=length;
      }
     }
     const closing=(a[3]-b[3])*x+(a[4]-b[4])*y;
     if(closing<=.00001)continue;
     if(trace)events.push({t,i,j,at:a.slice(0,2),other:b.slice(0,2)});
     contacts++;
     const push=(D-d)/2*(whole&&!sweepBalls?(cfg.separation??1):1);
     let transfer=closing;
     // Near-simultaneous impacts. Average the normal component over the
     // restitution interval for a glancing strike into a cushion.
     if(cfg.coupled&&first<0&&i===q){
      const vx=a[3],vy=a[4],tx=vx?(rails[vx>0?1:0]-a[0])/vx:Infinity,ty=vy?(rails[vy>0?3:2]-a[1])/vy:Infinity;
      const axis=tx<ty?0:1,lag=Math.min(tx,ty)*unit;
      const component=axis===0?vx*x:vy*y;
      if(lag>=0&&lag<cfg.coupled&&component<0&&Math.abs(axis?y:x)<.4){
       const restitution=axis?(vy>0?cfg.bottom:cfg.top):(vx>0?cfg.right:cfg.left);
       transfer-=component*(1+(restitution??cfg.rail))*.5;
      }
     }
     const imp=transfer*(1+cfg.bounce)*.5;
     a[0]-=push*x;a[1]-=push*y;b[0]+=push*x;b[1]+=push*y;
     a[3]-=imp*x;a[4]-=imp*y;b[3]+=imp*x;b[4]+=imp*y;
     if(first<0&&(i===q||j===q)){
      first=i===q?j:i;
      const english=transfer*(cfg.follow+(shot.top||0)*(precise?Math.exp(-t/36):1))*(i===q?1:-1);
      balls[q][3]+=x*english;balls[q][4]+=y*english;
     }
    }
   }
   if(!contacts)break;
  }
  }
  speed=0;
  for(const b of balls)speed=Math.max(speed,b[3]*b[3]+b[4]*b[4]);
  speed=Math.sqrt(speed);
 }
 if(trace)sample();
 return {balls,sunk,first,railsHit,railAfter,scratch:balls[q][5]>=0,cue:balls[q].slice(0,2),frames,events,steps};
}
module.exports={simulate,defaults,rng,dist,holes,rails};
