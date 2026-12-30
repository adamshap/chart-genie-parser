import {expandedIntent} from "./expanded-intents.mjs";
// Exact catalog names. Preserve existing defaults for an established series unless a history is requested.
const names=new Map(), regions=new Map();
const clean=s=>s.toLowerCase().replace(/[’']/g,"").replace(/[‐‑–—,-]/g," ").replace(/\s+/g," ").trim();
function register(id,terms) {
  for (const term of terms) names.set(clean(term),id);
}
const previous=new Set();
for (const row of `light_vehicle_sales|light vehicle sales|total light vehicle sales|ALTSALES
auto_sales|auto sales|car sales|passenger auto sales|LAUTOSA
light_truck_sales|light truck sales|LTRUCKSA
vehicle_sales|total vehicle sales|motor vehicle sales|TOTALSA
business_conditions|Philly Fed manufacturing|Philly Fed manufacturing index|Philly Fed general activity|Philadelphia Fed manufacturing business outlook|Philadelphia Fed general activity|Philly Fed manufacturing general activity
philly_prices_paid|Philly Fed prices paid|Philadelphia Fed manufacturing prices paid|PPCDFSA066MSFRBPHI
empire_manufacturing|Empire State manufacturing|Empire State manufacturing index|Empire State survey|Empire State index|GACDISA066MSFRBNY
recession_probability|smoothed recession probabilities|smoothed recession probability|Chauvet Piger recession probabilities|Chauvet Piger recession probability|RECPROUSM156N
weekly_economic_index|NY Fed weekly economic index|Dallas Fed weekly economic index|New York Fed weekly economic index|weekly economic index|WEI
debt_service_ratio|household debt service ratio|household debt service payments|household DSR|TDSP
homeownership_rate|homeownership rate|home ownership rate|RHORUSQ156N
rental_vacancy_rate|rental vacancy rate|rental vacancies|RRVRUSQ156N
mortgage_delinquency|residential mortgage delinquency rate|mortgage delinquency rate|bank mortgage delinquency rate|mortgage delinquencies|DRSFRMACBS
civilian_population|civilian noninstitutional population|civilian noninstitutional population 16+|civilian noninstitutional population 16 and older|CNP16OV
total_population|total population|us population|united states population|POPTHM
population_growth|population growth|us population growth
poverty_rate|official poverty rate|poverty rate|us poverty rate|HSTPOV2
median_household_income_real|real median household income|median real household income|MEHOINUSA672N
union_membership|union membership rate|union membership|LUU0204899600
major_work_stoppages|major work stoppages|work stoppages|WSU100
potential_gdp|potential GDP|real potential GDP|potential real GDP|CBO potential GDP|potential GDP level|CBO real potential GDP|GDPPOT
wu_xia_shadow|Wu Xia shadow federal funds rate|Wu Xia|shadow fed funds rate|Wu Xia shadow rate|shadow federal funds rate
livingston_cpi_6|Livingston 6 month CPI expectations|Livingston Survey 6 month inflation expectations|G_BP_To_6M
livingston_cpi_12|Livingston Survey inflation expectations|Livingston inflation expectations|Livingston survey CPI expectations|Livingston 12 month CPI expectations|G_BP_To_12M
cpi_nsa|CPI U NSA all items|CPI NSA|CPI U NSA|NSA CPI|CUUR0000SA0|CPI not seasonally adjusted|CPI NSA all items|CPIAUCNS
ppi_all_commodities|PPI all commodities|all commodities PPI|WPU00000000|PPIACO
mspus|median sales price of new houses|median new home price|median price of new houses
aspus|average sales price of new houses|average new home price|average price of new houses
msacsr|months supply of new houses|months supply of new homes|new home months supply
houst1f|single family housing starts|single family starts
ttlcons|total construction spending|construction spending
tlrescons|residential construction spending
tlnrescons|nonresidential construction spending|non residential construction spending
tlmfgcons|manufacturing construction spending|construction spending on manufacturing
cwur0000sa0|CPI W|CPIW|CPI W all items|CPI W for social security COLAs
gasregw|weekly gasoline prices|weekly retail gasoline prices|weekly gas prices|EIA gasoline prices|regular gasoline prices weekly
gasdesw|weekly diesel prices|weekly retail diesel prices|EIA diesel prices
drtscilm|banks tightening C&I standards|SLOOS|senior loan officer survey|SLOOS C&I|C&I lending standards|banks tightening commercial and industrial loan standards
drtscis|SLOOS small firms|small business loan standards
drtsclcc|credit card lending standards|banks tightening credit card standards
stdsauto|auto loan lending standards|SLOOS auto loans
stdsothcons|SLOOS consumer loans|banks tightening consumer loan standards|consumer lending standards
drtscrel|historical CRE lending standards
sublpdrcsc|SLOOS construction and land development
sublpdrcsn|SLOOS nonfarm nonresidential
sublpdrcsm|SLOOS multifamily
drclacbs|consumer loan delinquency rate|consumer delinquencies
drblacbs|business loan delinquency rate|business delinquencies
drcrelexfacbs|CRE loan delinquency rate|CRE delinquency rate|commercial real estate delinquency rate
dralacbn|delinquency rate on all loans|all loan delinquency rate|all loans delinquency rate|delinquency rate for all loans|delinquency rate on all loans at all commercial banks
credit_card_delinquency|credit card delinquency rate|DRCCLACBS
corccacbs|credit card charge off rate|credit card chargeoff rate
termcbccallns|credit card interest rate|credit card rates
termcbauto48ns|new auto loan interest rate|new car loan rate|auto loan interest rates
wtregen|treasury general account|TGA balance|TGA
fdhbfin|federal debt held by foreign investors|foreign holdings of federal debt
fdhbfrbn|federal debt held by the Fed|federal debt held by the federal reserve
fedtarmd|FOMC SEP median fed funds projection|SEP median fed funds projection|median fed funds projection|FOMC median federal funds rate projection
isratio|total business inventories to sales ratio|inventories to sales ratio|inventory to sales ratio
ecompctsa|e commerce share of retail sales|ecommerce share of retail sales|online share of retail sales
trfvolusm227nfwa|vehicle miles traveled|vehicle miles travelled
babatotalsaus|business applications|Census business applications|BFS business applications
jhgdpbrindx|Hamilton GDP based recession indicator|Hamilton recession indicator
lns12026620|multiple jobholders|multiple jobholders as a percent of employed|multiple jobholders percent of employed
uemp5to14|unemployed for 5 to 14 weeks|unemployed 5 14 weeks|UEMP5TO14
uemp15t26|unemployed for 15 to 26 weeks|unemployed 15 26 weeks
a229rx0|real disposable income per capita|real disposable personal income per capita
truckd11|ATA truck tonnage index|truck tonnage index
mdsp|mortgage debt service ratio
exhoslusm495s|NAR existing home sales|national association of realtors existing home sales
hosmedusm052n|NAR median existing home price|median existing home price|NAR median price
hosinvusm495n|NAR existing home inventory|existing home inventory|NAR inventory
fixhai|NAR housing affordability|housing affordability index|NAR affordability
actliscouus|Realtor.com active listings|active home listings|Realtor active listings
meddayonmarus|Realtor.com days on market|median days on market|Realtor.com median days on market
m2v|velocity of M2|M2 velocity|velocity of M2 money stock
m1v|velocity of M1|M1 velocity|velocity of M1 money stock
qusham770a|BIS household debt to GDP|household debt to GDP|household debt/GDP|BIS household debt/GDP
bis_cre|BIS commercial real estate prices|commercial property prices|BIS commercial property price index|WS_CPP
usaucsfrcondosmsamid|Zillow home value index|ZHVI|Zillow home values
frgshpusm649ncis|Cass freight index|Cass freight index shipments|Cass freight shipments|Cass freight
frgexpusm649ncis|Cass freight expenditures|Cass freight index expenditures
tfp|total factor productivity|SF Fed TFP|TFP
tfp_util|utilization adjusted TFP|utilization adjusted total factor productivity
treasury_3m|3 month treasury|3 month treasury yield|3m treasury
treasury_6m|6 month treasury|6 month treasury yield
treasury_1y|1 year treasury|1 year treasury yield
treasury_2y|2 year treasury|2 year treasury yield
treasury_5y|5 year treasury|5 year treasury yield
treasury_10y|10 year treasury|10 year treasury yield|10y treasury|10 year treasury rate
treasury_20y|20 year treasury|20 year treasury yield
treasury_30y|30 year treasury|30 year treasury yield
treasury_10y_2y|10 year minus 2 year treasury spread
treasury_10y_3m|10 year minus 3 month treasury spread
effective_fed_funds|effective fed funds rate|effective federal funds rate|fed funds rate|FEDFUNDS
SP500|S&P 500|SP500|S and P 500
real_gdp|real GDP
nominal_gdp|nominal GDP
gdp_prices|GDP price index|GDP prices
output_gap|CBO output gap
productivity_nonfarm|nonfarm business productivity
cpi|CPI
core_cpi|core CPI
cpi_food|food CPI|CPI food
cpi_shelter|shelter CPI|CPI shelter
cpi_rent|rent CPI|CPI rent
industrial_production|industrial production|INDPRO
real_pce|real PCE|real consumption expenditures
vacancy_unemployment|V/U|vacancy unemployment ratio|vacancies per unemployed person|job openings per unemployed person
commodity_wti|WTI crude oil|WTI
federal_debt_public_gdp|federal debt held by the public as a percent of GDP|public debt to GDP
federal_debt_public|federal debt held by the public
current_account|current account balance|current account
federal_deficit|monthly federal deficit|federal budget deficit
consumer_sentiment|Michigan consumer sentiment|consumer sentiment
dprime|bank prime loan rate|prime rate`.split("\n")) {
  const [id,...terms]=row.split("|");
  if (previous.size || id==="tfp") previous.add(id);
  register(id,[id,...terms]);
}
for (const [abbr,state] of Object.entries({"AL":"Alabama","AK":"Alaska","AZ":"Arizona","AR":"Arkansas","CA":"California","CO":"Colorado","CT":"Connecticut","DE":"Delaware","DC":"District of Columbia","FL":"Florida","GA":"Georgia","HI":"Hawaii","ID":"Idaho","IL":"Illinois","IN":"Indiana","IA":"Iowa","KS":"Kansas","KY":"Kentucky","LA":"Louisiana","ME":"Maine","MD":"Maryland","MA":"Massachusetts","MI":"Michigan","MN":"Minnesota","MS":"Mississippi","MO":"Missouri","MT":"Montana","NE":"Nebraska","NV":"Nevada","NH":"New Hampshire","NJ":"New Jersey","NM":"New Mexico","NY":"New York","NC":"North Carolina","ND":"North Dakota","OH":"Ohio","OK":"Oklahoma","OR":"Oregon","PA":"Pennsylvania","RI":"Rhode Island","SC":"South Carolina","SD":"South Dakota","TN":"Tennessee","TX":"Texas","UT":"Utah","VT":"Vermont","VA":"Virginia","WA":"Washington","WV":"West Virginia","WI":"Wisconsin","WY":"Wyoming"})) {
  const id="laus_"+abbr.toLowerCase();
  for (const region of [clean(state),abbr.toLowerCase()]) regions.set(region,id);
  register(id,[abbr+"UR"]);
}
regions.set("washington dc","laus_dc");
regions.set("d.c.","laus_dc");
for (const [item,code] of Object.entries({"eggs":"apu0000708111","ground beef":"apu0000703112","milk":"apu0000709112","bread":"apu0000702111","coffee":"apu0000717311","chicken":"apu0000706111","chicken breast":"apu0000ff1101","electricity":"apu000072610","gasoline":"apu000074714"}))
  register(code,["average price of "+item,"price of "+item,item+" price",item+" prices",item+" average price","BLS average price of "+item,code]);
for (const [code,title] of Object.entries({"100000":"Total private","110099":"Mining and logging","230000":"Construction","300000":"Manufacturing","320000":"Durable goods manufacturing","340000":"Nondurable goods manufacturing","400000":"Trade, transportation, and utilities","420000":"Wholesale trade","440000":"Retail trade","480099":"Transportation, warehousing, and utilities","510000":"Information","510099":"Financial activities","520000":"Finance and insurance","530000":"Real estate and rental and leasing","540099":"Professional and business services","600000":"Private education and health services","610000":"Private educational services","620000":"Health care and social assistance","700000":"Leisure and hospitality","710000":"Arts, entertainment, and recreation","720000":"Accommodation and food services","810000":"Other services","900000":"Government","910000":"Federal","920000":"State and local","923000":"State and local government education","929000":"State and local government, excluding education"})) {
  const group=code.endsWith("99")?code:code.slice(0,4);
  const terms=[title,...({"620000":["health care","healthcare"],"540099":["professional services"],"440000":["retail"],
    "480099":["transportation"],"910000":["federal government"],"920000":["state and local government"]}[code]||[])];
  for (const [suffix,words] of [["hil",["hires","hiring","new hires"]],["ldl",["layoffs","layoffs and discharges"]],
    ["hir",["hires rate","hiring rate","hire rate"]],["ldr",["layoffs rate","layoff rate","layoffs and discharges rate"]]]) {
    const id="jts"+group+suffix;
    register(id,[id,"jts"+code+"000000000"+suffix,...terms.flatMap(t=>words.flatMap(w=>[t+" "+w,w+" in "+t,w+" for "+t,w+" "+t]))]);
  }
  for (const [suffix,what] of [["jol","job openings"],["qul","quits"]]) {
    const id="jts"+group+suffix;
    register(id,[id,...terms.flatMap(t=>[t+" "+what,what+" in "+t,what+" "+t,"JOLTS "+t+" "+what])]);
  }
}
const denied=["Case-Shiller requires redistribution permission. Try FHFA house prices.","ICE BofA spreads require redistribution permission. Try the Fed’s excess bond premium.","ICE BofA spreads require redistribution permission. Try the Fed’s excess bond premium.","The Dow Jones Industrial Average requires redistribution permission. Try the S&P 500.","The Conference Board Leading Economic Index requires redistribution permission. Try the Weekly Economic Index.","The Conference Board Consumer Confidence Index requires redistribution permission. Try Michigan consumer sentiment."];
export function coverageIntent(q,original=q) {
  if (/^(?:rename|title|label|annotate|call|change (?:the )?title|set (?:the )?title)\b/.test(q)) return;
  const decline=reason=>({action:"guidedChart",operation:"decline",reason});
  if (/\bcase ?shiller\b|\b(?:csushpinsa|spcs20rsa|spcs20r|spcs10r|csushpsa)\b/.test(q)) return decline(denied[0]);
  if (/\b(?:ice bofa|ice bank of america|baml[a-z0-9]+|(?:us )?high yield (?:credit |bond |option adjusted )?(?:spreads?|oas)|bofa (?:corporate|high yield))\b/.test(q)) return decline(denied[1]);
  if (/\b(?:dow jones(?: industrial average)?|djia)\b/.test(q) || /^the dow$|^dow$/.test(q)) return decline(denied[3]);
  if (/\b(?:conference board (?:us )?(?:lei|leading)|leading economic index)\b/.test(q) || q==="lei") return decline(denied[4]);
  if (/\bconference board\b.*\bconfidence\b|\bconsumer confidence index\b/.test(q)) return decline(denied[5]);
  if (/\b(?:coinbase (?:btc|bitcoin)|cbbtcusd)\b/.test(q)) return {action:"guidedChart",operation:"source",owner:"Coinbase",codes:["CBBTCUSD"]};
  if (/\b(?:moodys?|aaa10y|baa10y|aaa|baa)\b/.test(q) && /\b(?:aaa|baa|aaa10y|baa10y|yields?|spreads?)\b/.test(q)) {
    const both=/\baaa\b/.test(q)===/\bbaa\b/.test(q) && !/aaa10y|baa10y/.test(q);
    const grades=both?["AAA","BAA"]:[q.includes("baa")?"BAA":"AAA"];
    const codes=grades.map(k=>k+(/spread|10y|treasur/.test(q)&&!both?"10Y":""));
    if (both && /spread/.test(q)) codes.push("AAA10Y","BAA10Y");
    return {action:"guidedChart",operation:"source",owner:"Moody’s",codes};
  }
  // Hyphens have already been converted to spaces by chartIntent.
  const date=q.match(/ (?:since|from|starting in|going back to) ((?:18|19|20)\d\d)(?: (?:to|through|until) ((?:18|19|20)\d\d))?$/)
    || q.match(/ between ((?:18|19|20)\d\d) and ((?:18|19|20)\d\d)$/)
    || q.match(/ (?:for )?((?:18|19|20)\d\d) (?:(?:to|through|until) )?((?:18|19|20)\d\d)$/);
  const span=date?{period:[date[1],date[2]||null]}:{};
  const term=(date?q.slice(0,date.index):q).replace(/^compare /,"").replace(/\s+/g," ").trim();
  const plot=id=>({action:"guidedChart",operation:"plot",id,...span});
  const many=ids=>({action:"guidedChart",operation:"coverageComparison",ids,...span});
  const exact=names.get(clean(term));
  // Preserve the bank series for exact names. Explicit NY Fed or household
  // requests continue through the household debt lookup below.
  if (exact==="credit_card_delinquency" || exact==="mortgage_delinquency" || exact==="dralacbn") return plot(exact);
  const extra=expandedIntent(term,regions,original,span.period);
  if(extra?.reason) return decline(extra.reason);
  if(extra) return extra.ids ? {...many(extra.ids),...extra} : {...plot(extra.id),...extra};
  const industry=names.get(clean(term.replace(/·/g," ")).replace(/^(?:bls )?jolts? /,""));
  if(/^jts\d+(?:hi|ld)[lr]$/.test(industry)) return plot(industry);
  const states=()=>({action:"guidedChart",operation:"states"});
  if (/^(?:state (?:level )?unemployment rates?|unemployment(?: rates?)? (?:by state|(?:in|for) all states))$/.test(term))
    return states();
  if (/\b(?:unemployment|jobless)\b/.test(term)) {
    // A dangling preposition is not a request for Indiana or Oregon.
    if (/^(?:unemployment|jobless)(?: rates?)? (?:in|or|for|of)$/.test(term) &&
        !/\b(?:IN|OR)\b/.test(original)) return states();
    const parts=term.replace(/\bwashington\s*,?\s+d\.?\s*c\b\.?|\bwashington,\s*dc\b|\bd\.\s*c\b\.?/g,"washington dc")
      .replace(/\b(?:unemployment|jobless)(?: rates?)?\b/g,"").trim()
      .split(/\s*,\s*(?:and\s+)?|\s+(?:and|vs\.?|versus|with|&)\s+/);
    const ids=parts.map(p=>regions.get(p.trim().replace(/^(?:in|for|of)\s+/,"")
      .replace(/^(?:the )?state of /,"").replace(/ state$/,"")));
    if (ids.length<=5 && ids.every(Boolean)) {
      const unique=[...new Set(ids)];
      return unique.length===1?plot(unique[0]):many(unique);
    }
  }
  if (/^(?:sloos cre|cre lending standards|banks tightening (?:cre|commercial real estate) (?:loan )?standards)$/.test(term))
    return many(["drtscrel","sublpdrcsc","sublpdrcsn","sublpdrcsm"]);
  // Generic coffee prices refer to the commodity. Explicit average prices select BLS retail data.
  if (/^coffee prices?$/.test(term)) return;
  if (/^(?:make a chart showing )?retail sales and industrial production$/.test(term))
    return many(["real_retail","industrial_production"]);
  const id=names.get(clean(term));
  if (id && (date || !previous.has(id) || id==="tfp" || id==="tfp_util")) return plot(id);
}
