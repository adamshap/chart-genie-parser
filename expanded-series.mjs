// Compact provider codes and names. Histories and detailed metadata live in the dashboard.
export const areas = {
  "northeast": "0100",
  "new_england": "0110",
  "middle_atlantic": "0120",
  "boston": "S11A",
  "new_york": "S12A",
  "philadelphia": "S12B",
  "northeast_size_class_a": "S100",
  "northeast_size_class_bc": "N100",
  "midwest": "0200",
  "east_north_central": "0230",
  "west_north_central": "0240",
  "chicago": "S23A",
  "detroit": "S23B",
  "minneapolis": "S24A",
  "st_louis": "S24B",
  "midwest_size_class_a": "S200",
  "midwest_size_class_bc": "N200",
  "south": "0300",
  "south_atlantic": "0350",
  "east_south_central": "0360",
  "west_south_central": "0370",
  "washington_dc": "S35A",
  "miami": "S35B",
  "atlanta": "S35C",
  "tampa": "S35D",
  "baltimore": "S35E",
  "dallas": "S37A",
  "houston": "S37B",
  "south_size_class_a": "S300",
  "south_size_class_bc": "N300",
  "west": "0400",
  "mountain": "0480",
  "pacific": "0490",
  "phoenix": "S48A",
  "denver": "S48B",
  "los_angeles": "S49A",
  "san_francisco": "S49B",
  "riverside": "S49C",
  "seattle": "S49D",
  "san_diego": "S49E",
  "urban_hawaii": "S49F",
  "urban_alaska": "S49G",
  "west_size_class_a": "S400",
  "west_size_class_bc": "N400",
  "pittsburgh": "A104",
  "midwest_size_class_d": "D200",
  "cleveland": "A210",
  "milwaukee": "A212",
  "cincinnati": "A213",
  "kansas_city": "A214",
  "south_size_class_d": "D300",
  "washington_baltimore": "A311",
  "los_angeles_riverside_orange_county": "A421",
  "portland_salem": "A425"
};
export const products = `eia_commercial_crude_imports|WCEIMUS2|U.S. commercial crude oil imports|commercial crude imports|commercial crude oil imports|crude imports ex SPR
eia_crude_days_supply|W_EPC0_VSD_NUS_DAYS|U.S. crude oil days of supply|crude days of supply|crude oil days of supply
eia_crude_exports|WCREXUS2|U.S. crude oil exports|crude exports|crude oil exports|US crude exports
eia_crude_imports|WCRIMUS2|U.S. crude oil imports|crude imports|crude oil imports|US crude imports
eia_crude_net_imports|WCRNTUS2|U.S. net crude oil imports|net crude imports|net crude oil imports|crude oil net imports
eia_crude_production|WCRFPUS2|U.S. crude oil production|crude production|crude oil production|US oil production|US crude production|domestic crude production|EIA crude production|EIA oil production
eia_crude_stocks|WCESTUS1|U.S. commercial crude oil inventories excluding SPR|crude inventories|crude oil inventories|crude stocks|crude oil stocks|commercial crude inventories|commercial crude oil inventories|commercial crude oil stocks|crude stocks ex SPR|crude oil inventories ex SPR|commercial crude inventories ex SPR|EIA crude inventories|EIA crude stocks|US crude oil inventories
eia_cushing_stocks|W_EPC0_SAX_YCUOK_MBBL|Cushing, Oklahoma crude oil stocks|Cushing stocks|Cushing inventories|Cushing crude stocks|Cushing crude inventories
eia_distillate_days_supply|W_EPD0_VSD_NUS_DAYS|U.S. distillate days of supply|distillate days of supply|days of distillate supply
eia_distillate_exports|WDIEXUS2|U.S. distillate exports|distillate exports|distillate fuel oil exports
eia_distillate_imports|WDIIMUS2|U.S. distillate imports|distillate imports|distillate fuel oil imports
eia_distillate_production|WDIRPUS2|U.S. distillate production|distillate production|distillate fuel oil production
eia_distillate_stocks|WDISTUS1|U.S. distillate fuel oil stocks|distillate stocks|distillate inventories|distillates stocks|distillate fuel oil inventories|EIA distillate stocks|EIA distillate inventories
eia_distillate_supplied|WDIUPUS2|U.S. distillate fuel oil supplied|distillate supplied|distillate product supplied|distillate demand
eia_gasoline_days_supply|W_EPM0_VSD_NUS_DAYS|U.S. gasoline days of supply|gasoline days of supply|days of gasoline supply
eia_gasoline_exports|W_EPM0F_EEX_NUS-Z00_MBBLD|U.S. gasoline exports|gasoline exports|motor gasoline exports
eia_gasoline_imports|WGTIMUS2|U.S. gasoline imports|gasoline imports|motor gasoline imports
eia_gasoline_production|WGFRPUS2|U.S. gasoline production|gasoline production|motor gasoline production
eia_gasoline_stocks|WGTSTUS1|U.S. total motor gasoline stocks|gasoline stocks|gasoline inventories|motor gasoline inventories|US gasoline stocks|EIA gasoline stocks|EIA gasoline inventories
eia_gasoline_supplied|WGFUPUS2|U.S. finished motor gasoline supplied|gasoline supplied|gasoline product supplied|gasoline demand|US gasoline demand
eia_jet_fuel_stocks|WKJSTUS1|U.S. jet fuel stocks|jet fuel stocks|jet fuel inventories
eia_jet_fuel_supplied|WKJUPUS2|U.S. jet fuel supplied|jet fuel supplied|jet fuel demand
eia_petroleum_exports|WTTEXUS2|U.S. total petroleum exports|petroleum exports|total petroleum exports
eia_petroleum_imports|WTTIMUS2|U.S. total petroleum imports|petroleum imports|total petroleum imports
eia_petroleum_net_imports|WTTNTUS2|U.S. net petroleum imports|net petroleum imports|petroleum net imports
eia_petroleum_stocks|WTESTUS1|U.S. commercial petroleum inventories|commercial petroleum stocks|total commercial petroleum inventories|petroleum stocks ex SPR
eia_product_exports|WRPEXUS2|U.S. petroleum product exports|petroleum product exports|exports of petroleum products
eia_product_imports|WRPIMUS2|U.S. petroleum product imports|petroleum product imports|imports of petroleum products
eia_product_net_imports|WRPNTUS2|U.S. net petroleum product imports|net petroleum product imports|net imports of petroleum products
eia_products_supplied|WRPUPUS2|U.S. total petroleum products supplied|total products supplied|petroleum products supplied|US petroleum demand
eia_refinery_capacity|WOCLEUS2|U.S. operable refinery capacity|refinery capacity|operable refining capacity
eia_refinery_crude_inputs|WCRRIUS2|U.S. refinery crude oil inputs|crude runs|refinery crude runs|crude oil refinery inputs
eia_refinery_gross_inputs|WGIRIUS2|U.S. gross refinery inputs|gross refinery inputs|refinery gross inputs
eia_refinery_utilization|WPULEUS3|U.S. refinery utilization|refinery utilization|refinery utilization rate|refinery capacity utilization|refinery operating rate|EIA refinery utilization
eia_spr_stocks|WCSSTUS1|U.S. Strategic Petroleum Reserve stocks|SPR|SPR stocks|SPR inventories|Strategic Petroleum Reserve|SPR crude oil stocks
eia_total_crude_stocks|WCRSTUS1|U.S. crude oil stocks including SPR|total crude oil stocks|crude inventories including SPR|crude stocks incl SPR
bank_deposits|DPSACBW027SBOG|Deposits All commercial banks|bank deposits|deposits at All commercial banks
bank_deposits_domestic|DPSDCBW027SBOG|Deposits Domestically chartered commercial banks|domestic bank deposits|deposits at Domestically chartered commercial banks
bank_deposits_large|DPSLCBW027SBOG|Deposits Large domestically chartered banks|large bank deposits|deposits at Large domestically chartered banks
bank_deposits_small|DPSSCBW027SBOG|Deposits Small domestically chartered banks|small bank deposits|deposits at Small domestically chartered banks
retail_autos|MARTS-44100|Retail sales Motor vehicle and parts dealers|sales at auto and parts dealers|retail sales Motor vehicle and parts dealers
retail_building|MARTS-44400|Retail sales Building materials and garden supplies|building supply store sales|retail sales Building materials and garden supplies
retail_clothing|MARTS-44800|Retail sales Clothing and accessories|clothing store sales|retail sales Clothing and accessories
retail_control|MARTS-control|Retail sales Control group|control group retail sales|retail sales Control group
retail_dealers|MARTS-441X0|Retail sales Motor vehicle dealers|sales at auto dealers|retail sales Motor vehicle dealers
retail_department|MARTS-45220|Retail sales Department stores|department store sales|retail sales Department stores
retail_electronics|MARTS-44300|Retail sales Electronics and appliances|electronics store sales|retail sales Electronics and appliances
retail_ex_auto|MARTS-44Y72|Retail sales Excluding autos|retail sales ex autos|retail sales Excluding autos
retail_ex_auto_gas|MARTS-44W72|Retail sales Excluding autos and gas|retail sales ex autos and gasoline|retail sales Excluding autos and gas
retail_ex_gas|MARTS-44Z72|Retail sales Excluding gasoline|retail sales less gas|retail sales Excluding gasoline
retail_food|MARTS-44500|Retail sales Food and beverage stores|food and beverage store sales|retail sales Food and beverage stores
retail_furniture|MARTS-44200|Retail sales Furniture and home furnishings|furniture store sales|retail sales Furniture and home furnishings
retail_gas|MARTS-44700|Retail sales Gasoline stations|gas station sales|retail sales Gasoline stations
retail_general|MARTS-45200|Retail sales General merchandise|general merchandise store sales|retail sales General merchandise
retail_grocery|MARTS-44510|Retail sales Grocery stores|grocery store sales|retail sales Grocery stores
retail_health|MARTS-44600|Retail sales Health and personal care|health and personal care store sales|retail sales Health and personal care
retail_misc|MARTS-45300|Retail sales Miscellaneous stores|miscellaneous retail sales|retail sales Miscellaneous stores
retail_nonstore|MARTS-45400|Retail sales Nonstore retailers|nonstore retail sales|retail sales Nonstore retailers
retail_restaurants|MARTS-72200|Retail sales Food services and drinking places|restaurant sales|retail sales Food services and drinking places
retail_sports|MARTS-45100|Retail sales Sporting goods, hobbies, music and books|sporting goods store sales|retail sales Sporting goods, hobbies, music and books
retail_stores|MARTS-44000|Retail sales Excluding food services|retail trade sales|retail sales Excluding food services
retail_stores_ex_auto|MARTS-4400A|Retail sales Retail trade excluding autos|retail trade ex motor vehicles|retail sales Retail trade excluding autos`;
// State CES industry | suffix | label | alias | unavailable states | FRED suffix | full-code states.
export const payrolls = `00000000||nonfarm|||NA|
05000000|private|total private|private|||
06000000|goods_producing|goods-producing|goods|||
07000000|service_providing|service-providing|services|||
08000000|private_services|private service-providing|private services|||
10000000|mining_logging|mining and logging|mining|de,dc,fl,hi|NRMN|al,ct,ga,il,in,la,md,ms,mo,ne,nh,nj,nc,ri,sc,tn,vt
15000000|mining_logging_construction|mining, logging and construction||||
20000000|construction|construction||de,dc,hi|CONS|md,ne,tn
30000000|manufacturing|manufacturing|factory||MFG|al,dc
31000000|durable_goods|durable goods manufacturing|durable goods|dc||
32000000|nondurable_goods|nondurable goods manufacturing|nondurable goods|az,dc||
40000000|trade_transportation_utilities|trade, transportation and utilities|TTU||TRAD|dc
41000000|wholesale_trade|wholesale trade|wholesale|||
42000000|retail_trade|retail trade|retail|||
43000000|transportation_warehousing_utilities|transportation, warehousing and utilities|transportation and utilities|||
50000000|information|information|||INFO|ca,de,hi,nv,nm,ok,or,ri,vt,wv
55000000|financial_activities|financial activities|financial sector||FIRE|dc,hi,ms,wy
55520000|finance_insurance|finance and insurance||la,mo,nm,sd,wy||
55530000|real_estate|real estate and rental and leasing|real estate|nm,ri,sd||
60000000|professional_business_services|professional and business services|business services||PBSV|
60540000|professional_scientific_technical|professional, scientific and technical services|professional services|mt,nm,sd||
60550000|management|management of companies and enterprises|management|dc,mt,nm,sd,vt,wy||
60560000|administrative_support|administrative and support and waste management and remediation services|administrative and support services|mt,nm,sd,vt||
65000000|education_health|private education and health services|education and health services||EDUH|dc,ms,tn,wy
65610000|private_education|private educational services|private education|||
65620000|health_care_social_assistance|health care and social assistance|healthcare|||
70000000|leisure_hospitality|leisure and hospitality|||LEIH|
70710000|arts_entertainment_recreation|arts, entertainment and recreation||nm,sd||
70720000|accommodation_food_services|accommodation and food services||nm,sd||
80000000|other_services|other services|||SRVO|
90000000|government|government|public sector||GOVT|
90910000|federal_government|federal government|federal|||
90920000|state_government|state government||dc||
90930000|local_government|local government||dc||`;
export const stateCodes = `01al 02ak 04az 05ar 06ca 08co 09ct 10de 11dc 12fl 13ga 15hi 16id 17il 18in 19ia 20ks 21ky 22la 23me 24md 25ma 26mi 27mn 28ms 29mo 30mt 31ne 32nv 33nh 34nj 35nm 36ny 37nc 38nd 39oh 40ok 41or 42pa 44ri 45sc 46sd 47tn 48tx 49ut 50vt 51va 53wa 54wv 55wi 56wy`;
