"""Secrets only reach jobs that run in a GitHub environment.

Environments are where deploy secrets live and where a run can wait for an
approval; jobs triggered by pull requests never run in one. Allowed
everywhere: GITHUB_TOKEN. Never allowed: `secrets: inherit`.
"""

import json
import pathlib
import re
import sys

import yaml

problems = []
for path in sorted(pathlib.Path(".github/workflows").glob("*.y*ml")):
    text = path.read_text()
    if re.search(r"secrets:\s*inherit", text):
        problems.append(f"{path.name}: \"secrets: inherit\" passes every secret along; list the ones the job needs.")
    workflow = yaml.safe_load(text) or {}
    for job_id, job in (workflow.get("jobs") or {}).items():
        used = set(re.findall(r"secrets\.([A-Za-z0-9_]+)", json.dumps(job))) - {"GITHUB_TOKEN"}
        if used and not job.get("environment"):
            problems.append(f"{path.name} → {job_id}: uses {', '.join(sorted(used))} without an environment.")

for problem in problems:
    print(f"::error::{problem}")
if problems:
    sys.exit(1)
print("Secrets are only used by jobs in an environment.")
