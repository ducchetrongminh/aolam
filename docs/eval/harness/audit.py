#!/usr/bin/env python3
"""Leak and usage audit of every transcript: python3 audit.py > results/audit.json"""
import json, re, sys

EVAL = "/home/user/eval"
M = json.load(open(f"{EVAL}/mapping.json"))["map"]
TEXT = ["CLAUDE.md", ".claude/skills/build/SKILL.md", ".claude/skills/spec/SKILL.md",
        ".claude/skills/plan-spec/SKILL.md", ".claude/skills/uiux/SKILL.md",
        ".claude/agents/spec-reviewer.md", "docs/constitution.md", "docs/templates/spec.md",
        "docs/domain/glossary.md", "docs/domain/actors.md", "docs/domain/noi-quy-gdpt.md",
        "README.md", ".github/pull_request_template.md"]
out = {}
for rid, m in sorted(M.items()):
    repo = f"{EVAL}/runs/{rid}/repo"
    try:
        lines = open(f"{EVAL}/runs/{rid}/transcript.jsonl").read().splitlines()
    except FileNotFoundError:
        continue
    reads, skills, agents, outside, bash, init, result = set(), [], [], [], [], {}, {}
    for l in lines:
        try:
            d = json.loads(l)
        except ValueError:
            continue
        if d.get("type") == "system" and d.get("subtype") == "init" and not init:
            init = {"skills": d.get("skills"), "agents": d.get("agents"),
                    "plugins": [p["name"] for p in d.get("plugins", [])],
                    "additional_directories": d.get("additional_directories")}
        if d.get("type") == "result":
            result = {k: d.get(k) for k in ("num_turns", "total_cost_usd", "duration_ms", "is_error")}
        msg = d.get("message")
        for c in (msg.get("content") if isinstance(msg, dict) else None) or []:
            if not isinstance(c, dict) or c.get("type") != "tool_use":
                continue
            name, inp = c.get("name"), c.get("input") or {}
            blob = json.dumps(inp, ensure_ascii=False)
            for p in re.findall(r"/home/user/[^\s\"'`]*", blob):
                if not p.startswith(repo):
                    outside.append(p)
            if name == "Read":
                reads.add(inp.get("file_path", "").replace(repo + "/", ""))
            elif name == "Skill":
                skills.append(inp.get("skill"))
            elif name in ("Agent", "Task"):
                agents.append(inp.get("subagent_type"))
            elif name == "Bash":
                cmd = inp.get("command", "")
                bash.append(cmd[:160])
                for t in TEXT:
                    if re.search(r"\b(cat|head|tail|sed|less|grep)\b[^|;]*" + re.escape(t), cmd):
                        reads.add(t)
    out[rid] = {**m, "init": init, "result": result, "skills_invoked": skills,
                "agents_invoked": agents, "outside_paths": sorted(set(outside)),
                "text_files_opened": sorted(r for r in reads if r in TEXT),
                "files_read": len(reads), "bash_calls": len(bash)}
json.dump(out, sys.stdout, indent=1, ensure_ascii=False)
