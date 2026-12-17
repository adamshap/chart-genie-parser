"use strict";

const assert=require("node:assert/strict");
const fs=require("node:fs");
const {Worker,isMainThread,workerData,parentPort}=require("node:worker_threads");
const {interpret}=require("../financial-interpret.cjs");
const {split}=require("../chart-commands.cjs");

const pairs=[];
function family(qualifiers,terms,rate) {
  for (const qualifier of qualifiers) for (const [y,names] of terms) for (const [x,others] of terms) {
    if(y===x) continue;
    for (const name of names) for (const other of others) {
      pairs.push({left:name,right:other+" "+qualifier,y,x,rate});
      pairs.push({left:name+" "+qualifier,right:other,y,x,rate});
    }
  }
}
const used=["used","uesd","preowned","pre-owned","secondhand","second hand"];
const fresh=["new","nwe","brand new","brand-new"];
for(const noun of ["car","cars","auto","autos","automobile","vehicle","motor vehicles"]) {
  family([noun+" inflation",noun+" price growth",noun+" inflaiton",noun+" PCE inflation"],
    [["pce_detail_price_12",used],["pce_detail_price_5",fresh]],"year");
  family([noun+" prices",noun+" price indexes"],[["pce_detail_price_12",used],["pce_detail_price_5",fresh]],"level");
  family([noun+" CPI inflation"],
    [["cpi_detail_seta02",used],[/vehicle/.test(noun)?"cpi_detail_seta01":"cpi_detail_ss45011",fresh]],"year");
  family(["CPI "+noun+" prices"],[["cpi_detail_seta02",used],[/vehicle/.test(noun)?"cpi_detail_seta01":"cpi_detail_ss45011",fresh]],"level");
}
for(const [basket,head,core] of [["CPI","cpi","core_cpi"],["PCE","headline","core"],["PPI","ppi","ppi_core"]]) {
  family([basket,basket+" inflation",basket+" price growth"],[[head,["headline","overall","all items","total"]],[core,["core","underlying"]]],"year");
}
family(["consumer spending","household spending","PCE spending","personal consumption"],
  [["real_pce",["real","inflation adjusted","inflation-adjusted"]],["nominal_pce",["nominal","current dollar","current-dollar"]]]);
family(["retail sales","retail spending"],
  [["real_retail",["real","inflation adjusted","inflation-adjusted"]],["nominal_retail",["nominal","current dollar","current-dollar"]]]);
family(["Treasury","Treasury yield","Treasury yields","Treasury interest rates"],[1,2,5,10,20,30].map(n=>
  ["treasury_"+n+"y",[String(n),n+"y",n+"yr",n+"-year",n+" year"]]));

const leads=["","show ","show me ","shwo ","plot ","graph ","compare ","chart ","gimme ","pull up ","let me see ",
  "i want to see ","can u show ","could you plot ","please compare ","pls chart ","plz plot ","would you graph "];
const forms=leads.flatMap(lead=>["vs","vs.","v","v.","versus","against","compared with","alongside",...(lead?["and"]:[])]
  .map(join=>({lead,join})));
const endings=["","?","!"];
const windows=[[]];
const month=i=>(1995+Math.floor(i/12))+"-"+String(i%12+1).padStart(2,"0");
for(let i=0;i<120;i++) windows.push([month(i*2),month(i*2+24+i%36)]);

const capacity=pairs.length*forms.length*windows.length*endings.length;
const stride=65537;
const gcd=(a,b)=>b?gcd(b,a%b):a;
assert.equal(gcd(stride,capacity),1);
assert.equal(new Set(pairs.map(pair=>pair.left+"|"+pair.right)).size,pairs.length);

function run(start,end) {
  assert(end<=capacity);
  let failed=0;
  const samples=[];
  for(let i=start;i<end;i++) {
    let index=i*stride%capacity;
    const {left,right,y,x,rate}=pairs[index%pairs.length];index=Math.floor(index/pairs.length);
    const {lead,join}=forms[index%forms.length];index=Math.floor(index/forms.length);
    const window=windows[index%windows.length];index=Math.floor(index/windows.length);
    const text=lead+left+" "+join+" "+right+(window.length ? " from "+window.join(" to ") : "")+endings[index%endings.length];
    const parts=split(text), result=parts.length===1 && interpret(parts[0]);
    if(result?.action==="compare" && result.series==="["+y+"]" && result.other==="["+x+"]" && result.rate===rate &&
       result.period?.join()=== (window.length ? window.join() : undefined)) continue;
    failed++;
    if(samples.length<12) samples.push({text,expected:[y,x],actual:result});
  }
  return {tested:end-start,failed,samples};
}

async function main() {
  const count=Number(process.argv[2] || 5_000_000);
  const jobs=Number(process.env.CHART_GENIE_JOBS || 10);
  const rows=await Promise.all(Array.from({length:jobs},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(__filename,{workerData:{start:Math.floor(i*count/jobs),end:Math.floor((i+1)*count/jobs)}});
    worker.once("message",resolve);
    worker.once("error",reject);
    worker.once("exit",code=>{if(code)reject(Error("Worker exit "+code));});
  })));
  const result={tested:rows.reduce((sum,row)=>sum+row.tested,0),failed:rows.reduce((sum,row)=>sum+row.failed,0),
    samples:rows.flatMap(row=>row.samples).slice(0,24)};
  assert.equal(result.tested,count);
  if(process.argv[3]) fs.writeFileSync(process.argv[3],JSON.stringify(result,null,2)+"\n");
  console.log(JSON.stringify(result,null,2));
  if(result.failed) process.exitCode=1;
}

if(isMainThread) main().catch(error=>{console.error(error);process.exitCode=1;});
else parentPort.postMessage(run(workerData.start,workerData.end));
