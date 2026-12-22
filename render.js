const fs=require('node:fs');
module.exports=function render(){
 const cal=JSON.parse(fs.readFileSync('calibration.json'));
 const stats=JSON.parse(fs.readFileSync('sim-run.json'));
 const html=fs.readFileSync('viewer.html','utf8').replace('/*DATA*/null',()=>JSON.stringify({cal,stats}));
 fs.writeFileSync('../Pool Lab.html',html);
};
if(require.main===module)module.exports();
