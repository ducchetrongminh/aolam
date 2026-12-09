// Repository rules that used to live only in CLAUDE.md, now checked (no database needed).
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { prProblems } from "../scripts/pr-rules";

const read = (p: string) => readFileSync(p, "utf8");
const tracked = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  encoding: "utf8",
})
  .split("\n")
  .filter((p) => p && existsSync(p));
const specDirs = readdirSync("docs/specs").filter((d) => /^\d{3}-/.test(d));
// "# English (Tiếng Việt)" (ADR 0004): an English name, then the Vietnamese one in brackets.
const BILINGUAL_TITLE = /^# [^()\n]*[A-Za-z][^()\n]* \(.+\)$/;
const SPEC_SECTIONS = [
  "## Tại sao",
  "## Cái gì",
  "## User stories",
  "## Tiêu chí chấp nhận",
  "## Ngoài phạm vi",
  "## Câu hỏi mở",
];

describe("repository rules", () => {
  // Exception (PO, spec 004): the intro page's own fake-data screenshots live in public/img/.
  it("commits no screenshots or other images (they may show member data; constitution VI)", () => {
    expect(
      tracked.filter(
        (p) => /\.(png|jpe?g|gif|webp|heic)$/i.test(p) && !p.startsWith("public/img/"),
      ),
    ).toEqual([]);
  });

  it('never calls Đội/Chúng/Đàn "nhóm" in the app (PO)', () => {
    const hits = tracked
      .filter((p) => p.startsWith("src/"))
      .filter((p) => /nhóm/i.test(read(p).normalize("NFC")));
    expect(hits, 'write "Đội/Chúng/Đàn", not "nhóm"').toEqual([]);
  });

  it.each(specDirs)("spec %s has the template's title, status and sections", (dir) => {
    const path = `docs/specs/${dir}/spec.md`;
    if (!existsSync(path)) return; // a plan-only folder is not a spec yet
    const spec = read(path);
    const [title] = spec.split("\n");
    expect(title, "first line: # Spec NNN: English name (Tên tiếng Việt)").toMatch(
      new RegExp(`^# Spec ${dir.slice(0, 3)}: [^()]+ \\(.+\\)$`),
    );
    expect(spec).toMatch(/^Trạng thái: (Draft|Approved|Implemented)$/m);
    for (const s of SPEC_SECTIONS) expect(spec, `missing section "${s}"`).toContain(`\n${s}`);
  });

  it.each(specDirs)("spec %s is Implemented only when every task is ticked", (dir) => {
    const spec = `docs/specs/${dir}/spec.md`;
    const tasks = `docs/specs/${dir}/tasks.md`;
    if (!existsSync(spec) || !/^Trạng thái: Implemented/m.test(read(spec))) return;
    expect(existsSync(tasks) ? read(tasks) : "").not.toMatch(/^\s*- \[ \]/m);
  });

  it("titles every org operation doc '# English (Tiếng Việt)' (ADR 0004)", () => {
    const docs = tracked.filter((p) => /^docs\/domain\/.*\.md$/.test(p));
    expect(docs.length).toBeGreaterThan(0);
    for (const p of docs) expect(read(p).split("\n")[0], p).toMatch(BILINGUAL_TITLE);
  });

  it("numbers ADRs NNNN-title.md, uniquely, each with a Status line", () => {
    const adrs = tracked.filter((p) => p.startsWith("docs/decisions/"));
    const numbers = adrs.map((p) => p.match(/^docs\/decisions\/(\d{4})-[a-z0-9-]+\.md$/)?.[1]);
    expect(numbers, "file name docs/decisions/NNNN-kebab-title.md").not.toContain(undefined);
    expect(new Set(numbers).size).toBe(numbers.length);
    for (const p of adrs)
      expect(read(p), p).toMatch(/^- Status: (Proposed|Accepted|Rejected|Superseded)/m);
  });
});

describe("pull request rules (scripts/pr-rules.ts, run by CI)", () => {
  const approved = "# Spec 001: X (Y)\n\nTrạng thái: Approved\n";
  const draft = "# Spec 004: X (Y)\n\nTrạng thái: Draft\n";
  const adr = "# 0001. T\n\n- Status: Accepted\n\n## Decision\nA.\n";
  const files: Record<string, string> = {
    "docs/specs/001-a/spec.md": approved,
    "docs/specs/004-b/spec.md": draft,
  };
  const pr = (body: string, changed: string[], head: Record<string, string> = {}) =>
    prProblems({
      body,
      changed,
      baseContent: (p) => (p.startsWith("docs/decisions/") ? adr : files[p]),
      headContent: (p) => (p in head ? head[p] : files[p]),
    });

  it("accepts code with tests that traces to an approved spec, or to an issue", () => {
    expect(pr("Spec: docs/specs/001-a/spec.md", ["src/a.ts", "test/a.test.ts"])).toEqual([]);
    expect(pr("Closes #12", ["src/a.ts", "test/a.test.ts"])).toEqual([]);
  });

  it("refuses a PR that traces to nothing, or code against a draft spec", () => {
    expect(pr("tidy", ["README.md"])).toHaveLength(1);
    expect(pr("docs/specs/004-b/spec.md", ["src/a.ts", "test/a.test.ts"])[0]).toMatch(/Draft/);
    expect(pr("docs/specs/004-b/spec.md", ["docs/specs/004-b/spec.md"])).toEqual([]);
  });

  it("refuses code without a test unless the PR says why", () => {
    expect(pr("#3", ["src/a.ts"])[0]).toMatch(/no test/);
    expect(pr("#3\nNo test: comment only", ["src/a.ts"])).toEqual([]);
  });

  it("wants glossary terms with a new spec, unless the PR says there are none", () => {
    const spec = "docs/specs/005-c/spec.md";
    expect(pr("#5", [spec], { [spec]: draft })[0]).toMatch(/glossary/);
    expect(pr("#5", [spec, "docs/domain/glossary.md"], { [spec]: draft })).toEqual([]);
    expect(pr("#5\nNo new terms: reuses spec 001", [spec], { [spec]: draft })).toEqual([]);
    expect(pr("docs/specs/004-b/spec.md", ["docs/specs/004-b/spec.md"])).toEqual([]);
  });

  it("allows only additions at the end of an accepted ADR", () => {
    const p = "docs/decisions/0001-t.md";
    expect(pr("#1", [p], { [p]: `${adr}\n## Amendment (2026-12-09)\nB.\n` })).toEqual([]);
    expect(pr("#1", [p], { [p]: adr.replace("A.", "C.") })[0]).toMatch(/edited/);
  });
});
