// Everyday chart wording that once failed or reached the wrong command.
import assert from "node:assert/strict";
import parser from "../browser-parser.mjs";

const parse = text => {
  const command = parser.parse(text);
  return command && Object.fromEntries(Object.entries(command).filter(([, value]) => value !== undefined));
};
for (const text of ["make it year over year", "Make this yoy please", "switch it to y/y", "change everything to year-over-year"])
  assert.equal(parse(text)?.growth ?? parse(text)?.rate, "year", text);
assert.notEqual(parse("make it year over year")?.action, "reorderStack");
assert.equal(parse("make it m/m")?.rate, "monthly");

for (const text of ["zoom in on 2021 to 2023", "zoom to 2021-2023", "zoom into 2021 through 2023"])
  assert.deepEqual(parse(text), { action: "range", period: ["2021", "2023"] }, text);
assert.equal(parse("zoom in on the last 5 years")?.years, "5");
assert.equal(parse("zoom out to 2014")?.keepEnd, true);

for (const [text, window] of [["3 month average", 3], ["three month avg", 3], ["add a 6 month average", 6]])
  assert.deepEqual(parse(text), { action: "overlay", kind: "rolling", frequency: "month", window }, text);
assert.equal(parse("4 quarter average")?.frequency, "quarter");

for (const text of ["log scale", "use a log scale", "in logs", "take logs", "log axis"])
  assert.equal(parse(text)?.kind, "log", text);

assert.deepEqual([parse("beveridge curve")?.series, parse("beveridge curve")?.other], ["[jtsjor]", "[unrate]"]);
assert.deepEqual([parse("phillips curve")?.series, parse("phillips curve")?.other], ["[core]", "[unrate]"]);
assert.deepEqual(parse("show the phillips curve since 1990")?.period, ["1990", null]);
assert.equal(parse("wage phillips curve")?.series, "[ces0500000003]");

assert.deepEqual(parse("inflation in the 1970s")?.period, ["1970", "1979"]);
assert.deepEqual(parse("headline cpi 1970s")?.period, ["1970", "1979"]);
assert.deepEqual(parse("show the 1990s")?.period, ["1990", "1999"]);
assert.deepEqual(parse("unemployment in the 2020s")?.period, ["2020", null]);
assert.equal(parse('label it "1970s"')?.action, "labelSeries");

assert.deepEqual(parser.split("headline vs core pce indexed to 2020"), ["headline vs core pce", "index to 100 in 2020"]);
assert.deepEqual(parser.split("show CPI rebased to Jan 2019"), ["show CPI", "index to 100 in Jan 2019"]);
assert.deepEqual(parser.split("index to 100 in 2020"), ["index to 100 in 2020"]);

for (const [text, id] of [["gini coefficient", "household_income_gini"], ["interest payments on the debt", "federal_net_interest"],
  ["net worth of households", "fl152090005"]])
  assert.equal(parse(text)?.series, "[" + id + "]", text);
const rewrite = parser.rewrite;
for (const [text, expected] of [["yoy change", "12 month change"], ["change from a year ago", "12 month change"],
  ["monthly change", "1 month change"], ["show the change", "change it"], ["change", "change it"], ["in levels", "change to levels"],
  ["show the level", "change to levels"], ["replace with core cpi", "swap to core cpi"],
  ["inflation since covid", "inflation since 2020"], ["show only since covid", "show since 2020"],
  ["unemployment during the great recession", "unemployment from 2007 to 2009"],
  ["jobless rate since the great recession", "jobless rate since 2007"], ["inflation during covid", "inflation from 2020 to 2021"],
  ["is unemployment rising", "show unemployment over the last 3 years"],
  ["black vs white unemployment", "black unemployment rate vs white unemployment rate"],
  ["spread between 10 year and 3 month", "10 year minus 3 month"], ["10 year minus 2 year", "10 year minus 2 year"], ["UR HS-only since 2020", "UR HS-only since 2020"],
  ["10y minus fed funds", "10 year treasury yield minus fed funds rate"],
  
  ["cpi less shelter", "cpi less shelter"], ["pce less food and energy", "pce less food and energy"],
  ["label it \"since covid\"", "label it \"since covid\""], ["show core pce", "show core pce"]])
  assert.equal(rewrite(text), expected, text);
// Submission uses split(), while direct edits pass through resolveWording.
for (const [text,operation] of [
  ["payrolls indexed to February 2020","index"],["real GDP indexed to 2019=100","index"],
  ["what was core PCE in December 2023","reading"],["What's the latest value?","latest"],
  ["is the labor market cooling","choice"],["prime-age participation women","choice"],
  ["unemployment rate monthly change","points"],["add the 10 year","addTen"],
  ["real terms","real"],["show the spread instead","gap"],["as a rate","rates"],
  ["unemployment in Texas","plot"],["Ohio unemployment rate","plot"],
  ["GDP in China","decline"],["who is the Fed chair?","decline"],
  ["case-shiller home price index","decline"],["potential GDP","plot"]
]) {
  assert.deepEqual(parser.split(text),[text],text);
  assert.equal(parser.resolveWording(text).operation,operation,text);
  assert.equal(parse(text).operation,operation,text);
}
for (const text of ["GDP relative to potential GDP","10-year breakeven inflation",
  "federal funds target midpoint","New York Fed inflation expectations","Texas oil prices",
  'title it "potential GDP"',"Atlanta Fed wage tracker for job switchers"])
  assert.notEqual(parse(text)?.action,"guidedChart",text);
assert.equal(parse("coffee prices").series,"[commodity_coffee]");
assert.equal(parse("average price of coffee").id,"apu0000717311");
assert.deepEqual(parse("make a chart showing retail sales and industrial production").ids,
  ["real_retail","industrial_production"]);
for (const q of ["Washington, D.C. unemployment rate","CA, NY, and TX unemployment rates"])
  assert.deepEqual(parser.split(q),[q]);
assert.equal(parse("unemployment in").operation,"states");
assert.equal(parse("unemployment in IN").id,"laus_in");
assert.equal(parse("Washington, D.C. unemployment rate").id,"laus_dc");
assert.deepEqual(parse("CA, NY, and TX unemployment rates").ids,["laus_ca","laus_ny","laus_tx"]);
assert.equal(parse("TOTALSA").id,"vehicle_sales");
assert.equal(parse("TOTALSL").series,"[totalsl]");
assert.equal(parse("POPTHM").id,"total_population");
for (const q of ["plot ALUR between 2001 and 2002","ALUR 2001 through 2002 please",
    "chart ALUR for 2001 to 2002","ALUR 2001-2002","ALUR from 2001 until 2002"]) {
  assert.equal(parse(q).id,"laus_al",q);
  assert.deepEqual(parse(q).period,["2001","2002"],q);
}
console.log("Everyday phrasing checks passed.");
