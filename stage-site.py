"""Stage the public frontend with the same JSON blocks as the published page."""
import json
from pathlib import Path
import re
import sys
from urllib.request import urlopen


def stage(site):
    with urlopen("https://econheatmap.org/chart-genie.html", timeout=30) as response:
        published = response.read().decode("utf-8")
    template = site / "chart-genie.html"
    html = template.read_text(encoding="utf-8")
    for name in ("okun-sep", "inflation-references", "packaged-dashboard-manifests"):
        tag = f'<script type="application/json" id="{name}">'
        value, = re.findall(re.escape(tag) + r"(.*?)</script>", published, re.DOTALL)
        # Import data only, never markup or executable content from the network.
        payload = json.loads(value)
        encoded = json.dumps(payload, allow_nan=False).replace("<", r"\u003c")
        if tag in html or html.count("</head>") != 1:
            raise ValueError("Unexpected dashboard template")
        html = html.replace("</head>", tag + encoded + "</script>\n</head>")
        if name == "packaged-dashboard-manifests":
            for prefix, manifest in payload.items():
                if not re.fullmatch(r"(?:[a-z-]+-)?", prefix):
                    raise ValueError("Unexpected published dataset name")
                (site / (prefix + "manifest.json")).write_text(json.dumps(manifest), encoding="utf-8")
    template.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    stage(Path(sys.argv[1]))
