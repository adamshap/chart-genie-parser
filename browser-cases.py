"""Partition the full corpus without losing duplicate or changed cases."""
import json
import sys
from collections import Counter
from pathlib import Path

tests = Path("data-dashboard/automation/tests").resolve()
sys.path.insert(0, str(tests))
from chart_genie_test_plan import identity, load_cases

corpus = tests / "chart_genie_requests.json"
full, _ = load_cases(corpus)
quick, _ = load_cases(corpus, quick=True)
needed = Counter(map(identity, quick))
remaining = []
for case in full:
    key = identity(case)
    if needed[key]:
        needed[key] -= 1
    else:
        remaining.append(case)
if any(needed.values()) or len(full) != len(quick) + len(remaining):
    raise ValueError("Quick and remaining cases do not cover the exact full corpus")
print(f"{len(quick)} safety and changed + {len(remaining)} remaining = {len(full)} reviewed cases")
Path("cases.json").write_text(json.dumps({"quick": quick, "remaining": remaining}[sys.argv[1]]))
