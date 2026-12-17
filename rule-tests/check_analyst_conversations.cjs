"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const grammar = require("../chart-commands.cjs");
const { interpret } = require("../financial-interpret.cjs");
const { splitBasketComparison } = require("../inflation-exclusions.cjs");

const standardTopics = {
  headline:["headline PCE","headline PCE inflation"], core:["core PCE","core PCE inflation"],
  cpi:["headline CPI","CPI"], core_cpi:["core CPI","core CPI inflation"],
  cpi_shelter:["shelter CPI","CPI shelter"], cpi_energy:["CPI energy","energy CPI"],
  real_gdp:["real GDP","real gross domestic product"], real_pce:["real consumer spending","real PCE"],
  real_disposable_income:["real disposable income","real disposable personal income"],
  personal_saving_rate:["personal saving rate","savings rate"], housing_starts:["housing starts","total housing starts"],
  industrial_production:["industrial production","industrial production index"], output_gap:["output gap","CBO output gap"],
  unrate:["unemployment rate","jobless rate"], icsa:["initial claims","initial jobless claims"],
  payems_change:["payroll gains","nonfarm payroll growth"], civpart:["labor force participation rate","participation rate"],
  jtsjol:["open jobs","job openings"], jtsjor:["job openings rate","JOLTS job openings rate"],
  jtsqur:["quits rate","JOLTS quits rate"], jtshir:["hires rate","JOLTS hiring rate"],
  treasury_3m:["3-month Treasury yield","3m Treasury yield"], treasury_2y:["2-year Treasury yield","2y Treasury yield"],
  treasury_5y:["5-year Treasury yield","5y Treasury yield"], treasury_10y:["10-year Treasury yield","10y Treasury yield"],
  treasury_30y:["30-year Treasury yield","30y Treasury yield"],
  treasury_10y_2y:["10y minus 2y Treasury yield","10-year minus 2-year Treasury yield"],
  treasury_10y_3m:["10-year minus 3-month Treasury yield","10y minus 3m Treasury yield"],
  effective_fed_funds:["effective fed funds rate","effective federal funds rate"],
  mortgage_rate_30y:["30-year mortgage rate","30-year fixed mortgage rate"],
  commodity_wti:["WTI","WTI crude oil"], commodity_brent:["Brent","Brent crude oil"],
  nfci:["NFCI","Chicago Fed financial conditions"], gz_credit_spread:["GZ credit spread","Gilchrist-Zakrajsek spread"],
  dtwexbgs:["broad US dollar index","nominal broad U.S. dollar index"],
};
const econvitalsFollowups = isMainThread ? process.argv.includes("--econvitals-followups") : workerData.econvitalsFollowups;
const econvitals = isMainThread ? process.argv.includes("--econvitals") || econvitalsFollowups : workerData.econvitals;
const followup = econvitalsFollowups && require("./econvitals_followups.cjs").followup;
const topics = Object.entries(econvitals ? require("./econvitals_chart_topics.cjs") : standardTopics);
const forms = [
  (a,b)=>`plot ${a} vs ${b}`, (a,b)=>`graph ${a} against ${b}`,
  (a,b)=>`compare ${a} and ${b}`, (a,b)=>`show ${a} alongside ${b}`,
  (a,b)=>`pull up ${a} versus ${b}`, (a,b)=>`pls plot ${a} vs ${b}`,
  (a,b)=>`chart ${a} next to ${b}`, (a,b)=>`${a} vs ${b}`,
];
const singleForms = [
  name=>`show ${name}`, name=>`plot ${name}`, name=>`graph ${name}`, name=>`chart ${name}`,
  name=>`pull up ${name}`, name=>`can you plot ${name}`, name=>`pls show ${name}`, name=>name,
];
const addForms = [
  name=>`add ${name}`, name=>`also show ${name}`, name=>`include ${name}`, name=>`${name} too`,
  name=>`overlay ${name} as a line`, name=>`add ${name} to this chart`,
  name=>`put ${name} on the same chart`, name=>`and ${name}?`,
];
const date = i => Math.floor(i/12) + "-" + String(i%12+1).padStart(2,"0");
const month = s => Number(s.slice(0,4))*12 + Number(s.slice(5,7))-1;
const normalize = s => String(s || "").toLowerCase().normalize("NFKC").replace(/[^a-z0-9]/g,"");
const unique = new Map();
for (const [id,names] of topics) for (const name of [id,...names]) {
  const key=normalize(name);
  assert(!unique.has(key) || unique.get(key)===id, name);
  unique.set(key,id);
}
const resolve = text => unique.get(normalize(text));
const percentTopics = new Set([
  "headline","core","cpi","core_cpi","cpi_shelter","cpi_energy","unrate","civpart","jtsjor","jtsqur","jtshir",
  "treasury_3m","treasury_2y","treasury_5y","treasury_10y","treasury_30y","effective_fed_funds","mortgage_rate_30y",
]);

function ranges(root) {
  const available = new Map();
  for (const file of ["data","spending-data","labor-data","financial-data","fiscal-data"]) {
    const dataset=JSON.parse(fs.readFileSync(path.join(root,file+".json")));
    for (const item of dataset.series) {
      if (!topics.some(([id])=>id===item.id)) continue;
      const values=item.rates.reported || item.rates.year || item.rates.monthly;
      const finite=dataset.dates.filter((_,i)=>Number.isFinite(values[i]));
      assert(finite.length>8,item.id);
      available.set(item.id,[month(finite[0]),month(finite.at(-1))]);
    }
  }
  return available;
}

function chartCombinations(root, count, threeSeries) {
  const available=ranges(root);
  const combinations=topics.flatMap((first,i)=>topics.slice(i+1).flatMap((second,j)=>
    threeSeries ? topics.slice(i+j+2).map(third=>[first,second,third]) : [[first,second]]));
  const rows=combinations.map(combo=>{
    const bounds=combo.map(([id])=>available.get(id));
    const begin=Math.max(...bounds.map(([start])=>start));
    const end=Math.min(...bounds.map(([,end])=>end));
    const n=end-begin-23;
    return {combo,begin,capacity:n>0 ? n*(n+1)/2 : 0};
  }).filter(row=>row.capacity);
  let lower=0,upper=count;
  const total = n => rows.reduce((acc,row)=>acc+Math.min(n,row.capacity),0);
  assert(total(count)>=count,"Insufficient distinct chart and date-window combinations");
  while(lower<upper) {
    const middle=Math.ceil((lower+upper)/2);
    if(total(middle)<=count) lower=middle;
    else upper=middle-1;
  }
  let extra=count-total(lower);
  for (const row of rows) row.count=Math.min(row.capacity,lower+(extra>0 && row.capacity>lower && extra-- >0 ? 1:0));
  assert.equal(rows.reduce((sum,row)=>sum+row.count,0),count);
  return rows.filter(row=>row.count);
}

const plans = [
  [
    ["put the second line on the right axis","axis",{axis:"right",position:1}],
    ["make both lines dashed","styleAll",{line:"dashed",count:2}],
    ["shade recessions","recessions",{enabled:true}],
  ],
  [
    ["make this a scatter","scatterPlot",{mode:"line",nextMode:"scatter"}],
    ["swap scatter axes","swapScatterAxes",{mode:"scatter"}],
    ["show the OLS fit","scatterRegression",{mode:"scatter",regression:true}],
  ],
  [
    ["add the 2% target","referenceLine",{level:2,target:true,nextTarget:2}],
    ["change the target to 3%","changeReference",{targetOnly:true,level:3,priorTarget:2,nextTarget:3}],
    ["undo","undoChart",{priorTarget:3}],
  ],
  [
    ["make both lines dotted","styleAll",{line:"dotted",count:2}],
    ["put the first series on the left axis","axis",{axis:"left",position:0}],
    ["align start date with data","alignDataStart",{}],
  ],
  [
    ["make this a scatter","scatterPlot",{mode:"line",nextMode:"scatter"}],
    [null,"scatterXAxis",{mode:"scatter",firstSeries:true}],
    ["back to the time series","scatterExit",{mode:"scatter",nextMode:"line"}],
  ],
  [
    ["add recession shading","recessions",{enabled:true}],
    ["hide recessions","recessions",{enabled:false}],
    ["make the first line blue","color",{position:0,colorName:"blue"}],
  ],
];

const singleLineEdits = [
  ["make the first line dashed","linePattern",{line:"dashed",position:0}],
  ["make the third line dotted","linePattern",{line:"dotted",position:2}],
  ["make the second line bold","linePattern",{line:"bold",position:1}],
  ["make the third line blue","color",{colorName:"blue",position:2}],
  ["make the second line a bar","style",{type:"bar",position:1}],
  ["put the last line on the right axis","axis",{axis:"right",position:2}],
  ["move the second series to the left axis","axis",{axis:"left",position:1}],
  ["color the first line green","color",{colorName:"green",position:0}],
  [null,"linePattern",{line:"dotted",namedThird:true}],
];

function parse(text) {
  const parts=grammar.split(text).flatMap(splitBasketComparison);
  if (parts.length!==1) return {};
  const command=interpret(parts[0]);
  return {command,intent:grammar.chartRequestIntent(command,parts[0])};
}

const controls = new Set(["mode","nextMode","position","firstSeries","namedThird","priorTarget","nextTarget"]);
function editMatches(command, expected, chart) {
  for (const [field,value] of Object.entries(expected)) {
    if (!controls.has(field) && command[field]!==value) return false;
  }
  return (!expected.mode || expected.mode===chart.mode) &&
    (expected.priorTarget==null || expected.priorTarget===chart.target) &&
    (expected.position==null || grammar.plottedPosition(command.series,chart.ids.length)===expected.position) &&
    (!expected.namedThird || command.series==="["+chart.ids[2]+"]") &&
    (!expected.firstSeries || resolve(command.series)===chart.ids[0]);
}

function run(rows, pilot, additions) {
  const result={charts:0,initialPassed:0,additionsPassed:0,followups:0,independentEditsPassed:0,contextualEditsPassed:0,complete:0,failures:{},followupKinds:{}};
  let lastProgress=0;
  const edCache=new Map();
  const cached=text=>{
    if (!edCache.has(text)) edCache.set(text,parse(text));
    return edCache.get(text);
  };
  const fail=(key,example)=>{
    const record=result.failures[key] ??= {count:0,...example};
    record.count++;
  };
  for (const row of rows) {
    const size=pilot ? Math.min(pilotSize(additions),row.count) : row.count;
    for (let i=0;i<size;i++) {
      const rank=Math.floor(i*row.capacity/size);
      const last=Math.floor((Math.sqrt(8*rank+1)-1)/2);
      const period=[date(row.begin+rank-last*(last+1)/2),date(row.begin+last+24)];
      const ids=row.combo.map(([id])=>id);
      const label=row.combo.map(([,names],index)=>names[Math.floor(i/2**(3+index))%2]);
      if (additions===2) {
        const rotation=Math.floor(i/8)%3;
        ids.push(...ids.splice(0,rotation));
        label.push(...label.splice(0,rotation));
      }
      if (additions && Math.floor(i/32)%2) {
        label.reverse();
        ids.reverse();
      }
      const base=additions ? singleForms[i%singleForms.length](label[0]) : forms[i%forms.length](...label);
      const text=base+" from "+period.join(" to ");
      const { command, intent }=parse(text);
      grammar.clearRequestCache();
      const actual=(command?.comparisonOperands || [{series:command?.series},{series:command?.other}]).map(op=>resolve(op.series));
      const expectedIds=additions ? ids.slice(0,1) : ids;
      const valid=command?.action===(additions ? "range" : "compare") && intent==="replace" &&
        !command.comparisonOperands?.some(op=>op.candidates) &&
        expectedIds.every((id,index)=>id===actual[index]) && command.period?.join()===period.join();
      result.charts++;
      if (valid) result.initialPassed++;
      else fail("initial: "+base,{text,ids:expectedIds,period,command,intent});
      const chart={mode:"line",target:null,ids:expectedIds};
      let inContext=valid;
      const history=[];
      if (econvitalsFollowups) {
        const edit=followup(ids,i);
        const {command:parsed,intent:editIntent}=cached(edit.text);
        const id=resolve(parsed?.series);
        const next=grammar.chartSelectionAfter(editIntent,chart.ids,id ? [id] : []);
        const same=next.join()===ids.join();
        const matched=edit.kind==="add" ? parsed?.action==="select" && editIntent==="add" &&
          parsed.series==="["+edit.id+"]" && next.join()===[...ids,edit.id].join() :
          edit.kind==="growth" ? parsed?.action==="periodGrowth" && parsed.growth===edit.rate && same :
          parsed?.action==="range" && !parsed.series && !parsed.period && same &&
            (edit.years ? Number(parsed.years)===edit.years : Number(parsed.months)===edit.months);
        result.followups++;
        result.followupKinds[edit.kind]=(result.followupKinds[edit.kind] || 0)+1;
        if (matched) {
          if (edit.kind==="add") result.additionsPassed++;
          result.independentEditsPassed++;
          if(inContext) result.contextualEditsPassed++;
        } else {
          fail("follow-up: "+edit.text,{text,ids,edit,parsed,editIntent,selection:next});
          inContext=false;
        }
      }
      for (let turn=1;turn<=additions;turn++) {
        const edit=addForms[(i+Math.floor(i/8)+3*(turn-1))%addForms.length](label[turn]);
        const {command:added,intent:addIntent}=cached(edit);
        const addId=resolve(added?.series);
        const next=grammar.chartSelectionAfter(addIntent,chart.ids,addId ? [addId] : []);
        const expectedSelection=ids.slice(0,turn+1);
        const matches=["select","addChartSeries"].includes(added?.action) && addIntent==="add" &&
          next.join()===expectedSelection.join() && !added.period && !added.months;
        result.followups++;
        if (matches) {
          result.additionsPassed++;
          result.independentEditsPassed++;
          if (inContext) result.contextualEditsPassed++;
        } else {
          fail("add: "+edit,{text,history:[...history],edit,ids:expectedSelection,command:added,intent:addIntent,selection:next});
          inContext=false;
        }
        history.push(edit);
        chart.ids=expectedSelection;
      }
      const planNumber=(i+Math.floor(i/32))%plans.length;
      let plan=econvitals ? [] : plans[planNumber===2 && !ids.some(id=>percentTopics.has(id)) ? 0 : planNumber];
      if (additions===1) plan=plan.slice(0,2);
      if (additions===2) plan=[singleLineEdits[(i+Math.floor(i/8))%singleLineEdits.length]];
      for (const [phrase,action,expected] of plan) {
        const edit=phrase || (expected.namedThird ? "make "+label[2]+" dotted" : "put "+label[0]+" on the x axis");
        const {command:parsed,intent:editIntent}=cached(edit);
        const matches=parsed?.action===action && (additions!==2 || editIntent==="edit") && editMatches(parsed,expected,chart);
        result.followups++;
        if (matches) {
          result.independentEditsPassed++;
          if (inContext) result.contextualEditsPassed++;
        } else {
          fail("edit: "+edit,{text,history:[...history],edit,action,expected,parsed});
          inContext=false;
        }
        // Advance the expected chart state even after a failure to diagnose
        // separate edit regressions without counting prerequisite errors twice.
        if(expected.nextMode) chart.mode=expected.nextMode;
        if(expected.nextTarget) chart.target=expected.nextTarget;
        history.push(edit);
      }
      if (inContext) result.complete++;
    }
    if (!pilot && result.charts-lastProgress>=100000) {
      parentPort.postMessage({progress:result.charts-lastProgress});
      lastProgress=result.charts;
    }
  }
  return {result,progress:result.charts-lastProgress};
}

const pilotSize = additions => econvitalsFollowups ? 192 : additions===2 ? 16 : additions===1 ? 128 : 64;

async function main() {
  const [countText,output,...flags]=process.argv.slice(2);
  const pilot=flags.includes("--pilot");
  const additions=flags.includes("--three-series") ? 2 : flags.includes("--add-series") ? 1 : 0;
  assert(!econvitals || additions===0,"The EconVitals profile tests initial chart requests");
  const count=Number(countText);
  const rows=chartCombinations(process.env.CHART_GENIE_DASHBOARD,count,additions===2);
  const jobs=Math.min(rows.length,Number(process.env.CHART_GENIE_JOBS) || Math.min(12,os.availableParallelism()));
  const shards=Array.from({length:jobs},(_,i)=>rows.filter((_,index)=>index%jobs===i));
  let checked=0;
  let reported=0;
  const results=await Promise.all(shards.map(shard=>new Promise((done,reject)=>{
    const worker=new Worker(__filename,{workerData:{rows:shard,pilot,additions,econvitals,econvitalsFollowups}});
    worker.on("message",({result,progress})=>{
      checked+=progress;
      if (!pilot && (checked-reported>=1000000 || checked===count)) {
        console.log("Chart requests checked:",checked,"of",count);
        reported=checked;
      }
      if (result) done(result);
    });
    worker.once("error",reject);
    worker.once("exit",code=>{if(code) reject(Error("Worker exited with "+code));});
  })));
  const summary={[additions===2 ? "triples" : "pairs"]:rows.length,charts:0,initialPassed:0,additionsPassed:0,followups:0,independentEditsPassed:0,contextualEditsPassed:0,complete:0,failures:{},followupKinds:{}};
  for(const result of results) {
    for(const [key,value] of Object.entries(result)) if(typeof value==="number") summary[key]+=value;
    for(const [key,value] of Object.entries(result.followupKinds)) summary.followupKinds[key]=(summary.followupKinds[key] || 0)+value;
    for (const [key,record] of Object.entries(result.failures)) {
      if (summary.failures[key]) summary.failures[key].count+=record.count;
      else summary.failures[key]=record;
    }
  }
  assert.equal(summary.charts,pilot ? rows.reduce((n,row)=>n+Math.min(pilotSize(additions),row.count),0) : count);
  assert.equal(summary.followups,econvitalsFollowups ? summary.charts : econvitals ? 0 : summary.charts*3);
  fs.writeFileSync(output,JSON.stringify(summary,null,2));
  console.log(JSON.stringify({...summary,failures:Object.keys(summary.failures).length}));
}

if (isMainThread) main().catch(error=>{console.error(error);process.exitCode=1;});
else parentPort.postMessage(run(workerData.rows,workerData.pilot,workerData.additions));
