// A bare comparison is meaningful only with an open path. Keep the original
// text intact until date parsing, especially commas in US dates.
const months="january february march april may june july august september october november december".split(" ");
const counts="zero one two three four five six seven eight nine ten eleven twelve".split(" ");
const pad=n=>String(n).padStart(2,"0");
function calendar(year,month,day) {
  if (+month<1 || +month>12) return {asOf:"invalid"};
  if (!day) return {asOf:year+"-"+pad(month)};
  return {asOf:year+"-"+pad(month)+"-"+pad(day)};
}
function dateSpec(text) {
  const t=text.replace(/(\d)(?:st|nd|rd|th)\b/g,"$1").replace(/[,\.] /g," ").replace(/^the /,"");
  if (/^(?:yesterday|previous (?:trading|business) day|last (?:trading|business) day)$/.test(t)) return {days:1};
  if (/^(?:default|original|last month|one month earlier)$/.test(t)) return {months:1};
  if (/^(?:last|previous) (?:week|year|quarter)$/.test(t))
    return t.endsWith("week") ? {days:7} : {months:t.endsWith("quarter")?3:12};
  if (/^(?:this time|same time|same day) last year$/.test(t)) return {months:12};
  if (/^(?:a|one) year earlier$/.test(t)) return {months:12};
  const short=t.match(/^(\d{1,3})(d|w|m|q|y)$/);
  if (short) return dateSpec(short[1]+short[2]+" ago");
  const relative=t.match(/^(?:from )?([a-z]+|\d{1,3})[ -]?(days?|d|weeks?|wks?|w|months?|mos?|m|quarters?|qtrs?|q|years?|yrs?|y)(?: ago| back| earlier| prior)$/);
  if (relative) {
    const n=/^\d+$/.test(relative[1]) ? Number(relative[1]) : relative[1]==="a" ? 1 : counts.indexOf(relative[1]);
    if (n<0) return;
    const unit=relative[2][0];
    if (!n) return {months:0};
    return unit==="w" || unit==="d" ? {days:n*(unit==="w"?7:1)} :
      {months:n*(unit==="y"?12:unit==="q"?3:1)};
  }
  let m=t.match(/^(\d{4})[-/](\d{1,2})(?:[-/](\d{1,2}))?$/);
  if (m) return calendar(m[1],m[2],m[3]);
  m=t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return calendar(m[3],m[1],m[2]);
  m=t.match(/^(?:end of |year[- ]end )(\d{4})$/);
  if (m) return calendar(m[1],12);
  m=t.match(/^(?:end of )?q([1-4]) (\d{4})$/);
  if (m) return calendar(m[2],3*Number(m[1]));
  m=t.match(/^(?:end of )?(?:(\d{1,2}) (?:of )?)?([a-z]+) (?:(\d{1,2}) )?(\d{4})$/);
  if (!m || m[1] && m[3]) return;
  const month=months.findIndex(name=>name===m[2] || name.slice(0,3)===m[2] || name==="september" && m[2]==="sept")+1;
  if (month) return calendar(m[4],month,m[1] || m[3]);
}
const namedPath=/\b(?:(?:market[- ]implied|implied) (?:(?:fed funds|federal funds|fed|policy|interest rate|short rate|rate) )?|(?:fed funds|federal funds|policy rate|funds) )paths?\b/;
export function pathComparison(text,active=false) {
  if (typeof text!=="string" || text.length>600 || !active && !namedPath.test(text.toLowerCase())) return;
  let q=text.toLowerCase().replace(/[‐‑–—]/g,"-").replace(/[’]/g,"'").trim().replace(/\s+/g," ")
    .replace(/[?!.]+$/,"").replace(/,? (?:please|pls|instead|for me)$/,"")
    .replace(/^(?:(?:please|pls|can you|could you|would you|will you|i'd like to|i want to|now|let's),? )+/,"");
  const append=/^(?:also )?(?:add|overlay) /.test(q);
  q=q.replace(/^also /,"").replace(namedPath,"path").replace(/\bpaths\b/g,"path")
    .replace(/^compare (?:the )?path (?:for|from|on|as of) /,"compare with ")
    .replace(/^(?:add|overlay) (?:another |a )?path (?:for|from|on|as of) /,"compare with ")
    .replace(/^(?:(?:show|graph|chart|plot|display|give)(?: me| us)? )?(?:the )?(?:latest |current |today's )?path (?!from |for |on |was |looked )/,"")
    .replace(/^(?:how does|how would) (?:the )?(?:latest |current |today's )?(?:path|it|this) compare /,"compare ")
    .replace(/^compare (?:the )?(?:current |latest |today's )?(?:path|it|this|that|today|now) /,"compare ")
    .replace(/^(?:change|move|set|switch|update|adjust|reset) (?:the |my )?(?:previous|prior|second|earlier|comparison|reference|baseline|old)(?: (?:path|curve|line|date|period))?(?: date)? (?:to|for) /,"compare with ")
    .replace(/^(?:use|plot|show|overlay|add|display) (?:the )?(?:(?:previous|prior|second|earlier|comparison|old) )?(?:path|curve|line) (?:from|for|on|as of) /,"compare with ")
    .replace(/^use (.+) (?:as|for) (?:the |my )?(?:comparison|baseline|previous|prior|second|reference)(?: date| path| line| curve)?$/,"compare with $1")
    .replace(/^(?:go|look|move (?:the )?comparison) back (.+)$/,"compare with $1 ago")
    .replace(/^(?:reset (?:the )?comparison(?: date)?|back to (?:the )?default)$/,"compare with default");
  q=q.replace(/^(?:show|give) me (?:what )?(?:the )?path (?:was|looked like) (?:on |as of )?/,"compare with ")
    .replace(/^(?:can i see|what (?:was|did)) (?:the )?path (?:look like )?(?:on |as of |from )?/,"compare with ")
    .replace(/^(?:put|bring) (.+) (?:on the chart|on there|on here)$/,"compare with $1")
    .replace(/^(?:set|change|move|switch) (?:it|the date|the comparison date|the other line) (?:to|back to) /,"compare with ")
    .replace(/^(?:show|use|add|overlay) (.+?)(?:'s)? (?:path|curve)$/,"compare with $1");
  const match=q.match(/^(?:compare (?:with|to|against)|versus|vs\.?|against|with|as of|relative to|compared (?:with|to)|what about|how about|use|add|overlay|switch to|go back to|comparison date(?: is| to)?) (.+)$/);
  if (!match) return;
  // Protect the comma in a US date before splitting a list of comparisons.
  const parts=match[1].replace(/\b([a-z]+\.? \d{1,2}(?:st|nd|rd|th)?), (\d{4})\b/g,"$1 $2")
    .split(/, (?:and )?| (?:and|vs\.?|versus|&) /);
  const suffix=parts.at(-1).match(/ (?:days?|weeks?|months?|quarters?|years?) (?:ago|back|earlier)$/)?.[0];
  const comparisons=parts.map(part=>{
    const date=part.replace(/^(?:the )?(?:path|curve|one) (?:as of|from|on|for) /,"").replace(/^as of /,"");
    return dateSpec(suffix && /^(?:\d{1,3}|[a-z]+)$/.test(date) ? date+suffix : date);
  });
  if (!comparisons.every(Boolean)) return;
  return {action:"pathComparison",...(append?{append:true}:{}),
    ...(comparisons.length===1 ? comparisons[0] : {comparisons})};
}
