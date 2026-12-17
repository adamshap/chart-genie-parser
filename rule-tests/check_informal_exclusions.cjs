"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const {gunzipSync} = require("node:zlib");
const {Worker,isMainThread,workerData,parentPort} = require("node:worker_threads");
const {interpret} = require("../financial-interpret.cjs");
const {pceExclusionPlan} = require("../chart-commands.cjs");

const cases = [
  [6,"seta01","new car|brand new cars|new automobile|new cra|new car price|new passenger cars"],
  [5,"seta01","new vehicle|new cars and trucks|new motor vehicls"],
  [13,"seta02","used car|second hand cars|used auto|used cras"],
  [12,"seta02","used vehicles|second-hand vehicles|used vechicles"],
  [115,"setb01","gas for cars|pump gas|petrol|gasoline at the pump|gasolne"],
  [170,"sehf01","electric bill|electric bills|power bills|electric power|electrcity"],
  [171,"sehf02","piped gas|utility gas|natural gas bills|gas bill"],
  [169,"sehf","home energy services|electricity and gas|energy services"],
  [73,"saf11","groceries|grocery prices|food at home|groceres"],
  [370,"sa0l1e","food & energy|energy and food|food plus energy"],
  [371,"sa0le","all energy|energy costs"],
  [153,"sa0l2","housing shelter|shelter costs|sheltr"],
  [154,"seha","apartment rent|tenant rent|rent paid by tenants|appartment rent"],
  [172,"sa0l5","healthcare|medical costs|heath care"],
  [175,"semc02","dentist visits|dentist bills|dental care|dentl care"],
  [183,"semd01","hospital bills|hospital care|hospitals"],
  [80,"sefc","meat from cattle|beef prices|beff"],
  [83,"seff","poultry meat|poultry prices"],
  [86,"sefj01","milk at the store|fresh milk|milk prices"],
  [88,"sefh","chicken eggs|carton of eggs|eggs at the store|eggs prices"],
  [97,"sefp01","coffee at the store|coffee bought at the store|coffee prices|cofee"],
  [102,"sefw01","beer bought at the store|beer at home|beer prices"],
  [141,"sega","tobacco products|smoking products|tobaco"],
  [104,"saa","clothes|cloths|clothing and shoes"],
  [112,"seae","shoe|shoes|footwear"],
  [25,"sehj","home furniture|household furniture|furnture"],
  [207,"setg01","plane ticket|plane tickets|airline ticket|airline tickets|flight tickets|air travel|airfare|airfrre"],
  [289,"seee03","home internet|internet bills|internet service|intrnet"],
  [309,"segc01","haircuts|hair cuts|barber visits|haircutts"],
  [316,"seeb03","daycare|childcare|child care fees|childc are"],
  [235,"sefv","eating out|restaurant meals|restaurants"],
  [21,"setc01","car tyres|car tires|vehicle tires|tyres"],
  [279,"sete","car insurance|auto insurance|vehicle insurance|auto insurace"],
  [123,null,"prescription medicine|prescriptions|prescripton drugs"],
];

const starters = ["show ", "Show me ", "plot ", "Chart ", "graph ", "calculate ", "compute ",
  "display ", "Could you show me ", "I want to see ", "pls show ", "can u plot ", "shwo ", "please graph "];
const connectors = [" less ", " minus ", " without ", " excluding ", " ex ", " leaving out ", " except for "];
const rates = [["","year"],["y/y ","year"],["m/m ","monthly"],["monthly ","monthly"]];
const endings = ["","?","."];
const month = n => (2013+Math.floor(n/12))+"-"+String(n%12+1).padStart(2,"0");
const windows = [[null,null]];
for(let first=0;first<128;first+=2) {
  for(const lag of [12,18,24,30,36,42,48]) windows.push([month(first),month(first+lag)]);
}

function load(prefix) {
  const dashboard=process.env.CHART_GENIE_DASHBOARD;
  assert(dashboard,"Set CHART_GENIE_DASHBOARD to the dashboard checkout");
  return JSON.parse(gunzipSync(fs.readFileSync(path.join(dashboard,prefix+"-detail-data.json.gz"))));
}

function casesFor(index) {
  return cases.flatMap(([pce,cpi,wording])=>index==="pce" || cpi ? wording.split("|").map(term=>({
    term,id:index==="pce" ? pce : "cpi_detail_"+cpi
  })) : []);
}

function validateCategories(index,entries) {
  const {series}=load(index);
  if (index==="pce") {
    const prices=new Map(series.filter(s=>s.detail_kind==="price").map(s=>[s.detail_line,s]));
    const nominal=new Map(series.filter(s=>s.detail_kind==="nominal").map(s=>[s.detail_line,s]));
    const rows=[...nominal.values()].map(s=>prices.get(s.detail_line) || s);
    for(const id of new Set(entries.map(e=>e.id))) {
      const plan=pceExclusionPlan(rows,[id],"headline");
      assert(!plan.error,id+": "+plan.error);
      if (plan.official) assert(prices.get(plan.official).levels.some(Number.isFinite),id);
      else for (const {line} of [{line:plan.base},...plan.components]) {
        assert(prices.get(line)?.levels.some(Number.isFinite),line);
        assert(nominal.get(line)?.levels.some(Number.isFinite),line);
      }
    }
  } else for(const id of new Set(entries.map(e=>e.id))) {
    const item=series.find(s=>s.id===id);
    assert(item?.exclusion_category,id+": no weighted CPI category");
    for(const rate of ["year","monthly"])
      assert(item.rates["exclusion_"+rate]?.some(Number.isFinite),id+": no "+rate+" data");
  }
}

function test(index,start,end) {
  const terms=casesFor(index);
  const forms=starters.flatMap(lead=>connectors.flatMap(join=>rates.flatMap(([prefix,rate])=>
    endings.map(ending=>({lead,join,prefix,rate,ending})))));
  const size=terms.length*forms.length;
  const misses=new Map();
  for(let i=start;i<end;i++) {
    // Cover every wording and phrase shape before moving to another date window.
    const {term,id}=terms[i%terms.length];
    const {lead,join,prefix,rate,ending}=forms[Math.floor(i/terms.length)%forms.length];
    const period=windows[Math.floor(i/size)];
    const date=period[0] ? " from "+period.join(" to ") : "";
    const ask=lead+prefix+index.toUpperCase()+join+term+date+ending;
    const command=interpret(ask);
    if(command?.action===index+"Basket" && command.basis==="headline" && command.categoryId===id &&
       (command.rate || "year")===rate && (command.period?.[0] || null)===period[0] &&
       (command.period?.[1] || null)===period[1]) continue;
    const key=[term,lead,join,prefix].join("|");
    const group=misses.get(key) || {ask,id,command,count:0};
    group.count++;
    misses.set(key,group);
  }
  const failures=[...misses.values()];
  const missed=failures.reduce((sum,r)=>sum+r.count,0);
  return {tested:end-start,passed:end-start-missed,missed,failures};
}

async function main() {
  const count=Number(process.argv[2] || 3_000_000);
  const output=process.argv[3];
  const indexes=process.argv[4] ? [process.argv[4]] : ["pce","cpi"];
  const jobs=Math.min(Number(process.env.CHART_GENIE_JOBS)||10,os.availableParallelism());
  const results={};
  for(const index of indexes) {
    const terms=casesFor(index);
    assert.equal(new Set(terms.map(e=>e.term)).size,terms.length);
    assert(count<=terms.length*starters.length*connectors.length*rates.length*endings.length*windows.length);
    validateCategories(index,terms);
    const stats={tested:0,passed:0,missed:0,phrases:terms.length,categories:new Set(terms.map(e=>e.id)).size};
    const failures=[];
    await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
      const w=new Worker(__filename,{workerData:{index,start:Math.floor(i*count/jobs),end:Math.floor((i+1)*count/jobs)}});
      w.once("error",reject);
      w.once("exit",code=>{if(code)reject(new Error("worker exit "+code));});
      w.once("message",result=>{
        for(const key of ["tested","passed","missed"]) stats[key]+=result[key];
        failures.push(...result.failures);
        console.log(index,JSON.stringify(stats));
        resolve();
      });
    })));
    assert.equal(stats.tested,count);
    results[index]={...stats,failures:failures.slice(0,150)};
    if(output) fs.writeFileSync(output,JSON.stringify(results,null,2)+"\n");
    if(stats.missed) process.exitCode=1;
  }
}
if(isMainThread) main().catch(error=>{console.error(error);process.exitCode=1;});
else parentPort.postMessage(test(workerData.index,workerData.start,workerData.end));
