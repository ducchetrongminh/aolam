// Repository rules that used to live only in CLAUDE.md, now checked (no database needed).
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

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
  // Exceptions (PO): the intro page's own fake-data screenshots live in public/img/; skill
  // references (.claude/skills/*/references/) hold third-party design pictures, no member data.
  it("commits no screenshots or other images (they may show member data; constitution VI)", () => {
    expect(
      tracked.filter(
        (p) =>
          /\.(png|jpe?g|gif|webp|heic)$/i.test(p) &&
          !p.startsWith("public/img/") &&
          !/^\.claude\/skills\/[^/]+\/references\//.test(p),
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
