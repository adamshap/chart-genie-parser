"""Build the browser-side candidate without bundling the private parser."""
import argparse
import json
from pathlib import Path
import re
import shutil
import sys
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument("dashboard", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--engine", required=True)
arguments = parser.parse_args()
arguments.output.mkdir(parents=True, exist_ok=True)

source = (arguments.dashboard / "app.js").read_text(encoding="utf-8-sig")
# Current dashboards already include the server-backed renderer and new chart edits.
if "async function requestChartGenie(" in source:
    source, count = re.subn(r'^const chartGenieEngineURL="[^"]+";',
                            lambda _: "const chartGenieEngineURL=" + json.dumps(arguments.engine.rstrip("/")) + ";",
                            source, flags=re.M)
    if count != 1:
        raise ValueError("Cannot identify the dashboard engine URL")
    (arguments.output / "app.js").write_text(source, encoding="utf-8", newline="\n")
    shutil.copyfile(arguments.dashboard / "assets/chart-commands.js", arguments.output / "chart-commands.js")
    sys.exit(0)

def swap(old, new):
    global source
    if source.count(old) != 1:
        raise ValueError("Dashboard source changed at " + old[:90])
    source = source.replace(old, new)

swap('"use strict";', '''"use strict";
const chartGenieEngineURL=''' + json.dumps(arguments.engine.rstrip("/")) + ''';
async function requestChartGenie(operation,text,context,signal) {
  const response=await fetch(chartGenieEngineURL+"/v1/"+operation,{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text,context}),
    credentials:"omit",cache:"no-store",signal:signal || AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Chart Genie is temporarily unavailable. Try again.");
  return response.json();
}
async function interpretChartGenie(text) {
  if (!text.trim()) return null;
  const reply=await requestChartGenie("interpret",text);
  return reply.commands[0]?.command ?? null;
}''')

start = source.index("  function updateSuggestions(failed, alternatives) {")
end = source.index("  let catalogWarmup;", start)
source = source[:start] + '''
  let suggestionTimer, suggestionRequest;
  function updateSuggestions(failed, alternatives) {
    const current=input.value;
    clearTimeout(suggestionTimer);
    suggestionRequest?.abort();
    prediction="";
    syncPrediction();
    suggestions.replaceChildren();
    if (!current.trim()) return;
    const request=new AbortController();
    suggestionRequest=request;
    suggestionTimer=setTimeout(async()=>{
      try {
        const plotted=data ? plottedFormatContext() : {};
        const stack=data ? stackedChartDatasets().map(dataset=>contributionLabel(data.series.find(item=>item.id===dataset.seriesId))) : [];
        const removed=data ? removedComponentSuggestions("Add the").map(value=>value.slice(8)) : [];
        const signal=AbortSignal.any([request.signal,AbortSignal.timeout(4000)]);
        const reply=await requestChartGenie("complete",current,{...plotted,stack,removed,hasGap:gapIndex()>=0},signal);
        if (request.signal.aborted || input.readOnly || input.value!==current) return;
        prediction=failed ? "" : reply.suffix;
        syncPrediction();
        const choices=[...new Set([...(alternatives || []),...reply.choices])];
        suggestions.replaceChildren(...choices.map(choice=>buttonFor(choice,reply.prefix)));
      } catch {
        if (!request.signal.aborted) suggestions.replaceChildren();
      }
    },150);
  }
''' + source[end:]

# The renderer receives an interpreted request. Preserve null for the existing
# exact-series fallback instead of reparsing the same string.
source = source.replace("prepared || ChartCommands.parse(input)", "prepared!==undefined ? prepared : await interpretChartGenie(input)")
swap("const command=previous.recessionQuery && ChartCommands.parse(previous.recessionQuery);",
     "const command=previous.recessionQuery && await interpretChartGenie(previous.recessionQuery);")
swap("const request=ChartCommands.parse(parts[0]);", "const request=interpretation.commands[0]?.command;")
swap("if (!ChartCommands.parse(parts[0])) {", "if (!interpretation.commands[0]?.command) {")
swap("        let parsed=ChartCommands.parse(full);",
     "        let parsed=interpreted.has(full) ? interpreted.get(full) : await interpretChartGenie(full);")
swap("  async function submitCommands(parts,choices=new Map()) {",
     "  async function submitCommands(parts,choices=new Map(),interpreted=new Map()) {")
swap("    const parts=ChartCommands.split(input.value);", '''    const submitted=input.value;
    if (!submitted.trim() || input.readOnly) return;
    let interpretation;
    try {interpretation=await requestChartGenie("interpret",submitted);}
    catch {result.textContent="Chart Genie is temporarily unavailable. Try again.";return;}
    if (submitted!==input.value || input.readOnly) return;
    const parts=interpretation.commands.map(command=>command.text);''')
swap("    await submitCommands(parts);", "    await submitCommands(parts,new Map(),new Map(interpretation.commands.map(command=>[command.text,command.command])));")
swap("    requestAnimationFrame(()=>{\n      if (query!==recessionQuery) return;\n      const command=ChartCommands.parse(query);",
     '    requestAnimationFrame(async()=>{\n      if (query!==recessionQuery) return;\n      const command=await interpretChartGenie(query).catch(()=>null);')
for first,last in (
    ("function commandCatalogMatches(", "function matchingTopicKey("),
    ("function indicatorGroupSuggestions(", "function plotRequestForTopic("),
    ("function industrySuggestions(", "const commandDemographics="),
    ("function earningsPercentileSuggestions(", "function demographicSeries("),
    ("function demographicSuggestions(", "function showDemographicChart("),
    ("function stackOrderSuggestions(", "function stackCategoryResolver("),
    ("function stackListSuggestions(", "function reorderStack("),
    ("  function cumulativeChoices(", "\n  let suggestionTimer, suggestionRequest;"),
):
    start=source.index(first)
    end=source.index(last,start)
    source=source[:start]+source[end:]
source=re.sub(r"^const demographicAliases=.*\n", "", source, flags=re.M)
source=source.replace("commandCatalogEntries, commandAliasCounts, commandLookups", "commandCatalogEntries, commandLookups")
source=re.sub(r"^    commandAliasCounts=.*\n|^        commandAliasCounts\.set.*\n", "", source, flags=re.M)
if re.search(r"ChartCommands\.(?:parse|split|predictivePhrases|suggest)\b", source):
    raise ValueError("The browser still calls a private rule entry point")
(arguments.output / "app.js").write_text(source,encoding="utf-8",newline="")

# The renderer still needs shared operations such as parsing dates, aligning
# series, and calculating transformations. Bundle only its referenced exports.
helpers = sorted(set(re.findall(r"ChartCommands\.([A-Za-z0-9_]+)", source)))
engine = (Path(__file__).parent / "chart-commands.cjs").read_text(encoding="utf-8-sig")
engine = engine.split("const ChartCommands = (() => {", 1)[1].rsplit("\n  return {examples,", 1)[0]
entry = arguments.output / "_renderer-helpers.mjs"
entry.write_text(engine + "\nexport {" + ",".join(helpers) + "};\n", encoding="utf-8",newline="")
npx = (shutil.which("npx.cmd") or shutil.which("npx"))
subprocess.run([npx, "--yes", "esbuild@0.28.2", str(entry), "--bundle", "--format=iife",
                "--global-name=ChartCommands", "--tree-shaking=true",
                "--outfile=" + str(arguments.output / "chart-commands.js")], check=True)
entry.unlink()
