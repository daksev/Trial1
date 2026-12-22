'use strict';
const {simulate,holes}=require('./physics');
function overlays(ids){
 const selected=new Set(ids),maps=new Map();
 for(const r of require('./calibrate').recordings(true)){
  if(!selected.has(r.id)||!r.frozen||!r.tracks)continue;
  const frames=simulate(r.input,r.shot,r.frozen,true).frames;
  const pt=p=>[Math.round(p[1]-675),Math.round(1050-p[0])];
  const line=(path,c,dash)=>'<polyline points="'+path.map(p=>pt(p).join(',')).join(' ')+'" fill="none" stroke="'+c+'" stroke-width="5" stroke-dasharray="'+dash+'"/>';
  let drawing='<svg role="img" aria-label="Measured and predicted pool ball paths" viewBox="0 0 1640 840" style="width:100%;max-height:420px;background:#113d38;border-radius:12px"><rect x="64" y="54" width="1506" height="730" rx="8" fill="none" stroke="#719a90" stroke-width="3"/>';
  for(const h of holes){
   const [x,y]=pt(h);
   drawing+='<circle cx="'+x+'" cy="'+y+'" r="36" fill="#101419"/>';
  }
  r.tracks.rows.forEach((b,i)=>{
   const [x,y]=pt(r.input[i]);
   drawing+=line(frames.map(f=>f[1][i]).filter(Boolean),'#ffbd67','13 8');
   if(!b.uncertain)drawing+=line(b.path.map(p=>p.slice(1)),'#74f5d2','none');
   drawing+='<circle cx="'+x+'" cy="'+y+'" r="21" fill="#15232b" stroke="#cfdddf" stroke-width="2"/><text x="'+x+'" y="'+(y+9)+'" text-anchor="middle" fill="#fff" font-size="26">'+i+'</text>';
  });
  maps.set(r.id,'<p><span style="color:#74f5d2">Measured</span> &nbsp; <span style="color:#ffbd67">Predicted (dashed)</span> &nbsp; Numbers mark initial positions. Lines join available samples.</p>'+drawing+'</svg>');
 }
 return maps;
}
module.exports={overlays};
