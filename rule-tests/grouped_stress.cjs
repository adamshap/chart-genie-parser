"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const suites = {
  flows: "check_labor_flow_shorthand.cjs",
  comparisons: "check_broad_comparisons.cjs",
  scatter: "check_scatter_volume.cjs",
  indicators: "check_indicator_requests.cjs",
};

function summarize(suite, result) {
  const groups = new Map();
  function add(reason, count, example) {
    const group = groups.get(reason) || { reason, count: 0, example };
    group.count += count;
    groups.set(reason, group);
  }

  let requests, correct, clarifications = 0, misses;
  if (suite === "flows") {
    ({ requests, passed: correct } = result);
    misses = requests - correct;
    for (const {count, request, parsed, intent, kind, ids, period} of Object.values(result.failures)) {
      const series = id => "[lns"+id+"00000]";
      const reason = parsed?.comparisonOperands?.some(operand=>operand.candidates) ? "unexpected flow clarification" :
        parsed?.action !== kind ? "wrong flow action" :
        parsed.series !== series(ids[0]) || (ids[1] && parsed.other !== series(ids[1])) ? "wrong flow series" :
        parsed.period?.join() !== period.join() ? "wrong flow date range" : "wrong flow chart intent";
      add(reason, count, { request, expected: {kind, ids, period}, parsed, intent });
    }
  } else if (suite === "comparisons") {
    ({ tested: requests, passed: correct, choices: clarifications } = result);
    misses = result.wrong + result.missing;
    for (const { count, type, question, expected, command } of result.failures)
      add(type + " comparison operand", count, { request: question, expected, command });
  } else if (suite === "indicators") {
    ({requests,correct,clarifications,misses}=result);
    for (const [reason,{count,example}] of Object.entries(result.failureGroups)) add(reason,count,example);
  } else {
    requests = result.tested + result.axisEditsTested;
    misses = result.missed + result.axisEditsMissed;
    correct = requests - misses;
    for (const [reason, {count, example}] of Object.entries(result.failureGroups)) add(reason, count, example);
  }

  if (requests !== correct + clarifications + misses
      || misses !== [...groups.values()].reduce((sum, group)=>sum+group.count, 0))
    throw new Error("Stress test results do not reconcile.");
  return { suite, requests, correct, clarifications, misses,
    ...(suite==="indicators" ? {wordingStems:result.wordingStems,coverage:result.coverage} : {}),
    failureGroups: [...groups.values()].sort((a,b)=>b.count-a.count) };
}

function main() {
  const [suite, count, output] = process.argv.slice(2);
  if (!Object.hasOwn(suites, suite) || !/^\d+$/.test(count) || !Number(count) || !output)
    throw new Error("Usage: node grouped_stress.cjs <suite> <count> <report.json>");
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(),"chart-genie-stress-"));
  const raw = path.join(scratch, "test.json");
  try {
    const run = spawnSync(process.execPath, [path.join(__dirname,suites[suite]),count,raw], {
      encoding: "utf8", maxBuffer: 4 * 1024 * 1024,
    });
    if (run.error) throw run.error;
    if (!fs.existsSync(raw)) throw new Error(run.stderr.trim() || `Suite exited with status ${run.status}`);
    const report = summarize(suite,JSON.parse(fs.readFileSync(raw,"utf8")));
    fs.writeFileSync(output,JSON.stringify(report,null,2)+"\n");
    const lines = [
      `### Chart Genie stress test — ${suite}`, "",
      `Checked ${report.requests.toLocaleString("en-US")} requests and edits.`,
      "",
      `Correct **${report.correct.toLocaleString("en-US")}** · Appropriate clarifications **${report.clarifications.toLocaleString("en-US")}** · Misses **${report.misses.toLocaleString("en-US")}**`,
      ...report.failureGroups.slice(0,12).map(({reason,count,example}) =>
        `- ${reason} (${count.toLocaleString("en-US")}) — ${example.request || example.followup || example.prompt}`),
      ...(report.failureGroups.length>12 ? ["Additional failure groups are in the JSON report."] : []),
    ];
    const summary = lines.join("\n")+"\n";
    process.stdout.write(summary);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);
    if (report.misses || run.status !== 0) process.exitCode = 1;
  } finally {
    fs.rmSync(scratch,{recursive:true,force:true});
  }
}

if (require.main === module) main();
