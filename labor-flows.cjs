"use strict";

// The first letter is the prior month's CPS status, the second is the
// current month's status. Rate series use the same ID with a _rate suffix.
const codes = {
  EE:"lns17000000", UE:"lns17100000", NE:"lns17200000",
  EU:"lns17400000", UU:"lns17500000", NU:"lns17600000",
  EN:"lns17800000", UN:"lns17900000", NN:"lns18000000",
};
const states = {
  E:["e","emp","employed","employment","working","work","a job","jobs"],
  U:["u","unemp","unemployed","unemployment","jobless","joblessness"],
  N:["n","nilf","nlf","oolf","not in lf","out of lf","not in the lf","not in labor force",
    "not in labour force","not in the labor force","not in the labour force","out of the labor force",
    "out of the labour force","out of labor force","out of labour force","outside the labor force",
    "outside the labour force","outside labor force","outside labour force","nonparticipation",
    "nonparticipating","nonparticipant","non-participation","non-participating","non-participant"],
};
const status = new Map(Object.entries(states).flatMap(([state,names])=>names.map(name=>[name,state])));
const operand = [...status.keys()].sort((a,b)=>b.length-a.length).join("|");
const transition = new RegExp(
  "^(?:from )?("+operand+")(?: +(?:to|into) +|\\s*(?:[-–—]>?|→|⇒|=>|>|2)\\s*)("+operand+")$","i");
const flowWords = "(?:(?:cps|household survey|labor(?: market| force)?|labour(?: market| force)?|worker|gross) +)*(?:flows?|transitions?)";
const flowLead = new RegExp("^"+flowWords+"(?:: *(?:from +)?| +(?:of |for )?)","i");
const flowTail = new RegExp(" +"+flowWords+"$","i");
const rateLead = /^(?:(?:cps|labor(?: market)?|labour(?: market)?) +)*(?:(?:flows? +|transitions? +)?rates?|(?:transitions? +)?probabilit(?:y|ies))(?:: *| +)(?:(?:of|for) +)?(?:going +|moving +)?/i;
const rateTail = / +(?:(?:flows?|trans(?:itions?)?\.?) +)?(?:rates?|probabilit(?:y|ies)|probs?\.?|hazards?|shares?)$/i;
const jobFinding = /^(?:(?:job[ -]finding|re[ -]?employment) (?:rates?|hazards?|probabilit(?:y|ies)|probs?\.?)|(?:share|percent(?:age)?|fraction) of (?:the )?(?:unemployed|jobless)(?: people| workers)? (?:who )?(?:find (?:work|jobs?|employment|a job)|(?:become|get) employed))$/i;
const countTail = / +(?:headcounts?|counts?|levels?)$/i;
const countLead = /^(?:(?:head)?counts?|levels?|number of (?:people|workers)(?: moving)?) *(?:: *|(?:of|for) +| +)/i;
const adjustment = / +(?:s\.?a\.?|seasonally adjusted)(?: +counts?)?$/i;
const polite = /^(?:(?:can|could|would) (?:you|u|i) +|(?:please|pls|plz) +)*/i;
const verb = /^(show(?: me)?|plot|chart|graph|display|pull up|gimme|give me|compare|put|see|add|include|overlay|also plot|also show) +/i;
const tailPunctuation = /[?.!]+$/;
const dates = / +(?:from|between) +(\d{4}(?:-(?:0[1-9]|1[0-2]))?) +(?:to|through|and) +(\d{4}(?:-(?:0[1-9]|1[0-2]))?)$/i;
const since = / +since +(\d{4}(?:-(?:0[1-9]|1[0-2]))?)$/i;
const recent = / +(?:for +)?(?:the +)?(?:last|past) +(\d{1,3}) +(years?|yrs?|months?|mos?)$/i;
const connector = /\s*[&,/]\s*|\s+\+\s+| +(?:on the same chart as|side by side with|compared (?:with|to|against)|versus|v(?:s)?\.?|against|alongside|next to|with|and|plus) +/gi;

function flowCode(text) {
  text = text.replace(/^(?:from +)?\(([^()]+)\)$/,"$1");
  const terms = text.match(transition);
  if (terms) return codes[status.get(terms[1].toLowerCase())+status.get(terms[2].toLowerCase())];
  const compact = text.match(/^([EUN])[ .]*([EUN])$/i);
  return compact ? codes[(compact[1]+compact[2]).toUpperCase()] : null;
}

function flowOperand(input, rates=false) {
  let text = input.trim().replace(/^the +/i,"").replace(/ +please$/i,"").replace(adjustment,"");
  // Conditional probability notation puts the destination before the origin.
  const probability = text.match(/^pr?\(\s*([enu])\s*\|\s*([enu])\s*\)$/i);
  if (probability) return codes[(probability[2]+probability[1]).toUpperCase()]+"_rate";
  if (jobFinding.test(text)) return codes.UE+"_rate";
  const leadingRate = text.match(rateLead);
  if (leadingRate) text=text.slice(leadingRate[0].length);
  const trailingRate = text.match(rateTail);
  if (trailingRate) text=text.slice(0,trailingRate.index);
  const asCount = countTail.test(text) || countLead.test(text);
  text = text.replace(countLead,"").replace(flowLead,"").replace(/^cps +/i,"").replace(countTail,"").trim();
  const code = flowCode(text) || flowCode(text.replace(/ +(?:flows?|transitions?)$/i,"")) ||
    flowCode(text.replace(flowTail,""));
  return code && ((leadingRate || trailingRate || rates) && !asCount ? code+"_rate" : code);
}

function laborFlowRequest(input) {
  // Most prompts are unrelated. Recognize a complete flow expression rather
  // than interpreting a country, index, or term containing a two-letter code.
  if (!/(?:\b[enu]\b|\b[enu]{2}\b|\b[enu]2|\b(?:emp|unemp|nilf|nlf|oolf|lf(?:\b|2)|labor force|labour force|work|jobs?\b|a job|(?:re[ -]?)?emplo(?:yed|yment)|jobless|nonparticipat|non-participat)|[→⇒]|->)/i.test(input)) return null;
  let text=input.trim().replace(tailPunctuation,"").replace(/ +(?:please|pls|plz)$/i,"").replace(/\s+/g," ");
  text=text.replace(polite,"");
  const lead=text.match(verb);
  if (lead) text=text.slice(lead[0].length);
  if (/^compare/i.test(lead?.[1] || "")) text=text.replace(/^between +/i,"");
  let time={};
  const bounded=text.match(dates);
  const open=!bounded && text.match(since);
  const lookback=!bounded && !open && text.match(recent);
  if (bounded) {
    const end=bounded[2].length===4 ? bounded[2]+"-12" : bounded[2];
    if (bounded[1]>end) return null;
    time={period:[bounded[1],bounded[2]]};
  } else if (open) time={period:[open[1],null]};
  else if (lookback) {
    const count=Number(lookback[1]);
    if (!count) return null;
    time={months:count*(lookback[2].toLowerCase().startsWith("y") ? 12 : 1)};
  }
  const window=bounded || open || lookback;
  if (window) text=text.slice(0,window.index);
  const add=lead && /^(?:add|include|overlay|also)/i.test(lead[1]);
  const series=flowOperand(text);
  if (series) {
    if (!lead && /^[a-z]{2}$/.test(text)) return null;
    return {action:add ? "select" : "range",series:"["+series+"]",...time};
  }
  if (add) return null;
  const comparisonRates = /\b(?:rates|probabilities)\b/i.test(text.match(rateLead)?.[0] || "") ||
    /\b(?:rates|probabilities)$/i.test(text);
  const operands=text.split(connector);
  const ids=operands.map(operand=>flowOperand(operand,comparisonRates));
  if (ids.length>=2 && ids.every(Boolean) && new Set(ids).size===ids.length) {
    if (ids.length===2) return {action:"compare",series:"["+ids[0]+"]",other:"["+ids[1]+"]",...time};
    if (ids.length<=7) return {action:"briefingChart",broadTopics:ids,type:"line",...time};
  }
  return null;
}

module.exports = {laborFlowRequest};
