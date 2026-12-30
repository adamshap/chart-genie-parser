import {pathComparison} from "./path-comparison.mjs";
import grammar from "./chart-commands.cjs";
import finance from "./financial-interpret.cjs";
import briefing from "./briefing-requests.cjs";
import exclusions from "./inflation-exclusions.cjs";
import keyboard from "./keyboard-neighbors.cjs";
const {nearbyKeys} = keyboard;
import { complete as completeCommand, rows, index } from "./autocomplete.mjs";

// Bundle interpretation and autocomplete for the browser.

function relationMisspellings(word, common) {
  const variants = new Set(common);
  for (let i = 0; i <= word.length; i++) {
    const prefix = word.slice(0, i);
    const suffix = word.slice(i);
    if (suffix) variants.add(prefix + suffix.slice(1));
    if (suffix.length > 1) variants.add(prefix + suffix[1] + suffix[0] + suffix.slice(2));
    for (const letter of "abcdefghijklmnopqrstuvwxyz") {
      variants.add(prefix + letter + suffix);
      if (suffix) variants.add(prefix + letter + suffix.slice(1));
    }
  }
  variants.delete(word);
  return variants;
}
const relativeMisspellings = relationMisspellings("relative", ["relitve", "relitive", "relitave", "relavite", "reletive", "raltive"]);
const versusMisspellings = relationMisspellings("versus", ["vsus", "vrsus", "vers", "verses", "versuz", "versas", "vereses"]);
const freeTextActions = new Set(["chartText","event","shade","labelSeries","scatterLabel","renameShading"]);
const commandWords = ("show plot display visualize graph chart compare against relative series average median annual " +
  "monthly quarterly percentile deviation covariance correlation variance filter overlay superimpose detrend detrended " +
  "trailing centered centred moving smooth rebase normalize normalise trend between through since quarter period change " +
  "remove clear divide multiply subtract logarithmic exponential quadratic linear cubic axis axes inflation regression " +
  "scatter scatterplot residualize residualise residuals cumulative compounded excluding without annotation recession " +
  "participation college educated degree disability veteran housing unemployment employment economic indicators target credit consumer sentiment earnings wage growth " +
  "production industrial payroll payrolls retail treasury weighted exchange market interest openings expectations " +
  "shelter headline core funds federal range lowest highest seasonal annualized nominal real legend").split(" ");
const knownWords = new Set([...commandWords,...rows.flatMap(row=>row.labels.flatMap(label=>label.toLowerCase().match(/[a-z]+/g)||[])),
  "please","could","would","showing","from","then","this","month","year","years","months","values","spread",
  "basis","point","points","shift","flow","flows","watch","short","long","lower","upper","level","rate","rates",
  "bars","lines","color","left","right","while","gold","hold","house","float","sort","mean","means","angle","centre","centres"]);
const commandTypos = new Map();
for (const word of new Set(commandWords.filter(word=>word.length>=4))) {
  for (let index=0;index<word.length;index++) {
    const start=word.slice(0,index), tail=word.slice(index+1), letter=word[index], next=word[index+1];
    const variants=[start+tail,start+letter+letter+tail,...(nearbyKeys.get(letter)||[]).map(key=>start+key+tail)];
    if (next && next!==letter) variants.push(start+next+letter+word.slice(index+2));
    for (const variant of variants) {
      if (knownWords.has(variant)) continue;
      const existing=commandTypos.get(variant);
      commandTypos.set(variant,existing===undefined || existing===word ? word : null);
    }
  }
}
function correctCommandSpelling(text) {
  return text.replace(/\[[^\]\r\n]+\]|"[^"]*"|“[^”]*”|(?<![\w])'[^'\r\n]+'|‘[^’]*’|\b([a-z]{3,})\b/gi,
    (token,word)=>word && commandTypos.get(word.toLowerCase()) || token);
}
function correctRelationSpelling(text) {
  return text.replace(/\[[^\]\r\n]+\]|"[^"]*"|“[^”]*”|(?<![\w])'[^'\r\n]+'|‘[^’]*’|\b([a-z]{4,9})\b/gi,
    (token, word, offset, source) => {
      if (!word) return token;
      const lower = word.toLowerCase();
      if (relativeMisspellings.has(lower) && /^\s+to\b/i.test(source.slice(offset + token.length))) return "relative";
      if (versusMisspellings.has(lower)) return "versus";
      return token;
    });
}
function normalizeRequestPhrasing(text) {
  return text.trim()
    .replace(/^(?:(?:now|then|but|please|pls|plz)[,]? +|(?:can|could|would) (?:you|u) +)+/i, "")
    .replace(/^(?:gimme|let me see|pull up|show me) +/i,"show ")
    .replace(/^(?:throw|add) in +/i,"add ")
    .replace(/\b(?:rel\.? to|deviations? from|gaps? from|(?:vs\.?|versus)(?= their )) (?=(?:(?:their|its|the) )?(?:own )?(?:pre[- ]?(?:pandemic|covid)|\d{4}).*\b(?:avgs?|averages?|means?)\b)/i,"relative to ")
    .replace(/^((?:add|include|overlay) .+\b(?:less|ex|excluding|without)\b.+?) (?:on|to|onto) (?:the same|this|the current) (?:chart|plot|graph)(?: (?:please|pls|plz))?[?.!]*$/i,"$1")
    .replace(/,? (?:please|pls|plz)[.!?]*$/i, "")
    .replace(/^also (?=add\b)/i, "")
    .replace(/^((?:(?:please|pls|plz|(?:can|could|would) (?:you|u)) )*)(plt|grph|cmp|scat|norm|dtrnd|ad)(?= )/i,
      (_,prefix,word)=>prefix+({plt:"plot",grph:"graph",cmp:"compare",scat:"scatter",norm:"normalize",dtrnd:"detrend",ad:"add"})[word.toLowerCase()])
    .replace(/^comp (?=.+ (?:v\.?|vs\.?|versus|against|with) .+)/i, "compare ")
    .replace(/\bv\s+u(?=\s+ratio\b)/gi, "V/U")
    .replace(/^(.+?\S) v\.? (\S.*)$/i,
      (match,left,right)=>/^(?:show|plot|chart|graph|display|scatter|add)$/i.test(left) ? match : left+" versus "+right)
    .replace(/\b(?:nom\.? gdp|gdp nominal)\b/gi,"nominal GDP")
    .replace(/\b(core|headline) pec\b/gi,"$1 PCE")
    .replace(/\b((?:right|left) )axs\b/gi,"$1axis")
    .replace(/\baginst\b/gi,"against")
    .replace(/\b(?:gpd|g\.d\.p)(?:\.(?=\s|$))?(?=\b|\s|$)/gi,"GDP")
    .replace(/\b(c\.p\.i|p\.c\.e|p\.p\.i)\b\.?/gi,(_match,letters)=>letters.replace(/\./g,"").toUpperCase())
    .replace(/\b(?:unemp|unempl)\b/gi,"unemployment")
    .replace(/\bmtg rates?\b/gi,"mortgage rates")
    .replace(/\bind\.? prod\.?\b/gi,"industrial production")
    .replace(/\bcons\.? sent\.?\b/gi,"consumer sentiment")
    .replace(/^(?:mthly|mnthly) /i,"show monthly ")
    .replace(/\b(?:mthly|mnthly)\b/gi,"monthly")
    .replace(/\b(?:mv|mov|moving) (?:avg|avge)\b/gi,"moving average")
    .replace(/\bcenterd (?=moving average\b)/gi,"centered ")
    .replace(/\b(\d+)\s*(?:mo|mth)(?= (?:(?:centered|centred) )?moving average\b)/gi,"$1-month")
    .replace(/^(.+?) ((?:(?:centered|centred) )?moving average)[?.!]*$/i,(match,series,filter)=>
      /\d|\b(?:add|show|plot|filter|smooth|smth|using|with|include|overlay|append|insert|put|graph|chart|take|apply|draw|give)\b/i.test(series) ||
      /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i.test(series) ||
      /^(?:centered|centred|centerd|centerred|cenetered|cntrd|ctr|trailing|simple|exponential)$/i.test(series)
        ? match : "filter "+series+" with "+filter)
    .replace(/^(?:(?:show|plot|graph|chart|add|overlay|include) )?ur(?=$|[?.!]+$)/i,match=>match.replace(/ur$/i,"unemployment rate"))
    .replace(/\b(vs\.?|versus|against) ur\b(?=$|[?.!]| (?:since|from|with)\b)/gi,"$1 unemployment rate")
    .replace(/^(shwo)(?= )/i, "show")
    .replace(/^((?:(?:please|pls|plz) )*)shwo(?= )/i, "$1show")
    .replace(/,? (?:please|pls|plz)(?=[.!?]*$)/i, "")
    .replace(/^((?:(?:please|pls|plz) )*)also (?:show|plot|graph) (.+)$/i,"$1add $2")
    .replace(/^keep (?=(?:just )?(?:the )?last \d+ (?:years?|months?|quarters?)[.!?]*$)/i, "show ")
    .replace(/^(?:show(?: me)?|plot|display|graph|keep) (?:only|just) (?:the )?(?:last|past) (?=\d+ (?:years?|months?|quarters?|yrs?|qtrs?)(?: please)?[.!?]*$)/i,"show the last ")
    .replace(/^cum (?=(?:growth|change)\b)/i, "cumulative ")
    .replace(/^linear detrend (.+?)[?.!]*$/i, "detrend $1 using a linear trend")
    .replace(/^strip (?:the )?linear trend from (.+?)[?.!]*$/i, "detrend $1 using a linear trend")
    .replace(/^(include|overlay) (.+?) (?:too|as well|to (?:this|the current) (?:chart|plot|graph))[?.!]*$/i, "$1 $2");
}
// Whole-request rewrites of everyday chart wording into phrasings the grammar already handles.
const wordNumbers = {one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
const periodStart = /^(?:\d{4}\b|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{4}\b|(?:the )?(?:last|past) \d+ (?:years?|months?|quarters?)\b)/i;
// Route exact requests before approximate names can turn an edit or a missing
// geography into an unrelated series. The dashboard resolves current-chart IDs.
import {coverageIntent} from "./coverage-intents.mjs";
// Restrict spelling repair to a complete aggregate index request. In particular,
// never fuzzy-match a short series code (IP, PMI, PPI) to CPI.
const indexTypos=relationMisspellings("index",["idx"]);
function priceIndexIntent(q) {
  if (!/\b(?:cpiu?|cip|cpii|pce|ppi|consumer|producer|personal consumption|gdp price|import price|c\.p\.i)\b/.test(q)) return;
  let subject=q.replace(/^(?:now |please |pls |plz |(?:can|could|would) (?:you|u) )+/,"")
    .replace(/ (?:please|pls|plz)$/,"")
    .replace(/^(?:pull up|give me|gimme|let me see|i want to see|(?:a )?(?:chart|graph|plot) of|(?:show|plot|chart|graph|display)(?: me)?|shwo|plt) (?:the )?/,"")
    .replace(/^(?:u\.?s\.? |us )/,"").replace(/\bc\.p\.i\.?/g,"cpi").replace(/\b(?:cip|cpii|cpi ?u)\b/g,"cpi")
    .replace(/\b[a-z]{3,6}\b/g,word=>indexTypos.has(word) && !knownWords.has(word) ? "index" : word)
    .replace(/\b(?:prcie|pirce|pric|pice|priice)\b/g,"price")
    .replace(/\b(?:coree|coer|ocre|cor)\b/g,"core");
  let period;
  const dates=subject.match(/ (?:since|from|between|starting in|going back to) (.+)$/);
  if (dates) {
    // Parse the window separately so a "price index" label cannot become a category.
    const window=grammar.parse("show CPI"+dates[0].replace(/(\d{4}) (\d\d)\b/g,"$1-$2"));
    if (window?.action!=="range" || window.series!=="CPI" || !window.period) return;
    period=window.period;
    subject=subject.slice(0,dates.index);
  }
  const prefix=/^(?:(?:price )?(?:index|levels?)|(?:price )?index levels?) (?:of|for) (?:the )?/;
  const explicit=prefix.test(subject) || / (?:not (?:percent change|inflation)|as (?:an? )?(?:price )?index)$/.test(subject);
  subject=subject.replace(prefix,"").replace(/,? (?:not (?:percent change|inflation)|as (?:an? )?(?:price )?index)$/,"")
    .replace(/\bconsumer price index\b/,"cpi index").replace(/\bpersonal consumption expenditures\b/,"pce")
    .replace(/\bproducer price index\b/,"ppi index")
    .replace(/^cpi(?: price)? index (?:excluding|ex|less|without) food (?:and|&) energy$/,"core cpi index");
  const {name,rate,conflictingRates}=grammar.seriesQuery(subject);
  if (conflictingRates) return;
  const match=name.match(/^(?:(headline|overall|all items|total|core) )?(cpi|pce|ppi|gdp|import)(?: (price index|index|price|prices))?$/);
  if (!match) return;
  const [,modifier,family,measure]=match;
  if (!explicit && rate!=="level" && !measure?.endsWith("index")) return;
  const core=modifier==="core";
  const unit=rate || "level";
  const span=period ? {period} : {};
  if (family==="ppi" || family==="gdp" || family==="import") {
    if (unit!=="level" || family!=="ppi" && (core || !measure || !explicit && !rate)) return;
    const label=family==="ppi" ? (core ? "Core PPI" : "PPI") : family==="gdp" ? "GDP price" : "Import price";
    return {action:"guidedChart",operation:"decline",reason:label+" index levels are unavailable. Try "+label+" inflation."};
  }
  // The dashboard exposes these published levels through the detail series.
  const levels=family==="cpi" ? ["cpi","cpi_detail_sa0l1e"] : ["pce_detail_price_1","pce_detail_price_374"];
  const rates=family==="cpi" ? ["cpi","core_cpi"] : ["headline","core"];
  const id=(unit==="level" ? levels : rates)[core ? 1 : 0];
  return {action:"guidedChart",operation:"plot",id,rate:unit,...span};
}
function chartIntent(text) {
  if (!text || /["“”]/.test(text)) return;
  const q=text.trim().toLowerCase().replace(/[’']/g,"").replace(/[‐‑–—-]/g," ")
    .replace(/[.!?]+$/,"").replace(/\s+/g," ").replace(/^(?:please |(?:can|could|would) (?:you|u) )+/,"")
    .replace(/^(?:show|plot|graph|chart|display)(?: me)? /,"").replace(/^the /,"").replace(/ please$/,"");
  const coverage=coverageIntent(q,text);if(coverage)return coverage;
  const plan=(operation,options={})=>({action:"guidedChart",operation,...options});
  const decline=reason=>plan("decline",{reason});
  const plot=(id,rate,options)=>plan("plot",{id,rate,...options});
  if (/^(?:in )?real terms$/.test(q)) return plan("real");
  if (/^consumer price index for all urban consumers(?: \(cpi u\))?$/.test(q)) return plot("cpi","year");
  const priceIndex=priceIndexIntent(q);
  if (priceIndex) return priceIndex;
  if (/^(?:(?:whats|what is) (?:the )?)?(?:us )?(?:fed|feds|federal reserve|federal reserves|fomc|fomcs) (?:longer run )?inflation (?:target|goal|objective)$/.test(q))
    return plot("headline","year",{analysis:{kind:"reference",level:2,target:true}});
  if (/^(?:(?:us|cbo|real) )*potential (?:real )?(?:gdp|gross domestic product)(?: level)?$/.test(q))
    return plot("potential_gdp");
  if (/^(?:(?:monthly|month over month|one month|1 month) change in (?:the )?(?:unemployment|jobless) rate|(?:unemployment|jobless) rate (?:monthly|month over month|one month|1 month) change)$/.test(q))
    return plan("points",{id:"unrate",window:1});
  if (/^(?:unemployment|jobless) rate (?:yoy|annual|12 month|year over year) change$/.test(q))
    return plan("points",{id:"unrate",window:12});
  // "10 year" is a maturity. Leave plural durations to the chart window parser.
  const ten=q.match(/^(?:(add|include|overlay) (?:the )?)?10 ?(?:yr|year)$/);
  if (ten) return ten[1] ? plan("addTen") : plot("treasury_10y");
  if (/^(?:gap|spread)(?: instead)?$/.test(q) && /\b(?:show|plot|instead|their|the)\b/i.test(text)) return plan("gap");
  if (/^(?:(?:uk|u\.?k\.?|united kingdom|british|euro ?(?:zone|area)|european|eu|china|chinese|canada|canadian|japan|japanese|german|germany|france|french) (?:real |core |headline )?(?:inflation|consumer prices|cpi|gdp|unemployment)(?: rate| growth)?|(?:inflation|gdp|cpi|unemployment)(?: rate| growth)? (?:in|for) (?:the )?(?:uk|united kingdom|euro ?(?:zone|area)|china|canada|japan|germany|france))(?: since \d{4})?$/.test(q))
    return decline("Only U.S. data are available for this measure.");
  if (/^(?:it |this |them )?(?:as |in )(?:a )?levels?$/.test(q)) return plan("levels");
  if (/^(?:it |these |them )?as (?:a )?rates?$/.test(q)) return plan("rates");
  if (/^(?:whats |what is |what are )?(?:the )?latest (?:values?|readings?|numbers?)$/.test(q)) return plan("latest");
  const indexed=q.match(/^((?:nonfarm )?payrolls?|(?:real )?gdp|(?:headline |core )?(?:pce|cpi)(?: price)?(?: index)?(?: level)?) (?:indexed|rebased|normalized) to (?:100 (?:in |at )?)?([a-z]+ )?((?:19|20)\d{2})(?:\s*=\s*100)?$/);
  if (indexed) {
    const name=indexed[1];
    const id=name.includes("payroll") ? "payems" : name.includes("gdp") ? "real_gdp" :
      name.includes("cpi") ? name.startsWith("core") ? "core_cpi" : "cpi" : name.startsWith("core") ? "core" : "headline";
    return plan("index",{id,base:(indexed[2]||"")+indexed[3]});
  }
  const gdp=q.match(/^(?:real )?gdp since ((?:19|20)\d\d) in levels?$/);
  if (gdp) return plot("real_gdp","level",{period:[gdp[1],null]});
  const starts=q.match(/^housing starts (\d{1,2}) month (?:moving )?(?:average|avg)$/);
  if (starts) return plot("housing_starts","level",{analysis:{kind:"rolling",frequency:"month",window:Number(starts[1])}});
  if (/^(?:(?:initial |jobless |initial jobless )?claims (?:four|4) week (?:moving )?average|(?:four|4) week (?:moving )?average(?: of)? (?:initial |jobless |initial jobless )?claims)$/.test(q))
    return decline("Only monthly claims data are available. I can't calculate a four-week average.");
  if (/^10 ?(?:year|yr|y)(?: treasury)? yield (?:ytd|year to date)$/.test(q)) return plot("treasury_10y",undefined,{yearToDate:true});
  const peak=q.match(/^when did (?:the )?((?:headline |core )?(?:pce|cpi)(?: inflation)?|inflation) peak$/);
  const value=q.match(/^what was (?:the )?((?:headline |core )?(?:pce|cpi)(?: inflation)?|inflation) in ([a-z]+ \d{4})$/);
  if (peak || value) {
    const name=(peak||value)[1];
    const id=name.includes("cpi") ? name.startsWith("core") ? "core_cpi" : "cpi" : name.startsWith("core") ? "core" : "headline";
    return plan("reading",{id,date:value?.[2]});
  }
  if (/^5y5y forward inflation expectations?$/.test(q)) return plot("exp_market_5_5");
  if (/^(?:federal |government )?debt held by the public$/.test(q)) return plot("federal_debt_public");
  if (/^(?:prime age (?:labor force )?participation(?: rate)? (?:for |of )?women|prime age women(?:s)? (?:labor force )?participation(?: rate)?)$/.test(q))
    return plan("choice",{reason:"Show participation for all adults aged 25–54 instead?",ids:["lns11300060"]});
  if (/^of (?:payroll )?jobs$/.test(q) && /\bchart of\b/i.test(text)) return plot("payems_change");
  if (/^is (?:the )?(?:labor|jobs?) market (?:cooling|slowing)(?: down)?$/.test(q))
    return plan("choice",{reason:"Which labor market measure?",ids:["unrate","jtsqur","jtsjor"]});
  if (/^atlanta fed wage (?:growth )?tracker$/.test(q)) return plot("wgt_data_overall_overall");
  if (/^monthly (?:headline |core )?cpi$/.test(q)) return plot(q.includes("core")?"core_cpi":"cpi","monthly");
  if (/^(?:(?:auto|student) loans?|population growth|high yield (?:credit )?spreads?)(?: since \d{4})?$/.test(q))
    return decline("That measure is unavailable.");
  if (/^who (?:is|was)(?: the)? (?:current )?(?:fed|federal reserve) chair(?:man|person)?$/.test(q))
    return decline("I can chart economic data, but I can't identify officeholders.");
  if (/^(?:total )?non ?farm payroll employment(?: level)?$/.test(q)) return plot("payems","level");
}

function everydayPhrasing(text) {
  if (/["“”']|\b(?:label|lable|title|rename|annotat\w*|note|caption|call)\b/i.test(text)) return text;
  const tail = /[\s,]*(?:please|pls|plz)?[.!?]*$/i;
  const body = text.trim().replace(tail, "").replace(/\s+/g, " ")
    .replace(/^(?:(?:now|then|ok|okay|and|but|please|pls|plz|(?:can|could|would) (?:you|u))[,]? )+/i, "");
  // Named episodes become dates: "since covid" -> "since 2020", "during the great recession" -> "from 2007 to 2009".
  const dated = namedPeriods(body);
  if (dated !== body) return everydayPhrasing(dated);
  // A pronoun before a date refers to the current chart, including its comparisons.
  const currentPeriod=body.match(/^(?:show(?: me)?|plot|display|graph|chart) (?:it|(?:this|that|the current)(?: chart| graph| plot)?) (since|from|for|over) (.+)$/i);
  if (currentPeriod && periodStart.test(currentPeriod[2])) {
    if (/^(?:since|from)$/i.test(currentPeriod[1])) return currentPeriod[1]+" "+currentPeriod[2];
    if (/^(?:the )?(?:last|past) /i.test(currentPeriod[2])) return "show "+currentPeriod[2];
  }
  // Changes of a plotted series. Unrecognized "change" wording used to fall through to an unrelated series lookup.
  if (/^(?:(?:show|plot|display|use|switch to|change to)(?: me)? )?(?:the )?(?:price levels?(?: instead)?|prices instead)$/i.test(body))
    return "change to levels";
  if (/^(?:(?:show|plot|give) (?:me )?)?(?:the )?changes?$/i.test(body)) return "change it";
  if (/^(?:(?:show|add|take|use|plot|give) (?:me )?)?(?:the |a )?(?:yoy|y\/y|year[- ]over[- ]year|year[- ]on[- ]year|annual|12[- ]month|one[- ]year) changes?$|^(?:(?:show|plot) )?(?:the )?changes? (?:from|over|since|vs\.?|versus|relative to|compared (?:to|with)) (?:a|one|the (?:past|last|previous|prior)|last) year(?: ago| earlier)?$/i.test(body))
    return "12 month change";
  if (/^(?:(?:show|add|take|use|plot) )?(?:the )?(?:monthly|month[- ]over[- ]month|month[- ]on[- ]month|m\/m|1[- ]month|one[- ]month) changes?$/i.test(body))
    return "1 month change";
  if (/^(?:(?:show|change|switch|convert|go|put|make|plot|use)(?: (?:it|this|them|the chart|the series|back))?(?: (?:to|in|into|as))? )?(?:the )?levels?(?: instead)?$|^(?:in|as) levels?$/i.test(body))
    return "change to levels";
  const replace = body.match(/^replace (?:it |this |that |them )?with (.+)$/i);
  if (replace) return "swap to " + replace[1];
  // The dashboard offers a three-month rate and a measure choice for these queries.
  if (/^(?:is|has) (?:(?:core|headline) )?(?:(?:cpi|pce) )?inflation (?:picking up|picked up|accelerating|accelerated|slowing(?: down)?|slowed(?: down)?|cooling|heating up)$/i.test(body)) return body;
  // Questions about direction show the recent history of the measure.
  const direction = body.match(/^(?:is|are|has|have|was|were) (?:the )?(.+?) (?:rising|falling|going (?:up|down)|coming down|increasing|decreasing|declining|cooling(?: off| down)?|heating up|slowing(?: down)?|accelerating|picking up|getting (?:better|worse)|improving|worsening|easing|peaking|softening|weakening|strengthening)(?: (?:lately|now|recently|again|yet|this year|anymore))?$/i);
  // A decline in payroll gains is not a decline in the employment level.
  if (direction && /^(?:(?:u\.?s\.?) )?(?:total )?(?:non[ -]?farm )?(?:(?:payroll )?employment|payrolls)$/i.test(direction[1]) &&
      /\b(?:rising|falling|going (?:up|down)|coming down|increasing|decreasing|declining)\b/i.test(body))
    return "show total nonfarm payroll employment " + (/\bthis year$/i.test(body) ? "this year" : "over the last 3 years");
  if (direction && !/^(?:labor|jobs?) market$/i.test(direction[1])) return "show " + direction[1] + " over the last 3 years";
  if (/^how many jobs (?:were |have been |did (?:we|the (?:us |u\.s\. )?economy|employers|the country) |has the (?:us |u\.s\. )?economy |have employers )?(?:add|added|create|created|gain|gained)\b/i.test(body))
    return "show payroll growth over the last 2 years";
  // "black vs white unemployment" -> two named rates.
  const groups = body.match(/^(?:(?:show|plot|compare) )?(black|white|hispanic|latino|asian)(?: workers?)? (?:vs\.?|versus|and|compared (?:to|with)) (black|white|hispanic|latino|asian)(?: workers?)? (?:unemployment|jobless)(?: rates?)?(.*)$/i);
  // Preserve the shared measure and date window when the grammar can resolve them.
  if (groups && groups[3] && grammar.parse(body)?.action === "demographics") return body;
  if (groups) return groups[1] + " unemployment rate vs " + groups[2] + " unemployment rate" + groups[3];
  // Spreads between bare maturities: "spread between 10 year and 3 month", "10y minus fed funds".
  const spread = !/\b(?:vs\.?|versus|against|compared|relative|with)\b|,/i.test(body) && body.match(/^(?:(?:show|plot|chart|graph) )?(?:the )?(?:(?:spread|gap|difference) between (?:the )?([^ ]+(?: [^ ]+){0,3}?) and (?:the )?([^ ]+(?: [^ ]+){0,3}?)|([^ ]+(?: [^ ]+){0,3}?) (?:minus|less) (?:the )?([^ ]+(?: [^ ]+){0,3}?))( (?:since|from|over|in|during|for) .+)?$/i);
  if (spread) {
    const [left, right] = spread[1] ? [spread[1], spread[2]] : [spread[3], spread[4]];
    const maturity = side => {
      const year = side.match(/^(\d{1,2})\s*-?\s*(?:y|yr|yrs|years?)(?: (?:treasury|treasuries|yield|note|bond))*$/i);
      if (year) return year[1] + " year treasury yield";
      const month = side.match(/^(\d{1,2})\s*-?\s*(?:m|mo|mos|months?)(?: (?:treasury|yield|bill|t-bill))*$/i);
      if (month) return month[1] + " month treasury yield";
      return /^(?:fed funds|ffr|the funds rate|funds rate)$/i.test(side) ? "fed funds rate" : null;
    };
    const named = [maturity(left), maturity(right)];
    // Two Treasury maturities keep the published spread series ("10 year minus 2 year").
    if (named.every(name => name && name !== "fed funds rate"))
      return spread[1] ? left + " minus " + right + (spread[5] || "") : text;
    if (named.every(Boolean)) return named[0] + " minus " + named[1] + (spread[5] || "");
    if (spread[1]) return left + " minus " + right + (spread[5] || "");
  }
  // "make it year over year" was read as a stacked-bar reorder.
  if (/^(?:make|turn|change|switch|convert|put|show|set) (?:it|this|that|them|these|those|the chart|the series|everything|all(?: (?:the )?series)?)(?: (?:in ?to|to|as|in|on))? (?:an? |the )?(?:year[- ]over[- ]year|yoy|y\/y|y-o-y|12[- ]month(?: change| growth| rate)?|annual (?:change|growth))(?: (?:change|growth|rates?|basis|terms))?$/i.test(body))
    return "year over year";
  // "zoom in on 2021 to 2023" -> "show 2021 to 2023" ("zoom out" keeps its own handling).
  const zoom = body.match(/^zoom(?: in)?(?: (?:on|to|into|in on))? (?:the )?(?:period |years? )?(?:from |between )?(.+)$/i);
  if (zoom && !/^out\b/i.test(zoom[1]) && periodStart.test(zoom[1])) return "show " + zoom[1].replace(/^(?:the )?(?=last|past)/i, "");
  // "3 month average" -> moving average; plain "average" stays with the period-average features.
  const average = body.match(/^(?:(?:add|show|take|use|apply|plot|do|give (?:me )?) (?:an? |the )?)?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[- ]?(months?|mos?|quarters?|qtrs?) (?:average|avg|mean)$/i);
  if (average) {
    const count = wordNumbers[average[1].toLowerCase()] ?? Number(average[1]);
    if (count > 1) return count + (/^q/i.test(average[2]) ? " quarter" : " month") + " moving average";
  }
  // There is no logarithmic axis; the natural-log transform is the closest existing chart edit and says so.
  if (/^(?:(?:use|show|put|switch to|change to|make (?:it|this)|plot (?:it|this)|show (?:it|this))(?: (?:on|in|with))? )?(?:an? |the )?(?:log(?:arithmic)?|ln) (?:scale|axis|y[- ]axis|plot|chart)$|^(?:(?:show|plot|put) (?:it|this) )?in logs?$|^take (?:the )?(?:natural )?logs?(?: of (?:it|this))?$/i.test(body))
    return "log";
  // Named textbook relationships.
  const curve = body.match(/^(?:(?:show|plot|chart|graph|draw|display|give)(?: me)? )?(?:the |a )?(?:u\.?s\.? )?(beveridge|wage phillips|price phillips|phillips) curves?(.*)$/i);
  if (curve && (!curve[2] || /^ (?:since|from|between|over|for|in|during) /i.test(curve[2]))) {
    const kind = curve[1].toLowerCase();
    return (kind === "beveridge" ? "scatter job openings rate vs unemployment rate" :
      kind === "wage phillips" ? "scatter average hourly earnings vs unemployment rate" :
      "scatter core PCE vs unemployment rate") + curve[2];
  }
  // Decades: "inflation in the 1970s" -> "inflation from 1970 to 1979".
  const decade = /(?:,? (?:in|during|over|for|through(?:out)?|across) )?(?:the )?\b((?:19|20)\d)0'?s\b/i;
  const found = body.match(decade);
  if (found && !/\b(?:since|from|between|through|to|until|before|after)\b/i.test(body.replace(found[0], ""))) {
    const start = Number(found[1] + "0"), year = new Date().getFullYear();
    const span = start + 9 >= year ? " since " + start : " from " + start + " to " + (start + 9);
    const rest = body.replace(found[0], "").trim();
    return (rest ? rest + span : "show" + span).replace(/^show show /i, "show ");
  }
  return text;
}
function namedPeriods(body) {
  const covid = "(?:the )?(?:covid(?:-19)?|corona(?:virus)?|pandemic)(?: (?:pandemic|era|period|hit|began|started|recession|shock))?";
  const crisis = "(?:the great recession|(?:the )?(?:2008 |2007-08 |2008-09 |global )?financial crisis)";
  return body
    .replace(new RegExp("(?<![\\w-])(?:only )?(?:since|after|post) " + covid + "\\b", "gi"), "since 2020")
    .replace(new RegExp("\\b(?:during|in|through(?:out)?|over) " + covid + "\\b", "gi"), "from 2020 to 2021")
    .replace(new RegExp("(?<![\\w-])(?:only )?(?:since|after) " + crisis + "\\b", "gi"), "since 2007")
    .replace(new RegExp("\\b(?:during|in|through(?:out)?|over) " + crisis + "\\b", "gi"), "from 2007 to 2009")
    .replace(/(?<![\w-])only since\b/gi, "since");
}
const indexedSuffix =/^(.+?\S),? (?:indexed|normali[sz]ed|rebased) (?:to )?(?:100 )?(?:(?:in|at|to|as of) )?((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? )?\d{4})[.!?]*$/i;
function hasResolvedOperands(command) {
  if (!command) return false;
  if (command.categoryId || command.categoryChoices?.length || command.candidates?.length ||
      command.broadTopics?.length || command.indexes?.length || freeTextActions.has(command.action)) return true;
  const knownOperand = value=>typeof value==="string" && (/^\[[a-z0-9_]+\]$/i.test(value) || index.has(value.toLowerCase()));
  return knownOperand(command.series) && (!command.other || knownOperand(command.other));
}
function shortChartEdit(text) {
  const body=text.toLowerCase().replace(/\s+/g," ").replace(/[.?!]+$/,"")
    .replace(/^(?:(?:now|then|please|pls|plz|(?:can|could|would) (?:you|u)) )+/,"")
    .replace(/,? (?:instead|please|pls|plz)$/,"");
  if (/^(?:make (?:it|this|that) (?:non annuali[sz]ed|not annuali[sz]ed)|not annuali[sz]ed|unannuali[sz]e(?: this| it)?|remove annuali[sz]ation|show the unannuali[sz]ed change|use the nonannuali[sz]ed rate|without annuali[sz]ing)$/.test(body))
    return {action:"annualizeChartGrowth",annualize:false};
  if (/^(?:annuali[sz]e(?: it| this| the change)?|make (?:it|this|that) annuali[sz]ed|show it at an annual rate|use annuali[sz]ed|turn annuali[sz]ation back on)$/.test(body))
    return {action:"annualizeChartGrowth",annualize:true};
  const horizon=body.match(/^(?:take|use) (\d{1,3})\s*(?:m|mo|mos|months?)$/);
  if(horizon && Number(horizon[1])>0){
    const window=Number(horizon[1]),rate=({1:"monthly",3:"three",6:"six",12:"year"})[window];
    return rate ? {action:"rateAll",rate} : {action:"periodGrowth",window,frequency:"month",annualize:true,mode:"edit"};
  }
  const target=body.match(/^(?:make|set|change|move) (?:the )?target(?: to)? ([-+]?\d+(?:\.\d+)?)%$/);
  if(target)return {action:"changeReference",level:Number(target[1]),targetOnly:true};
  const polynomial=body.match(/^(?:fit a degree (\d+) polynomial|add an order (\d+) polynomial regression)$/);
  if(polynomial)return {action:"scatterRegression",regression:true,regressionDegree:Number(polynomial[1]||polynomial[2])};
  if (/^(?:but(?: what| show| as| add| include| versus)?|please|pls|plz|what|show|as|show(?: it)? as(?: a)?|shwo as|plot as|make (?:it|this)(?: a)?|add|include|versus|vs|and|what about)$/.test(body))
    return {action:/\bas\b/.test(body)?"clarifyChartType":"clarifyChartEdit"};
  const normalization=body.match(/^(?:normalize|normalise|rebase|index)(?: (?:this|it|the series|this series))? (?:to (?:100 (?:in |at )?)?|at |in )(.+)$/);
  if(normalization && grammar.bounds([normalization[1],normalization[1]]))
    return {action:"anchoredPath",kind:"normalizedIndex",base:normalization[1]};
  if (/^(?:linear(?:ly)? detrend (?:this|it|the current series|this series)|detrend (?:this|it|the current series) linearly)$/.test(body))
    return {action:"overlay",kind:"detrend",trend:"linear",series:"this series"};
  const shownType=body.match(/^(?:(?:show|plot|shwo) (?:it |this )?as (?:a )?)(bars?|columns?|lines?|scatter(?: plot)?)$/);
  if(shownType)return shownType[1].startsWith("scatter")?{action:"scatterPlot",regression:false}:
    {action:"styleAll",type:shownType[1].startsWith("line")?"line":"bar"};
  const years=body.match(/^(?:(?:show|last|past|just|zoom to|only (?:the )?last) )?(\d+) *(?:years?|yrs?|y)(?: only)?$/);
  if (years && Number(years[1])>0) return {action:"range",years:String(Number(years[1]))};
  const type=body.match(/^(?:(?:as|use|back to|make (?:it|this)) (?:an? )?)?(bars?|columns?|lines?)(?: chart)?$/)?.[1];
  if (type) return {action:"styleAll",type:type.startsWith("line") ? "line" : "bar"};
  const addition=body.match(/^(?:(?:add|include|and|throw in|show) (oil|crude|(?:initial |jobless )?claims)(?: (?:too|as well))?|(?:put (oil|claims) in)|(oil|claims) (?:too|as well))$/);
  if (addition && (!body.startsWith("show ") || / (?:too|as well)$/.test(body))) {
    const item=addition.slice(1).find(Boolean);
    return {action:"select",series:/claims$/.test(item) ? "[icsa]" : "[commodity_wti]"};
  }
  if (/^(?:as (?:a )?scatter|(?:scatter|scater)(?: this| it| both)?|make (?:this|it) a scatter(?: plot)?)$/.test(body))
    return {action:"scatterPlot",regression:false};
  if (/^(?:(?:change|fix|adjust) (?:it|this)|make (?:it|this) (?:better|different)|do something else|do it differently)$/.test(body))
    return {action:"clarifyChartEdit"};
  if (/^(?:what|how) about (?:last|previous) (?:year|quarter|month)$/.test(body)) return grammar.parse(body);
  return null;
}
const quarterCounts = {one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12};
const customGrowthDuration = "(\\d+|(?:" + Object.keys(quarterCounts).join("|") + ")(?=[ -–]+q))\\s*[-–]?\\s*(months?|mths?|mos?|m|quarters?|qtrs?|qs?|years?|yrs?|ys?)";
const percentGrowthWording = "(?:(?:percent(?:age)?|pct\\.?|%)\\s*(?:change|chg|growth)|growth(?:\\s+rate)?|rate(?:\\s+(?:of\\s+)?(?:change|chg))|change|chg)";
const annualGrowthModifier = "(?:annuali[sz]ed|ann\\.?|a\\.?r\\.?|(?:at\\s+)?(?:(?:an?|the)\\s+)?annual\\s+rate)";
const annualGrowthTail = "\\s*[, ]\\s*(?:\\(" + annualGrowthModifier + "\\)|" + annualGrowthModifier + ")";
const annualGrowthWording = "(?:a\\.?r\\.?|ann\\.?|annual\\s+rate(?:\\s+of\\s+change)?|annuali[sz]ed(?:\\s+(?:rate|" +
  percentGrowthWording + "))?|" + percentGrowthWording + annualGrowthTail + ")";
const customGrowthMeasure = "(" + annualGrowthWording + "|" + percentGrowthWording + ")";
const windowFirstGrowth = new RegExp("^" + customGrowthDuration + "\\s+" + customGrowthMeasure + "(?:\\s+(?:(?:of|in|for|on)\\s+)?(.+))?$", "i");
const measureFirstGrowth = new RegExp("^" + customGrowthMeasure + "\\s+(?:(?:of|in|for|on)\\s+(.+?)\\s+)?(?:over|across|using)\\s+(?:(?:the\\s+)?(?:last|past|previous)\\s+)?" + customGrowthDuration + "$", "i");
const seriesFirstGrowth = new RegExp("^(.+?)\\s+(?:(?:at|to|using)\\s+(?:(?:an?|the)\\s+)?)?" + customGrowthDuration + "\\s+" + customGrowthMeasure + "$", "i");
const annualGrowth = new RegExp("^" + annualGrowthWording + "$", "i");
const trailingAnnualGrowth = new RegExp(annualGrowthTail + "$", "i");
function customGrowthRequest(text) {
  const clean = text.trim().replace(/\s+/g, " ").replace(/[?!]+$/, "").replace(/[.]$/, "")
    .replace(/,? (?:please|pls|plz|instead)$/i, "")
    .replace(/^(?:(?:please|pls|plz|(?:can|could|would) (?:you|u)) )+/i, "");
  if (/^(?:(?:do|show|plot|make) )?the same\b/i.test(clean)) return null;
  const verb = clean.match(/^(add|include|overlay|show|plot|graph|chart|display|give|take|apply|use|calculate|compute|make|change|switch|convert|set)(?: (?:me|it|this|(?:the )?growth(?: rate)?))?(?: to)? /i);
  const body = clean.slice(verb?.[0].length || 0).replace(/^(?:the|an?) /i, "");
  const forward = body.match(windowFirstGrowth), reverse = !forward && body.match(measureFirstGrowth);
  const suffix = !forward && !reverse && body.match(seriesFirstGrowth);
  if (!forward && !reverse && !suffix) return null;
  const [count, unit, measure, rawSubject] = forward ? forward.slice(1) :
    reverse ? [reverse[3], reverse[4], reverse[1], reverse[2]] : [suffix[2], suffix[3], suffix[4], suffix[1]];
  const postposed = rawSubject?.match(trailingAnnualGrowth);
  const subject = postposed ? rawSubject.slice(0, postposed.index).trim() : rawSubject;
  const frequency = { m: "month", q: "quarter", y: "year" }[unit[0].toLowerCase()];
  const series = subject && !/^(?:it|this|them|both|all|(?:(?:this|these|both|all|the|current) )*(?:series|charts?|plots?|lines?))$/i.test(subject) ? subject : undefined;
  const mode = /^(?:add|include|overlay)$/i.test(verb?.[1]) ? "add" :
    series && (!verb || /^(?:show|plot|graph|chart|display|give)$/i.test(verb[1])) ? "new" : "edit";
  return { action: "periodGrowth", window: quarterCounts[count.toLowerCase()] ?? Number(count), frequency,
    annualize: annualGrowth.test(measure) || Boolean(postposed), series, mode };
}
import measureChoice from "./measure-choice.cjs";
import axisRequests from "./axis-requests.cjs";
import {discover as catalogMenu} from "./catalog-discovery.mjs";

// The dashboard also asks for a menu before parsing the command. A whole
// indicator request draws its chart, while explicit catalog questions still browse.
function discover(text) {
  const menu=catalogMenu(text);
  if (menu?.action==="catalogSeriesChoice" && briefing.parse(normalizeRequestPhrasing(text))?.action==="briefingChart")
    return null;
  return menu;
}
// Use the published aggregate price index. Leave subcategories, comparisons,
// exclusions and non-price measures to the regular parser.
function healthCarePriceRequest(text) {
  let q = text.toLowerCase().replace(/[-‐‑–—()]/g, " ").replace(/[?.!]+$/, "").replace(/\s+/g, " ").trim();
  if (!/\b(?:health|medical) ?care\b/.test(q)) return;
  q = q.replace(/^(?:please )?(?:i (?:want|would like) to |can you |could you )?(?:(?:see|show|plot|chart|graph|give)(?: me)? )?/, "");
  const annual = /\b(?:year (?:over|on) year|yoy|y\/y|12 months?)\b/;
  const monthly = /\b(?:month over month|mom|m\/m|1 month)\b/;
  if (annual.test(q) && monthly.test(q)) return;
  const rate = monthly.test(q) ? "monthly" : "year";
  if (!annual.test(q) && !monthly.test(q) && !/\binflation\b/.test(q)) return;
  if (/\bcpi\b/.test(q) && /\bpce\b/.test(q)) return;
  const series = /\bcpi\b/.test(q) ? "[cpi_detail_sam]" : "[health]";
  q = q.replace(rate === "year" ? annual : monthly, " ")
    .replace(/\b(?:a|the|for|of|in|all|total|overall|combined|cpi|pce|percent|percentage|growth|rate|change|inflation|prices?|index)\b/g, " ")
    .replace(/\s+/g, " ").trim();
  if (/^(?:health|medical) ?care$/.test(q)) return {action:"range", series, rate};
}

// The browser also dispatches axis edits directly. Preserve custom titles and
// ordinary plotted labels while resolving the same abbreviations on both paths.
function axisRequest(text,options,resolveAll=false) {
  const axis=axisRequests.request(text,options);
  if (!["axis","scatterAxisEdit"].includes(axis?.action)) return axis;
  const raw=axisRequests.normalize(text);
  const placement=raw
    .replace(/\b(core|headline) pec\b/gi,"$1 PCE")
    .replace(/\b(c\.p\.i|p\.c\.e|p\.p\.i)\b\.?/gi,(_,letters)=>letters.replace(/\./g,"").toUpperCase());
  if (!resolveAll && raw===placement) return axis;
  const resolved=finance.interpret(placement);
  return ["axis","scatterXAxis","scatterAxisEdit"].includes(resolved?.action) ? resolved : axis;
}

// Recognize the entire request so a category decomposition, date or cutoff
// never silently turns into the default inflation breadth chart.
function breadthChart(text) {
  if (!/\b(?:inflation|cpi|pce)\b/i.test(text) ||
      !/\b(?:growth|breadth|groups?|bands?|buckets?|categories|above|over)\b/i.test(text)) return null;
  let q=text.trim().toLowerCase().replace(/[.?!…]+$/,"").replace(/\s+/g," ")
    .replace(/^(?:(?:please|can you|could you|show(?: me)?|graph|chart|plot|display|give me|break down|the) )+/,"")
    .replace(/\b(?:price|rate|growth|year)[-‐‑–](?=[a-z])/g,s=>s.slice(0,-1)+" ");
  const span={};
  const dates=q.match(/ (?:since|from|between|(?:for (?:the )?)?(?:last|past)) .+$/);
  if (dates) {
    const tail=dates[0].trim().replace(/^since (?=.+ (?:to|through) )/,"from ");
    const recent=tail.match(/^(?:for (?:the )?)?(?:last|past) ([1-9]\d?) (months?|years?)$/);
    if (recent) span.months=Number(recent[1])*(recent[2].startsWith("year")?12:1);
    else {
      const range=grammar.parse(tail);
      if (range?.action!=="range" || range.series || !range.period) return null;
      span.period=range.period;
    }
    q=q.slice(0,dates.index);
  }
  const preset={action:"preset",key:"inflation-bands",basket:"pce",...span};
  // Multiple cutoffs describe overlapping shares, never additive contributions.
  const list=q.match(/^(.+?) (?:above|over|greater than|higher than) (.+)$/);
  if (list && /,|\band\b|&/.test(list[2])) {
    const values=list[2].split(/\s*,\s*(?:and\s+)?|\s+(?:and|&)\s+/);
    if (values.length<2 || values.length>6 || !values.every(s=>/^[1-6](?:\s*(?:%|percent|pct))?$/.test(s))) return null;
    const cuts=values.map(v=>Number(v[0]));
    if (new Set(cuts).size!==cuts.length) return null;
    const subject=list[1];
    const explicit=/\b(?:share|breadth|portion|percent(?:age)?|fraction|proportion)\b/.test(subject);
    if (!explicit && !/^(?:(?:core |headline )?(?:cpi|pce) )?(?:inflation|categories|components|prices|items)(?: (?:are )?(?:increasing|rising|growing|running))?$/.test(subject)) return null;
    const share=inflationShare((explicit?"":"share of ")+subject+" above 2%");
    const match=share?.series.match(/^\[above_((?:core_)?(?:pce|cpi))_(weighted|equal)_2\]$/);
    return match ? {...preset,basket:match[1],weight:match[2],cuts} : null;
  }
  if (list) return null;
  const basket=q.match(/^(?:(core|headline) )?(pce|cpi) /);
  if (basket) {
    preset.basket=(basket[1]==="core"?"core_":"")+basket[2];
    q=q.slice(basket[0].length);
  }
  if (basket && /^(?:by |grouped by )/.test(q)) q="inflation "+q;
  if (/^(?:inflation breadth|breadth of inflation|inflation (?:growth |rate )?(?:bands|buckets|groups)|categories of (?:the )?inflation)$/.test(q) ||
      /^(?:inflation|price growth) (?:grouped |broken down |split )?(?:by|into) (?:price )?(?:growth(?: rates?)?|inflation rates?|rates?)(?: (?:groups?|buckets?|bands?|ranges?|categories|bins?))?$/.test(q))
    return preset;
  return null;
}

// A share above a cutoff is distinct from both a contribution and an inclusive band.
function inflationShare(text) {
  if (!/\b(?:above|over|higher|hotter|exceed\w*|faster|greater|more)\b|>/i.test(text) ||
      /[-−–]\s*(?:\d|one\b|two\b|three\b|four\b|five\b|six\b)/i.test(text)) return null;
  const q=text.toLowerCase().replace(/[’]/g,"'").replace(/[-‐‑–—]/g," ").replace(/\s+/g," ").trim()
    .replace(/[?.!]+$/,"").replace(/^(?:(?:please|can you|could you|show(?: me)?|graph|chart|plot|display|give me|what(?:'s| is)?|the) )+/,"")
    .replace(/\bconsumer price index\b/g,"cpi")
    .replace(/\bpersonal consumption expenditures?\b/g,"pce")
    .replace(/\bfederal reserve\b/g,"fed")
    .replace(/\bhow much of\b/,"share of")
    .replace(/\b(?:portion|proportion|fraction|percentage|percent)\b(?= of )/,"share")
    .replace(/\b(?:over the (?:last|past) (?:year|12 months)|year over year|yoy|12 month)\b/g," ")
    .replace(/\s+/g," ").trim();
  const m=q.match(/^(.+?) (?:above|over|higher than|hotter than|greater than|more than|exceed(?:ing|s)?|faster than|>) *(?:the )?(?:fed(?:'s)? )?(?:([1-6]|one|two|three|four|five|six) *(?:%|percent|pct)?(?: inflation)?(?: target| goal)?|(?:inflation )?(?:target|goal))(?: (?:by |using |weighted by )(spending|expenditures?|equal|count)(?: weights?)?)?$/);
  if (!m) return null;
  const subject=m[1];
  if (!/\b(?:share|fraction|proportion|portion|percentage|percent|breadth)\b|%/.test(subject) ||
      !/\b(?:pce|cpi|inflation|consumer spending)\b/.test(subject)) return null;
  const families=subject.match(/\b(?:cpi|pce)\b/g)||[];
  if (new Set(families).size>1 || (/\bcore\b/.test(subject) && /\bheadline\b/.test(subject))) return null;
  const equal=["equal","count"].includes(m[3]) || /\b(?:equal(?:ly)?|unweighted|raw)\b/.test(subject);
  const spending=["spending","expenditure","expenditures"].includes(m[3]) || /\b(?:expenditures?|spending)\b/.test(subject) ||
    (!equal && /\bbasket\b/.test(subject) && !/\b(?:components?|items?|(?:sub)?categor(?:y|ies))\b/.test(subject));
  if (/\b(?:weighted|weight)\b/.test(subject.replace(/\b(?:equal(?:ly)?|count) weight(?:ed)?\b/g,"")) && equal) return null;
  if (equal && spending) return null;
  const rest=subject.replace(/\b(?:pce|cpi|core|headline|inflation|prices?|consumer|components?|(?:sub)?categor(?:y|ies)|items?|basket|breadth|share|percent(?:age)?|fraction|proportion|portion|equal(?:ly)?|weight(?:ed)?|raw|unweighted|expenditures?|spending|of|the|in|with|are|is|up|rising|growing|running|increasing|for|that|have|has|increases?|gains?)\b|%/g,"").trim();
  if (rest) return null;
  const cut=({one:1,two:2,three:3,four:4,five:5,six:6})[m[2]] || m[2] || 2;
  const index=(/\bcore\b/.test(subject)?"core_":"")+(families[0]||"pce");
  const weight=!equal && (spending || /\bweighted\b/.test(subject))?"weighted":"equal";
  return {action:"range",series:"[above_"+index+"_"+weight+"_"+cut+"]",rate:"reported"};
}

// A list of states has a measure only in the labor outcomes view. Keep it
// intact before splitting commands, especially lists containing commas.
function laborStateComparison(input,names) {
  if (typeof input!=="string" || input.length>300 || !names) return;
  let text=input.trim().toLowerCase().replace(/[.!?]+$/,"").replace(/\s+/g," ")
    .replace(/^(?:(?:please|instead),? )+/,"").replace(/(?:,? (?:please|instead))+$/,"")
    .replace(/^(?:compare|show|plot|graph|chart)(?: me)? /,"")
    .replace(/^the states of /,"").replace(/\bwashington,? d\.?c\.?\b/g,"district of columbia");
  const suffix=text.match(/ (?:since|from|in (?=\d{4})|through|between)\b.*$/)?.[0];
  if (suffix) text=text.slice(0,-suffix.length).replace(/,? instead$/,"");
  const places=text.split(/(?:\s*,\s*(?:and )?|\s+(?:and|vs\.?|versus|with|against|&|to)\s+)/);
  if (places.length<2) return;
  const lookup=new Map(Object.entries(names).flatMap(([id,name])=>[[id,id],[name.toLowerCase(),id]]));
  const codes=places.map(place=>lookup.get(place));
  if (!codes.some(Boolean)) return;
  const issue=message=>({action:"laborStates",error:message});
  if (codes.some(c=>!c)) {
    if (places.some(p=>/\b(?:oil|wti|gas|price|prices|index|unemployment|inflation|employment|rate|rates|gdp)\b/.test(p))) return;
    return issue("Which U.S. states should I compare?");
  }
  if (codes.length>5 || new Set(codes).size!==codes.length)
    return issue("Choose two to five different states.");
  const command={action:"laborStates",codes};
  if (suffix) {
    const range=grammar.parse(suffix.trim());
    if (range?.action!=="range" || !range.period || range.series) return issue("Which dates should I use for these states?");
    command.period=range.period;
  }
  return command;
}

export default {
  laborStateComparison,
  pathComparison,
  discover,
  axisRequest,
  correctRelationSpelling,
  // Exposed so the app's own text lookups see the same everyday rewrites as the parser.
  resolveWording(text) { return chartIntent(text) || everydayPhrasing(text); },
  rewrite(text) { return typeof text==="string" ? everydayPhrasing(text) : text; },
  demographicKey:grammar.demographicKey,
  eventPeriod:grammar.eventPeriod,
  split(text) {
    if (breadthChart(text) || pathComparison(text)) return [text];
    // Commas can separate states or belong to Washington, D.C.
    if (/,/.test(text) && /\b(?:unemployment|jobless)\b/i.test(text)) {
      const plan=chartIntent(text);
      if (plan?.id?.startsWith("laus_") || plan?.ids?.every(id=>id.startsWith("laus_"))) return [text];
    }
    // Keep named index requests atomic so an unresolved first step cannot rebase a stale chart.
    if (/\b(?:payrolls?|level|gdp)\b/i.test(text) && indexedSuffix.test(text) && chartIntent(text)?.operation==="index") return [text];
    // "headline vs core PCE indexed to 2020" -> plot, then index the plotted series.
    const indexed=!/["“”]/.test(text) && text.trim().match(indexedSuffix);
    if(indexed && !/^(?:it|this|that|them|these|both|all|everything|(?:the )?(?:chart|series|lines?))$/i.test(indexed[1].trim()) &&
        !/\b(?:then|and then)\b|;/i.test(indexed[1]))
      return [...this.split(indexed[1]), "index to 100 in "+indexed[2]];
    const parts=grammar.split(text);
    if(parts.length===2 && /\b(?:pre[- ]?(?:trend|trnd)|trend)\b/i.test(parts[0]) && /\d{4}/.test(parts[0]) &&
        /^(?:extend|project|extrapolate|carry|continue)\b.*\b(?:forward|today|present|now|latest)\b/i.test(parts[1]))return [everydayPhrasing(text)];
    return parts.flatMap(part => {
      const requests = exclusions.splitBasketComparison(correctRelationSpelling(part));
      return requests.length > 1 ? requests : [everydayPhrasing(part)];
    });
  },
  parse(text) {
    try {
      const share=breadthChart(text) || inflationShare(text);
      if (share) return share;
      const comparison=pathComparison(text);
      if (comparison) return comparison;
      const intent=chartIntent(text);
      if (intent) return intent;
      text=everydayPhrasing(text);
      const healthCare = healthCarePriceRequest(text);
      if (healthCare) return healthCare;
      const menu=discover(text);
      if (menu) return menu;
      if(/\bism\b/i.test(text) && !/^(?:(?:please|pls|now) )*(?:label|lable|title|rename|name|call|set .*?(?:label|title)|change .*?(?:label|title))\b/i.test(text.trim()))
        return {action:"licensedSeriesUnavailable",provider:"ISM"};
      const axis=axisRequest(text,{},true);
      if(axis) return axis;
      let phrased = normalizeRequestPhrasing(text);
      if(/^(?:make|compare) .*(?:\bcontributions?\b|\bCPI (?:by category|as a stacked bar chart)\b)/i.test(phrased))
        phrased=phrased.replace(/^(?:make|compare) /i,'show ');
      const choice = measureChoice(phrased);
      if (choice && !choice.selected) return {action:"catalogSeriesChoice", candidates:choice.candidates,
        reason:choice.question, addToChart:/^(add|include|overlay)\b/i.test(phrased)};
      if (choice?.selected) phrased=choice.selected;
      if (/\b(?:relative to|minus|rel to)\b/i.test(phrased)) {
        phrased=phrased.replace(/\b(CPI|PCE) (?:less|ex|excluding|without) food (?:and|&) energy\b/gi,"core $1");
        const trailing=phrased.match(/^(?:(?:show|plot|chart|graph|display) )?(.+?) (?:relative to|rel to|minus) (?:(?:their|its|the) )?(?:own )?(?:(?:trailing|rolling|moving) )?(\d{1,2})[ -]?(?:years?|yrs?|y) (?:(?:trailing|moving|rolling) )?(?:averages?|avgs?|means?)[.?!]*$/i);
        if (trailing && /,|\s(?:and|plus|&|\+|vs\.?|versus)\s/i.test(trailing[1]))
          return {action:"overlay",kind:"relativeTrailing",series:trailing[1],years:Number(trailing[2])};
      }
      const shortEdit = shortChartEdit(phrased);
      if (shortEdit) return shortEdit;
      // A shared benchmark applies to the list, before pairwise comparison parsing.
      if (/\b(?:relative to|minus)\b.*\b(?:avgs?|averages?|means?)\b/i.test(phrased)) {
        const benchmark=grammar.parse(phrased);
        if (benchmark?.kind==="relative" && benchmark.series && /,|\s(?:and|plus|&|\+|vs\.?|versus)\s/i.test(benchmark.series)) return benchmark;
      }
      const namedFinance=finance.financialNameRequest(phrased);
      // The broad topic "financial conditions" is also an alias for NFCI.
      if (namedFinance?.action==="range" && namedFinance.series==="[nfci]") {
        const indicators=briefing.parse(phrased);
        if (indicators?.action==="briefingChart") return indicators;
      }
      if(namedFinance)return namedFinance;
      const pair = phrased.match(/^put (.+?) and (.+?) on (?:the same|one|a single) (?:chart|graph|plot|axis)\b(.*)$/i);
      if (pair) return finance.interpret("show "+pair[1]+" vs "+pair[2]+pair[3]);
      if (/^(?:show |plot |chart )?6[ -]month treasury bill(?: yield)?$/i.test(phrased))
        return {action:"range",series:"[treasury_6m]"};
      // Split the chart dates from the measurement window before either can
      // become part of the series name, including edits with no named series.
      if (/(?:\d|[ -])(?:q(?:uarter|tr)?|m(?:onth|o|th)?|y(?:ear|r)?)s?\b/i.test(phrased) && /\b(?:in|from|since|through|between|during|for|last|past|until|to|over)\b/i.test(phrased)) {
        const range=grammar.parse(phrased) || grammar.parse("show "+phrased);
        if (range?.action==="range" && range.series && (range.period || range.months)) {
          const request=customGrowthRequest(range.series);
          // Keep recognized dashboard rates (e.g. 3m annualized) editable
          // as native series. Custom windows need their own computed history.
          if (request && (request.frequency==="quarter" || !grammar.seriesQuery(range.series).rate))
            return {...request,...(range.period ? {period:range.period} : {months:range.months})};
        }
      }
      const growth = customGrowthRequest(phrased);
      if (growth) return growth;
      const original = correctRelationSpelling(phrased);
      const corrected = correctRelationSpelling(correctCommandSpelling(phrased));
      const first = finance.interpret(original) ?? null;
      let parsed = corrected === original || hasResolvedOperands(first) ? first :
        finance.interpret(corrected) ?? first;
      if(parsed?.action==="catalogSeriesChoice" && parsed.candidates?.length>1) {
        const equivalent={pce_detail_real_1:"real_pce",pce_detail_price_1:"headline",pce_detail_price_374:"core",cpi_detail_sa0:"cpi",cpi_detail_sa0l1e:"core_cpi"};
        const ids=[...new Set(parsed.candidates.map(id=>equivalent[id]||id))];
        if(ids.length===1 && parsed.candidates.includes(ids[0]))parsed={action:parsed.addToChart?"select":"range",series:"["+ids[0]+"]",
          ...(parsed.period?{period:parsed.period}:{}),...(parsed.rate && /\b(?:yoy|mom|qoq|annualized|annualised|[ymq]\/[ymq]|year[- ]over[- ]year|month[- ]over[- ]month)\b/i.test(phrased)?{rate:parsed.rate}:{})};
      }
      if(parsed?.comparisonOperands) {
        const equivalent={pce_detail_real_1:"real_pce",pce_detail_price_1:"headline",pce_detail_price_374:"core",cpi_detail_sa0:"cpi",cpi_detail_sa0l1e:"core_cpi"};
        parsed.comparisonOperands=parsed.comparisonOperands.map(op=>{
          const ids=[...new Set((op.candidates||[]).map(id=>equivalent[id]||id))];
          return op.candidates?.length>1 && ids.length===1 && op.candidates.includes(ids[0]) ? {series:"["+ids[0]+"]"} : op;
        });
        if(parsed.action==="compare")for(const [i,field] of ["series","other"].entries())
          if(parsed.comparisonOperands[i]?.series)parsed[field]=parsed.comparisonOperands[i].series;
      }
      if(!parsed){
        const put=corrected.match(/^put (.+)$/i);
        const addition=put && finance.interpret('add '+put[1]);
        if(['select','addChartSeries','catalogSeriesChoice','stockIndex'].includes(addition?.action) && hasResolvedOperands(addition))
          return {...addition,addToChart:true};
      }
      const result = corrected !== text && freeTextActions.has(parsed?.action)
        ? finance.interpret(text) ?? parsed
        : parsed;
      // Send the calendar frequency with the subject. The dashboard's legacy
      // lookup otherwise treats “q/q annualized” as a rolling three-month rate.
      if (!result || (["range","select"].includes(result.action) && result.series && !result.rate)) {
        const operand = result?.series || phrased;
        if (/\b(?:quarter|quarterly|qoq|q\/q|q (?:on|over) q)\b/i.test(operand)) {
          const {name,rate,conflictingRates}=grammar.seriesQuery(operand);
          if (!conflictingRates && (rate==="quarter" || rate==="quarterAnnualized"))
            return {...(result || {action:"range"}),series:name,rate};
        }
      }
      return result;
    } finally {
      grammar.clearRequestCache();
    }
  },
  sourceOperand(text) {
    try {return grammar.parse(normalizeRequestPhrasing(text))?.series;}
    finally {grammar.clearRequestCache();}
  },
  complete(text, context) {
    try {
      return completeCommand(text, context);
    } finally {
      grammar.clearRequestCache();
    }
  }
};
