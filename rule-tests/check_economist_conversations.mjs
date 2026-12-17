import assert from 'node:assert/strict';
import {writeFileSync, appendFileSync} from 'node:fs';
import parser from '../browser-parser.mjs';
import grammar from '../chart-commands.cjs';
import names from '../series-names.cjs';

const topics = {
  labor: [
    ['unrate','unemployment rate','jobless rate','unemploymnt rate'],
    ['civpart','LFPR','labor force participation rate','LFP'],
    ['payems_change','NFP','payroll gains','nonfarm payroll growth'],
    ['ces0500000003','AHE','average hourly earnings','hourly earnings'],
    ['jtsjol','open jobs','job openings','open jbos'],
    ['jtsqur','JOLTS quits rate','quits rate','quitz rate'],
    ['lns17100000_rate','U to E rate','job finding rate','UE rate'],
    ['icsa','initial claims','initial jobless claims','initial unemployment claims'],
  ],
  inflation: [
    ['core','core PCE','core PCE inflation','core PEC'],
    ['headline','headline PCE','headline PCE inflation','headline PEC'],
    ['cpi','CPI','headline CPI','C.P.I.'],
    ['core_cpi','core CPI','core CPI inflation','core cpi infaltion'],
    ['cpi_shelter','CPI shelter','shelter CPI','sheltr cpi'],
    ['cpi_energy','CPI energy','energy CPI','energy C.P.I.'],
    ['ppi','PPI','producer price index','P.P.I.'],
    ['commodity_wti','WTI','WTI crude oil','wti olie'],
  ],
  markets: [
    ['treasury_2y','2y Treasury yield','2-year Treasury yield','2y Tsy'],
    ['treasury_10y','10y yield','10-year Treasury yield','10y Tsy'],
    ['effective_fed_funds','fed funds rate','effective federal funds rate','fed fnuds'],
    ['commodity_brent','Brent','Brent crude oil','Brent oil'],
    ['dtwexbgs','broad US dollar index','nominal broad U.S. dollar index','dollar index'],
    ['mortgage_rate_30y','30-year mortgage rate','30-year fixed mortgage rate','30y mtg rate'],
    ['nfci','NFCI','Chicago Fed financial conditions','financial condtions index'],
    ['gz_credit_spread','GZ credit spread','Gilchrist-Zakrajsek spread','GZ spread'],
  ],
};
const comparisons = [
  (a,b)=>`${a} vs ${b}`, (a,b)=>`compare ${a} and ${b}`, (a,b)=>`plot ${a} versus ${b}`,
  (a,b)=>`shwo ${a} vesrus ${b}`, (a,b)=>`cmp ${a} v ${b}`, (a,b)=>`chart ${a} alongside ${b}`,
  (a,b)=>`plot ${a} aginst ${b}`, (a,b)=>`show ${a} against ${b}`,
];
const adds = [
  a=>`add ${a}`, a=>`overlay ${a} as a line`, a=>`also plot ${a}`, a=>`and ${a}`,
  a=>`${a} too`, a=>`put ${a} on this chart`, a=>`ad ${a} to the chart`,
];
const axes = [
  [a=>`put ${a} on RHS`,'right'], [a=>`move ${a} to the right axis`,'right'],
  [a=>`put ${a} on the right axs`,'right'], [a=>`move ${a} to the left axis`,'left'],
  [a=>`put ${a} on LHS`,'left'],
];
const positions = [
  ['put the last line on the right axis','right',2],
  ['second line on the right axis','right',1],
  ['put last line on right axs','right',2],
  ['move the first series to the left axis','left',0],
];
const periods = [
  ['last 5 years',60],['past 12m',12],['just show the last 3 years',36],
  ['last 10 yrs',120],['last 8 quarters',24],['keep just the last 4 years',48],
  ['last 2y',24],['only last 36 months',36],
];
const clarification = ['make this a scatter','make this a scater','scatter these series','turn this into a scatter plot'];
const smooth = [
  ['add a 4m centered avg',4],['5m cntrd ma',5],
  ['add a 6-month centerd moving avg',6],['overlay a 7 month centered moving average',7],
];
const leads = ['', 'pls ', 'please '];
const endings = ['', '?', ' please'];
const cache = new Map();
const normalize = value => String(value || '').toLowerCase().trim();
const byLabel = new Map();
for (const list of Object.values(topics)) for (const [id,label,alias] of list) {
  for (const word of [label,alias]) byLabel.set(normalize(word),id);
}
function resolve(value) {
  const id = typeof value === 'string' && /^\[([^\]]+)\]$/.exec(value)?.[1];
  if (id) return id.toLowerCase();
  if (byLabel.has(normalize(value))) return byLabel.get(normalize(value));
  return /^\[([^\]]+)\]$/.exec(names.lookup(String(value || ''))?.series || '')?.[1];
}
function analyze(request) {
  if (!cache.has(request)) {
    const parts = parser.split(request);
    const command = parts.length === 1 ? parser.parse(parts[0]) : null;
    const intent = grammar.chartRequestIntent(command, parts[0]);
    cache.set(request,{command,intent});
  }
  return cache.get(request);
}
const [countArg,output,seedArg] = process.argv.slice(2);
const count = Number(countArg);
assert(Number.isSafeInteger(count) && count > 0 && count % 4 === 0 && output,
  'Supply a positive query count divisible by four, an output path and an optional seed');
let seed = Number(seedArg || 19331) >>> 0;
assert(seed > 0);
function pick(list) {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  return list[(seed >>> 0) % list.length];
}
const decorate = text => pick(leads) + text + pick(endings);
const domains = Object.keys(topics);
const report = {queries:count, conversations:count/4, complete:0, correct:0, clarifications:0, misses:0,
  typoTurns:0, shorthandTurns:0, distinctUtterances:0, failureGroups:{}, byDomain:{}};
for (const domain of domains) report.byDomain[domain]={correct:0,clarifications:0,misses:0};
function score(domain,kind,history,request,expected,valid,clarifies=false) {
  const outcome = !valid ? 'misses' : clarifies ? 'clarifications' : 'correct';
  report[outcome]++;
  report.byDomain[domain][outcome]++;
  if (/\b(?:shwo|vesrus|aginst|unemploymnt|jbos|quitz|pec|sheltr|infaltion|olie|fnuds|condtions|axs|scater|centerd)\b/i.test(request)) report.typoTurns++;
  if (/\b(?:lfp|lfpr|nfp|ahe|ue|pce|cpi|ppi|wti|tsy|rhs|lhs|mtg|nfci|gz|cntrd|ma|\d+[my])\b/i.test(request)) report.shorthandTurns++;
  if (!valid) {
    const parsed = analyze(request);
    const key = `${domain} / ${kind} / ${parsed.command?.action || 'unparsed'}`;
    const group = report.failureGroups[key] ??= {count:0, examples:[]};
    group.count++;
    if (group.examples.length < 7 && !group.examples.some(example=>example.request===request))
      group.examples.push({request,history:[...history],expected,...parsed});
  }
  history.push(request);
  return valid;
}
for (let i=0; i<report.conversations; i++) {
  const domain = domains[i % domains.length];
  const local = topics[domain];
  const secondPool = i % 5 ? local : topics[pick(domains)];
  const first = pick(local);
  const second = pick(secondPool.filter(([id])=>id !== first[0]));
  const thirdPool = i % 4 ? local : topics[pick(domains)];
  const third = pick(thirdPool.filter(([id])=>id !== first[0] && id !== second[0]));
  const describe = topic => pick(topic.slice(1));
  const history = [];
  const pair = [first[0],second[0]];
  const chart = [...pair,third[0]];
  const start = decorate(pick(comparisons)(describe(first),describe(second)));
  const {command:initial,intent:initialIntent} = analyze(start);
  const operands = initial?.comparisonOperands?.map(operand=>operand.series) || [initial?.series,initial?.other];
  let complete = score(domain,'initial comparison',history,start,pair,initial?.action==='compare' &&
    initialIntent==='replace' && operands.length===2 && operands.every((value,index)=>resolve(value)===pair[index]));

  const add = decorate(pick(adds)(describe(third)));
  const {command:addition,intent:addIntent} = analyze(add);
  const after = grammar.chartSelectionAfter(addIntent,pair,[resolve(addition?.series)]);
  complete = score(domain,'add series',history,add,chart,['select','addChartSeries'].includes(addition?.action) &&
    after.length===3 && after.every((id,index)=>id===chart[index])) && complete;

  const topic = pick([first,second,third]);
  const [axisText,side,position] = Math.floor(i / 3) % 3 ?
    (()=>{const [make,side]=pick(axes);return [make(describe(topic)),side];})() : pick(positions);
  const axis = decorate(axisText);
  const {command:movement} = analyze(axis);
  const target = position==null ? resolve(movement?.series)===topic[0] :
    grammar.plottedPosition(movement?.series,chart.length)===position;
  complete = score(domain,'axis edit',history,axis,{side,target:position ?? topic[0]},
    movement?.action==='axis' && movement.axis===side && target) && complete;

  const plan = i % 10;
  if (plan < 6) {
    const [wording,months] = pick(periods);
    const request = decorate(wording);
    const {command,intent} = analyze(request);
    complete = score(domain,'date edit',history,request,{months},command?.action==='range' &&
      intent==='edit' && !command.series && (Number(command.months)||Number(command.years)*12)===months) && complete;
  } else if (plan < 9) {
    const [wording,window] = pick(smooth);
    const request = decorate(wording);
    const {command} = analyze(request);
    complete = score(domain,'moving average',history,request,{window},command?.action==='overlay' &&
      command.kind==='centered' && command.frequency==='month' && command.window===window && !command.series) && complete;
  } else {
    const request = decorate(pick(clarification));
    const {command} = analyze(request);
    complete = score(domain,'scatter clarification',history,request,{askForXAxis:true},
      command?.action==='scatterPlot' && !command.x && !command.y && chart.length===3,true) && complete;
  }
  if (complete) report.complete++;
}
report.distinctUtterances = cache.size;
assert.equal(report.correct+report.clarifications+report.misses,count);
writeFileSync(output,JSON.stringify(report,null,2)+'\n');
const summary = `Economist replay: ${count} query evaluations, ${report.distinctUtterances} distinct texts, ${report.correct} correct, ${report.clarifications} appropriate clarifications, ${report.misses} misses.`;
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary+'\n');
if (report.misses) process.exitCode=1;
