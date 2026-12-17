// Join curated names to official catalog records by stable id. Catalog refreshes
// must never discard curated names or copy a display label into the overrides.
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const home=fileURLToPath(new URL(".",import.meta.url));
const json=async file=>JSON.parse(await readFile(resolve(home,file),"utf8"));
const stringify=value=>JSON.stringify(value);
const lines=(values,indent="  ")=>values.map(value=>indent+value+",").join("\n");

export async function generateNames(dashboard,write) {
  const catalog=await json("catalog.json"), overrides=await json("series-aliases.json");
  const official=new Map(catalog.map(({id,labels})=>[id,labels]));
  // Dashboard-only series get their official label at runtime from their data snapshot.
  const records=Object.entries(overrides).map(([id,record])=>({id,official:official.get(id)?.[0],...record}));
  const field=name=>records.filter(r=>r[name]).map(r=>[r.id,r[name]]);
  const entries=(rows,indent)=>lines(rows.map(([k,v])=>stringify(k)+":"+stringify(v)),indent);
  const rules=records.flatMap(({id,topics=[]})=>topics.map(t=>({...t,id}))).sort((a,b)=>a.rank-b.rank);
  const topicRow=({id,phrases,question,others,rate})=>
    others ? [phrases,question,[id,...others]] : rate ? [phrases,id,rate] : [phrases,id];
  const questions=Object.fromEntries(rules.filter(t=>t.measure).map(t=>[t.measure,topicRow(t).slice(1)]));
  const ambiguous=rules.filter(t=>t.measure).flatMap(t=>t.phrases.split(" | "));
  const projections={};
  for (const name of ["ordinaryNames","plainDescriptions","michiganSurveyNames","clearNames","extraNames"])
    projections[name]=Object.fromEntries(field(name));
  const financialIds=new Set(catalog.filter(row=>row.instrument).map(row=>row.id));
  for(const {id,aliases} of records)if(financialIds.has(id)&&aliases)
    projections.ordinaryNames[id]=[...new Set([...(projections.ordinaryNames[id]||[]),...aliases.split(" | ")])];
  projections.broadNames=Object.fromEntries(records.flatMap(({id,broad=[]})=>
    broad.map(({phrase,others})=>[phrase,[id,...others]])));
  // Keep the other food-at-home indexes tied to the current catalog.
  projections.broadNames.groceries=[...new Set([...projections.broadNames.groceries,
    ...catalog.filter(r=>/^food at home \(cpi\)$/i.test(r.labels[0])).map(r=>r.id)])];
  const defaults=new Map();
  for(const {id,defaults:names=[]} of records) for(const name of names) {
    if (defaults.has(name) && defaults.get(name)!==id) throw Error("Conflicting defaults for "+name);
    defaults.set(name,id);
  }
  for(const name of ambiguous) {
    if(defaults.has(name.toLowerCase()) || records.some(r=>r.aliases?.toLowerCase().split(" | ").includes(name.toLowerCase())))
      throw Error("A question cannot also be a default: "+name);
  }
  const generated="// Generated from series-aliases.json by build-browser-parser.mjs.";
  async function emit(file,content) {
    const original=await readFile(file,"utf8").catch(err=>{if(err.code!=="ENOENT") throw err;return "";});
    const old=original.replaceAll("\r\n","\n");
    const next=typeof content==="string"?content:content(old);
    if(old===next) return;
    if(!write) throw Error("Stale generated names: "+file);
    await writeFile(file,original.includes("\r\n")?next.replaceAll("\n","\r\n"):next);
  }
  await emit(resolve(home,"engine-names.cjs"),generated+"\nmodule.exports="+JSON.stringify(projections,null,2)+";\n");
  const choice=resolve(home,"measure-choice.cjs");
  await emit(choice,text=>text.replace(/const measures=\{[^]*?\};/,"const measures="+stringify(questions)+";"));
  const shared=(await readFile(choice,"utf8")).replaceAll("\r\n","\n").split("module.exports=")[0].trimEnd();
  if (!dashboard) return;
  const fill=(text,name,body)=>{
    const from="// BEGIN generated "+name, to="// END generated "+name;
    const start=text.indexOf(from),end=text.indexOf(to);
    if(start<0 || end<start) throw Error("Missing markers for "+name);
    const pad=text.slice(text.lastIndexOf("\n",start)+1,start);
    return text.slice(0,start)+from+"\n"+body+"\n"+pad+text.slice(end);
  };
  await emit(resolve(dashboard,"assets/chart-topic-requests.js"),text=>fill(text,"subjects",
    shared.split("\n").map(line=>"  "+line).join("\n")+"\n  const rules=[\n"+lines(rules.map(r=>stringify(topicRow(r))),"    ")+"\n  ];"));
  await emit(resolve(dashboard,"assets/chart-analyst-requests.js"),text=>fill(text,"analyst",
    "  const ambiguousNames=new Set("+stringify(ambiguous.map(s=>s.toLowerCase().replaceAll("'","")))+");\n  const aliases={\n"+entries(field("aliases"),"    ")+"\n  };"));
  await emit(resolve(dashboard,"app.js"),text=>{
    for(const key of ["commonIndicatorNames","sourceAwareAliases","categoryPriceTerms","priceCommandAliases"])
      text=fill(text,key,entries(field(key)));
    return fill(text,"defaults",lines([...defaults].map(pair=>stringify(pair))));
  });
}
