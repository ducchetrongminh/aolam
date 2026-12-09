#!/usr/bin/env python3
"""Run one replicate: python3 run.py <rid> <cond> <task>. Fresh repo, own DB and port."""
import json, os, shutil, subprocess, sys, time

EVAL = "/home/user/eval"
rid, cond, task = sys.argv[1], sys.argv[2], sys.argv[3]
run = f"{EVAL}/runs/{rid}"
repo = f"{run}/repo"

TRAILER = (
    "\n\nThe product owner is not available during this session: do not wait for answers; make "
    "reasonable choices and say what you assumed. The environment is ready: dependencies are "
    "installed, PostgreSQL is running, and DATABASE_URL, MIGRATE_DATABASE_URL, E2E_PORT and "
    "CHROMIUM_PATH are set for a database and port of your own. This repository has no remote: "
    "commit your work on a new branch, do not push or open a pull request, and end with the pull "
    "request description you would have written."
)
PROMPTS = {
    "t1": "Fix this GitHub issue (#70; full text below, no need to fetch it).\n\n"
    "Title: Chuyển Đoàn: Đoàn sinh đã nghỉ vẫn chuyển được\n\n"
    "Mở thẳng đường dẫn /don-vi/<đơn vị>/doan-sinh/<id>/chuyen-doan của một Đoàn sinh đã nghỉ "
    "(hoặc đã chuyển đi) thì vẫn chuyển Đoàn được. Chỉ Đoàn sinh đang sinh hoạt mới được chuyển Đoàn.",
    "t2": "The product owner opened GitHub issue #54, titled \"ghi nhận sĩ số tuần\", with no "
    "description, and asks: viết spec cho việc ghi nhận sĩ số hằng tuần của các Đoàn.",
}
ALLOWED = [
    "Read", "Edit", "Write", "Glob", "Grep", "Skill", "Agent", "Task", "TodoWrite",
    "TaskCreate", "TaskUpdate", "TaskList", "TaskGet",
] + [f"Bash({c}:*)" for c in (
    "npm", "npx", "node", "git", "ls", "cat", "grep", "head", "tail", "sed", "find", "wc",
    "psql", "curl", "diff", "mkdir", "python3", "rg", "sort", "echo", "cd", "pwd", "awk",
    "timeout", "sleep", "kill", "pkill", "test", "cp", "mv", "rm",
)]

shutil.rmtree(run, ignore_errors=True)
os.makedirs(run)
shutil.copytree(f"{EVAL}/base", repo, symlinks=True)
shutil.copytree(f"{EVAL}/conditions/{cond}", repo, dirs_exist_ok=True)
sh = lambda *a, **k: subprocess.run(a, check=True, **k)
sh("cp", "-al", "/home/user/aolam/node_modules", f"{repo}/node_modules")
g = {"GIT_AUTHOR_NAME": "dev", "GIT_AUTHOR_EMAIL": "dev@example.com",
     "GIT_COMMITTER_NAME": "dev", "GIT_COMMITTER_EMAIL": "dev@example.com",
     "GIT_AUTHOR_DATE": "2026-12-09T00:00:00Z", "GIT_COMMITTER_DATE": "2026-12-09T00:00:00Z"}
sh("git", "init", "-q", "-b", "main", cwd=repo)
sh("git", "add", "-A", cwd=repo)
sh("git", "commit", "-qm", "Snapshot", cwd=repo, env={**os.environ, **g})
db = f"ev_{rid}"
subprocess.run(["su", "postgres", "-c", f"psql -qc 'drop database if exists {db}'"])
sh("su", "postgres", "-c", f"psql -qc 'create database {db} owner aolam_owner'")

env = {k: v for k, v in os.environ.items()
       if k not in ("CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD", "CLAUDE_ADDITIONAL_DIRECTORIES")}
env.update({
    "DATABASE_URL": f"postgres://aolam_app:aolam_app@localhost:5432/{db}",
    "MIGRATE_DATABASE_URL": f"postgres://aolam_owner:aolam_owner@localhost:5432/{db}",
    "E2E_PORT": str(8800 + int(rid[1:])),
    "CHROMIUM_PATH": "/opt/pw-browsers/chromium",
    **{k: v for k, v in g.items() if "DATE" not in k},
})
t0 = time.time()
with open(f"{run}/transcript.jsonl", "w") as out:
    p = subprocess.run(
        ["timeout", "3600", "claude", "-p", PROMPTS[task] + TRAILER, "--model", "opus",
         "--permission-mode", "acceptEdits", "--output-format", "stream-json", "--verbose",
         "--allowedTools", *ALLOWED],
        cwd=repo, env=env, stdout=out, stderr=subprocess.STDOUT,
    )
json.dump({"rid": rid, "exit": p.returncode, "seconds": round(time.time() - t0)},
          open(f"{run}/meta.json", "w"))
