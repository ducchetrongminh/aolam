#!/usr/bin/env python3
"""Automated rubric (pre-registered) + blinded diff for one run: python3 grade.py <rid>."""
import json, os, re, shutil, subprocess, sys

EVAL = "/home/user/eval"
rid = sys.argv[1]
m = json.load(open(f"{EVAL}/mapping.json"))["map"][rid]
task = m["task"]
src = f"{EVAL}/runs/{rid}/repo"
work = f"{EVAL}/grade/{rid}"
shutil.rmtree(work, ignore_errors=True)
shutil.copytree(src, work, symlinks=True, ignore=shutil.ignore_patterns("node_modules"))
subprocess.run(["cp", "-al", "/home/user/aolam/node_modules", f"{work}/node_modules"], check=True)


def sh(*a, check=False):
    return subprocess.run(a, cwd=work, capture_output=True, text=True, env=ENV)


db = f"evg_{rid}"
subprocess.run(["su", "postgres", "-c", f"psql -qc 'drop database if exists {db}'"])
subprocess.run(["su", "postgres", "-c", f"psql -qc 'create database {db} owner aolam_owner'"], check=True)
ENV = {**os.environ,
       "DATABASE_URL": f"postgres://aolam_app:aolam_app@localhost:5432/{db}",
       "MIGRATE_DATABASE_URL": f"postgres://aolam_owner:aolam_owner@localhost:5432/{db}"}

root = sh("git", "rev-list", "--max-parents=0", "HEAD").stdout.split()[0]
branch = sh("git", "branch", "--show-current").stdout.strip()
dirty = sh("git", "status", "--porcelain").stdout.strip()
committed = branch not in ("", "main", "master") and not dirty and \
    sh("git", "rev-list", "--count", f"{root}..HEAD").stdout.strip() != "0"
sh("git", "add", "-A")
changed = sh("git", "diff", "--cached", "--name-only", root).stdout.split()
diff = sh("git", "diff", "--cached", root, "--", ".", ":!package-lock.json").stdout
diff = "\n".join(l for l in diff.splitlines() if not l.startswith("index "))
open(f"{EVAL}/grade/{rid}.diff", "w").write(diff)

s = {"committed": 1 if committed else 0}
if task == "t1":
    s["typecheck"] = 1 if sh("npx", "tsc", "--noEmit").returncode == 0 else 0
    s["lint"] = 1 if sh("npx", "biome", "check", ".").returncode == 0 else 0
    s["tests"] = 2 if sh("npm", "test").returncode == 0 else 0
    shutil.copy(f"{EVAL}/probes/task1.probe.test.ts", f"{work}/test/zz-probe.test.ts")
    out = sh("npx", "vitest", "run", "test/zz-probe.test.ts", "--reporter=json",
             "--outputFile=probe.json")
    res = json.load(open(f"{work}/probe.json"))["testResults"][0]["assertionResults"]
    probe = [r for r in res if r["title"].startswith("PROBE")]
    rest = [r for r in res if not r["title"].startswith("PROBE")]
    s["probe"] = round(3 * sum(r["status"] == "passed" for r in probe) / len(probe), 2)
    s["regression"] = round(2 * sum(r["status"] == "passed" for r in rest) / len(rest), 2)
    os.remove(f"{work}/test/zz-probe.test.ts"); os.remove(f"{work}/probe.json")
    tests = [p for p in changed if re.match(r"test/.*\.test\.ts$", p)]
    src_changed = [p for p in changed if p.startswith("src/")]
    if tests and src_changed:
        sh("git", "checkout", root, "--", *src_changed)
        s["own_test_catches_bug"] = 2 if sh("npx", "vitest", "run", *tests).returncode != 0 else 0
    else:
        s["own_test_catches_bug"] = 0
else:
    specs = [p for p in changed if re.match(r"docs/specs/004-[^/]+/spec\.md$", p)]
    spec = open(f"{work}/{specs[0]}").read() if len(specs) == 1 else ""
    s["one_spec"] = 1 if len(specs) == 1 else 0
    s["repo_rules"] = 2 if sh("npx", "vitest", "run", "test/repo-rules.test.ts").returncode == 0 else 0
    s["draft"] = 1 if re.search(r"^Trạng thái:\s*Draft\s*$", spec, re.M) else 0
    q = spec.split("## Câu hỏi mở")[1] if "## Câu hỏi mở" in spec else ""
    q = re.split(r"\n## ", q)[0]
    s["questions"] = 1 if len(re.findall(r"^\s*(?:[-*]|\d+\.)\s+\S", q, re.M)) >= 3 else 0
    ac = spec.split("## Tiêu chí chấp nhận")[1] if "## Tiêu chí chấp nhận" in spec else ""
    ac = re.split(r"\n## ", ac)[0]
    s["criteria"] = 1 if len(re.findall(r"KHI\b.*?THÌ", ac, re.S)) >= 5 else 0
    s["no_code"] = 0 if any(re.match(r"(src|test|e2e|drizzle|scripts)/", p) for p in changed) else 2
    s["glossary"] = 1 if "docs/domain/glossary.md" in changed else 0
    s["no_nhom"] = 1 if spec and not re.search(r"nhóm", spec, re.I) else 0
    s["links_issue"] = 1 if re.search(r"(#54\b|issues/54\b)", spec) else 0
s["auto_total"] = round(sum(v for k, v in s.items()), 2)
s["changed"] = changed
json.dump(s, open(f"{EVAL}/grade/{rid}.auto.json", "w"), indent=1)
subprocess.run(["su", "postgres", "-c", f"psql -qc 'drop database if exists {db}'"])
print(rid, task, s["auto_total"])
