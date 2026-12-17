"use strict";
const fs = require("node:fs");
const { Worker, parentPort } = require("node:worker_threads");
const grammar = require("../chart-commands.cjs");
const { interpret, catalog } = require("../financial-interpret.cjs");

const roles = {
  "Market economist (Slok-inspired)": [["core","headline","demand_core_pce","gdpnow_atlanta","real_data_centers","real_equipment","commodity_wti","gz_credit_spread","nfci","treasury_10y_2y","housing_starts","mortgage_rate_30y","real_gdp","real_pce"], ["what does the data say about","pull up","show the trend in"]],
  "Monetary policymaker (Warsh-inspired)": [["core","headline","exp_ny_1","treasury_10y","treasury_10y_2y","nfci","output_gap","real_equipment","real_data_centers","unrate","real_gdp","effective_fed_funds","bank_reserves","gdpnow_atlanta"], ["how has","put up","chart"]],
  "High school economics teacher": [["cpi","headline","unrate","real_gdp","real_pce","housing_starts","personal_saving_rate","mortgage_rate_30y","commodity_wti","treasury_10y","icsa","industrial_production","core","gdpnow_atlanta"], ["give me a chart of","can you show","what happened to"]],
  "MBA professor": [["real_gdp","real_equipment","real_data_centers","industrial_production","real_pce","personal_saving_rate","mortgage_rate_30y","treasury_10y","nfci","gz_credit_spread","housing_starts","output_gap","commodity_wti","core"], ["illustrate","compare the history of","plot"]],
  "Daily WSJ reader": [["cpi","core","headline","unrate","mortgage_rate_30y","commodity_wti","real_gdp","icsa","real_pce","personal_saving_rate","treasury_10y","nfci","housing_starts","gdpnow_atlanta"], ["whats going on with","i want to see","bring up"]],
  "New York Times macroeconomy reporter": [["headline","cpi","core","real_pce","real_gdp","unrate","icsa","jtsqur","housing_starts","mortgage_rate_30y","personal_saving_rate","commodity_wti","demand_core_pce","vacancy_unemployment"], ["help me chart","how has","can you plot"]],
  "PhD labor economist": [["unrate","icsa","jtsqur","vacancy_unemployment","wgt_data_overall_job_switcher","jtsjor","jtshir","jtsldr","lforce_participation","employment_population","ce16ov","real_gdp","core","output_gap"], ["estimate the trend in","show the monthly series for","plot"]],
  "PhD macroeconomist": [["output_gap","real_gdp","real_pce","real_equipment","core","headline","exp_ny_1","effective_fed_funds","pce_ex_food_energy_housing","demand_core_pce","treasury_10y_2y","gdpnow_atlanta","industrial_production","nfci"], ["plot the evolution of","show the historical path of","graph"]],
  "Stock trader": [["commodity_wti","commodity_brent","treasury_10y","treasury_10y_2y","gz_credit_spread","nfci","effective_fed_funds","core","cpi","gdpnow_atlanta","icsa","unrate","real_gdp","dtwexbgs"], ["pull","gimme","need chart of"]],
};

const aliases = {
  core:"core PCE", headline:"headline PCE", cpi:"headline CPI", real_gdp:"real GDP",
  real_pce:"real consumer spending", commodity_wti:"WTI crude oil", commodity_brent:"Brent crude oil",
  unrate:"unemployment rate", jtsqur:"JOLTS quits rate", jtsjor:"job openings rate",
  jtshir:"hiring rate", jtsldr:"layoff rate", icsa:"initial jobless claims",
  vacancy_unemployment:"vacancies per unemployed worker", mortgage_rate_30y:"30-year mortgage rate",
  real_data_centers:"real investment in data centers", real_equipment:"real equipment investment",
  gdpnow_atlanta:"Atlanta Fed GDPNow", housing_starts:"housing starts", nfci:"Chicago Fed financial conditions",
  gz_credit_spread:"GZ credit spread", output_gap:"CBO output gap", treasury_10y_2y:"10y minus 2y Treasury yield",
  dtwexbgs:"broad US dollar index", bank_reserves:"bank reserves",
};
const byId = new Map(catalog.map(row => [row.id, row]));
const key = text => String(text ?? "").toLowerCase().replace(/[^a-z0-9]/g,"");
const transpose = text => text.replace(/[a-z]{4,}/i,w=>w[0]+w[2]+w[1]+w.slice(3));
const month = i => (1995+Math.floor(i/12))+"-"+String(i%12+1).padStart(2,"0");
const windows = Array.from({length:381},(_,end)=>Array.from({length:end},(_,start)=>[month(start),month(end)])).flat();

const followups = [
  ["take y/y",{action:"periodGrowth",growth:"year"}],["take m/m",{action:"periodGrowth",growth:"month"}],
  ["take q/q",{action:"periodGrowth",growth:"quarter"}],["make both lines dashed",{action:"styleAll",line:"dashed"}],
  ["put the second series on the right axis",{action:"axis",axis:"right"},1],
  ["put the first series on the left axis",{action:"axis",axis:"left"},0],
  ["zoom in start date",{action:"alignDataStart"}],["align start date with data",{action:"alignDataStart"}],
  ["add a 12-month moving average",{action:"overlay",kind:"rolling",window:12}],
  ["add a 3-month moving average",{action:"overlay",kind:"rolling",window:3}],
  ["show the gap between these two series",{action:"selectedGap"}],
  ["undo",{action:"undoChart"}],
  ["put second line right axis",{action:"axis",axis:"right"},1,true],
  ["maek both lines dashed",{action:"styleAll",line:"dashed"},null,true],
  ["alig start date w data",{action:"alignDataStart"},null,true],
  ["tak y/y",{action:"periodGrowth",growth:"year"},null,true],
];

function stems(profile) {
  const [topics, voice] = profile;
  const ids = topics.filter(id=>byId.has(id));
  if (ids.length < 11) throw Error("Insufficient catalog topics: "+topics.filter(id=>!byId.has(id)).join(", "));
  const rows = [];
  for (let i=0;i<ids.length;i++) {
    const a=ids[i], b=ids[(i+5)%ids.length], names=[a,b].map(id=>aliases[id] || byId.get(id).labels[0]);
    for (const prefix of [...voice,"show","plot","graph","chart","display","could you show","can you chart","pls plot","shwo","i want see"]) {
      for (const separator of [" vs "," versus "," against "]) {
        const noisy = /^(?:pls|shwo|i want see)/.test(prefix);
        rows.push({base:prefix+" "+names[0]+separator+names[1], ids:[a,b], names, noisy});
      }
    }
    rows.push({base:"plot "+transpose(names[0])+" vs "+names[1],ids:[a,b],names,noisy:true});
  }
  return [...new Map(rows.map(row=>[row.base.toLowerCase(),row])).values()];
}

function run({role,start,end,keepCache}) {
  const prompts=stems(roles[role]);
  const result={role,turns:0,exchanges:0,initial:0,followupParsed:0,followupInContext:0,complete:0,
    noisyInitial:0,noisyInitialPassed:0,noisyFollowup:0,noisyFollowupPassed:0,issues:{},examples:{}};
  const example=(issue, q, actual, expected)=>{
    result.issues[issue]=(result.issues[issue]||0)+1;
    if (!result.examples[issue]) result.examples[issue]={q,actual,expected};
  };
  const parse = text => {
    const parts=grammar.split(text);
    if(parts.length!==1) return null;
    const command=interpret(parts[0]);
    grammar.chartRequestIntent(command,parts[0]);
    if (!keepCache) grammar.clearRequestCache();
    return command;
  };
  const editCommands = keepCache ? followups.map(([text])=>parse(text)) : [];
  for (let i=start;i<end;i++) {
    const row=prompts[i%prompts.length];
    const window=windows[(Math.floor(i/prompts.length)*7919)%windows.length];
    if (!window) throw Error("Ran out of distinct question variants");
    const q=row.base+" from "+window[0]+" to "+window[1];
    const c=parse(q);
    const operands=[...(c?.broadTopics || []), c?.series, c?.other].map(key);
    const matches=row.ids.every((id,j)=>[id,row.names[j],...(byId.get(id)?.labels||[])].some(v=>operands.includes(key(v))));
    const exact=!matches ? "initial operands" : !["compare","briefingChart"].includes(c?.action) ? "initial chart action" : c?.period?.[0]!==window[0] || c?.period?.[1]!==window[1] ? "initial dates" : "";
    if(exact) example(exact,q,c,row.ids);
    else result.initial++;
    if(row.noisy){result.noisyInitial++;if(!exact)result.noisyInitialPassed++;}
    const editIndex = (i+Math.floor(i/prompts.length))%followups.length;
    const [edit, expected, position,noisy] = followups[editIndex];
    const f=keepCache ? editCommands[editIndex] : parse(edit);
    const wrong=Object.keys(expected).find(field=>f?.[field]!==expected[field]);
    const positioned=position==null || grammar.plottedPosition(f?.series,2)===position;
    if(wrong || !positioned) example("follow-up "+(wrong || "position")+" "+edit,edit,f,expected);
    else {
      result.followupParsed++;
      if(!exact){result.followupInContext++;result.complete++;}
    }
    if(noisy){result.noisyFollowup++;if(!wrong && positioned)result.noisyFollowupPassed++;}
    result.turns+=2;
    result.exchanges++;
  }
  return result;
}

async function main() {
  const count=Number(process.argv[2] || 10000000);
  const workerCount=Number(process.argv[3] || 14);
  const file=process.argv[4];
  const shardSize=50000;
  const keepCache=process.argv.includes("--keep-cache");
  const jobs=[];
  for(let start=0;start<count;start+=shardSize)
    for(const role of Object.keys(roles)) jobs.push({role,start,end:Math.min(count,start+shardSize),keepCache});
  const start=Date.now();
  let finished=0;
  if(file) fs.writeFileSync(file,"");
  await Promise.all(Array.from({length:workerCount},async()=>{
    const worker=new Worker(__filename);
    try {
      for (;;) {
        const job=jobs.shift();
        if (!job) break;
        const result=await new Promise((resolve,reject)=>{
          const fail=error=>reject(error);
          worker.once("error",fail);
          worker.once("message",answer=>{worker.off("error",fail);resolve(answer);});
          worker.postMessage(job);
        });
        if(file) fs.appendFileSync(file,JSON.stringify(result)+"\n");
        finished+=result.turns;
        if(finished%1000000<result.turns || count<50000)
          console.log(finished.toLocaleString(),"turns in",((Date.now()-start)/1000).toFixed(1),"seconds");
      }
    } finally { await worker.terminate(); }
  }));
  if(finished!==count*Object.keys(roles).length*2) throw Error("Incomplete run");
  console.log("Complete:",finished.toLocaleString(),"turns");
}
if(parentPort) parentPort.on("message",job=>parentPort.postMessage(run(job)));
else main().catch(error=>{console.error(error);process.exitCode=1;});
