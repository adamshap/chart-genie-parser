from playwright.sync_api import sync_playwright, expect

base = "https://adamshap.github.io/data-dashboard/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    for width in (1280, 390):
        page = browser.new_page(viewport={"width": width, "height": 850})
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.route("**/*goatcounter*", lambda r:r.abort())
        page.goto(base+"chart-genie.html",wait_until="domcontentloaded")
        page.wait_for_function("chart?.data.datasets.length && appliedCatalogs.length>=6",timeout=45000)
        for n in (3,15):
            btn=page.locator('[data-years="'+str(n)+'"]')
            btn.click()
            expect(btn).to_have_attribute("aria-pressed","true")
            assert page.evaluate("n=>{const a=$('start').value,b=$('end').value;return a.slice(5)===b.slice(5)&&Number(b.slice(0,4))-Number(a.slice(0,4))===n}",n)
        field=page.locator("#chart-command")
        def ask(q,condition):
            field.fill(q)
            field.press("Enter")
            try: page.wait_for_function(condition,timeout=12000)
            except Exception:
                print(q,page.locator(".command-result").inner_text(),flush=True)
                raise
        ask("plot wti versus corn (maize)","selected.includes('commodity_wti') && selected.includes('commodity_corn')")
        def assert_units(expected):
            for id,unit in expected.items():
                assert page.evaluate("""([id,unit])=>{
                  const d=chart.data.datasets.find(d=>d.seriesId===id);
                  return !!d && chart.scales[d.yAxisID].options.title.text===unit;
                }""",[id,unit]),(id,unit)
        assert_units({"commodity_wti":"USD per barrel","commodity_corn":"USD per metric ton"})
        ask("add gold","chart.data.datasets.some(d=>d.seriesId==='commodity_gold')")
        assert_units({"commodity_wti":"USD per barrel","commodity_corn":"USD per metric ton","commodity_gold":"USD per troy ounce"})
        matrix=page.evaluate("""()=>{
          const prior=selected, rows=data.series.filter(s=>s.measure_type==='published_finance');let n=0;
          try {
            for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
              const a=rows[i],b=rows[j];selected=[a.id,b.id];
              if((plottedUnit(a)===plottedUnit(b))!==(seriesAxis(a)===seriesAxis(b))) throw Error(a.id+' '+b.id);
              n++;
            }
          }finally{selected=prior}
          return n;
        }""")
        print(width,"verified financial/fiscal unit pairs:",matrix,flush=True)
        for label,id in [("prime rate","dprime"),("interest rate on reserve balances","iorb"),("90-day AA financial commercial paper rate","dcpf3m"),("90-day AA nonfinancial commercial paper rate","dcpn3m"),("gold","commodity_gold")]:
            ask("Show "+label,"selected.includes('"+id+"') && chart.data.datasets.some(d=>d.seriesId==='"+id+"'&&d.data.some(Number.isFinite))")
        for period,lag in [("y/y",12),("m/m",1),("q/q",3),("m/m",1)]:
            growth={"y/y":"year","m/m":"month","q/q":"quarter"}[period]
            ask("take "+period,"chartAnalysis.some(x=>x.kind==='periodGrowth' && x.growth==='"+growth+"')")
            check=page.evaluate("""lag=>{
              const row=data.series.find(s=>s.id==='commodity_gold'),ds=chart.data.datasets.find(d=>d.isAnalysis);
              const i=ds.data.findLastIndex(Number.isFinite),day=chart.data.labels[i],at=data.dates.indexOf(day);
              const monthly=row.rates.reported;
              const level=end=>{
                if(lag!==3) return monthly[end];
                const quarter=monthly.slice(end-2,end+1);
                if(quarter.length!==3 || !quarter.every(Number.isFinite)) throw Error(day);
                return quarter.reduce((sum,value)=>sum+value,0)/3;
              };
              return [ds.data[i],100*(level(at)/level(at-lag)-1),day];
            }""",lag)
            assert abs(check[0]-check[1])<1e-6,(period,check)
        ask("show core CPI","selected.includes('core_cpi')")
        for abbr,rate in [("m/m","monthly"),("y/y","year")]:
            ask("take "+abbr,"chartRates.core_cpi==='"+rate+"'")
        ask("Show the spread between 5-year and 1-year NY Fed inflation expectations","chart.data.datasets.some(d=>d.isAnalysis && d.data.some(Number.isFinite))")
        page.locator('[data-years="15"]').click()
        first,last,start=page.evaluate("""()=>[chart.data.labels.find((_,i)=>chart.data.datasets.some(d=>Number.isFinite(d.data[i]))),$('end').value,$('start').value]""")
        assert first and start<first,(start,first,last)
        for q in ["zoom in start date","align start date with data"]:
            page.locator('[data-years="15"]').click()
            ask(q,"$('start').value==='"+first+"' && $('end').value==='"+last+"'")
            assert not page.locator('[data-years][aria-pressed="true"]').count()
        assert not errors,errors
        print(width,"passed: range presets, funding and commodities, growth rates and start alignment on the NY Fed spread",first,last,flush=True)
        page.close()
