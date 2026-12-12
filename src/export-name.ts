/** A unit name in plain ASCII: "GĐPT Chánh Pháp" → "GDPT-Chanh-Phap". */
function asciiSlug(unitName: string): string {
  return unitName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/Đ/g, "D")
    .replace(/đ/g, "d")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * `<unit name>-<dd-mm-yyyy>.xlsx` in plain ASCII. Chromium names a file "download" when
 * `filename*` holds non-ASCII letters (checked in e2e), and then does not fall back to
 * `filename`; an ASCII name works in every browser. `today` is `yyyy-mm-dd`.
 */
export function exportFileName(unitName: string, today: string): string {
  const date = today.split("-").reverse().join("-");
  return `${asciiSlug(unitName) || "du-lieu-don-vi"}-${date}.xlsx`;
}

/** The backup on Drive (spec 013): `Sao-luu-<unit>-<yyyy-mm-dd>.xlsx`. */
export function backupFileName(unitName: string, today: string): string {
  return `Sao-luu-${asciiSlug(unitName) || "du-lieu-don-vi"}-${today}.xlsx`;
}
