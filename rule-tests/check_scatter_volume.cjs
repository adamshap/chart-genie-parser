"use strict";

const assert=require("node:assert/strict");
const fs=require("node:fs");
const {Worker,isMainThread,workerData,parentPort}=require("node:worker_threads");
const {interpret}=require("../financial-interpret.cjs");
const {split}=require("../chart-commands.cjs");

const count=Number(process.argv[2] || 30_000_000);
const entries={
  core:["Core PCE","core PCE inflation"], headline:["headline PCE","overall PCE inflation"],
  cpi:["CPI","CPI inflation"], core_cpi:["core CPI","core consumer price inflation"],
  unrate:["unemployment rate","jobless rate"], civpart:["labor force participation rate","workforce participation"],
  u6rate:["U-6","U6"], payems_change:["payroll gains","net jobs added"],
  icsa:["initial jobless claims","new unemployment claims"], consumer_sentiment:["Michigan","Michigan sentiment"],
  effective_fed_funds:["fed funds rate","effective federal funds rate"], sofr:["SOFR","secured overnight financing rate"],
  sf_fed_proxy_funds_rate:["proxy rate","SF Fed proxy funds rate"], treasury_10y:["10-year Treasury yield","10 year Treasury yield"],
  treasury_2y:["2-year Treasury yield","2 year Treasury yield"], mortgage_rate_30y:["mortgage rates","30-year fixed mortgage rate"],
  commodity_wti:["WTI crude oil","oil prices"], real_gdp:["real GDP","inflation adjusted GDP"],
  real_pce:["real PCE","real consumer spending"], real_retail:["real retail sales","real retail"],
  gscpi:["global supply chain pressure index","global supply chain pressures index"],
  manufacturing_production:["manufacturing output","manufacturing production"], real_disposable_income:["real disposable income"],
  housing_starts:["housing starts","new housing starts"], housing_permits:["building permits","housing permits"],
  exp_mich_1:["Michigan one-year inflation expectations","Michigan 1-year inflation expectations"],
  exp_mich_5_10:["Michigan long-term inflation expectations"],
  SP500:["S&P 500","SP500"], NASDAQCOM:["Nasdaq","Nasdaq Composite"], RUT:["Russell 2000","RUT"],
};
const aliases=Object.entries(entries).flatMap(([id,names])=>names.map(name=>({id,name})));
const pairs=aliases.flatMap(y=>aliases.filter(x=>x.id!==y.id).map(x=>({y,x})));
const verbs=["","show ","make ","draw ","plot ","create ","give me ","can you show ","could u draw ","pls plot ","kindly show "];
const front=["scatter ","scatter plot of ","scatter chart for ","scatter graph comparing ","scater plot of ","dot plot of ","x-y plot of "];
const tail=["vs","versus","against","and","alongside","on"];
const start=verbs.flatMap(verb=>front.map(form=>verb+form));
const forms=[
  ...start.flatMap(lead=>tail.map(separator=>(y,x)=>lead+y+" "+separator+" "+x)),
  ...["plot","show","graph","chart","compare"].flatMap(lead=>tail.map(separator=>(y,x)=>lead+" "+y+" "+separator+" "+x+" as a scatter plot")),
  ...["scatter plot with","make a scatter plot with","draw a scatter plot with"].flatMap(lead=>[
    (y,x)=>lead+" "+x+" on the x axis and "+y+" on the y axis",
    (y,x)=>lead+" "+y+" on y and "+x+" on x",
  ]),
];
const fits=[""," with a regression line"," with linear regression and equation"," including a best-fit line",
  " plus the equation"," with OLS fit"," showing a fitted line"," with regression and R-squared"];
const windows=[["",null]];
for (let offset=0;offset<96;offset++) {
  const month=n=>(1995+Math.floor(n/12))+"-"+String(n%12+1).padStart(2,"0");
  const range=[month(3*offset),month(3*offset+60+offset%13)];
  windows.push([" from "+range.join(" to "),range]);
}
const endings=["","?","!"];
const axisEdits=[
  name=>"put "+name+" on the x axis",
  name=>"please use "+name+" as x-axis",
  name=>"set x-axis to "+name,
  name=>"make "+name+" the x axis",
  name=>"could u move "+name+" to the x axis",
  name=>"x axis = "+name,
  name=>"ptu "+name+" on xaxis",
  name=>"switch the horizontal axis to "+name,
];
const stride=65537;
const gcd=(a,b)=>b?gcd(b,a%b):a;

function run(low,high) {
  const possible=pairs.length*forms.length*fits.length*windows.length*endings.length;
  assert(high<=possible && gcd(stride,possible)===1);
  let missed=0, regression=0, axisTested=0, axisMissed=0;
  const failures=[], failureGroups={};
  function fail(reason, example) {
    if (failures.length<16) failures.push(example);
    const group=failureGroups[reason] ??= {count:0,example};
    group.count++;
  }
  for (let i=low;i<high;i++) {
    let position=i*stride%possible;
    const {y,x}=pairs[position%pairs.length];position=Math.floor(position/pairs.length);
    const form=forms[position%forms.length];position=Math.floor(position/forms.length);
    const fit=fits[position%fits.length];position=Math.floor(position/fits.length);
    const [time,period]=windows[position%windows.length];position=Math.floor(position/windows.length);
    const prompt=form(y.name,x.name)+(i%2 ? fit+time : time+fit)+endings[position%endings.length];
    const requests=split(prompt);
    const actual=requests.length===1 && interpret(requests[0]);
    if (actual?.action==="scatterPlot" && actual.series==="["+y.id+"]" && actual.other==="["+x.id+"]" &&
        actual.regression===Boolean(fit) && actual.period?.join()===period?.join()) {
      if(fit) regression++;
      if (i%10===0) {
        const turn=Math.floor(i/10);
        const target=[y,x,aliases[Math.floor(turn/8)%aliases.length]][turn%3];
        const followup=axisEdits[turn%axisEdits.length](target.name)+endings[Math.floor(turn/3)%endings.length];
        const parts=split(followup), edit=parts.length===1 && interpret(parts[0]);
        axisTested++;
        if (edit?.action!=="scatterXAxis" || edit.series!=="["+target.id+"]") {
          axisMissed++;
          fail(edit?.comparisonOperands?.some(operand=>operand.candidates) ? "unexpected axis clarification" :
            edit?.action==="scatterXAxis" ? "wrong replacement axis" : "missing axis edit",
            {prompt,followup,expected:target.id,actual:edit});
        }
      }
      continue;
    }
    missed++;
    fail(actual?.comparisonOperands?.some(operand=>operand.candidates) ? "unexpected scatter clarification" :
      actual?.action!=="scatterPlot" ? "missing scatter" :
      actual.series!=="["+y.id+"]" || actual.other!=="["+x.id+"]" ? "wrong scatter series" :
      "wrong scatter options", {prompt,expected:{y:y.id,x:x.id,regression:Boolean(fit),period},actual});
  }
  return {tested:high-low,missed,regression,axisTested,axisMissed,failures,failureGroups};
}

async function main() {
  const jobs=Number(process.env.CHART_GENIE_JOBS || 10);
  const rows=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:{low:Math.floor(i*count/jobs),high:Math.floor((i+1)*count/jobs)}});
    worker.once("message",resolve);
    worker.once("error",reject);
    worker.once("exit",code=>{if(code)reject(Error("Worker exit "+code));});
  })));
  const tested=rows.reduce((sum,row)=>sum+row.tested,0),missed=rows.reduce((sum,row)=>sum+row.missed,0);
  const failureGroups={};
  for (const row of rows) for (const [reason,entry] of Object.entries(row.failureGroups)) {
    const group=failureGroups[reason] ??= {count:0,example:entry.example};
    group.count+=entry.count;
  }
  const result={tested,passed:tested-missed,missed,regression:rows.reduce((sum,row)=>sum+row.regression,0),
    axisEditsTested:rows.reduce((sum,row)=>sum+row.axisTested,0),axisEditsMissed:rows.reduce((sum,row)=>sum+row.axisMissed,0),
    pairs:pairs.length,forms:forms.length,failures:rows.flatMap(row=>row.failures).slice(0,60),failureGroups};
  assert.equal(tested,count);
  if (process.argv[3]) fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2)+"\n");
  console.log(JSON.stringify({...result,failures:result.failures.slice(0,8)},null,2));
  if (missed || result.axisEditsMissed) process.exitCode=1;
}
if (isMainThread) main().catch(error=>{console.error(error);process.exitCode=1;});
else parentPort.postMessage(run(workerData.low,workerData.high));
