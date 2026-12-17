"""Run representative four-turn analyst conversations against Chart Genie."""
import argparse
import math
from pathlib import Path

from playwright.sync_api import sync_playwright


parser = argparse.ArgumentParser()
parser.add_argument("--dashboard", type=Path)
parser.add_argument("--engine")
parser.add_argument("--add-series", action="store_true")
parser.add_argument("--three-series", action="store_true")
parser.add_argument("--econvitals", action="store_true")
parser.add_argument("--econvitals-followups", action="store_true")
parser.add_argument("--labor-flows", action="store_true")
parser.add_argument("--labor-flow-rates", action="store_true")
args = parser.parse_args()

production = "https://chart-genie-engine.chart-genie-engine.workers.dev"
source = None
if args.dashboard is not None:
    source = (args.dashboard / "app.js").read_text(encoding="utf-8-sig")
    if args.engine:
        source = source.replace(production, args.engine)

pairs = [
    ("compare core CPI inflation and savings rate", "core_cpi", "personal_saving_rate"),
    ("chart open jobs next to JOLTS quits rate", "jtsjol", "jtsqur"),
    ("plot industrial production index vs 10y minus 3m Treasury yield", "industrial_production", "treasury_10y_3m"),
    ("graph effective fed funds rate against WTI", "effective_fed_funds", "commodity_wti"),
    ("energy CPI vs 30-year fixed mortgage rate", "cpi_energy", "mortgage_rate_30y"),
    ("plot real GDP alongside Brent", "real_gdp", "commodity_brent"),
    ("compare real disposable personal income and total housing starts", "real_disposable_income", "housing_starts"),
    ("pull up GZ credit spread versus broad US dollar index", "gz_credit_spread", "dtwexbgs"),
    ("pls plot nonfarm payroll growth vs unemployment rate", "payems_change", "unrate"),
    ("core PCE vs headline CPI", "core", "cpi"),
]

add_pairs = [
    ("show core CPI inflation", "savings rate too", "core_cpi", "personal_saving_rate"),
    ("plot initial jobless claims", "and open jobs?", "icsa", "jtsjol"),
    ("chart industrial production index", "add 10y minus 3m Treasury yield", "industrial_production", "treasury_10y_3m"),
    ("show WTI", "effective fed funds rate too", "commodity_wti", "effective_fed_funds"),
    ("plot 30-year fixed mortgage rate", "overlay energy CPI as a line", "mortgage_rate_30y", "cpi_energy"),
    ("chart Brent", "include real GDP", "commodity_brent", "real_gdp"),
    ("pull up total housing starts", "put real disposable personal income on the same chart", "housing_starts", "real_disposable_income"),
    ("show broad US dollar index", "GZ credit spread too", "dtwexbgs", "gz_credit_spread"),
    ("pls plot nonfarm payroll growth", "also show unemployment rate", "payems_change", "unrate"),
    ("show headline CPI", "add core PCE inflation to this chart", "cpi", "core"),
    ("show real PCE", "overlay shelter CPI as a line", "real_pce", "cpi_shelter"),
    ("show 10y minus 2y Treasury yield", "also show JOLTS job openings rate", "treasury_10y_2y", "jtsjor"),
    ("show real GDP", "add total housing starts", "real_gdp", "housing_starts"),
    ("show initial claims", "include open jobs", "icsa", "jtsjol"),
    ("show real consumer spending", "add industrial production index", "real_pce", "industrial_production"),
    ("show headline PCE", "also show nonfarm payroll growth", "headline", "payems_change"),
    ("show WTI", "overlay effective fed funds rate as a line", "commodity_wti", "effective_fed_funds"),
    ("show Brent", "add Gilchrist-Zakrajsek spread", "commodity_brent", "gz_credit_spread"),
    ("show core CPI", "put broad US dollar index on the same chart", "core_cpi", "dtwexbgs"),
    ("show open jobs", "and JOLTS quits rate?", "jtsjol", "jtsqur"),
]

triples = [
    ("show headline PCE", "add core PCE", "headline CPI too", ("headline", "core", "cpi"),
     "make the first line dashed", 0, "dash", [8, 5]),
    ("show WTI", "Brent too", "and GZ credit spread?", ("commodity_wti", "commodity_brent", "gz_credit_spread"),
     "make GZ credit spread dotted", 2, "dash", [2, 4]),
    ("show open jobs", "and JOLTS quits rate?", "also show initial jobless claims", ("jtsjol", "jtsqur", "icsa"),
     "make the second line bold", 1, "width", 4),
    ("show CPI", "include core PCE", "put real GDP on the same chart", ("cpi", "core", "real_gdp"),
     "make the third line blue", 2, "color", "#174f7c"),
    ("plot industrial production index", "overlay 10y minus 2y Treasury yield as a line", "add total housing starts",
     ("industrial_production", "treasury_10y_2y", "housing_starts"), "make the second line a bar", 1, "type", "bar"),
    ("show nonfarm payroll growth", "add unemployment rate", "also show JOLTS job openings rate",
     ("payems_change", "unrate", "jtsjor"), "put the last line on the right axis", 2, "axis", "right"),
    ("plot broad US dollar index", "add Gilchrist-Zakrajsek spread", "effective fed funds rate too",
     ("dtwexbgs", "gz_credit_spread", "effective_fed_funds"), "move the second series to the left axis", 1, "axis", "left"),
    ("show real PCE", "also show shelter CPI", "add energy CPI to this chart", ("real_pce", "cpi_shelter", "cpi_energy"),
     "color the first line green", 0, "color", "#447457"),
    ("chart real disposable income", "include savings rate", "also show the 30-year mortgage rate",
     ("real_disposable_income", "personal_saving_rate", "mortgage_rate_30y"), "make the third line dotted", 2, "dash", [2, 4]),
    ("show 10y minus 3m Treasury yield", "add 2-year Treasury yield", "also show 30-year Treasury yield",
     ("treasury_10y_3m", "treasury_2y", "treasury_30y"), "make the first line a bar", 0, "type", "bar"),
    ("show 30-year mortgage rate", "add real GDP", "put CPI on the same chart", ("mortgage_rate_30y", "real_gdp", "cpi"),
     "make real GDP dashed", 1, "dash", [8, 5]),
    ("show Brent", "add WTI", "include NFCI", ("commodity_brent", "commodity_wti", "nfci"),
     "make the third line dotted", 2, "dash", [2, 4]),
]

econvitals_pairs = [
    ("plot core CPI inflation against core PCE", "core_cpi", "core"),
    ("show market-based core PCE alongside Dallas Fed trimmed mean", "market_core", "trimmed"),
    ("compare Cleveland Fed median CPI and Cleveland Fed trimmed mean CPI", "median_cpi", "trimmed_cpi"),
    ("headline PCE vs core PPI ex trade services", "headline", "ppi_core"),
    ("graph core PCE services ex housing against shelter CPI", "pce_nonhousing_services", "cpi_shelter"),
    ("plot real GDP vs real private domestic demand", "real_gdp", "real_private_final"),
    ("compare average of real GDP and GDI and real final sales to private domestic purchasers", "real_gdp_gdi_average", "real_private_final"),
    ("plot real income less transfers vs real manufacturing and trade sales", "real_income_ex_transfers", "real_manufacturing_trade_sales"),
    ("show payroll gains alongside average weekly hours", "payems_change", "awhaetp"),
    ("U-3 jobless rate vs V/U ratio", "unrate", "vacancy_unemployment"),
    ("pull up private-sector ECI wages versus private hourly earnings", "eciwag", "ces0500000003"),
    ("chart real-time Sahm rule next to first-time unemployment claims", "sahmrealtime", "icsa"),
    ("compare nominal 10y Treasury yield and real 10y", "treasury_10y", "treasury_real_10y"),
    ("plot 10y breakeven against 5y5y forward inflation compensation", "exp_market_10", "exp_market_5_5"),
    ("Michigan 1-year inflation expectations vs ACM 10-year term premium", "exp_mich_1", "treasury_term_premium_10y"),
    ("show 2s10s slope alongside excess bond premium", "treasury_10y_2y", "excess_bond_premium"),
    ("compare federal budget deficit as a share of GDP and debt held by the public as a share of GDP",
     "federal_deficit_gdp", "federal_debt_public_gdp"),
]

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    for width in (1280, 390):
        page = browser.new_page(viewport={"width": width, "height": 850})
        page.route("**/*goatcounter*", lambda route: route.abort())
        if source is not None:
            page.route("**/app.js?*", lambda route: route.fulfill(body=source, content_type="text/javascript"))
        page.goto("https://adamshap.github.io/data-dashboard/chart-genie.html", wait_until="domcontentloaded")
        page.wait_for_function("chart?.data.datasets.length && appliedCatalogs.length>=6", timeout=45000)

        def ask(text):
            result = page.evaluate("(text) => runChartCommand(text)", text)
            assert not any(result.get(key) for key in ("error", "completion", "stylePrompt")), (text, result)
            return result

        def rendered():
            return page.evaluate("""() => chart.data.datasets.filter(line=>!line.isAnalysis &&
                line.data.some(value=>Number.isFinite(value) || Number.isFinite(value?.y)))
                .map(line=>line.seriesId)""")

        # Exercise the real input as well as the command runner used for state checks.
        field = page.locator("#chart-command")
        if args.labor_flow_rates:
            response = page.request.get("https://adamshap.github.io/data-dashboard/labor-data.json")
            assert response.ok, response.status
            snapshot = response.json()
            levels = {row["id"]: row["levels"] for row in snapshot["series"]}
            cases = [
                [("EE rate", "lns17000000"), ("employment to unemployment rate", "lns17400000"),
                 ("E→N transition probability", "lns17800000")],
                [("U to E rate", "lns17100000"), ("UU flow rate", "lns17500000"),
                 ("rate of moving from unemployed to not in LF", "lns17900000")],
                [("NE transition rate", "lns17200000"), ("not in LF to unemployed rate", "lns17600000"),
                 ("NN rate", "lns18000000")],
            ]

            field.fill("job finding rate")
            field.press("Enter")
            page.wait_for_function("selected.join()==='lns17100000_rate' && !pendingSelection")
            assert rendered() == ["lns17100000_rate"]
            for row in cases:
                keys = [key for _, key in row]
                index = next(i for i in reversed(range(len(snapshot["dates"])))
                             if all(levels[key][i] is not None for key in keys))
                denominator = sum(levels[key][index] for key in keys)
                observed = []
                for request, key in row:
                    rate = key + "_rate"
                    ask(request)
                    assert rendered() == [rate], (request, rendered())
                    value = page.evaluate("""id => {
                        const series = data.series.find(item=>item.id===id);
                        const line = chart.data.datasets.find(item=>item.seriesId===id);
                        return {unit:series.unit, latest:line.data.findLast(Number.isFinite)};
                    }""", rate)
                    expected = 100 * levels[key][index] / denominator
                    assert value["unit"] == "percent", (request, value)
                    assert math.isclose(value["latest"], expected, abs_tol=1e-8), (request, value, expected)
                    observed.append(value["latest"])
                assert math.isclose(sum(observed), 100, abs_tol=1e-8), observed
            ask("compare UE vs NE rates from 2015-01 to 2024-12")
            assert rendered() == ["lns17100000_rate", "lns17200000_rate"]
            ask("add E to U rate")
            assert rendered() == ["lns17100000_rate", "lns17200000_rate", "lns17400000_rate"]
            ask("show UE flow")
            assert rendered() == ["lns17100000"]
            print(f"{width}px: nine CPS rates matched the published counts; compare, add and count passed", flush=True)
            page.close()
            continue

        if args.labor_flows:
            field.fill("show me N to E")
            field.press("Enter")
            page.wait_for_function("selected.join()==='lns17200000' && !pendingSelection")
            assert rendered() == ["lns17200000"]
            for request, series in [
                ("show me labor flows E to U", "lns17400000"),
                ("plot not in LF to Unemployed", "lns17600000"),
                ("pull up U→E since 2015", "lns17100000"),
                ("plot E to N flow", "lns17800000"),
                ("chart CPS transitions UN", "lns17900000"),
                ("show UU flows", "lns17500000"),
                ("plot NN", "lns18000000"),
                ("CPS gross flows: EE", "lns17000000"),
            ]:
                ask(request)
                assert rendered() == [series], (request, rendered())
            ask("compare NE vs U→E from 2010-01 to 2024-12")
            assert rendered() == ["lns17200000", "lns17100000"]
            assert page.evaluate("[$('start').value.slice(0,7),$('end').value.slice(0,7)]") == ["2010-01", "2024-12"]
            ask("add EU flow")
            assert rendered() == ["lns17200000", "lns17100000", "lns17400000"]
            ask("NE last 5 years")
            assert rendered() == ["lns17200000"]
            start, end = page.evaluate("[$('start').value,$('end').value]")
            months = (int(end[:4])-int(start[:4]))*12+int(end[5:7])-int(start[5:7])
            assert months in (59, 60), (start, end)
            print(f"{width}px: all nine CPS flows, a comparison, an add and a five-year request passed", flush=True)
            page.close()
            continue
        if args.econvitals_followups:
            period = " from 2015-01 to 2024-12"

            def shown_sources():
                return sorted(set(page.evaluate("""() => chart.data.datasets
                    .filter(line=>line.data.some(Number.isFinite)).flatMap(line=>
                        line.isAnalysis ? chartAnalysis[line.analysisIndex].ids : [line.seriesId])""")))

            def limits():
                return page.evaluate("[$('start').value,$('end').value]")

            def span_months():
                start, end = limits()
                return (int(end[:4])-int(start[:4]))*12+int(end[5:7])-int(start[5:7])

            def assert_growth(ids, growth):
                native = {"year": "year", "month": "monthly"}.get(growth)
                assert shown_sources() == sorted(ids), (growth, shown_sources())
                assert page.evaluate("""([ids,growth,native]) => ids.every(id =>
                    chartRates[id]===native && native ||
                    chartAnalysis.some(line=>line.kind==='periodGrowth' && line.growth===growth && line.ids.includes(id))
                )""", [ids, growth, native])

            field.fill("plot real GDP vs real GDI" + period)
            field.press("Enter")
            page.wait_for_function("selected.join()==='real_gdp,real_gdi' && !pendingSelection")
            before=limits()
            field.fill("add private demand")
            field.press("Enter")
            page.wait_for_function("selected.join()==='real_gdp,real_gdi,real_private_final' && !pendingSelection")
            gdp_ids=["real_gdp","real_gdi","real_private_final"]
            assert shown_sources() == sorted(gdp_ids)
            assert limits() == before, (before,limits())
            ask("qtr on qtr")
            assert_growth(gdp_ids,"quarter")
            ask("just show the last 5 years")
            assert 59 <= span_months() <= 61,limits()
            assert shown_sources() == sorted(gdp_ids)
            assert_growth(gdp_ids,"quarter")

            ask("compare core CPI and market-based core PCE"+period)
            price_ids=["core_cpi","market_core"]
            ask("mom pls")
            assert_growth(price_ids,"month")
            ask("yer over yer")
            assert_growth(price_ids,"year")
            ask("last 18 mo")
            assert 16 <= span_months() <= 18,limits()
            assert_growth(price_ids,"year")

            ask("plot nominal 10y Treasury yield against 10y breakeven"+period)
            rate_ids=["treasury_10y","exp_market_10","treasury_real_10y"]
            before=limits()
            ask("throw real 10yr on")
            assert shown_sources() == sorted(rate_ids)
            assert limits() == before
            ask("2s10 curve too")
            rate_ids.append("treasury_10y_2y")
            assert shown_sources() == sorted(rate_ids)
            ask("5yr lookback")
            assert 59 <= span_months() <= 61,limits()
            assert shown_sources() == sorted(rate_ids)

            ask("show JOLTS quits rate alongside initial jobless claims"+period)
            ask("and the V U ratio?")
            labor_ids=["jtsqur","icsa","vacancy_unemployment"]
            assert shown_sources() == sorted(labor_ids)
            ask("past 8 qtrs only")
            assert 22 <= span_months() <= 24,limits()
            assert shown_sources() == sorted(labor_ids)
            print(f"{width}px: 11 add, growth and window follow-ups edited the current chart", flush=True)
            page.close()
            continue

        if args.econvitals:
            period = " from 2015-01 to 2024-12"
            field.fill(econvitals_pairs[0][0] + period)
            field.press("Enter")
            page.wait_for_function("selected.join()==='core_cpi,core' && !pendingSelection")
            for request, first, second in econvitals_pairs:
                ask(request + period)
                assert sorted(rendered()) == sorted([first, second]), (request, rendered())
            for request, series in [
                ("show private demand", "real_private_final"),
                ("plot average of real GDP and GDI", "real_gdp_gdi_average"),
                ("show real income less transfers", "real_income_ex_transfers"),
                ("show 2s10s slope", "treasury_10y_2y"),
                ("show debt held by the public as a share of GDP", "federal_debt_public_gdp"),
            ]:
                ask(request)
                assert rendered() == [series], (request, rendered())
            ask("plot core PCE vs headline PCE" + period)
            ask("take y/y")
            ask("add the 2% target")
            assert sorted(rendered()) == ["core", "headline"]
            assert page.evaluate("chartAnalysis.some(line=>line.kind==='reference' && line.level===2)")
            print(f"{width}px: {len(econvitals_pairs)} comparisons, 5 single-series charts and an inflation target check passed", flush=True)
            page.close()
            continue

        if args.three_series:
            request, add_second, add_third, ids, edit, *_ = triples[0]
            for turn, text in enumerate((request + " from 2015-01 to 2024-12", add_second, add_third), 1):
                field.fill(text)
                field.press("Enter")
                page.wait_for_function("ids => selected.join()===ids.join() && !pendingSelection", arg=ids[:turn])
            field.fill(edit)
            field.press("Enter")
            page.wait_for_function("chart.data.datasets.find(line=>line.seriesId==='headline').borderDash.join()==='8,5'")
            assert sorted(rendered()) == sorted(ids)

            def appearance():
                return page.evaluate("""() => Object.fromEntries(chart.data.datasets.filter(line=>!line.isAnalysis)
                    .map(line=>[line.seriesId,{color:line.borderColor,dash:line.borderDash,width:line.borderWidth,
                        type:line.type,axis:chartAxes[line.seriesId] || null}]))""")

            for request, add_second, add_third, ids, edit, target_index, property_name, expected in triples:
                for turn, text in enumerate((request + " from 2015-01 to 2024-12", add_second, add_third), 1):
                    ask(text)
                    assert sorted(rendered()) == sorted(ids[:turn]), (text, ids[:turn], rendered())
                    assert page.evaluate("selected") == list(ids[:turn]), (text, ids[:turn])
                before = appearance()
                ask(edit)
                after = appearance()
                assert sorted(rendered()) == sorted(ids), (edit, rendered())
                target = ids[target_index]
                assert after[target][property_name] == expected, (edit, target, before[target], after[target])
                for other in ids:
                    if other != target:
                        assert after[other] == before[other], (edit, other, before[other], after[other])
                if property_name == "axis":
                    assert page.evaluate("""id => {
                        const line=chart.data.datasets.find(series=>series.seriesId===id);
                        return chart.scales[line.yAxisID].options.position;
                    }""", target) == expected
            print(f"{width}px: {len(triples)} three-series conversations rendered every series and edited only the target", flush=True)
            page.close()
            continue

        if args.add_series:
            field.fill("show core CPI inflation from 2015-01 to 2024-12")
            field.press("Enter")
            page.wait_for_function("selected.join()==='core_cpi' && !pendingSelection")
            field.fill("savings rate too")
            field.press("Enter")
            page.wait_for_function("selected.join()==='core_cpi,personal_saving_rate' && !pendingSelection")
            assert sorted(rendered()) == ["core_cpi", "personal_saving_rate"]

            for index, (request, addition, first, second) in enumerate(add_pairs):
                ask(request + " from 2015-01 to 2024-12")
                assert rendered() == [first], (request, rendered())
                ask(addition)
                assert sorted(rendered()) == sorted([first, second]), (addition, rendered())
                if index in (2, 5, 7):
                    ask("make this a scatter")
                    axes = page.evaluate("[scatterView.x.id, scatterView.y.id]")
                    assert sorted(axes) == sorted([first, second]), axes
                    assert page.evaluate("displayedScatter.plots.every(plot=>plot.points.length>=2)")
                    ask("swap scatter axes")
                    assert page.evaluate("[scatterView.x.id, scatterView.y.id]") == axes[::-1]
                elif index in (0, 9):
                    ask("add the 2% target")
                    ask("change the target to 3%")
                    assert page.evaluate("chartAnalysis.some(line=>line.target && line.level===3)")
                    assert sorted(rendered()) == sorted([first, second]), rendered()
                else:
                    ask("put the second line on the right axis")
                    assert page.evaluate("""id => {
                        const line=chart.data.datasets.find(series=>series.seriesId===id);
                        return chart.scales[line.yAxisID].options.position==='right';
                    }""", second)
                    ask("make both lines dotted")
                    assert sorted(rendered()) == sorted([first, second]), rendered()
                    assert page.evaluate("chart.data.datasets.every(line=>line.borderDash.join() === '2,4')")
            ask("show core PCE from 1995-01 to 1999-12")
            ask("add job openings")
            assert sorted(rendered()) == ["core", "jtsjol"], rendered()
            ask("put the second line on the right axis")
            ask("make both lines dotted")
            assert sorted(rendered()) == ["core", "jtsjol"], rendered()
            assert page.evaluate("chart.data.datasets.every(line=>line.borderDash.join() === '2,4')")
            print(f"{width}px: {len(add_pairs)+1} add-series conversations rendered both series and applied both edits", flush=True)
            page.close()
            continue

        field.fill("compare core CPI inflation and savings rate from 2015-01 to 2024-12")
        field.press("Enter")
        page.wait_for_function("selected.includes('core_cpi') && selected.includes('personal_saving_rate')")

        for index, (request, first, second) in enumerate(pairs):
            ask(request + " from 2015-01 to 2024-12")
            actual = page.evaluate("""() => chart.data.datasets
                .filter(line=>line.data.some(Number.isFinite)).map(line=>line.seriesId)""")
            assert sorted(actual) == sorted([first, second]), (request, actual)
            if index in (0, 8):
                ask("add the 2% target")
                assert page.evaluate("chartAnalysis.some(line=>line.target && line.level===2)")
                ask("change the target to 3%")
                assert page.evaluate("chartAnalysis.some(line=>line.target && line.level===3)")
                ask("undo")
                assert page.evaluate("chartAnalysis.some(line=>line.target && line.level===2)")
            elif index in (2, 5, 7):
                ask("make this a scatter")
                before = page.evaluate("[scatterView.x.id, scatterView.y.id]")
                ask("swap scatter axes")
                assert page.evaluate("[scatterView.x.id, scatterView.y.id]") == before[::-1]
                ask("show the OLS fit")
                assert page.evaluate("displayedScatter.plots.every(plot=>plot.regression)")
            elif index == 9:
                ask("make this a scatter")
                ask("put core PCE on the x axis")
                assert page.evaluate("scatterView.x.id === 'core'")
                ask("back to the time series")
                assert page.evaluate("!scatterView")
            else:
                ask("put the second line on the right axis")
                assert page.evaluate("""id => {
                    const line=chart.data.datasets.find(series=>series.seriesId===id);
                    return chart.scales[line.yAxisID].options.position==='right';
                }""", second)
                ask("make both lines dotted")
                assert page.evaluate("chart.data.datasets.every(line=>line.borderDash.join() === '2,4')")
                ask("shade recessions")
                assert page.evaluate("$('recessions').checked")
        print(f"{width}px: {len(pairs)} chart requests with three verified edits each", flush=True)
        page.close()
    browser.close()
