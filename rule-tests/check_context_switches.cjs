"use strict";

const assert=require("node:assert/strict");
const fs=require("node:fs");
const {Worker,isMainThread,workerData,parentPort}=require("node:worker_threads");
const {interpret}=require("../financial-interpret.cjs");
const {split}=require("../chart-commands.cjs");

const scenarios=[];
function basket(request,ids,target) {
  scenarios.push({request,initial:"compare",ids,target,followup:"switchInflationBasket"});
}
for(const [request,ids,target] of [
  ["headline vs core CPI",["cpi","core_cpi"],"pce"],
  ["core vs overall CPI inflation",["core_cpi","cpi"],"pce"],
  ["headline vs core PCE",["headline","core"],"cpi"],
  ["underlying vs all items PCE inflation",["core","headline"],"cpi"],
  ["used vs new car inflation",["pce_detail_price_12","pce_detail_price_5"],"cpi"],
  ["new vs used car inflation",["pce_detail_price_5","pce_detail_price_12"],"cpi"],
  ["used vs new car CPI inflation",["cpi_detail_seta02","cpi_detail_ss45011"],"pce"],
  ["new vs used vehicles CPI inflation",["cpi_detail_seta01","cpi_detail_seta02"],"pce"],
  ["brand new vs pre-owned motor vehicles prices",["pce_detail_price_5","pce_detail_price_12"],"cpi"],
  ["secondhand vs new autos CPI prices",["cpi_detail_seta02","cpi_detail_ss45011"],"pce"],
]) basket(request,ids,target);
function labor(request,initial,groups,measure,target) {
  scenarios.push({request,initial,groups,measure,target,followup:"switchLaborMeasure"});
}
const college="bachelor's degree or higher", highSchool="high school no college";
for(const [request,groups,measure,target] of [
  ["college vs high school unemployment",[college,highSchool],"unemployment","employment"],
  ["high school vs college employment",[highSchool,college],"employment","unemployment"],
  ["college vs some college employment",[college,"some college or associate degree"],"employment","unemployment"],
  ["men vs women employment",["men","women"],"employment","wages"],
  ["female vs male wage growth",["women","men"],"wages","employment"],
  ["male vs female pay",["men","women"],"wages","unemployment"],
  ["men wages vs women",["men","women"],"wages","employment"],
  ["young vs older employment",["ages 16-24","age 55+"],"employment","unemployment"],
  ["youth vs prime age unemployment",["ages 16-24","prime age"],"unemployment","employment"],
  ["prime age compared with youth wages",["prime age","ages 16-24"],"wages","employment"],
  ["prime age vs 55 and older participation",["prime age","age 55+"],"participation","unemployment"],
  ["black vs white unemployment",["black","white"],"unemployment","employment"],
  ["white vs black employment",["white","black"],"employment","unemployment"],
  ["full time vs part time employment",["full-time workers","part-time workers"],"employment","wages"],
  ["part time vs full time wage growth",["part-time workers","full-time workers"],"wages","employment"],
]) labor(request,"demographics",groups,measure,target);
for(const [request,groups,measure,target] of [
  ["manufacturing vs construction employment",["manufacturing","construction"],"employment","wages"],
  ["manufacturing employment vs construction",["manufacturing","construction"],"employment","wages"],
  ["construction alongside manufacturing wages",["construction","manufacturing"],"wages","employment"],
  ["information vs financial services wages",["information","financial activities"],"wages","employment"],
  ["financial activities vs information jobs",["financial activities","information"],"employment","wages"],
  ["payrolls for construction vs manufacturing",["construction","manufacturing"],"employment","wages"],
]) labor(request,"industry",groups,measure,target);

const starts=["","show ","show me ","chart ","graph ","plot ","pls plot ","shwo ","please compare ","can u show ","could you plot ","let me see "];
const polite=["","please ","pls ","can you ","could you ","would u " ];
const edits=["change to ","switch to ","change the chart to ","switch it to ","convert this to ","move the series to ",
  "use ","i wanted that in ","i meant it in ","i want this as ","make it ","in "];
const responses=polite.flatMap(prefix=>edits.flatMap(edit=>[""," instead"].flatMap(suffix=>["","?","!"].map(end=>({prefix,edit,suffix,end})))));
const month=i=>(1994+Math.floor(i/12))+"-"+String(i%12+1).padStart(2,"0");
const windows=[null,...Array.from({length:144},(_,i)=>[month(i*2),month(i*2+24+i%48)])];
const capacity=scenarios.length*starts.length*responses.length*windows.length;
const stride=65537;
const gcd=(a,b)=>b?gcd(b,a%b):a;
assert.equal(gcd(stride,capacity),1);

function run(start,end) {
  assert(end<=capacity);
  let initialFailures=0,followupFailures=0;
  const samples=[];
  const totals={basket:0,labor:0};
  const parse=text=>{const parts=split(text);return parts.length===1 && interpret(parts[0]);};
  for(let i=start;i<end;i++) {
    let key=i*stride%capacity;
    const scenario=scenarios[key%scenarios.length];key=Math.floor(key/scenarios.length);
    const lead=starts[key%starts.length];key=Math.floor(key/starts.length);
    const dates=windows[key%windows.length];key=Math.floor(key/windows.length);
    const response=responses[key%responses.length];
    const setup=lead+scenario.request+(dates ? " from "+dates.join(" to ") : "");
    const initial=parse(setup);
    const basketSwitch=scenario.followup==="switchInflationBasket";
    totals[basketSwitch?"basket":"labor"]++;
    const target=basketSwitch ? scenario.target.toUpperCase() : scenario.target;
    const followup=response.prefix+response.edit+target+response.suffix+response.end;
    const edit=parse(followup);
    const validInitial=initial?.action===scenario.initial && initial.period?.join()===dates?.join() &&
      (basketSwitch ? [initial.series,initial.other].join()===scenario.ids.map(id=>"["+id+"]").join() :
       (initial.groups || initial.sectors)?.join()===scenario.groups.join() && initial.measure===scenario.measure);
    const validEdit=edit?.action===scenario.followup && (edit.basket || edit.measure)===scenario.target;
    if (!validInitial) initialFailures++;
    if (!validEdit) followupFailures++;
    if ((!validInitial || !validEdit) && samples.length<12)
      samples.push({setup,followup,expected:scenario,initial,edit});
  }
  return {conversations:end-start,initialFailures,followupFailures,samples,totals};
}

async function main() {
  const requests=Number(process.argv[2] || 2411056),jobs=Number(process.env.CHART_GENIE_JOBS || 10);
  assert.equal(requests%2,0);
  const count=requests/2;
  const rows=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:{start:Math.floor(i*count/jobs),end:Math.floor((i+1)*count/jobs)}});
    worker.once("message",resolve);
    worker.once("error",reject);
    worker.once("exit",code=>{if(code)reject(Error("Worker exit "+code));});
  })));
  const sum=key=>rows.reduce((n,row)=>n+row[key],0);
  const result={tested:2*sum("conversations"),conversations:sum("conversations"),basket:rows.reduce((n,row)=>n+row.totals.basket,0),
    labor:rows.reduce((n,row)=>n+row.totals.labor,0),initialFailures:sum("initialFailures"),followupFailures:sum("followupFailures"),
    samples:rows.flatMap(row=>row.samples).slice(0,20)};
  assert.equal(result.tested,requests);
  if(process.argv[3]) fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2)+"\n");
  console.log(JSON.stringify(result,null,2));
  if(result.initialFailures || result.followupFailures) process.exitCode=1;
}

if(isMainThread) main().catch(error=>{console.error(error);process.exitCode=1;});
else parentPort.postMessage(run(workerData.start,workerData.end));
