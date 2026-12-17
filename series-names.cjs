"use strict";
const catalog=require("./catalog.json");
const {nearbyKeys}=require("./keyboard-neighbors.cjs");
const index=new Map();
const tentative=new Map();
const rawWords=new Set();
const ageBands=[];
const codeRepairs=new Map();
const stockIds=new Set(catalog.filter(row=>row.stock).map(row=>row.id));
const {michiganSurveyNames,plainDescriptions,ordinaryNames:ordinary,clearNames,extraNames,broadNames}=require("./engine-names.cjs");
const ordinaryNames={...michiganSurveyNames,...ordinary};


function normalized(text) {
  return text.toLowerCase().normalize("NFKD").replace(/\p{Diacritic}/gu,"").replace(/[–—‑]/g,"-").replace(/[’']/g,"")
    .replace(/(?<!\w)u\.s\.?(?!\w)/g,"us").replace(/\bust\b/g,"treasury")
    .replace(/\bfederal reserve\b/g,"fed").replace(/\bgilchrist[- ]zakrajsek\b/g,"gilchrist zakrajsek")
    .replace(/\bc\s*(?:&|and)\s*i\b/g,"commercial and industrial").replace(/\bbn\b/g,"billion")
    .replace(/\bages? (\d{1,2})(?: (?:to|through) |-)(\d{1,2})\b/g,"ages $1-$2")
    .replace(/\bleaving out\b/g,"excluding")
    .replace(/\b(?:constant[- ]dollar|inflation[- ]adjusted)\b/g,"real")
    .replace(/\bcurrent[- ]dollar\b/g,"nominal")
    .replace(/\bpersonal consumption spending\b/g,"pce")
    .replace(/\b(\d+) to (\d+)\b/g,"$1-$2")
    .replace(/\bnon-farm\b/g,"nonfarm")
    .replace(/\baverage (hourly|weekly) pay\b/g,"average $1 earnings")
    .replace(/\bweekly (real |nominal )?pay\b/g,"weekly $1earnings")
    .replace(/\b(?:as a share|as a percent) of\b/g,"as a percent of")
    .replace(/\bnumber out of work\b/g,"unemployment level")
    .replace(/\bnumber employed\b/g,"employment level")
    .replace(/\bjob vacancies\b/g,"job openings")
    .replace(/\bpersonal consumption expenditures?\b/g,"pce").replace(/\bconsumer price (?:index|indices)\b/g,"cpi")
    .replace(/\bgross domestic product\b/g,"gdp").replace(/\bproducer price index\b/g,"ppi")
    .replace(/\blabor force participation rate\b|\blfpr?\b(?: rates?)?/g,"labor force participation rate")
    .replace(/\bunemployment rate\b|\bjobless rate\b/g,"unemployment rate")
    .replace(/\bowners[ -]equivalent rent\b|\boer\b/g,"owners equivalent rent")
    .replace(/\bnonfarm payrolls?\b|\bnon-farm payrolls?\b/g,"nonfarm payrolls")
    .replace(/\b(?:unemployement|unemploymet)\b/g,"unemployment").replace(/\binfaltion\b/g,"inflation")
    .replace(/\bparticpation\b/g,"participation")
    .replace(/\byear[- ]over[- ]year\b|\byoy\b/g,"year over year")
    .replace(/&/g," and ").replace(/[(),:·]/g," ").replace(/\s+/g," ").trim().replace(/\.$/,"");
}
function informalKey(name,alreadyNormalized=false) {
  return (alreadyNormalized ? name : normalized(name)).replace(/\bwhat people pay\b/g,"prices")
    .replace(/\bexpenditures?\b/g,"spending").replace(/\bmiddle\b/g,"median")
    .replace(/\bshare of civilian labor force\b/g,"percent of civilian labor force")
    .replace(/\bgas at the pump\b/g,"gasoline").replace(/\bgroceries\b/g,"food")
    .replace(/\bclothing\b/g,"apparel").replace(/\bservice sector\b/g,"services")
    .replace(/\bfactory sector\b/g,"manufacturing").replace(/\bhousing costs\b/g,"housing")
    .replace(/\butility companies\b/g,"utilities").replace(/\bworker pay\b/g,"compensation")
    .replace(/\btreasury bond\b/g,"treasury").replace(/\bgoods and services bought from abroad\b/g,"imports");
}
function register(name,id,table=index) {
  const key=normalized(name);
  for (const word of name.toLowerCase().match(/[a-z]{4,}/g)||[]) rawWords.add(word);
  if (!table.has(key)) table.set(key,[]);
  if (!table.get(key).includes(id)) table.get(key).push(id);
}
for (const row of catalog) {
  for (const name of [row.id,...row.labels,...row.comparisonAliases || [],...ordinaryNames[row.id] || [],...plainDescriptions[row.id] || []]) register(name,row.id);
  if (row.code) {
    register(row.code,row.id);
    const code=row.code.toLowerCase();
    for(let i=0;i<code.length;i++){
      if(!/[a-z]/.test(code[i]))continue;
      const variants=[code.slice(0,i)+code.slice(i+1)];
      if(/[a-z]/.test(code[i+1]||"")&&code[i]!==code[i+1])variants.push(code.slice(0,i)+code[i+1]+code[i]+code.slice(i+2));
      for(const variant of variants){
        const key=normalized(variant);
        if(!codeRepairs.has(key))codeRepairs.set(key,new Set());
        codeRepairs.get(key).add(row.id);
      }
    }
  }
  const title=row.labels[0];
  const price=row.labels.map(label=>label.match(/^(.+) \((CPI|PCE) price index\)$/i)).find(Boolean);
  if (price) {
    const [,category,basket]=price;
    for (const label of [basket+" for "+category,basket+" prices for "+category,category+" price index in "+basket,
      basket+" measure of prices for "+category,"cost of "+category+" in the "+basket,
      "price gauge for "+category,"how expensive "+category+" is","what "+category+" costs consumers",
      "consumer prices of "+category,"index of prices paid for "+category,
      "price of "+category+" in the "+basket,category+" prices in the "+basket]) register(label,row.id);
    register("cost of buying "+category,row.id,tentative);
  }
  const aggregate=title.match(/^(Real|Nominal) Personal Consumption Expenditures: (.+)$/i);
  if(aggregate) register(aggregate[1]+" "+aggregate[2]+" spending",row.id);
  const spending=title.match(/^(.+) spending \((real|nominal) PCE\)$/i);
  if (spending) {
    const [,category,basis]=spending;
    register(basis+" "+category+" spending",row.id);
    const phrases=basis==="real" ? ["household purchases of X after inflation","volume of consumer spending on X",
      "what consumers buy in X in real terms","household outlays on X in constant dollars","consumer expenditures on X adjusted for inflation","real household purchases of X"] :
      ["current dollar purchases of X","what consumers spend on X before adjusting for inflation","dollars spent by households on X",
       "current-dollar household outlays on X","household purchases of X at current prices","nominal consumer outlays for X"];
    for (const phrase of phrases) register(phrase.replace("X",()=>category),row.id);
    for (const term of basis==="real" ? ["real","inflation-adjusted","constant-dollar"] : ["nominal","current-dollar"]) {
      register(term+" consumer spending on "+category,row.id);
      register(term+" expenditures for "+category,row.id);
    }
  }
  for (const qualified of [title.match(/^(.+?) (?:·|-) (.+)$/),title.match(/^([^:]+): (.+)$/)]) {
    if (!qualified) continue;
    const [,measure,group]=qualified;
    for (const name of [group+" "+measure,measure+" for "+group,measure+" among "+group]) register(name,row.id);
  }
  if (/^jts/i.test(row.id) && /[rl]$/.test(row.id)) {
    const measure=row.id.endsWith("r") ? "rate" : "level";
    register(title+" "+measure,row.id);
    if (measure==="level") register(title+" count",row.id);
  }
  const demographic=title.match(/^(Unemployment rate|Unemployment level) (?:·|-) (.+)$/i);
  if (demographic) {
    const group=demographic[2], count=/level/i.test(demographic[1]);
    if (count) {
      for (const label of ["number of unemployed "+group,"how many "+group+" are unemployed",group+" out of work"]) register(label,row.id);
    } else register("jobless rate among "+group,row.id);
    const open=group.match(/^Age (\d+)\+$/i);
    if (open) ageBands.push({id:row.id,lo:+open[1],hi:Infinity,count});
  }
  const band=title.match(/^(Unemployment rate|Unemployment level) (?:· Ages |- )(\d+)[–-](\d+)(?: Yrs\.)?$/i);
  if (!band) continue;
  const [,metric,lo,hi]=band;
  const count=/level/i.test(metric);
  ageBands.push({id:row.id,lo:+lo,hi:+hi,count});
  for (const age of [lo+"-"+hi,lo+" to "+hi,lo+" through "+hi]) {
    for (const group of ["ages "+age,"people aged "+age,age+" year olds",age+"-year-olds",age+" year-olds"]) {
      for (const measure of count ? ["number unemployed","number of unemployed","unemployed count","unemployment level","unemployed people","how many unemployed"] :
        ["unemployment rate","jobless rate","unemployment percentage"]) {
        for (const prep of [" "," of "," among "," for "]) register(measure+prep+group,row.id);
        register(group+" "+measure,row.id);
      }
    }
  }
}
for (const [phrase,ids] of index) {
  const key=informalKey(phrase,true);
  if (!tentative.has(key)) tentative.set(key,[]);
  for (const id of ids) if (!tentative.get(key).includes(id)) tentative.get(key).push(id);
}

for (const [id,names] of Object.entries(clearNames)) for(const name of names)register(name,id);

for(const [id,names] of Object.entries(extraNames))for(const name of names)register(name,id);
// Some ordinary descriptions are also vendor aliases. Include the other
// published measures even when a vendor label is an exact text match.
for (const id of ["cpi_detail_saf11","pce_detail_price_73"]) register("grocery prices",id);

for (const [name,ids] of Object.entries(broadNames)) for (const id of ids)
  if (catalog.some(r=>r.id===id)) register(name,id,tentative);
const descriptors="(?:data points|observations|data series|time series data|time series|historical data|historical series|history|indicator series|indicator|series history|series|data|figures|statistics|numbers|readings|values|measure|dataset|trend line)";
// Only repair a dropped letter when the resulting whole phrase is a catalog name.
// Preserve all matches when two corrections point to different measures.
const missingLetter=new Map(), vocabulary=new Set([...rawWords,...("consumption expenditures consumer price index spending adjusted inflation current dollar groceries overall pay housing costs sector factory utilities utility employer worker number hiring middle clothing imports buying labour values".split(" "))]);
for (const label of index.keys()) for (const word of label.match(/[a-z]{5,}/g)||[]) vocabulary.add(word);
for (const word of vocabulary) for (let i=0;i<word.length;i++) {
  const shortened=word.slice(0,i)+word.slice(i+1);
  if (!missingLetter.has(shortened)) missingLetter.set(shortened,new Set());
  missingLetter.get(shortened).add(word);
}
function repairedNames(name, loose = false) {
  const ids = new Set();
  const keyboardIds = new Set();
  for (const match of name.toLowerCase().matchAll(/\b[a-z]{3,}\b/g)) {
    const word = match[0];
    if (!loose && vocabulary.has(word)) continue;
    const corrections = new Set(missingLetter.get(word) || []);
    for (let i = 1; i < word.length; i++) {
      if (word[i] === word[i - 1]) corrections.add(word.slice(0, i) + word.slice(i + 1));
    }
    for (let i = 0; i < word.length - 1; i++) {
      const swapped = word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2);
      if (swapped !== word && vocabulary.has(swapped)) corrections.add(swapped);
    }
    if (!loose && word.length >= 5) {
      for (let i = 0; i < word.length; i++) {
        for (const neighbor of nearbyKeys.get(word[i]) || "") {
          const fixed = word.slice(0, i) + neighbor + word.slice(i + 1);
          if (!vocabulary.has(fixed)) continue;
          const repaired = name.slice(0, match.index) + fixed + name.slice(match.index + word.length);
          for (const id of index.get(normalized(repaired)) || []) keyboardIds.add(id);
        }
      }
    }
    for (const correction of corrections) {
      const fixed = name.slice(0, match.index) + correction + name.slice(match.index + word.length);
      const matched = loose ? tentative.get(normalized(fixed)) || tentative.get(informalKey(fixed)) : index.get(normalized(fixed));
      for (const id of matched || []) ids.add(id);
    }
  }
  return [...(ids.size ? ids : keyboardIds)];
}

const before=new RegExp("^(?:(?:the|a|an) )?(?:(?:published|available|recorded|reported|historical|official|economic) )?"+descriptors+" (?:for|on|of|covering|tracking|measuring) ","i");
const after=new RegExp(" (?:as (?:a |an )?)?(?:(?:published|available|recorded|reported|historical|official|economic) )?"+descriptors+"$","i");
const verb=/^(?:(?:please|could you|can you|would you) )?(?:(?:show|plot|graph|chart|display|find|give|pull up|look up)(?: me)?|i(?:'d like| want) to see) (?:the )?/i;
const rowById=new Map(catalog.map(row=>[row.id,row]));
const providers=new Set(catalog.map(row=>row.provider?.toLowerCase()).filter(Boolean));
function sourceName(name) {
  const agency=name.toLowerCase().replace(/^the /,"");
  if(agency==="bureau of economic analysis")return "bea";
  if(agency==="bureau of labor statistics")return "bls";
  return providers.has(agency) ? agency : null;
}
const surveySource=/\b(?:michigan|umich|u mich|u of m)\b/;
const surveyInflation=/\b(?:inflation|infaltion|inflaiton|inflaton)\b/;
const surveyHorizon={
  exp_mich_1:/\b(?:next year|short[- ]term|(?:1|one)[ -]?(?:years?|yrs?|y)|(?:12|twelve)[ -]?months?)\b/,
  exp_mich_5_10:/\b(?:long[- ](?:term|run)|(?:5|five)(?:\s*(?:-|to|and)\s*(?:10|ten))?[ -]?(?:years?|yrs?|y))\b/,
};
function michiganExpectations(name) {
  const key=normalized(name).replace(/\b(?:expecations|expectaions)\b/g,"expectations");
  if (/^(?:(?:university of )?michigan|umich|u mich|u of m) expectations$/.test(key))
    return {action:"catalogSeriesChoice",candidates:["consumer_expectations",...Object.keys(surveyHorizon)],
      reason:"Do you mean Michigan’s consumer expectations index or its inflation expectations?"};
  if (!surveySource.test(key) || !surveyInflation.test(key) ||
      /^(?:please )?(?:add|overlay|remove|put|move)\b/.test(key) ||
      /\b(?:vs|versus|against|compar\w*|spread|gap|minus|plus|cpi|pce|state|breakeven|from (?:\d{4}|[a-z]{3,9} \d{4})|since \d{4}|between \d{4}|in \d{4}|last \d+|past \d+|as (?:a |an )?(?:bar|line)s?)\b/.test(key) ||
      /\band (?!10\b|ten\b)/.test(key)) return null;
  const horizons=Object.keys(surveyHorizon).filter(id=>surveyHorizon[id].test(key));
  if (horizons.length===1) return {action:"range",series:"["+horizons[0]+"]"};
  if (/\b(?:expect\w*|say\w*|survey|outlook|forecast|think|anticipat\w*)\b/.test(key) || /^(?:michigan|umich) inflation$/.test(key))
    return {action:"catalogSeriesChoice",candidates:Object.keys(surveyHorizon),
      reason:"Which Michigan inflation expectations horizon would you like to see?"};
  return null;
}

const {wealthOperand}=require("./wealth-names.cjs");
const existingHomeSales = /^(?:(?:redfin(?:s)?|u\.?s\.?|united states|national|monthly|latest|historical|the) )*(?:(?:ex(?:isting|isiting|isitng|itsing|sting)|exst(?:ing)?|exg) (?:homes?|houses?|housing|housng|homs?) (?:sale[sz]?|saels|salse|sls|sold|resales)|(?:homes?|houses?|housing|residential property) re[- ]?sales|(?:sales|resales) of (?:existing|previously owned|pre[- ]owned) (?:homes|houses)|(?:pre[- ]owned|previously owned|second[- ]hand) (?:home|house) sales|(?:existing|exst) (?:residential|property) sales)(?: (?:nationally|nationwide|in (?:the )?(?:u\.?s\.?|united states)|from redfin|redfin|data|figures|numbers|count|volume|trend))*$/;
const housingStarts = /^(?:(?:total|new|u\.?s\.?) )*(?:(?:houses?|homes?|housing|housng)(?: construction)?|residential construction) (?:starts|strats|satrts)$/;
const fixedMortgageRate = /^(?:(?:average|u\.?s\.?) )*(15|30|fifteen|thirty)[ -]?(?:years?|yrs?\.?|y)(?: fixed(?:[- ]rate)?)? (?:mortgages?|mortages?|mortgaes?|mtg|home loans?)(?: rates?)?$/;
function housingOperand(name) {
  if (!/\b(?:home|homes|house|houses|housing|housng|hom|homs|residential|property|mortgages?|mortages?|mortgaes?|mtg)\b/.test(name)) return null;
  if (existingHomeSales.test(name)) return "redfin_existing_home_sales";
  if (housingStarts.test(name)) return "housing_starts";
  const mortgage = fixedMortgageRate.exec(name);
  return mortgage ? (/^(15|fifteen)$/.test(mortgage[1]) ? "mortgage_rate_15y" : "mortgage_rate_30y") : null;
}

function lookup(text) {
  let name=text.trim().replace(/[?!.]+$/,"").replace(verb,"").replace(/^the /i,"");
  const wealth=wealthOperand(name);
  if(wealth?.measure)return {action:"range",series:"[dfa_"+wealth.group+"_"+wealth.measure+"]"};
  name=name.replace(/^how many (\d{1,2}[- ]year[- ]olds?) (?:are|were) (?:unemployed|out of work)$/i,"number unemployed $1");
  name=name.replace(/^(number (?:of )?unemployed|jobless rate|unemployment (?:level|rate)) (\d{1,2})\s*[-–]\s*(\d{1,2}) (?:yrs?|years?)\.?$/i,"$1 ages $2-$3");
  const survey=michiganExpectations(name);
  if (survey) return survey;
  let provider,frequency;
  for (let i=0;i<7;i++) {
    name=name.replace(/^the /i,"");
    const ageName=name.replace(/\b(?:amogn|amnog)\b/gi,"among").replace(/\b(?:unemplomyent|unemployemnt)\b/gi,"unemployment")
      .replace(/\b(?:uenmployed|unemlpoyed)\b/gi,"unemployed").replace(/\b(?:yera|yaer)\b/gi,"year").replace(/\b(?:odls|olsd)\b/gi,"olds");
    const singleAge=ageName.match(/^(unemployed|unemployment(?: rate| level)?|jobless rate|number unemployed)(?: (?:of|for|among))? (?:people (?:aged? )?)?(\d{1,2})[- ]year[- ]olds?$/i);
    if (singleAge) {
      const age=+singleAge[2], metric=singleAge[1].toLowerCase();
      const candidates=ageBands.filter(b=>b.lo<=age && age<=b.hi && (!/rate/.test(metric) || !b.count) &&
        (!/level|number/.test(metric) || b.count)).sort((a,b)=>(a.hi-a.lo)-(b.hi-b.lo)).map(b=>b.id);
      return {action:"catalogSeriesChoice",candidates,reason:"The catalog has age bands, rather than a series for age "+age+" alone. Choose a published measure and age band."};
    }
    let confirm=false;
    const key=normalized(name);
    const housingId=housingOperand(key);
    let ids=index.get(key) || (housingId ? [housingId] : []);
    if(!ids.length){
      ids=tentative.get(normalized(name)) || tentative.get(informalKey(name)) || [];
      confirm=ids.length>0;
    }
    if(!ids.length && codeRepairs.has(key)){
      ids=[...codeRepairs.get(key)];confirm=true;
    }
    if(!ids.length && name.length<=225 && !before.test(name) && (!after.test(name) || / (measure|indicator|index)$/i.test(name))){
      ids=repairedNames(name);
      if(!ids.length){ids=repairedNames(name,true);confirm=ids.length>0;}
    }
    const unfiltered=ids;
    if(provider || frequency) ids=ids.filter(id=>{
      const row=rowById.get(id);
      return (!provider || (row.provider?.toLowerCase()===provider || (["bea","bls"].includes(provider) && row.provider?.toLowerCase().startsWith(provider+" ")))) && (!frequency || row.frequency?.toLowerCase()===frequency);
    });
    if (!ids.length && unfiltered.length) return {action:"catalogSeriesChoice", candidates:unfiltered,
      reason:"The catalog lists a different source or frequency for this measure. Did you mean one of these series?"};
    if (ids.length) {
      if (ids.length===2 && ids.includes("jtsjol") && ids.includes("jtsjor"))
        return {action:"catalogSeriesChoice",candidates:ids,reason:"Do you mean the number of job openings or the job openings rate?"};
      if (ids.length>1 || confirm) return {action:"catalogSeriesChoice",candidates:ids,reason:ids.length>1 ?
        "This wording can describe several series. Which measure do you want?" : "Did you mean this published measure?"};
      return stockIds.has(ids[0]) ? {action:"stockIndex",indexes:[ids[0]]} : {action:"range",series:"["+ids[0]+"]"};
    }
    const agency=name.match(/^(.+?) (?:measure of|observations for|series for) /i);
    const tail=[...name.matchAll(/ (?=(?:as reported by|from) (.+)$)/gi)].reverse().find(m=>sourceName(m[1]));
    if(tail)tail[0]=name.slice(tail.index);
    const match=[agency,tail].find(m=>m && sourceName(m[1]));
    if(match){
      const source=sourceName(match[1]);
      if(provider && provider!==source)return null;
      provider=source;name=name.replace(match[0],"");continue;
    }
    const cadence=name.match(/^(monthly|quarterly|daily|annual|weekly|beige book) readings for /i)||name.match(/ \((monthly|quarterly|daily|annual|weekly|beige book) observations\)$/i);
    if(cadence){
      const freq=cadence[1].toLowerCase();
      if(frequency && frequency!==freq)return null;
      frequency=freq;name=name.replace(cadence[0],"");continue;
    }
    const prefixRemoved=name.replace(/^history of the series /i,"").replace(before,"");
    if (prefixRemoved===name && / time series$/i.test(name)) {
      const keptTime=name.replace(/ series$/i,"");
      if (index.has(normalized(keptTime))) {name=keptTime;continue;}
    }
    const stripped=prefixRemoved!==name ? prefixRemoved : name.replace(after,"");
    if (stripped===name) break;
    name=stripped;
  }
  return null;
}
module.exports={lookup,housingOperand,michiganSurveyNames,michiganExpectations};
