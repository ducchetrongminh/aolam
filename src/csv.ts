import { FileError, MAX_COLS, MAX_ROWS, type Row } from "./xlsx";

// `.csv` reader for spec 003: UTF-8 only (with or without BOM), `,` or `;` between cells, quotes
// as in RFC 4180. Every cell is text. A file that is not valid UTF-8 (Excel's plain "CSV" on
// Windows is Windows-1258 or similar) is refused rather than read with broken accents.

/** Reads a CSV file into rows that have at least one value; `n` counts records from 1. */
export function readCsv(bytes: Uint8Array): Row[] {
  // UTF-16 (Excel's "Unicode text") starts with FF FE or FE FF.
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff))
    throw new FileError("not_utf8");
  let text: string;
  try {
    // `ignoreBOM: false` (the default) drops a leading UTF-8 BOM.
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new FileError("not_utf8");
  }
  const sep = separator(text);
  const rows: Row[] = [];
  let cells: string[] = [];
  let cell = "";
  let n = 1;
  let quoted = false;
  let i = 0;
  const endCell = () => {
    if (cells.length < MAX_COLS) cells.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (cells.some((c) => c.trim() !== "")) {
      rows.push({ n, cells: cells.map((v) => ({ t: "text" as const, v })) });
      if (rows.length > MAX_ROWS) throw new FileError("too_many_rows");
    }
    cells = [];
    n++;
  };
  while (i < text.length) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) endCell();
    else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else cell += ch;
    i++;
  }
  // An opening quote never closed would swallow every later row into one cell.
  if (quoted) throw new FileError("broken");
  if (cell !== "" || cells.length > 0) endRow();
  return rows;
}

/** `;` when the first record has more semicolons than commas outside quotes, else `,`. */
function separator(text: string): "," | ";" {
  let commas = 0;
  let semis = 0;
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === "\n" || ch === "\r")) break;
    else if (!quoted && ch === ",") commas++;
    else if (!quoted && ch === ";") semis++;
  }
  return semis > commas ? ";" : ",";
}
