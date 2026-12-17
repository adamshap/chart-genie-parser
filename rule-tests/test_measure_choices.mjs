import assert from "node:assert/strict";
import parser from "../browser-parser.mjs";

for (const [term,cpi,pce] of [
  ["shelter inflation","cpi_shelter","pce_detail_price_153"],
  ["OER inflation","cpi_oer","pce_detail_price_160"]
]) {
  for (const suffix of [""," 6-month annualized"]) {
    const request=parser.parse(term+suffix);
    assert.equal(request.action,"catalogSeriesChoice");
    assert.deepEqual(request.candidates,[cpi,pce]);
    for (const [prefix,id] of [["CPI",cpi],["PCE",pce]]) {
      const explicit=parser.parse(prefix+" "+term+suffix);
      assert.equal(explicit.series,"["+id+"]");
      assert.equal(explicit.action,suffix ? "periodGrowth" : "range");
      if (suffix) assert.ok(explicit.annualize && explicit.window===6);
    }
  }
}
assert.equal(parser.parse("show CPI vs shelter inflation").action,"catalogSeriesChoice");
assert.deepEqual(parser.parse("show [housing] since 2015"),
  {action:"range",series:"[housing]",period:["2015",null]});
assert.deepEqual(parser.parse("put GDP and CPI on the same chart since 2017"),
  {action:"compare",series:"[real_gdp]",other:"[cpi]",period:["2017",null]});
assert.equal(parser.parse("6-month treasury bill").series,"[treasury_6m]");
