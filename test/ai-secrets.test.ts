import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { errorLogLine } from "../src/app";
import { cleanDebug } from "../src/feedback-debug";

// Plan 016 "Also": tokens and ai_* rows never reach the unit export (spec 006), the feedback debug
// payload (spec 008) or the log.
const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const TOKEN = "ab".repeat(32);

describe("token hashes stay out of exports, feedback and logs", () => {
  it("the export and feedback code never read an ai_* table", () => {
    for (const f of ["export.tsx", "feedback.tsx", "feedback-debug.ts", "feedback-collector.ts"])
      expect(src(f), f).not.toMatch(
        /aiConnection|aiClient|aiAuthCode|aiPreview|aiAudit|aiTouch|ai_(connection|client|auth_code|preview|audit|touch)|access_hash|refresh_hash/,
      );
  });
  it("a debug payload with a token is cut to the known keys", () => {
    const out = cleanDebug(
      JSON.stringify({ trang: "/mcp", authorization: `Bearer ${TOKEN}`, access_hash: TOKEN }),
    );
    expect(JSON.stringify(out)).not.toContain(TOKEN);
  });
  it("the error log line holds no message, so no token", () => {
    expect(errorLogLine(new Error(`bad Bearer ${TOKEN}`))).not.toContain(TOKEN);
  });
});
