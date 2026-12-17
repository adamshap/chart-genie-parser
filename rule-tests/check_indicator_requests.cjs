"use strict";

const fs = require("node:fs");
const assert = require("node:assert/strict");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const { availableParallelism } = require("node:os");
const { split, clearRequestCache } = require("../chart-commands.cjs");
const { interpret } = require("../financial-interpret.cjs");

const topics = [
  [["supply pressure","supply chain stress","supply-chain bottlenecks"],["gscpi","bbscdi","shortage"]],
  [["labor market tightness","labour market slack","job market tightness"],["vacancy_unemployment","unrate","jtsqur"]],
  [["inflation pressures","inflationary pressure","price pressures"],["headline","core","trimmed"]],
  [["economic growth","real activity","real economic activity"],["real_gdp","industrial_production","payems_change"]],
  [["consumer demand","household demand"],["real_pce","real_retail","consumer_sentiment"]],
  [["housing activity","housing market activity"],["housing_starts","housing_permits","mortgage_rate_30y"]],
  [["wage pressures","wage growth"],["eciwag","ces0500000003","hcompbs"]],
  [["financial conditions","financial tightness"],["nfci","excess_bond_premium","treasury_10y_2y"]],
];
const leads = ["","plot ","chart ","show ","show me ","pull up ","give me ","pls chart ","can you show ","could u plot ",
  "can I see ","lemme see ","show us ","graph me ","display "];
const quantities = ["","some ","a few ","several ","key ","common ","the main ","a couple of ","major "];
const measures = ["indicators","measures","indexes","indices","gauges","proxies","metrics"];
const stems = [];
for (const [labels, expected] of topics) {
  for (const topic of labels) for (const lead of leads) for (const quantity of quantities) for (const measure of measures) {
    for (const [shape,subject] of Object.entries({of:measure+" of "+topic, for:measure+" for "+topic,
      tracking:measure+" for tracking "+topic, suffix:topic+" "+measure}))
      stems.push({text:lead+quantity+subject,topic,expected,lead,quantity,measure,shape});
  }
}
assert.equal(new Set(stems.map(row=>row.text)).size,stems.length);
const month = (year, offset) => (year + Math.floor(offset/12))+"-"+String(offset%12+1).padStart(2,"0");
const windows = Array.from({length:120},(_,i)=>[month(2008,i%84),month(2020,i%60)]);
assert.equal(new Set(windows.map(period=>period.join())).size,windows.length);
function run(start,end) {
  const failureGroups = {};
  const coverage = {};
  let correct=0;
  for (let index=start;index<end;index++) {
    const row=stems[index%stems.length];
    const version=Math.floor(index/stems.length);
    const period=version ? windows[(version-1+index%stems.length)%windows.length] : undefined;
    const request=row.text+(period ? " from "+period.join(" to ") : "");
    const parts=split(request);
    const actual=parts.length===1 && interpret(parts[0]);
    clearRequestCache();
    coverage[row.topic]=(coverage[row.topic] || 0)+1;
    const problem=actual?.candidates?.length || actual?.comparisonOperands?.some(item=>item.candidates) ? "unneeded clarification" :
      actual?.action!=="briefingChart" ? "missing indicator chart" :
      actual.broadTopics?.join()!==row.expected.join() ? "wrong indicators" :
      actual.period?.join()!==period?.join() ? "wrong date range" : null;
    if (!problem) { correct++;continue; }
    const key=problem+" / "+row.lead.trim()+" / "+row.quantity.trim()+" / "+row.measure+" / "+row.shape;
    const group=failureGroups[key] ??= {count:0,example:{request,expected:row.expected,period,actual}};
    group.count++;
  }
  return {requests:end-start,correct,coverage,failureGroups};
}

async function main() {
  const count=Number(process.argv[2]);
  const output=process.argv[3];
  assert(Number.isInteger(count) && count>0 && count<=stems.length*(windows.length+1) && output);
  const jobs=Math.max(1,Math.min(Number(process.env.CHART_GENIE_JOBS)||4,availableParallelism(),count));
  const rows=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:{start:Math.floor(i*count/jobs),end:Math.floor((i+1)*count/jobs)}});
    worker.once("message",resolve);
    worker.once("error",reject);
    worker.once("exit",code=>{if(code)reject(Error("Worker exited with "+code));});
  })));
  const result={requests:0,correct:0,clarifications:0,misses:0,wordingStems:stems.length,coverage:{},failureGroups:{}};
  for (const row of rows) {
    result.requests+=row.requests;
    result.correct+=row.correct;
    for (const [topic,n] of Object.entries(row.coverage)) result.coverage[topic]=(result.coverage[topic] || 0)+n;
    for (const [key,{count,example}] of Object.entries(row.failureGroups)) {
      const group=result.failureGroups[key] ??= {count:0,example};
      group.count+=count;
    }
  }
  assert.equal(result.requests,count);
  result.misses=count-result.correct;
  fs.writeFileSync(output,JSON.stringify(result,null,2)+"\n");
}

if (isMainThread) main().catch(error=>{console.error(error); process.exitCode=1;});
else parentPort.postMessage(run(workerData.start,workerData.end));
