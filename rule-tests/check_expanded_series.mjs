// 20,000 distinct requests per subject. Expected IDs come from reviewed
// measures, not the search results. Vary both the wording and date window.
import assert from "node:assert/strict";
import parser from "../browser-parser.mjs";
for (const q of ["pls show me new unemployment claims","pls let me see initial jobless claims"])
  assert.equal(parser.parse(q).series,"[icsa]",q);
assert.equal(parser.parse("ME initial claims").id,"claims_initial_me");
assert.equal(parser.parse("me initial claims").operation,"decline");
const examples={
  retail:{retail_ex_auto_gas:["retail sales excluding autos and gas","retail sales ex cars & gasoline","retail sales without gas and autos","US retail sales less autos and gas"],
    retail_control:["retail sales control group","control group retail sales","retail control group","Census retail control"],
    retail_grocery:["grocery sales","grocery store sales"],retail_nonstore:["nonstore retail sales","non store retail sales"]},
  credit:{hhdebt_auto_delinquency:["auto loan delinquencies","car loan delinquency rate","delinquencies on auto loans"],
    hhdebt_student_loan:["student loan balances","student loan debt"],hhdebt_credit_card:["credit card debt","credit card balances"],
    hhdebt_credit_card_transition_90:["transitions to serious delinquency for credit cards","NY Fed credit card flow into serious delinquency"],
    hhdebt_mortgage_transition_30:["mortgage transitions into early delinquency","mortgage 30+ day delinquency transition rate"],
    hhdebt_total:["total household debt","New York Fed household debt balances"]},
  prices:{local_cpi_san_francisco:["SF CPI","CPI in San Francisco","Bay Area CPI","consumer price index for San Francisco"],
    local_cpi_new_york_core:["core CPI NYC","New York City core CPI","core CPI in New York"],
    local_cpi_los_angeles:["CPI Los Angeles","LA CPI","CPI in Los Angeles"],
    local_cpi_midwest_shelter:["Midwest shelter CPI","CPI shelter in the Midwest","shelter CPI for Midwest"]},
  jolts:{jts2300hil:["construction hiring","hires in construction","JOLTS construction hires","JOLTS hires in construction"],
    jts3000ldl:["layoffs in manufacturing","manufacturing layoffs","JOLTS manufacturing layoffs and discharges"],
    jts4400hir:["retail trade hires rate","JOLTS hiring rate for retail"],jts6200ldr:["healthcare layoffs rate","layoff rate in health care","JOLTS layoff rate for healthcare"]},
  petroleum:{eia_crude_stocks:["weekly US crude oil inventories","EIA commercial crude oil stocks","commercial crude inventories","crude oil stocks ex SPR"],
    eia_crude_production:["US crude oil production","oil production","EIA crude output"],eia_gasoline_stocks:["gasoline inventories","motor gasoline inventories","gasoline stocks"],
    eia_refinery_utilization:["refinery utilization rate","refinery capacity utilization"]},
  deposits:{bank_deposits:["deposits at commercial banks","bank deposits","commercial bank deposits","deposits held at banks","deposits at all commercial banks"],
    bank_deposits_large:["large bank deposits","deposits at large commercial banks","large commercial bank deposits"],
    bank_deposits_small:["small bank deposits","deposits in small banks","small commercial bank deposits"],
    bank_deposits_domestic:["domestic bank deposits","deposits at domestic commercial banks"]},
  payrolls:{},claims:{},gdp:{},income:{}
};
for(const [abbr,state] of Object.entries({tx:"Texas",ca:"California",oh:"Ohio",ny:"New York",fl:"Florida",wa:"Washington"})){
  const postal=abbr.toUpperCase();
  examples.payrolls["state_payroll_"+abbr]=[state+" payrolls",state+" nonfarm employment","jobs in "+state,postal+" NFP"];
  examples.payrolls["state_payroll_"+abbr+"_manufacturing"]=[postal+" manufacturing jobs","factory employment in "+state];
  examples.claims["claims_initial_"+abbr]=[postal+" initial claims","weekly initial jobless claims in "+state,state+" new unemployment claims"];
  examples.claims["claims_continued_"+abbr]=["continuing claims in "+state,state+" continued jobless claims","insured unemployment for "+postal];
  examples.gdp["state_rgdp_"+abbr]=[postal+" real GDP",state+" real gross domestic product","real gross state product for "+state];
  examples.gdp["state_gdp_"+abbr]=["nominal GDP of "+state,state+" current dollar GDP",postal+" GDP"];
  examples.income["state_income_"+abbr]=["personal income in "+state,state+" personal income",postal+" total personal income"];
  examples.income["state_pcpi_"+abbr]=["per capita personal income for "+state,postal+" income per capita",state+" personal income per capita"];
}
const starts=["","show ","plot ","chart ","graph ","display ","show me ","please show ","can you chart ","please plot the ","could you show me ","graph the ","please display ","would you plot ","can you show the ","please graph "];
const count=Number(process.env.CASES_PER_GROUP||20000);
for(const [group,ids] of Object.entries(examples)){
  const labels=Object.entries(ids).flatMap(([id,variants])=>variants.map(v=>[id,v]));
  const seen=new Set();
  for(let n=0;seen.size<count;n++){
    const [id,subject]=labels[n%labels.length];
    const i=Math.floor(n/labels.length), j=Math.floor(i/starts.length);
    const start=String(2018-j%8),end=String(2024-Math.floor(j/8)%4);
    const k=Math.floor(j/32);
    const dates=[" since "+start," from "+start+" to "+end," between "+start+" and "+end,
      " "+start+"-"+end," going back to "+start," from "+start+" through "+end,
      " starting in "+start," for "+start+" to "+end," from "+start+" until "+end][k];
    assert.ok(dates,"Insufficient variants");
    const q=starts[i%starts.length]+subject+dates;
    if(seen.has(q)) continue;
    seen.add(q);
    const plan=parser.parse(q);
    assert.equal(plan?.operation,"plot",q);
    assert.equal(plan.id,id,q);
    assert.deepEqual(plan.period,[start,[0,4,6].includes(k)?null:end],q);
  }
  console.log(group,seen.size);
}
