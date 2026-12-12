import { dayMonth } from "./unit-home-rules";

// Line chart of the unit home (spec 015, ADR 0028): server-rendered, no script, no library.
// SVG draws only the lines (stretched to the card, stroke width kept); every label, tick and marker
// is HTML so text stays 16 px at any width. Values `null` are weeks with no record: the line goes
// through them (spec 015), and the hidden table says "Chưa ghi".

export type ChartSeries = {
  name: string;
  /** Tailwind classes: `text-*` for the line, `bg-*` for the marker. */
  text: string;
  bg: string;
  marker: "circle" | "diamond";
  values: (number | null)[];
};

/** Round tick values (at most 4) that cover the data, e.g. 62..98 → 60, 80, 100. */
export function niceTicks(values: number[]): number[] {
  if (values.length === 0) return [0, 50, 100];
  const min = Math.min(...values);
  const max = Math.max(...values);
  for (const step of [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000]) {
    const lo = Math.floor(min / step) * step;
    let hi = Math.ceil(max / step) * step;
    if (hi === lo) hi = lo + step;
    if ((hi - lo) / step <= 3) {
      const ticks: number[] = [];
      for (let v = lo; v <= hi; v += step) ticks.push(v);
      return ticks;
    }
  }
  return [0, Math.ceil(max)];
}

/** Index and label of the weeks that start a new month ("Th12"). */
export function monthLabels(weeks: string[]): { i: number; label: string }[] {
  const out: { i: number; label: string }[] = [];
  let prev = "";
  weeks.forEach((w, i) => {
    const m = w.slice(5, 7);
    if (m !== prev) out.push({ i, label: `Th${Number(m)}` });
    prev = m;
  });
  // A label squeezed against the next one (first week alone in its month) is dropped.
  return out.filter((l, k) => !(k === 0 && out[1] && out[1].i - l.i < 3));
}

const pct = (n: number) => `${Math.round(n * 100) / 100}%`;

export const LineChart = (p: { weeks: string[]; series: ChartSeries[]; ariaLabel: string }) => {
  const n = p.weeks.length;
  const ticks = niceTicks(
    p.series.flatMap((s) => s.values.flatMap((v) => (v === null ? [] : [v]))),
  );
  const lo = ticks[0] as number;
  const hi = ticks.at(-1) as number;
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100;
  const months = monthLabels(p.weeks);
  return (
    <figure class="relative mt-2 overflow-hidden">
      <ul class="flex flex-wrap gap-x-5 gap-y-1 text-base" aria-hidden="true">
        {p.series.map((s) => (
          <li class={`flex items-center gap-2 ${s.text}`}>
            <span class={`inline-block h-1 w-6 rounded-full ${s.bg}`} />
            <span class="text-stone-900">{s.name}</span>
          </li>
        ))}
      </ul>
      <div role="img" aria-label={p.ariaLabel} class="mt-2 flex gap-2">
        <div
          class="relative w-8 flex-none text-right text-base text-stone-600"
          aria-hidden="true"
          style="height:11rem"
        >
          {ticks.map((t) => (
            <span class="absolute right-0 -translate-y-1/2 leading-none" style={`top:${pct(y(t))}`}>
              {t}
            </span>
          ))}
        </div>
        <div class="min-w-0 flex-1" aria-hidden="true">
          <div class="relative mr-9" style="height:11rem">
            <svg
              class="absolute inset-0 h-full w-full overflow-visible"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              focusable="false"
              aria-hidden="true"
            >
              {ticks.map((t) => (
                <line
                  x1="0"
                  x2="100"
                  y1={y(t)}
                  y2={y(t)}
                  class="text-stone-200"
                  stroke="currentColor"
                  stroke-width="1"
                  vector-effect="non-scaling-stroke"
                />
              ))}
              {p.series.map((s) => {
                const pts = s.values.flatMap((v, i) => (v === null ? [] : [`${x(i)},${y(v)}`]));
                return (
                  <polyline
                    points={pts.join(" ")}
                    class={s.text}
                    fill="none"
                    stroke="currentColor"
                    stroke-width="3"
                    stroke-linejoin="round"
                    stroke-linecap="round"
                    vector-effect="non-scaling-stroke"
                  />
                );
              })}
            </svg>
            {p.series.map((s) => {
              const last = s.values.reduce<number>((k, v, i) => (v === null ? k : i), -1);
              const v = s.values[last];
              if (last < 0 || v === null || v === undefined) return null;
              return (
                <>
                  <span
                    class={`absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 ${s.bg} ${
                      s.marker === "circle" ? "rounded-full" : "rotate-45"
                    }`}
                    style={`left:${pct(x(last))};top:${pct(y(v))}`}
                  />
                  <span
                    class={`absolute -translate-y-1/2 pl-3 text-base font-bold leading-none ${s.text}`}
                    style={`left:${pct(x(last))};top:${pct(y(v))}`}
                  >
                    {v}
                  </span>
                </>
              );
            })}
          </div>
          <div class="relative mr-9 mt-1 h-6 text-base text-stone-600">
            {months.map((m) => (
              <span class="absolute whitespace-nowrap leading-6" style={`left:${pct(x(m.i))}`}>
                {m.label}
              </span>
            ))}
          </div>
        </div>
      </div>
      <table class="sr-only">
        <caption>{p.ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Tuần</th>
            {p.series.map((s) => (
              <th scope="col">{s.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {p.weeks.map((w, i) => (
            <tr>
              <th scope="row">{dayMonth(w)}</th>
              {p.series.map((s) => (
                <td>{s.values[i] ?? "Chưa ghi"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
};
