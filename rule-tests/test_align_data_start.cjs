"use strict";
const assert=require("node:assert/strict");
const grammar=require("../chart-commands.cjs");
const cases=new Set(["zoom in start date","align start date with data","start where the data begins",
  "trim the blank space before the data starts","skip the empty months at the start","auto-fit the left edge"]);
const leads=["","please ","can u ","could you ","pls ","I would like to "];
const verbs=["align","match","fit","move","adjust","snap","sync","shift"];
const edges=["the start date","my chart start","the beginning","the left edge","the starting point","this graph start date"];
const targets=["the data","the first plotted observation","the earliest valid value","the first available data point",
  "the first recorded reading","the first non-missing data point","the first visible observation"];
const forms=[];
for(const verb of verbs) for(const edge of edges) for(const target of targets)
  for(const prep of ["to","with"]) for(const tail of [""," please"," for me"])
    for(const lead of leads) forms.push(lead+verb+" "+edge+" "+prep+" "+target+tail);
for(let i=0;cases.size<10002;i++)cases.add(forms[(i*7919)%forms.length]);
for(const text of cases) {
  const parts=grammar.split(text);
  assert.equal(parts.length,1,text);
  assert.equal(grammar.parse(parts[0])?.action,"alignDataStart",text);
}
for(const text of ["start the chart in January 2008","zoom in on 2020","move the end date to the last observation",
  "start the y axis at zero","remove the first data point","align the left axis to the right axis","start at 3%"])
  assert.notEqual(grammar.parse(text)?.action,"alignDataStart",text);
console.log(cases.size+" distinct chart-start commands and seven negative controls passed.");
