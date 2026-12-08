"""Builds the real-writer fixtures of spec 003 T1 (fake data only). Run from the repo root:
    python3 test/fixtures/make-fixtures.py
Needs openpyxl and LibreOffice (soffice). Outputs are committed; rerun only to change them.
Files saved by Microsoft Excel or downloaded from Google Sheets can be added by hand later."""
import datetime, os, shutil, subprocess, tempfile
from openpyxl import Workbook
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont

HERE = os.path.dirname(os.path.abspath(__file__))
HEADER = ["Họ và tên", "Pháp danh", "Ngày sinh", "Giới tính", "Đoàn", "Đội / Chúng / Đàn",
          "Ngày gia nhập", "Số điện thoại phụ huynh", "Địa chỉ"]

wb = Workbook()
ws = wb.active
ws.title = "Đoàn sinh"
ws.append(HEADER)
ws.append(["Nguyễn Văn An", "Minh Tâm", datetime.date(2012, 8, 15), "Nam", "Oanh Vũ Nam",
           "Đàn Hoa", 2019, 912345678, "12 Đường Giả"])
ws.append(["Trần Thị Hoà", None, "2011", "nữ", "Oanh Vũ Nữ", None, "15/08/2020", "0912 345 678", None])
ws.append([])  # an empty row in the middle
ws.append([CellRichText([TextBlock(InlineFont(b=True), "Lê "), "Minh Đức"]), None,
           datetime.date(2013, 1, 2), "NAM", "oanh vũ nam", None, datetime.date(1905, 7, 4),
           "+84912345678", None])
ws["C5"].number_format = "dd/mm/yyyy"  # custom date format
ws["G5"].number_format = "d/m/yyyy"
ws.append(["Phạm \"Bé\" Na; & <Lan>", None, datetime.date(2014, 2, 3), "Nữ", "Oanh Vũ Nữ", None,
           None, None, None])
ws2 = wb.create_sheet("Hướng dẫn")
ws2.append(["Trang tính thứ hai, không được đọc"])
wb.save(os.path.join(HERE, "openpyxl.xlsx"))

# The same workbook saved again by LibreOffice Calc (its own XML writer).
tmp = tempfile.mkdtemp()
subprocess.run(["soffice", "--headless", "--convert-to", "xlsx:Calc MS Excel 2007 XML",
                "--outdir", tmp, os.path.join(HERE, "openpyxl.xlsx")], check=True,
               capture_output=True)
shutil.move(os.path.join(tmp, "openpyxl.xlsx"), os.path.join(HERE, "libreoffice.xlsx"))

# A "CSV" as Excel on Windows saves it: Windows-1258, not UTF-8 (AC F4).
with open(os.path.join(HERE, "windows-1258.csv"), "wb") as f:
    # Only letters Windows-1258 has precomposed (it writes most tones as combining marks).
    f.write("Tên,Ngày sinh\r\nLê Văn Bé,15/08/2012\r\n".encode("cp1258"))

# ---- edge-cases.xlsx / edge-cases.csv: one case per row (spec 003), for T1 (reading) and T2
# (rules). Full template header plus "Trường hợp", a column outside the template that describes
# the row's case: the import ignores it, the tests use it to find rows. The unit the T2 tests seed:
# Đoàn "Oanh Vũ Nam" (Đồng, Nam), "Oanh Vũ Nữ" (Đồng, Nữ, with "Đàn Hoa"), "Thiếu Nam" (Thiếu,
# Nam, with "Đội Bạch Hổ"), "Thiếu Nữ" (Thiếu, Nữ), "Thanh Chung" (Thanh, Chung); existing Đoàn
# sinh "Nguyễn Văn Đức" born 15/08/2012 and "Nguyễn Thị Hoà" born 01/03/2011 (Đã nghỉ).
import unicodedata
D = datetime.date
TEMPLATE = ["Họ và tên", "Pháp danh", "Ngày sinh", "Giới tính", "Đoàn", "Đội / Chúng / Đàn",
            "Ngày gia nhập", "Ngày phát nguyện", "Họ tên phụ huynh", "Số điện thoại phụ huynh",
            "Mở Mắt", "Cánh Mềm", "Chân Cứng", "Tung Bay", "Hướng Thiện", "Sơ Thiện",
            "Trung Thiện", "Chánh Thiện", "Hòa", "Minh", "Kiến", "Trực",
            "Tuyết Sơn", "Anoma – Ni Liên", "Tu Đạt Đa – Tỳ Xá Khư",
            "Tuyết Sơn trúng cách", "Anoma – Ni Liên trúng cách", "Tu Đạt Đa – Tỳ Xá Khư trúng cách"]
COL = {name: i for i, name in enumerate(TEMPLATE)}

def row(case, name, birth, gender="Nam", troop="Oanh Vũ Nam", **extra):
    r = [None] * (len(TEMPLATE) + 1)
    r[COL["Họ và tên"]], r[COL["Ngày sinh"]] = name, birth
    r[COL["Giới tính"]], r[COL["Đoàn"]] = gender, troop
    for key, value in extra.items():
        r[COL[{"dharma": "Pháp danh", "squad": "Đội / Chúng / Đàn", "joined": "Ngày gia nhập",
               "vow": "Ngày phát nguyện", "parent": "Họ tên phụ huynh",
               "phone": "Số điện thoại phụ huynh"}.get(key, key.replace("_", " "))]] = value
    r[-1] = case
    return r

EDGE = [
    row("hợp lệ, đủ cột, nhóm mới Đàn Sen", "Trần Văn An", D(2014, 8, 15), dharma="Minh An",
        squad="Đàn Sen", joined=2019, vow="15/08/2020", parent="Trần Văn Bố", phone=912345678,
        Mở_Mắt=D(2019, 9, 1), Cánh_Mềm="2020", Tuyết_Sơn=2021, **{"Tuyết Sơn trúng cách": "Có"}),
    row("trùng Đoàn sinh đã có (hoa thường, khoảng trắng)", "  nguyễn  văn đức ", "15/08/2012"),
    row("khác dấu, không trùng", "Nguyen Van Duc", D(2012, 8, 15)),
    row("trùng người đã nghỉ, bỏ dấu kiểu mới", "Nguyễn Thị Hòa", "01/03/2011", "Nữ", "Oanh Vũ Nữ"),
    row("trùng dòng dưới trong file", "Lê Thị Mai", D(2013, 5, 5), "Nữ", "Oanh Vũ Nữ"),
    row("trùng dòng trên trong file", "lê thị mai", "5/5/2013", "Nữ", "Oanh Vũ Nữ"),
    row("thiếu họ tên", None, D(2013, 1, 1)),
    row("thiếu ngày sinh", "Võ Văn Bình", None),
    row("ngày sinh ở tương lai", "Võ Văn Cường", "01/01/2099"),
    row("năm 2 chữ số", "Võ Văn Dũng", "15/8/12"),
    row("chỉ ghi năm (chữ)", "Võ Văn Em", "2012"),
    row("chỉ ghi năm (số)", "Võ Văn Phúc", 2013),
    row("ô ngày Excel trước 1910 (gõ 2012 vào ô ngày)", "Võ Văn Giang", D(1905, 7, 4)),
    row("năm ngoài khoảng", "Võ Văn Hải", "1899"),
    row("giới tính không dấu", "Đặng Thị Lan", D(2013, 2, 2), "nu", "Oanh Vũ Nữ"),
    row("giới tính lạ", "Đặng Văn Khoa", D(2013, 2, 2), "X"),
    row("tên Đoàn không dấu", "Đặng Văn Long", D(2013, 2, 2), troop="Oanh Vu Nam"),
    row("tên Đoàn đảo chữ", "Đặng Văn Minh", D(2013, 2, 2), troop="Nam Oanh Vũ"),
    row("tên Đoàn chữ thường", "Đặng Văn Nam", D(2010, 2, 2), troop="thiếu nam"),
    row("nữ ở Đoàn Nam", "Đặng Thị Oanh", D(2010, 2, 2), "Nữ", "Thiếu Nam"),
    row("nhóm có sẵn khác giới tính", "Đặng Thị Phương", D(2010, 2, 2), "Nữ", "Thiếu Nam",
        squad="đội bạch hổ"),
    row("nhóm mới ở Đoàn Nữ, có nữ", "Bùi Thị Quyên", D(2010, 3, 3), "Nữ", "Thiếu Nữ",
        squad="Chúng Mai"),
    row("nhóm mới ở Đoàn Nữ, chỉ có nam", "Bùi Văn Sang", D(2010, 3, 3), "Nam", "Thiếu Nữ",
        squad="Chúng Lan"),
    row("nhóm mới ở Đoàn Chung, có nam", "Bùi Văn Tài", D(2000, 3, 3), "Nam", "Thanh Chung",
        squad="Đội Trộn"),
    row("nhóm mới ở Đoàn Chung, có nữ", "Bùi Thị Uyên", D(2000, 3, 3), "Nữ", "Thanh Chung",
        squad="Đội Trộn"),
    row("nhóm mới Đàn Hoa", "Cao Văn Vinh", D(2014, 4, 4), squad="Đàn Hoa"),
    row("nhóm mới Đàn Hòa (khác Đàn Hoa)", "Cao Văn Xuân", D(2014, 4, 4), squad="Đàn Hòa"),
    row("hai số điện thoại", "Cao Văn Yên", D(2014, 4, 4), phone="0912345678 / 0987654321"),
    row("số +84 có khoảng trắng", "Cao Văn An", D(2014, 4, 5), phone="+84 912 345 678"),
    row("số điện thoại quá ngắn", "Cao Văn Bảo", D(2014, 4, 6), phone="12345"),
    row("ngày gia nhập trước ngày sinh", "Đỗ Văn Cảnh", D(2014, 4, 4), joined=D(2010, 1, 1)),
    row("phát nguyện trước gia nhập", "Đỗ Văn Danh", D(2014, 4, 4), joined="01/09/2020",
        vow="01/09/2019"),
    row("ngày gia nhập ở tương lai", "Đỗ Văn Đạt", D(2014, 4, 4), joined="01/01/2099"),
    row("ngày lên bậc trước ngày sinh", "Đỗ Văn Giao", D(2014, 4, 4), Mở_Mắt=D(2010, 1, 1)),
    row("năm trại ở tương lai", "Đỗ Văn Hà", D(2010, 4, 4), troop="Thiếu Nam", Tuyết_Sơn=2099),
    row("trúng cách Có mà không có năm", "Đỗ Văn Hậu", D(2010, 4, 4), troop="Thiếu Nam",
        **{"Tuyết Sơn trúng cách": "Có"}),
    row("trúng cách lạ", "Đỗ Văn Hiếu", D(2010, 4, 4), troop="Thiếu Nam", Tuyết_Sơn=2022,
        **{"Tuyết Sơn trúng cách": "Có lẽ"}),
    row("trúng cách không dấu", "Đỗ Văn Hòa", D(2010, 4, 4), troop="Thiếu Nam", Tuyết_Sơn=2022,
        **{"Tuyết Sơn trúng cách": "co"}),
    row("tuổi ngoài ngành", "Đỗ Văn Huy", D(2000, 4, 4)),
    row("hai bậc cùng ngày", "Đỗ Văn Khang", D(2010, 4, 4), troop="Thiếu Nam",
        Mở_Mắt="01/09/2020", Cánh_Mềm="01/09/2020"),
    row("chỉ có cột ngoài file mẫu", None, None, None, None),
    row("Unicode tổ hợp, khoảng trắng giữa", unicodedata.normalize("NFD", "Phạm   Thị Hòa"),
        D(2014, 5, 5), "Nữ", "Oanh Vũ Nữ"),
    row("họ tên quá dài", "Nguyễn " * 30, D(2014, 5, 5)),
    row("ngày dạng năm-tháng-ngày", "Hồ Văn Lộc", "2014-08-15"),
    row("ngày có dấu chấm", "Hồ Văn Mạnh", "15.08.2014"),
    row("ngày có gạch ngang", "Hồ Văn Nghĩa", "15-08-2014"),
    row("tháng trước ngày (sai)", "Hồ Văn Phát", "08/15/2014"),
    row("ngày tháng dễ nhầm", "Hồ Văn Quang", "05/08/2014"),
]
wb = Workbook()
ws = wb.active
ws.title = "Đoàn sinh"
ws.append(TEMPLATE + ["Trường hợp"])
for i, r in enumerate(EDGE):
    ws.append(r)
    if i == 2:
        ws.append([])  # a truly empty row in the middle
wb.save(os.path.join(HERE, "edge-cases.xlsx"))

# The same rows as a UTF-8 CSV with BOM and ";" (Excel "CSV UTF-8" in a Vietnamese locale).
import csv, io
def as_text(v):
    if isinstance(v, datetime.date):
        return v.strftime("%d/%m/%Y")
    return "" if v is None else str(v)
buf = io.StringIO()
w = csv.writer(buf, delimiter=";", lineterminator="\r\n")
w.writerow(TEMPLATE + ["Trường hợp"])
for r in EDGE:
    w.writerow([as_text(v) for v in r])
with open(os.path.join(HERE, "edge-cases.csv"), "w", encoding="utf-8-sig", newline="") as f:
    f.write(buf.getvalue())
