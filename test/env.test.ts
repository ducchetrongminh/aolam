import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/env";

const URL_A = "postgres://aolam_app:x@localhost:5432/aolam";
const URL_H = "postgres://aolam_app:x@hyperdrive.local:5432/aolam";

describe("parseEnv (T12)", () => {
  it("uses DATABASE_URL when set (local runs, tests)", () => {
    expect(parseEnv({ DATABASE_URL: URL_A }).DATABASE_URL).toBe(URL_A);
  });

  it("falls back to the Hyperdrive binding in production", () => {
    expect(parseEnv({ HYPERDRIVE: { connectionString: URL_H } }).DATABASE_URL).toBe(URL_H);
  });

  it("Hyperdrive wins over a stray DATABASE_URL, so production never bypasses it", () => {
    expect(
      parseEnv({ DATABASE_URL: URL_A, HYPERDRIVE: { connectionString: URL_H } }).DATABASE_URL,
    ).toBe(URL_H);
  });

  it("fails readably when neither is present", () => {
    expect(() => parseEnv({})).toThrow();
  });
});
