import argparse
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("dashboard", type=Path)
parser.add_argument("worker")
parser.add_argument("--relay", action="store_true")
parser.add_argument("--candidate", type=Path)
parser.add_argument("--live", action="store_true")
arguments = parser.parse_args()
base = "https://adamshap.github.io/data-dashboard/"
if arguments.live:
    source=None
elif arguments.candidate:
    source=(arguments.candidate / "app.js").read_text(encoding="utf-8")
else:
    source = (arguments.dashboard / "app.js").read_text(encoding="utf-8-sig")
    point = "        let parsed=ChartCommands.parse(full);"
    assert source.count(point) == 1
    source = source.replace(point, """        const reply=await window.stagingEngine("interpret",full);
            let parsed=reply.commands[0]?.command;""")
    prefix = source.index("  function updateSuggestions(failed, alternatives) {")
    end = source.index("  let catalogWarmup;", prefix)
    source = source[:prefix] + '''
      let suggestionSequence=0, suggestionTimer;
      function updateSuggestions(failed, alternatives) {
        const sequence=++suggestionSequence;
        const current=input.value;
        clearTimeout(suggestionTimer);
        prediction="";
        syncPrediction();
        suggestions.replaceChildren();
        if (!current.trim()) return;
        suggestionTimer=setTimeout(async()=>{
          try {
            const plotted=plottedFormatContext();
            const stack=stackedChartDatasets().map(dataset=>contributionLabel(data.series.find(item=>item.id===dataset.seriesId)));
            const removed=removedComponentSuggestions("Add the").map(value=>value.slice(8));
            const reply=await window.stagingEngine("complete",current,{...plotted,stack,removed,hasGap:gapIndex()>=0});
            if (sequence!==suggestionSequence || input.readOnly || input.value!==current) return;
            prediction=reply.suffix;
            syncPrediction();
            suggestions.replaceChildren(...reply.choices.map(choice=>buttonFor(choice,reply.prefix)));
          } catch {
            if (sequence===suggestionSequence) suggestions.replaceChildren();
          }
        },150);
      }
    ''' + source[end:]

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    for width in (1280,390):
        page = browser.new_page(viewport={"width":width,"height":850},has_touch=width<640)
        errors, routes = [], []
        page.on("pageerror", lambda error:errors.append(str(error)))
        page.on("response", lambda response: routes.append((response.url, response.status)))
        page.route("**/*goatcounter*", lambda route:route.abort())
        if source is not None:
            page.route("**/app.js?*", lambda route:route.fulfill(body=source,content_type="text/javascript"))
        if arguments.candidate:
            page.route("**/assets/chart-commands.js?*", lambda route:route.fulfill(path=arguments.candidate / "chart-commands.js"))
        # Relay synthetic requests when the testing endpoint does not have HTTPS.
        if arguments.relay or arguments.worker.startswith("http://127.0.0.1"):
            def relay(route):
                api = route.request.url.split("/__engine/",1)[1]
                response=page.request.post(arguments.worker+"/v1/"+api,
                    data=route.request.post_data, headers={"Content-Type":"application/json"})
                route.fulfill(response=response)
            page.route("**/__engine/*",relay)
            endpoint = base + "__engine"
        else:
            endpoint = arguments.worker + "/v1"
        page.add_init_script("""window.stagingEngine = async (operation,text,context) => {
          const response=await fetch(""" + repr(endpoint) + """+"/"+operation, {
            method:"POST", cache:"no-store", credentials:"omit", headers:{"Content-Type":"application/json"},
            body:JSON.stringify({text,context})
          });
          if (!response.ok) throw new Error("Staging engine returned "+response.status);
          return response.json();
        };""")
        page.goto(base+"chart-genie.html?engine-stage",wait_until="domcontentloaded")
        page.wait_for_function("chart?.data.datasets.length===2 && appliedCatalogs.length>=6", timeout=25000)
        if arguments.live:
            assert page.evaluate("typeof ChartCommands.parse")=="undefined"
        field=page.locator("#chart-command")
        status=page.locator(".command-result")

        def ask(text,expected):
            field.fill(text)
            field.press("Enter")
            expect(status).to_contain_text(expected,timeout=12000)

        field.fill("Show Dal")
        expect(page.locator(".command-ghost-suffix")).to_have_text("las Fed trimmed mean",timeout=12000)
        if width<640:
            page.get_by_role("button",name="Complete suggestion").click()
        else:
            field.press("Tab")
        assert field.input_value().strip()=="Show Dallas Fed trimmed mean"
        field.press("Enter")
        expect(status).to_contain_text("trimmed",ignore_case=True,timeout=12000)
        ask("Show core PCE against core CPI from 2001-01 to 2007-01","Showing Core PCE and Core CPI")
        assert page.evaluate("selected.join()") == "core,core_cpi"
        field.fill("Make both")
        expect(page.locator(".command-ghost-suffix")).to_have_text("lines",timeout=12000)
        ask("Put the second series on the right axis","right axis")
        assert page.evaluate("chartAxes.core_cpi") == "right"
        ask("Show gasoline price index since January 2020","Which price index")
        page.locator(".command-series-choices").get_by_role("button",name="CPI",exact=True).click()
        expect(status).to_contain_text("Gasoline",timeout=12000)
        assert page.evaluate("$('start').value")=="2020-01"
        ask("Show the Treasury yield curve","Showing Treasury yield curve")
        ask("Show the unemployment rate","Unemployment")
        expect(page.locator("#treasury-curve")).to_be_hidden()
        api_calls = [status for url,status in routes if "__engine/" in url or arguments.worker in url]
        assert len(api_calls) >= 7 and all(status in (200,204) for status in api_calls),api_calls
        assert not errors,errors
        print(f"{width}px: remote autocomplete acceptance, requests, clarifications, follow-ups, and chart switches passed")
        page.close()
