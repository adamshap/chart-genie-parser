// Deterministic request corpus. Check the real parser and ID membership, not a keyword count.
import parser from "../browser-parser.mjs";
import assert from "node:assert/strict";
const topics=[["employment",["employment","jobs","job","job market","labor market","payrolls","payroll","labour","labor","hiring","labor demand","nonfarm payrolls"],
["payems","payems_change","uspriv_change","ner_pulse","jtsjol","jtshil","unrate","civpart","emratio"]],
["ADP",["adp","adp jobs","adp employment","adp payrolls","adp pay","adp wages"],
["ner_pulse","adp_worker_type_all_workers_gross","adp_worker_type_job_stayers_gross","adp_worker_type_job_changers_gross"]],
["unemployment",["unemployment","joblessness","jobless","unemp","unemployment rates","unemployment rate","unemployment insurance","unemployed","unempoyment","unemployement"],
["unrate","unemploy","lns14000060","unemployment_gap","icsa","ccsa"]],
["labor force",["labor force","labor supply","participation","lfpr","lfp","labor force participation","labor force participation rates"],
["civpart","lns11300060","lns11300002","lns11300001","emratio"]],
["JOLTS",["jolts","turnover","job openings","vacancies","quits","layoffs","hires","labor turnover","job vacancies"],
["jtsjol","jtsjor","jtshil","jtshir","jtsqul","jtsqur","jtsldl","jtsldr"]],
["wage",["wage","wages","wage growth","earnings","compensation","salaries","pay","hourly pay","pay growth","wages and salaries","labor costs"],
["ces0500000003","leu0252881500q","eciwag","wgt_data_overall_overall","adp_worker_type_all_workers_gross"]],
["price",["price","prices","pricing","price levels","price level","price changes","price indexes","price indices","price growth","prcie","prcies","pirce"],
["cpi","core_cpi","headline","core","ppi","gdp_prices","fhfa_house_prices","commodity_wti","commodity_wheat"]],
["inflation",["inflation","infl","inflation rates","inflation rate","inflationary pressures","inflation pressures","inflaton","inlfation","inflaiton","inflation and prices","prices and inflation"],
["headline","core","cpi","core_cpi","trimmed","median_cpi","ppi","exp_market_5"]],
["CPI",["cpi","cpi inflation","consumer price","consumer prices","consumer price index","core cpi"],
["cpi","core_cpi","cpi_food","cpi_energy","cpi_shelter","cpi_rent","cpi_core_goods","median_cpi"]],
["PCE",["pce","pce inflation","pce price","pce prices","core pce","pce price index"],
["headline","core","core_goods","core_services","trimmed","real_pce"]],
["PPI",["ppi","producer price","producer prices","producer price index","producer inflation","wholesale prices"],
["ppi","ppi_core","ppi_health","ppi_air","ppi_manufacturing","ppi_trade"]],
["inflation expectations",["inflation expectations","expected inflation","inflation forecasts","inflation expectation","breakevens","breakeven inflation"],
["exp_mich_1","exp_mich_5_10","exp_ny_1","exp_ny_3","exp_market_5","exp_market_10"]],
["interest rate",["interest rates","interest rate","rates","rate","interest","policy rates","money market rates","short term rates","long term rates","int rates","int rate","intrest rates"],
["effective_fed_funds","fed_funds_upper","sofr","treasury_3m","treasury_2y","treasury_10y","treasury_30y","mortgage_rate_30y","dprime","iorb"]],
["Treasury",["treasury","treasuries","tsy","treasury yields","treasury rates","yields","yield curve","bond yields","bonds","government bonds","fixed income"],
["treasury_3m","treasury_1y","treasury_2y","treasury_5y","treasury_10y","treasury_30y","treasury_real_10y","treasury_10y_2y"]],
["housing",["housing","housing market","real estate","homes","houses","home","house","home sales","housing sales","residential","home prices","house prices"],
["housing_starts","housing_permits","new_home_sales","redfin_existing_home_sales","fhfa_house_prices","mortgage_rate_30y","real_residential"]],
["rent",["rent","rents","rental","shelter","rental prices","rent inflation","shelter prices"],
["cpi_rent","cpi_oer","cpi_shelter","zillow_zori"]],
["GDP",["gdp","economic growth","gross domestic product","growth","output","gdp growth","economic activity","real activity","economy","national accounts"],
["real_gdp","nominal_gdp","real_gdp_per_capita","real_gdi","real_private_final","output_gap","gdpnow_atlanta","cfnai"]],
["consumer spending",["consumer","consumption","consumer spending","personal consumption","consumer expenditure","household spending","spending","retail","retail sales","personal spending"],
["real_pce","real_goods","real_services","real_durables","real_retail","nominal_retail","personal_saving_rate"]],
["income",["income","personal income","household income","disposable income","savings","saving"],
["real_income","real_disposable_income","real_income_ex_transfers","personal_saving_rate"]],
["productivity",["productivity","labor productivity","output per hour","tfp"],
["productivity_nonfarm","productivity_business","productivity_manufacturing","tfp","tfp_util"]],
["business investment",["business","investment","capex","business investment","capital spending","private investment"],
["real_business","real_equipment","real_structures","real_intellectual","real_residential"]],
["manufacturing",["manufacturing","industrial","industrial production","industry","production","factory","factories","factory output"],
["industrial_production","manufacturing_production","capacity_utilization","real_manufacturing_orders","manemp_change"]],
["energy",["oil","oil prices","crude","crude oil","energy","energy price","energy prices","fuel","gasoline","commodities","commodity prices"],
["commodity_wti","commodity_brent","cpi_energy","energy"]],
["financial market",["financial","financial markets","market","markets","finance","financial conditions","credit spreads","risk spreads"],
["nfci","anfci","fci_growth","excess_bond_premium","gz_credit_spread","treasury_10y"]],
["credit",["credit","consumer credit","bank lending","loans","bank credit","lending","banks","banking","household debt"],
["totalsl","revolsl","nonrevsl","loaninv","loans","dprime"]],
["money supply",["money","money supply","money stock","money growth","monetary aggregates"],
["m1sl","m2sl","m1ns","m2ns"]],
["supply chain",["supply chain","supply chains","supply pressure","supply pressures","supply","bottlenecks","supply constraints"],
["gscpi","bbscdi","scb_sentiment","census_materials"]],
["trade",["trade","international trade","imports","exports","trade deficit","trade balance","net exports"],
["bopgstb","trade_balance_ex_gold","trade_balance_ex_gold_oil","gdp_contrib_net_exports"]],
["government debt",["fiscal","debt","federal debt","government debt","national debt","public debt","federal finances"],
["federal_debt_public","federal_debt_gross","federal_debt_historical"]],
["sentiment",["sentiment","consumer sentiment","confidence","expectations","consumer confidence","surveys","survey"],
["consumer_sentiment","consumer_expectations","consumer_conditions","business_conditions","business_outlook"]],
["stock market",["stock","stocks","equity","equities","stock market","equity market","stock index","stock indexes","stock indices","equity indexes","share prices"],
["SP500","NASDAQCOM","RUT"]]];
const intros=["what","which","wat","wht","what type of","what kind of","which of the","what other","what kinds of","what main"];
const subjects=["data","series","stats","figures","indicators","metrics","variables","statistics","measures","numbers","charts","datasets","options","data sets","info","dta","indictors","seires"];
const verbs=["do we have","are available","can I see","do you have","can i plot","are there","do u hv","does Chart Genie have","can i add","do we track","can we use","are on here","do you cover","can you show me","can i choose from","are in the dataset","do you offer","are availble","do we get","have we got","can i compare","can we chart","does the dashboard track","can I overlay"];
const places=[""," here"," in chart genie"," on the dashboard"," for me"," right now"," please"," on this site"," currently"];
const starts=["","please ","tell me ","hey ","ok ","can you tell me ","so ","i want to know ","quick question ","could you tell me "];
const prep=["on","about","for"];
const target=Number(process.argv[2]||200000);
let count=0,miss=0,negative=0;
for (const [name,aliases,expected] of topics) {
  const seen=new Set();
  let wrong=0;
  let seed=173;
  function random(xs) {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return xs[Math.floor(xs.length*seed/4294967296)];}
  for(let attempt=0; seen.size<target; ++attempt) {
    if(attempt>target*8)throw Error("too few unique requests");
    const noun=random(subjects),verb=random(verbs),topic=random(aliases),pre=random(prep);
    const topicFirst=topic+" "+noun;
    const shortForms=["list "+topic, topic+" data", "any "+topic+" series", "what "+topic+" do we have","what "+topic+" can i add","what data do you have on "+topic];
    const words=[topicFirst+" "+verb,noun+" "+pre+" "+topic+" "+verb,noun+" "+verb+" "+pre+" "+topic];
    const request=(attempt<aliases.length*6?shortForms[attempt%6].replace(topic,aliases[Math.floor(attempt/6)]):
      random(starts)+random(intros)+" "+random(words)+random(places)).toLowerCase();
    if(seen.has(request))continue;
    seen.add(request);
    const result=process.env.PILOT?parser.discover(request):parser.parse(request);
    const add=/\b(?:add|overlay)\b/.test(request);
    if(!result?.discovery || result.action!=="catalogSeriesChoice" || result.addToChart!==add ||
      result.candidates.join()!=expected.join() || !expected.every(id=>result.choiceLabels[id])) {
      if(wrong++<3)console.log("MISS",name,request,result?.action,result?.reason);
    }
  }
  miss+=wrong;count+=seen.size;
  console.log(name,seen.size,"requests,",wrong,"misses");
}
for(const text of ["can I see indicators of supply pressure","can you show indicators of supply pressure","show employment","plot inflation","ADP","ADP jobs","add wages","CPI vs PCE","set the title to price data","show CPI since 2020","what is the unemployment rate","what is inflation","what was GDP growth last year","put interest rates on the right axis","make a scatter plot","add payrolls","show ADP weekly employment change","what is the current fed funds rate","what about CPI","increase label size","show GDP data since 2014","what price data do we have for used cars","data on prices vs wages","do we have a 2-year Treasury yield","housing starts vs interest rates"]) {
 assert.equal(parser.discover(text),null,text);negative++;
}
console.log(JSON.stringify({unique:count,expectedMenus:count-miss,miss,negative}));
if(miss)process.exitCode=1;
