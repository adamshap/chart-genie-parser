"use strict";

// Keep the percentile in the group name separate from the unit of the measure.
const groups=[
  ["top1",/^(?:(?:top|richest|wealthiest) 1%|(?:top )?(?:1|one) percenters)$/],
  ["bottom50",/^(?:(?:bottom|poorest|least wealthy|lower) (?:50%|half))$/],
  ["toppt1",/^(?:top|wealthiest|richest) (?:0?\.1%|one tenth of 1%)$/],
  ["remainingtop1",/^(?:next 0?\.9%|99th to 99\.9th percentile)$/],
  ["next9",/^(?:next 9%|90th to 99th percentile)$/],
  ["next40",/^(?:(?:middle|next) 40%|50th to 90th percentile)$/],
];
const measures=[
  ["share",/^(?:what (?:share|percent(?:age)?) of (?:household |total )?wealth (?:does|do) (.+?) (?:own|hold)|(?:share|percent(?:age)?) of (?:household |total )?(?:wealth|net worth) (?:held |owned )?by (.+)|wealth share (?:of|for) (.+)|(.+?) (?:wealth share|share of (?:total |household )?wealth))$/],
  ["level",/^(?:(?:dollar wealth|net worth|wealth) (?:held by|owned by|of|for) (.+)|(.+?) (?:wealth|net worth)(?: in dollars)?|how much (?:wealth|net worth) (?:does|do) (.+?) (?:hold|own|have))$/],
];
const cache=new Map();
function wealthOperand(label) {
  if(cache.has(label)) return cache.get(label);
  let name=label.toLowerCase().trim().replace(/[’']s\b/g,"").replace(/[-‐–]/g," ")
    .replace(/\b(?:weatlh|welath)\b/g,"wealth").replace(/\bwroth\b/g,"worth")
    .replace(/\brichset\b/g,"richest").replace(/\bbotom\b/g,"bottom")
    .replace(/\b(?:one|nine|forty|fifty)\b(?=\s*(?:per\s*cent\b|pct\b))/g,w=>({one:"1",nine:"9",forty:"40",fifty:"50"})[w])
    .replace(/(\d)\s*(?:per\s*cent|pct)\b/g,"$1%").replace(/\s+/g," ");
  let measure;
  for(const [kind,pattern] of measures) {
    const match=pattern.exec(name);
    if(match){measure=kind;name=match.slice(1).find(Boolean);break;}
  }
  name=name.replace(/^the /,"").replace(/ (?:of )?(?:us |american )?households$/,"");
  const group=groups.find(([,pattern])=>pattern.test(name))?.[0];
  const result=group ? {group,measure} : null;
  if(cache.size>=2048)cache.clear();
  cache.set(label,result);
  return result;
}
module.exports={wealthOperand};
