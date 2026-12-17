"use strict";

const growthSeries = new Set([
  "headline","core","core_cpi","cpi_shelter","market_core","real_gdp","real_gdi","real_private_final",
  "real_final_sales","real_pce","real_income_ex_transfers","real_manufacturing_trade_sales",
  "industrial_production","housing_starts","ces0500000003",
]);
const quarterly = new Set(["real_gdp","real_gdi","real_private_final","real_final_sales"]);
const additions = Object.entries({
  real_private_final:["private demand","private dom demand","private demand GDP"],
  real_gdi:["GDI","real GDI"],
  real_gdp_gdi_average:["gdp gdi avg","GDP-GDI average"],
  treasury_real_10y:["real 10yr","real 10y"],
  treasury_10y_2y:["2s10 curve","2s10s slope"],
  exp_market_5_5:["5y5y forward breakeven","five by five breakeven"],
  core:["core peecee","core PCE"],
  vacancy_unemployment:["V U ratio","V/U ratio"],
  gz_credit_spread:["GZ credit spread","gilchrist zakrajsek spread"],
  awhaetp:["avg weekly hrs","average weekly hours"],
});
const addForms = [
  name=>`add ${name}`, name=>`${name} too`, name=>`tack on ${name}`, name=>`throw ${name} on`,
  name=>`and ${name}?`, name=>`plus ${name}`, name=>`ad ${name} pls`, name=>`add the ${name}`,
];
const growth = {
  year:["take y/y","yoy pls","y/y pls","yer over yer","year/year","same month last year growth",
        "convert to year on year","year over yer pls","take yoy"],
  month:["take m/m","mom pls","month/month","month on month pls","change month over month",
         "mo/m", "mth over mth"],
  quarter:["take q/q","qoq please","quarter/quarter","qoq growth instead","qtr on qtr",
           "quarter over quarter pls","previous quarter percent change"],
};
const numberWords=["one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve"];
const spanYears=[1,2,3,4,5,6,7,8,9,10,12,15,20];
const yearForms = [
  (n)=>`just show the last ${n} years`, (n)=>`last ${n} yrs only`, (n,w)=>`past ${w} yrs`,
  (n)=>`zoom last ${n}y`, (n,w)=>`just last ${w} years pls`, (n)=>`${n}yr lookback`,
  (n)=>`only past ${n} years`, (n)=>`go back ${n} yrs`, (n)=>`pas ${n} yrs`,
  (n)=>`cut to last ${n} years`, (n,w)=>`just go back ${w} years`, (n)=>`${n}-year window`,
];
const spanMonths=[3,6,9,12,15,18,24,30,36,48];
const monthForms = [
  (n)=>`last ${n} mo`, (n)=>`just past ${n} months`, (n)=>`${n}mo window`,
  (n)=>`zoom last ${n} mos pls`, (n)=>`go back ${n} months only`,
];
const quarterForms = [
  n=>`last ${n} quarters`, n=>`just ${n} quarters`, n=>`past ${n} qtrs only`,
];

function followup(ids,i) {
  if (i%3===0) {
    const options=additions.filter(([id])=>!ids.includes(id));
    const [id,names]=options[Math.floor(i/3)%options.length];
    const name=names[Math.floor(i/11)%names.length];
    return {text:addForms[Math.floor(i/7)%addForms.length](name),kind:"add",id};
  }
  if (i%3===1 && ids.every(id=>growthSeries.has(id))) {
    const available=ids.some(id=>quarterly.has(id)) ? ["year","quarter"] : ["year","month","quarter"];
    const rate=available[Math.floor(i/3)%available.length];
    return {text:growth[rate][Math.floor(i/8)%growth[rate].length],kind:"growth",rate};
  }
  const plan=Math.floor(i/3)%5;
  if (plan===3) {
    const months=spanMonths[Math.floor(i/9)%spanMonths.length];
    const word=months===18 && i%2 ? "past eighteen months" : null;
    return {text:word || monthForms[Math.floor(i/7)%monthForms.length](months),kind:"range",months};
  }
  if (plan===4) {
    const n=4+Math.floor(i/9)%9;
    return {text:quarterForms[i%quarterForms.length](n),kind:"range",months:n*3};
  }
  const years=spanYears[Math.floor(i/5)%spanYears.length];
  return {text:yearForms[Math.floor(i/7)%yearForms.length](years,numberWords[years-1] || years),kind:"range",years};
}

module.exports = {followup};
