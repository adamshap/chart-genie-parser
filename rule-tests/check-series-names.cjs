"use strict";
// Exercise each distinct catalog ID with independently constructed user phrasing.
const {isMainThread,Worker,workerData,parentPort}=require("node:worker_threads");
const fs=require("node:fs");
const {catalog,interpret}=require("../financial-interpret.cjs");
const byId=new Map();
for (const row of catalog) {
  if (!byId.has(row.id)) byId.set(row.id,new Set());
  const names=byId.get(row.id);
  for (const label of [...row.labels,...row.comparisonAliases || []]) {
    names.add(label);
    names.add(label.replace(/\bPCE\b/g,"personal consumption expenditures").replace(/\bCPI\b/g,"consumer price index")
      .replace(/\bGDP\b/g,"gross domestic product").replace(/\bUnemployment Rate\b/gi,"jobless rate")
      .replace(/\blabor force participation rate\b/gi,"LFPR").replace(/&/g,"and"));
  }
  const parts=row.labels[0].split(/ · | - |: /);
  if (parts.length===2) {names.add(parts[1]+" "+parts[0]); names.add(parts[0]+" for "+parts[1]);}
  for (const label of row.labels) {
    const price=label.match(/^(.+) \((CPI|PCE) price index\)$/);
    if (price) {names.add(price[2]+" for "+price[1]);names.add("price of "+price[1]+" in the "+price[2]);}
    const spending=label.match(/^(.+) spending \((real|nominal) PCE\)$/);
    if (spending) names.add((spending[2]==="real" ? "constant-dollar" : "current-dollar")+" consumer spending on "+spending[1]);
    const dem=label.match(/^Unemployment level [·-] (.+)$/i);
    if (dem) names.add("how many "+dem[1]+" are unemployed");
  }
  names.add(row.id);
}
const prompts=["",...["show","plot","graph","chart","display","find","look up","pull up"].flatMap(verb=>
  ["","please ","could you ","can you ","would you "].flatMap(prefix=>[" "," me "].map(suffix=>prefix+verb+suffix)))];
const modifiers=["","published ","available ","historical ","recorded ","reported "];
const nouns=["data","series","time series","observations","values","figures","numbers","statistics","readings","data points","data series","indicator"];
const formats=[s=>s];
for (const mod of modifiers) for (const noun of nouns) {
  for (const prep of ["for","on","covering"]) formats.push(s=>mod+noun+" "+prep+" "+s);
  formats.push(s=>s+" "+mod+noun);
}
const count=Number(process.env.CASES_PER_SERIES || 10000);
if (isMainThread) {
  const groups=Array.from({length:8},()=>[]);
  [...byId.keys()].forEach((id,i)=>groups[i%groups.length].push(id));
  Promise.all(groups.map(ids=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:ids});
    worker.once("message",resolve);worker.once("error",reject);worker.on("exit",code=>{if (code) reject(Error(String(code)));});
  }))).then(results=>{
    const rows=results.flat(), summary={series:rows.length,requests:0,direct:0,clarified:0,failed:0};
    for (const row of rows) for (const key of ["requests","direct","clarified","failed"]) summary[key]+=row[key];
    fs.writeFileSync(process.argv[2],JSON.stringify({summary,rows},null,2));
    console.log(summary);if (summary.failed) process.exitCode=1;
  }).catch(error=>{console.error(error);process.exitCode=1;});
} else {
  const results=[];
  for (const id of workerData) {
    const names=[...byId.get(id)], seen=new Set();
    const row={id,baseNames:names.length,requests:0,direct:0,clarified:0,failed:0,examples:[]};
    for (let k=0;seen.size<count;k++) {
      const base=names[k%names.length],rank=Math.floor(k/names.length);
      // Step through the product in a different order from either list.
      const p=rank%prompts.length, f=(Math.floor(rank/prompts.length)+p*37)%formats.length;
      if (rank>=prompts.length*formats.length) throw Error("Insufficient distinct requests for "+id);
      const q=prompts[p]+formats[f](base);
      if (seen.has(q)) continue;
      seen.add(q);row.requests++;
      const c=interpret(q);
      if ((c?.action==="range" && c.series==="["+id+"]") ||
          (c?.action==="stockIndex" && c.indexes.length===1 && c.indexes[0]===id)) row.direct++;
      else if (c?.action==="catalogSeriesChoice" && c.candidates.includes(id)) row.clarified++;
      else {row.failed++;if(row.examples.length<2) row.examples.push({q,command:c});}
    }
    results.push(row);
  }
  parentPort.postMessage(results);
}
