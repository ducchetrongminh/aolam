// Which level a tool needs in its group (ADR 0033). Kept apart from mcp.ts so tool files can import it.
export const needsWrite = (t: { write: boolean; level?: "read" | "write" }) =>
  (t.level ?? (t.write ? "write" : "read")) === "write";
