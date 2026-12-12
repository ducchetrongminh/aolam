import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type ChartSeries, LineChart, monthLabels, niceTicks } from "../src/line-chart";
import { windowWeeks } from "../src/unit-home-rules";

// Spec 015 chart rules (ADR 0028, Atlassian data-visualization.md): solid lines, two marker
// shapes, numbers beside the marks, gaps skipped, 13 slots, colours readable on white.

const weeks = windowWeeks("2026-12-10");
const html = (series: ChartSeries[], label = "Sĩ số 98, hiện diện 74") =>
  String(LineChart({ weeks, series, ariaLabel: label }));
const full = (n: number, base: number) => Array.from({ length: n }, (_, i) => base + i);
const enr: ChartSeries = {
  name: "Sĩ số",
  text: "text-brand-700",
  bg: "bg-brand-700",
  marker: "circle",
  values: [...full(12, 90), 98],
};
const pre: ChartSeries = {
  name: "Hiện diện",
  text: "text-chart-2",
  bg: "bg-chart-2",
  marker: "diamond",
  values: [66, 71, null, 70, 73, null, 75, 72, 77, 70, 74, 79, 74],
};

describe("niceTicks", () => {
  it("covers the data with at most four round values", () => {
    expect(niceTicks([62, 98])).toEqual([60, 80, 100]);
    for (const [a, b] of [
      [0, 0],
      [5, 5],
      [0, 1],
      [10, 12],
      [0, 330],
      [86, 98],
    ] as const) {
      const t = niceTicks([a, b]);
      expect(t.length).toBeGreaterThanOrEqual(2);
      expect(t.length).toBeLessThanOrEqual(4);
      expect(t[0]).toBeLessThanOrEqual(a);
      expect(t.at(-1)).toBeGreaterThanOrEqual(b);
    }
  });
  it("has a default scale with no data", () => {
    expect(niceTicks([])).toEqual([0, 50, 100]);
  });
});

describe("monthLabels", () => {
  it("labels the first week of each month", () => {
    const l = monthLabels(weeks); // 2026-09-14 … 2026-12-07
    expect(l.map((x) => x.label)).toEqual(["Th9", "Th10", "Th11", "Th12"]);
  });
});

describe("LineChart", () => {
  const out = html([enr, pre]);

  it("has 13 week rows in the table for the data", () => {
    expect((out.match(/<th scope="row">/g) ?? []).length).toBe(13);
  });

  it("is described to assistive tech by an aria-label naming the latest numbers", () => {
    expect(out).toContain('role="img"');
    expect(out).toContain('aria-label="Sĩ số 98, hiện diện 74"');
  });

  it("draws solid lines only (no dashes), the gaps skipped: 13 and 11 points", () => {
    expect(out).not.toContain("stroke-dasharray");
    const lines = [...out.matchAll(/<polyline points="([^"]+)"/g)].map(
      (m) => (m[1] ?? "").split(" ").length,
    );
    expect(lines).toEqual([13, 11]);
  });

  it("end markers differ in shape (circle, diamond) and the numbers sit beside them", () => {
    expect(out).toContain("rounded-full");
    expect(out).toContain("rotate-45");
    expect(out).toMatch(/text-brand-700[^>]*>98</);
    expect(out).toMatch(/text-chart-2[^>]*>74</);
  });

  it("legend names both lines; hidden table says Chưa ghi for a gap", () => {
    expect(out).toContain("Sĩ số");
    expect(out).toContain("Hiện diện");
    expect(out).toContain("Chưa ghi");
  });

  it("text labels are plain HTML (16 px), not SVG text", () => {
    expect(out).not.toContain("<text");
    expect(out).toContain("text-base");
  });

  it("all weeks empty: no marker, no line points, no crash", () => {
    const empty = html([{ ...enr, values: Array(13).fill(null) }]);
    expect(empty).toContain('points=""');
    expect(empty).not.toContain("-translate-x-1/2"); // no end marker
  });
});

// WCAG contrast of the series colours on white (marks 3:1; the number beside a mark is text 4.5:1).
const css = readFileSync("src/styles.css", "utf8");
const hex = (name: string) =>
  css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1] ?? "";
const lum = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrastOnWhite = (h: string) => 1.05 / (lum(h) + 0.05);

describe("series colours", () => {
  it.each(["brand-700", "chart-2"])("%s is at least 4.5:1 on white", (name) => {
    expect(hex(name), `${name} in styles.css`).not.toBe("");
    expect(contrastOnWhite(hex(name))).toBeGreaterThanOrEqual(4.5);
  });
  it("the two colours differ", () => {
    expect(hex("brand-700")).not.toBe(hex("chart-2"));
  });
});
