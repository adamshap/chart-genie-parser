import assert from 'node:assert/strict';
import fs from 'node:fs';
import parser from '../browser-parser.mjs';
for(const lead of ['show','plot','display','graph','chart','please show']){
  const completion=parser.complete(lead,{total:1,canAverage:true});
  const choice=completion.choices.find(c=>c.endsWith('historical averages'));
  assert.ok(choice,lead);
  assert.match(choice,/ historical averages$/);
  assert.equal(parser.parse(choice).action,'selectedAverages',choice);
  assert.ok(completion.suffix.startsWith(' '),lead);
  assert.ok(!completion.choices.some(c=>/these (two|three|four|five) series/.test(c)),lead);
  assert.ok(!parser.complete(lead,{total:1,canAverage:false}).choices.some(c=>/averages/.test(c)),lead);
}
for(const text of ['show bond premium','show excess bond premium','bond risk premium','plot GZ EBP','add bond premium'])
  assert.equal(parser.parse(text).series,'[excess_bond_premium]',text);
for(const text of ['show OER','look up OER','plot CPI OER'])
  assert.equal(parser.parse(text).series,'[cpi_oer]',text);
assert.equal(parser.parse('show SandP 500 CAPE').series,'[shiller_cape]');
assert.equal(parser.parse('show CBO full employment jobless rate').series,'[nrou]');
assert.equal(parser.parse('show historical average').action,'showRemovedComponent');
assert.equal(parser.parse('show US trade balance excluding gold and excess oil exports').other,'[trade_balance_ex_gold_oil]');
assert.equal(parser.parse('show the trade balance').tradeGoldPrompt,true);
assert.equal(parser.parse('Producer prices · Final demand energy · 12-month change').series,'[ppi_energy_yoy]');
// Catch newly published finance data that was never added to canonical metadata.
const root=process.env.CHART_GENIE_DASHBOARD;
if(root){
  const {series}=JSON.parse(fs.readFileSync(root+'/financial-data.json','utf8'));
  for(const row of series){
    const command=parser.parse('show '+row.name);
    assert.ok(command?.series==='['+row.id+']'||command?.candidates?.includes(row.id)||(row.id.startsWith('trade_balance_ex_gold')&&command?.action==='compare'&&command.series==='[bopgstb]'&&command.other==='['+row.id+']'),row.id+': '+JSON.stringify(command));
  }
}
console.log('Finance catalog, bond premiums and executable contextual completions passed.');

for(const text of ["but what","but what!","what","show","add"])assert.equal(parser.parse(text).action,"clarifyChartEdit",text);

assert.ok(!parser.complete('make',{shades:[]}).choices.includes('Make the COVID shading dark blue'));
assert.ok(parser.complete('make',{shades:['COVID']}).choices.includes('Make the COVID shading dark blue'));
assert.ok(!parser.complete('add Mich',{canAddSeries:false}).choices.some(choice=>/Michigan/.test(choice)));
assert.ok(parser.complete('add Mich',{canAddSeries:true}).choices.length>0);
assert.ok(parser.complete('add recession',{canAddSeries:false}).choices.length>0);

assert.equal(parser.parse('plot term reverse repo').series,'[rrptmtsyd]');
assert.equal(parser.parse('put job openings').series,'[jtsjol]');
for(const text of ['compare core PCE contributions','make core PCE with its contributions','compare CPI by category'])
  assert.equal(parser.parse(text).action,'contributions',text);
assert.deepEqual(parser.parse('LFP of Women \u00b7 High school, no college').groups,['women with high school no college']);
assert.equal(parser.sourceOperand('detrend inflation using a linear trend'),'inflation');
assert.ok(parser.complete('normalize series to Jan').choices.every(choice=>!choice.endsWith('January ')));
