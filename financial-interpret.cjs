"use strict";
const briefing = require("./briefing-requests.cjs");
const grammar = require("./chart-commands.cjs");
const catalog = require("./catalog.json");
const seriesNames = require("./series-names.cjs");
const {laborFlowRequest} = require("./labor-flows.cjs");
const {interpretExclusion,exclusionFollowUp} = require("./inflation-exclusions.cjs");

// Financial series names can themselves contain command operators such as "minus" or "with".
// Keep those operands intact before the grammar interprets the surrounding chart request.
const names = new Map();
for (const row of catalog) {
  if (!row.instrument) continue;
  for (const label of row.labels) {
    if (!/\b(minus|with|and|price index|held by)\b/i.test(label) && !label.includes("&")) continue;
    const text = label.toLowerCase();
    const register = word => names.set(word, names.has(word) && names.get(word)!==row.id ? null : row.id);
    register(text);
    for (let i=1;i<text.length;i++) {
      if (/[a-z]/.test(text[i-1]) && /[a-z]/.test(text[i]) && text[i-1]!==text[i])
        register(text.slice(0,i-1)+text[i]+text[i-1]+text.slice(i+1));
    }
  }
}
const alternatives=[...names.keys()].filter(s=>names.get(s)).sort((a,b)=>b.length-a.length)
  .map(s=>s.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,"\\$&"));
const instruments=new RegExp("(?<![\\w\\[])("+alternatives.join("|")+")(?![\\w\\]])","gi");
// Only an unambiguous catalog label can select a series directly.
const exact = new Map();
const financialIds = new Set(catalog.filter(row=>row.instrument).map(row=>row.id));
const key = label => label.trim().toLowerCase().replace(/^the\s+/, "").replace(/\s+/g," ").replace(/\.$/,"");
function register(label,id) {
  const name=key(label);
  exact.set(name,exact.has(name) && exact.get(name)!==id ? null : id);
}
for (const row of catalog) for (const label of row.labels) register(label,row.id);
const surveyAliases=new Map(Object.entries(seriesNames.michiganSurveyNames)
  .flatMap(([id,labels])=>labels.map(label=>[key(label),id])));
for (const [label,id] of surveyAliases) register(label,id);
function surveyOperand(label) {
  const id=surveyAliases.get(key(label));
  if (id) return "["+id+"]";
  const expectations=seriesNames.michiganExpectations(label);
  return expectations?.series || label;
}
const stockIndexOperands=[
  ["RUT",/\b(?:russell?(?:[ -]?2000)?|rut)\b/i],
  ["NASDAQ100",/\b(?:nasdaq[ -]?100|ndx)\b/i],
  ["NASDAQCOM",/\b(?:nasdaq(?: composite)?(?![ -]?100)|ixic|comp)\b/i],
  ["SP500",/\b(?:s\s*(?:&|and)\s*p(?:\s*500)?|sp500|spx|gspc)\b/i]
];
function resolve(label) {
  return exact.get(key(label));
}
function resolveList(text, separators) {
  const direct=resolve(text);
  if (direct) return [direct];
  for (const match of text.matchAll(separators)) {
    const first=resolve(text.slice(0,match.index));
    if (!first) continue;
    const rest=resolveList(text.slice(match.index+match[0].length),separators);
    if (rest.length) return [first,...rest];
  }
  return [];
}
const joltsRates = new Map([
  ["hire rate","jtshir"], ["hires rate","jtshir"], ["hiring rate","jtshir"],
  ["quit rate","jtsqur"], ["quits rate","jtsqur"],
  ["job opening rate","jtsjor"], ["job openings rate","jtsjor"],
  ["layoff rate","jtsldr"], ["layoffs rate","jtsldr"],
  ["separation rate","jtstsr"], ["separations rate","jtstsr"],
]);
function joltsOperand(operand) {
  const id = joltsRates.get(key(operand).replace(/^jolts /, ""));
  return id ? "["+id+"]" : operand;
}

// Plain comparisons require two independently identified operands. Only
// rewrite the request when both names resolve to a unique catalog series.
const comparisonKey = label => key(label).normalize("NFKC").replace(/[–—]/g,"-").replace(/’/g,"'");
const comparisonNames = new Map();
const catalogIds = new Set(catalog.map(row=>row.id));
function registerComparison(label,id) {
  const name = comparisonKey(label);
  comparisonNames.set(name, comparisonNames.has(name) && comparisonNames.get(name)!==id ? null : id);
}
for (const row of catalog) {
  for (const label of [...row.labels,...row.comparisonAliases || []]) registerComparison(label,row.id);
}
const commonComparisonNames = {
  supply_headline_pce:["supply-driven headline PCE","supply-driven headline PCE inflation"],
  demand_headline_pce:["demand-driven headline PCE","demand-driven headline PCE inflation"],
  cpi:["headline CPI"], real_gdp:["real GDP"], real_pce:["real consumer spending"],
  real_equipment:["real equipment investment"], real_data_centers:["real investment in data centers","investment in data centers"],
  gdpnow_atlanta:["Atlanta Fed GDPNow"], icsa:["initial jobless claims"], housing_starts:["housing starts"],
  vacancy_unemployment:["vacancies per unemployed worker","job openings per unemployed worker"],
  gz_credit_spread:["GZ credit spread"], output_gap:["CBO output gap"],
  treasury_10y_2y:["10y minus 2y Treasury yield","10 year minus 2 year Treasury yield"],
  dtwexbgs:["broad US dollar index"], mortgage_rate_30y:["30-year mortgage rate"],
};
const laborShorthandNames = {
  unrate:["UR","U-3","U3"], u6rate:["U-6","U6"], civpart:["LFPR"], emratio:["EPOP"],
  payems_change:["NFP","CES payroll chg"], ce16ov_change:["CPS emp chg","HH employment change"],
  vacancy_unemployment:["V/U","JOLTS V/U"],
  icsa:["initial UI claims","new UI claims"], ccsa:["cont claims","continuing UI claims"],
  jtsqur:["JOLTS quits rate","SA quits rate"], jtshir:["JOLTS hires rate","SA hires rate"],
  jtsqul:["JOLTS quits"], jtshil:["JOLTS hires"],
  uempmed:["median duration","median unemp duration","median unemployment duration"], longterm_share:["LTU share","LTU pct"],
  lns12032194:["PTER","involuntary PT","involuntary part-time employment"],
  ces0500000003:["AHE","private AHE"], real_ces0500000003:["real AHE","real private AHE"],
  eciwag:["ECI wages","ECI wage index"], ecicom:["ECI comp","ECI total comp"],
  ulcnfb:["ULC","nonfarm ULC"], wgt_data_overall_overall:["Atlanta WGT","WGT overall"],
  wgt_data_overall_job_switcher:["WGT switchers","Atlanta WGT switchers"],
  wgt_data_overall_job_stayer:["WGT stayers","Atlanta WGT stayers"],
};
const laborShorthandIds = new Map(Object.entries(laborShorthandNames)
  .flatMap(([id,labels])=>labels.map(label=>[comparisonKey(label),id])));
for (const [label,id] of laborShorthandIds) {
  if (catalogIds.has(id)) comparisonNames.set(label,id);
}
for (const [id,labels] of Object.entries(commonComparisonNames)) {
  for (const label of labels) registerComparison(label,id);
}
// The Atlanta Fed publishes its overall job-switcher series in two sections.
comparisonNames.set(comparisonKey("Wage Growth Tracker: Job Switcher"),"wgt_data_overall_job_switcher");
for (const [label,id] of joltsRates) {
  registerComparison(label,id);
  registerComparison("JOLTS "+label,id);
}

const comparisonLead = /^(?:(?:please|pls|plz|kindly|(?:can|could|would|will) (?:you|u)) +)*(?:(?:show|shwo|plot|graph|chart|display|compare|illustrate)(?: (?:me|us(?! dollar)))?|(?:help me|i want to|i want|i'd like to|i would like to|let me) (?:see|view|plot|chart|look at)|i want see|give (?:me|us) (?:a )?(?:chart|plot|graph) (?:of|for)|(?:need|want) (?:a )?(?:chart|plot|graph) (?:of|for)|pull(?: up)?|put up|bring up|gimme|how has|what happened to|what does the data say about|what(?:'s|s| is) going on with|estimate the trend in) +/i;
const comparisonQualifier = /^(?:the )?(?:historical path|evolution|history|trend|monthly series|quarterly series) (?:of|for|in) +(?!the series )/i;
const comparisonConnector = / +(?:vs?\.?|versus|against|compared (?:to|with|against)|side by side with|alongside|next to|and|with) +/gi;
const shortComparisonConnector = / +(?:vs?\.?|versus|against|compared (?:to|with|against)|side by side with|alongside|next to) +/i;
const {wealthOperand}=require("./wealth-names.cjs");
const wealthJoin=/ +(?:vs\.?|versus|vesrus|against|againts|compared (?:to|with)|side by side with|alongside|next to|up against|and|with) +/gi;
const isWealthSeries=id=>typeof id==="string" && /^(?:dfa_|(?:fl|lm)15\d)/.test(id);
function wealthComparison(text) {
  if(!/wealth|weatlh|welath|worth|wroth|household|home equity|\b(?:fl|lm)15\d|\b(?:top|bottom|richest|poorest|percenters)\b/i.test(text))return null;
  let body=text.trim().replace(/[?.!]+$/,"").replace(/\s+/g," ").replace(/^plese /i,"please ").replace(comparisonLead,"");
  const dates=scatterDateTail.exec(body),time=dates ? comparisonWindow(dates[1]) : {};
  if(Object.keys(time).length)body=body.slice(0,dates.index);
  for(const join of body.matchAll(wealthJoin)){
    const labels=[body.slice(0,join.index),body.slice(join.index+join[0].length)];
    const [a,b]=labels.map(wealthOperand);
    if(a && b && a.group!==b.group && !a.measure && !b.measure){
      const operands=[a,b].map((p,i)=>({label:labels[i],candidates:["dfa_"+p.group+"_level","dfa_"+p.group+"_share"],
        reason:"Choose net worth in dollars or the share of total household wealth."}));
      return {action:"compare",series:labels[0],other:labels[1],comparisonOperands:operands,...time};
    }
    const exact=labels.map(label=>comparisonNames.get(comparisonKey(label)) || (catalogIds.has(label.toLowerCase()) ? label.toLowerCase() : null));
    if(!a&&!b&&!exact.some(isWealthSeries))continue;
    const ids=labels.map((label,i)=>{
      const part=i?b:a, other=i?a:b;
      if(!part)return isWealthSeries(exact[i]) ? exact[i] : comparisonOperandId(label) || exact[i];
      const measure=part.measure || other?.measure;
      return measure ? "dfa_"+part.group+"_"+measure : {candidates:["dfa_"+part.group+"_level","dfa_"+part.group+"_share"],
        reason:"Choose net worth in dollars or the share of total household wealth."};
    });
    if(!ids[0]||!ids[1]||ids[0]===ids[1])continue;
    if(ids.some(id=>id.candidates)){
      const operands=ids.map((id,i)=>typeof id==="string"?{series:"["+id+"]"}:{label:labels[i],candidates:id.candidates,reason:id.reason});
      return {action:"compare",series:operands[0].series||labels[0],other:operands[1].series||labels[1],comparisonOperands:operands,...time};
    }
    const indexes=stockIndexOperands.map(([id])=>id).filter(id=>ids.includes(id));
    if(indexes.length)return {action:"stockIndex",indexes,macro:ids.filter(id=>!indexes.includes(id)),...time};
    return {action:"compare",series:"["+ids[0]+"]",other:"["+ids[1]+"]",...time};
  }
  return null;
}
const isoComparisonWindow = / from (\d{4}-(?:0[1-9]|1[0-2])) to (\d{4}-(?:0[1-9]|1[0-2]))$/i;
const spellingKey = name => name.replace(/[^a-z0-9]+/g," ").trim();
const fuzzyCandidates = [...comparisonNames].filter(([,id])=>id)
  .map(([name,id])=>[spellingKey(name),id]);
const spelling = new Map();

function comparisonId(label) {
  const name = comparisonKey(label);
  const bracket = name.match(/^\[([a-z0-9_]+)\]$/);
  if (bracket) return catalogIds.has(bracket[1]) ? bracket[1] : null;
  if (comparisonNames.has(name)) return comparisonNames.get(name);
  const macro = grammar.macroTopicId(name);
  if (macro && catalogIds.has(macro)) return macro;
  if (name.length<4 || name.length>100 || /[\[\]]/.test(name)) return null;
  if (spelling.has(name)) return spelling.get(name);
  const normalized = spellingKey(name);
  const words = normalized.split(" ");
  const matches = new Set();
  for (const [candidate,id] of fuzzyCandidates) {
    if (Math.abs(candidate.length-normalized.length)>1) continue;
    const expected = candidate.split(" ");
    if (expected.length!==words.length) continue;
    if (candidate===normalized) {
      matches.add(id);
      if (matches.size>1) break;
      continue;
    }
    const differences = words.flatMap((word,i)=>word===expected[i] ? [] : [i]);
    if (differences.length!==1) continue;
    const i = differences[0];
    if (/^[a-z]{4,}$/.test(words[i]) && /^[a-z]{4,}$/.test(expected[i]) &&
        grammar.distance(words[i],expected[i])===1) matches.add(id);
    if (matches.size>1) break;
  }
  const result = matches.size===1 ? matches.values().next().value : null;
  if (spelling.size>=2048) spelling.delete(spelling.keys().next().value);
  spelling.set(name,result);
  return result;
}

const broadComparisonNames = {
  SP500:["stock market","stocks","equity market","equities","stock indexes","stock indices"],
  treasury_2y:["2y tsy"],
  treasury_10y:["interest rate","interest rates","long term rates","long-term rates","benchmark interest rates","treasury yields","bond yields","nominal 10y treasury yield","10y tsy"],
  treasury_real_10y:["real 10y","10-year tips yield"],
  effective_fed_funds:["policy rate","policy rates","fed rate","fed rates","fed funds","fed funds rate","fed fnuds","federal funds rate","effective fed funds rate","short-term policy rates"],
  mortgage_rate_30y:["mortgage rate","mortgage rates","home loan rates","30y mortgage rates","30y mortgage rate"],
  commodity_wti:["oil","oil prices","crude oil","crude oil prices","wti oil","wti oil prices","wti olie"],
  dtwexbgs:["dollar","us dollar","u.s. dollar","dollar strength","dollar index"],
  consumer_sentiment:["consumer sentiment","household sentiment"],
  housing_starts:["housing starts","new housing starts","total housing starts"],
  housing_permits:["housing permits","building permits"],
  headline:["inflation","inflaiton","infaltion","pce inflation","headline pce","headline pce inflation"],
  core:["core pce","core pce inflation","pce excluding food and energy","pce ex food and energy"],
  cpi:["cpi inflation","consumer price inflation","headline consumer price inflation"],
  core_cpi:["core cpi","core cpi inflation","core cpi infaltion"],
  market_core:["market-based core pce","market based core pce inflation"],
  trimmed:["trimmed mean pce"],
  median_pce:["cleveland fed median pce"],
  median_cpi:["cleveland fed median cpi"],
  trimmed_cpi:["cleveland fed trimmed mean cpi"],
  pce_nonhousing_services:["pce services ex energy and housing","core pce services ex housing"],
  cpi_shelter:["cpi shelter","shelter cpi","sheltr cpi"],
  cpi_energy:["cpi energy","energy cpi"],
  ppi:["ppi","ppi final demand","final demand ppi","producer price index"],
  ppi_core:["core ppi ex trade services","ppi excluding food, energy and trade services"],
  exp_mich_1:["michigan 1-year inflation expectations","michigan 1 year inflation expectations","umich one-year inflation expectations"],
  exp_mich_5_10:["michigan long-term inflation expectations","michigan 5-10 year inflation expectations"],
  exp_market_10:["10y breakeven","10-year breakeven inflation"],
  exp_market_5_5:["5y5y forward breakeven","5y5y forward inflation compensation"],
  real_pce:["real pce"],
  real_gdi:["real gdi","real gross domestic income"],
  real_gdp_gdi_average:["average of real gdp and gdi","real gdp-gdi average"],
  real_private_final:["real final sales to private domestic purchasers","real private domestic demand","private demand"],
  real_final_sales:["real final sales of us domestic product"],
  real_income_ex_transfers:["real personal income excluding transfers","real income less transfers"],
  real_manufacturing_trade_sales:["real manufacturing and trade sales"],
  industrial_production:["industrial production","industrial production index"],
  real_retail:["real retail sales","real retail"],
  sofr:["secured overnight financing rate"],
  real_disposable_income:["real disposable income","real disposable personal income"],
  personal_saving_rate:["personal saving rate","savings rate"],
  payems_change:["payroll gains","nonfarm payroll growth"],
  manufacturing_production:["manufacturing production","manufacturing output","factory production","industrial production manufacturing"],
  output_gap:["output gap","cbo output gap"],
  gz_credit_spread:["gz credit spread","gilchrist-zakrajsek spread"],
  treasury_term_premium_10y:["acm 10-year term premium","new york fed 10-year term premium"],
  treasury_10y_3m:["10y minus 3m treasury yield","10-year minus 3-month treasury yield"],
  treasury_10y_2y:["10y minus 2y treasury yield","10-year minus 2-year treasury yield","2s10s slope"],
  gscpi:["global supply chain pressure index","global supply chain pressures index"],
  civpart:["participation rate","lfp","lfpr","lfp rate","lfpr rate"],
  nfci:["financial condtions index","chicago fed financial conditions"],
  icsa:["initial unemployment claims"],
  lns17100000_rate:["u to e rate","ue rate","job finding rate"],
  unrate:["u-3 jobless rate"],
  u6rate:["u-6","broad unemployment rate"],
  vacancy_unemployment:["openings per unemployed worker","v/u ratio"],
  jtsjol:["open jobs","job openings","open jbos"],
  jtsqur:["job quits rate","quitz rate"],
  eciwag:["private-sector eci wages","eci wages and salaries"],
  ces0500000003:["average hourly earnings","private hourly earnings","hourly earnings"],
  awhaetp:["average weekly hours","private-sector average weekly hours"],
  sahmrealtime:["sahm rule indicator","real-time sahm rule"],
  wgt_data_overall_overall:["atlanta wage growth tracker"],
  federal_deficit_gdp:["federal budget deficit as a share of gdp","federal deficit to gdp"],
  federal_debt_public_gdp:["debt held by the public as a share of gdp","public debt to gdp"],
};
const broadComparisonIds = new Map(Object.entries(broadComparisonNames).flatMap(([id,names])=>names.map(name=>[name,id])));

const comparisonOperands = new Map();
function comparisonOperandId(label) {
  if (!comparisonOperands.has(label)) {
    if (comparisonOperands.size>=4096) comparisonOperands.delete(comparisonOperands.keys().next().value);
    comparisonOperands.set(label,resolveComparisonOperand(label));
  }
  return comparisonOperands.get(label);
}

function resolveComparisonOperand(label) {
  const trade=tradeOperand(label);
  if (trade) return trade;
  const broadName=comparisonKey(label).replace(/^(?:u\.?s\.?|american) +/,"")
    .replace(/ (?:data|figures|numbers|statistics|readings|indicators)$/,"");
  const broad=broadComparisonIds.get(broadName);
  if (broad && catalogIds.has(broad)) return broad;
  const joltsRate=joltsRates.get(broadName.replace(/^jolts /,""));
  if (joltsRate && catalogIds.has(joltsRate)) return joltsRate;
  const single=seriesNames.lookup(label);
  if (single?.action==="catalogSeriesChoice") return single;
  if (single?.action==="range") return single.series.slice(1,-1);
  if (single?.action==="stockIndex") return single.indexes[0];
  const name = comparisonKey(label).replace(/ (?:stock )?(?:index|composite index)$/, "");
  const index = stockIndexOperands.find(([,pattern])=>name.match(pattern)?.[0]===name);
  return index?.[0] || comparisonId(label);
}

function singleSeriesRequest(label, add, type) {
  const operand=comparisonOperandId(label);
  if (!operand) return null;
  const style=type ? {type:type.toLowerCase()} : {};
  if (typeof operand!=="string") return {...operand,...style,...(add ? {addToChart:true} : {})};
  if (stockIndexOperands.some(([id])=>id===operand)) return {action:"stockIndex",indexes:[operand],...(add ? {add:true} : {})};
  return {action:add ? "select" : "range",series:"["+operand+"]",...style};
}

// Resolve these analyst aliases here so the chart receives published IDs
// for names it could otherwise treat as ambiguous, derived, or unknown.
const additiveAliases=new Set([
  "core pce inflation","shelter cpi","cpi shelter","energy cpi","cpi energy","real pce",
  "total housing starts","industrial production index","nonfarm payroll growth","open jobs",
  "effective fed funds rate","gilchrist-zakrajsek spread","broad us dollar index",
  "10y minus 2y treasury yield","10-year minus 2-year treasury yield",
  "10y minus 3m treasury yield","10-year minus 3-month treasury yield",
]);

const simplePlotLead=/^(?:(?:please|pls|(?:can|could|would) (?:you|u)) +)*(?:(?:show|plot|graph|chart|display)(?: me)?|pull up) +/i;
function laborShorthandRequest(text) {
  const subject=text.trim().replace(/[?.!]+$/,"").replace(simplePlotLead,"");
  const additive=subject.match(/^(?:add|include|overlay) +/i);
  const body=additive ? subject.slice(additive[0].length) : subject;
  const since=body.match(/ +since +(\d{4}(?:-(?:0[1-9]|1[0-2]))?)$/i);
  const id=laborShorthandIds.get(comparisonKey(since ? body.slice(0,since.index) : body));
  if (!catalogIds.has(id)) return null;
  return {action:additive ? "select" : "range",series:"["+id+"]",...(since ? {period:[since[1],null]} : {})};
}
const publishedBriefingSeries=new Set([
  "market_core","trimmed","median_pce","median_cpi","trimmed_cpi","ppi_core","pce_nonhousing_services",
  "real_gdi","real_gdp_gdi_average","real_private_final","real_final_sales","real_income_ex_transfers",
  "real_manufacturing_trade_sales","vacancy_unemployment","awhaetp","sahmrealtime","treasury_real_10y",
  "exp_market_10","exp_market_5_5","treasury_10y_2y","treasury_term_premium_10y",
  "federal_deficit_gdp","federal_debt_public_gdp",
]);

function exactChartOperand(label) {
  const name=comparisonKey(label);
  const id=broadComparisonIds.get(name) || comparisonNames.get(name) ||
    joltsRates.get(name.replace(/^jolts /,"")) || resolve(label) || seriesNames.housingOperand(name) ||
    name.match(/^\[([a-z0-9_]+)\]$/)?.[1];
  return catalogIds.has(id) ? id : null;
}

function datedChartRequest(text,allowComparison) {
  const input=text.trim().replace(/[?.!]+$/,"");
  const window=isoComparisonWindow.exec(input);
  if (!window || window[1]>window[2]) return null;
  const subject=input.slice(0,window.index);
  const body=subject.replace(simplePlotLead,"");
  const period=[window[1],window[2]];
  // Resolve whole indicator names while leaving chart operations to the
  // specialized parser, including commands that plot two or more operands.
  if (exactChartOperand(body)) {
    const command=singleSeriesRequest(body,false);
    if (command) return {...command,period};
  }
  if (!allowComparison) return null;
  const lead=subject.match(comparisonLead);
  const comparison=lead ? subject.slice(lead[0].length) : subject;
  const connectors=lead && /^compare\s/i.test(lead[0]) ? comparisonConnector : shortComparisonConnector;
  let pair;
  for (const match of comparison.matchAll(new RegExp(connectors.source,"gi"))) {
    const left=exactChartOperand(comparison.slice(0,match.index));
    const right=exactChartOperand(comparison.slice(match.index+match[0].length));
    if (!left || !right || left===right || stockIndexOperands.some(([id])=>id===left || id===right)) continue;
    if (pair) return null;
    pair={action:"compare",series:"["+left+"]",other:"["+right+"]",period};
  }
  return pair;
}

const followupGrowth = {
  year:/^(?:y\/?y|yoy|year\/year|yea?r on yea?r|yea?r over yea?r|same month last year growth)$/,
  month:/^(?:m\/?m|mom|month\/month|mo\/m|(?:month|mth) (?:on|over) (?:month|mth))$/,
  quarter:/^(?:q\/?q|qoq|quarter\/quarter|(?:quarter|qtr) (?:on|over) (?:quarter|qtr)|previous quarter percent change)$/,
};
const durationNumbers="one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
const duration=new RegExp("(\\d+|"+durationNumbers.join("|")+")\\s*[- ]?\\s*(years?|yrs?|y|months?|mos?|mths?|m|quarters?|qtrs?|q)\\b");
const knownFollowupNames=new Map(Object.entries({
  real_private_final:["private demand","private dom demand","private demand GDP"],
  real_gdi:["GDI","real GDI"],
  real_gdp_gdi_average:["gdp gdi avg","GDP-GDI average"],
  treasury_real_10y:["real 10yr","real 10y"],
  treasury_10y_2y:["2s10 curve","2s10s slope"],
  exp_market_5_5:["5y5y forward breakeven","five by five breakeven"],
  core:["core peecee","core PCE"],
  vacancy_unemployment:["V U ratio","V/U ratio"],
  gz_credit_spread:["GZ credit spread","gilchrist zakrajsek spread"],
  awhaetp:["avg weekly hrs","average weekly hours"],
}).flatMap(([id,names])=>names.map(name=>[comparisonKey(name),id])));

function chartFollowup(text) {
  const input=text.trim().replace(/[?.!]+$/,"").replace(/\s+/g," ")
    .replace(/^\s*(?:pls|plz|please)\s+/i,"").replace(/[,]? (?:please|pls|plz)$/i,"");
  const q=input.toLowerCase();
  const rateText=q.replace(/^(?:take|tkae|use|change(?: to)?|convert to|switch to) /,"")
    .replace(/(?: growth)? instead$/,"");
  const growth=Object.keys(followupGrowth).find(rate=>followupGrowth[rate].test(rateText));
  if (growth) return {action:"periodGrowth",growth};

  const span=q.match(duration);
  if (span) {
    const before=q.slice(0,span.index).trim();
    const after=q.slice(span.index+span[0].length).trim();
    const prefix=/^(?:keep )?(?:just )?(?:only )?(?:show(?: me)? (?:just )?(?:the )?|zoom(?: in)?(?: to)? |cut to |go back )?(?:(?:the )?(?:last|past|pas) )?$/;
    const postfix=/^(?:only|window|lookback)?$/;
    if ((!before || prefix.test(before+" ")) && postfix.test(after) &&
        (/(?:last|past|pas|go back|\bjust\b)/.test(before) || /^(?:window|lookback)$/.test(after))) {
      const n=Number(span[1]) || durationNumbers.indexOf(span[1])+1;
      if (n>0 && Number.isSafeInteger(n)) {
        if (span[2].startsWith("y")) return {action:"range",years:String(n)};
        return {action:"range",months:n*(span[2].startsWith("q") ? 3 : 1)};
      }
    }
  }

  const add=input.match(/^(?:add|ad|tack on|plus|and) (.+)$/i) ||
    input.match(/^throw (.+?) on$/i) || input.match(/^(.+?) too$/i);
  const id=add && knownFollowupNames.get(comparisonKey(add[1]));
  return id && catalogIds.has(id) ? {action:"select",series:"["+id+"]"} : null;
}

function plainComparison(text) {
  let body = text.trim().replace(/[?.!]+$/, "").replace(/\s+/g," ").replace(/’/g,"'");
  const lead = body.match(comparisonLead);
  const relative = body.match(/^which (?:has |had )?(?:moved|changed) more(?:,|:)? +/i);
  if (lead) body = body.slice(lead[0].length).replace(comparisonQualifier,"");
  else if (relative) body = body.slice(relative[0].length);
  else if (!shortComparisonConnector.test(body)) return null;
  const connectors=relative ? / +or +/gi :
    /\bcompare +$/i.test(lead?.[0] || "") ? new RegExp(comparisonConnector.source+"| +to +","gi") : comparisonConnector;
  const window = body.match(isoComparisonWindow);
  const period = window && window[1]<=window[2] ? [window[1],window[2]] : undefined;
  if (period) body = body.slice(0,window.index);
  let pair;
  const partial=[];
  for (const connector of body.matchAll(connectors)) {
    const left = comparisonOperandId(body.slice(0,connector.index));
    let operand = body.slice(connector.index+connector[0].length).replace(comparisonQualifier,"");
    let right = comparisonOperandId(operand);
    let time = period ? {period} : {};
    if (!right && !period) {
      for (const boundary of operand.matchAll(/ +(?=from |between |since |through |until |for |over |during |in |last |starting |ending )/gi)) {
        const suffix = operand.slice(boundary.index);
        const timed = grammar.parse("show [headline] vs [core]"+suffix);
        if (timed?.action==="compare" && (timed.period || timed.months || timed.fullHistory || timed.years)) {
          const subject=operand.slice(0,boundary.index);
          const candidate=comparisonOperandId(subject);
          if (!candidate) continue;
          operand=subject;
          right=candidate;
          time = Object.fromEntries(["period","months","fullHistory","years"].filter(key=>timed[key]!==undefined)
            .map(key=>[key,timed[key]]));
          break;
        }
      }
    }
    if (left && right && right!==left) {
      if (pair && (pair.series!==left || pair.other!==right)) return null;
      pair = {series:left,other:right,leftText:body.slice(0,connector.index),rightText:operand,...time};
    } else if ((!left || !right) && /^plot /i.test(text.trim()) && connector[0].trim().toLowerCase()==="and") {
      partial.push({series:left,other:right,leftText:body.slice(0,connector.index),rightText:operand,...time});
    }
  }
  if (!pair) {
    const anchored=partial.filter(p=>p.series || p.other);
    const options=anchored.length ? anchored : partial;
    if (options.length!==1 || /\b(?:spread|gap|ratio between|difference between|stack|moving average|recessions|versus|vs)\b/i.test(body) ||
        /^(?:core |headline )?pce (?:excluding|less|without)\b/i.test(body) ||
        /\b(?:since|from \d|between \d|through \d|to \d{4})\b/i.test(options[0].rightText)) return null;
    pair=options[0];
  }
  const {series,other,leftText,rightText,...time} = pair;
  if (typeof series!=="string" || typeof other!=="string") {
    const operands=[[series,leftText],[other,rightText]].map(([id,label])=>{
      if (typeof id==="string") return {series:"["+id+"]"};
      if (id) return {label,candidates:id.candidates,reason:id.reason};
      const standalone=interpret("plot "+label,false);
      if (standalone?.action==="stockIndex" && standalone.indexes.length===1 && !standalone.macro?.length)
        return {label,series:"["+standalone.indexes[0]+"]"};
      return {label,series:standalone?.series && ["range","catalogQuestion"].includes(standalone.action) ? standalone.series : label};
    });
    return {action:"compare",series:operands[0].series || leftText,other:operands[1].series || rightText,
      comparisonOperands:operands,...time,...(relative ? {compareMovement:true} : {})};
  }
  const operands = [series,other];
  const indexes = stockIndexOperands.map(([id])=>id).filter(id=>operands.includes(id));
  if (indexes.length) return {action:"stockIndex",indexes,macro:operands.filter(id=>!indexes.includes(id)),...time};
  return {action:"compare",series:"["+series+"]",other:"["+other+"]",...time, ...(relative ? {compareMovement:true} : {})};
}

const scatterAliases=new Map(Object.entries({
  "percent of the labor force without a job":"unrate","jobs added each month":"payems_change",
  "first-time jobless claims":"icsa","cpi inflation without food and energy":"core_cpi",
  "gdp adjusted for inflation":"real_gdp","consumer spending adjusted for inflation":"real_pce",
  "retail sales adjusted for inflation":"real_retail","new homes started":"housing_starts",
  "permits to build homes":"housing_permits","30 year fixed home loan rate":"mortgage_rate_30y",
  "wti oil price":"commodity_wti",
  "umcsent":"consumer_sentiment","30y fixed mortgage rate":"mortgage_rate_30y",
  "all-items cpi":"cpi","headline pce inflation":"headline",
  ...Object.fromEntries([1,2,5,10,20,30].map(year=>[year+"yr ust","treasury_"+year+"y"])),
  "nfp gains":"payems_change","initial ui claims":"icsa","wti crude":"commodity_wti",
  "effective fed funds rate":"effective_fed_funds","core cpi inflation":"core_cpi","core cpi inflaiton":"core_cpi","core pce inflaiton":"core",
  ...Object.fromEntries([1,2,5,10,20,30].map(year=>[year+"y ust yield","treasury_"+year+"y"]))
}));
const scatterWord="(?:two[- ]?way )?(?:(?:scat{1,3}er|scat{1,2}r)(?:[ -]?(?:plot|chart|diagram|graph|gram))?|dot plot|x[- ]?y (?:plot|chart|graph|cloud|scatter))";
const scatterMarker=new RegExp("\\b"+scatterWord+"\\b","i");
const scatterFront=new RegExp("^(?:(?:please|pls|plz|kindly|for homework|i need|(?:can|could|would|will) (?:you|u)|can i get|could i get) )*"+
  "(?:(?:show|shwo|plot|graph|chart|make|draw|create|display|give)(?: me)? )?(?:an? |the )?"+scatterWord+
  "(?=$| |:) *:? *(?:(?:of|for|with|comparing|showing|between) )?","i");
const scatterBack=new RegExp(",? +(?:(?:as|in|using) )?(?:a |an )?"+scatterWord+"$","i");
const scatterCurrent=new RegExp("^(?:make|switch|turn|convert|change) (?:this(?: (?:chart|plot))?|it|the (?:current )?(?:chart|plot)|these (?:series|lines)) (?:(?:to|into|as) )?(?:a |an )?"+scatterWord+"$","i");
const scatterFitTail=/[, ]+(?:with|and show|and include|including|plus|showing) (?:the |an? )?(?:(?:linear )?regression(?: line)?|(?:linear )?(?:best[- ]fit|fitted|fit) line|(?:linear )?trend[ -]?line|(?:regression )?equation|line of best fit|ols(?: fit| line| trend[ -]?line)?)(?: (?:and|with) (?:the )?(?:line|equation|r[- ]?squared))*$/i;
const scatterDateTail=/ ((?:(?:from|between|since|starting in|in|during) (?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* )?\d{4}\b.*)|(?:(?:for |over )?(?:the )?(?:last|past) \d+ (?:years?|months?))|(?:for )?(?:all|full) (?:history|data))$/i;
const scatterAxisPair=/^(.+?) (?:on|as) (?:the )?([xy])(?:[- ]axis| axis)?(?:,? and|,) (.+?) (?:on|as) (?:the )?([xy])(?:[- ]axis| axis)?$/i;
const horizontalAxis="(?:x[ -]?axis|horizontal axis)";
const axisCourtesy="^(?:(?:please|pls|plz|(?:can|could|would) (?:you|u)) )*";
const scatterHorizontalEdits=[
  new RegExp(axisCourtesy+"(?:put|ptu|move|use|set|plot|show|place|make) (.+?) (?:on|as|for|along|to) (?:the )?(?:"+horizontalAxis+"|x)$","i"),
  new RegExp(axisCourtesy+"(?:set|change|switch|replace|update|make) (?:the )?"+horizontalAxis+" (?:to|with|use) (.+)$","i"),
  new RegExp(axisCourtesy+"make (.+?) the "+horizontalAxis+"$","i"),
  new RegExp("^(?:the )?"+horizontalAxis+" (?:should be|should use|to|with) (.+)$","i"),
  new RegExp("^(?:the )?(?:"+horizontalAxis+"|x) *[:=] *(.+)$","i"),
];
const scatterOperands=new Map(),scatterWindows=new Map();
function comparisonWindow(suffix) {
  if (!scatterWindows.has(suffix)) {
    const request=grammar.parse("show [headline] vs [core] "+suffix);
    if (scatterWindows.size>=2048) scatterWindows.delete(scatterWindows.keys().next().value);
    scatterWindows.set(suffix,Object.fromEntries(["period","months","years","fullHistory"]
      .filter(key=>request?.[key]!==undefined).map(key=>[key,request[key]])));
  }
  return scatterWindows.get(suffix);
}
const sharedSubjects=new Map();
function sharedSubject(qualifiers,entries,rate) {
  const names=new Map(entries.flatMap(([id,aliases])=>aliases.map(alias=>[alias,id])));
  for (const qualifier of qualifiers) for (const [alias,id] of names) {
    sharedSubjects.set(alias+" "+qualifier,{qualifier,names,id,rate});
  }
}
const usedVehicle=["used","uesd","preowned","pre-owned","secondhand","second hand","second-hand"];
const newVehicle=["new","nwe","brand new","brand-new"];
for (const noun of ["car","cars","auto","autos","automobile","automobiles","vehicle","vehicles","motor vehicle","motor vehicles"]) {
  const newCpi=/vehicle/.test(noun) ? "cpi_detail_seta01" : "cpi_detail_ss45011";
  const pce=[["pce_detail_price_12",usedVehicle],["pce_detail_price_5",newVehicle]];
  const cpi=[["cpi_detail_seta02",usedVehicle],[newCpi,newVehicle]];
  for (const measure of ["inflation","price","prices","price index","price indexes","price growth","price changes","inflaiton"]) {
    const rate=/^(?:prices?|price index(?:es)?)$/.test(measure) ? "level" : "year";
    sharedSubject([noun+" "+measure,noun+" pce "+measure,"pce "+noun+" "+measure],pce,rate);
    sharedSubject([noun+" cpi "+measure,"cpi "+noun+" "+measure],cpi,rate);
  }
  sharedSubject([noun+" pce"],pce,"year");
  sharedSubject([noun+" cpi"],cpi,"year");
}
const vehiclePriceNoun=/\b(?:cars?|autos?|automobiles?|(?:motor )?vehicles?)\b/i;
const vehiclePriceIndexFirst=/^(cpi|pce) (.+?\b(?:cars?|autos?|automobiles?|(?:motor )?vehicles?))(?= |$)/i;

function vehiclePriceRequest(text) {
  if (!vehiclePriceNoun.test(text)) return null;
  let body=text.trim().replace(/[?.!]+$/,"");
  const add=/^(?:(?:please|pls) +)?(?:add|include|overlay) +/i;
  const adding=add.test(body);
  body=body.replace(adding ? add : simplePlotLead,"").replace(/^the +/i,"");
  const dates=scatterDateTail.exec(body);
  const time=dates ? comparisonWindow(dates[1]) : {};
  if (Object.keys(time).length) body=body.slice(0,dates.index);
  const match=sharedSubjects.get(comparisonKey(body.replace(vehiclePriceIndexFirst,"$2 $1")));
  if (!match) return null;
  return {action:adding ? "select" : "range",series:"["+match.id+"]",rate:match.rate,...time};
}

const headlineNames=["headline","overall","all items","all-items","total"];
const coreNames=["core","underlying"];
for (const [index,overall,core] of [["cpi","cpi","core_cpi"],["pce","headline","core"],["ppi","ppi","ppi_core"]])
  sharedSubject([index,index+" inflation",index+" prices",index+" price growth"],[[overall,headlineNames],[core,coreNames]],"year");
sharedSubject(["consumer spending","household spending","pce spending","personal consumption"],
  [["real_pce",["real","inflation adjusted","inflation-adjusted"]],["nominal_pce",["nominal","current dollar","current-dollar"]]]);
sharedSubject(["retail sales","retail spending"],
  [["real_retail",["real","inflation adjusted","inflation-adjusted"]],["nominal_retail",["nominal","current dollar","current-dollar"]]]);
sharedSubject(["treasury","treasury yield","treasury yields","treasury interest rates"],
  [1,2,5,10,20,30].map(year=>["treasury_"+year+"y",[String(year),year+"y",year+"yr",year+"-year",year+" year",year+" years"]]));
const wageBasis=[["real", "inflation-adjusted", "inflation adjusted"],["nominal","unadjusted","current-dollar"]];
for (const [duration,nominal,real] of [["hourly","ces0500000003","real_ces0500000003"],["weekly","ces0500000011","real_ces0500000011"]]) {
  const basis=[[real,wageBasis[0]],[nominal,wageBasis[1]]];
  sharedSubject([duration+" wages",duration+" earnings",duration+" pay","average "+duration+" earnings"],basis,"level");
  sharedSubject([duration+" wage growth",duration+" earnings growth"],basis,"year");
}
const hourlyWageBasis=[["real_ces0500000003",wageBasis[0]],["ces0500000003",wageBasis[1]]];
sharedSubject(["wages","earnings","pay"],hourlyWageBasis,"level");
sharedSubject(["wage growth","earnings growth","pay growth"],hourlyWageBasis,"year");
sharedSubject(["wages","wage growth","earnings","pay","salaries","wages and salaries"],[
  ["eciwag",["private","private sector","private industry"]],
  ["ecigvtwag",["government","public sector","state and local government","state and local"]]
],"year");
sharedSubject(["earnings","average earnings","pay","wages"],[
  ["ces0500000003",["hourly","per hour"]],["ces0500000011",["weekly","per week"]]
],"level");
sharedSubject(["wages","hourly wages","hourly earnings"],[
  ["ahetpi",["production","production workers","production and nonsupervisory","nonsupervisory"]],
  ["ces0500000003",["all","all workers","all employees","overall"]]
],"level");

function sharedComparison(text) {
  if (!/\b(?:cars?|autos?|automobiles?|vehicles?|cpi|pce|ppi|spending|consumption|retail|treasury|wages?|earnings|pay|salaries)\b/i.test(text)) return null;
  const connector=/ +(?:vs\.?|v\.?|versus|against|compared (?:to|with|against)|side by side with|alongside|and) +/i;
  if (!connector.test(text)) return null;
  let body=text.trim().replace(/[?.!]+$/,"").replace(/\s+/g," ").replace(/’/g,"'");
  const lead=comparisonLead.exec(body);
  if (lead) body=body.slice(lead[0].length).replace(comparisonQualifier,"");
  const dates=scatterDateTail.exec(body);
  const time=dates ? comparisonWindow(dates[1]) : {};
  if (Object.keys(time).length) body=body.slice(0,dates.index);
  const join=connector.exec(body);
  if (!join || (!lead && join[0].trim()==="and")) return null;
  const left=comparisonKey(body.slice(0,join.index));
  const right=comparisonKey(body.slice(join.index+join[0].length));
  const first=sharedSubjects.get(left),second=sharedSubjects.get(right);
  if (first && second && first.qualifier!==second.qualifier) return null;
  const family=first || second;
  if (!family) return null;
  const y=first?.id || family.names.get(left), x=second?.id || family.names.get(right);
  if (!y || !x || y===x) return null;
  return {action:"compare",series:"["+y+"]",other:"["+x+"]",...time,...(family.rate ? {rate:family.rate} : {})};
}
function laborComparison(text) {
  if (!/\b(?:employment|unemployment|jobless|jobs|payrolls?|wages?|earnings|salaries|participation|pay|lfpr?|epop|ur)\b/i.test(text)) return null;
  const comparing=/\s+(?:vs?\.?|versus|against|alongside|compared (?:with|to)|and)\s+/i.test(text);
  if (!comparing && !/\b(?:add|include|overlay)\b/i.test(text)) return null;
  let body=text.trim().replace(/[?.!]+$/,"").replace(/\s+/g," ");
  const dates=scatterDateTail.exec(body);
  const time=dates ? comparisonWindow(dates[1]) : {};
  if (Object.keys(time).length) body=body.slice(0,dates.index);
  body=body.replace(/^(?:(?:please|pls|plz|kindly|(?:can|could|would|will) (?:you|u)) )+/i,"").replace(/^shwo /i,"show ");
  const detail=grammar.demographicRequest(body,time.period,time.months);
  if (detail?.groups?.length>1 || detail?.addToChart) return detail;
  if (!comparing) return null;
  const industry=grammar.industryRequest(body,time.period,time.months);
  const sectors=industry?.sector.split(grammar.industryJoin).map(grammar.industryKey);
  return sectors?.length>1 && sectors.every(sector=>grammar.industrySearchNames.has(sector)) ? {...industry,sectors} : null;
}
function scatterOperand(label) {
  if (!scatterOperands.has(label)) {
    const query=grammar.seriesQuery(label);
    const id=scatterAliases.get(label.toLowerCase()) || comparisonOperandId(label) || (query.rate && comparisonOperandId(query.name));
    if (scatterOperands.size>=2048) scatterOperands.delete(scatterOperands.keys().next().value);
    scatterOperands.set(label,typeof id==="string" ? {series:"["+id+"]",rate:id==="payems_change" && query.rate==="monthly" ? undefined : query.rate}
      : id ? {label,candidates:id.candidates,reason:id.reason,rate:query.rate} : {series:label});
  }
  return scatterOperands.get(label);
}
function scatterVerticalPair(label) {
  const divider=label.match(/(?:\s+and\s+|\s*,\s*|\s+&\s+)/i);
  if (!divider) return null;
  const operands=[scatterOperand(label.slice(0,divider.index)),scatterOperand(label.slice(divider.index+divider[0].length))];
  return operands.every(item=>item.candidates || /^\[/.test(item.series)) ? operands : null;
}
const polynomialOrder = /([+-]?\d+(?:\.\d+)?|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)/;
const polynomialFit = new RegExp(
  "(?:(?:(quadratic|cubic|quartic|quintic)|" + polynomialOrder.source +
  "(?:st|nd|rd|th)?[- ](?:order|degree))(?: polynomial)? |polynomial )" +
  "(?:regression(?: (?:line|curve))?|fit(?: line)?)(?: (?:of )?(?:order|degree) " +
  polynomialOrder.source + ")?", "i");
const polynomialEdit = new RegExp(
  "^(?:(?:please|(?:can|could|would) you) )?(?:add|fit|show|include|use|overlay|draw) (?:the |an? )?" +
  polynomialFit.source + "$", "i");
const polynomialTail = new RegExp(
  "[, ]+(?:with|and show|and include|including|plus) (?:the |an? )?" + polynomialFit.source + "$", "i");
const polynomialOrderEdit = new RegExp(
  "^(?:set|change) (?:the )?(?:polynomial |scatter )?regression (?:order|degree) (?:to |= *)?" +
  polynomialOrder.source + "$", "i");
function scatterPolynomialDegree(order) {
  const names = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
  const forms = {quadratic:2, cubic:3, quartic:4, quintic:5};
  const key=order.toLowerCase();
  return forms[key] || (names.includes(key) ? names.indexOf(key) : Number(key));
}

function scatterRequest(text) {
  const fitToggle=text.trim().match(/^(?:ols (on|off)|no (ols))[!.?]*$/i);
  if (fitToggle) return {action:"scatterRegression",regression:fitToggle[1]?.toLowerCase()==="on"};
  const swap=/^(?:(?:please|pls|(?:can|could|would) (?:you|u)) +)*(?:swap|switch|reverse|flip|exchange|interchange)(?: +(?:the |both |my )?(?:scatter(?:plot| plot)? axes|ax(?:is|es)|(?:[xy]|horizontal|vertical)(?:[- ]ax(?:is|es))?(?: (?:and|with|for) (?:the )?|\s*\/\s*)(?:[xy]|horizontal|vertical)(?:[- ]ax(?:is|es))?|them|it|two))?(?: +(?:around|please))?[?!.]*$/i;
  if(swap.test(text.trim()))return {action:"swapScatterAxes"};
  if (/^(?:back to|return to|switch to|show) (?:the )?time series(?: chart)?[?.!]*$/i.test(text.trim()))
    return {action:"scatterExit"};
  if (!scatterMarker.test(text) && !/\b(?:regression|ols|best[- ]fit|fit line|equation|x(?:[ -]?axis)?|horizontal axis)\b/i.test(text)) return null;
  let body=text.trim().replace(/[?.!]+$/,"").replace(/\s+/g," ").replace(/’/g,"'");
  const polynomial=polynomialEdit.exec(body);
  const orderEdit=polynomialOrderEdit.exec(body);
  if (polynomial || orderEdit) return {action:"scatterRegression",regression:true,
    regressionDegree:scatterPolynomialDegree(orderEdit?.[1] || polynomial[3] || polynomial[2] || polynomial[1] || "2")};
  const axisEdit=/\b(?:x(?:[ -]?axis)?|horizontal axis)\b/i.test(body) && !scatterFront.test(body);
  for (const pattern of axisEdit ? scatterHorizontalEdits : []) {
    const edit=pattern.exec(body);
    if (!edit) continue;
    const label=edit[1].replace(/^(?:the )/i,"");
    const operand=scatterOperand(label);
    return {action:"scatterXAxis",series:operand.series || operand.label,
      ...(operand.candidates ? {comparisonOperands:[operand]} : {}),...(operand.rate ? {rate:operand.rate} : {})};
  }
  const edit=body.match(/^(?:(?:please|(?:can|could) you) )?(show|add|include|turn on|hide|remove|turn off) (?:the |an? )?(?:(?:linear )?regression(?: line)?|best[- ]fit line|fit line|ols(?: fit)?|(?:regression )?equation)(?: (?:and|with) (?:the )?(?:line|equation|r[- ]?squared))?$/i);
  if (edit) return {action:"scatterRegression",regression:!/^(?:hide|remove|turn off)$/i.test(edit[1])};
  if (!scatterMarker.test(body)) return null;
  let regression=false,regressionDegree,time={};
  // A request can put its date window before or after the regression option.
  for (let i=0;i<2;i++) {
    const poly=polynomialTail.exec(body);
    const fit=poly || scatterFitTail.exec(body) || /,\s*(?:ols(?: fit)?|trendline)$/i.exec(body);
    if (fit) {
      regression=true;
      if (poly) regressionDegree=scatterPolynomialDegree(poly[3] || poly[2] || poly[1] || "2");
      body=body.slice(0,fit.index);
    }
    const shortRange=body.match(/,\s*(\d{4})\s*[-–—]\s*(\d{4})$/);
    if (shortRange && shortRange[1]<=shortRange[2]) {
      time={period:[shortRange[1]+"-01",shortRange[2]+"-12"]};
      body=body.slice(0,shortRange.index);
    }
    const dates=scatterDateTail.exec(body);
    if (dates) {
      const suffix=dates[1];
      time=comparisonWindow(suffix);
      if (Object.keys(time).length) body=body.slice(0,dates.index);
    }
  }
  if (regressionDegree!==undefined) time.regressionDegree=regressionDegree;
  if (scatterCurrent.test(body)) return {action:"scatterPlot",regression,...time};
  const front=scatterFront.exec(body);
  const back=!front && scatterBack.exec(body);
  if (front) body=body.slice(front[0].length).trim();
  else if (back) body=body.slice(0,back.index).replace(comparisonLead,"").trim();
  else return null;
  if (!body || /^(?:the |these |my |both )?(?:(?:current|plotted|selected) )?(?:chart|series|lines|them|it)$/i.test(body))
    return {action:"scatterPlot",regression,...time};
  const assignment=body.match(/^([xy])\s*=\s*(.+?),\s*([xy])\s*=\s*(.+)$/i);
  const axes=assignment ? [body,assignment[2],assignment[1],assignment[4],assignment[3]] : scatterAxisPair.exec(body);
  let pair;
  if (axes && axes[2].toLowerCase()!==axes[4].toLowerCase()) {
    const [vertical,horizontal]=axes[2].toLowerCase()==="y" ? [axes[1],axes[3]] : [axes[3],axes[1]];
    const two=scatterVerticalPair(vertical);
    pair=two ? [two[0],scatterOperand(horizontal),two[1]] : [scatterOperand(vertical),scatterOperand(horizontal)];
  } else {
    const separator=front && /comparing $/i.test(front[0])
      ? / +(?:to|with|against|vs\.?|versus|on|alongside|and) +/gi
      : / +(?:vs\.?|versus|against|on|alongside|and|with) +/gi;
    const matches=[...body.matchAll(separator)];
    for (const match of matches) {
      const left=scatterOperand(body.slice(0,match.index));
      const right=scatterOperand(body.slice(match.index+match[0].length));
      if (!pair || pair.every(operand=>!operand.candidates && !/^\[/.test(operand.series))) pair=[left,right];
      if ([left,right].every(operand=>operand.candidates || /^\[/.test(operand.series))) {pair=[left,right];break;}
      if (right.candidates || /^\[/.test(right.series)) {
        const two=scatterVerticalPair(body.slice(0,match.index));
        if (two) {pair=[two[0],right,two[1]];break;}
      }
    }
  }
  if (!pair) return {action:"scatterPlot",regression,pairRequired:true,...time};
  const [y,x,secondY]=pair;
  return {action:"scatterPlot",series:y.series || y.label,other:x.series || x.label,regression,...time,
    ...(secondY ? {secondY:secondY.series || secondY.label} : {}),
    ...(pair.some(item=>item.candidates) ? {comparisonOperands:pair} : {}),
    ...(pair.some(item=>item.rate) ? {scatterRates:pair.map(item=>item.rate || null)} : {})};
}

// Reduce conversational framing before resolving the operands. Keep chart edits
// and date ranges separate from the names they modify.
function conversationalRequest(text) {
  let q=text.trim().replace(/[?!.]+$/,"").replace(/^(?:actually,? |please,? )/i,"").replace(/,? please$/i,"");
  // Normalize informal command words only at the start, leaving indicator names intact.
  q=q.replace(/^(?:(?:can|could) (?:u|you) |(?:plz|pls|plese|please) )/i,"")
    .replace(/^(?:plcae|plase)\b/i,"place").replace(/^tkae\b/i,"take").replace(/^shwo\b/i,"show");
  const viewFragment=q.match(/^(?:take a look at|gimme a (?:chart|plot|graph) of|i wanna see) (.+)$/i);
  if(viewFragment)return "plot "+viewFragment[1];
  const addFragment=q.match(/^(?:put|place) (.+?) (?:on the same chart|on there too)$/i) ||
    q.match(/^throw in (.+?) too$/i);
  if(addFragment)return "add "+addFragment[1];
  const styleFragment=q.match(/^(?:alter|put|change) (?:the )?(first|second|third|last) (?:one|line|series) (?:as|to) (?:a )?(bar|line)s?$/i);
  if(styleFragment)return "make the "+styleFragment[1]+" one a "+styleFragment[2];
  const format=q.match(/^(?:the )?(first|second|third|last) (?:one|line|series),? as (?:a )?(line|bar)s?$/i);
  if(format)return "make the "+format[1]+" one a "+format[2];
  const axisPosition=q.match(/^(?:the )?(first|second|third|last) (?:one|line|series),? (?:on (?:the )?)?(left|right)(?: axis)?$/i);
  if(axisPosition)return "put the "+axisPosition[1]+" line on the "+axisPosition[2]+" axis";
  const off=q.match(/^(?:the )?(first|second|third|last) (?:one|line|series) off$/i);
  if(off)return "remove "+off[1]+" line";
  if(/^(?:back one step|previous chart)(?: please)?$/i.test(q))return "undo";
  const onward=q.match(/^(?:(?:same chart,? )?(?:since|from) (\d{4})(?: on)?|(\d{4}) onward)$/i);
  if(onward)return "since "+(onward[1]||onward[2]);
  const span=q.match(/^(?:same chart,? )?(?:last|past) (one|two|three|four|five|six|seven|eight|nine|ten|\d+) (years?|months?)$/i);
  if(span){
    const n=["one","two","three","four","five","six","seven","eight","nine","ten"].indexOf(span[1].toLowerCase())+1;
    return "show the last "+(n||span[1])+" "+span[2];
  }
  const view=q.match(/^(?:can I get a (?:chart|plot|graph) of|mind showing me|what['’]s the trend in) (.+)$/i) ||
    q.match(/^how has (.+?) been doing$/i);
  if(view)return "plot "+view[1];
  const toss=q.match(/^(?:(?:could|can) you )?toss in (.+?) too$/i);
  if(toss)return "add "+toss[1];
  if(/^(?:just )?(?:lose|drop) one of (?:them|those|these)$/i.test(q))return "remove it";
  const overlay=q.match(/^(?:(?:could|can) you )?(?:throw|put) (.+?) on (?:there|here) too$/i);
  if(overlay)return "add "+overlay[1];
  const drop=q.match(/^(?:ditch|drop) (?:the )?(first|second|third|last) (?:one|line)$/i);
  if(drop)return "remove "+drop[1]+" line";
  if(/^(?:(?:could|can) you )?(?:take one of (?:these|those|them) off|remove one of (?:these|those|them))$/i.test(q))return "remove it";
  if(/^(?:scratch|undo) (?:that|the) last (?:edit|change)$/i.test(q))return "undo";
  if(/^can I see (?:those|these|them) as bars(?: instead)?$/i.test(q))return "make it a bar chart";
  q=q.replace(/^(?:could|can) we (?:just )?look at the (past|last) /i,"show the $1 ");
  const reference=q.match(/^I (?:saw|read) (?:a post|an article) about (.+?)[.!?]\s*(?:can you |please )?(?:plot|graph|chart|show) (?:it|that)$/i);
  if(reference)return "plot "+reference[1];
  const difference=q.match(/^what(?:'s| is) the difference between (.+?) and (.+?)[?.!]\s*(?:show|plot|chart) both$/i);
  if(difference)return "compare "+difference[1]+" versus "+difference[2];
  const explicit=q.match(/^.+?[.!?]\s+((?:can you |please )?(?:show|plot|graph|chart)\s+.+)$/i);
  if(explicit && !/\b(?:show|plot|chart|graph|add|remove)\b/i.test(q.slice(0,-explicit[1].length)))q=explicit[1];
  const descriptive=q.match(/^(?:what(?:'s| is) happening with (.+)|what does (.+) look like|can I see the trend in (.+)|how is (.+) looking lately)$/i);
  if(descriptive)return "plot "+descriptive.slice(1).find(Boolean);
  const relative=q.match(/^did (.+?) move more than (.+)$/i);
  if(relative)return "which moved more, "+relative[1]+" or "+relative[2];
  const versus=q.match(/^how does (.+?) stack up against (.+)$/i);
  if(versus)return "compare "+versus[1]+" versus "+versus[2];
  const window=q.match(/^(?:(?:can (?:you|we) |could you )?(?:show(?: me)?|zoom in to|see) |just )?(?:the )?(?:last|past) (\d+) (months?|years?)$/i);
  if(window)return "show the last "+window[1]+" "+window[2];
  const since=q.match(/^(?:what about since|can we start (?:this |it )?in|start (?:this |it )?in) (\d{4})$/i);
  if(since)return "since "+since[1];
  if(/^(?:use bars(?: instead)?|can (?:you make it|I see (?:that|it)(?: as)?) bars(?: instead)?)$/i.test(q))return "make it a bar chart";
  if(/^go back to the previous chart$/i.test(q))return "undo";
  const position=q.match(/^(?:take (?:the )?(first|second|third|fourth|last) (?:one|line) off|drop (?:the )?(first|second|third|fourth|last) line)$/i);
  if(position)return "remove "+(position[1]||position[2])+" line";
  const keep=q.match(/^keep everything except (.+)$/i);if(keep)return "remove "+keep[1];

  const add=q.match(/^(?:also show (.+)|(?:can you |could you )?add (.+?) (?:to (?:that|this)(?: chart)?|so I have some context)|put (.+?) on the same chart)$/i);
  if(add)return "add "+add.slice(1).find(Boolean);
  return q;
}

const gdpMeasure = "(?:(?:u\\.?s\\.?|american|real|nominal|current[- ]dollar) )*(?:gdp\\b|gross domestic product\\b)(?![ -]?(?:now|forecasts?|projections?|tracker|updates?|deflator|price index)\\b)";
const monthlyGdpFrequency = "(?:monthly|month[- ](?:over|to)[- ]month|m\\s*/\\s*m|mom)\\b";
const monthlyGdpRequest = new RegExp(
  "\\b(?:" + monthlyGdpFrequency + " (?:data (?:on|for) |(?:levels? of|(?:growth|change) (?:in|of)) )?" + gdpMeasure +
  "|(?:by|per|each|every) month(?: of| for)? " + gdpMeasure +
  "|" + gdpMeasure + "(?: growth| levels?| data| figures| frequency)? (?:(?:to|at|on) (?:a )?)?" + monthlyGdpFrequency + "(?! (?:forecasts?|projections?|updates?|deflator|price index|ai[- ]|artificial intelligence|data[- ]cent(?:er|re)s?|imports?)\\b)" +
  "|" + gdpMeasure + "(?: growth| levels?| data| figures)? (?:by|per|each|every) month\\b)", "i"
);
const nominalGdpGrowth = /^(?:(?:please|pls|(?:can|could|would) you) )*(?:(?:show|plot|graph|chart)(?: me)? )?(?:(?:growth (?:of|in) )?(?:nominal|current[- ]dollar) (?:gdp|gross domestic product)(?: growth)?)[?.!]*$/i;
const tradeGeography = /^(?:(?:u\.?\s*s\.?(?:a\.?)?|united states|american) )/i;
const tradeDirection = /^(?:(?:monthly|headline|official|overall|total|nominal) )*(?:goods and services )?(?:(?:international |external )?trade (?:balance|deficit|gap|surplus)|balance of (?:international )?trade|net exports of goods and services)$/i;
const tradeAdjustment = /^(?:ex|excluding|without|less|minus|net of|stripping out|leaving out|adjusted for) (?:the )?(?:non[- ]?monetary )?gold(?: trade| flows?| exports?| effects?)?(?: and (?:the )?(?:(?:increase|rise|jump) in |extra |excess |incremental )?(?:oil|petroleum)(?: exports?)?(?: (?:since|above|after|relative to) (?:feb(?:ruary)?\.? 2026|2026-02))?)?$/i;
const aiImportDriver = "(?:ai|artificial intelligence|(?:ai )?data cent(?:er|re)s?)(?: (?:infrastructure|investment|build[- ]?out|boom|equipment|supply chains?))?";
const aiImports = new RegExp("^(?:(?:monthly )?(?:us )?)?(?:" + aiImportDriver +
  "(?:[- ](?:sensitive|related|exposed|linked|driven))? imports|imports (?:in categories )?(?:(?:exposed|sensitive|related|linked|tied|connected) to|associated with|for|used in|driven by|supporting) " +
  aiImportDriver + "(?: and (?:other )?(?:ai|artificial intelligence)(?:[- ]related)? investment)?)$", "i");
function tradeOperand(label) {
  let name = key(label).replace(/[‐‑–—]/g, "-").replace(tradeGeography, "").replace(/^monthly (?=(?:u\.?\s*s\.?|united states|american) )/i, "");
  name = name.replace(tradeGeography, "")
    .replace(/\b(?:trad balance|trade ballance|trade balnce|trade defecit|trade defict)\b/gi, "trade balance")
    .replace(/\b(?:improts|impots|importts)\b/gi, "imports").replace(/\bdta centers?\b/gi, "data centers");
  const named = name.match(/^\[?(bopgstb|trade_balance_ex_gold(?:_oil)?|ai_sensitive_imports)\]?$/);
  if (named) return named[1];
  if (resolve(name)==="nominal_net_exports") return null;
  if (aiImports.test(name.replace(/\bdata[- ]centres?\b/gi, "data center").replace(/\bdata-center/gi, "data center").replace(/\ba\.i\./gi, "ai"))) return "ai_sensitive_imports";
  const base = name.match(/^(.*?) ((?:ex|excluding|without|less|minus|net of|stripping out|leaving out|adjusted for) .+)$/i);
  if (base && tradeDirection.test(base[1]) && tradeAdjustment.test(base[2]))
    return / and /.test(base[2]) ? "trade_balance_ex_gold_oil" : "trade_balance_ex_gold";
  return tradeDirection.test(name) ? "bopgstb" : null;
}
function tradeRequest(text) {
  let body = conversationalRequest(text).trim().replace(/[?.!]+$/, "").replace(/’/g, "'").replace(/\s+/g, " ");
  const opener = /^(?:(?:please|pls|plz|just|(?:can|could|would) (?:you|we|i|u)) )*(?:(?:(?:show|shwo|plot|graph|chart|display|see|pull up)(?: me)?|let me see|i want to see|i'd like to see|what(?:'s| is| are)(?: happening with| the trend in)?|how (?:is|are)|how big is|is|has|track|give me|add|include|overlay) (?:(?:the )?(?:trend|history|data|series|chart) (?:in|on|of|for) )?)?/i;
  body = body.replace(/^what are we importing (?:for|to support) /i, "imports for ");
  const lead = body.match(opener)[0];
  const add = /\b(?:add|include|overlay)\b/i.test(lead);
  body = body.slice(lead.length).replace(/^(?:the|our) /i, "")
    .replace(/(?: (?:lately|doing|looking|improving|widening|narrowing|shrinking|changed|over time|on the same chart|to the chart|to this chart|too|as well|data|chart|in billions(?: of dollars)?))+$/i, "")
    .replace(/^how much (?:are we|is the u\.?s\.?) importing (?:for|to support) /i, "imports for ");
  const style = body.match(/ as (?:a |an )?(line|bar)s?(?: chart)?$/i);
  if (style) body = body.slice(0, style.index);
  const headlineOnly = /\b(?:headline|official|only|just)\b/i.test(lead + body);
  body = body.replace(/^(?:only|just) (?:the )?/i, "").replace(/ only$/i, "");
  let id = tradeOperand(body), time = {};
  if (!id) {
    for (const boundary of body.matchAll(/ +(?=from |between |since |for |over |during |last |starting )/gi)) {
      const subject = tradeOperand(body.slice(0, boundary.index));
      if (!subject) continue;
      const dated = grammar.parse("show [bopgstb]" + body.slice(boundary.index));
      if (dated?.action==="range" && (dated.period || dated.months || dated.years || dated.fullHistory)) {
        id = subject;
        time = {period: dated.period, months: dated.months, years: dated.years, fullHistory: dated.fullHistory};
        break;
      }
    }
  }
  if (!id) return null;
  const series = "[" + id + "]";
  if (!add && /^trade_balance_ex_gold/.test(id)) return { action: "compare", series: "[bopgstb]", other: series, ...time };
  return { action: add ? "select" : "range", series, ...time,
    ...style ? {type: style[1].toLowerCase()} : {},
    ...!add && id==="bopgstb" && !headlineOnly && !/\bbopgstb\b/i.test(body) ? {tradeGoldPrompt:true} : {} };
}
const priceBasisWord = "(nominal|real|current[- ]dollar|inflation[- ]adjusted)";
const priceBasisJoin = " (?:vs\\.?|versus|against|and|with|to|compared (?:to|with)) ";
const priceBasisPair = new RegExp("^" + priceBasisWord + "(?: (.+?))?" + priceBasisJoin + priceBasisWord + "(?: (.+))?$", "i");
const priceBasisAfter = new RegExp("^(.+?) " + priceBasisWord + priceBasisJoin + priceBasisWord + "$", "i");
function debtHolderComparison(text) {
  const name = text.replace(comparisonLead, "").trim().replace(/[?.!]+$/, "")
    .replace(/^the /i, "").replace(/^u\.?s\.? /i, "");
  const security = "(?:(?:treasury |t[- ]?)?(bills?|notes?|bonds?)|(?:federal |national )?debt)";
  const publicHolder = "(?:held by (?:the )?public|public holdings|publicly held)";
  const governmentHolder = "(?:not held by (?:the )?public|held by (?:the )?government(?: accounts)?|intragovernmental(?: holdings| debt)?)";
  const connector = "(?:vs\\.?|versus|against|compared (?:to|with)|and|to)";
  const pattern = new RegExp("^" + security + " (?:(" + publicHolder + ")|" + governmentHolder +
    ") " + connector + " (?:(" + publicHolder + ")|" + governmentHolder + ")$", "i");
  const match = name.match(pattern);
  if (!match || Boolean(match[2]) === Boolean(match[3])) return null;
  const kind = match[1]?.toLowerCase().replace(/s?$/, "s");
  const base = kind ? "treasury_debt_" + kind : "federal_debt";
  const publicId = "[" + base + "_public]", governmentId = "[" + base + "_intragov]";
  return {action:"compare",series:match[2] ? publicId : governmentId,other:match[2] ? governmentId : publicId};
}

function priceBasisRequest(text) {
  const input = text.trim().replace(/[?.!]+$/, "").replace(/\s+/g, " ");
  let body = input.replace(comparisonLead, "").replace(/^the /i, "");
  let time = {};
  for (const boundary of body.matchAll(/ +(?=from |between |since |through |for |over |during |last |starting )/gi)) {
    const dated = grammar.parse("show [headline] vs [core]" + body.slice(boundary.index));
    if (dated?.action==="compare" && (dated.period || dated.months || dated.years || dated.fullHistory)) {
      time = Object.fromEntries(["period","months","years","fullHistory"].filter(key=>dated[key]!==undefined).map(key=>[key,dated[key]]));
      body = body.slice(0,boundary.index);
      break;
    }
  }
  const query = grammar.seriesQuery(body);
  const terms = query.name.match(priceBasisPair);
  const after = !terms && query.name.match(priceBasisAfter);
  if (!terms && !after) return null;
  const first = terms?.[1] || after[2], second = terms?.[3] || after[3];
  const nominal = word=>/^(?:nominal|current[- ]dollar)$/i.test(word);
  if (nominal(first)===nominal(second)) return null;
  const left = terms?.[2], right = terms?.[4];
  const name = value=>value?.replace(/^the /i,"").replace(/ (?:growth(?: rates?)?|levels?)$/i,"").trim();
  if (left && right && key(name(left))!==key(name(right))) return null;
  const subject = name(left || right || after?.[1]);
  if (!subject || /^(?:it|this|that|anything)$/i.test(subject)) return null;
  const rate = query.rate || (/\bgrowth(?: rates?)?$/i.test(query.name) ? "year" : "level");
  return {action:"comparePriceBasis",series:subject,nominalFirst:nominal(first),rate,...time};
}

function financialNameRequest(text) {
  const lead=/^(?:(?:please|could you|can you|would you) )?(?:(?:show|plot|graph|chart|display|find|pull up|look up)(?: me)?|give me (?:a )?(?:chart|graph|plot) (?:of|for)|let me see|add|include|overlay) +/i;
  const prefix=text.match(lead)?.[0]||"";
  const body=text.slice(prefix.length).replace(/ over time[?.!]*$/i,"");
  const command=seriesNames.lookup(body)||(/^us /i.test(body)&&seriesNames.lookup(body.slice(3)));
  if(command?.action==="catalogSeriesChoice"&&command.candidates.some(id=>financialIds.has(id)))
    return {...command,...(/\b(?:add|include|overlay)\b/i.test(prefix)?{addToChart:true}:{})};
  const id=command?.action==="range"&&command.series?.match(/^\[([^\]]+)\]$/)?.[1];
  if(/\btrade (?:balance|deficit)\b/i.test(text)){
    if(typeof id==='string'&&id.startsWith('trade_balance_ex_gold'))return /\b(?:add|include|overlay)\b/i.test(prefix) ? {...command,action:'select'} : {...command,action:'compare',series:'[bopgstb]',other:'['+id+']'};
    return null; // Keep the existing headline trade balance gold-removal prompt.
  }
  if(!financialIds.has(id))return null;
  return {...command,action:/\b(?:add|include|overlay)\b/i.test(prefix)?"select":"range"};
}

function interpret(text,allowComparison=true) {
  text=text.trim().replace(briefing.preamble,"");
  const placement = text.match(/^put (.+?) on (?:this|the same|the current) (?:chart|plot|graph)[?.!]*$/i);
  const placed = placement && singleSeriesRequest(placement[1],true);
  if (placed) return placed;
  const exhibit=briefing.parse(text);
  if (exhibit) return exhibit;
  // Keep published labels such as "All items less medical care" intact during edits.
  const averageOperand = text.match(/^(.*?\b\d+[ -]month moving average (?:of|for) )(.+?)([?.!]?)$/i);
  const axisOperand = text.match(/^((?:put|move) )(.+?)( (?:on|to) (?:the )?(?:(?:right|left) axis|rhs|lhs)[?.!]?)$/i);
  const scoped = averageOperand || axisOperand;
  if (scoped) {
    const id = axisOperand ? exactChartOperand(scoped[2]) : resolve(scoped[2]);
    if (id) {
      const edit = grammar.parse(scoped[1]+"["+id+"]"+scoped[3]);
      if (edit && ["overlay","axis"].includes(edit.action)) return edit;
    }
  }
  if (/\b(?:moving|mov|mv|ma|mavg|cma)\b|\b(?:centered|centred|centerd|centerred|cenetered|cntrd|ctr) (?:average|avg)\b/i.test(text)) {
    const average = grammar.parse(text);
    if (average?.action==="overlay" && ["centered","rolling","rollingMedian","ema"].includes(average.kind)) return average;
  }
  const chartRequest = text.replace(/\s+/g, " ").match(/^(?:(?:please|pls|plz|(?:can|could|would|will) (?:you|u)) )*(?:(?:make|maek|mkae|create|draw|build|generate|produce|show|give|get|need|want|start)(?: (?:me|us))? |can i (?:get|see) |let me see |i (?:want|need) )?(?:a |the )?(?:new )?(?:chart|graph|plot) (showing|that shows|of|for|with|comparing|that compares) (.+)$/i);
  if (chartRequest) {
    const [, relation, body] = chartRequest;
    const pair = /compar/i.test(relation) && !shortComparisonConnector.test(body) && body.match(/^(.+?) to (.+)$/i);
    text = "show " + (pair && comparisonOperandId(pair[1]) ? pair[1] + " compared to " + pair[2] : body);
  }
  if (monthlyGdpRequest.test(text.replace(/\s+/g, " "))) return { action: "quarterlyGDPOnly" };
  if (/\bgrowth\b/i.test(text) && nominalGdpGrowth.test(text)) return { action: "range", series: "[nominal_gdp]", rate: "year" };
  const priceBasis = allowComparison && /\b(?:nominal|current[- ]dollar)\b/i.test(text) && priceBasisRequest(text);
  if (priceBasis) {
    // Parse the full request before treating a curve and its dates as a series name.
    const curve = grammar.parse(text);
    if (curve?.action==="treasuryCurve" && curve.mode==="both") return curve;
    return sharedComparison(text) || laborComparison(text) || priceBasis;
  }
  const debt = allowComparison && /\b(?:debt|bills?|notes?|bonds?)\b/i.test(text) && debtHolderComparison(text);
  if (debt) return debt;
  const trade = tradeRequest(text);
  if (trade) return trade;
  const removal=text.match(/^(?:remove|drop|delete|take out) (.+?)[?.!]*$/i);
  const removeId=removal && exactChartOperand(removal[1]);
  if(removeId)return {action:"deselect",series:"["+removeId+"]"};
  if(allowComparison && /\b(?:vs\.?|versus|compared to)\b/i.test(text) && /\b(?:less|excluding|consumer price index)\b/i.test(text)) {
    const pair=plainComparison(text);
    if(pair?.action==="compare" && [pair.series,pair.other].every(s=>/^\[[^\]]+\]$/.test(s)))return pair;
  }
  // Preserve whole published names after specialized requests add their metadata.
  const atomic=text.replace(simplePlotLead,"").replace(/[?.!]+$/,"");
  const atomicId=exactChartOperand(atomic);
  if(atomicId && (atomicId==="ppi_core" || !/\b(?:less|ex|excluding|without)\b/i.test(atomic)) && (simplePlotLead.test(text) || atomic===text.trim())) {
    const single=singleSeriesRequest("["+atomicId+"]",false);
    if(single)return single;
  }
  if (allowComparison && /\b(?:imports?|improts|impots|importts|trade)\b/i.test(text)) {
    const comparison = plainComparison(text);
    if (comparison?.action==="compare" &&
        [comparison.series, comparison.other].some(operand=>/^\[[a-z0-9_]+\]$/.test(operand) && tradeOperand(operand)))
      return comparison;
  }
  const flow=laborFlowRequest(text);
  if (flow && (allowComparison || flow.action!=="compare")) return flow;
  const laborShorthand=laborShorthandRequest(text);
  if (laborShorthand) return laborShorthand;
  const laborPair=allowComparison && laborComparison(text);
  if (laborPair) return laborPair;
  const standalone = text.replace(/[?.!]+$/, "").replace(simplePlotLead, "");
  const commonPlot = standalone.match(/^(?:the )?(pce inflation|core pce inflation|wti oil prices)(?: (since .+))?$/i);
  if (commonPlot) {
    const id = {"pce inflation":"headline","core pce inflation":"core","wti oil prices":"commodity_wti"}[commonPlot[1].toLowerCase()];
    return commonPlot[2] ? grammar.parse("show ["+id+"] "+commonPlot[2]) : {action:"range",series:"["+id+"]"};
  }
  if (/^remove (?:a |an |the )?(?:(?:linear|quadratic|cubic|exponential|logarithmic|power) )?trend(?: ?line)? (?:for|of|from) /i.test(text))
    return grammar.parse(text);
  const vehicle=vehiclePriceRequest(text);
  if (vehicle) return vehicle;
  const datedSeries=datedChartRequest(text,allowComparison);
  if (datedSeries) return datedSeries;
  const followup=chartFollowup(text);
  if (followup) return followup;
  const simplePlot=simplePlotLead.exec(text.trim());
  if (simplePlot) {
    const id=exactChartOperand(text.trim().slice(simplePlot[0].length).replace(/[?.!]+$/,""));
    if (publishedBriefingSeries.has(id) && (!/\b(?:less|ex|excluding|without)\b/i.test(text) || !/\b(?:pce|cpi)\b/i.test(text))) return {action:"range",series:"["+id+"]"};
  }
  const scatter=scatterRequest(text);
  if (scatter) return scatter;
  const wealth=allowComparison && wealthComparison(text);
  if(wealth)return wealth;
  const switchRequest=text.trim().match(/^(?:(?:please|pls|(?:can|could|would) (?:you|u)) )*(?:(?:i (?:wanted|meant|want) (?:that|this|it) (?:in|as)|(?:switch|change|convert|move) (?:(?:this|that|it|the chart|the series) )?to|use|make it|in|as)\s+)\b(cpi|pce|employment(?: levels?| rates?)?|unemployment(?: rates?| counts?)?|payrolls?|wages?|wage growth|weekly earnings|pay)(?: instead)?[?.!]*$/i);
  const target=switchRequest?.[1].toLowerCase();
  if (target==="cpi" || target==="pce") return {action:"switchInflationBasket",basket:target};
  const laborFollowup=text.trim().match(/^(show the same for|what about) (employment|unemployment|payrolls?|wages?|wage growth|weekly earnings|pay)( for (?:the same|those|these) (?:groups|industries|sectors))?[?.!]*$/i);
  const labor=target || (laborFollowup && (laborFollowup[1].toLowerCase()==="show the same for" || laborFollowup[3]) && laborFollowup[2].toLowerCase());
  if (labor) {
    const measure=/^unemployment/.test(labor) ? "unemployment" : /^(?:employment|payroll)/.test(labor) ? "employment" :
      labor==="weekly earnings" ? "weekly earnings" : "wages";
    return {action:"switchLaborMeasure",measure,...(/ rates?$/.test(labor) && measure==="employment" ? {ratioOnly:true} : {}),
      ...(/ (?:levels?|counts?)$/.test(labor) ? {countOnly:true} : {}),...(labor==="wage growth" ? {growth:true} : {})};
  }
  const shared=allowComparison && sharedComparison(text);
  if (shared) return shared;
  if (/\b(?:averages?|avg|avrg|avarage|averge|mean|detrend|de-trend|log(?:arithm)?|ln|difference)\b/i.test(text)) {
    const contextual=grammar.implicitPlottedEdit(text);
    if (contextual) return contextual;
  }
  const exclusionEdit=exclusionFollowUp(text);
  if (exclusionEdit) {
    const series=surveyOperand(exclusionEdit.category);
    return series===exclusionEdit.category ? exclusionEdit : {action:"deselect",series};
  }
  text=conversationalRequest(text);
  const proxyQuestion=text.match(/^(?:what is|what['’]s|how high is) (.+?)[?.!]*$/i);
  if (proxyQuestion && resolve(proxyQuestion[1])==="sf_fed_proxy_funds_rate")
    return {action:"catalogQuestion",series:"[sf_fed_proxy_funds_rate]"};
  // In a follow-up, "and vacancies?" and "vacancies too" both request another line.
  const fragment=text.match(/^(?:and|also|plus) (.+)$/i) || text.match(/^(.+?) (?:too|as well)$/i);
  if(fragment){
    const operand=singleSeriesRequest(fragment[1],true);
    if(operand)return operand;
  }
  const addSingle = text.match(/^(?:please )?(add|include|overlay) (.+?)(?: (?:on|to|onto) (?:this|my|the|the current) (?:chart|plot|graph))?[?.!]*$/i);
  if (addSingle) {
    const style=addSingle[2].match(/ as (?:a |an )?(line|bar)s?(?: chart)?$/i);
    const label=style ? addSingle[2].slice(0,style.index) : addSingle[2];
    const name=comparisonKey(label);
    const id=exactChartOperand(label);
    const published=additiveAliases.has(name) || joltsRates.has(name.replace(/^jolts /,"")) || exactChartOperand(label);
    const single=published && singleSeriesRequest(id ? "["+id+"]" : label,true,
      style?.[1] || (addSingle[1].toLowerCase()==="overlay" ? "line" : undefined));
    if (single) return single;
  }
  const only=text.match(/^(?:just )?keep (?:the )?(.+) line$/i);
  if(only)return {action:"keepPlotted",series:surveyOperand(only[1])};
  const dated=text.match(/^(?:(?:can|could|would) you )?(?:show|plot|graph|chart|display)(?: me)? (.+?) since (\d{4}(?:-\d{2})?)$/i);
  if(dated){
    const series=seriesNames.lookup(dated[1]);
    if(series && ["range","catalogSeriesChoice","stockIndex"].includes(series.action))
      return {...series,period:[dated[2],null]};
  }
  if (/\b(?:pce|cpi|personal consumption expenditures|consumer price index)\b/i.test(text)) {
    // A published spending measure can include "excluding" in its name.
    // Resolve complete catalog operands before constructing a custom inflation basket.
    if (/\b(?:ex|excluding)\b/i.test(text)) {
      const published=seriesNames.lookup(text);
      if(published && (published.candidates || []).concat(published.series || []).some(id=>
        /(?:pce_detail_(?:price|real|nominal)_|pce_ex_food_energy_housing|cpi_ex_shelter)/.test(id))) return published;
    }
    const catalogAdd=/^(?:(?:can|could|would) you )?(?:please )?(?:add|overlay|show|plot|chart|graph|remove)(?: me)? (.+)$/i.exec(text.trim());
    if (!catalogAdd || !resolve(catalogAdd[1]) || /\b(?:less|ex|excluding|without)\b/i.test(catalogAdd[1])) {
      const basket=interpretExclusion(text);
      if (basket) {
        // "PCE excluding energy" can also be one side of a comparison.
        // A recognized list of categories still belongs to a single exclusion.
        if (allowComparison && basket.categoryGroups && / and /i.test(text)) {
          const pair=plainComparison(text);
          if (pair?.comparisonOperands?.every(op=>op.candidates?.length || /^\[[^\]]+\]$/.test(op.series)))
            return {action:"basketOrComparison",basket,pair};
        }
        if (allowComparison && !basket.categoryId && !basket.categoryGroups && !basket.categoryChoices) {
          const pair=plainComparison(text);
          if (pair?.action==="stockIndex" || (pair?.action==="compare" &&
              (pair.comparisonOperands || [{series:pair.series},{series:pair.other}])
                .every(operand=>operand.candidates?.length || /^\[[^\]]+\]$/.test(operand.series)))) return pair;
        }
        return basket;
      }
    }
  }
  const participation=text.trim().match(/^how (?:has|did) (?:the )?(?:u\.?s\.? )?labor force participation(?: rate)? change(?:d)? (since .+?)[?.!]*$/i);
  if (participation) return grammar.parse("show [civpart] "+participation[1]);
  const contributions=text.trim().match(/^which contributed more to (?:headline )?(?:cpi )?inflation after (\d{4}),?\s+(shelter|energy) or (shelter|energy)[?.!]*$/i);
  if (contributions && contributions[2].toLowerCase()!==contributions[3].toLowerCase()) {
    const series=name=>"[cpi_contrib_headline_"+(name.toLowerCase()==="shelter" ? "housing" : "energy")+"]";
    return {action:"compare",series:series(contributions[2]),other:series(contributions[3]),
      period:[(Number(contributions[1])+1)+"-01",null],rate:"year",compareContributions:true};
  }
  if (/^(?:(?:please )?(?:show|plot|chart|graph|display|add)(?: me)? )?(?:the )?(?:u\.?s\.? )?(?:stock market|stock (?:indices|indexes)|stocks)[?.!]*$/i.test(text.trim()))
    return {action:"stockIndex",indexes:["SP500"],add:/^(?:please )?add /i.test(text.trim())};
  if (/^(?:how(?: is|'s) (?:the )?(?:u\.?s\.? )?stock market (?:doing|performing)|how (?:did|is) (?:the )?stock market (?:do|doing))(?: (?:today|this month))?[?.!]*$/i.test(text.trim()))
    return {action:"stockIndex",indexes:["SP500"],month:/this month/i.test(text)};
  if (/^(?:(?:show|plot|chart|add) (?:me )?)?(?:the )?(?:(?:current[- ]month|headline) )?pce (?:inflation )?nowcast[?.!]*$/i.test(text.trim()))
    return {action:/^add /i.test(text.trim())?"select":"range",series:"[headline_pce_nowcast]"};
  const named = seriesNames.lookup(text.replace(/^(?:could|can|would) you (?:please )?(?:show|plot|chart|graph)(?: me)? /i,"plot "));
  const michiganPair=named && /\bmichigan\b/i.test(text) && (shortComparisonConnector.test(text) || / (?:and|with) /i.test(text));
  if (allowComparison && (named && shortComparisonConnector.test(text) || michiganPair)) {
    const pair=plainComparison(text);
    if(pair)return pair;
  }
  if (named) return named;
  const plain = allowComparison && plainComparison(text);
  if (plain) return plain;
  const indexes=stockIndexOperands.filter(([,pattern])=>pattern.test(text)).map(([id])=>id);
  if (indexes.length && !/\b(?:fund|tracker|etf)\b/i.test(text)) {
    const macro=text.replace(/^(?:compare|show|plot|graph|chart)\s+/i,"").split(/\s+(?:versus|vs\.?|against|with|and)\s+/i)
      .filter(label=>!stockIndexOperands.some(([,pattern])=>pattern.test(label))).map(resolve).filter(Boolean);
    return {action:"stockIndex",indexes,macro,add:/^\s*(?:please\s+)?(?:add|overlay)\b/i.test(text),
      month:/\bthis month|month.to.date|\bmtd\b/i.test(text)};
  }
  const remove=text.match(/^remove (.+)$/i);
  if(remove && resolve(remove[1]))return {action:"deselect",series:"["+resolve(remove[1])+"]"};
  const add=text.trim().match(/^(?:please\s+)?(add|overlay)\s+(.+)$/i);
  if (add) {
    const subject=add[2].replace(/\s+(?:on|to|onto)\s+(?:this|my|the|the current)\s+(?:chart|plot|graph)$/i,"");
    const style=subject.match(/\s+as (?:a |an )?(line|bar)s?(?: chart)?$/i);
    const label=style ? subject.slice(0,style.index) : subject;
    if (exact.has(key(label)) && !resolve(label))
      return {action:"select",series:label,...(style ? {type:style[1].toLowerCase()} : {})};
    if(!resolve(label)){
      const operand=seriesNames.lookup(label);
      if(operand?.action==="range")return {action:"select",series:operand.series,...(style ? {type:style[1].toLowerCase()} : {})};
      if(operand?.action==="catalogSeriesChoice")return {...operand,addToChart:true,...(style ? {type:style[1].toLowerCase()} : {})};
    }
    const ids=resolveList(label,/\s+(?:and|plus)\s+|,\s*/gi);
    if (ids.length && (ids.some(id=>financialIds.has(id)) || subject!==add[2] || !style))
      return {action:"select",series:ids.map(id=>"["+id+"]").join(" and "),
        ...(ids.length>1 ? {broadTopics:ids} : {}),
        ...(style || add[1].toLowerCase()==="overlay" ? {type:style?.[1].toLowerCase() || "line"} : {})};
  }
  const comparison=text.trim().match(/^(?:plot|compare|show|chart|graph)\s+(.+)$/i);
  if (comparison) {
    const ids=resolveList(comparison[1],/\s+(?:and|vs\.?|versus|against|with)\s+/gi);
    if (ids.length===2 && ids.some(id=>financialIds.has(id)))
      return {action:"compare",series:"["+ids[0]+"]",other:"["+ids[1]+"]"};
  }
  const styled=text.trim().match(/^(?:plot|show|chart|graph)\s+(.+?)\s+as (?:a |an )?(line|bar)s?(?: chart)?$/i);
  if (styled) {
    const id=resolve(styled[1]);
    const operand=id ? {action:"range",series:"["+id+"]"} : seriesNames.michiganExpectations(styled[1]);
    if (operand) return {...operand,type:styled[2].toLowerCase()};
  }
  const protectedText=text.replace(instruments,match=>"["+names.get(match.toLowerCase())+"]");
  const request = protectedText.includes("[") ? protectedText.replace(/^what (?:is|was) the spread between /i,"show the gap between ") : protectedText;
  const parsed=grammar.parse(request);
  if (parsed?.series==="[SP500]") return {action:"stockIndex",indexes:["SP500"],period:parsed.period,months:parsed.months,add:/^(?:please )?add /i.test(text.trim())};
  if (protectedText!==text && !(typeof parsed?.series==="string" || typeof parsed?.other==="string"))
    return grammar.parse(text);
  if (parsed?.action==="linePattern" && grammar.plottedPosition(parsed.series,5)===undefined) {
    const id=comparisonOperandId(parsed.series);
    if (typeof id==="string") return {...parsed,series:"["+id+"]"};
  }
  if (["range","select","addChartSeries"].includes(parsed?.action) && typeof parsed.series==="string") {
    const expectations=seriesNames.michiganExpectations(parsed.series);
    if (expectations?.action==="catalogSeriesChoice")
      return {...parsed,...expectations,...(parsed.action!=="range" ? {addToChart:true} : {})};
  }
  if (["range","select","addChartSeries"].includes(parsed?.action) && typeof parsed.series==="string") {
    const id=exactChartOperand(parsed.series);
    if(id)parsed.series="["+id+"]";
  }
  if (typeof parsed?.series==="string") parsed.series=surveyOperand(parsed.series);
  if (typeof parsed?.other==="string") parsed.other=surveyOperand(parsed.other);
  if (typeof parsed?.series==="string" && resolve(parsed.series)==="sf_fed_proxy_funds_rate")
    parsed.series="[sf_fed_proxy_funds_rate]";
  if (parsed?.action==="compare" && typeof parsed.series==="string" && typeof parsed.other==="string") {
    return {...parsed,series:joltsOperand(parsed.series),other:joltsOperand(parsed.other)};
  }
  const bare=!parsed && comparisonOperandId(text.replace(/[?.!]+$/, ""));
  if (typeof bare==="string" && catalogIds.has(bare)) return {action:"range",series:"["+bare+"]"};
  return parsed;
}
module.exports={interpret,catalog,financialNameRequest,michiganSurveyNames:seriesNames.michiganSurveyNames};
