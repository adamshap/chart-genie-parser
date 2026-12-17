
import assert from "node:assert/strict";
import parser from "../browser-parser.mjs";

const series = "[redfin_existing_home_sales]";
const nouns = [
  "existing home sales", "existing house sales", "existing housing sales",
  "existing homes sales", "existing houses sales", "existing homes sold",
  "existing houses sold", "existing housing sold", "home resales",
  "house resales", "housing resales", "homes re-sales", "houses re-sales",
  "sales of existing homes", "sales of existing houses", "pre-owned home sales",
  "previously owned house sales", "second-hand home sales", "existing residential sales",
  "existing property sales", "exst home sales", "existing housng sales",
  "exisitng houses sales", "existing house saels", "exg home sls",
];
const starts = [
  "", "show ", "show me ", "plot ", "chart ", "graph ", "display ",
  "find ", "give me ", "pull up ", "look up ", "please show ",
  "can you plot ", "would you chart ", "I want to see ", "plt ", "shwo ",
  "add ", "include ", "overlay ",
];
const qualifiers = ["", "US ", "monthly ", "Redfin "];
const endings = ["", " data", " figures", " numbers", " nationwide"];
const requests = new Set();
let misses = 0;
for (const noun of nouns) for (const start of starts) for (const qualifier of qualifiers) for (const ending of endings) {
  const text = start + qualifier + noun + ending;
  assert.ok(!requests.has(text), text);
  requests.add(text);
  const expected = /^(?:add|include|overlay) /.test(start) ? "select" : "range";
  const command = parser.parse(text);
  if (command?.action === expected && command.series === series) continue;
  misses++;
  if (misses <= 20) console.error(text, command);
}
assert.equal(requests.size, 10_000);
assert.equal(misses, 0, "Existing home sales parser misses");

for (const [text, ids] of [
  ["show house starts vs 30 yr mortgage", ["housing_starts", "mortgage_rate_30y"]],
  ["home starts v 30yr fixed-rate mortgage from 2019-01 to 2024-12", ["housing_starts", "mortgage_rate_30y"]],
  ["show 30y mtg against housng starts", ["mortgage_rate_30y", "housing_starts"]],
  ["show houses starts vs 15 yr mortgage", ["housing_starts", "mortgage_rate_15y"]],
  ["show existing housing sales vs new home sales", ["redfin_existing_home_sales", "new_home_sales"]],
]) {
  const command = parser.parse(text);
  assert.equal(command?.action, "compare", text);
  assert.deepEqual([command.series, command.other], ids.map(id => "[" + id + "]"), text);
}
for (const text of ["new home sales", "pending home sales", "median existing home sale price", "housing inventory", "mortgage applications"]) {
  assert.notEqual(parser.parse(text)?.series, series, text);
}
console.log("Passed 10,000 existing home sales requests, five comparisons, and five unrelated-series checks.");
