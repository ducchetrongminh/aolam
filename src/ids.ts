// Ids are positive `integer` identities (ADR 0015). Every id from a URL, form or cookie goes
// through `parseId`: anything else (letters, a sign, a leading 0, past the 32-bit limit) is no id.
export const MAX_ID = 2_147_483_647;
const ID = /^[1-9][0-9]{0,9}$/;

export function parseId(v: unknown): number | undefined {
  if (typeof v !== "string" || !ID.test(v)) return undefined;
  const n = Number(v);
  return n <= MAX_ID ? n : undefined;
}
