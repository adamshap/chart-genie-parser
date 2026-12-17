"use strict";

const assert=require("node:assert/strict");
const fs=require("node:fs");
const {Worker,isMainThread,workerData,parentPort}=require("node:worker_threads");
const {interpret}=require("../financial-interpret.cjs");
const {bounds,split}=require("../chart-commands.cjs");

const count=Number(process.argv[2] || 2_000_000);
const polite=["","please ","kindly ","can you ","could you ","would you ","will you "];
const months=["January","February","March","April","May","June","July","August","September","October","November","December"];
const dates=Array.from({length:288},(_,i)=>{
  const year=2000+Math.floor(i/12), month=i%12+1;
  return {iso:year+"-"+String(month).padStart(2,"0"),named:months[month-1]+" "+year,slashes:month+"/"+year};
});
const endings=["","?","!"," please"," thanks"];
const dimensions={
  spending:[
    polite,["what's","what is","what was","which is","which was","show me","tell me","find","identify",""],
    ["the ",""],["largest","biggest","main","leading","top","primary","number one","largst","bigest"],
    ["contributor","component","category","driver","factor","contributer","part","share"],
    ["consumer spending","household spending","PCE","personal consumption expenditures","nominal consumer outlays",
      "household consumption","total consumer expenditures","consumer purchases","U.S. consumer spending"],
    [""," growth"],["in","as of","for","during","since"],dates,["iso","named","slashes"],endings,
  ],
  trend:[
    polite,["add","draw","put","insert","overlay","include","fit","show","plot","apply",""],
    ["a ","the ",""],["linear","straight-line","straight line"],
    ["trend line","trendline","trend"],[""," for CPI"," of Core PCE"," on unemployment rate"," to the current series"],
    ["starting in","starting from","since","beginning in","from","as of","start at","begin on"],
    dates,["iso","named","slashes"],endings,
  ],
};
const stride=104729;
const gcd=(a,b)=>b ? gcd(b,a%b) : a;

function exercise(kind,start,end) {
  const options=dimensions[kind];
  const possible=options.reduce((size,column)=>size*column.length,1);
  assert(count<=possible && gcd(stride,possible)===1);
  const failures=new Map();
  for(let i=start;i<end;i++) {
    let position=i*stride%possible;
    const selected=options.map(column=>{
      const value=column[position%column.length];
      position=Math.floor(position/column.length);
      return value;
    });
    let prompt,expected;
    if (kind==="spending") {
      const [preface,lead,article,metric,noun,topic,growth,timing,date,notation,ending]=selected;
      const relation=["driver","factor"].includes(noun) ? " behind " : ["contributor","contributer"].includes(noun) ? " to " : " of ";
      prompt=preface+(lead ? lead+" " : "")+article+metric+" "+noun+relation+topic+growth+" "+timing+" "+date[notation]+ending;
      expected={action:"spendingRanking",growth:Boolean(growth),period:[date.iso,timing==="since" ? null : date.iso]};
    } else {
      const [preface,lead,article,form,line,series,timing,date,notation,ending]=selected;
      prompt=preface+(lead ? lead+" " : "")+article+form+" "+line+series+" "+timing+" "+date[notation]+ending;
      expected={action:"overlay",kind:"trend",trend:"linear",period:[date.iso,null],series:series ? series.split(" ").slice(2).join(" ") : undefined};
    }
    const parts=split(prompt);
    const command=parts.length===1 && interpret(parts[0]);
    let period=command?.period;
    if (kind==="spending" && period?.[0]) {
      const normalized=bounds([period[0],period[1] || period[0]]);
      period=normalized && [normalized[0],period[1] ? normalized[1] : null];
    }
    if (command?.action===expected.action && command.kind===expected.kind && command.trend===expected.trend &&
        command.growth===expected.growth && command.series===expected.series && period?.join()===expected.period.join()) continue;
    const signature=[selected[0],selected[1],selected[3],selected[4],selected[5],selected[6],selected.at(-2)].join("|");
    const failure=failures.get(signature) || {count:0,prompt,expected,command};
    failure.count++;
    failures.set(signature,failure);
  }
  const missed=[...failures.values()].reduce((sum,failure)=>sum+failure.count,0);
  return {tested:end-start,missed,failures:[...failures.values()].slice(0,25)};
}

async function main() {
  const kinds=process.argv[4] ? [process.argv[4]] : Object.keys(dimensions);
  const report={};
  await Promise.all(kinds.map(async kind=>{
    const jobs=Number(process.env.CHART_GENIE_JOBS || 2);
    const results=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
      const worker=new Worker(__filename,{workerData:{kind,start:Math.floor(count*i/jobs),end:Math.floor(count*(i+1)/jobs)}});
      worker.once("message",resolve);
      worker.once("error",reject);
      worker.once("exit",code=>{if(code)reject(Error("Worker exit "+code));});
    })));
    const tested=results.reduce((sum,result)=>sum+result.tested,0);
    const missed=results.reduce((sum,result)=>sum+result.missed,0);
    assert.equal(tested,count);
    report[kind]={tested,passed:tested-missed,missed,failures:results.flatMap(result=>result.failures).slice(0,25)};
    console.log(kind,JSON.stringify({...report[kind],failures:report[kind].failures.slice(0,5)}));
    if (missed) process.exitCode=1;
  }));
  if (process.argv[3]) fs.writeFileSync(process.argv[3],JSON.stringify(report,null,2)+"\n");
}
if (isMainThread) main().catch(error=>{console.error(error);process.exitCode=1;});
else parentPort.postMessage(exercise(workerData.kind,workerData.start,workerData.end));
