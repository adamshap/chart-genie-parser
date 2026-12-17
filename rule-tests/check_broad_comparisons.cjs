"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const { Worker, isMainThread, workerData, parentPort } = require("node:worker_threads");
const { interpret } = require("../financial-interpret.cjs");

const topics = {
  SP500: ["stock market", "equities", "S&P 500", "SPX"],
  NASDAQCOM: ["Nasdaq", "Nasdaq Composite", "NASDAQCOM", "Nasdaq Composite index"],
  RUT: ["Russell 2000", "Russell", "RUT", "Russell 2000 index"],
  treasury_10y: ["interest rates", "bond yields", "10-year Treasury yield", "long-term rates"],
  treasury_2y: ["2-year Treasury yield", "2 year Treasury yield", "treasury_2y", "2-year Treasury yield data"],
  effective_fed_funds: ["policy rates", "fed funds rate", "fed rates", "effective federal funds rate"],
  treasury_10y_2y: ["10-year minus 2-year Treasury yield", "10y minus 2y Treasury yield", "treasury_10y_2y", "10 year minus 2 year Treasury yield"],
  mortgage_rate_30y: ["mortgage rates", "home loan rates", "30-year mortgage rate", "30-year fixed mortgage rate"],
  commodity_wti: ["oil prices", "crude oil", "WTI crude oil", "WTI"],
  dtwexbgs: ["dollar", "US dollar", "dollar strength", "broad US dollar index"],
  gz_credit_spread: ["GZ credit spread", "gz_credit_spread", "GZ credit spread data", "Corporate credit spread (Gilchrist–Zakrajšek)"],
  headline: ["inflation", "headline PCE", "PCE inflation", "infaltion"],
  core: ["core PCE", "core PCE inflation", "PCE excluding food and energy", "core PCE data"],
  cpi: ["headline CPI", "headline consumer price index", "CPI inflation", "headline CPI data"],
  core_cpi: ["core CPI", "core consumer price inflation", "CPI excluding food and energy", "core CPI figures"],
  ppi: ["PPI", "final demand PPI", "producer price index", "PPI final demand"],
  exp_mich_1: ["inflation expectations", "household inflation expectations", "Michigan 1-year inflation expectations", "expected inflation"],
  real_gdp: ["GDP", "economic growth", "real GDP", "real gross domestic product"],
  output_gap: ["output gap", "CBO output gap", "output gap data", "output_gap"],
  real_pce: ["consumer spending", "household spending", "real PCE", "real consumer spending"],
  real_retail: ["real retail sales", "real_retail", "real retail sales data", "advance real retail and food services sales"],
  real_disposable_income: ["real disposable income", "real_disposable_income", "real disposable personal income", "real disposable income data"],
  housing_starts: ["housing starts", "new housing starts", "housing starts data", "housing_starts"],
  housing_permits: ["housing permits", "building permits", "housing permits data", "housing_permits"],
  real_business: ["business investment", "business capex", "capital spending", "real private nonresidential fixed investment"],
  industrial_production: ["industrial production", "industrial output", "industrial growth", "industrial production data"],
  manufacturing_production: ["manufacturing production", "factory production", "manufacturing output", "industrial production manufacturing"],
  gscpi: ["supply chains", "supply chain pressure", "GSCPI", "global supply chain pressure index"],
  consumer_sentiment: ["consumer sentiment", "household sentiment", "consumer sentiment data", "index of consumer sentiment"],
  unrate: ["unemployment", "jobless rate", "labor market", "unemployement rate"],
  civpart: ["labor force participation", "participation rate", "LFPR", "workforce participation rate"],
  payems_change: ["job growth", "jobs added last month", "monthly nonfarm payroll gains", "employment growth"],
  icsa: ["initial claims", "initial jobless claims", "first-time unemployment claims", "new filings for unemployment benefits"],
  // Keep "open jobs" in its historical corpus slot so saved clarification indices still replay verbatim.
  jtsjor: ["job openings rate", "JOLTS job openings rate", "vacancies", "open jobs"],
  jtsqur: ["quits rate", "job quits rate", "JOLTS quits rate", "quit rate"],
  ces0500000003: ["hourly wages", "average hourly earnings", "worker pay", "wage growth"],
  wgt_data_overall_overall: ["Atlanta wage growth tracker", "wage growth tracker overall", "wgt_data_overall_overall", "wage growth tracker: overall"],
};
const leads = ["Show ", "Plot ", "Compare ", "I want to see ", "Can you show me ", "Could you plot ",
  "Would you graph ", "Graph ", "Chart ", "Display ", "Show me ", "let me see ", "I'd like to see ",
  "I would like to see ", "give me a chart of ", "pull up ", "bring up ", "put up ", "need a chart of ",
  "pls show ", "plz plot ", "shwo ", "can u show ", "i want see ", "gimme ", "kindly display ",
  "Please compare ", "Will you chart ", "I want to look at ", "Help me see ", "Can you display ", ""];

const joins = [" vs ", " versus ", " against ", " compared with ", " compared to ", " compared against ",
  " alongside ", " side by side with ", " and ", " with "];
const endings = ["", "?"];
const terms = Object.entries(topics).flatMap(([id, aliases]) => aliases.map(alias => ({id, alias})));
const pairs = terms.flatMap(a => terms.filter(b => a.id !== b.id).map(b => [a,b]));
const forms = leads.flatMap(lead => joins.filter(join => lead || ![" and ", " with "].includes(join))
  .flatMap(join => endings.map(ending => ({lead,join,ending}))));
const capacity = pairs.length * forms.length;

// A coprime multiplier visits unique cases and interleaves the pairs and phrasings.
const step = 13849;
function gcd(a,b) {return b ? gcd(b,a%b) : a;}
assert.equal(gcd(step,capacity),1);
assert.equal(new Set(terms.map(x=>x.alias.toLowerCase())).size,terms.length);
assert.equal(new Set(forms.map(f=>f.lead+"X"+f.join+"Y"+f.ending)).size,forms.length);

function test(start,end,indices,openingMeasure) {
  let passed=0, choices=0, missing=0, wrong=0;
  const failures={};
  const clarificationIndices=[],clarificationGroups={};
  for(let position=start;position<end;position++){
    const i=indices ? indices[position] : position;
    const index=(i*step)%capacity;
    const original=pairs[index%pairs.length];
    if (openingMeasure) assert(original.some(term=>term.alias==="open jobs"));
    const [a,b]=original.map(term=>{
      // Vacancies, like open jobs, means the count unless a rate is requested.
      if (term.alias==="vacancies") return {...term,id:"jtsjol"};
      if (term.alias!=="open jobs") return term;
      if (openingMeasure==="rate") return {id:"jtsjor",alias:"open jobs rate"};
      return {id:"jtsjol",alias:openingMeasure==="count" ? "number of open jobs" : term.alias};
    });
    const {lead,join,ending}=forms[Math.floor(index/pairs.length)];
    const question=lead+a.alias+join+b.alias+ending;
    const command=interpret(question);
    const pair=command?.comparisonOperands;
    const bracket=name=>/^\[([^\]]+)\]$/.exec(name || "")?.[1];
    const ids=command?.action==="stockIndex" ? [...command.indexes,...command.macro || []] :
      command?.action==="compare" ? [bracket(command.series),bracket(command.other)] :
      command?.action==="briefingChart" ? command.broadTopics || [] : [];
    if (ids.length===2 && ((ids[0]===a.id && ids[1]===b.id) ||
        (command.action==="stockIndex" && ids[1]===a.id && ids[0]===b.id))) {
      passed++;
    } else if (pair?.length===2 && [a.id,b.id].every((id,k)=>pair[k].candidates?.includes(id) || bracket(pair[k].series)===id)) {
      choices++;
      if (process.env.CHART_GENIE_CLARIFICATION_AUDIT || indices) {
        clarificationIndices.push(i);
        for (const [position,operand] of pair.entries()) {
          if (!operand.candidates) continue;
          const key=JSON.stringify([operand.label,operand.candidates,operand.reason]);
          const group=clarificationGroups[key] ||= {count:0,example:question,comparators:{}};
          group.count++;
          const counterpart=position===0 ? b.alias : a.alias;
          group.comparators[counterpart]=(group.comparators[counterpart] || 0)+1;
        }
      }
    } else {
      const type=ids.filter(Boolean).length<2 ? "missing" : "wrong";
      if(type==="missing") missing++; else wrong++;
      // Group failures by the two aliases to isolate the broken name or phrasing.
      const failureKey=type+"|"+a.alias+"|"+b.alias;
      const existing=failures[failureKey];
      if (existing) existing.count++;
      else failures[failureKey]={count:1,type,question,expected:[a.id,b.id],command};
    }
  }
  return {tested:end-start,passed,choices,missing,wrong,failures,clarificationIndices,clarificationGroups};
}

async function main() {
  const replay=process.argv[2]==="--replay-clarifications";
  const indices=replay ? JSON.parse(fs.readFileSync(process.argv[3],"utf8")).clarificationIndices : undefined;
  const count=indices?.length ?? Number(process.argv[2]||10_000_000);
  const openingMeasure=process.env.CHART_GENIE_OPEN_JOBS_VARIANT;
  assert(!openingMeasure || (replay && ["count","rate"].includes(openingMeasure)));
  assert(Number.isInteger(count) && count>0 && count<=capacity);
  const start=Date.now();
  const jobs=Math.min(Number(process.env.CHART_GENIE_JOBS)||10,os.availableParallelism());
  const totals={tested:0,passed:0,choices:0,missing:0,wrong:0};
  const failures={};
  const clarificationIndices=[],clarificationGroups={};
  await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:{start:Math.floor(i*count/jobs),end:Math.floor((i+1)*count/jobs),indices,openingMeasure}});
    worker.once("error",reject);
    worker.once("message",result=>{
      for(const key of Object.keys(totals)) totals[key]+=result[key];
      for(const [key,failure] of Object.entries(result.failures)){
        if (failures[key]) failures[key].count+=failure.count;
        else failures[key]=failure;
      }
      clarificationIndices.push(...result.clarificationIndices);
      for (const [key,group] of Object.entries(result.clarificationGroups)) {
        const summary=clarificationGroups[key] ||= {count:0,example:group.example,comparators:{}};
        summary.count+=group.count;
        for (const [term,number] of Object.entries(group.comparators)) summary.comparators[term]=(summary.comparators[term] || 0)+number;
      }
      console.log(JSON.stringify(totals));
      resolve();
    });
    worker.once("exit",code=>{if(code)reject(new Error("worker exit "+code));});
  })));
  assert.equal(totals.tested,count);
  const report={...totals,seconds:(Date.now()-start)/1e3,topics:new Set([...terms.map(term=>term.id),"jtsjol"]).size,aliases:terms.length,
    forms:forms.length,capacity,failures:Object.entries(failures).sort((a,b)=>b[1].count-a[1].count).map(([,failure])=>failure)};
  const reportPath=process.argv[replay?4:3];
  if (reportPath) fs.writeFileSync(reportPath,JSON.stringify({...report,...(process.env.CHART_GENIE_CLARIFICATION_AUDIT || replay ?
    {clarificationIndices:clarificationIndices.sort((a,b)=>a-b),clarificationGroups} : {})},null,2)+"\n");
  console.log(JSON.stringify({...report,failures:report.failures.slice(0,12)},null,2));
  if (totals.wrong || totals.missing) process.exitCode=1;
}

if(isMainThread) main().catch(error=>{console.error(error);process.exitCode=1;});
else parentPort.postMessage(test(workerData.start,workerData.end,workerData.indices,workerData.openingMeasure));
