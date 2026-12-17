"use strict";

const assert = require("node:assert/strict");
const { parse, chartRequestIntent, chartSelectionAfter } = require("../chart-commands.cjs");

const limit = Number(process.argv[2] || 5_000_000);
assert(Number.isSafeInteger(limit) && limit > 0);

function command(text, expected) {
  const parsed = parse(text);
  for (const [key, value] of Object.entries(expected)) assert.deepEqual(parsed?.[key], value, text);
  return { text, parsed, intent: chartRequestIntent(parsed, text) };
}

const categories = ["housing", "core goods", "supercore"];
const priceIndexes = [
  ["PCE", "air transportation"], ["PCE", "dental services"], ["PCE", "housing and utilities"],
  ["PCE", "new motor vehicles"], ["PCE", "gasoline and other motor fuel"],
  ["CPI", "gasoline"], ["CPI", "food at home"], ["CPI", "rent"], ["CPI", "medical care"],
];
const exclusions = ["housing", "health care", "housing and health care", "transportation services",
  "financial services and insurance", "housing and financial services and insurance"];
const pairs = [
  ["core PCE", "core CPI"], ["core goods inflation", "supercore PCE"],
  ["services inflation", "goods inflation"], ["cyclical PCE", "acyclical PCE"],
  ["supply-driven PCE", "demand-driven PCE"], ["rent inflation", "used car prices"],
];

function initialRequests() {
  const families = { stacks: [], subsets: [], exclusions: [], indexes: [], comparisons: [], deviations: [] };
  for (const [aggregate, target] of [
    ["headline PCE", "headline"], ["core PCE", "core"], ["headline CPI", "cpiHeadline"], ["core CPI", "cpiCore"],
  ]) {
    for (const lead of ["Plot a stacked bar chart of contributions to", "Show the contributions to", "What drove"])
      families.stacks.push((period) => command(lead + " " + aggregate + window(period), { action: "contributions", target, period }));
    families.stacks.push((period) => command("Show the contributions to " + aggregate + " with " + aggregate +
      " overlaid as a line" + window(period), { action: "contributions", target, overlaySeries: aggregate, period }));
    for (let a = 0; a < categories.length; a++) for (let b = a + 1; b < categories.length; b++) {
      const component = categories[a] + " and " + categories[b];
      families.subsets.push((period) => command("How much did " + component + " contribute to " + aggregate +
        window(period) + "?", { action: "contributions", target, component, period }));
    }
  }
  for (const [aggregate, basis] of [["PCE", "headline"], ["core PCE", "core"]])
    for (const exclude of exclusions) for (const connector of ["excluding", "without", "less"])
      families.exclusions.push((period) => command("Plot " + aggregate + " " + connector + " " + exclude +
        window(period), { action: "pceBasket", basis, exclude, addToChart: false, period }));
  for (const [kind, category] of priceIndexes) for (const verb of ["Show", "Plot", "Graph"])
    families.indexes.push((period) => command(verb + " the " + kind + " price index for " + category +
      window(period), { action: "categoryPriceIndex", kind, category, period }));
  for (const [series, other] of pairs) for (const verb of ["Plot", "Compare", "Show"])
    for (const relation of ["against", "versus", "alongside"])
      families.comparisons.push((period) => command(verb + " " + series + " " + relation + " " + other +
        window(period), series === "cyclical PCE"
          ? { action: "cyclicalPceChoice", series: "cyclical", other: "acyclical", period }
          : { action: "compare", series, other, period }));
  for (const series of [...new Set(pairs.flat())])
    for (const name of ["average", "mean", "avg"])
      families.deviations.push((period) => command("Show " + series + " relative to its " + period.join(" to ") +
        " " + name, { action: "overlay", kind: "relative", series, period }));
  return families;
}

function window(period) {
  return " from " + period.join(" to ");
}

function followups(family) {
  const requests = [
    command("Make all series dashed", { action: "styleAll", line: "dashed" }),
    command("Show the last 5 years", { action: "range", years: "5" }),
    command("Undo", { action: "undoChart" }),
    command("Make all series lines", { action: "styleAll", type: "line" }),
    command("Start the y-axis at 0", { action: "yAxisBounds", min: 0 }),
    { ...command("Add the 2% target", { action: "referenceLine", level: 2 }), expectedIntent: "add" },
  ];
  if (family === "deviations")
    requests.push(command("Add the historical average", { action: "showRemovedComponent", component: "average" }));
  if (family === "stacks" || family === "subsets")
    requests.push(command("Stack these series", { action: "stackPlotted", enabled: true }));
  if (family === "stacks") requests.push(command("Put housing on top", { action: "reorderStack", series: "housing", position: -1 }));
  if (family === "comparisons") requests.push(
    command("Make both series m/m", { action: "rateAll", rate: "monthly", count: 2 }),
    command("Put the second series on the right axis", { action: "axis", axis: "right" }),
    command("Make the first series dark blue", { action: "color", colorName: "dark blue" }),
    command("Remove the second series", { action: "deselect", series: "second" }),
    command("Show the correlation between these two series", { action: "plottedStatistic", kind: "correlation" }),
    { ...command("Show the gap between the two series", { action: "selectedGap" }), expectedIntent: "transform" },
  );
  for (const months of [3, 6, 12, 24]) requests.push({
    ...command("Add a " + months + "-month moving average of core PCE",
      { action: "overlay", kind: "rolling", window: months, series: "core PCE" }),
    expectedIntent: "add",
  });
  for (const series of ["core PCE", "headline PCE", "core CPI", "headline CPI", "Dallas Fed trimmed mean",
    "median CPI", "goods inflation", "services inflation"]) {
    const addition = command("Add " + series + " as a line", { action: "addChartSeries", series, type: "line" });
    requests.push({ ...addition, series: [series], expectedIntent: "add" });
    const replacement = command("Plot " + series, { action: "range", series });
    requests.push({ ...replacement, series: [series], expectedIntent: "replace" });
  }
  for (const year of Array.from({ length: 30 }, (_, i) => 1995 + i)) {
    for (const lead of ["Show since", "Go back to"])
      requests.push(command(lead + " January " + year, { action: "range", period: ["January " + year, null] }));
    requests.push(command("Shade from March " + year + " to June " + year + " and label it Study window",
      { action: "shade", label: "Study window" }));
    requests.push(command("Show the last " + (year - 1994) + " months",
      { action: "range", months: year - 1994 }));
  }
  assert.equal(new Set(requests.map(({ text }) => text)).size, requests.length);
  return requests;
}

command("How much did housing, core goods, and food and energy add to headline CPI?", {
  action: "contributions", target: "cpiHeadline", component: "housing, core goods, and food and energy",
});
command("How much did shelter add to core CPI over the last 5 years?", {
  action: "contributions", target: "cpiCore", component: "shelter", months: 60,
});
command("Show the gasoline price index since January 2020", {
  action: "categoryPriceIndex", category: "gasoline", kind: undefined, period: ["January 2020", null],
});
command("Show the PCE price index for gasoline over the last 5 years", {
  action: "categoryPriceIndex", category: "gasoline", kind: "PCE", months: 60,
});

const periods = [];
for (let start = 1995; start <= 2024; start++) {
  for (let end = start + 1; end <= 2025; end++) {
    for (const month of ["01", "04", "07", "10"]) periods.push([start + "-" + month, end + "-" + month]);
  }
}

const families = Object.entries(initialRequests());
const counts = {};
let uniqueStarts = 0;
for (const [index, [family, stems]] of families.entries()) {
  const budget = Math.floor(limit / families.length) + Number(index < limit % families.length);
  const edits = followups(family);
  const startCount = Math.ceil(budget / edits.length);
  assert(startCount <= periods.length * stems.length);
  const starts = new Set();
  for (let i = 0; i < startCount; i++) {
    const stem = stems[i % stems.length];
    const periodIndex = Math.floor(i / stems.length);
    const period = periods[(periodIndex * 127) % periods.length];
    const initial = stem(period);
    assert(!starts.has(initial.text), initial.text);
    starts.add(initial.text);
    const before = [initial.parsed.series || initial.parsed.kind || initial.parsed.target || initial.parsed.basis || family,
      initial.parsed.other || "second plotted series"];
    const cases = Math.min(edits.length, budget - i * edits.length);
    for (let j = 0; j < cases; j++) {
      const edit = edits[j];
      const requested = edit.parsed.action === "selectedGap" ? before : edit.series || [];
      const after = chartSelectionAfter(edit.intent, before, requested);
      const expectedIntent = edit.expectedIntent || (edit.parsed.action === "showRemovedComponent" ? "add" : "edit");
      if (edit.intent !== expectedIntent ||
          (expectedIntent === "replace" ? after.length !== 1 || after[0] !== edit.series[0] :
            expectedIntent === "transform" ? after.length !== 0 :
            !before.every(series => after.includes(series)) || (edit.series && !after.includes(edit.series[0]))))
        assert.fail(JSON.stringify({ initial: initial.text, followup: edit.text, before, after, expectedIntent, actual: edit.intent }));
    }
  }
  uniqueStarts += starts.size;
  counts[family] = budget;
}
assert.equal(Object.values(counts).reduce((total, count) => total + count, 0), limit);
console.table(counts);
console.log(limit.toLocaleString("en-US") + " chart and follow-up pairs passed across " +
  uniqueStarts.toLocaleString("en-US") + " distinct initial requests.");
