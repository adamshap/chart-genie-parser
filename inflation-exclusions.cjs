"use strict";
const briefing=require("./briefing-requests.cjs");

const grammar = require("./chart-commands.cjs");
const catalog = require("./catalog.json");
const everyday = require("./exclusion-category-names.cjs");

const aliases = [
  [6, "seta01", "new car|new cars|new auto|new autos|brand new car|brand new cars|new automobile|new automobiles|brand new automobile|brand new automobiles|new passenger car|new passenger cars"],
  [5, "seta01", "new vehicle|new vehicles|new motor vehicle|new motor vehicles|new cars and trucks"],
  [13, "seta02", "used car|used cars|second hand car|second hand cars|used auto|used autos"],
  [12, "seta02", "used vehicle|used vehicles|second hand vehicles|used cars and trucks"],
  [115, "setb01", "gasoline|gasoline at the pump|petrol|pump gas|motor fuel|gas for cars"],
  [170, "sehf01", "electricity|electric bill|electric bills|power bill|power bills|electric power"],
  [171, "sehf02", "piped gas|utility gas|natural gas bills|gas utility|gas bill|gas bills"],
  [169, "sehf", "energy services|electricity and gas|home energy services"],
  [73, "sa0l1", "food|all food"],
  [370, "sa0l1e", "food and energy|energy and food|food energy|food plus energy"],
  [null, "sa0l12", "food and shelter"],
  [null, "sa0l12e", "food, shelter, and energy"],
  [null, "sa0l12e4", "food, shelter, energy, and used cars and trucks"],
  [371, "sa0le", "energy|all energy"],
  [153, "sa0l2", "shelter|housing shelter|shelter costs"],
  [154, "seha", "rent|apartment rent|tenant rent|rent paid by tenants|rent of primary residence"],
  [172, "sa0l5", "medical care|health care|healthcare|medical costs"],
  [175, "semc02", "dental care|dentist bills|dentist visits|dental services"],
  [183, "semd01", "hospitals|hospital care|hospital bills|hospital services"],
  [80, "sefc", "beef|beef and veal|meat from cattle"],
  [83, "seff", "poultry|poultry meat"],
  [86, "sefj01", "milk|fresh milk|milk at the store"],
  [88, "sefh", "egg|eggs|chicken eggs|carton of eggs|eggs at the store"],
  [97, "sefp01", "coffee|coffee at the store|coffee bought at the store"],
  [102, "sefw01", "beer|beer at home|beer bought at the store"],
  [141, "sega", "tobacco|tobacco products|smoking products"],
  [104, "saa", "clothes|clothing and shoes"],
  [112, "seae", "shoe|shoes|footwear"],
  [25, "sehj", "furniture|home furniture|household furniture"],
  [207, "setg01", "airline fares|airplane fares|plane fares|airfare|airfares|plane ticket|plane tickets|airline ticket|airline tickets|flight ticket|flight tickets|air travel|air transportation"],
  [289, "seee03", "internet|internet access|home internet|internet bills|internet service"],
  [309, "segc01", "haircuts|hair cuts|barber visits|hairdressers"],
  [316, "seeb03", "childcare|child care|daycare|day care|child care fees"],
  [235, "sefv", "restaurant meals|eating out|food away from home|restaurants"],
  [21, "setc01", "tire|tires|tyres|car tyres|car tires|vehicle tires"],
];

const names = {pceBasket:new Map(), cpiBasket:new Map()};
const key = text => text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
  .replace(/['’]/g,"").replace(/&/g," and ").replace(/[^a-z0-9]+/g," ").trim()
  .replace(/^(?:the )?(?:prices? (?:of|for)|costs? (?:of|for|associated with)|spending on|what (?:households|people|consumers) (?:spend on|pay for)|(?:what|how much) it costs to (?:buy|rent)) +/,"")
  .replace(/^(?:the|a|an|any) /,"")
  .replace(/ (?:inflation|price index|prices|price|costs|cost|spending)$/,"");

for (const [line,item,terms] of aliases) {
  for (const term of terms.split("|").filter(Boolean)) {
    if(line) names.pceBasket.set(key(term),line);
    if(item) names.cpiBasket.set(key(term),"cpi_detail_"+item);
  }
}
for(const [terms,line] of [["groceries|grocery prices|food at home",73],
    ["prescription medicine|prescription drugs|prescriptions",123],
    ["car insurance|auto insurance|vehicle insurance",279]]) {
  for (const term of terms.split("|")) names.pceBasket.set(key(term),line);
}
for(const [terms,item] of [["groceries|grocery prices|food at home","saf11"],
    ["car insurance|auto insurance|vehicle insurance","sete"],
    ["new cars only|new car only|passenger cars only|new passenger cars only","ss45011"]]) {
  for (const term of terms.split("|")) names.cpiBasket.set(key(term),"cpi_detail_"+item);
}
for(const [line,terms] of Object.entries(everyday.pce))
  for(const term of terms.split("|")) names.pceBasket.set(key(term),Number(line));
for(const [item,terms] of Object.entries(everyday.cpi))
  for(const term of terms.split("|")) names.cpiBasket.set(key(term),"cpi_detail_"+item);

const commonTerms = [
  [/\bapparel\b/g,"clothing"], [/\bcommodities\b/g,"goods"], [/\bnonalcoholic beverages\b/g,"nonalcoholic drinks"],
  [/\bbeverages\b/g,"drinks"], [/\bfootwear\b/g,"shoes"], [/\bgarments\b/g,"clothes"],
  [/\bautos\b/g,"cars"], [/\bmotor vehicles?\b/g,"vehicles"],
  [/\bdomestic\b/g,"US made"], [/\bforeign\b/g,"imported"], [/\bfurnishings\b/g,"furniture"],
  [/\bhousehold\b/g,"home"], [/\bpharmaceutical products\b/g,"medicines"], [/\bnonprescription\b/g,"over the counter"],
  [/\buncooked\b/g,"raw"], [/\bvegetables\b/g,"veggies"],
  [/\bnonfarm\b/g,"non farm"], [/\bexpenditures\b/g,"spending"], [/\boff-premises\b/g,"take home"],
  [/\bproprietary\b/g,"for profit"], [/\bmaintenance\b/g,"upkeep"], [/\bperipherals?\b/g,"accessories"],
  [/\bmunicipal\b/g,"city"], [/\bintracity\b/g,"within a city"], [/\bintercity\b/g,"between cities"],
  [/\badmissions?\b/g,"tickets"], [/\btuition and fees\b/g,"tuition costs"], [/\bday care\b/g,"daycare"],
  [/\bproviders\b/g,"services"], [/\blodging\b/g,"places to stay"], [/\bindoor plants\b/g,"houseplants"],
  [/\bnot elsewhere classified\b/g,"other"], [/\bexcluding\b/g,"without"],
];

function categoryPhrases(label) {
  const stated=label.replace(/ \([^)]*\d[^)]*\)$/, "");
  const plain=commonTerms.reduce((text,[pattern,value])=>text.replace(pattern,value),stated.toLowerCase());
  return [...new Set([label,stated,plain,"what households pay for "+plain,"spending on "+plain])];
}

function addCandidate(index,name,id) {
  const k=key(name);
  if (!index.has(k)) index.set(k,new Set());
  index.get(k).add(id);
}
function singularKey(name) {
  return name.replace(/\b([a-z]{3,})ies\b/g,"$1y")
    .replace(/\b([a-z]{2,}(?:sh|ch|x|z))es\b/g,"$1")
    .replace(/\b([a-z]{3,}[^sui])s\b/g,"$1");
}
const published={pceBasket:new Map(),cpiBasket:new Map()};
const conversational={pceBasket:new Map(),cpiBasket:new Map()};
const singular={pceBasket:new Map(),cpiBasket:new Map()};
const priceIds=new Set(catalog.filter(row=>row.id.startsWith("pce_detail_price_")).map(row=>row.id));
for(const row of catalog) {
  const line=/^pce_detail_(?:price|nominal)_(\d+)$/.exec(row.id);
  if(line && row.id.startsWith("pce_detail_nominal_") && priceIds.has("pce_detail_price_"+line[1])) continue;
  if(!line && !row.id.startsWith("cpi_detail_")) continue;
  const action=line ? "pceBasket" : "cpiBasket", id=line ? Number(line[1]) : row.id;
  const label=row.labels.find(label=>/ \((?:PCE|CPI) price index\)$/.test(label))
    ?.replace(/ \((?:PCE|CPI) price index\)$/,"") || line && row.labels[0].replace(/ spending \(nominal PCE\)$/,"");
  if(!label) continue;
  addCandidate(published[action],label,id);
  addCandidate(published[action],line ? "BEA line "+id : row.id,id);
  if(row.code) addCandidate(published[action],row.code,id);
  for(const phrase of categoryPhrases(label)) {
    addCandidate(conversational[action],phrase,id);
    addCandidate(singular[action],singularKey(key(phrase)),id);
  }
}
const broadChoices={
  pceBasket:{"laundry":[30,312],"gas":[115,171],"insurance":[270,272,275,279],"cars":[5,12]},
  cpiBasket:{"laundry":["cpi_detail_sehk01","cpi_detail_segd03"],"gas":["cpi_detail_setb01","cpi_detail_sehf02"],
    "insurance":["cpi_detail_sete","cpi_detail_sehd","cpi_detail_seme"],"cars":["cpi_detail_seta01","cpi_detail_seta02"]},
};

const typoCache={pceBasket:new Map(),cpiBasket:new Map()};
function oneEdit(a,b) {
  if(Math.abs(a.length-b.length)>1) return false;
  if(a.length>b.length) return oneEdit(b,a);
  let i=0;
  while(i<a.length && a[i]===b[i]) i++;
  if(a.length<b.length) return a.slice(i)===b.slice(i+1);
  return i<a.length && (a.slice(i+1)===b.slice(i+1) ||
    a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}
function matchCategory(text, action, allowTypos=true) {
  const name=key(text);
  const options=Object.hasOwn(broadChoices[action],name) && broadChoices[action][name];
  if(options) return options;
  const exact=names[action].get(name);
  if(exact!==undefined) return [exact];
  const indexed=published[action].get(name) || conversational[action].get(name) || singular[action].get(singularKey(name));
  if(indexed) return [...indexed];
  if(!allowTypos || name.length<2 || name.length>160 || /\bonly\b/.test(name) ||
      /^(?:cpi|pce|ppi|gdp|core cpi|core pce)$/.test(name)) return [];
  const cache=typoCache[action];
  if(cache.has(name)) return cache.get(name);
  const matches=new Set();
  for(const [alias,id] of names[action]) {
    if(oneEdit(name,alias)) matches.add(id);
    if(matches.size>4) break;
  }
  for(const [label,ids] of published[action]) {
    if(matches.size>4) break;
    if(oneEdit(name,label)) for(const id of ids) matches.add(id);
  }
  const ids=matches.size<=4 ? [...matches] : [];
  if(cache.size>=2048) cache.delete(cache.keys().next().value);
  cache.set(name,ids);
  return ids;
}

function resolved(command,ids) {
  if(ids.length===1) {
    const categoryId=ids[0];
    const broaderCategory=[30,"cpi_detail_sehk01"].includes(categoryId) &&
      /\b(?:washing|washers?|laundry|dishwashers?|fridges?|refrigerators?|freezers?|dryers?)\b/.test(key(command.exclude));
    return {...command,categoryId,...(broaderCategory ? {broaderCategory} : {})};
  }
  return ids.length ? {...command,categoryChoices:ids} : command;
}

const indexName="(?:pce|cpi|personal consumption expenditures|consumer price index)";
const basis="(?:(?:headline|core|total|overall|market[- ]based) +){0,2}"+indexName+"(?:[- ]u)?(?: (?:price index|inflation))?";
const omit="less|minus|excluding|excludes?|excl\\.?|without counting|without including|without|w\\s*[/\\\\]\\s*o|w out|wout|ex\\.?|omitting|omits?|leaving out|leave out|except(?: for|ing)?|net of|subtracting|subtract|after removing|removing|remove|dropping|drop|taking out|take out|stripping out|strip out|skipping|skip|ignoring|ignore|disregarding|disregard|deducting|deduct|filtering out|filter out|adjusted to exclude";
const inline=new RegExp("\\b("+indexName+")\\b.{0,38}?\\b(?:and +)?("+omit+")(?: +|-(?=[a-z]))(.+)$","id");
const removeFirst=new RegExp("^(?:please +|can (?:you|u) +|could you +|would you +)?(?:(?:show(?: me)?|plot|graph|chart|calculate|give me) +)?(?:exclude|omit|remove|drop|take(?: out)?|leave(?: out)?|strip(?: out)?|skip|subtract|deduct|filter(?: out)?|back out) +(.+?) +(?:out of|off of|off|from) +((?:(?:monthly|m/m|y/y) +)?"+basis+")(.*)$","i");
const withRemoved=new RegExp("^(.*?)\\b("+basis+") +with +(.+?) +(?:removed|excluded|omitted|left out|taken out|stripped out|dropped|subtracted|filtered out)(.*)$","i");
const dateTail=/ (?=(?:from|since|between|in|through|until|after|before) (?:\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* )|(?:over|for) (?:the )?(?:last|past) \d)/i;

function interpretExclusion(text) {
  const command=parseExclusion(text);
  if (command?.action!=="cpiBasket" || command.basis!=="core") return command;
  // The CPI renderer builds from all items. Preserve core's food and energy
  // exclusions when it removes the user's additional categories.
  const groups=command.categoryGroups || [{text:command.exclude,
    ids:command.categoryId ? [command.categoryId] : command.categoryChoices}];
  return {...command,categoryGroups:[{text:"food and energy",ids:["cpi_detail_sa0l1e"]},...groups]};
}

function parseExclusion(text) {
  // A request can describe the existing chart before or after the new basket.
  // Keep that framing out of both the category lookup and the basket operation.
  const clean=text.trim().replace(/\s+/g," ").replace(/[?.!]+$/,"")
    .replace(/^(?:please )?keep (?:that|it|(?:the |my )?(?:first|original|current) (?:line|series|chart)) (?:and |but )?(add|overlay) /i,"$1 ")
    .replace(/^(?:please )?replace (?:the |my |this )?(?:chart|line|series) with /i,"show ")
    .replace(/^instead[,]? (show|plot|chart|graph) /i,"$1 ")
    .replace(/^((?:add|overlay) .+?) (?:as (?:a |the )?(?:second|another|new|additional) (?:line|series)|alongside (?:the |my )?(?:first|original|current) (?:line|series))$/i,"$1")
    .replace(/^((?:plot|show|graph|chart) .+) instead$/i,"$1");
  const front=removeFirst.exec(clean);
  const withOut=front ? null : withRemoved.exec(clean);
  const infix=front || withOut ? null : inline.exec(clean);
  if(!front && !withOut && !infix) return null;
  const prefix=front ? "show "+front[2] : withOut ? withOut[1]+withOut[2]
    : clean.slice(0,infix.indices[2][0]).trimEnd().replace(/ +and$/i,"");
  const raw=front ? front[1] : withOut ? withOut[3] : infix[3];
  const split=raw.search(dateTail);
  const category=(split<0 ? raw : raw.slice(0,split)).replace(/ +(?:please|thanks)$/i,"");
  const tail=front ? front[3] : withOut ? withOut[4] : split<0 ? "" : raw.slice(split);
  const action=/\b(?:cpi|consumer price index)\b/i.test(prefix) ? "cpiBasket" : "pceBasket";
  const ids=matchCategory(category,action);
  const partials=!ids.length ? category.split(/\s*,\s*(?:and )?| +(?:and|plus) +|\s*&\s*/i) : [];
  const groups=partials.length>1 && partials.map(text=>({text,ids:matchCategory(text,action,false)}));
  const multiple=groups && groups.every(group=>group.ids.length);
  const narrow=action==="pceBasket" && /^(?:washing machines?|laundry equipment|(?:clothes )?washers?(?: and dryers?)?) only$/.test(key(category));
  const op=infix && /^(?:less|minus)$/i.test(infix[2]) ? infix[2] : "excluding";
  const command=grammar.parse(prefix+" "+op+" "+(ids.length || multiple || narrow ? "basket component" : category)+tail);
  if(command?.action!==action) return null;
  if(narrow) return {...command,exclude:category,categoryUnavailable:"laundry equipment"};
  if(multiple) {
    const broaderCategories=groups.flatMap(group=>group.ids.length===1 &&
      resolved({exclude:group.text},group.ids).broaderCategory ? group.ids : []);
    return {...command,exclude:category,categoryGroups:groups,...(broaderCategories.length ? {broaderCategories} : {})};
  }
  if(ids.length) return resolved({...command,exclude:category},ids);
  return resolved(command,matchCategory(command.exclude,action));
}

function exclusionFollowUp(text) {
  const match=/^(?:(?:and|then) )?(?:(?:can|could|would) (?:you|u) )?(?:please )?(?:also (?:take out|leave out|exclude|remove|omit|drop|strip out|skip) (.+?)|(?:take out|leave out|exclude|remove|omit|drop|strip out|skip) (.+?) (?:too|as well|also)|(?:take|leave) (.+?) out (?:too|as well|also))(?:,? please)?[?.!]*$/i.exec(text.trim().replace(/\s+/g," "));
  if(!match) return null;
  const category=match[1] || match[2] || match[3];
  const pce=interpretExclusion("PCE excluding "+category);
  const cpi=interpretExclusion("CPI excluding "+category);
  return {action:"extendInflationExclusion",category,pce,cpi};
}

// Require a fresh index name on the right so words like "and" inside a
// category (e.g. "food and energy") stay with that basket.
const comparisonJoin = new RegExp("\\s+(vs\\.?|v\\.?|v\\.s\\.|versus|verses|verus|vesrus|vrs|up against|against|againts|along ?side|(?:compared|compard) (?:to|with)|relative to|side by side with|as opposed to|and|with|to)\\s+(?="+basis+"\\b)", "i");

function splitBasketComparison(text) {
  const operands=text.split(comparisonJoin);
  if (operands.length!==3) return [text];
  const lead=operands[0].replace(/^(?:(?:can|could|would) (?:you|u) |(?:please|plese|pls) )/i,"");
  if (/^to$/i.test(operands[1]) && !/^compare /i.test(lead)) return [text];
  const first=lead.replace(/^compare /i,"");
  const second="add "+operands[2];
  if (!interpretExclusion(first) || !interpretExclusion(second)) return [text];
  // A published core index can contain an exclusion in its official name.
  if (briefing.parse(text)) return [text];
  return [first,second];
}

module.exports={interpretExclusion,exclusionFollowUp,categoryPhrases,splitBasketComparison};
