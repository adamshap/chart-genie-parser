"use strict";

const assert = require("node:assert/strict");
const {readFileSync,writeFileSync} = require("node:fs");
const {resolve} = require("node:path");
const {gunzipSync} = require("node:zlib");
const {interpret} = require("../financial-interpret.cjs");

const dashboard = resolve(process.argv[2]);
const count = Number(process.argv[3] || 20_000_000);
const {plan,rates,totalId,components} = require(resolve(dashboard,"assets/cpi-basket.js"));
const {dates,series} = JSON.parse(gunzipSync(readFileSync(resolve(dashboard,"cpi-detail-data.json.gz"))));
const catalog = new Map(series.map(row=>[row.id,row]));
const total = catalog.get(totalId).rates.exclusion_nsa;
const terms = Object.entries({
  seta01:["new cars","brand new automobiles","new cra","new vehicles"],
  seta02:["used cars","second hand cars","used cras"],
  sehk01:["washing machines","clothes washers","dishwashers","major appliances"],
  setb01:["gasoline","pump gas","petrol","gasolne"],
  sehf01:["electric bills","electricity","electrcity"],
  sehf02:["piped gas","utility gas","gas bills"],
  saf11:["food at home","groceries","groceres"],
  saf11211:["meats"],
  sefc:["beef","beef and veal","beff"],
  seff:["poultry","poultry meat"],
  sefh:["eggs","chicken eggs"],
  sefp01:["coffee at the store","coffee","cofee"],
  sefv:["restaurant meals","eating out"],
  sefw01:["beer at home","beer bought at the store"],
  seha:["apartment rent","tenant rent","appartment rent"],
  sa0l2:["shelter","sheltr"],
  semc02:["dentist visits","dentist bills","dentl care"],
  sa0l5:["medical care","healthcare","heath care"],
  seaf:["infants' and toddlers' apparel"],
  seae:["shoes","footwear"],
  saa:["clothing","cloths"],
  setg01:["plane tickets","airfare","airfrre"],
  setc01:["tires","car tyres"],
  seeb03:["childcare","daycare","childc are"],
  seee03:["home internet","internet bills","intrnet"],
  segc01:["haircuts","barber visits","haircutts"],
  sa0l1:["food","all food"],
  sa0le:["energy","all energy"],
  sa0l1e:["food and energy","food & energy"],
}).flatMap(([code,names])=>names.map(name=>({name,id:"cpi_detail_"+code})));

const leads=["show","plot","could you show me","can u plot","shwo","chart"];
const joins=["less","minus","without","excluding","w/o","leaving out"];
const suffixes=["","?","."];
const starts=["","y/y","m/m","monthly"];
const wording=[
  term=>`take out ${term} too`,
  term=>`also leave out ${term}`,
  term=>`take ${term} out too`,
  term=>`remove ${term} as well`,
  term=>`omit ${term} too`,
  term=>`drop ${term} also`,
  term=>`please exclude ${term} too`,
  term=>`also strip out ${term}`,
  term=>`can u remove ${term} too`,
  term=>`and could you please leave ${term} out as well`,
];
const windowStart=dates.indexOf("2018-01");
const windows=Array.from({length:24},(_,i)=>[dates[windowStart+3*i],dates[windowStart+3*i+18+(i%10)]]);
const baseForms=leads.flatMap(lead=>joins.flatMap(join=>starts.map(start=>({lead,join,start}))));
const followForms=wording.flatMap(make=>suffixes.map(suffix=>term=>make(term)+suffix));
const failures=new Map();
function fail(key,example) {
  const hit=failures.get(key) || {count:0,example};
  hit.count++;
  failures.set(key,hit);
}

const follow=terms.map(term=>followForms.map(form=>{
  const ask=form(term.name), result=interpret(ask);
  const ok=result?.action==="extendInflationExclusion" && result.cpi?.categoryId===term.id;
  return {ok,ask,result};
}));
const base=terms.map(term=>baseForms.map(({lead,join,start})=>windows.map(([from,to])=>{
  const ask=[lead,start,"CPI",join,term.name,"from",from,"to",to].filter(Boolean).join(" ");
  const result=interpret(ask), rate=["m/m","monthly"].includes(start) ? "monthly" : "year";
  const ok=result?.action==="cpiBasket" && result.categoryId===term.id &&
    (result.rate || "year")===rate && result.period?.join()===from+","+to;
  return {ok,ask,result,rate};
})));

// Resolve independent category pairs once, then exercise the planner for every
// valid conversation. The rate histories are deterministic for each basket.
const stories=[];
const baskets=new Map();
function history(ids,rate) {
  const key=ids.join()+"|"+rate;
  if (!baskets.has(key)) {
    const values=ids.length===1 ? catalog.get(ids[0]).rates["exclusion_"+rate]
      : rates(dates,total,ids.slice(1).map(id=>({
          prices:catalog.get(id).rates.exclusion_nsa,weights:catalog.get(id).exclusion_weights
        })),rate);
    baskets.set(key,values);
  }
  return baskets.get(key);
}
for (const [first,a] of terms.entries()) for (const [second,b] of terms.entries()) {
  const expected=plan(catalog,[a.id,b.id]);
  if (!expected.error) stories.push({first,second,expected:expected.ids.join(),ids:expected.ids,categoryIds:expected.categoryIds});
}
const possible=stories.length*baseForms.length*windows.length*followForms.length;
assert(count<=possible);
assert.notEqual(possible%524287,0);

const dateIndex=new Map(dates.map((date,i)=>[date,i]));
function independentGrowth(ids,rate) {
  const categories=ids.slice(1).map(id=>catalog.get(id));
  const lag=rate==="year" ? 12 : 1;
  function relative(i,year) {
    const anchor=dateIndex.get((year-1)+"-12");
    let remainingCost=total[i]/total[anchor]*100, initialCost=100;
    for (const row of categories) {
      const cost=row.exclusion_weights[year-1]*100;
      if (!(row.rates.exclusion_nsa[i]>0)) return null;
      remainingCost-=cost*row.rates.exclusion_nsa[i]/row.rates.exclusion_nsa[anchor];
      initialCost-=cost;
    }
    return total[i]>0 && initialCost>0 && remainingCost>0 ? remainingCost/initialCost : null;
  }
  return dates.map((date,i)=>{
    if (i<lag) return null;
    const year=Number(date.slice(0,4)), prior=dates[i-lag], priorYear=Number(prior.slice(0,4));
    const end=relative(i,year);
    if (!end) return null;
    if (prior===String(year-1)+"-12") return 100*(end-1);
    const start=relative(i-lag,priorYear);
    const bridge=priorYear===year ? 1 : relative(dateIndex.get(priorYear+"-12"),priorYear);
    return start && bridge ? 100*(end*bridge/start-1) : null;
  });
}
const coverage=new Map();
let tested=0, weighted=0, official=0, unavailable=0;
for (let i=0;i<count;i++) {
  // Co-prime strides sample the full space of distinct conversations.
  let position=(i*524287)%possible;
  const {first,second,expected,ids,categoryIds}=stories[position%stories.length];
  position=Math.floor(position/stories.length);
  const shape=position%baseForms.length;
  position=Math.floor(position/baseForms.length);
  const window=position%windows.length;
  const phrase=Math.floor(position/windows.length);
  const a=base[first][shape][window], b=follow[second][phrase];
  tested++;
  if (!a.ok) {fail("initial|"+terms[first].name+"|"+shape,a);continue;}
  if (!b.ok) {fail("follow-up|"+terms[second].name+"|"+phrase,b);continue;}
  const actual=plan(catalog,[...components(a.result.categoryId),b.result.cpi.categoryId]);
  if (actual.ids?.join()!==expected || actual.categoryIds.join()!==categoryIds.join()) {
    fail("basket|"+first+"|"+second,{a:a.ask,b:b.ask,actual,expected});
    continue;
  }
  const key=expected+"|"+a.rate;
  if (!coverage.has(key)) {
    const observations=history(ids,a.rate);
    if (ids.length>1) {
      const independentlyCalculated=independentGrowth(ids,a.rate);
      for (const [index,value] of independentlyCalculated.entries()) {
        if (value===null && observations[index]===null ||
            value!==null && observations[index]!==null && Math.abs(value-observations[index])<1e-10) continue;
        fail("calculation|"+key,{date:dates[index],expected:value,actual:observations[index]});
      }
    }
    // Track available observations separately from date windows with no overlap.
    const sums=[0];
    observations?.forEach(value=>sums.push(sums.at(-1)+Number(Number.isFinite(value))));
    coverage.set(key,windows.map(([from,to])=>sums[dates.indexOf(to)+1]>sums[dates.indexOf(from)]));
  }
  if (!coverage.get(key)[window]) {unavailable++;continue;}
  if (ids.length>1) weighted++;
  else if (actual.official) official++;
}
const missed=[...failures.values()].reduce((sum,item)=>sum+item.count,0);
const result={tested,passed:tested-missed,missed,weighted,official,unavailable,
  initialPhrasings:terms.length*baseForms.length*windows.length,followUpPhrasings:terms.length*followForms.length,
  validatedRateHistories:baskets.size,failures:[...failures.entries()].slice(0,60)};
if (process.argv[4]) writeFileSync(process.argv[4],JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify({...result,failures:result.failures.slice(0,8)},null,2));
if (missed) process.exitCode=1;
