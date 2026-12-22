'use strict';
const fs=require('fs');
const data={...require('./table-id.json'),...require('./clock-validation.json'),corners:require('./corner-check.json')};
const html=fs.readFileSync('clock_report.html','utf8').replace('/*DATA*/null',()=>JSON.stringify(data));
fs.writeFileSync('../Pool Geometry and Timing.html',html);

