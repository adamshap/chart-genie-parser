import {areas,products,payrolls,stateCodes} from "./expanded-series.mjs";

// Only accept a whole measure and location. Never silently discard a qualifier.
const clean=s=>s.toLowerCase().replace(/[’']s\b/g,"").replace(/[’'.]/g,"")
  .replace(/&/g," and ").replace(/[,·‐‑–—-]/g," ").replace(/\s+/g," ").trim();
const terms=new Map(),local=new Map(),sectors=new Map(),stateMeasures=new Map();
function add(map,id,words) {for (const word of words) if(word) map.set(clean(word),id);}
function aliases(id,...words) {add(terms,id,[id,...words]);}

for(const row of products.split("\n")) {
  const [id,...labels]=row.split("|");
  aliases(id,...labels);
}
aliases("retail_control","retail control","control retail sales","control group sales","retail control group",
  "retail sales control","control group for retail sales","control group of retail sales","retail sales excluding autos gas building materials and food services");
aliases("retail_nonstore","non store retail sales","nonstore sales","sales at nonstore retailers");
aliases("retail_grocery","grocery sales","sales at grocery stores");
aliases("retail_restaurants","food service sales","food services sales","sales at restaurants and bars");
aliases("eia_crude_stocks","oil inventories","oil stocks excluding spr","crude oil stocks ex spr","commercial crude oil stocks","inventories of crude oil");
aliases("eia_gasoline_stocks","inventories of gasoline","gasoline inventory");
aliases("eia_crude_production","oil production","domestic oil production","production of crude oil","crude output","crude oil output");
aliases("eia_refinery_utilization","refinery capacity utilization","refinery utilization rate","refinery operating rate");
for(const [size,adj] of [["",""],["domestic","domestic "],["small","small "],["large","large "]]){
  const id="bank_deposits"+(size?"_"+size:"");
  for(const noun of ["banks","commercial banks","domestically chartered commercial banks"]) {
    if(noun.startsWith("domestically") && (!size||size==="domestic")) continue;
    for(const prep of ["at","of","in","held at"]) aliases(id,"deposits "+prep+" "+adj+noun);
    aliases(id,adj+noun.slice(0,-1)+" deposits",adj+noun+" deposits");
  }
}
const loans={credit_card:["credit card","credit cards","card debt"],student_loan:["student loan","student loans","student debt"],
  auto:["auto","auto loan","auto loans","car loan","car loans","vehicle loan"],mortgage:["mortgage","mortgages","home mortgage"],
  heloc:["heloc","helocs","home equity line of credit","home equity lines of credit"],other:["other household debt"],
  total:["total household","household","all loans","household debt","total debt"]};
for(const [kind,nouns] of Object.entries(loans)) {
  const id="hhdebt_"+kind;
  for(const noun of nouns){
    for(const tail of ["balances","balance","debt","debt outstanding","loan balances","outstanding balances"])
      aliases(id,noun+" "+tail,tail+" on "+noun,tail+" for "+noun);
    for(const tail of ["delinquency","delinquencies","delinquency rate","delinquency rates","serious delinquencies",
      "serious delinquency rate","90+ days delinquent","90 day delinquency rate","90+ day delinquency rate","share 90+ days delinquent"])
      aliases(id+"_delinquency",noun+" "+tail,tail+" on "+noun,tail+" for "+noun,tail+" of "+noun);
    for(const [suffix,severity] of [["30","early"],["90","serious"]])
      for(const movement of ["flow into","flows into","transition to","transitions to","transition into","transitions into","transition rate into"])
        for(const label of [severity+" delinquency",suffix+"+ day delinquency"]) {
          const phrase=movement+" "+label;
          aliases(id+"_transition_"+suffix,noun+" "+phrase,phrase+" for "+noun,phrase+" on "+noun);
        }
  }
}
aliases("hhdebt_credit_card","bankcard balances");
aliases("hhdebt_heloc","home equity revolving balances");
aliases("hhdebt_other","other debt balances","other consumer debt");
aliases("hhdebt_student_loan","student debt","student loans outstanding");
aliases("hhdebt_total_delinquency","household debt delinquency rate (90+ days)");
aliases("hhdebt_total","household debt","total household debt","household debt balances","household debt outstanding");
aliases("hhdebt_total_delinquency_30","household debt delinquency rate","household debt in any stage of delinquency",
  "aggregate delinquency rate","share of household debt delinquent","aggregate household delinquency rate","household debt 30+ days delinquent","share of household debt in delinquency");

const otherAreas={middle_atlantic:["mid atlantic"],new_york:["new york city","nyc"],philadelphia:["philly"],minneapolis:["minneapolis st paul","twin cities"],
  washington_dc:["dc","washington d c"],tampa:["tampa bay"],dallas:["dfw","dallas fort worth"],los_angeles:["la","los angeles long beach anaheim"],
  san_francisco:["sf","bay area","san francisco bay area","san francisco oakland hayward"],riverside:["inland empire"],portland_salem:["portland"]};
const halfAreas=new Set("S24A S24B S35C S35D S48A S48B S49D S49E S49F S49G A104 A212 A213 A214 A425".split(" "));
for(const [place,code] of Object.entries(areas)){
  add(local,place,[place.replaceAll("_"," "),...otherAreas[place]||[]]);
  for(const [item,suffix] of Object.entries({sa0:"",sa0l1e:"_core",sah1:"_shelter",seha:"_rent",sehc:"_oer"})){
    aliases("local_cpi_"+place+suffix,"cuur"+code+item);
    if(place==="tampa") aliases("local_cpi_"+place+suffix+"_annual","cuus"+code+item+" s03");
    if(halfAreas.has(code)) aliases("local_cpi_"+place+suffix+"_semiannual","cuus"+code+item);
  }
}
const cpiMeasures=new Map();
add(cpiMeasures,"",["cpi","headline cpi","all items cpi","cpi all items","consumer price index","cpi index","overall cpi"]);
add(cpiMeasures,"_core",["cpi core","core cpi","core consumer price index","cpi less food and energy","cpi excluding food and energy"]);
add(cpiMeasures,"_shelter",["cpi shelter","shelter cpi","shelter index"]);
add(cpiMeasures,"_rent",["rent cpi","cpi rent","cpi rent of primary residence","rent of primary residence cpi"]);
add(cpiMeasures,"_oer",["oer","owners equivalent rent","cpi oer","oer cpi","owners equivalent rent cpi","cpi owners equivalent rent"]);

add(stateMeasures,"state_rgdp",["real gdp","real gross domestic product","real state gdp","real gross state product","real gsp","inflation adjusted gdp","rgdp"]);
add(stateMeasures,"state_gdp",["nominal gdp","gdp","state gdp","gross domestic product","gross state product","current dollar gdp","gsp","gdp in current dollars"]);
add(stateMeasures,"state_income",["personal income","state personal income","total personal income","aggregate personal income"]);
add(stateMeasures,"state_pcpi",["personal income per capita","per capita personal income","per capita income","pcpi","income per capita","personal income per person"]);
for(const [kind,words] of [["initial",["initial","new","first time"]],["continued",["continuing","continued","ongoing"]]])
  for(const word of words) for(const term of ["claims","jobless claims","ui claims","unemployment claims","unemployment insurance claims"])
    add(stateMeasures,"claims_"+kind,[word+" "+term]);
add(stateMeasures,"claims_continued",["insured unemployment","continuing benefit claims"]);
const byFips=new Map(stateCodes.split(" ").map(v=>[v.slice(0,2),v.slice(2)]));
const sectorCodes=new Map();
for(const line of payrolls.split("\n")){
  const [code,suffix,label,alias,absent,fred,exceptions]=line.split("|");
  const sector={suffix,missing:new Set(absent.split(","))};
  sectorCodes.set(code,sector);
  add(sectors,sector,[suffix.replaceAll("_"," "),label,alias]);
  if(fred) for(const abbr of byFips.values())
    if(!sector.missing.has(abbr)&&!exceptions.split(",").includes(abbr))
      aliases(payrollId(abbr,sector),abbr+fred);
}
function payrollId(abbr,sector){
  if(!sector||sector.missing.has(abbr)) return;
  return "state_payroll_"+abbr+(sector.suffix?"_"+sector.suffix:"");
}
function stateSeries(abbr,measure){
  const key=stateMeasures.get(measure);
  if(key) return key+"_"+abbr;
  const tail=measure.replace(/^total (?:nonfarm|non farm) /,"nonfarm ").replace(/\bnon farm\b/g,"nonfarm");
  if(/^(?:(?:total )?(?:nonfarm )?(?:payroll employment|payrolls?|jobs)|nfp|nonfarm employment)$/.test(tail)) return "state_payroll_"+abbr;
  const industry=tail.replace(/ (?:payroll employment|payrolls?|jobs|employment)$/,"").replace(/^(?:payrolls?|jobs|employment) (?:in |for )?/,"");
  if(industry!==tail) return payrollId(abbr,sectors.get(industry));
}
function separate(text,places,callback){
  const tokens=text.replace(/\b(in|of|for) the /g,"$1 ").split(" ");
  for(let n=Math.min(6,tokens.length-1);n>0;n--){
    const first=tokens.slice(0,n).join(" "),last=tokens.slice(-n).join(" ");
    for(const [place,measure] of [[first,tokens.slice(n).join(" ").replace(/^s /,"")],[last,tokens.slice(0,-n).join(" ").replace(/ (?:in|for|of|from)$/,"")]]){
      const region=places.get(place);
      if(region){
        const result=callback(region,measure);
        if(result) return result;
      }
    }
  }
}
function locationCpi(q){
  const year=/\b(?:inflation|yoy|y\/y|year over year|12 month (?:change|growth))\b/.test(q);
  const freq=/\bsemiannual\b/.test(q)?"_semiannual":/\bannual average\b/.test(q)?"_annual":"";
  const subject=clean(q.replace(/\b(?:semiannual|annual average|yoy|y\/y|year over year|12 month (?:change|growth))\b/g,"")
    .replace(/\bsize class b\/c\b/g,"size class bc").replace(/\bcpi u\b/g,"cpi").replace(/\bcpi inflation\b/g,"cpi").replace(/\binflation(?: rate)?\b/g,"cpi")
    .replace(/\b(?:regional|local|metro area|metro)\b/g,""));
  return separate(subject,local,(area,measure)=>{
    const suffix=cpiMeasures.get(measure);
    if(suffix===undefined||freq==="_semiannual"&&!halfAreas.has(areas[area])||freq==="_annual"&&area!=="tampa") return;
    return {id:"local_cpi_"+area+suffix+freq,rate:year?"year":"level"};
  });
}
function single(text,regions,original){
  const raw=clean(text.replace(/\s+\((?:discontinued|bimonthly)\)/gi,"").replace(/\((semiannual|annual) average\)/i,"$1 average")
    .replace(/ (early delinquency) \(30\+ days\)$/, " $1").replace(/ (serious delinquency) \(90\+ days\)$/, " $1")
    .replace(/delinquency rate \(90\+ days\)$/,"serious delinquency rate"));
  const regionalCode=raw.match(/^([a-z]{2})(rqgsp|nqgsp|otot)$/);
  if(regionalCode&&regions.has(regionalCode[1]))
    return {id:"state_"+({rqgsp:"rgdp",nqgsp:"gdp",otot:"income"})[regionalCode[2]]+"_"+regionalCode[1]};
  const q=raw.replace(/^(?:(?:us|united states|national|weekly|monthly|quarterly|historical|total us|eia|bls|bea|census|ny fed|new york fed|fed h8|h8|dol|the|history of|time series of|a chart of|give me|pull up|let me see) )+/,"")
    .replace(/ (?:history|over time|historical data|time series|data|in the us)$/,"")
    .replace(/\b(30|90)\+ day delinquency transition rate$/,(_,n)=>"transition into "+(n==="30"?"early":"serious")+" delinquency")
    .replace(/semiannual average/g,"semiannual").replace(/\btampa (.+) annual$/,"tampa $1 annual average");
  if(/\bdelinquen/.test(q)&&/\(30\+ days\)$/.test(q)){
    if(/^household debt delinquency rate/.test(q)) return {id:"hhdebt_total_delinquency_30"};
    return {reason:"I don’t have a 30+ day delinquency share for that loan type."};
  }
  const id=terms.get(clean(text))||terms.get(raw)||terms.get(q);
  if(id) return {id};
  const sales=q.replace(/\b(?:excluding|without|less|exclude|excluding both)\b/,"ex")
    .replace(/\b(?:motor vehicles|cars|auto)\b/g,"autos").replace(/\bgasoline\b/g,"gas").replace(/\s+(?:and|plus|\+|\/)\s+|\//g," ");
  const exclusions=sales.match(/^retail sales ex (autos gas|gas autos|autos|gas)$/);
  if(exclusions) return {id:"retail_ex_"+(exclusions[1]==="gas"?"gas":exclusions[1]==="autos"?"auto":"auto_gas")};
  const claim=q.match(/^([a-z]{2})(i|c)claims$/);
  if(claim&&regions.has(claim[1])) return {id:"claims_"+(claim[2]==="i"?"initial_":"continued_")+claim[1]};
  const sms=q.match(/^sms(\d\d)00000(\d{8})01$/);
  if(sms&&byFips.has(sms[1])){
    const id=payrollId(byFips.get(sms[1]),sectorCodes.get(sms[2]));
    if(id) return {id};
  }
  const regional=q.match(/^sq(gdp|inc)1 ([13]) ([a-z]{2})$/);
  if(regional&&regions.has(regional[3])) return {id:"state_"+({gdp1:"rgdp",gdp3:"gdp",inc1:"income",inc3:"pcpi"})[regional[1]+regional[2]]+"_"+regional[3]};
  if(/\b(?:cpi|consumer price|inflation|oer|equivalent rent|shelter index)\b/.test(q)) return locationCpi(q);
  if(!/\b(?:claims|unemployment|payrolls?|employment|jobs|nfp|gdp|rgdp|income|pcpi|product|gsp)\b/.test(q)) return;
  if(/ (?:in|or)$/.test(q)&&!/\b(?:IN|OR)\b/.test(original)) return;
  const subject=q.replace(/\b(?:the )?state of /,"").replace(/\bwashington d c\b/,"washington dc");
  const key=separate(subject,regions,(region,measure)=>stateSeries(region.slice(5),measure));
  // Only disambiguate Maine when the state matcher actually used ME.
  if(key?.endsWith("_me")&&/\bme\b/.test(q)&&!/\bME\b/.test(original)) return {reason:"Which state would you like to see?"};
  if(key) return {id:key};
}

function checked(text,regions,original,period) {
  const hit=single(text.replace(/^(?:the )?levels? of /,"").replace(/ (?:in )?levels?$/,""),regions,original);
  if(!hit?.id) return hit;
  const requested=text.match(/\b(weekly|monthly|quarterly)\b/)?.[1];
  const actual=/^(claims_|eia_|bank_deposits)/.test(hit.id)?"weekly":
    /^(hhdebt_|state_(?:r?gdp|income|pcpi)_)/.test(hit.id)?"quarterly":
    hit.id.endsWith("_semiannual")?"semiannual":hit.id.endsWith("_annual")?"annual":"monthly";
  if(requested&&requested!==actual) return {reason:"That series is published "+actual+"."};
  if(hit.rate && !requested && period && !/_semiannual$/.test(hit.id)){
    const area=hit.id.slice(10).replace(/_(?:core|rent|oer|shelter)$/,"");
    // Several BLS areas switched to half-year averages before discontinuation.
    const end={pittsburgh:1997,milwaukee:1986,cincinnati:1986,kansas_city:1986,portland_salem:1986}[area];
    if(end&&Number(period[0])>end){
      if(Number(period[0])>2017) return {reason:"BLS discontinued that local CPI series in 2017."};
      return {...hit,id:hit.id+"_semiannual"};
    }
  }
  return hit;
}

export function expandedIntent(text,regions,original,period) {
  const match=checked(text,regions,original,period);
  if(match) return match;
  const parts=text.split(/\s+(?:versus|vs\.?|and|with)\s+/);
  if(parts.length!==2) return;
  const [a,b]=parts.map(part=>checked(part,regions,original,period));
  if(a?.reason||b?.reason) return a?.reason?a:b;
  if(a&&b&&a.id!==b.id) {
    const seriesRates=Object.fromEntries([a,b].filter(p=>p.rate).map(p=>[p.id,p.rate]));
    return {ids:[a.id,b.id],...((a.rate||b.rate) ? {seriesRates} : {})};
  }
  // A shared measure may follow both states or precede them.
  const [left,right]=parts.map(clean);
  const one=regions.get(left),two=regions.get(right);
  const measure=one&&separate(right,regions,(_,m)=>m)||two&&separate(left,regions,(_,m)=>m);
  if(measure){
    const ids=[a?.id||one&&stateSeries(one.slice(5),measure),b?.id||two&&stateSeries(two.slice(5),measure)];
    if(ids.every(Boolean)&&ids[0]!==ids[1]) return {ids};
  }
}
