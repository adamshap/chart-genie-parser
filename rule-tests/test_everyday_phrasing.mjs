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
console.log("Everyday phrasing checks passed.");
