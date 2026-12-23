"use strict";

const series=require("./briefing-series.json");
const aliases=new Map(Object.entries(series).flatMap(([id,names])=>[...names,"["+id+"]"].map(name=>[name,id])));
// Use the catalog's qualified ISMI names for pairs and multi-series lists.
for (const {id,labels} of require("./catalog.json")) {
  if (!/^ismi(?:_|$)/.test(id)) continue;
  for (const name of [...labels,"["+id+"]"]) aliases.set(name.toLowerCase(),id);
}
const staffNames = require("./staff-shorthand.json");
const laborInflation = require("./labor-inflation-shorthand.json");
const {staffSpellings} = require("./staff-spellings.cjs");
const staffAliases = new Map();
for (const [id, names] of [...Object.entries(staffNames), ...Object.entries(laborInflation)]) {
  for (const name of names) {
    const key = name.toLowerCase();
    if (aliases.has(key) && aliases.get(key) !== id) throw new Error("Conflicting alias " + name);
    aliases.set(key, id);
    staffAliases.set(key, id);
  }
}
for (const [alias, id] of staffSpellings(laborInflation, aliases)) {
  if (id) {
    aliases.set(alias, id);
    staffAliases.set(alias, id);
  }
}
const unsure = new Map([
  ["jolts layoffs measure", {candidates:["jtsldl","jtsldr"], reason:"Would you like the number of layoffs and discharges or the layoff rate?"}],
  ["long term jobless measure", {candidates:["uemp27ov","longterm_share"], reason:"Would you like the number unemployed for 27 weeks or longer or their share of the unemployed?"}]
]);
const annual=new Set(["cpi","headline","core","market_core","trimmed","ecicom","ces0500000003","hcompbs"]);
const panels=[
  [/^(?:headline (?:consumer |price )?inflation|headline cpi (?:and|vs) pce)(?: panel| exhibit| chart)?$/,["cpi","headline"],"2019-04","2005-01"],
  [/^(?:measures of core pce price inflation|core (?:pce )?inflation|core pce)(?: panel| exhibit| chart| trio)$/,["core","market_core","trimmed"],"2019-04","2005-01"],
  [/^(?:jolts(?: rates)?(?: panel| exhibit| chart| trio)|hires,? quits,? and (?:job )?openings)$/,["jtshir","jtsqur","jtsjor"],"2019-03","2005-01"],
  [/^(?:labor cost growth|labor costs|labor compensation)(?: panel| exhibit| chart| trio)?$/,["ecicom","ces0500000003","hcompbs"],"2016-08","2002-01"],
];
const meetings={"2019-04":"june 2019","2019-03":"june 2019","2016-08":"september 2016"};
const preamble=/^(?:(?:please|pls|plz|then|next|for (?:the )?(?:(?:staff |fomc )?briefing(?: slide)?|domestic outlook|(?:fomc )?chart ?book|policy discussion|historical (?:comparison|panel)|premeeting memo|staff presentation|context|comparison)|on that same exhibit|to complete the panel|while you're at it|as a cross-check)[ ,]+)+/i;
const quickLead=/^(?:(?:please |pls )?(?:plot|show me|show|chart|graph|draw|compare|display|pull up|pull|bring up|give me|sketch|overlay|line chart|time plot|chart up|quick plot|quick chart|quick compare|graph me|plot me|quick look|line plot|panel|exhibit|lines|history))(?::\s*|\s+)/i;
const quickTail=/ (?:on one chart|on one plot|on one panel|on one graph|together|side by side|as lines|as a chart|as a graph|as a time series|for comparison|in one chart|in one panel|in one plot|same chart|same panel|please|pls)$/i;
const join=/\s+(?:vs\.?|v\.?|versus|and|against|alongside|with|compared (?:to|with)|next to|side by side with|along with|plus|beside|to|&)\s+|\s*,\s*(?:and\s+)?/gi;
function operands(text,remaining=5){
  const id=aliases.get(text.replace(/^the /,""));
  if(id)return [id];
  if(remaining<=1)return null;
  for(const match of text.matchAll(join)){
    const head=aliases.get(text.slice(0,match.index).replace(/^the /,""));
    if(!head)continue;
    const tail=operands(text.slice(match.index+match[0].length),remaining-1);
    if(tail)return [head,...tail];
  }
  return null;
}
// In "ISMI headline vs core CPI" the basket is shared. Keep independently
// named measures such as "core CPI vs core CPI ISMI" separate.
function sharedIsmi(list) {
  const subject=list.replace(/\binflation shock momentum index\b/g,"ismi");
  const prefix=/^ismi(?: for)? /, suffix=/ ismi$/;
  if (!prefix.test(subject) && !suffix.test(subject)) return null;
  const parts=subject.replace(prefix,"").replace(suffix,"").split(join);
  if (parts.length<2 || parts.length>4) return null;
  const short=parts.findIndex(part=>/^(?:headline|core)$/.test(part));
  if (parts.length===2 && short!==-1) {
    const basket=parts[1-short].match(/^(?:headline|core) (cpi|pce)$/);
    if (!basket) return null;
    parts[short]+=" "+basket[1];
  } else if (!subject.startsWith("ismi for ") && !(prefix.test(subject) && parts.length>=3 && subject.includes(","))
      && !parts.every(part=>/^(?:cpi|pce)$/.test(part))) return null;
  const ids=parts.map(part=>aliases.get("ismi "+part));
  return ids.every(Boolean) && new Set(ids).size===ids.length ? ids : null;
}
const addPatterns=[
 /^(?:add (?:a line for |the series for )?|overlay (?:the corresponding history of )?|include (?:the series for )?|pair it with |compare it with |could you also show |i also want the path of |bring in |put both on one chart by adding )(.+?)(?: as the second line| to the exhibit| for comparison| as the comparison| as well| too)?$/,
 /^(?:put (?:the history of )?|show |plot |use |can we see |make )(.+?) (?:on the same chart|alongside it|on that panel too|beside it|for the other line|on the same time axis|against the same dates|on there too|the comparison series)$/,
];
const startPatterns=[
 /^(?:plot|show|chart|graph|pull up|start with|display the history of|lead with|draw the historical path of|let me see the path of|make a line chart of|bring up a chart of|i need the historical series for|could you show me|can we start from|let's look at|use a line for|give me a time plot of|open with the series for) (.+)$/,
 /^(?:give me|put|use|take) (.+?) (?:as a time series|in the first panel|for the first line|on the chart|as the reference series)$/,
 /^show how (.+) has evolved$/,
];
function chart(ids,period){
  const rates=Object.fromEntries(ids.filter(id=>annual.has(id)).map(id=>[id,"year"]));
  return {action:"briefingChart",broadTopics:ids,type:"line",...(Object.keys(rates).length?{seriesRates:rates}:{}),...(period?{period}:{})};
}
const comparisonPhrases=[
  /^(?:how does|how did) (.+?) (?:compare with|move compared with) (.+)$/,
  /^how closely did (.+?) track (.+)$/,
  /^(?:did|were) (.+?) and (.+?) (?:tell the same story|moving together)$/,
  /^what do (.+?) and (.+?) look like side by side$/,
  /^show me how (.+?) evolved relative to (.+)$/,
  /^(?:put|plot) (.+?) (?:on the same time-series chart as|with) (.+?)(?: for comparison)?$/,
];
const comparisonIntro=/^(?:can i see|give me the histories of|draw the two lines for|i (?:need a time series of|want the historical comparison of)|put together a panel comparing|line chart of|plot the paths of|compare the historical readings for|let me see|include both|show the relationship over time between|chart the evolution of|put the historical path of|give me a two-line exhibit for) /;
function archiveReason(body) {
  if (/\btealbook\b/.test(body) && /\b(?:forecast|projection|baseline|vintage)s?\b/.test(body) ||
      /staff (?:estimate|trend)/.test(body) && /(?:as it stood|vintage)/.test(body)) return "vintage";
  if (/pooled estimate|pooled .*payroll/.test(body) && /adp|payroll/.test(body) && /frb|staff|confidence/.test(body)) return "payroll";
  if (/eurodollar/.test(body) && /five.minute|intraday|5.minute/.test(body)) return "intraday";
}
const indicatorMeasures="(?:indicators|measures|indexes|indices|gauges|proxies|metrics|readings|trends)";
const indicatorGroups=[
  ["(?:(?:supply|suply)(?:[- ]chain)? (?:pressures?|stress|strain|bottlenecks?|constraints?|disruptions?)|shipping pressure)",["gscpi","bbscdi","shortage"]],
  ["(?:(?:labor(?: market)?|labour(?: market)?|job market) (?:tightness|tighness|slack)|tight jobs? market)",["vacancy_unemployment","unrate","jtsqur"]],
  ["(?:(?:inflation(?:ary)?|inflaton|price|pricing) pressures?|inflation heat)",["headline","core","trimmed"]],
  ["(?:econ(?:omic)? growth|real (?:economic )?activity|growth|real economy|macro activity|economic momentum|real[- ]side activity)",["real_gdp","industrial_production","payems_change"],/^(?:econ(?:omic)? growth|growth|real economy)$/],
  ["(?:consumer|household) (?:demand|demnd|spending)",["real_pce","real_retail","consumer_sentiment"],/./],
  ["(?:(?:housing|houisng)(?: market)? (?:activity|momentum|pulse)|housing|building activity|homebuilding activity)",["housing_starts","housing_permits","mortgage_rate_30y"],/^housing$/],
  ["(?:(?:wage|pay|salary) (?:pressures?|pressurs|heat|growth))",["eciwag","ces0500000003","hcompbs"],/^(?:wage|pay) growth$/],
  ["(?:(?:financial|finanical|fin|credit) (?:conditions?|tightness))",["nfci","excess_bond_premium","treasury_10y_2y"]],
].map(([topic,ids,needsMeasure])=>({
  bare:new RegExp("^(?:"+topic+")$"),
  specified:new RegExp("^(?:"+indicatorMeasures+" (?:of|for(?: tracking)?) "+topic+"|"+topic+" "+indicatorMeasures+")$"),
  ids,needsMeasure
}));
function parse(text){
  let body=text.toLowerCase().trim().replace(/[â€™]/g,"'").replace(/[.!?]+$/,"").replace(/\s+/g," ");
  body=body.replace(preamble,"");
  const reason=archiveReason(body);
  if(reason)return {action:"archiveRequired",reason};
  let period;const dates=/ from (\d{4}-\d\d) to (\d{4}-\d\d)$/.exec(body);
  if(dates&&dates[1]<=dates[2]){period=dates.slice(1);body=body.slice(0,dates.index);}
  const subject=body.replace(/^(?:can|could|would) (?:you|u) /,"")
    .replace(/^(?:(?:can i|lemme) see|show us|graph me) /,"").replace(quickLead,"")
    .replace(/^(?:some|a few|several|key|common|the main|a couple of|major) /,"");
  const group=indicatorGroups.find(({bare,specified,needsMeasure})=>
    specified.test(subject) || bare.test(subject) && !needsMeasure?.test(subject));
  if (group) return chart(group.ids,period);
  const tagged=/^(?:(?:show|plot|chart|give me) (?:the )?)?(?:(june 2019|september 2016) )?(?:tb|tealbook)(?: a)?[ :]+/.exec(body);
  if(tagged){
    body=body.slice(tagged[0].length);
    for(const [title,ids,end,start] of panels)if(title.test(body)&&(!tagged[1]||tagged[1]===meetings[end]))
      return chart(ids,period || (tagged[1]?[start,end]:undefined));
    if(tagged[1])return null;
  }
  // Only recognize whole catalog operands. Extra clauses about forecasts, frequency,
  // baskets or statistics must continue to their specialized handlers.
  for(const [action,patterns] of [["select",addPatterns],["range",startPatterns]]){
    for(const pattern of patterns){
      const match=pattern.exec(body);if(!match)continue;
      const id=aliases.get(match[1]);if(!id)continue;
      const explicitRate=annual.has(id)&&!["core pce","headline pce","headline cpi"].includes(match[1]);
      return {action,series:"["+id+"]",...(explicitRate?{rate:"year"}:{}),...(period?{period}:{})};
    }
  }
  const choice = unsure.get(body.replace(quickLead,""));
  if (choice) return {action:"catalogSeriesChoice", ...choice};
  const standalone = staffAliases.get(body);
  if (standalone) return {action:"range",series:"["+standalone+"]",...(period?{period}:{})};
  let list=body.replace(comparisonIntro,"").replace(quickLead,"").replace(quickTail,"")
    .replace(/^time series:\s*|^the historical path of /,"").replace(/(?:, same chart| in one panel| over time| for comparison)$/,"");
  if(list.startsWith("put ") || list.startsWith("pull up "))list=list.replace(/^(?:put|pull up) /,"");
  const movement=/^which (?:has |had )?(?:moved|changed) more,? (.+) or (.+)$/.exec(body);
  if (movement && aliases.has(movement[1]) && aliases.has(movement[2])) {
    const a=aliases.get(movement[1]),b=aliases.get(movement[2]);
    if(a!==b)return {action:"compare",series:"["+a+"]",other:"["+b+"]",compareMovement:true,...(period?{period}:{})};
  }
  const subjects=body.match(/^what do (.+) look like side by side$|^how different were (.+) over this period$|^did (.+) tell the same story$|^were (.+) moving together$/);
  if(subjects)list=subjects.slice(1).find(Boolean);
  const ismi=/\b(?:ismi|inflation shock momentum index)\b/.test(list);
  const addition=ismi && /^(?:add|include) /.test(list);
  if (addition) list=list.replace(/^(?:add|include) /,"");
  const since=ismi && !period && list.match(/ since (\d{4}(?:-\d\d)?)$/);
  if (since) { period=[since[1],null]; list=list.slice(0,since.index); }
  let ids=(ismi && sharedIsmi(list)) || operands(list.replace(/,$/,""));
  if(!ids)for(const phrase of comparisonPhrases){
    const m=phrase.exec(body);
    if(m && aliases.has(m[1]) && aliases.has(m[2])){ids=[aliases.get(m[1]),aliases.get(m[2])];break;}
  }
  if(!ids||ids.length<2||new Set(ids).size!==ids.length)return null;
  if(addition)return {action:"select",series:ids.map(id=>"["+id+"]").join(" and "),broadTopics:ids,...(period?{period}:{})};
  if(ids.length===2 && !tagged)return {action:"compare",series:"["+ids[0]+"]",other:"["+ids[1]+"]",...(period?{period}:{})};
  return chart(ids,period);
}
module.exports={parse,preamble};

