"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const grammar = require("../chart-commands.cjs");
const { interpret } = require("../financial-interpret.cjs");

// Expected BLS identities are independent of the request interpreter.
const flows = [
  ["EE",170],["UE",171],["NE",172],["EU",174],["UU",175],["NU",176],
  ["EN",178],["UN",179],["NN",180],
];
const names = {
  E:["E","emp","employment","employed","working"],
  U:["U","unemp","unemployment","unemployed","jobless"],
  N:["N","NILF","NLF","out of LF","not in LF","not in the labor force","nonparticipation"],
};
const directed = [" to "," into ","→"," -> ","2","-", " > "];
const leads=["","show me ","plot ","chart ","graph ","pull up ","gimme ","pls plot ","could you chart "];
const wrappers = [
  value=>value,value=>"labor flows "+value,value=>"CPS gross flows: "+value,
  value=>value+" flow",value=>value+" counts",value=>value+" SA",
  value=>"worker transitions "+value,
];
const month = i => (1995+Math.floor(i/12))+"-"+String(i%12+1).padStart(2,"0");
const windows = Array.from({length:370},(_,end)=>Array.from({length:end},(_,start)=>[month(start),month(end)])).flat();
const series = number => "[lns"+number+"00000]";
const stemsByKind = {range:new Map(),compare:new Map(),select:new Map()};

function stem(kind,text,...ids) {
  const target=stemsByKind[kind];
  const prior=target.get(text.toLowerCase());
  if (prior) assert.deepEqual(prior.ids,ids,text);
  else target.set(text.toLowerCase(),{text,kind,ids});
}
for (const [code,n] of flows) {
  const aliases=[code,code[0]+" "+code[1]];
  for(const [i,left] of names[code[0]].entries()) {
    for(const [j,right] of names[code[1]].entries()) {
      aliases.push(left+directed[(i*3+j)%directed.length]+right);
    }
  }
  for (const token of aliases) {
    for (const [i,lead] of leads.entries()) {
      stem("range",lead+wrappers[i%wrappers.length](token),n);
    }
    for (const lead of ["add ","include ","overlay ","also show ","pls add "])
      stem("select",lead+token,n);
  }
  for (const [other,m] of flows.filter(([k])=>k!==code)) {
    const a=code[0]+" to "+code[1], b=other[0]+"→"+other[1];
    stem("compare","compare CPS flows "+code+" vs "+other,n,m);
    stem("compare","graph "+a+" against "+b,n,m);
    stem("compare",a+" alongside "+b,n,m);
    stem("compare","compare "+code+" and "+b,n,m);
    stem("compare","show "+code+" versus "+other,n,m);
  }
}

function run(rows) {
  const counts={range:0,compare:0,select:0};
  const failures={};
  let passed=0;
  for (const {text,kind,ids,count} of rows) {
    for (let i=0;i<count;i++) {
      const rank=Math.floor(i*windows.length/count);
      const period=windows[rank];
      const request=text+(i%2 ? " between "+period.join(" and ")+"?" : " from "+period.join(" to "));
      const pieces=grammar.split(request);
      const parsed=pieces.length===1 ? interpret(pieces[0]) : null;
      grammar.clearRequestCache();
      const intent=grammar.chartRequestIntent(parsed,request);
      const expectedIntent=kind==="select" ? "add" : "replace";
      counts[kind]++;
      if (parsed?.action===kind && parsed.series===series(ids[0]) &&
          (!ids[1] || parsed.other===series(ids[1])) && parsed.period?.join()===period.join() && intent===expectedIntent) {
        passed++;
      } else {
        const error=failures[text] ??= {count:0,request,parsed,intent,kind,ids,period};
        error.count++;
      }
    }
  }
  return {counts,passed,failures};
}

async function main() {
  const [countText,output,...flags]=process.argv.slice(2);
  const target=Number(countText);
  const pilot=flags.includes("--pilot");
  assert(Number.isInteger(target) && target>0 && output);
  const compare=Math.floor(target*.2),select=Math.floor(target*.125);
  const targets={range:target-compare-select,compare,select};
  const rows=[];
  for (const [kind,stems] of Object.entries(stemsByKind)) {
    const perStem=Math.floor(targets[kind]/stems.size);
    let extra=targets[kind]%stems.size;
    assert(perStem+1<=windows.length,"Insufficient distinct date windows");
    for (const row of stems.values()) {
      const count=perStem+(extra-->0 ? 1 : 0);
      if(count) rows.push({...row,count:pilot ? Math.min(count,16) : count});
    }
  }
  const planned=rows.reduce((sum,row)=>sum+row.count,0);
  if (!pilot) assert.equal(planned,target);
  const jobs=Math.min(rows.length,Number(process.env.CHART_GENIE_JOBS)||10);
  const shards=Array.from({length:jobs},(_,i)=>rows.filter((_,index)=>index%jobs===i));
  let finished=0;
  const results=await Promise.all(shards.map(rows=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:rows});
    worker.once("error",reject);
    worker.once("exit",code=>{if(code)reject(Error("Worker exited with "+code));});
    worker.once("message",result=>{
      finished+=Object.values(result.counts).reduce((sum,n)=>sum+n,0);
      if (!pilot) console.log("Flow requests checked:",finished,"of",planned);
      resolve(result);
    });
  })));
  assert.equal(finished,planned);
  const summary={requests:finished,passed:0,counts:{range:0,compare:0,select:0},stems:rows.length,failures:{}};
  for (const result of results) {
    summary.passed+=result.passed;
    for(const [kind,count] of Object.entries(result.counts)) summary.counts[kind]+=count;
    Object.assign(summary.failures,result.failures);
  }
  fs.writeFileSync(output,JSON.stringify(summary,null,2));
  console.log(JSON.stringify({...summary,failures:Object.keys(summary.failures).length}));
}

if (isMainThread) main().catch(error=>{console.error(error);process.exitCode=1;});
else parentPort.postMessage(run(workerData));
