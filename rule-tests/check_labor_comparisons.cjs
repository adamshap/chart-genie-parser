"use strict";

const assert=require("node:assert/strict");
const fs=require("node:fs");
const {Worker,isMainThread,workerData,parentPort}=require("node:worker_threads");
const {interpret}=require("../financial-interpret.cjs");
const {split}=require("../chart-commands.cjs");

const cases=[];
function makeCases(action,groups,measures) {
  for (const [left,aliases] of groups) for (const [right,variants] of groups) {
    if (left===right) continue;
    for (const a of aliases) for (const b of variants) for (const [measure,labels] of measures) for (const label of labels) {
      cases.push({a,b,label,action,left,right,measure});
    }
  }
}
const schooling=[["bachelor's degree or higher",["college","college grads","college educated","bachelors degree"]],
  ["high school no college",["high school","high school diploma","high school only"]],
  ["some college or associate degree",["some college","some college no bachelors"]],
  ["less than high school",["less than high school","no high school diploma","high school dropouts"]]];
const ages=[["ages 16-24",["youth","young","younger workers","16-24","young adults"]],
  ["prime age",["prime age","prime-age","25-54","prime age workers"]],["age 55+",["older","older workers","age 55+","55 and older"]]];
const sex=[["men",["men","male","males"]],["women",["women","female","females"]]];
const race=[["black",["black","African American"]],["white",["white","white workers"]]];
const employment=[["employment",["employment","employment rates","employment levels"]],
  ["unemployment",["unemployment","jobless rates","unemployment rates"]],
  ["participation",["labor force participation","participation rates"]]];
for (const groups of [schooling,ages,sex,race]) makeCases("demographics",groups,employment);
for (const groups of [schooling,ages,sex,[["job switchers",["job switchers","job changers","switchers"]],
  ["job stayers",["job stayers","stayers"]]],[["top quartile",["top quartile","highest quartile"]],
  ["bottom quartile",["bottom quartile","lowest quartile"]]]])
  makeCases("demographics",groups,[["wages",["wages","wage growth","pay"]]]);
makeCases("demographics",[["full-time workers",["full time","full-time workers"]],["part-time workers",["part time","part-time workers"]]],
  [["employment",["employment","employment changes"]],["wages",["wage growth","pay"]]]);
makeCases("industry",[["manufacturing",["manufacturing","manufacturing sector"]],["construction",["construction","construction industry"]],
  ["information",["information","information sector"]],["financial activities",["financial activities","financial services"]]],
  [["employment",["employment","payrolls","jobs added"]],["hourly",["hourly earnings","hourly pay"]],["wages",["wages","wage growth"]]]);
makeCases("compare",[["real_ces0500000003",["real","inflation-adjusted","inflation adjusted"]],
  ["ces0500000003",["nominal","current-dollar"]]],[["level",["hourly wages","hourly earnings","hourly pay"]],["year",["hourly wage growth","hourly earnings growth"]]]);
makeCases("compare",[["ces0500000003",["all workers","all employees","overall"]],
  ["ahetpi",["production","production workers","nonsupervisory"]]],[["level",["hourly wages","hourly earnings"]]]);

const leads=["","show ","show me ","shwo ","plot ","graph ","compare ","chart ","could you show ","can u show ","pls plot ","let me see "];
const joins=["vs","v.","versus","against","alongside","compared with"];
const styles=[(a,b,m,j)=>`${a} ${j} ${b} ${m}`,(a,b,m,j)=>`${a} ${m} ${j} ${b}`,(a,b,m,j)=>`${m} for ${a} ${j} ${b}`];
const forms=leads.flatMap(lead=>joins.flatMap(join=>styles.map((style,position)=>({lead,join,style,position}))));
const windows=[[]];
const month=i=>(1994+Math.floor(i/12))+"-"+String(i%12+1).padStart(2,"0");
for(let i=0;i<96;i++) windows.push([month(i*2),month(i*2+36+i%36)]);
const endings=["","?","!"];
const capacity=cases.length*forms.length*windows.length*endings.length;
const stride=65537;
const gcd=(a,b)=>b?gcd(b,a%b):a;
assert.equal(gcd(stride,capacity),1);

function run(start,end) {
  assert(end<=capacity);
  let tested=0, failed=0;
  const samples=[], types={};
  for(let i=start;i<end;i++) {
    let k=i*stride%capacity;
    const {a,b,label,action,left,right,measure}=cases[k%cases.length];k=Math.floor(k/cases.length);
    const {lead,join,style,position}=forms[k%forms.length];k=Math.floor(k/forms.length);
    const dates=windows[k%windows.length];k=Math.floor(k/windows.length);
    if (action==="compare" && position===2) continue;
    const text=lead+style(a,b,label,join)+(dates.length ? " from "+dates.join(" to ") : "")+endings[k%endings.length];
    const parts=split(text), output=parts.length===1 && interpret(parts[0]);
    tested++;
    types[action]=(types[action] || 0)+1;
    const operands=action==="demographics" ? output?.groups : action==="industry" ? output?.sectors :
      [output?.series,output?.other].map(item=>item?.slice(1,-1));
    if(output?.action===action && operands?.join()===`${left},${right}` && (output.measure || output.rate)===measure &&
       output.period?.join()===(dates.length ? dates.join() : undefined)) continue;
    failed++;
    if(samples.length<16) samples.push({text,expected:{action,measure,left,right},actual:output});
  }
  return {tested,failed,samples,types};
}

async function main() {
  const count=Number(process.argv[2] || 1_100_000), jobs=Number(process.env.CHART_GENIE_JOBS || 10);
  const rows=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:{start:Math.floor(i*count/jobs),end:Math.floor((i+1)*count/jobs)}});
    worker.once("message",resolve);
    worker.once("error",reject);
    worker.once("exit",code=>{if(code)reject(Error("Worker exit "+code));});
  })));
  const result={tested:rows.reduce((sum,row)=>sum+row.tested,0),failed:rows.reduce((sum,row)=>sum+row.failed,0),
    types:Object.fromEntries(["demographics","industry","compare"].map(name=>[name,rows.reduce((n,row)=>n+(row.types[name] || 0),0)])),
    samples:rows.flatMap(row=>row.samples).slice(0,24)};
  if(process.argv[3]) fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2)+"\n");
  console.log(JSON.stringify(result,null,2));
  if(result.failed) process.exitCode=1;
}

if(isMainThread) main().catch(error=>{console.error(error);process.exitCode=1;});
else parentPort.postMessage(run(workerData.start,workerData.end));
