"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {interpret,catalog}=require("../financial-interpret.cjs");
const {categoryPhrases}=require("../inflation-exclusions.cjs");
const everyday=require("../exclusion-category-names.cjs");

const cases={
  PCE:[
    ["washing machines",30],["a fridge",30],["washing machines only",null],
    ["new american made cars",7],["imputed rent for homeowners",160],["drugstore prices",undefined],
    ["movie tickets",214],["laptops",49],["paper towels",133],["water bill",167],["tax prep",301],
  ],
  CPI:[
    ["washing machines","cpi_detail_sehk01"],["washing machines only","cpi_detail_ss30021"],
    ["new car","cpi_detail_seta01"],["sofa prices","cpi_detail_sehj02"],["an apple","cpi_detail_sefk01"],
    ["boat fares","cpi_detail_ss53023"],["car registration","cpi_detail_setf01"],["eyeglasses","cpi_detail_semc03"],
    ["hot dogs","cpi_detail_ss05011"],["baby formula","cpi_detail_seft05"],
  ],
};
const joins=["less","minus","excluding","excl.","without","without counting","w/o","w out","ex",
  "omitting","leaving out","except","except for","excepting","net of","subtracting","after removing",
  "removing","dropping","taking out","stripping out","skipping","ignoring","disregarding","deducting",
  "filtering out","adjusted to exclude"];
const order=[
  (index,name)=>"remove "+name+" from "+index,
  (index,name)=>"take "+name+" out of "+index,
  (index,name)=>"take out "+name+" from "+index,
  (index,name)=>"leave out "+name+" from "+index,
  (index,name)=>"exclude "+name+" from "+index,
  (index,name)=>"back out "+name+" from "+index,
  (index,name)=>"drop "+name+" from "+index,
  (index,name)=>"show "+index+" with "+name+" excluded",
  (index,name)=>"show "+index+" with "+name+" taken out",
  (index,name)=>"show "+index+" ex-"+name,
];
const actionFor=index=>index.toLowerCase()+"Basket";
const weightedCpiEquivalent={
  cpi_detail_sa0e:"cpi_detail_sa0le",cpi_detail_saf1:"cpi_detail_sa0l1",
  cpi_detail_sah1:"cpi_detail_sa0l2",cpi_detail_sam:"cpi_detail_sa0l5",
  cpi_detail_ss45011:"cpi_detail_seta01",cpi_detail_ss4501a:"cpi_detail_seta01",
};
const evidence={};

for(const index of ["PCE","CPI"]) {
  const isPce=index==="PCE",action=actionFor(index);
  const prefix=isPce?"pce_detail_price_":"cpi_detail_";
  const records=catalog.filter(row=>row.id.startsWith(prefix));
  const available=new Set(records.map(row=>row.id));
  if(isPce) for(const row of catalog.filter(row=>row.id.startsWith("pce_detail_nominal_"))) {
    const id=row.id.replace("nominal","price");
    if(available.has(id)) continue;
    available.add(id);
    records.push({...row,id,labels:[row.labels[0].replace(" spending (nominal PCE)"," (PCE price index)")]});
  }
  const known=isPce?everyday.pce:everyday.cpi;
  let checks=0, catalogPhrases=0, alternateNames=0;
  for(const [id,terms] of Object.entries(known)) {
    assert(available.has(prefix+id),prefix+id);
    for(const term of terms.split("|")) {
      const command=interpret("Show "+index+" without "+term);
      assert.equal(command?.action,action,term);
      assert.equal(command.categoryId,isPce?Number(id):prefix+id,term);
      alternateNames++;
    }
  }
  for(const row of records) {
    const id=isPce?Number(row.id.slice(prefix.length)):row.id;
    const reference=isPce?"BEA line "+id:row.id;
    const exact=interpret("show "+index+" without "+reference);
    assert.equal(exact?.action,action,reference);
    assert.equal(exact.categoryId,id,reference);
    const title=row.labels.find(name=>name.endsWith("("+index+" price index)")).replace(/ \((?:CPI|PCE) price index\)$/,"");
    const expected=weightedCpiEquivalent[id] || id;
    let correct=false;
    for(const name of categoryPhrases(title)) {
      const found=interpret("Show "+index+" leaving out "+name);
      assert.equal(found?.action,action,name);
      assert(found.categoryId!==undefined || found.categoryChoices?.length || found.categoryGroups?.length,name);
      if(found.categoryId!==undefined) assert(available.has(isPce?prefix+found.categoryId:found.categoryId),name);
      correct ||= found.categoryId===expected || Boolean(found.categoryChoices?.includes(expected));
      catalogPhrases++;
    }
    assert(correct,index+" "+id+" "+title);
  }
  for(const [term,id] of cases[index]) {
    for(const phrase of [...joins.map(join=> (i,n)=>"show "+i+" "+join+" "+n),...order]) {
      const text=phrase(index,term);
      const command=interpret(text);
      assert.equal(command?.action,action,text);
      if(id===null) assert.equal(command.categoryUnavailable,"laundry equipment",text);
      else assert.equal(command.categoryId,id,text);
      checks++;
    }
  }
  evidence[index]={catalogCategories:records.length,catalogWordingChecks:catalogPhrases,curatedWordingChecks:alternateNames,
    operatorPatterns:joins.length+order.length,operatorChecks:checks};
}
assert.deepEqual(interpret("PCE without laundry").categoryChoices,[30,312]);
assert.deepEqual(interpret("PCE less groceries and washing machines").categoryGroups.map(group=>group.ids),[[73],[30]]);
assert.equal(interpret("CPI minus PCE").action,"namedGap");
assert.equal(interpret("PCE less its 2016 to 2019 average").kind,"relative");
assert.equal(interpret("add the 2% target").action,"referenceLine");
assert.deepEqual(interpret("Could you remove baby formula from CPI since 2018").period,["2018",null]);
assert.equal(interpret("add m/m CPI w/o airfare").rate,"monthly");

if(process.argv[2]) fs.writeFileSync(process.argv[2],JSON.stringify(evidence,null,2)+"\n");
console.log(JSON.stringify(evidence,null,2));
