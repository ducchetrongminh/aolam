import { readCsv } from "./csv";
import { FileError, MAX_FILE_BYTES, type Row, readXlsx } from "./xlsx";

// Layer 1 of spec 003's import (plan 003): an uploaded file → rows of typed cells. The file is
// read in memory and never stored. The format comes from the name's extension, checked against
// the first bytes.

export { FileError, type Row };

/** Rows with a value of the file's first sheet, or a `FileError` with a code. */
export async function readTable(name: string, bytes: Uint8Array): Promise<Row[]> {
  if (bytes.length > MAX_FILE_BYTES) throw new FileError("too_big");
  const ext = /\.([a-z0-9]+)$/i.exec(name.trim())?.[1]?.toLowerCase();
  const ole = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (ext === "xls") throw new FileError("xls");
  if (ext === "xlsx") {
    // A password-protected .xlsx is an OLE container, not a ZIP: refused as broken.
    if (!zip || ole) throw new FileError("broken");
    return readXlsx(bytes);
  }
  if (ext === "csv") return readCsv(bytes);
  throw new FileError("unsupported");
}

/** What each `FileError` code tells the person (spec 003, AC F4, F5). */
export const FILE_ERROR_TEXT: Record<FileError["code"], string> = {
  unsupported: "Chỉ nhận file .xlsx (Excel, Google Sheets) hoặc .csv.",
  xls: "File .xls (Excel đời cũ) chưa đọc được. Hãy mở file bằng Excel, chọn Tệp → Lưu thành, chọn dạng Excel Workbook (.xlsx), rồi tải file mới lên.",
  broken:
    "Không đọc được file này. File có thể bị hỏng hoặc có mật khẩu. Hãy mở lại bằng Excel hoặc Google Sheets, lưu lại dạng .xlsx rồi thử lại.",
  too_big: "File lớn hơn 5 MB. Hãy chỉ giữ trang tính danh sách Đoàn sinh rồi thử lại.",
  too_many_rows:
    "File có hơn 1.000 dòng dữ liệu. Hãy chia thành nhiều file, mỗi file tối đa 1.000 Đoàn sinh.",
  not_utf8:
    "File .csv này không phải dạng UTF-8 nên chữ có dấu sẽ bị hỏng. Trong Excel, chọn Tệp → Lưu thành, chọn dạng “CSV UTF-8 (phân cách bằng dấu phẩy)”, rồi tải file mới lên.",
};
