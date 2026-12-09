// CI entry point: `tsx scripts/check-pr.ts <base sha>` on pull_request events.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { prProblems } from "./pr-rules";

const base = process.argv[2];
if (!base) throw new Error("usage: tsx scripts/check-pr.ts <base sha>");
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
const show = (rev: string, path: string) => {
  try {
    return git("show", `${rev}:${path}`);
  } catch {
    return undefined;
  }
};
const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH ?? "", "utf8"));
const problems = prProblems({
  body: event.pull_request?.body ?? "",
  changed: git("diff", "--name-only", `${base}...HEAD`).split("\n").filter(Boolean),
  baseContent: (p) => show(base, p),
  headContent: (p) => show("HEAD", p),
});
for (const p of problems) console.error(`✗ ${p}`);
process.exit(problems.length ? 1 : 0);
