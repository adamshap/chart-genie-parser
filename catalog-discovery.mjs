// Requests to browse the catalog are distinct from requests for a single series.
// Offer a short list of real chart IDs. The dashboard filters it against the current data.
const definitions = [
  ["employment", "employment|jobs|job|job market|labor market|payrolls|payroll|labour|labor|hiring|labor demand|nonfarm payrolls|nfp|emps|empl|job growth|employment growth|employmnt|employement|employmet|employemnt|empoyment|emplyment|employmen|employmnet|emloyment|employee|employees|job creation|private employment|job gains|payroll employment|workforce|employment numbers", {
    payems: "Total payroll jobs",
    payems_change: "Monthly payroll change",
    uspriv_change: "Private payroll change",
    ner_pulse: "Weekly job change (ADP)",
    jtsjol: "Job openings",
    jtshil: "Hires",
    unrate: "Unemployment rate",
    civpart: "Labor force participation",
    emratio: "Employment-to-population ratio"
  }],
  ["ADP", "adp|adp jobs|adp employment|adp payrolls|adp pay|adp wages", {
    ner_pulse: "Weekly job change (ADP)",
    adp_worker_type_all_workers_gross: "Pay growth, all workers",
    adp_worker_type_job_stayers_gross: "Pay growth, job stayers",
    adp_worker_type_job_changers_gross: "Pay growth, job changers"
  }],
  ["unemployment", "unemployment|joblessness|jobless|unemp|unemployment rates|unemployment rate|unemployment insurance|unemployed|unempoyment|unemployement", {
    unrate: "Unemployment rate",
    unemploy: "Unemployed people",
    lns14000060: "Unemployment rate, ages 25 to 54",
    unemployment_gap: "Unemployment gap",
    icsa: "Initial jobless claims",
    ccsa: "Continuing claims"
  }],
  ["labor force", "labor force|labor supply|participation|lfpr|lfp|labor force participation|labor force participation rates", {
    civpart: "Labor force participation",
    lns11300060: "Participation, ages 25 to 54",
    lns11300002: "Participation, women",
    lns11300001: "Participation, men",
    emratio: "Employment-to-population ratio"
  }],
  ["JOLTS", "jolts|turnover|job openings|vacancies|quits|layoffs|hires|labor turnover|job vacancies", {
    jtsjol: "Job openings",
    jtsjor: "Job openings rate",
    jtshil: "Hires",
    jtshir: "Hiring rate",
    jtsqul: "Quits",
    jtsqur: "Quits rate",
    jtsldl: "Layoffs and discharges",
    jtsldr: "Layoffs and discharges rate"
  }],
  ["wage", "wage|wages|wage growth|earnings|compensation|salaries|pay|hourly pay|pay growth|wages and salaries|labor costs", {
    ces0500000003: "Average hourly earnings",
    leu0252881500q: "Median weekly earnings",
    eciwag: "Employment Cost Index wages",
    wgt_data_overall_overall: "Wage Growth Tracker (Atlanta Fed)",
    adp_worker_type_all_workers_gross: "Pay growth (ADP)"
  }],
  ["price", "price|prices|pricing|price levels|price level|price changes|price indexes|price indices|price growth|prcie|prcies|pirce|pirces|prce|prics|cost of living|prices paid|price index|prices data", {
    cpi: "Headline CPI",
    core_cpi: "Core CPI",
    headline: "Headline PCE prices",
    core: "Core PCE prices",
    ppi: "Producer prices (PPI)",
    gdp_prices: "GDP price index",
    fhfa_house_prices: "House prices (FHFA)",
    commodity_wti: "WTI crude oil",
    commodity_wheat: "U.S. wheat price"
  }],
  ["inflation", "inflation|infl|inflation rates|inflation rate|inflationary pressures|inflation pressures|inflaton|inlfation|inflaiton|inflation and prices|prices and inflation", {
    headline: "Headline PCE",
    core: "Core PCE",
    cpi: "Headline CPI",
    core_cpi: "Core CPI",
    trimmed: "Dallas Fed trimmed mean PCE",
    median_cpi: "Median CPI",
    ppi: "Producer prices",
    exp_market_5: "5-year breakeven inflation"
  }],
  ["CPI", "cpi|cpi inflation|consumer price|consumer prices|consumer price index|core cpi", {
    cpi: "Headline CPI",
    core_cpi: "Core CPI",
    cpi_food: "Food",
    cpi_energy: "Energy",
    cpi_shelter: "Shelter",
    cpi_rent: "Rent",
    cpi_core_goods: "Core goods",
    median_cpi: "Median CPI"
  }],
  ["PCE", "pce|pce inflation|pce price|pce prices|core pce|pce price index", {
    headline: "Headline PCE inflation",
    core: "Core PCE inflation",
    core_goods: "Core goods prices",
    core_services: "Core services prices",
    trimmed: "Trimmed mean PCE",
    real_pce: "Real consumer spending"
  }],
  ["PPI", "ppi|producer price|producer prices|producer price index|producer inflation|wholesale prices", {
    ppi: "Final demand PPI",
    ppi_core: "PPI excluding food, energy and trade services",
    ppi_health: "Health care",
    ppi_air: "Scheduled passenger air transportation",
    ppi_manufacturing: "Manufacturing",
    ppi_trade: "Trade services"
  }],
  ["inflation expectations", "inflation expectations|expected inflation|inflation forecasts|inflation expectation|breakevens|breakeven inflation", {
    exp_mich_1: "Michigan, 1 year",
    exp_mich_5_10: "Michigan, 5 to 10 years",
    exp_ny_1: "NY Fed, 1 year",
    exp_ny_3: "NY Fed, 3 years",
    exp_market_5: "5-year breakeven",
    exp_market_10: "10-year breakeven"
  }],
  ["interest rate", "interest rates|interest rate|rates|rate|interest|policy rates|money market rates|short term rates|long term rates|int rates|int rate|intrest rates|intrest rate|interst rates|intetest rates|intres rates|interes rates|interset rates|interest ratse|interest rtes|intrst rates|borrowing costs|fed rates|monetary policy|interest rates and yields|interest rate series|interestrates|intr rates|intrest|interest rt|interst rate", {
    effective_fed_funds: "Effective federal funds rate",
    fed_funds_upper: "Fed funds target, upper bound",
    sofr: "SOFR",
    treasury_3m: "3-month Treasury",
    treasury_2y: "2-year Treasury",
    treasury_10y: "10-year Treasury",
    treasury_30y: "30-year Treasury",
    mortgage_rate_30y: "30-year mortgage rate",
    dprime: "Bank prime rate",
    iorb: "Interest on reserve balances"
  }],
  ["Treasury", "treasury|treasuries|tsy|treasury yields|treasury rates|yields|yield curve|bond yields|bonds|government bonds|fixed income", {
    treasury_3m: "3-month Treasury",
    treasury_1y: "1-year Treasury",
    treasury_2y: "2-year Treasury",
    treasury_5y: "5-year Treasury",
    treasury_10y: "10-year Treasury",
    treasury_30y: "30-year Treasury",
    treasury_real_10y: "10-year real yield",
    treasury_10y_2y: "10-year minus 2-year spread"
  }],
  ["housing", "housing|housing market|real estate|homes|houses|home|house|home sales|housing sales|residential|home prices|house prices|housing prices", {
    housing_starts: "Housing starts",
    housing_permits: "Building permits",
    new_home_sales: "New home sales",
    redfin_existing_home_sales: "Existing home sales (Redfin)",
    fhfa_house_prices: "House prices (FHFA)",
    mortgage_rate_30y: "30-year mortgage rate",
    real_residential: "Residential investment"
  }],
  ["rent", "rent|rents|rental|shelter|rental prices|rent inflation|shelter prices", {
    cpi_rent: "CPI rent",
    cpi_oer: "Owners' equivalent rent",
    cpi_shelter: "CPI shelter",
    zillow_zori: "Zillow asking rents"
  }],
  ["GDP", "gdp|economic growth|gross domestic product|growth|output|gdp growth|economic activity|real activity|economy|national accounts", {
    real_gdp: "Real GDP",
    nominal_gdp: "Nominal GDP",
    real_gdp_per_capita: "Real GDP per person",
    real_gdi: "Real domestic income",
    real_private_final: "Real final sales to private domestic purchasers",
    output_gap: "Output gap",
    gdpnow_atlanta: "Atlanta Fed GDPNow",
    cfnai: "Chicago Fed National Activity Index"
  }],
  ["consumer spending", "consumer|consumption|consumer spending|personal consumption|consumer expenditure|household spending|spending|retail|retail sales|personal spending", {
    real_pce: "Real consumer spending",
    real_goods: "Goods",
    real_services: "Services",
    real_durables: "Durable goods",
    real_retail: "Real retail sales",
    nominal_retail: "Nominal retail sales",
    personal_saving_rate: "Personal saving rate"
  }],
  ["income", "income|personal income|household income|disposable income|savings|saving", {
    real_income: "Real personal income",
    real_disposable_income: "Real disposable income",
    real_income_ex_transfers: "Real income excluding transfers",
    personal_saving_rate: "Personal saving rate"
  }],
  ["productivity", "productivity|labor productivity|output per hour|tfp", {
    productivity_nonfarm: "Nonfarm business productivity",
    productivity_business: "Business productivity",
    productivity_manufacturing: "Manufacturing productivity",
    tfp: "Total factor productivity",
    tfp_util: "Utilization-adjusted TFP"
  }],
  ["business investment", "business|investment|capex|business investment|capital spending|private investment", {
    real_business: "Real business fixed investment",
    real_equipment: "Equipment",
    real_structures: "Structures",
    real_intellectual: "Intellectual property",
    real_residential: "Residential investment"
  }],
  ["manufacturing", "manufacturing|industrial|industrial production|industry|production|factory|factories|factory output", {
    industrial_production: "Industrial production",
    manufacturing_production: "Manufacturing output",
    capacity_utilization: "Capacity utilization",
    real_manufacturing_orders: "New manufacturing orders",
    manemp_change: "Manufacturing job change"
  }],
  ["energy", "oil|oil prices|crude|crude oil|energy|energy price|energy prices|fuel|gasoline|commodities|commodity prices", {
    commodity_wti: "WTI crude oil",
    commodity_brent: "Brent crude oil",
    cpi_energy: "CPI energy",
    energy: "PCE energy"
  }],
  ["financial market", "financial|financial markets|market|markets|finance|financial conditions|credit spreads|risk spreads", {
    nfci: "National Financial Conditions Index",
    anfci: "Adjusted financial conditions",
    fci_growth: "Financial Conditions Impulse on Growth",
    excess_bond_premium: "Excess bond premium",
    gz_credit_spread: "Corporate credit spread",
    treasury_10y: "10-year Treasury"
  }],
  ["credit", "credit|consumer credit|bank lending|loans|bank credit|lending|banks|banking|household debt", {
    totalsl: "Total consumer credit",
    revolsl: "Revolving credit",
    nonrevsl: "Nonrevolving credit",
    loaninv: "Commercial bank credit",
    loans: "Bank loans and leases",
    dprime: "Prime rate"
  }],
  ["money supply", "money|money supply|money stock|money growth|monetary aggregates", {
    m1sl: "M1",
    m2sl: "M2",
    m1ns: "M1, unadjusted",
    m2ns: "M2, unadjusted"
  }],
  ["supply chain", "supply chain|supply chains|supply pressure|supply pressures|supply|bottlenecks|supply constraints", {
    gscpi: "Global Supply Chain Pressure Index",
    bbscdi: "Beige Book supply disruptions",
    scb_sentiment: "Supply chain sentiment",
    census_materials: "Materials shortages"
  }],
  ["trade", "trade|international trade|imports|exports|trade deficit|trade balance|net exports", {
    bopgstb: "Goods and services balance",
    trade_balance_ex_gold: "Balance excluding gold",
    trade_balance_ex_gold_oil: "Balance excluding gold and oil",
    gdp_contrib_net_exports: "Net exports contribution to GDP"
  }],
  ["government debt", "fiscal|debt|federal debt|government debt|national debt|public debt|federal finances", {
    federal_debt_public: "Federal debt held by the public",
    federal_debt_gross: "Gross federal debt",
    federal_debt_historical: "Historical federal debt"
  }],
  ["sentiment", "sentiment|consumer sentiment|confidence|expectations|consumer confidence|surveys|survey", {
    consumer_sentiment: "Michigan consumer sentiment",
    consumer_expectations: "Michigan expectations",
    consumer_conditions: "Michigan current conditions",
    business_conditions: "Philadelphia Fed current activity",
    business_outlook: "Philadelphia Fed outlook"
  }],
  ["stock market", "stock|stocks|equity|equities|stock market|equity market|stock index|stock indexes|stock indices|equity indexes|share prices", {
    SP500: "S&P 500",
    NASDAQCOM: "Nasdaq Composite",
    RUT: "Russell 2000"
  }]
];

const byTopic = new Map();
for (const [title, names, labels] of definitions) {
  const candidates=Object.keys(labels);
  for (const alias of names.split("|")) {
    if (byTopic.has(alias)) throw new Error("Duplicate topic "+alias);
    byTopic.set(alias,{title,candidates,labels});
  }
}
const fixes = new Map(Object.entries({
  wat:"what",wht:"what",waht:"what",whats:"what",wut:"what",whch:"which",wich:"which",
  datapoints:"data",dta:"data",dtaa:"data",daat:"data",dataa:"data",dat:"data",dats:"data",
  indicaters:"indicators",indictors:"indicators",seris:"series",seires:"series",measurs:"measures",
  u:"you",ya:"you",ur:"your",hv:"have",hve:"have",hav:"have",ahve:"have",gotta:"got",
  avail:"available",availble:"available",avaliable:"available",avaiable:"available",avialable:"available",
  labour:"labor",pls:"please",plz:"please",abt:"about",thru:"through"
}));
const nouns="(?:data(?: sets?)?|datasets?|series|indicators?|measures?|statistics|stats|variables?|metrics?|numbers|charts?|graphs?|options|figures|information|info|indexes|indices|readings|breakdowns|details|data points?)";
const suffix=new RegExp(" (?:related |market )?"+nouns+"$");
const prefix=new RegExp("^"+nouns+" (?:on|for|about|related to|covering|regarding|of|in) ");
const filler=/^(?:(?:please|hey|hi|ok|okay|so|and|also|now|quick question|just|can you tell me|could you tell me|tell me|i want to know|id like to know|im wondering|do you know|could you please tell me|chart genie) )+/;
const intro=/^(?:what|which|any|do (?:we|you|i) have|have (?:we|you) got|is there|are there|does (?:chart genie|this site|the dashboard) have|can i (?:browse|see a list of)|(?:can you |could you |would you )?(?:list|browse|show me a list of|give me a list of|show me options for|show all available|show available|list out|show me available|show me all available)) /;
const ending=/ (?:do (?:you|we|i) (?:have|offer|track|carry|cover|provide|get|support|show|collect|publish)|(?:we|you) (?:have|got|track|offer|provide|cover)|does (?:chart genie|the dashboard|this site|this dashboard|it) (?:have|offer|cover|include|track|provide)|have (?:you|we) got|(?:is|are) (?:available|there|offered|included|in the database|in the dataset|on here|on the dashboard|in chart genie|supported|tracked)|available|(?:can|could|may) (?:you|i|we) (?:show me|look at|choose from|pick from|see|use|show|display|plot|chart|graph|add|overlay|access|find|get|compare|view|pull up|pull|explore|track)|to (?:chart|plot|add|choose from))$/;
const inverted=new RegExp("^"+nouns+ending.source.slice(0,-1)+" (?:on|about|for|related to|in) ");
const tail=/ (?:please|thanks|thank you|for me|here|right now|on here|today|currently|in chart genie|on chart genie|on the site|on this site|in the catalog|on this dashboard|on the dashboard|in the dashboard|in your database|to choose from|to pick from|to look at|to use|to plot|to chart|to graph|to compare|to show|to view|to add|out there)$/;
const qualifiers=/^(?:(?:of|the|some|all|your|my|any|a list of|us|american|national(?! accounts)|different|other|available|main|key|major|various|types of|kinds of|sorts of|type of|kind of|sort of|options for|on|for|about|related to) )+/;
const askForHelp=/^(?:(?:what|which) (?:kinds of |types of )?(?:charts|graphs|plots|chart types|edits|commands|edit commands|chart edits|chart commands|chart styles|chart options|chart tools)(?: can (?:i|we|you) (?:make|use|do|create|draw|build|try)| do (?:we|you|i) have| are (?:there|available|supported))?|how (?:can|do) i (?:edit|customize|change) (?:the |this |my |a )?(?:chart|graph|plot)|list (?:chart types|commands|edit commands))$/;

export function discover(text) {
  if (typeof text!=="string" || text.length>320 || !/\s/.test(text)) return null;
  let s=text.toLowerCase().replace(/\bu\.s\.?/g,"us").replace(/['\u2019]/g,"").replace(/[^a-z0-9]+/g," ").trim();
  if (!s || /\d/.test(s)) return null;
  s=s.split(" ").map(w=>fixes.get(w)||w).join(" ").replace(filler,"");
  const add=/(?:\b(?:can|could|may) (?:i|we|you)|\bto) (?:add|overlay)\b/.test(s);
  // Normalize conversational framing without converting a specific chart into a menu.
  s=s.replace(/^(?:(?:can|could|would) you )?show (?:me )?(?=what |which )/,"")
    .replace(/^(?:can|could|would) you show (?:me )?(?:the )?available /,"list available ")
    .replace(/^(what|which) are (?=(?:the |my |your )?(?:options|different)\b|the .+ (?:indicators|measures|series|charts|options)$)/,"$1 ")
    .replace(/^(what|which) you have /,"$1 do you have ")
    .replace(/\bdata series\b/g,"series").replace(/\bin terms of\b/,"on")
    .replace(/\b(do (?:you|we) have) data (?:on|for)$/,"$1")
    .replace(/ (is|are) in (?:your|the) database$/," $1 available")
    .replace(/ (add|overlay) (?:to |on )?(?:the |my |this )?(?:chart|plot|graph)$/," $1");
  const untrimmed=s;
  for (let i=0;i<3 && !ending.test(s);++i) {
    const shorter=s.replace(tail,"");
    if (shorter===s) break;
    s=shorter;
  }
  if (askForHelp.test(s)) return {action:"chartHelp",discovery:true};
  // A request to see the indicators themselves should still draw the usual chart.
  if (/^(?:can|could|may) (?:i|we|you) (?:show|see|plot|chart|graph|display) /.test(s)) return null;
  const question=intro.test(s), trailing=ending.test(s);
  s=s.replace(intro,"").replace(ending,"").replace(qualifiers,"");
  s=s.replace(ending,"").replace(qualifiers,"");
  // Handle inverted questions such as "what do you have on interest rates?"
  s=s.replace(/^(?:(?:do (?:you|we) (?:have|offer|track|cover)|(?:have (?:you|we)|you|we) got|(?:is|are) available|can (?:you|we|i) (?:show|see|chart|plot))(?: me)? |(?:do (?:you|we) have )?available )/,"").replace(qualifiers,"");
  s=s.replace(inverted,"data on ");
  const generic=prefix.test(s)||suffix.test(s);
  const explicit=/^(?:list|browse|show (?:me )?(?:all )?available|give me a list of|show me a list of|(?:can|could|would) you list|any |is there |are there |do (?:you|we|i) have |have (?:you|we) got |does )/.test(untrimmed);
  if (!explicit && !trailing && !generic && !(question && /\b(?:have|got|available|options|offer|track|cover)\b/.test(untrimmed))) return null;
  if (!question && !trailing && !explicit && !/\b(?:data|datasets?|series|indicators|measures|stats|variables|options|metrics|charts)\b/.test(s)) return null;
  const subject=s.replace(prefix,"").replace(qualifiers,"");
  const topic=byTopic.get(subject) || byTopic.get(subject.replace(suffix,""));
  if (!topic) return null;
  const {title,labels,candidates}=topic;
  return {action:"catalogSeriesChoice",discovery:true,candidates,choiceLabels:labels,addToChart:add,
    reason:"Which "+title+" measure would you like to "+(add?"add":"chart")+"?"};
}
