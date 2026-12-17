"use strict";

const assert=require("node:assert/strict");
const fs=require("node:fs");
const {Worker,isMainThread,parentPort,workerData}=require("node:worker_threads");
const {interpret}=require("../financial-interpret.cjs");
const {bounds,split}=require("../chart-commands.cjs");

const count=Number(process.argv[2] || 10_000_000);
const leads=["","please ","kindly ","can you ","could you ","would you ","now ","then ","pls ","plz "];
const qualifiers=["its","their","its own","their own","the",""];
const averages=["average","avg","mean","avrg","avarage"];
const endings=["","?","!"," please"," thanks"];
const scopes=[""," it"," that"," this"," them"," the series"," both series"," all visible lines"," these data"," the current chart"];
const relative=[
  "relative to","relatve to","less","minus","compared to","compared with","as deviations from","difference from","vs"
];
const months=["January","February","March","April","May","June","July","August","September","October","November","December"];
const windows=[];
for (let start=0;start<312;start+=3) {
  for (const length of [6,12,19,24,36,43]) {
    const month=n=>[(2000+Math.floor(n/12)),n%12+1];
    const [aYear,aMonth]=month(start),[bYear,bMonth]=month(start+length);
    const period=[aYear+"-"+String(aMonth).padStart(2,"0"),bYear+"-"+String(bMonth).padStart(2,"0")];
    windows.push({period,named:months[aMonth-1]+" "+aYear+" through "+months[bMonth-1]+" "+bYear,
      iso:period.join(" to "),slash:(aMonth+"/"+aYear)+" to "+(bMonth+"/"+bYear)});
  }
}
for (let year=1970;year<=2023;year++) for (const length of [1,2,3,4]) {
  const end=year+length;
  windows.push({period:[year+"-01",end+"-12"],named:year+" through "+end,
    iso:year+(end%100>=1 && end%100<=12 ? "–" : "-")+String(end%100).padStart(2,"0"),slash:year+" to "+end});
}
const styles=["named","iso","slash"];
const families=[
  {name:"relative",weight:0.45,dimensions:[leads,["take","make","show","plot","express","display","put","tak"],
    scopes,relative,qualifiers,windows,styles,averages,endings],
  build([lead,verb,scope,relation,qualifier,window,style,average,end]) {
    return [lead+verb+scope+" "+relation+" "+(qualifier ? qualifier+" " : "")+window[style]+" "+average+end,
      {kind:"relative",period:window.period,count:scope.includes("both") ? 2 : undefined}];
  }},
  {name:"subtract",weight:0.25,dimensions:[leads,["subtract","substract","remove","take out","take off","deduct","strip out"],
    qualifiers,windows,styles,averages,[""," from it"," from all visible lines"," from both series"],endings],
  build([lead,verb,qualifier,window,style,average,scope,end]) {
    return [lead+verb+" "+(qualifier ? qualifier+" " : "")+window[style]+" "+average+scope+end,
      {kind:"relative",period:window.period,count:scope.includes("both") ? 2 : undefined}];
  }},
  {name:"center",weight:0.2,dimensions:[leads,["demean","de-mean","center","centre","recenter","recentre"],scopes,
    ["using","on","around","by","relative to","against","with"],qualifiers,windows,styles,averages,endings],
  build([lead,verb,scope,relation,qualifier,window,style,average,end]) {
    return [lead+verb+scope+" "+relation+" "+(qualifier ? qualifier+" " : "")+window[style]+" "+average+end,
      {kind:"relative",period:window.period,count:scope.includes("both") ? 2 : undefined}];
  }},
  {name:"benchmark",weight:0.1,dimensions:[leads,["add","draw","overlay","include","plot","show"],["its","their"],
    windows,styles,averages,endings],
  build([lead,verb,qualifier,window,style,average,end]) {
    return [lead+verb+" "+qualifier+" "+window[style]+" "+average+end,
      {kind:"benchmark",period:window.period,addToChart:true}];
  }},
];
const stride=65537;
const gcd=(a,b)=>b ? gcd(b,a%b) : a;

function run(family,start,end) {
  const {dimensions,build}=family;
  const possible=dimensions.reduce((size,column)=>size*column.length,1);
  assert(end<=possible && gcd(stride,possible)===1);
  let missed=0;
  const failures=[];
  for(let i=start;i<end;i++) {
    let position=i*stride%possible;
    const choices=dimensions.map(column=>{
      const value=column[position%column.length];
      position=Math.floor(position/column.length);
      return value;
    });
    const [prompt,expected]=build(choices);
    const requests=split(prompt);
    const actual=requests.length===1 && interpret(requests[0]);
    const period=actual?.period && bounds(actual.period);
    if (actual?.action==="overlay" && actual.allPlotted===true && !actual.series &&
        actual.kind===expected.kind && actual.count===expected.count && actual.addToChart===expected.addToChart &&
        period?.join()===expected.period.join()) continue;
    missed++;
    if (failures.length<12) failures.push({prompt,expected,actual});
  }
  return {tested:end-start,missed,failures};
}

async function main() {
  const stats={};
  const jobs=Number(process.env.CHART_GENIE_JOBS || 4);
  const total=families.map(family=>Math.floor(count*family.weight));
  total[0]+=count-total.reduce((a,b)=>a+b,0);
  const result=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:{i,jobs,total}});
    worker.once("message",resolve);
    worker.once("error",reject);
    worker.once("exit",code=>{if(code)reject(Error("Worker exit "+code));});
  })));
  for (const family of families) {
    const items=result.map(row=>row[family.name]);
    const tested=items.reduce((sum,item)=>sum+item.tested,0),missed=items.reduce((sum,item)=>sum+item.missed,0);
    stats[family.name]={tested,passed:tested-missed,missed,failures:items.flatMap(item=>item.failures).slice(0,24)};
    console.log(family.name,JSON.stringify({...stats[family.name],failures:stats[family.name].failures.slice(0,3)}));
  }
  assert.equal(Object.values(stats).reduce((sum,row)=>sum+row.tested,0),count);
  if (process.argv[3]) fs.writeFileSync(process.argv[3],JSON.stringify(stats,null,2)+"\n");
  if (Object.values(stats).some(row=>row.missed)) process.exitCode=1;
}
if (isMainThread) main().catch(error=>{console.error(error);process.exitCode=1;});
else {
  const {i,jobs,total}=workerData;
  parentPort.postMessage(Object.fromEntries(families.map((family,index)=>[family.name,
    run(family,Math.floor(total[index]*i/jobs),Math.floor(total[index]*(i+1)/jobs))])));
}
