import assert from "node:assert/strict";
import test from "node:test";
import worker from "./worker.mjs";
import grammar from "./chart-commands.cjs";

test("employment direction uses payroll levels while payroll gains retain monthly changes",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  for (const q of ["Is US employment falling?", "Are nonfarm payrolls rising?", "Is U.S. payroll employment declining?"]) {
    const result=await parser.parse(q);
    assert.equal(result.sector,"total nonfarm",q);
    assert.equal(result.measure,"employment",q);
    assert.equal(result.months,36,q);
  }
  assert.equal(parser.resolveWording("Is employment falling this year?"),"show total nonfarm payroll employment this year");
  assert.equal((await parser.parse("Are payroll gains falling?")).series,"[payems_change]");
  for (const q of ["Is unemployment falling?","Is employment growth rising?","Is employment slowing?"])
    assert.notEqual((await parser.parse(q))?.sector,"total nonfarm",q);
});

test("public series preserve dates, thresholds, state abbreviations and established defaults",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  for(const [q,id] of [
    ["Texas GDP levels","state_gdp_tx"],["real GDP in CA","state_rgdp_ca"],["jobs in ME","state_payroll_me"],
    ["delinquency rate on all loans","dralacbn"],
    ["all loans delinquency rate since 2015","dralacbn"],
    ["NY Fed delinquency rate on all loans","hhdebt_total_delinquency"],
    ["household debt delinquency rate","hhdebt_total_delinquency_30"],
    ["Household debt delinquency rate (90+ days)","hhdebt_total_delinquency"],
    ["NY Fed credit card delinquency rate","hhdebt_credit_card_delinquency"],
    ["credit card delinquency rate","credit_card_delinquency"],["mortgage delinquency rate","mortgage_delinquency"],
    ["Pittsburgh CPI since 2010","local_cpi_pittsburgh_semiannual"],
    ["Pittsburgh CPI from 1950 to 1960","local_cpi_pittsburgh"],
  ]) assert.equal(parser.parse(q)?.id,id,q);
  assert.equal(parser.parse("coffee prices").series,"[commodity_coffee]");
  assert.equal(parser.parse("San Francisco CPI inflation").rate,"year");
  assert.deepEqual(parser.parse("Texas and Ohio payrolls").ids,["state_payroll_tx","state_payroll_oh"]);
  for(const q of ["jobs for me","plot GDP for me","auto loan delinquency rate (30+ days)","monthly GDP in California",
    "US weekly Texas GDP","weekly retail sales excluding gasoline","Pittsburgh CPI since 2020"])
    assert.equal(parser.parse(q)?.operation,"decline",q);
});

test("inline quarterly requests carry their rate through the browser boundary",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  for (const [text,series,rate] of [["CPI quarter over quarter annualized","CPI","quarterAnnualized"],
    ["core CPI q/q annualized","core CPI","quarterAnnualized"],["CPI quarter over quarter","CPI","quarter"]]) {
    const request=parser.parse(text+" in 2023");
    assert.equal(request.series,series);
    assert.equal(request.rate,rate);
    assert.deepEqual(request.period,["2023","2023"]);
    assert.equal(parser.parse(text).rate,rate);
  }
});

test("dated quarter windows keep their subject, cadence and chart bounds",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  for (const phrase of ["CPI 2 quarter annualized","CPI two-quarter annualized growth","show CPI at 2q annualized growth"]) {
    const request=parser.parse(phrase+" in 2023");
    assert.deepEqual(request,{action:"periodGrowth",series:"CPI",mode:"new",window:2,annualize:true,frequency:"quarter",period:["2023","2023"]});
    assert.deepEqual(parser.parse(phrase+" since 2022").period,["2022",null]);
    assert.equal(parser.parse(phrase+" for the last five years").months,60);
  }
  assert.equal(parser.parse("2 quarter annualized in 2023").mode,"edit");
  assert.equal(parser.parse("CPI 3-month annualized in 2023").action,"range");
  for (const [subject,n] of [["CPI at 6m annualized growth",6],["CPI 3-month annualized growth",3],
    ["CPI 6-month annualized growth",6],["CPI 5 month annualized growth",5]]) {
    assert.deepEqual(parser.parse(subject+" in 2021"),{action:"periodGrowth",mode:"new",series:"CPI",
      frequency:"month",window:n,annualize:true,period:["2021","2021"]},subject);
  }
  assert.deepEqual(parser.parse("CPI 2-year percent change in 2023"),{action:"periodGrowth",mode:"new",
    series:"CPI",frequency:"year",window:2,annualize:false,period:["2023","2023"]});
});

test("spelled-out quarterly windows match numeric growth requests",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  for (const [word,n] of [["two",2],["three",3],["eight",8]]) {
    for (const request of [word+"-quarter annualized growth","CPI at "+word+" quarters percent change"]) {
      const actual=parser.parse(request);
      assert.equal(actual?.window,n,request);
      assert.equal(actual.frequency,"quarter",request);
      assert.deepEqual(actual,parser.parse(request.replace(word,String(n))));
    }
  }
});

test("unemployment comparisons keep the measure, group order and dates",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  for (const [text,group,count,period] of [
    ["show Latino workers versus Black workers unemployment level since 2002!","black",true,["2002",null]],
    ["plot Latino workers and Asian unemployment level","asian",true,undefined],
    ["could you show Latino workers and Asian jobless rate since 1998!","asian",false,["1998",null]],
    ["show Latino workers versus White workers jobless rate from 2010-10 to 2026-11!","white",false,["2010-10","2026-11"]]
  ]) {
    const parts=parser.split(text);
    assert.equal(parts.length,1,text);
    const parsed=parser.parse(parts[0]);
    assert.equal(parsed.action,"demographics",text);
    assert.deepEqual(parsed.groups,["hispanic",group],text);
    assert.equal(parsed.measure,"unemployment",text);
    assert.equal(Boolean(parsed.countOnly),count,text);
    assert.deepEqual(parsed.period,period,text);
  }
});

test("state comparisons keep the labor measure separate from lexical series matches",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  const names={tx:"Texas",fl:"Florida",ny:"New York",dc:"District of Columbia",ca:"California",or:"Oregon",oh:"Ohio",nv:"Nevada"};
  const compare=input=>parser.laborStateComparison(input,names);
  assert.deepEqual(compare("compare Texas and Florida since 2019"),{action:"laborStates",codes:["tx","fl"],period:["2019",null]});
  assert.deepEqual(compare("TX vs. FL"),{action:"laborStates",codes:["tx","fl"]});
  assert.deepEqual(compare("compare Florida and Ohio instead"),{action:"laborStates",codes:["fl","oh"]});
  assert.deepEqual(compare("Oregon and Nevada instead since 2020"),{action:"laborStates",codes:["or","nv"],period:["2020",null]});
  assert.deepEqual(compare("Instead, show me NY vs TX from 2018 to 2021 please"),{action:"laborStates",codes:["ny","tx"],period:["2018","2021"]});
  assert.deepEqual(compare("Please compare Texas and Florida since 2019 instead."),{action:"laborStates",codes:["tx","fl"],period:["2019",null]});
  assert.ok(compare("compare Florida and Arizna instead").error);
  assert.deepEqual(compare("California, New York and Oregon from 2018 to 2021"),{action:"laborStates",codes:["ca","ny","or"],period:["2018","2021"]});
  assert.deepEqual(compare("Washington, DC vs Texas").codes,["dc","tx"]);
  for (const phrase of ["compare Texas and Texas","Texas vs Arizna","TX, FL, NY, DC, CA, OR"]) assert.ok(compare(phrase).error,phrase);
  for (const phrase of ["Texas unemployment vs WTI oil","compare CPI and PCE","compare by state","Texas","compare Texas vs WTI"]) assert.equal(compare(phrase),undefined,phrase);
});

test("unnamed event removal clears all markers while named removal stays specific",()=>{
  for (const text of ["remove event","remove events","clear all events","Remove event."])
    assert.deepEqual(grammar.parse(text),{action:"clearEvents"},text);
  assert.deepEqual(grammar.parse("remove event Peak"),{action:"removeEvent",label:"Peak"});
});

test("10,000 distinct above-target inflation questions select the correct basket and weights",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  const seen=new Set();
  const stems=["What share of","What fraction of","What percentage of","What portion of","What proportion of",
    "Show the percent of","Plot the share of","Graph the fraction of","What % of","Chart the percentage of"];
  const comparisons=["above","running higher than","with inflation exceeding","with price gains over","rising faster than"];
  const targets=["target","the Fed's goal","the inflation target","the Fed's 2% target","the Federal Reserve's 2 percent goal"];
  for (const family of ["CPI","PCE","core CPI","core PCE"])
    for (const basis of ["equal","weighted"])
      for (const noun of ["components","categories","items","subcategories","price categories"])
        for (const stem of stems)
          for (const comparison of comparisons)
            for (const target of targets) {
              const weight=basis==="weighted"?" by spending weight":"";
              const verb=stem.startsWith("What") && !comparison.startsWith("with")?" are":"";
              const q=stem+" "+family+" "+noun+verb+" "+comparison+" "+target+weight;
              const id=family.toLowerCase().replace(" ","_");
              const answer=parser.parse(q);
              assert.equal(answer?.series,"[above_"+id+"_"+basis+"_2]",q);
              assert.equal(answer.rate,"reported",q);
              seen.add(q.toLowerCase());
            }
  assert.equal(seen.size,10000);
});

test("aggregate price index requests use published levels and respect explicit rates",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  for (const [text,id,rate="level",period] of [
    ["CPI index","cpi"],["CPI-U price index","cpi"],["show the consumer price index","cpi"],
    ["the price level of CPI","cpi"],["CPI in levels","cpi"],["CPI index not percent change","cpi"],
    ["show the headline CPI price index since 2020","cpi","level",["2020",null]],
    ["CPI index from 2019-01 to 2021-03","cpi","level",["2019-01","2021-03"]],
    ["CIP indx","cpi"],["plot cpi indez","cpi"],["CPI prcie index","cpi"],
    ["Core CPI index","cpi_detail_sa0l1e"],["plot core cpi indxe","cpi_detail_sa0l1e"],
    ["Core consumer price index","cpi_detail_sa0l1e"],["Core CPI price level","cpi_detail_sa0l1e"],
    ["CPI index excluding food and energy","cpi_detail_sa0l1e"],
    ["PCE price index","pce_detail_price_1"],["core PCE index","pce_detail_price_374"],
    ["let me see core consumer price index","cpi_detail_sa0l1e"],["plt core consumer price index!","cpi_detail_sa0l1e"],
    ["now can you show PCE price index since 2010","pce_detail_price_1","level",["2010",null]],
    ["show me core consumer price index pls","cpi_detail_sa0l1e"],["pls show me PCE price index","pce_detail_price_1"],
    ["CPI index year over year","cpi","year"],["Core CPI index MoM","core_cpi","monthly"],
    ["PCE price index yoy","headline","year"]
  ]) {
    const expected={action:"guidedChart",operation:"plot",id,rate,...(period ? {period} : {})};
    assert.deepEqual(parser.parse(text),expected,text);
    assert.deepEqual(parser.resolveWording(text),expected,text);
  }
  for (const text of ["show price levels","show the price level","show prices instead","switch to price levels"]) {
    assert.deepEqual(parser.parse(text),{action:"rateAll",rate:"level"},text);
    assert.deepEqual(parser.split(text),["change to levels"],text);
  }
  for (const text of ["PPI index","core PPI price index","producer price index level","GDP price index level","import price index level"])
    assert.equal(parser.parse(text)?.operation,"decline",text);
  for (const text of ["CPI","core CPI","industrial production index","PMI index","GDP level","real GDP in levels",
      "CPI index in Canada","CPI index for shelter","CPI index relative to 2019","consumer price index for food",
      "CPI used vehicle price index","add gas prices instead",'title "CPI index"'])
    assert.equal(parser.resolveWording(text),text,text);
  assert.equal(parser.parse("PCE price index level indexed to 2019").operation,"index");
  assert.equal(parser.parse("industrial production index").series,"[industrial_production]");
});

test("Inflation shares respect threshold, basket and weighting",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  for (const [request,id] of [
    ["Share of inflation component above target","above_pce_equal_2"],
    ["Share of core CPI components above 1%","above_core_cpi_equal_1"],
    ["PCE spending share over five percent","above_pce_weighted_5"],
    ["What portion of the PCE basket is running hotter than the Fed's goal?","above_pce_weighted_2"],
    ["Share of inflation components above target by spending weight","above_pce_weighted_2"],
    ["What percent of CPI categories are above the 2% target?","above_cpi_equal_2"],
    ["Share of core PCE above 3%","above_core_pce_equal_3"],
    ["CPI spending share over four percent","above_cpi_weighted_4"],
    ["Weighted share of inflation components above 6%","above_pce_weighted_6"]
  ]) assert.equal(parser.parse(request)?.series,"["+id+"]");
  for (const request of ["unweighted share of CPI items above target by spending weight","share of CPI categories above -2%","share of CPI components below 2%",
      "share of PCE components above 2.5%","share of CPI and PCE categories above target",
      "share of CPI components above 2% since 2020","share of CPI components at least 3%"])
    assert.ok(!parser.parse(request)?.series?.startsWith("[above_"));
});

const remote = process.env.CHART_GENIE_URL;
const allowed = "https://adamshap.github.io";
async function call(path, options = {}) {
  const url = (remote || "https://engine.test") + path;
  return remote ? fetch(url, options) : worker.fetch(new Request(url, options), {});
}
const post = (path, value, origin = allowed) => call(path, {
  method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(value),
});

test("Inflation breadth growth groups and explicit thresholds keep their basket and dates", async () => {
  const {default:parser}=await import("./browser-parser.mjs");
  const preset={action:"preset",key:"inflation-bands",basket:"pce"};
  for (const [input,expected] of [
    ["Inflation by growth group",preset],
    ["categories of the inflation since November 2025 to December 2026",{...preset,period:["november 2025","december 2026"]}],
    ["show core PCE inflation rising above 1, 2, 3, 4, 5, and 6 percent",
      {...preset,basket:"core_pce",cuts:[1,2,3,4,5,6],weight:"equal"}],
    ["share of CPI items above 1%, 2% and 5% since 2019",{...preset,basket:"cpi",cuts:[1,2,5],weight:"equal",period:["2019",null]}],
    ["core CPI spending share above 1% and 5%",{...preset,basket:"core_cpi",cuts:[1,5],weight:"weighted"}],
    ["show core CPI inflation by growth groups",{...preset,basket:"core_cpi"}],
    ["PCE inflation grouped by growth rate",preset],
    ["inflation breadth for the past 5 years",{...preset,months:60}],
  ]) {
    assert.deepEqual(parser.split(input).map(q=>parser.parse(q)),[expected],input);
  }
  for (const q of ["inflation by category","core PCE inflation by category","wage growth by age group",
    "CPI and PCE inflation by growth group","core and headline inflation breadth","monthly CPI inflation by growth group",
    "inflation by growth group since March nonsense","inflation by growth group plus oil",
    "CPI inflation above 3%","core PCE inflation rising above 1, 2 and 8 percent",
    "share of PCE items above 1.5% and 5%","share of CPI items above -1% and 2%"])
    assert.notEqual(parser.parse(q)?.key,"inflation-bands",q);
});

test("ISMI qualifies the requested basket without changing ordinary inflation requests", async () => {
  const long="inflation shock momentum index";
  for (const [id,basket,ordinary] of [
    ["ismi","headline PCE","headline"], ["ismi_core_pce","core PCE","core"],
    ["ismi_cpi","headline CPI","cpi"], ["ismi_core_cpi","core CPI","core_cpi"],
  ]) {
    const subjects=basket.startsWith("headline") ? [basket,basket.slice(-3)] : [basket];
    for (const subject of subjects) for (const name of ["ISMI",long]) {
      for (const text of [name+" "+subject, "show "+subject+" "+name, name+" for "+subject, "add "+subject+" "+name]) {
        const {commands}=await (await post("/v1/interpret",{text})).json();
        const add=text.startsWith("add ");
        assert.deepEqual(commands.map(item=>item.command),[{action:add?"select":"range",series:"["+id+"]"}],text);
        assert.equal(commands[0].intent,add?"add":"replace",text);
      }
    }
    const {commands}=await (await post("/v1/interpret",{text:"show "+basket})).json();
    assert.deepEqual(commands[0].command,{action:"range",series:"["+ordinary+"]"});
  }
  const {choices}=await (await post("/v1/complete",{text:"show ISMI"})).json();
  assert.deepEqual(choices.slice(0,4),["Headline PCE","Core PCE","Headline CPI","Core CPI"].map(basket=>"show ISMI \u00b7 "+basket));
});

test("ISMI comparisons and lists preserve order and distinguish ordinary rates", async () => {
  for (const [text,expected] of [
    ["show ISMI",{action:"range",series:"[ismi]"}],
    ["add ISMI core CPI",{action:"select",series:"[ismi_core_cpi]"}],
    ["compare ISMI core PCE and ISMI core CPI",{action:"compare",series:"[ismi_core_pce]",other:"[ismi_core_cpi]"}],
    ["CPI ISMI vs ISMI core PCE",{action:"compare",series:"[ismi_cpi]",other:"[ismi_core_pce]"}],
    ["ISMI headline vs core CPI",{action:"compare",series:"[ismi_cpi]",other:"[ismi_core_cpi]"}],
    ["core vs headline PCE ISMI",{action:"compare",series:"[ismi_core_pce]",other:"[ismi]"}],
    ["ISMI core PCE, CPI, and core CPI",{action:"briefingChart",broadTopics:["ismi_core_pce","ismi_cpi","ismi_core_cpi"],type:"line"}],
    ["add ISMI core PCE, CPI, and core CPI",
      {action:"select",series:"[ismi_core_pce] and [ismi_cpi] and [ismi_core_cpi]",broadTopics:["ismi_core_pce","ismi_cpi","ismi_core_cpi"]}],
    ["ISMI for CPI and PCE",{action:"compare",series:"[ismi_cpi]",other:"[ismi]"}],
    ["core PCE vs core PCE ISMI",{action:"compare",series:"[core]",other:"[ismi_core_pce]"}],
    ["ISMI core CPI vs core CPI",{action:"compare",series:"[ismi_core_cpi]",other:"[core_cpi]"}],
    ["headline vs core PCE",{action:"compare",series:"[headline]",other:"[core]",rate:"year"}],
    ["show ISMI, core PCE ISMI, ISMI CPI, and ISMI core CPI since 2010",
      {action:"briefingChart",broadTopics:["ismi","ismi_core_pce","ismi_cpi","ismi_core_cpi"],type:"line",period:["2010",null]}],
    ["add ISMI core PCE, ISMI CPI, and ISMI core CPI",
      {action:"select",series:"[ismi_core_pce] and [ismi_cpi] and [ismi_core_cpi]",broadTopics:["ismi_core_pce","ismi_cpi","ismi_core_cpi"]}],
  ]) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.deepEqual(commands.map(item=>item.command),[expected],text);
  }
});

test("CPS flow shorthand preserves source, destination and chart intent", async () => {
  for (const [text,expected,intent] of [
    ["show me N to E",{action:"range",series:"[lns17200000]"},"replace"],
    ["show me labor flows E to U",{action:"range",series:"[lns17400000]"},"replace"],
    ["plot not in LF to Unemployed",{action:"range",series:"[lns17600000]"},"replace"],
    ["CPS gross flows: EE",{action:"range",series:"[lns17000000]"},"replace"],
    ["compare CPS flows NE vs U→E from 2006-01 to 2024-12",
      {action:"compare",series:"[lns17200000]",other:"[lns17100000]",period:["2006-01","2024-12"]},"replace"],
    ["add UU flow",{action:"select",series:"[lns17500000]"},"add"],
    ["NE last 5 years",{action:"range",series:"[lns17200000]",months:60},"replace"],
    ["job finding rate",{action:"range",series:"[lns17100000_rate]"},"replace"],
    ["plot U to E rate",{action:"range",series:"[lns17100000_rate]"},"replace"],
    ["share of unemployed people who find work",{action:"range",series:"[lns17100000_rate]"},"replace"],
    ["CPS transition rate: not in the labor force to employed",{action:"range",series:"[lns17200000_rate]"},"replace"],
    ["add N to U transition probability",{action:"select",series:"[lns17600000_rate]"},"add"],
    ["compare CPS transition rates UE vs NE from 2024-02 to 2024",
      {action:"compare",series:"[lns17100000_rate]",other:"[lns17200000_rate]",period:["2024-02","2024"]},"replace"],
    ["compare E to U vs E to N rates",
      {action:"compare",series:"[lns17400000_rate]",other:"[lns17800000_rate]"},"replace"],
    ["compare UE counts vs UE rate",
      {action:"compare",series:"[lns17100000]",other:"[lns17100000_rate]"},"replace"],
    ["plot U to E against U to N",
      {action:"compare",series:"[lns17100000]",other:"[lns17900000]"},"replace"],
    ["compare rate of U to E with E to U counts",
      {action:"compare",series:"[lns17100000_rate]",other:"[lns17400000]"},"replace"],
    ["can I see UE rate alongside NE rate and E-U rate",
      {action:"briefingChart",broadTopics:["lns17100000_rate","lns17200000_rate","lns17400000_rate"],type:"line"},"replace"],
  ]) {
    const {commands} = await (await post("/v1/interpret",{text})).json();
    assert.deepEqual(commands.map(item=>item.command),[expected],text);
    assert.equal(commands[0].intent,intent,text);
  }
  for (const text of ["show EU inflation","show the unemployment rate","plot JOLTS hires rate"]) {
    const {commands} = await (await post("/v1/interpret",{text})).json();
    assert.ok(!commands.some(({command})=>/^\[lns1[78]/.test(command.series)),text);
  }
});

test("labor participation and inflation contribution questions retain series, measure and dates", async () => {
  for (const [text,expected] of [
    ["How has labor force participation changed since January 2020?",
      {action:"range",series:"[civpart]",period:["January 2020",null]}],
    ["Compare supply-driven headline PCE versus demand-driven headline PCE from 2018-01 to 2025-12",
      {action:"compare",series:"[supply_headline_pce]",other:"[demand_headline_pce]",period:["2018-01","2025-12"]}],
    ["Which contributed more to inflation after 2021, shelter or energy?",
      {action:"compare",series:"[cpi_contrib_headline_housing]",other:"[cpi_contrib_headline_energy]",period:["2022-01",null],rate:"year",compareContributions:true}],
  ]) {
    const response=await post("/v1/interpret",{text});
    const {commands}=await response.json();
    assert.deepEqual(commands.map(item=>item.command),[expected]);
  }
});

test("scatter requests retain axis order, date windows, rates and regression intent",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  assert.deepEqual(await parse("scatter monthly payroll gains vs new homes started"),
    {action:"scatterPlot",series:"[payems_change]",other:"[housing_starts]",regression:false});
  assert.deepEqual(await parse("for homework can i get a scattr plot comparing permits to build homes to jobs added each month"),
    {action:"scatterPlot",series:"[housing_permits]",other:"[payems_change]",regression:false});
  assert.deepEqual(await parse("i need a scatter graph with real GDP on the x axis and new homes started on the y axis with a line of best fit"),
    {action:"scatterPlot",series:"[housing_starts]",other:"[real_gdp]",regression:true});
  assert.deepEqual(await parse("scatter: x=2yr UST, y=NFP gains, OLS, 2018–2023"),
    {action:"scatterPlot",series:"[payems_change]",other:"[treasury_2y]",regression:true,period:["2018-01","2023-12"]});
  assert.deepEqual(await parse("UMCSENT vs LFPR, scatter"),{action:"scatterPlot",series:"[consumer_sentiment]",other:"[civpart]",regression:false});
  assert.deepEqual(await parse("OLS off"),{action:"scatterRegression",regression:false});
  assert.deepEqual(await parse("x = U-3"),{action:"scatterXAxis",series:"[unrate]"});
  assert.deepEqual(await parse("pls show a scattergram of NFP gains on 2y UST yield with an OLS line"),
    {action:"scatterPlot",series:"[payems_change]",other:"[treasury_2y]",regression:true});
  assert.deepEqual(await parse("XY cloud with initial UI claims on x and core CPI inflaiton on y"),
    {action:"scatterPlot",series:"[core_cpi]",other:"[icsa]",regression:false});
  assert.deepEqual(await parse("scaterplot of WTI crude against core CPI inflation with a line of best fit"),
    {action:"scatterPlot",series:"[commodity_wti]",other:"[core_cpi]",regression:true});
  assert.deepEqual(await parse("scatter CPI against unemployment from 2000-01 to 2025-12 with a regression line and equation"),
    {action:"scatterPlot",series:"[cpi]",other:"[unrate]",period:["2000-01","2025-12"],regression:true});
  assert.deepEqual(await parse("scatter plot with CPI on the x axis and unemployment on the y axis"),
    {action:"scatterPlot",series:"[unrate]",other:"[cpi]",regression:false});
  assert.deepEqual(await parse("two way scatter CPI and core PCE vs unemployment with regression"),
    {action:"scatterPlot",series:"[cpi]",secondY:"[core]",other:"[unrate]",regression:true});
  assert.deepEqual(await parse("scatter unemployment on x and CPI, core PCE on y"),
    {action:"scatterPlot",series:"[cpi]",secondY:"[core]",other:"[unrate]",regression:false});
  assert.deepEqual(await parse("plot month over month CPI vs unemployment as scatter"),
    {action:"scatterPlot",series:"[cpi]",other:"[unrate]",regression:false,scatterRates:["monthly",null]});
  assert.deepEqual(await parse("make this a scatter plot"),{action:"scatterPlot",regression:false});
  assert.deepEqual(await parse("put unemployment on the x axis"),{action:"scatterXAxis",series:"[unrate]"});
  assert.deepEqual(await parse("please set the horizontal axis to month over month CPI"),
    {action:"scatterXAxis",series:"[cpi]",rate:"monthly"});
  assert.equal((await parse("x axis = Michigan inflation expectations")).comparisonOperands[0].candidates.length,2);
  assert.equal((await parse("put unemployment on the right axis")).action,"axis");
  assert.deepEqual(await parse("add a regression line and equation"),{action:"scatterRegression",regression:true});
  assert.deepEqual(await parse("hide the regression line"),{action:"scatterRegression",regression:false});
  assert.equal((await parse("scatter plot of Michigan inflation expectations against CPI")).comparisonOperands[0].candidates.length,2);
  assert.equal((await parse("plot CPI vs unemployment")).action,"compare");
});

test("a comparison of two exclusion baskets plots the first and adds the second", async () => {
  for (const text of ["core PCE less used autos vs core PCE less new autos",
    "compare core PCE less used autos versus core PCE less new autos",
    "plot core PCE less used autos vs. core PCE less new autos"]) {
    const {commands} = await (await post("/v1/interpret", {text})).json();
    assert.deepEqual(commands.map(({command:c}) => [c.action,c.basis,c.categoryId,c.addToChart]),
      [["pceBasket","core",13,false],["pceBasket","core",6,true]]);
  }
});

test("informal mixed-basket comparisons keep the index and category on each side", async () => {
  for (const join of ["againts","alongside","compared with","to","verses","and","side by side with"]) {
    const text="can u compare PCE excluding food and energy "+join+" CPI without used crs";
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.deepEqual(commands.map(({command:c})=>[c.action,c.categoryId,c.addToChart]),
      [["pceBasket",370,false],["cpiBasket","cpi_detail_seta02",true]]);
  }
  for (const text of ["PCE excluding food and energy","compare CPI to unemployment"]) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.equal(commands.length,1);
  }
});

test("core CPI retains food and energy exclusions on either side of a comparison", async () => {
  const {commands}=await (await post("/v1/interpret",{text:"core CPI minus rent vs core CPI less used autos"})).json();
  assert.deepEqual(commands.map(({command:c})=>c.categoryGroups.map(g=>g.ids)),
    [[["cpi_detail_sa0l1e"],["cpi_detail_seha"]],[["cpi_detail_sa0l1e"],["cpi_detail_seta02"]]]);
});

test("misspelled published exclusion categories retain their complete basket", async () => {
  const text="PCE excluding Drable goods alongside CPI excluding Food, shelter, enrgy, and used cars and trucks";
  const {commands}=await (await post("/v1/interpret",{text})).json();
  assert.deepEqual(commands.map(({command:c})=>[c.action,c.categoryId,c.addToChart]),
    [["pceBasket",3,false],["cpiBasket","cpi_detail_sa0l12e4",true]]);
});

test("wealth comparisons resolve the other operand and keep targeted choices",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  const example=await parse("gimme household liabilities vesrus Dallas Fed tirmmed mean");
  assert.deepEqual([example.series,example.other],["[fl154190005]","[trimmed]"]);
  const ordinary=await parse("compare wealth held by the poorest half alongside Wage Growth Tracker: Job Switcher");
  assert.deepEqual([ordinary.series,ordinary.other],["[dfa_bottom50_level]","[wgt_data_overall_job_switcher]"]);
  const smoothed=await parse("compare wealth held by the poorest half alongside Wage Growth Tracker: Job Switcher (12-month moving average)");
  assert.deepEqual([smoothed.series,smoothed.other],["[dfa_bottom50_level]","[wgt_job_switcher_job_switcher]"]);
  const mixed=await parse("shwo S&P 500 vs top 1% wealth share");
  assert.deepEqual([mixed.indexes,mixed.macro],[["SP500"],["dfa_top1_share"]]);
});

test("clear labor and government descriptions identify their standard measures",async()=>{
  for(const [text,id] of [["show people looking for work","unemploy"],["show prime age share with a job","lns12300060"],
      ["show six months unemployed share","longterm_share"],["show government purchases","real_government"],["show output relative to CBO potential","output_gap"]]) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.equal(commands[0].command.series,"["+id+"]",text);
  }
});

test("scatter axis swaps accept short follow-ups without changing stack reversal",async()=>{
  for(const text of ["switch axis","switch axes","reverse","swap x and y","please flip the axes","could u switch the y-axis with the x-axis?"]){
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.equal(commands[0].command.action,"swapScatterAxes");
  }
  const {commands}=await (await post("/v1/interpret",{text:"reverse order"})).json();
  assert.equal(commands[0].command.action,"reorderStack");
});

test("worker health endpoint is ready", async () => {
  const response = await call("/health");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ready: true, version: 1 });
});

test("wealth comparisons preserve both percentile groups and their measures",async()=>{
  for(const [text,left,right] of [
    ["compare wealth share of the richest one percent vs poorest half","dfa_top1_share","dfa_bottom50_share"],
    ["plot dollar wealth of the botom 50% vesrus top 0.1 pct net wroth","dfa_bottom50_level","dfa_toppt1_level"],
    ["compare next nine percent wealth vs share of wealth held by the middle forty percent","dfa_next9_level","dfa_next40_share"],
  ]){
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.deepEqual(commands.map(c=>[c.command.action,c.command.series,c.command.other]),[
      ["compare","["+left+"]","["+right+"]"]]);
  }
  const {commands}=await (await post("/v1/interpret",{text:"plot income share of the richest one percent vs bottom half income share"})).json();
  assert.doesNotMatch(JSON.stringify(commands),/dfa_(top1|bottom50)_share/);
});

test("short comparisons share the stated category and index, and basket follow-ups edit the chart",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  for (const [text,expected] of [
    ["show new car inflation",{action:"range",series:"[pce_detail_price_5]",rate:"year"}],
    ["show used car prices",{action:"range",series:"[pce_detail_price_12]",rate:"level"}],
    ["new cars CPI inflation",{action:"range",series:"[cpi_detail_ss45011]",rate:"year"}],
    ["add CPI used vehicle price index",{action:"select",series:"[cpi_detail_seta02]",rate:"level"}],
    ["plot new vehicle inflation from 2019-01 to 2024-12",
      {action:"range",series:"[pce_detail_price_5]",rate:"year",period:["2019-01","2024-12"]}],
  ]) assert.deepEqual(await parse(text),expected,text);
  assert.deepEqual(await parse("show used vs new car inflation"),
    {action:"compare",series:"[pce_detail_price_12]",other:"[pce_detail_price_5]",rate:"year"});
  assert.deepEqual(await parse("used vs new car price indexes"),
    {action:"compare",series:"[pce_detail_price_12]",other:"[pce_detail_price_5]",rate:"level"});
  assert.deepEqual(await parse("pls show new vs pre-owned vehicles CPI inflation from 2010-01 to 2025-12"),
    {action:"compare",series:"[cpi_detail_seta01]",other:"[cpi_detail_seta02]",rate:"year",period:["2010-01","2025-12"]});
  assert.deepEqual(await parse("headline vs core CPI"),{action:"compare",series:"[cpi]",other:"[core_cpi]",rate:"year"});
  assert.deepEqual(await parse("compare 2 vs 10 year treasury yields"),
    {action:"compare",series:"[treasury_2y]",other:"[treasury_10y]"});
  for (const phrase of ["i wanted that in CPI","change to CPI","could you switch this to CPI instead?"])
    assert.deepEqual(await parse(phrase),{action:"switchInflationBasket",basket:"cpi"});
  assert.deepEqual(await parse("change to PCE"),{action:"switchInflationBasket",basket:"pce"});
  assert.equal((await parse("show CPI")).action,"range");
});

test("Treasury curves distinguish yesterday from the previous close and accept the breakeven title",async()=>{
  for (const [text,mode,dates] of [
    ["show nominal Treasury yield curve for yesterday","nominal",["yesterday"]],
    ["show the Treasury yield curve as of yesterday","nominal",["yesterday"]],
    ["show Treasury yield curve for previous trading day","nominal",["previous"]],
    ["show Treasury yield curve for the previous trading day","nominal",["previous"]],
    ["show real Treasury yield curve for yesterday vs previous close","real",["yesterday","previous"]],
    ["show Treasury breakeven inflation curve for Jan 3 2024","breakeven",["2024-01-03"]],
    ["Treasury breakeven inflation curve","breakeven",["latest"]],
    ["show breakeven Treasury yield curve for Jan 3 2024","breakeven",["2024-01-03"]],
  ]) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.equal(commands.length,1,text);
    assert.deepEqual(commands[0].command,{action:"treasuryCurve",mode,dates},text);
  }
});

test("combined Treasury curves keep both series and the requested observation dates",async()=>{
  const parse=async text=>{
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.equal(commands.length,1,text);
    return commands[0].command;
  };
  for (const [text,dates] of [
    ["show nominal and real Treasury yield curves for Jan 3 2024",["2024-01-03"]],
    ["show real and nominal Treasury yield curves for Jan 3 2024",["2024-01-03"]],
    ["show real and nominal Treasury yield curves for January 3rd, 2024",["2024-01-03"]],
    ["show nominal and real Treasury yield curves for 3 Jan 2024",["2024-01-03"]],
    ["show nominal vs real Treasury yield curve",["latest"]],
    ["show real vs. nominal Treasury yield curves for 2024-01-03",["2024-01-03"]],
    ["show nominal versus real Treasury yield curves for 1/3/2024",["2024-01-03"]],
    ["show the nominal and real Treasury yield curves for 2024 vs 2025",["2024","2025"]],
    ["show nominal and real Treasury yield curves for Jan 3, 2024 and Jan 5, 2024",["2024-01-03","2024-01-05"]],
  ]) assert.deepEqual(await parse(text),{action:"treasuryCurve",mode:"both",dates},text);
  assert.notEqual((await parse("show nominal and real Treasury yield curves for February 30 2024"))?.action,"treasuryCurve");
  assert.deepEqual(await parse("show nominal and real GDP since 2019"),
    {action:"comparePriceBasis",series:"GDP",nominalFirst:true,rate:"level",period:["2019",null]});
  assert.deepEqual(await parse("show nominal and real 10-year Treasury yields"),
    {action:"comparePriceBasis",series:"10-year Treasury yields",nominalFirst:true,rate:"level"});
  assert.deepEqual(await parse("show nominal and real consumer spending"),
    {action:"compare",series:"[nominal_pce]",other:"[real_pce]"});
});

test("labor comparisons recover shared wording and allow measure follow-ups",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  const education=await parse("shwo college v. high school unemployment from 2010-01 to 2024-12");
  assert.deepEqual(education.groups,["bachelor's degree or higher","high school no college"]);
  assert.equal(education.measure,"unemployment");
  assert.deepEqual(education.period,["2010-01","2024-12"]);
  const age=await parse("employment for youth compared with 55 and older");
  assert.deepEqual(age.groups,["ages 16-24","age 55+"]);
  const sectors=await parse("manufacturing employment vs construction");
  assert.equal(sectors.action,"industry");
  assert.equal(sectors.sector,"manufacturing vs construction");
  assert.deepEqual(await parse("real vs nominal hourly wages"),
    {action:"compare",series:"[real_ces0500000003]",other:"[ces0500000003]",rate:"level"});
  assert.deepEqual(await parse("what about unemployment for those groups"),{action:"switchLaborMeasure",measure:"unemployment"});
  assert.deepEqual(await parse("change to employment"),{action:"switchLaborMeasure",measure:"employment"});
});

test("catalog names preserve the labor measure, age band, and price basis", async () => {
  for (const [text,expected] of [
    ["unemployed of 25 year olds",["lns14000089","lns13000089","lns14000060","lns13000060"]],
    ["how many 25-year-olds are out of work?",["lns13000089","lns13000060"]],
    ["hires: total nonfarm",["jtshir","jtshil"]],
    ["number of unemployed among people aged 25 to 34","lns13000089"],
    ["jobless rate among 25-34 year-olds","lns14000089"],
    ["LFPR","civpart"],
    ["inflation-adjusted spending on goods","pce_detail_real_2"],
    ["personal consumption expenditures price index for pharmaceutical products","pce_detail_price_122"],
  ]) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.equal(commands.length,1,text);
    const c=commands[0].command;
    if (Array.isArray(expected)) {
      assert.equal(c.action,"catalogSeriesChoice",text);
      assert.deepEqual(new Set(c.candidates),new Set(expected),text);
    } else assert.deepEqual(c,{action:"range",series:"["+expected+"]"},text);
  }
});
test("interpretation matches the current rules across chart families and follow-ups", async () => {
  const requests = [
    "How much did housing, core goods, and food and energy add to headline CPI?",
    "Show the gasoline price index since January 2020",
    "Show core PCE excluding housing and health care",
    "Stack these series",
    "Overlay headline CPI as a line",
    "Put the second series on the right axis",
    "Show the gap between the two series",
    "Add the historical average",
    "Do the same for core PCE in 3m annualized",
    "Show the last 5 years",
    "Shade March 2020 to June 2020 and label it COVID",
    "Show the Treasury yield curve",
    "Compare real consumer spending across the 2007 and 2020 recessions",
    "Show core PCE then add the 2% target then undo",
  ];
  for (const text of requests) {
    const response = await post("/v1/interpret", { text });
    const result = await response.json();
    assert.equal(response.status, 200, text + " " + JSON.stringify(result));
    const expected = grammar.split(text).map(part => {
      const command = grammar.parse(part);
      if (part==="Show core PCE") command.series="[core]";
      if (part==="Overlay headline CPI as a line") {
        command.action="select";
        command.series="[cpi]";
      }
      if (part==="Show core PCE excluding housing and health care")
        command.categoryGroups=[{text:"housing",ids:[153]},{text:"health care",ids:[172]}];
      return { text: part, command, intent: grammar.chartRequestIntent(command, part) };
    });
    assert.deepEqual(result.commands, JSON.parse(JSON.stringify(expected)), text);
  }
});
test("autocomplete completes indicators, comparison operands, dates and chart edits", async () => {
  const cases = [
    ["Show Dal", "las Fed trimmed mean"],
    ["Show core PCE against head", "line PCE"],
    ["show between January 2020", " and "],
    ["show core PCE then Show Dal", "las Fed trimmed mean"],
    ["start y-axis", " at "],
  ];
  for (const [text, suffix] of cases) {
    const response = await post("/v1/complete", { text });
    const result = await response.json();
    assert.equal(response.status, 200, text + " " + JSON.stringify(result));
    assert.equal(result.suffix, suffix, text + " " + JSON.stringify(result));
    assert(result.choices.length <= 8);
  }
});
test("autocomplete uses the chart's current components and supported rates", async () => {
  const cases = [
    { text: "Reorder the stack with Housing, ", context: { stack: ["Housing", "Core goods", "Food and energy"] },
      choices: ["Reorder the stack with Housing, Core goods", "Reorder the stack with Housing, Food and energy"] },
    { text: "Add the", context: { removed: ["pre-pandemic average (Core PCE)", "2015â€“2019 average (Core CPI)"] },
      choices: ["Add the pre-pandemic average (Core PCE)", "Add the 2015â€“2019 average (Core CPI)"] },
    { text: "Make both", context: { total: 2, rates: ["year"] }, suffix: " lines", forbidden: /m\/m|monthly/ },
    { text: "Unemployment for bla", suffix: "ck" },
    { text: "Add the 75th", suffix: " percentile of weekly earnings" },
    { text: "Show housing starts in", suffix: " levels" },
    { text: "show me wages in constr", suffix: "uction" },
    { text: "cyclical", suffix: " and acyclical" },
    { text: "cumulative growth of super", suffix: "core since " },
    { text: "show perm", suffix: "its" },
    { text: "detrend core PCE using", suffix: " a linear trend" },
  ];
  for (const { text, context, choices, suffix, forbidden } of cases) {
    const response = await post("/v1/complete", { text, context });
    assert.equal(response.status, 200, text);
    const result = await response.json();
    if (choices) assert.deepEqual(result.choices, choices, text);
    if (suffix) assert.equal(result.suffix, suffix, text);
    if (forbidden) assert.doesNotMatch(result.choices.join("\n"), forbidden, text);
  }
});

test("the dashboard can call the API and the public route does not serve source", async () => {
  const response = await post("/v1/interpret", { text: "Show Core PCE" });
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowed);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const preflight = await call("/v1/complete", {
    method: "OPTIONS", headers: { Origin: allowed, "Access-Control-Request-Method": "POST" },
  });
  assert.equal(preflight.status, 204);
  assert.equal((await post("/v1/interpret", { text: "Show Core PCE" }, "https://other.example")).status, 403);
  for (const path of ["/worker.mjs", "/chart-commands.cjs", "/catalog.json"])
    assert.equal((await call(path)).status, 404, path);
  assert.equal((await post("/v1/interpret", { text: "a".repeat(601) })).status, 400);
  assert.equal((await post("/v1/interpret", { text: "a".repeat(5000) })).status, 413);
});

test("adding an unambiguous catalog name preserves add intent and resolves the exact series", async () => {
  const {catalog,interpret}=await import("./financial-interpret.cjs").then(module=>module.default);
  const labels=new Map();
  for (const row of catalog) for (const label of row.labels) {
    const key=label.trim().toLowerCase().replace(/^the\s+/,"").replace(/\s+/g," ");
    const ids=labels.get(key) || new Set();
    ids.add(row.id);
    labels.set(key,ids);
  }
  for (const [label,ids] of labels) {
    if (ids.size!==1) continue;
    const id=[...ids][0], text="add "+label;
    const command=interpret(text);
    if (catalog.some(row=>row.id===id && row.stock)) {
      assert.equal(command.action,"stockIndex",text);
      assert.equal(command.add,true,text);
      assert.deepEqual(command.indexes,[id],text);
      continue;
    }
    assert.equal(command?.action,"select",text);
    assert.equal(command.series,"["+id+"]",text);
    assert.equal(grammar.chartRequestIntent(command,text),"add",text);
  }
  for (const [text,indexes] of [
    ["add nasdaq",["NASDAQCOM"]],["overlay the Nasdaq-100 on this chart",["NASDAQ100"]],
    ["add SPX",["SP500"]],["add ^IXIC",["NASDAQCOM"]],
    ["add S and P 500 and nasdaq",["NASDAQCOM","SP500"]],
    ["compare S and P 500 and NDX",["NASDAQ100","SP500"]]
  ]) {
    const reply=await post("/v1/interpret",{text});
    const {commands}=await reply.json();
    assert.equal(commands.length,1,text);
    assert.deepEqual(commands[0].command.indexes,indexes,text);
    assert.equal(commands[0].command.action,"stockIndex",text);
  }
});

test("Nasdaq autocomplete presents one choice per benchmark and accepts ticker shortcuts", async () => {
  for (const [text,choices] of [
    ["add nasdaq",["add Nasdaq Composite","add Nasdaq-100"]],
    ["plot NDX",["plot Nasdaq-100"]],
    ["compare core PCE with Nasdaq",["compare core PCE with Nasdaq Composite","compare core PCE with Nasdaq-100"]]
  ]) {
    const reply=await post("/v1/complete",{text});
    assert.deepEqual((await reply.json()).choices,choices);
  }
});

test("an exact shared series name is preserved for the chart's disambiguation menu", async () => {
  const name="Religious organizations' services to households prices (PCE)";
  const reply=await post("/v1/interpret",{text:"add "+name});
  const {commands}=await reply.json();
  assert.equal(commands.length,1);
  assert.deepEqual(commands[0].command,{action:"select",series:name});
});

test("market commands plot the S&P 500 and named benchmarks resolve directly",async()=>{
  for (const text of ["show the stock market","stock market","show US stocks","show me the stock market","how is the stock market doing"]) {
    const reply=await post("/v1/interpret",{text});
    const {command}=(await reply.json()).commands[0];
    assert.equal(command.action,"stockIndex",text);
    assert.deepEqual(command.indexes,["SP500"],text);
  }
  for (const text of ["show Russell 2000","plot russel","show RUT"]) {
    const reply=await post("/v1/interpret",{text});
    assert.deepEqual((await reply.json()).commands[0].command.indexes,["RUT"],text);
  }
});

test("JOLTS comparison operands resolve to the published rates", async () => {
  const text = "compare JOLTS hires rate vs quits rate from 2019-01 to 2024-01";
  const reply = await post("/v1/interpret", {text});
  const {command} = (await reply.json()).commands[0];
  assert.deepEqual(command, {action:"compare", series:"[jtshir]", other:"[jtsqur]", period:["2019-01","2024-01"]});
});

test("common shorthand and typos preserve the intended follow-up", async () => {
  const cases = [
    ["put second line right axis", {action:"axis", axis:"right", series:"second line"}],
    ["maek both lines dashed", {action:"styleAll", line:"dashed", count:2}],
    ["alig start date w data", {action:"alignDataStart"}],
    ["tak y/y", {action:"periodGrowth", growth:"year"}],
  ];
  for (const [text, expected] of cases) {
    const reply = await post("/v1/interpret", {text});
    assert.deepEqual((await reply.json()).commands[0].command, expected, text);
  }
});

test("plain comparisons resolve both operands with dates, informal leads and misspellings", async () => {
  const requests = [
    ["give me a chart of real consumer spending vs 10-year Treasury yield from 2020-07 to 2022-03","real_pce","treasury_10y",["2020-07","2022-03"]],
    ["plot croe PCE vs vacancies per unemployed worker from 2001-01 to 2013-09","core","vacancy_unemployment",["2001-01","2013-09"]],
    ["what does the data say about real investment in data centers vs 10y minus 2y Treasury yield from 2020-07 to 2022-03","real_data_centers","treasury_10y_2y",["2020-07","2022-03"]],
    ["compare WTI and 30-year mortgage rate since January 2019","commodity_wti","mortgage_rate_30y",["January 2019",null]],
    ["show Core PCE against Core CPI from 2001-01 to 2007-01","core","core_cpi",["2001-01","2007-01"]],
  ];
  for (const [text,left,right,period] of requests) {
    const reply = await post("/v1/interpret",{text});
    const {command} = (await reply.json()).commands[0];
    assert.deepEqual(command,{action:"compare",series:"["+left+"]",other:"["+right+"]",period},text);
  }
});

test("education questions distinguish college graduates and the standard attainment groups", async () => {
  for (const [text,measure,count] of [
    ["what's the unemployment rate for college educated people","unemployment",1],
    ["show employment by education level","employment",4],
    ["wages by education level","wages",4],
  ]) {
    const reply = await post("/v1/interpret",{text});
    const {command} = (await reply.json()).commands[0];
    assert.equal(command.action,"demographics");
    assert.equal(command.measure,measure);
    assert.equal(command.groups.length,count);
    assert.ok(command.groups.includes("bachelor's degree or higher"));
  }
});

test("bare, relative, and dated stock comparisons retain both operands", async () => {
  const cases = [
    ["WTI vs corn", {action:"compare", series:"[commodity_wti]", other:"[commodity_corn]"}],
    ["WTI versus corn since 2010", {action:"compare", series:"[commodity_wti]", other:"[commodity_corn]", period:["2010",null]}],
    ["which has moved more, core PCE or headline CPI?", {action:"compare", series:"[core]", other:"[cpi]", compareMovement:true}],
    ["compare the S&P 500 and core PCE since 2000", {action:"stockIndex", indexes:["SP500"], macro:["core"], period:["2000",null]}],
    ["compare Russell 2000 with the unemployment rate from 2000-01 to 2020-01", {action:"stockIndex", indexes:["RUT"], macro:["unrate"], period:["2000-01","2020-01"]}],
  ];
  for (const [text, expected] of cases) {
    const {commands} = await (await post("/v1/interpret", {text})).json();
    assert.deepEqual(commands[0]?.command, expected, text);
  }
});

test("CPS demographic requests distinguish rates from counts", async () => {
  const cases = [
    ["how many women are employed", "employment", ["women"], true],
    ["how many Black workers are unemployed", "unemployment", ["black"], true],
    ["show employment for people with disabilities", "employment", ["disability"], false],
    ["unemployment for foreign-born workers vs native-born workers", "unemployment", ["foreign born","native born"], false],
    ["unemployment rate for college students", "unemployment", ["college students"], false],
    ["show employment for Asian women", "employment", ["asian women"], false],
  ];
  for (const [text, measure, groups, countOnly] of cases) {
    const {commands} = await (await post("/v1/interpret", {text})).json();
    const command = commands[0]?.command;
    assert.equal(command?.action,"demographics",text);
    assert.equal(command.measure,measure,text);
    assert.deepEqual(command.groups,groups,text);
    assert.equal(Boolean(command.countOnly),countOnly,text);
  }
});

test("two-series requests preserve standalone names, choices and comparison dates",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  const alone=await parse("plot core consumer price inflation");
  const pair=await parse("plot jobless rate and core consumer price inflation");
  assert.deepEqual([pair.series,pair.other],["[unrate]",alone.series]);
  const age="unemployed of 25 year olds";
  const cmd=await parse("plot core CPI and "+age);
  const choice=await parse(age);
  assert.deepEqual(cmd.comparisonOperands,[{series:"[core_cpi]"},{label:age,candidates:choice.candidates,reason:choice.reason}]);
  const dated=await parse("Which moved more, Hires: Total Nonfarm or Headline CPI from 2018-01 to 2025-12?");
  assert.deepEqual(dated.comparisonOperands[0].candidates,["jtshir","jtshil"]);
  assert.equal(dated.other,"[cpi]");
  assert.equal(dated.compareMovement,true);
  assert.deepEqual(dated.period,["2018-01","2025-12"]);
  const both=await parse("plot layoffs and discharges: total nonfarm and hires: total nonfarm");
  assert.deepEqual(both.comparisonOperands.map(o=>o.candidates),[["jtsldr","jtsldl"],["jtshir","jtshil"]]);
});

test("catalog qualifiers, loose economic names and ambiguous source codes preserve the other operand",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  assert.equal((await parse("plot history of the series PCE without food and energy and unemployment rate")).series,"[core]");
  assert.equal((await parse("plot US dollar strength observations and core CPI")).series,"[dtwexbgs]");
  const housing=await parse("plot unemployment rate and housing costs");
  assert.equal(housing.series,"[unrate]");
  assert.ok(housing.comparisonOperands[1].candidates.includes("cpi_shelter"));
  assert.equal((await parse("BLS observations for core CPI")).series,"[core_cpi]");
  assert.deepEqual((await parse("BEA observations for core CPI")).candidates,["core_cpi"]);
  assert.equal((await parse("plot DOSTRC and unemployment rate")).series,"[pce_detail_nominal_162]");
});

test("plain comparisons resolve broad equity, rate, and commodity requests",async()=>{
  const cases=[
    ["I want to see the stock market against interest rates",["SP500","treasury_10y"]],
    ["I'd like to see policy rates versus Nasdaq",["NASDAQCOM","effective_fed_funds"]],
    ["stocks against mortgage rates from 2019-01 to 2025-12",["SP500","mortgage_rate_30y"]],
    ["can u show oil prices alongside infaltion",["[commodity_wti]","[headline]"]],
    ["pls show manufacturing output vs headline CPI",["[manufacturing_production]","[cpi]"]],
    ["core PCE inflation against jobless rate",["[core]","[unrate]"]],
  ];
  for (const [text,expected] of cases) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    const command=commands[0].command;
    const actual=command.action==="stockIndex" ? [...command.indexes,...command.macro] : [command.series,command.other];
    assert.deepEqual(actual,expected,text);
    if (text.includes("2019-01")) assert.deepEqual(command.period,["2019-01","2025-12"]);
  }
});

test("open jobs default to counts while explicit rate requests use the rate",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  assert.equal((await parse("open jobs")).series,"[jtsjol]");
  assert.equal((await parse("job openings")).series,"[jtsjol]");
  assert.equal((await parse("open jobs rate")).series,"[jtsjor]");
  for (const [text,left,right] of [
    ["open jobs vs initial claims","jtsjol","icsa"],
    ["quits rate alongside open jobs","jtsqur","jtsjol"],
    ["number of open jobs vs quit rate","jtsjol","jtsqur"],
    ["open jobs rate vs quits rate","jtsjor","jtsqur"],
    ["open jobs vs job openings rate","jtsjol","jtsjor"],
  ]) {
    const command=await parse(text);
    assert.equal(command.action,"compare",text);
    assert.deepEqual([command.series,command.other],["["+left+"]","["+right+"]"],text);
  }
  const ambiguous=await parse("unfilled jobs vs initial claims");
  assert.deepEqual(ambiguous.comparisonOperands[0].candidates,["jtsjol","jtsjor"]);
  assert.match(ambiguous.comparisonOperands[0].reason,/number of job openings or the job openings rate/);
  assert.equal(ambiguous.other,"[icsa]");
});

test("analyst shorthand preserves chart operands and follow-up edits",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  for (const [text,series,other] of [
    ["compare core CPI inflation and savings rate","core_cpi","personal_saving_rate"],
    ["industrial production index vs 10y minus 3m Treasury yield","industrial_production","treasury_10y_3m"],
    ["chart job openings next to JOLTS quits rate","jtsjol","jtsqur"],
    ["energy CPI vs effective fed funds rate","cpi_energy","effective_fed_funds"],
  ]) {
    const command=await parse(text+" from 2015-01 to 2024-12");
    assert.deepEqual(command,{action:"compare",series:"["+series+"]",other:"["+other+"]",period:["2015-01","2024-12"]});
  }
  assert.deepEqual(await parse("swap scatter axes"),{action:"swapScatterAxes"});
  assert.deepEqual(await parse("make both lines dotted"),{action:"styleAll",line:"dotted",count:2});
});

test("standalone charts and additions resolve the same published indicators",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0];
  for (const [text,id] of [
    ["show real PCE","real_pce"], ["plot 10y minus 2y Treasury yield","treasury_10y_2y"],
    ["pull up 10y minus 3m Treasury yield","treasury_10y_3m"],
    ["show open jobs","jtsjol"],
  ]) {
    const request=await parse(text+" from 2015-01 to 2024-12");
    assert.equal(request.intent,"replace");
    assert.deepEqual(request.command,{action:"range",series:"["+id+"]",period:["2015-01","2024-12"]});
  }
  for (const [text,id,type] of [
    ["GZ credit spread too","gz_credit_spread"], ["and JOLTS job openings rate?","jtsjor"],
    ["also show JOLTS job openings rate","jtsjor"],
    ["include open jobs","jtsjol"], ["add industrial production index","industrial_production"],
    ["add total housing starts","housing_starts"], ["also show nonfarm payroll growth","payems_change"],
    ["add Gilchrist-Zakrajsek spread","gz_credit_spread"], ["put broad US dollar index on the same chart","dtwexbgs"],
    ["overlay effective fed funds rate as a line","effective_fed_funds","line"],
    ["overlay energy CPI as a line","cpi_energy","line"],
    ["add core PCE inflation to this chart","core"],
    ["put real PCE on the same chart","real_pce"],
    ["include 10y minus 3m Treasury yield","treasury_10y_3m"],
  ]) {
    const request=await parse(text);
    assert.equal(request.intent,"add");
    assert.deepEqual(request.command,{action:"select",series:"["+id+"]",...(type ? {type} : {})});
  }
});

test("single line patterns target one plotted position or a named indicator",async()=>{
  for (const [text,series,line] of [
    ["make the first line dashed","the first line","dashed"],
    ["make the third line dotted","the third line","dotted"],
    ["make the second line bold","the second line","bold"],
    ["make 10y minus 2y Treasury yield solid","[treasury_10y_2y]","regular"],
    ["make GZ credit spread dotted","[gz_credit_spread]","dotted"],
  ]) {
    const response=await post("/v1/interpret",{text});
    const request=(await response.json()).commands[0];
    assert.equal(request.intent,"edit",text);
    assert.deepEqual(request.command,{action:"linePattern",series,line},text);
  }
});

test("macro briefing comparisons preserve published measures and the date window",async()=>{
  for (const [text,left,right] of [
    ["graph real GDP against real private domestic demand","real_gdp","real_private_final"],
    ["compare average of real GDP and GDI and real final sales to private domestic purchasers","real_gdp_gdi_average","real_private_final"],
    ["plot real income less transfers vs real manufacturing and trade sales","real_income_ex_transfers","real_manufacturing_trade_sales"],
    ["compare market-based core PCE and Cleveland Fed median PCE","market_core","median_pce"],
    ["Michigan 1-year inflation expectations vs ACM 10-year term premium","exp_mich_1","treasury_term_premium_10y"],
    ["show 2s10s slope alongside excess bond premium","treasury_10y_2y","excess_bond_premium"],
    ["compare federal budget deficit as a share of GDP and debt held by the public as a share of GDP","federal_deficit_gdp","federal_debt_public_gdp"],
  ]) {
    const response=await post("/v1/interpret",{text:text+" from 2015-01 to 2024-12"});
    const request=(await response.json()).commands[0];
    assert.equal(request.intent,"replace",text);
    assert.deepEqual(request.command,{action:"compare",series:"["+left+"]",other:"["+right+"]",period:["2015-01","2024-12"]},text);
  }
  for (const [text,id] of [
    ["show private demand","real_private_final"],
    ["plot average of real GDP and GDI","real_gdp_gdi_average"],
    ["show real income less transfers","real_income_ex_transfers"],
    ["show 2s10s slope","treasury_10y_2y"],
    ["show debt held by the public as a share of GDP","federal_debt_public_gdp"],
  ]) {
    const response=await post("/v1/interpret",{text});
    const request=(await response.json()).commands[0];
    assert.deepEqual(request.command,{action:"range",series:"["+id+"]"},text);
  }
});

test("informal macro follow-ups add a series or edit the current chart",async()=>{
  for (const [text,intent,command] of [
    ["add private demand","add",{action:"select",series:"[real_private_final]"}],
    ["tack on private demand GDP","add",{action:"select",series:"[real_private_final]"}],
    ["throw real 10yr on","add",{action:"select",series:"[treasury_real_10y]"}],
    ["2s10 curve too","add",{action:"select",series:"[treasury_10y_2y]"}],
    ["and the V U ratio?","add",{action:"select",series:"[vacancy_unemployment]"}],
    ["yer over yer","edit",{action:"periodGrowth",growth:"year"}],
    ["mom pls","edit",{action:"periodGrowth",growth:"month"}],
    ["qtr on qtr","edit",{action:"periodGrowth",growth:"quarter"}],
    ["just show the last 5 years","edit",{action:"range",years:"5"}],
    ["show only the last 2 years","edit",{action:"range",years:"2"}],
    ["show me just the past 5 years","edit",{action:"range",years:"5"}],
    ["plot only the last 18 months","edit",{action:"range",months:18}],
    ["5yr lookback","edit",{action:"range",years:"5"}],
    ["18mo window","edit",{action:"range",months:18}],
    ["past 8 qtrs only","edit",{action:"range",months:24}],
  ]) {
    const response=await post("/v1/interpret",{text});
    const request=(await response.json()).commands[0];
    assert.equal(request.intent,intent,text);
    assert.deepEqual(request.command,command,text);
  }
});

test("informal category exclusions preserve the basket, rate, and date range",async()=>{
  const examples=[
    ["show PCE less new car","pceBasket",6,"year"],
    ["show CPI less new car","cpiBasket","cpi_detail_seta01","year"],
    ["show CPI less new cars only","cpiBasket","cpi_detail_ss45011","year"],
    ["show CPI less food and energy","cpiBasket","cpi_detail_sa0l1e","year"],
    ["can u plot m/m CPI without new cra from 2018-01 to 2024-12","cpiBasket","cpi_detail_seta01","monthly"],
    ["Show PCE less shoe","pceBasket",112,"year"],
  ];
  for (const [text,action,category,rate] of examples) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    const command=commands[0].command;
    assert.deepEqual([command.action,command.categoryId,command.rate || "year"],[action,category,rate],text);
    if (text.includes("2018-01")) assert.deepEqual(command.period,["2018-01","2024-12"]);
  }
  const {commands}=await (await post("/v1/interpret",{text:"Show CPI less PCE"})).json();
  assert.equal(commands[0].command.action,"namedGap");
});

test("conversational chart requests protect named operands and distinguish view edits",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  for(const text of ["last 5 years please","Zoom in to the last 5 years.","Actually, show me the last 5 years."])
    assert.deepEqual(await parse(text),{action:"range",years:"5"});
  assert.deepEqual(await parse("what about since 2020?"),{action:"range",period:["2020",null]});
  assert.deepEqual(await parse("can I see that as bars?"),{action:"styleAll",type:"bar"});
  assert.equal((await parse("take the last one off")).series,"last");
  assert.deepEqual(await parse("just keep the participation line"),{action:"keepPlotted",series:"participation"});
  assert.equal((await parse("I saw a post about the jobless rate. Can you chart it?")).series,"[unrate]");
  assert.equal((await parse("can you add first-time unemployment claims to that?")).series,"[icsa]");
  assert.equal((await parse("also show headline CPI")).action,"select");
  assert.equal((await parse("did real GDP move more than core CPI?")).compareMovement,true);
  const comparison=await parse("what's the difference between U-3 and U-6? plot both");
  assert.deepEqual([comparison.series,comparison.other],["[unrate]","[u6rate]"]);
  const dated=await parse("show housing costs since 2020");
  assert.ok(dated.candidates.includes("cpi_shelter"));assert.deepEqual(dated.period,["2020",null]);
  assert.equal((await parse("also show housing costs")).addToChart,true);
});

test("percent targets accept common ways of naming the level",async()=>{
  const phrases=[
    ["add the 2% target",2],
    ["add my 2 percent target",2],
    ["put 2% as the target on my chart",2],
    ["draw our inflation target set to 2.5 percent",2.5],
    ["add a two percent inflation objective for this chart",2],
  ];
  for (const [text,level] of phrases) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.deepEqual(commands[0].command,{action:"referenceLine",level,target:true,label:null},text);
  }
});

test("exclusion and target follow-ups are chart edits",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0];
  for (const text of ["take out washing machines too","also drop washing machines","take washing machines out as well"]) {
    const {command,intent}=await parse(text);
    assert.deepEqual([command.action,command.pce.categoryId,command.cpi.categoryId,intent],
      ["extendInflationExclusion",30,"cpi_detail_sehk01","edit"],text);
  }
  assert.deepEqual((await parse("change the target to 3%")).command,{action:"changeReference",level:3,targetOnly:true});
  assert.deepEqual((await parse("move the 2% target up to 3%")).command,
    {action:"changeReference",level:3,targetOnly:true,previousLevel:2});
  assert.deepEqual((await parse("adjust the reference line to 3 percent")).command,
    {action:"changeReference",level:3,targetOnly:false});
});

test("Michigan defaults to overall survey sentiment and honors specific measures",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  for (const text of ["Michigan","show Michigan survey","could you show me UMich?","University of Michigan consumer sentiment"])
    assert.deepEqual(await parse(text),{action:"range",series:"[consumer_sentiment]"},text);
  assert.deepEqual(await parse("Michigan vs CPI"),{action:"compare",series:"[consumer_sentiment]",other:"[cpi]"});
  assert.deepEqual(await parse("add Michigan"),{action:"select",series:"[consumer_sentiment]"});
  assert.deepEqual(await parse("put Michigan on the right axis"),{action:"axis",axis:"right",series:"[consumer_sentiment]"});
  assert.deepEqual(await parse("remove Michigan too"),{action:"deselect",series:"[consumer_sentiment]"});
  for (const [text,id] of [["Michigan current conditions","consumer_conditions"],["Michigan consumer expectations","consumer_expectations"],
    ["Michigan one-year inflation expectations","exp_mich_1"],["UMich long-term inflation expectations","exp_mich_5_10"]])
    assert.equal((await parse(text)).series,"["+id+"]",text);
  const autocomplete=await (await post("/v1/complete",{text:"show Michig"})).json();
  assert.ok(autocomplete.choices.some(choice=>/michigan consumer sentiment/i.test(choice)));
});

test("consumer spending rankings distinguish levels and nominal growth",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  assert.deepEqual(await parse("what's the largest contributor to consumer spending"),{action:"spendingRanking",growth:false});
  const growth=await parse("what was the biggest contributor to nominal consumer spending growth in October 2026?");
  assert.deepEqual(growth,{action:"spendingRanking",growth:true,period:["October 2026","October 2026"]});
  assert.notEqual((await parse("what is the largest contributor to consumer spending inflation"))?.action,"spendingRanking");
});

test("dated trends produce an overlay and retain the whole requested date",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0];
  for (const text of ["add a linear trend line starting in 2020-01",
                      "draw a straight-line trendline beginning in January 2020",
                      "fit a linear trend from 1/2020"]) {
    const {command}=await parse(text);
    assert.deepEqual(command,{action:"overlay",kind:"trend",trend:"linear",period:["2020-01",null],datedTrend:true},text);
  }
  assert.deepEqual((await parse("add a linear trend line starting in ?")).command,{action:"chooseTrendStart"});
  const bounded=(await parse("add a linear trend for CPI from Jan 2020 through October 2024")).command;
  assert.equal(bounded.series,"CPI");
  assert.deepEqual(bounded.period,["2020-01","2024-10"]);
});

test("unnamed baseline follow-ups operate on the plotted data",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  const period=["2015-01","2016-12"];
  for (const text of ["take relative to its 2015-16 avg","relative to its 2015–16 avg",
    "substract its January 2015 to December 2016 average",
    "subtract its average from 2015 through 2016 from it","demean using the 2015–2016 mean"])
    assert.deepEqual(await parse(text),{action:"overlay",kind:"relative",period,allPlotted:true},text);
  assert.deepEqual(await parse("show both series relative to their 2015-16 avg"),
    {action:"overlay",kind:"relative",period,allPlotted:true,count:2});
  assert.deepEqual(await parse("subtract its trailing 10-year average"),
    {action:"overlay",kind:"relativeTrailing",years:10,allPlotted:true});
  assert.deepEqual(await parse("add its 2015-16 mean"),
    {action:"overlay",kind:"benchmark",period,allPlotted:true,addToChart:true});
  for (const [text,kind] of [["take ln","log"],["take the first difference","difference"],
    ["detrend using a linear trend","detrend"]])
    assert.deepEqual(await parse(text),{action:"overlay",kind,allPlotted:true,...(kind==="detrend" ? {trend:"linear"} : {})});
  const named=await parse("show Core PCE relative to its 2015-16 avg");
  assert.equal(named.kind,"relative");
  assert.equal(named.series,"Core PCE");
});

test("date follow-ups and trend start edits keep their chart context",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  for (const [text,relative] of [["what about last year?","year"],["and what about the previous year?","year"],
    ["how about last quarter?","quarter"],["what about last month?","month"]])
    assert.deepEqual(await parse(text),{action:"followUpPeriod",relative},text);
  assert.deepEqual(await parse("same for 2024"),{action:"followUpPeriod",period:["2024","2024"]});
  for (const text of ["show that since 2021","show me this since 2021","plot it since 2021","display this chart since 2021"])
    assert.deepEqual(await parse(text),{action:"range",period:["2021",null]},text);
  assert.deepEqual(await parse("show that for the last 5 years"),await parse("show the last 5 years"));
  assert.deepEqual(await parse("show it since January 2020"),await parse("since January 2020"));
  for (const text of ["start the trend in 2015 instead","move the trend start date to Jan 2015",
    "set the start of the trend to January 2015"])
    assert.deepEqual(await parse(text),{action:"editTrendStart",start:"2015-01"},text);
  assert.deepEqual(await parse("start the trend in nonsense instead"),{action:"editTrendStart"});
  assert.equal((await parse("what about Nasdaq?")).action,"stockIndex");
});

test("the SF Fed proxy rate is distinct from the effective federal funds rate",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  for (const text of ["SF Fed proxy rate","plot proxy federal funds rate","show San Francisco Fed proxy funds rate"])
    assert.deepEqual(await parse(text),{action:"range",series:"[sf_fed_proxy_funds_rate]"},text);
  assert.deepEqual(await parse("add the proxy rate"),{action:"select",series:"[sf_fed_proxy_funds_rate]"});
  assert.deepEqual(await parse("what is the SF Fed proxy rate?"),
    {action:"catalogQuestion",series:"[sf_fed_proxy_funds_rate]"});
  assert.deepEqual(await parse("compare the proxy rate and fed funds rate"),
    {action:"compare",series:"[sf_fed_proxy_funds_rate]",other:"[effective_fed_funds]"});
  const dated=await parse("show San Francisco Fed proxy funds rate from 2010-01 to 2025-12");
  assert.equal(dated.series,"[sf_fed_proxy_funds_rate]");
  assert.deepEqual(dated.period,["2010-01","2025-12"]);
});

test("Michigan inflation wording chooses the appropriate expectation horizon or asks",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  for (const [text,id] of [
    ["What inflation do Michigan households expect in the next 12 months?","exp_mich_1"],
    ["UMich inflation expectations 5 years ahead","exp_mich_5_10"],
    ["Michigan 5y inflation","exp_mich_5_10"],
    ["Michigan consumer expectations","consumer_expectations"],
    ["Michigan","consumer_sentiment"],
  ]) assert.equal((await parse(text)).series,"["+id+"]",text);
  for (const text of ["Michigan inflation expectations","what does Michigan say about inflation?",
    "Michigan inflation expecations","add Michigan inflation expectations","show Michigan inflation expectations as bars"]) {
    const command=await parse(text);
    assert.equal(command.action,"catalogSeriesChoice",text);
    assert.deepEqual(command.candidates,["exp_mich_1","exp_mich_5_10"],text);
    if (text.startsWith("add")) assert.equal(command.addToChart,true);
    if (text.endsWith("bars")) assert.equal(command.type,"bar");
  }
  assert.deepEqual((await parse("Michigan expectations")).candidates,["consumer_expectations","exp_mich_1","exp_mich_5_10"]);
  const dated=await parse("show Michigan inflation expectations from 2018-01 to 2024-12");
  assert.equal(dated.action,"catalogSeriesChoice");
  assert.deepEqual(dated.period,["2018-01","2024-12"]);
  const compare=await parse("Michigan inflation expectations vs CPI");
  assert.equal(compare.other,"[cpi]");
  assert.deepEqual(compare.comparisonOperands[0].candidates,["exp_mich_1","exp_mich_5_10"]);
  const simultaneous=await parse("Chart Michigan 1-year inflation expectations side by side with first-time unemployment claims");
  assert.equal(simultaneous.series,"[exp_mich_1]");
  assert.equal(simultaneous.other,"[icsa]");
  const reverse=await parse("Show housing permits data alongside Michigan 1-year inflation expectations");
  assert.equal(reverse.series,"[housing_permits]");
  assert.equal(reverse.other,"[exp_mich_1]");
  assert.equal((await parse("Michigan 1-year vs Michigan 5-year inflation expectations")).action,"expectationsSpread");
  assert.doesNotMatch((await parse("How high is inflation in Michigan?")).series,/^\[exp_mich/);
  const completion=await (await post("/v1/complete",{text:"show Michigan inflation ex"})).json();
  assert.equal(completion.choices.filter(choice=>/^show michigan inflation expectations/i.test(choice)).length,2);
});

test("CPI basket lists and conversational follow-ups carry weighted categories",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0];
  const direct=await parse("show m/m CPI less brand new automobiles and washing machines");
  assert.equal(direct.command.rate,"monthly");
  assert.deepEqual(direct.command.categoryGroups.map(group=>group.ids[0]),
    ["cpi_detail_seta01","cpi_detail_sehk01"]);
  assert.deepEqual(direct.command.broaderCategories,["cpi_detail_sehk01"]);
  const follow=await parse("and could you please take out washing machines as well?");
  assert.equal(follow.intent,"edit");
  assert.equal(follow.command.cpi.categoryId,"cpi_detail_sehk01");
});

test("adding a second PCE automobile exclusion preserves additive intent in either order",async()=>{
  for (const [first,second,firstLine,secondLine] of [["new cars","used cars",6,13],["used cars","new cars",13,6]]) {
    const parse=async q=>(await (await post("/v1/interpret",{text:q})).json()).commands[0].command;
    const base=await parse("PCE less "+first);
    const add=await parse("add PCE less "+second);
    assert.deepEqual([base.action,base.categoryId,base.addToChart],["pceBasket",firstLine,false]);
    assert.deepEqual([add.action,add.categoryId,add.addToChart],["pceBasket",secondLine,true]);
  }
});

test("a published exclusion can be compared without consuming the second series as another exclusion",async()=>{
  const q="PCE excluding energy spending (real PCE) vs monthly nonfarm payroll gains";
  const {commands}=await (await post("/v1/interpret",{text:q})).json();
  assert.equal(commands[0].command.action,"compare");
  assert.equal(commands[0].command.other,"[payems_change]");
  assert.deepEqual((await (await post("/v1/interpret",{text:"remove Unemployment Rate - 16-19 Yrs."})).json()).commands[0].command.action,"deselect");
});

test("exclusion follow-ups preserve the chart operation across keep, add, and replace wording",async()=>{
  for(const [text,add,id] of [
    ["keep the first line and overlay PCE less used cars",true,13],
    ["keep that and add PCE minus used cars",true,13],
    ["add CPI without used cars as a second line",true,"cpi_detail_seta02"],
    ["add PCE excluding new cars alongside the first line",true,6],
    ["instead show CPI less new cars",false,"cpi_detail_seta01"],
    ["replace the chart with PCE less new cars",false,6],
    ["plot PCE less used cars instead",false,13],
  ]){
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.equal(commands.length,1,text);
    assert.equal(commands[0].command.categoryId,id,text);
    assert.equal(commands[0].command.addToChart,add,text);
  }
  const {commands}=await (await post("/v1/interpret",{text:"keep that and add PCE less used cars then undo"})).json();
  assert.deepEqual(commands.map(c=>c.command?.action),["pceBasket","undoChart"]);
});

test("catalog labels with embedded instructions remain intact when editing a line", async () => {
  for (const [text, series, action, window] of [
    ["add a 12-month moving average of All items less medical care (CPI)", "[cpi_detail_sa0l5]", "overlay", 12],
    ["put Number Unemployed for 27 Weeks & over on the right axis", "[uemp27ov]", "axis"],
    ["add a 6-month moving average of All Employees, Construction · Monthly change", "[uscons_change]", "overlay", 6],
  ]) {
    const {commands} = await (await post("/v1/interpret", {text})).json();
    assert.equal(commands.length, 1, text);
    const {command} = commands[0];
    assert.equal(command.series, series, text);
    assert.equal(command.action, action, text);
    if (window) {
      assert.equal(command.kind, "rolling", text);
      assert.equal(command.window, window, text);
    } else assert.equal(command.axis, "right", text);
  }
});

test("published spending measures and informal edits keep their economic meaning", async () => {
  for (const [text,expected] of [
    ["pull up PCE excluding energy spending", {action:"range",series:"[pce_detail_nominal_373]"}],
    ["mind showing me Foood and beverages (CPI)?", {action:"range",series:"[cpi_detail_saf]"}],
    ["could you throw payroll gains on there too", {action:"select",series:"[payems_change]"}],
    ["can you take one of those off", {action:"deselect",series:"it"}],
    ["scratch that last change", {action:"undoChart"}],
    ["how stock market doin from 2025-10 to 2026-10?", {action:"stockIndex",indexes:["SP500"],add:false,period:["2025-10","2026-10"]}],
  ]) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.deepEqual(commands.map(item=>item.command),[expected],text);
  }
});

test("two-series questions keep their operands and vague follow-ups keep their edit intent", async () => {
  const command=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  assert.equal((await command("show me expected inflation alongside Michigan sentiment")).action,"compare");
  const choice=await command("plot CPI excluding food and energy and housing costs");
  assert.equal(choice.action,"basketOrComparison");
  assert.equal(choice.basket.action,"cpiBasket");
  assert.equal(choice.pair.series,"[core_cpi]");
  assert.deepEqual(await command("toss in job openings rate too"),{action:"select",series:"[jtsjor]"});
  assert.deepEqual(await command("just lose one of them"),{action:"deselect",series:"it"});
});

test("verbless fragments distinguish measures, additions, dates and edits", async () => {
  const command=async text=>(await (await post("/v1/interpret",{text})).json()).commands[0].command;
  const choice=await command("people out of work");
  assert.equal(choice.action,"catalogSeriesChoice");
  assert.ok(["unemploy","unrate"].every(id=>choice.candidates.includes(id)));
  const addChoice=await command("unfilled jobs too");
  assert.equal(addChoice.addToChart,true);
  assert.ok(["jtsjol","jtsjor"].every(id=>addChoice.candidates.includes(id)));
  assert.deepEqual(await command("and change in US payroll jobs?"),{action:"select",series:"[payems_change]"});
  assert.equal((await command("same chart, last three years")).years,"3");
  assert.equal((await command("first one off")).action,"deselect");
});

test("informal openings, placement and positional edits retain their chart intent", async () => {
  for (const [text,expected] of [
    ["take a look at workforce participation rate",{action:"range",series:"[civpart]"}],
    ["can u shwo me factory production",{action:"range",series:"[manufacturing_production]"}],
    ["plase payroll gains on the same chart",{action:"select",series:"[payems_change]"}],
    ["alter the second one to bars",{action:"style",series:"the second one",type:"bar"}],
    ["can u put the second one as bars",{action:"style",series:"the second one",type:"bar"}],
    ["tkae the last line off",{action:"deselect",series:"last"}],
  ]) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.deepEqual(commands.map(item=>item.command),[expected],text);
  }
});
test("briefing requests retain named series, overlays, published rates and meeting dates",async()=>{
  const parse=async text=>(await (await post("/v1/interpret",{text})).json()).commands.map(c=>c.command);
  const [first,second,window]=await parse("For the staff briefing, draw the historical path of core PCE inflation; for context, include the series for Dallas trimmed mean PCE inflation as well; from 2005-01 to 2016-04");
  assert.deepEqual([first.action,first.series,first.rate],["range","[core]","year"]);
  assert.deepEqual([second.action,second.series,second.rate],["select","[trimmed]","year"]);
  assert.deepEqual(window.period,["2005-01","2016-04"]);
  assert.deepEqual(await parse("June 2019 TB JOLTS panel"),[{action:"briefingChart",broadTopics:["jtshir","jtsqur","jtsjor"],type:"line",period:["2005-01","2019-03"]}]);
  const [costs]=await parse("September 2016 Tealbook labor cost growth");
  assert.deepEqual(costs.seriesRates,{ecicom:"year",ces0500000003:"year",hcompbs:"year"});
  assert.deepEqual((await parse("compare PCE ex food & energy next to market-based PCE ex F&E as lines"))[0],
    {action:"compare",series:"[core]",other:"[market_core]"});
  assert.equal((await parse("overlay the June 2019 Tealbook staff forecast on the previous Tealbook forecast"))[0].action,"archiveRequired");
});



test("staff typos retain labor measures, survey horizons and price concepts", async () => {
  for (const [text, expected] of [
    ["prime age particpation vs prime age EPOP", ["lns11300060", "lns12300060"]],
    ["SCE three year inflaiton vs UMich 1y inflation", ["exp_ny_3", "exp_mich_1"]],
    ["cyclical PCE prices vs acyclical PCE prices", ["cyclical_pce", "acyclical_pce"]],
    ["JOLTS quits count vs overall quits rate", ["jtsqul", "jtsqur"]]
  ]) {
    const {commands} = await (await post("/v1/interpret", {text})).json();
    const [entry] = commands;
    assert.equal(entry.command.action, "compare", text);
    assert.deepEqual([entry.command.series, entry.command.other], expected.map(id => "[" + id + "]"), text);
  }
  const {commands} = await (await post("/v1/interpret", {text:"JOLTS layoffs measure"})).json();
  assert.deepEqual(commands[0].command.candidates, ["jtsldl", "jtsldr"]);
});

test("indicator charts take precedence over a single alias or an implicit menu",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  for (const [requests,ids] of [
    [["financial conditions","show me financial conditions","shwo finanical conditions please"],
      ["nfci","excess_bond_premium","treasury_10y_2y"]],
    [["economic growth indicators","economic growth indicators pls","economic growth indicators?"],
      ["real_gdp","industrial_production","payems_change"]]
  ]) for (const text of requests) {
    assert.equal(parser.discover(text),null,text);
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.equal(commands.length,1,text);
    assert.equal(commands[0].intent,"replace",text);
    assert.deepEqual(commands[0].command,{action:"briefingChart",broadTopics:ids,type:"line"},text);
  }
});

test("named indexes, additions and catalog questions stay specific",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  for (const [text,id] of [
    ["National Financial Conditions Index (NFCI)","nfci"],["Chicago Fed financial conditions","nfci"],
    ["Adjusted National Financial Conditions Index (ANFCI)","anfci"],
    ["Financial Conditions Impulse on Growth (FCI-G)","fci_growth"],["economic growth","real_gdp"]
  ]) assert.deepEqual(parser.parse(text),{action:"range",series:"["+id+"]"},text);
  assert.deepEqual(parser.parse("overlay financial conditions"),{action:"select",series:"[nfci]"});
  for (const [text,id] of [["which economic growth indicators are available?","real_gdp"],
    ["list financial conditions measures","nfci"]]) {
    const menu=parser.parse(text);
    assert.equal(menu.action,"catalogSeriesChoice",text);
    assert.ok(menu.discovery && menu.candidates.includes(id),text);
  }
});

test("plural ten-year windows edit the chart while singular maturities select Treasuries",async()=>{
  const {default:parser}=await import("./browser-parser.mjs");
  for (const text of ["10 yrs","could you 10 yrs?","show 10 years please","show me 10 years","10yrs"]) {
    assert.equal(typeof parser.resolveWording(text),"string",text);
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.equal(commands.length,1,text);
    assert.equal(commands[0].intent,"edit",text);
    assert.deepEqual(commands[0].command,{action:"range",years:"10"},text);
  }
  for (const text of ["10 year","10yr","show the 10-year","10 yr"]) {
    const command=parser.parse(text);
    assert.equal(command.operation,"plot",text);
    assert.equal(command.id,"treasury_10y",text);
  }
  assert.equal(parser.parse("add the 10 year").operation,"addTen");
});

test("broad indicator requests plot multiple catalog measures", async()=>{
  for (const [text,ids] of [
    ["plot some indicators of labor market tightness",["vacancy_unemployment","unrate","jtsqur"]],
    ["chart labor market slack indicators",["vacancy_unemployment","unrate","jtsqur"]],
    ["plot some indicators of inflation pressures",["headline","core","trimmed"]],
    ["show a few gauges of inflationary pressure",["headline","core","trimmed"]],
    ["chart real activity indicators",["real_gdp","industrial_production","payems_change"]],
    ["show a few gauges of household demand",["real_pce","real_retail","consumer_sentiment"]],
    ["chart housing market activity indicators",["housing_starts","housing_permits","mortgage_rate_30y"]],
    ["show a few measures of wage growth",["eciwag","ces0500000003","hcompbs"]],
    ["chart financial tightness indicators",["nfci","excess_bond_premium","treasury_10y_2y"]],
  ]) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.equal(commands[0].command.action,"briefingChart",text);
    assert.deepEqual(commands[0].command.broadTopics,ids,text);
  }
  for (const text of ["plot some indicators of supply pressure","show a few measures of supply-chain stress","chart supply bottleneck indicators"]) {
    const {commands}=await (await post("/v1/interpret",{text})).json();
    assert.deepEqual(commands[0].command,{action:"briefingChart",broadTopics:["gscpi","bbscdi","shortage"],type:"line"},text);
  }
});

test("browser JSON can use a single cross-origin POST from a permitted site", async()=>{
  for (const [origin,expected] of [[allowed,200],["https://other.example",403],[null,415]]) {
    const response=await call("/v1/interpret",{method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8",...(origin?{Origin:origin}:{})},
      body:JSON.stringify({text:"plot U to E"})});
    assert.equal(response.status,expected);
    if(expected===200) assert.equal((await response.json()).commands[0].command.series,"[lns17100000]");
  }
});
