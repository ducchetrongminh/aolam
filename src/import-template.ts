import { IMPORT_COLUMNS } from "./import-rows";
import { textRow, writeWorkbook } from "./xlsx-write";

// The import template (spec 003, "File mẫu"): sheet "Đoàn sinh" with the column names in row 1,
// every column in Text format so `2012` stays `2012` and a phone keeps its leading 0 (AC Y3), and
// sheet "Hướng dẫn" with what each column takes and the unit's current Đoàn. Built per request by
// our own writer (ADRs 0013, 0016).

/** The template `.xlsx`, listing `troopNames` (the unit's Đoàn) on the instructions sheet. */
export function importTemplate(troopNames: string[]): Uint8Array {
  const headers = IMPORT_COLUMNS.map((c) => c.header);
  const guide: string[][] = [
    ["Cột", "Bắt buộc", "Cách ghi"],
    ...IMPORT_COLUMNS.map((c) => [c.header, c.required ? "Có" : "Không", c.help]),
    [],
    ["Mỗi dòng ở trang “Đoàn sinh” là một Đoàn sinh; tối đa 100 dòng mỗi file."],
    ["Có thể thêm cột khác (vd. địa chỉ): ứng dụng bỏ qua, không lưu."],
    ["Người đã có trong ứng dụng (cùng họ tên và ngày sinh) sẽ được bỏ qua."],
    [
      "Dùng Google Sheets: mở file này bằng Google Sheets, điền, rồi chọn Tệp → Tải xuống → .xlsx hoặc .csv.",
    ],
    ...(troopNames.length ? [[], ["Các Đoàn của đơn vị:"], ...troopNames.map((n) => [n])] : []),
  ];
  return writeWorkbook([
    {
      name: "Đoàn sinh",
      rows: [textRow(headers)],
      widths: headers.map((h) => Math.max(12, Math.min(30, h.length + 4))),
      text: true,
    },
    { name: "Hướng dẫn", rows: guide.map(textRow), widths: [30, 10, 70], freeze: false },
  ]);
}
