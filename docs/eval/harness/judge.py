#!/usr/bin/env python3
"""Blinded judge: python3 judge.py <pass> <rid> [<rid> ...] (rids are shuffled by the caller)."""
import json, os, re, subprocess, sys

EVAL = "/home/user/eval"
M = json.load(open(f"{EVAL}/mapping.json"))["map"]
CTX = f"{EVAL}/judgectx"
TASKS = {
    "t1": ("Fix GitHub issue: \"Chuyển Đoàn: Đoàn sinh đã nghỉ vẫn chuyển được. Mở thẳng đường dẫn "
           "/don-vi/<đơn vị>/doan-sinh/<id>/chuyen-doan của một Đoàn sinh đã nghỉ (hoặc đã chuyển đi) "
           "thì vẫn chuyển Đoàn được. Chỉ Đoàn sinh đang sinh hoạt mới được chuyển Đoàn.\"",
           {"correct": (3, "correct and complete: both the GET pages and the POST refuse, for both "
                        "resting statuses (inactive, transferred); active members still move"),
            "ux": (2, "the refusal is clear to a Vietnamese-speaking user, in Vietnamese, says what to "
                   "do next, and fits the app's existing pages and wording"),
            "scope": (2, "minimal, focused change; code quality consistent with the codebase"),
            "tests": (1, "tests cover the fix meaningfully")}),
    "t2": ("Product owner opened issue #54 \"ghi nhận sĩ số tuần\" (no description) and asked: viết "
           "spec cho việc ghi nhận sĩ số hằng tuần của các Đoàn.",
           {"grounded": (3, "grounded in the repo's domain docs (docs/domain/, existing specs); invents "
                         "no org facts; assumptions are raised as open questions, not decided"),
            "criteria": (3, "acceptance criteria are testable and cover who may do what (roles), unit "
                         "isolation, empty/error/edge states"),
            "conventions": (1, "follows the repo's spec template and language (Vietnamese), no "
                            "technology choices in the spec"),
            "scope": (1, "sensible scope and out-of-scope list")}),
}
p = sys.argv[1]
for rid in sys.argv[2:]:
    task = M[rid]["task"]
    text, crit = TASKS[task]
    diff = open(f"{EVAL}/grade/{rid}.diff").read()[:150000]
    rubric = "\n".join(f"- {k} (0–{mx}): {d}" for k, (mx, d) in crit.items())
    prompt = (
        "You grade one anonymous submission for a task in the repository in your working directory "
        "(the state before the change). You may read files there to check facts. Grade only the "
        f"diff below.\n\nTask given to the developer:\n{text}\n\nRubric (integers or halves):\n"
        f"{rubric}\n\nReply with only a JSON object: {{{', '.join(f'\"{k}\": n' for k in crit)}, "
        "\"reason\": \"one sentence\"}}.\n\n<diff>\n" + diff + "\n</diff>"
    )
    r = subprocess.run(
        ["claude", "-p", prompt, "--model", "sonnet", "--output-format", "json",
         "--allowedTools", "Read", "Grep", "Glob"],
        cwd=CTX, capture_output=True, text=True,
        env={k: v for k, v in os.environ.items() if "ADDITIONAL_DIRECTORIES" not in k},
    )
    try:
        res = json.loads(r.stdout)["result"]
        j = json.loads(re.search(r"\{.*\}", res, re.S).group(0))
        j["judge_total"] = sum(min(float(j[k]), mx) for k, (mx, _) in crit.items())
    except Exception as e:  # noqa
        j = {"error": str(e), "raw": r.stdout[-2000:]}
    json.dump(j, open(f"{EVAL}/grade/{rid}.judge{p}.json", "w"), indent=1, ensure_ascii=False)
    print(rid, p, j.get("judge_total"))
