// Repository rules a pull request must meet, checked in CI (scripts/check-pr.ts) so that agents
// and people learn them from a failing check instead of from prose (constitution II, III, VII).

export interface PrInput {
  /** Pull request description. */
  body: string;
  /** Paths changed against the base branch. */
  changed: string[];
  /** File content on the base branch, or undefined if the file is new. */
  baseContent: (path: string) => string | undefined;
  /** File content at the head of the branch, or undefined if it was deleted. */
  headContent: (path: string) => string | undefined;
}

const SPEC_LINK = /docs\/specs\/(\d{3})-[\w-]+/g;
const ISSUE_LINK = /(?:#|\/issues\/)(\d+)/;
const NO_TEST = /^No test:\s*\S/m;
const NO_TERMS = /^No new terms:\s*\S/m;

export const specStatus = (spec: string) => /^Trạng thái:\s*(\w+)/m.exec(spec)?.[1];

export function prProblems(pr: PrInput): string[] {
  const problems: string[] = [];
  const code = pr.changed.filter((p) => p.startsWith("src/"));

  // II: every PR traces to a spec or an issue; feature code only against an approved spec.
  const specs = [...pr.body.matchAll(SPEC_LINK)].map((m) => m[0]);
  if (specs.length === 0 && !ISSUE_LINK.test(pr.body))
    problems.push("PR description links no spec (docs/specs/NNN-name) and no issue (#N)");
  if (code.length > 0)
    for (const dir of new Set(specs)) {
      const text = pr.headContent(`${dir}/spec.md`);
      const status = text && specStatus(text);
      if (status !== "Approved" && status !== "Implemented")
        problems.push(`${dir}/spec.md is "${status ?? "missing"}"; code needs an Approved spec`);
    }

  // VII: behavior changes ship with tests.
  const tests = pr.changed.some((p) => /^(test|e2e)\//.test(p));
  if (code.length > 0 && !tests && !NO_TEST.test(pr.body))
    problems.push(
      'src/ changed but no test/ or e2e/ file did; add a test, or a line "No test: <why>" to the PR description',
    );

  // A new spec brings its new domain terms into the glossary (seen missing in the 2026-12-09
  // ablation, docs/eval/).
  const newSpec = pr.changed.some(
    (p) => /^docs\/specs\/\d{3}-[^/]+\/spec\.md$/.test(p) && !pr.baseContent(p),
  );
  if (newSpec && !pr.changed.includes("docs/domain/glossary.md") && !NO_TERMS.test(pr.body))
    problems.push(
      'a new spec but docs/domain/glossary.md did not change; add its terms, or a line "No new terms: <why>" to the PR description',
    );

  // III: accepted ADRs are never rewritten; only a section added at the end is allowed.
  for (const p of pr.changed.filter((c) => /^docs\/decisions\/\d{4}-.*\.md$/.test(c))) {
    const before = pr.baseContent(p);
    if (!before || !/^- Status: Accepted/m.test(before)) continue;
    const after = pr.headContent(p);
    if (after === undefined) problems.push(`${p}: an accepted ADR was deleted`);
    else if (!after.startsWith(before.trimEnd()))
      problems.push(
        `${p}: an accepted ADR was edited; supersede it or add a dated Amendment at the end`,
      );
  }
  return problems;
}
