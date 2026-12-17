# Chart Genie parser

Natural-language chart commands and regression tests for [EconHeatmap](https://econheatmap.org/chart-genie.html).

Use Node 24 and run `npm ci --ignore-scripts`, then `node --test worker.test.mjs`.
With a checkout of [data-dashboard](https://github.com/adamshap/data-dashboard), run
`node build-browser-parser.mjs --dashboard ../data-dashboard --check` for parity.
Use `--write` to regenerate the browser bundle and its lock together in that checkout.
The build preserves the legacy bundle banner for byte compatibility.

CI uses standard Linux runners, read-only checkout and public website JSON.
No production credentials are required. Both browser partitions use the same dashboard
revision. Together they replay the complete corpus once. The dashboard separately
checks its published release. Investigate any red workflow and its failure summary.
Keep contributions limited to parser logic, public metadata and synthetic fixtures.
