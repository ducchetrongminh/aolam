import { describe, expect, it } from "vitest";
import { MAX_ID, parseId } from "../src/ids";

// ADR 0015: ids are positive 32-bit integers; anything else from a URL, form or cookie is no id.
describe("parseId", () => {
  it("reads positive integers up to the 32-bit limit", () => {
    expect(parseId("1")).toBe(1);
    expect(parseId("648")).toBe(648);
    expect(parseId(String(MAX_ID))).toBe(MAX_ID);
  });

  it("refuses everything else", () => {
    for (const bad of [
      undefined,
      null,
      5,
      "",
      "0",
      "-1",
      "+1",
      "01",
      "1.0",
      "1e3",
      " 1",
      "1 ",
      "0x10",
      String(MAX_ID + 1),
      "99999999999",
      "11111111-1111-4111-8111-111111111111",
      "1; drop table unit",
    ])
      expect(parseId(bad), String(bad)).toBeUndefined();
  });
});
