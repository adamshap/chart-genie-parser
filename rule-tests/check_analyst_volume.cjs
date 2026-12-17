"use strict";
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { Worker, isMainThread, parentPort, workerData } = require("node:worker_threads");
const grammar = require("../chart-commands.cjs");
const {interpret} = require("../financial-interpret.cjs");
const dashboard = process.env.CHART_GENIE_DASHBOARD;
const finance = JSON.parse(fs.readFileSync(path.join(dashboard, "financial-data.json")));
const fiscal = JSON.parse(fs.readFileSync(path.join(dashboard, "fiscal-data.json")));
const all = [...finance.series, ...fiscal.series];
const key = text => text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
  .replace(/\b(\d+)[ -]?(?:years?|yrs?)\b/g,"$1 year").replace(/\b(\d+)[ -]?(?:months?|mos?)\b/g,"$1 month")
  .replace(/&/g," and ").replace(/[^a-z0-9]+/g," ").trim();
const aliases = row => [row.name, ...row.aliases, row.id];
const lookup = grammar.createSeriesLookup(all.map(item => ({item, keys:aliases(item).map(key)})),new Map(),new Map());
const limits = Object.fromEntries([finance,fiscal].flatMap(d=>d.series.map(s=>{
  const v=s.rates.reported;
  return [s.id,[d.dates[v.findIndex(Number.isFinite)],d.dates[v.findLastIndex(Number.isFinite)]]];
})));
function spelling(s) {
  return s.replace(/[a-z]{4,}/i, word=>word[0]+word[2]+word[1]+word.slice(3));
}
function scenarios() {
  const groups={questions:new Map(),edits:new Map()};
  const insert=(group,text,a,expected,b)=>{
    if (groups[group].has(text.toLowerCase())) return;
    const start=b && limits[b.id][0]>limits[a.id][0] ? limits[b.id][0] : limits[a.id][0];
    const end=b && limits[b.id][1]<limits[a.id][1] ? limits[b.id][1] : limits[a.id][1];
    const month=t=>Number(t.slice(0,4))*12+Number(t.slice(5))-1;
    const first=month(start), n=month(end)-first+1;
    if(n>1) groups[group].set(text.toLowerCase(),{text,first,n,expected});
  };
  for(const [i,a] of all.entries()){
    for(const s of new Set([a.name,a.aliases[0],spelling(a.name)].filter(Boolean))){
      const Q=(t,action,fields={})=>insert("questions",t,a,{action,series:a.id,...fields});
      const E=(t,action,fields={})=>insert("edits",t,a,{action,series:a.id,...fields});
      for(const lead of ["show","shwo","can u show","I want see","chart","pls plot"]) Q(lead+" "+s,"range");
      Q("How has "+s+" changed","catalogQuestion");
      for(const span of [3,6,12,24]){
        Q("Graph the "+span+"-month moving average of "+s,"overlay",{kind:"rolling",window:span});
        E("Add a "+span+"-month moving average for "+s,"overlay",{kind:"rolling",window:span});
      }
      for(const axis of ["left","right"]){
        E("pls put "+s+" on the "+axis+" axis","axis",{axis});
        E("put "+s+" on "+axis+" axis","axis",{axis});
      }
      for(const [type,plural] of [["bar","bars"],["line","lines"]]){
        E("Switch "+s+" to "+plural,"style",{type});
        E("can u show "+s+" as "+plural,"style",{type});
      }
      E("plz overlay "+s+" as a line","addChartSeries",{type:"line"});
      E("add "+s,"select");
      for(const off of [1,2,7,13,23,37]){
        const b=all[(i+off)%all.length], t=b.aliases[0]||b.name;
        const pair=(q,action)=>insert("questions",q,a,{action,series:a.id,other:b.id},b);
        pair("How does "+s+" compare with "+t,"compare");
        pair("shwo "+s+" vs "+t,"compare");
        pair("Graph "+s+" next to "+t,"compare");
        pair("I want see "+s+" against "+t,"compare");
        if(a.unit===b.unit && a.horizon===b.horizon)
          pair("What is the spread between "+s+" and "+t,"namedGap");
      }
    }
  }
  return groups;
}
const displayMonth = i => Math.floor(i/12)+"-"+String(i%12+1).padStart(2,"0");
function schedule(map,target){
  const rows=[...map.values()];
  const cap=r=>1+r.n*(r.n-1)/2;
  let lo=0,hi=target;
  while(lo<hi){const mid=Math.ceil((lo+hi)/2);
    if(rows.reduce((t,r)=>t+Math.min(mid,cap(r)),0)<=target)lo=mid;else hi=mid-1;}
  let extra=target-rows.reduce((t,r)=>t+Math.min(lo,cap(r)),0);
  return rows.map(r=>({...r,count:Math.min(cap(r),lo)+(extra>0 && cap(r)>lo?(extra--,1):0)}));
}
function run(rows){
  const stats={total:0,passed:0,stems:rows.length,misses:{},examples:[],actions:{}};
  const resolved=new Map();
  function resolve(s){
    if(!s)return null;
    if(!resolved.has(s)){
      const ids=lookup.candidates(key(s)).ids;
      resolved.set(s,ids?.length===1?ids[0]:null);
    }
    return resolved.get(s);
  }
  for(const {text,first,n,expected,count} of rows){
    const cap=n*(n-1)/2;
    for(let k=0;k<count;k++){
      // Each rank identifies one distinct date pair. Spread them over the available history.
      const rank=k?Math.floor((k-1)*cap/(count-1)):0;
      const right=Math.floor((1+Math.sqrt(1+8*rank))/2);
      const start=displayMonth(first+rank-right*(right-1)/2),end=displayMonth(first+right);
      const q=k?text+" from "+start+" to "+end:text;
      const actual=interpret(q);
      let issue=Object.keys(expected).find(f=>expected[f]!==((f==="series"||f==="other")?resolve(actual?.[f]):actual?.[f]));
      if(!issue && k && (actual.period?.[0]!==start||actual.period?.[1]!==end))issue="dates";
      stats.total++; stats.actions[expected.action]=(stats.actions[expected.action]||0)+1;
      if(!issue){stats.passed++;continue;}
      stats.misses[issue]=(stats.misses[issue]||0)+1;
      if(stats.examples.length<24 && !stats.examples.some(x=>x.text===text))stats.examples.push({text,q,expected,actual,issue});
    }
  }
  return stats;
}
async function main(){
  const groups=scenarios();
  const jobs=Number(process.env.CHART_GENIE_JOBS)||Math.min(10,os.availableParallelism());
  const results={};
  for(const [group,target] of [["questions",Number(process.argv[2])||50000000],["edits",Number(process.argv[3])||15000000]]){
    const rows=schedule(groups[group],target);
    const shards=Array.from({length:jobs},(_,i)=>rows.filter((r,j)=>j%jobs===i && r.count));
    results[group]=await Promise.all(shards.map(rows=>new Promise((resolve,reject)=>{
      const w=new Worker(__filename,{workerData:rows});
      w.once("message",resolve);w.once("error",reject);w.once("exit",code=>{if(code)reject(Error("worker exit "+code));});
    })));
    const sum=field=>results[group].reduce((s,r)=>s+r[field],0);
    console.log(group,sum("total"),"passed",sum("passed"),"stems",sum("stems"));
    if(sum("total")!==target)throw Error("Incomplete schedule");
    fs.writeFileSync(process.argv[4],JSON.stringify(results,null,2));
  }
}
if(isMainThread)main().catch(e=>{console.error(e);process.exitCode=1;});else parentPort.postMessage(run(workerData));
