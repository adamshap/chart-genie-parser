import grammar from "./chart-commands.cjs";
import finance from "./financial-interpret.cjs";
const { catalog } = finance;

const aliases = {
  civpart: ["LFP", "LFPR"],
  ...finance.michiganSurveyNames,
  core: ["core PCE"], headline: ["headline PCE"], cpi: ["headline CPI"],
  trimmed_mean: ["Dallas Fed trimmed mean"], dallas: ["Dallas Fed trimmed mean"],
  trimmed: ["Dallas Fed trimmed mean"],
};
const rows = catalog.map(({ id, labels, rates }) => ({
  id, rates, labels: [...new Set([...aliases[id] || [], ...labels])],
}));
const dallas = rows.find(row => row.labels.some(name => /trimmed mean/i.test(name) && /dallas/i.test(name)))
  || rows.find(row => /dallas|trimmed.*pce|pce.*trimmed/i.test(row.id));
if (dallas && !dallas.labels.includes("Dallas Fed trimmed mean")) dallas.labels.unshift("Dallas Fed trimmed mean");
const lower = value => value.toLowerCase();
const searchable = rows.flatMap(row => row.labels.map(label => ({ label, key: lower(label), row })));
const index = new Map(searchable.map(item => [item.key, item.row]));
for (const row of rows) index.set("[" + row.id + "]", row);
export { rows, index };

// Keep reverse ISMI aliases out of ordinary CPI and PCE suggestions.
const ismiRows=rows.filter(row=>/^ismi(?:_|$)/.test(row.id));
const ordinaryLabels=searchable.filter(({row,label})=>!ismiRows.includes(row) || label===row.labels[0]);

function ratesFor(text) {
  const row = index.get(lower(grammar.seriesQuery(text).name));
  return row?.rates || [];
}

const limitedStrings = values => Array.isArray(values) ? values.slice(0, 8)
  .filter(value => typeof value === "string" && value.length <= 140) : [];

function contextualCompletions(typed, context) {
  const window = grammar.dateOnlySuggestions(typed) ?? grammar.recentWindowSuggestions(typed);
  if (window) return window.map(choice => choice.value);
  const stack = grammar.stackOrderOperand(typed);
  if (stack && context.stack.length > 1) {
    const parts = stack.names.split(/,\s*|\s+and\s+/i);
    const partial = lower(parts.pop().trim());
    const used = new Set(parts.map(value => lower(value.trim())));
    const prefix = stack.prefix + (parts.length ? parts.join(", ") + ", " : "");
    return context.stack.filter(label => lower(label).startsWith(partial) && !used.has(lower(label)))
      .map(label => prefix + label);
  }
  const removed = typed.match(/^((?:add(?: back)?|include|show(?: me)?|overlay|plot) (?:the(?: |$))?)/i);
  if (removed && context.removed.length) {
    const choices = context.removed.map(label => removed[1].trimEnd() + " " + label).filter(choice => lower(choice).startsWith(lower(typed)));
    if (choices.length) return choices;
  }
  const collective = grammar.plottedFormatSuggestions(typed, () => ({ total: context.total, rates: context.rates }));
  if (collective) return collective;
  const housing = grammar.viewOperand(typed)?.operand.match(/^(.+?) (?:in|as)(?: (l\w*)?)?$/i);
  if (housing && grammar.housingSeriesKey(housing[1]))
    return [typed + (housing[2] || /\s$/.test(typed) ? "" : " ") + "levels".slice(housing[2]?.length || 0)];
  const demographic = grammar.demographicOperand(typed);
  if (demographic?.sector) {
    const partial = lower(demographic.sector);
    const groups = grammar.demographicGroups.flatMap(([key, label, names]) => [key === "black" ? "Black" : label, ...names]).sort((a,b)=>a.length-b.length);
    const names = [...new Set(groups.filter(name => lower(name).startsWith(partial)))];
    if (names.length) return names.map(name => demographic.prefix + name);
  }
  const cyclical = grammar.cyclicalPceSuggestions(typed);
  if (cyclical.length) return cyclical;
  const industry = grammar.industryCompletionOperand(typed);
  if (industry?.sector?.trim()) {
    const partial = lower(industry.sector.trim());
    const names = [...grammar.industrySearchNames.keys()].filter(name => name.startsWith(partial));
    if (names.length) return names.map(name => industry.prefix + name);
  }
  const detrend = typed.match(/^((?:detrend .+?|.*\bdetrended .+?) using)(?: +(.*))?$/i);
  if (detrend) {
    const prefix = detrend[1] + " ";
    return grammar.detrendMethods.filter(method => lower(method).startsWith(lower(detrend[2] || "")))
      .map(method => prefix + method);
  }
  const anchored = grammar.anchoredOperand(typed);
  if (anchored?.[2]?.trim()) {
    const [_, prefix, partial] = anchored;
    const names = ["supercore", "core PCE", "headline PCE", "Dallas Fed trimmed mean"]
      .filter(label => lower(label).startsWith(lower(partial.trim())));
    if (names.length) return names.map(label => prefix + label + " since START");
  }
  const view = grammar.viewOperand(typed);
  if (view?.operand && /^perm/i.test(view.operand))
    return [view.lead + "permits", view.lead + "permits in levels"];
  const percentile = typed.match(/^((?:show(?: me)?|plot|compare|chart|give me|add|include|append|overlay) (?:the )?)(\d{1,2}.*)$/i);
  if (percentile) {
    const choices = ["10th", "25th", "50th", "75th", "90th"].map(value => value + " percentile of weekly earnings")
      .filter(value => value.startsWith(lower(percentile[2])));
    if (choices.length) return choices.map(value => percentile[1] + value);
  }
  return null;
}

export function complete(text, context = {}) {
  const chain = text.match(/^.*(?:;|\bthen\b)\s*/i)?.[0] || "";
  const remainder = text.slice(chain.length).trimStart();
  const prefix = chain + grammar.replacementPrefix(remainder);
  const typed = text.slice(prefix.length).trimStart();
  if (!typed.trim()) return { suffix: "", choices: [], prefix };
  const viewLead=grammar.viewOperand(typed);
  const separate=choice=>viewLead && !viewLead.operand && !/\s$/.test(viewLead.lead) && choice.startsWith(viewLead.lead) && /[a-z]/i.test(choice[viewLead.lead.length]||"")
    ? viewLead.lead+" "+choice.slice(viewLead.lead.length) : choice;
  const averageChoices=new Set(grammar.selectedAverageSuggestions(typed).map(separate));
  const unfinishedMonth=choice=>/\b(?:normalize|normalise|rebase)\b.*\b(?:January|February|March|April|May|June|July|August|September|October|November|December) $/i.test(choice)
    ? choice+'YEAR' : choice;
  const available=choices=>choices.map(separate).map(unfinishedMonth).filter(choice=>{
    const addition=choice.match(/^(?:add|include|overlay) (?:the )?(.+)$/i);
    if(context.canAddSeries===false && addition && index.has(lower(addition[1].trim())))return false;
    if(Array.isArray(context.shades) && /shad(?:e|ing)/i.test(choice)){
      const edit=grammar.parse(choice);
      if(['recolorShading','renameShading'].includes(edit?.action)){
        const key=value=>lower(value||'').replace(/[^a-z0-9]+/g,' ').trim();
        if(!context.shades.some(label=>!edit.label || key(label)===key(edit.label)))return false;
      }
    }
    if(!averageChoices.has(choice))return true;
    if(context.canAverage===false)return false;
    const count=choice.match(/\b(?:these|those) (two|three|four|five) series\b/i);
    return !count||!Number.isInteger(context.total)||({two:2,three:3,four:4,five:5}[count[1].toLowerCase()]===context.total);
  });

  const contextual = contextualCompletions(typed, {
    total: Number.isInteger(context.total) ? context.total : 0,
    rates: limitedStrings(context.rates), stack: limitedStrings(context.stack), removed: limitedStrings(context.removed),
  });
  if (contextual) {const choices=available(contextual);return { suffix: grammar.inlineSuffix(typed, choices), choices: choices.slice(0, 8), prefix };}

  const rateLimits = grammar.yAxisLimitSuggestions(typed);
  if (rateLimits) return { suffix: grammar.inlineSuffix(typed, rateLimits), choices: rateLimits, prefix };

  const pair = grammar.comparisonOperand(typed);
  const view = grammar.viewOperand(typed);
  const additive = typed.match(/^((?:add|include|overlay|put) (?:the )?)(.+)$/i);
  const lead = pair?.[0] || view?.lead || additive?.[1] || "";
  const operand = pair?.[1] || view?.operand || additive?.[2] || typed;
  const start = lower(operand.trim());
  // The general ADP query should show both jobs and pay before age cohorts.
  if (/^adp(?: |$)/.test(start)) {
    const featured=["ner_pulse","adp_worker_type_all_workers_gross","adp_worker_type_job_stayers_gross",
      "adp_worker_type_job_changers_gross","adp_worker_type_all_workers_base"];
    const options=featured.flatMap(id=>{
      const row=index.get("["+id+"]");
      if (!row) return [];
      const shortcuts=id==="ner_pulse" ? ["ADP jobs","ADP employment","ADP payrolls","ADP job change","ADP weekly jobs","ADP NER Pulse"] :
        id==="adp_worker_type_all_workers_gross" ? ["ADP wages","ADP pay growth"] : [];
      const label=[row.labels[0],...shortcuts].find(name=>lower(name).startsWith(start));
      return label ? [label] : [];
    });
    if (options.length) {
      const choices=available(options.map(label=>lead+label));
      return {suffix:grammar.inlineSuffix(typed,choices),choices,prefix};
    }
  }
  const nasdaqOptions=[
    {name:"Nasdaq Composite",aliases:["nasdaq composite","ixic"]},
    {name:"Nasdaq-100",aliases:["nasdaq-100","nasdaq 100","nasdaq100","ndx"]}
  ];
  if (/^(?:nas|ixic|ndx)/.test(start)) {
    const choices=nasdaqOptions.filter(option=>option.aliases.some(alias=>alias.startsWith(start)))
      .map(option=>lead+option.name);
    if (choices.length) return {suffix:grammar.inlineSuffix(typed,choices),choices,prefix};
  }
  const surveyMatches=start && /^(?:mic|umi|university of mich|u mich|u of m)/.test(start)
    ? Object.values(finance.michiganSurveyNames).flatMap(labels=>labels.find(label=>lower(label).startsWith(start)) || [])
    : [];
  // Show each ISMI measure before its alternate phrasings fill the eight slots.
  const ismiMatches=/\b(?:is|inflation (?:sh|mo))|^(?:cpi|pce) core/.test(start)
    ? ismiRows.flatMap(row=>row.labels.find(label=>lower(label).startsWith(start)) || [])
    : [];
  const labelsMatchingStart=ismiMatches.length ? ismiMatches : surveyMatches.length ? surveyMatches : start
    ? ordinaryLabels.filter(({key})=>key.startsWith(start)).slice(0,8).map(({label})=>label) : [];
  const matches = labelsMatchingStart.slice(0, 8)
    .map(label => (lead || (operand !== typed ? typed.slice(0, typed.indexOf(operand)) : "")) + label);
  const event = grammar.parse(typed);
  const labels = event?.action === "event" && !event.label && grammar.eventPeriod(event.date) ? [typed + " labeled "]
    : event?.action === "shade" && !event.label && grammar.shadePeriod(event.dates) ? [typed + " and label it "] : [];
  const requests = pair
    ? grammar.seriesRequestSuggestions("Show " + operand, name => index.has(lower(name)), true, ratesFor)
      .map(choice => lead + choice.slice(5))
    : grammar.seriesRequestSuggestions(typed, name => index.has(lower(name)), false, ratesFor);
  const continuations = [
    ...labels, ...(grammar.dateOnlySuggestions(typed) || []).map(choice => choice.value),
    ...grammar.selectedAverageSuggestions(typed), ...grammar.selectedGapSuggestions(typed, context.hasGap === true),
    ...grammar.anchoredSuggestions(typed), ...grammar.contributionSuggestions(typed, context.view === "activity" ? "gdp" : "pce"),
    ...grammar.predictivePhrases(typed, ratesFor), ...requests,
  ];
  const choices = available([...new Set([...matches, ...continuations, ...grammar.starterSuggestions(typed), ...grammar.suggest(typed)])]);
  return { suffix: grammar.inlineSuffix(typed, choices), choices: choices.slice(0, 8), prefix };
}
