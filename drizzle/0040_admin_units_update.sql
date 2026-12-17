-- Administrative units update aligned with:
-- - Quyết định 19/2025/QĐ-TTg (effective 2025-07-01): official 2-level codes & names
--   (34 provincial units, 3,321 commune-level units).
-- - Nghị quyết 30/2026/QH16 (effective 2026-04-30): Thành phố Đồng Nai + 10 xã -> phường.
-- - Nghị quyết 36/2026/QH16 (effective 2026-09-01): Thành phố Quảng Ninh.
-- - Nghị quyết 39/2026/QH16 & 388/NQ-UBTVQH16 (effective 2026-09-20): Thành phố Bắc Ninh + 12 xã -> phường.
-- Also normalizes Unicode NFD -> NFC, replaces curly apostrophes with ASCII `'`, and fixes
-- the wrong commune code for Xã Ia Mơ (Gia Lai: 23737 -> 23938).

-- 1. Standardize provincial names: 9 centrally-governed cities ("Thành phố ...") and 25 provinces ("Tỉnh ...").
UPDATE province AS p
SET name = v.name
FROM (VALUES
  ('01', 'Thành phố Hà Nội'),
  ('04', 'Tỉnh Cao Bằng'),
  ('08', 'Tỉnh Tuyên Quang'),
  ('11', 'Tỉnh Điện Biên'),
  ('12', 'Tỉnh Lai Châu'),
  ('14', 'Tỉnh Sơn La'),
  ('15', 'Tỉnh Lào Cai'),
  ('19', 'Tỉnh Thái Nguyên'),
  ('20', 'Tỉnh Lạng Sơn'),
  ('22', 'Thành phố Quảng Ninh'),
  ('24', 'Thành phố Bắc Ninh'),
  ('25', 'Tỉnh Phú Thọ'),
  ('31', 'Thành phố Hải Phòng'),
  ('33', 'Tỉnh Hưng Yên'),
  ('37', 'Tỉnh Ninh Bình'),
  ('38', 'Tỉnh Thanh Hóa'),
  ('40', 'Tỉnh Nghệ An'),
  ('42', 'Tỉnh Hà Tĩnh'),
  ('44', 'Tỉnh Quảng Trị'),
  ('46', 'Thành phố Huế'),
  ('48', 'Thành phố Đà Nẵng'),
  ('51', 'Tỉnh Quảng Ngãi'),
  ('52', 'Tỉnh Gia Lai'),
  ('56', 'Tỉnh Khánh Hòa'),
  ('66', 'Tỉnh Đắk Lắk'),
  ('68', 'Tỉnh Lâm Đồng'),
  ('75', 'Thành phố Đồng Nai'),
  ('79', 'Thành phố Hồ Chí Minh'),
  ('80', 'Tỉnh Tây Ninh'),
  ('82', 'Tỉnh Đồng Tháp'),
  ('86', 'Tỉnh Vĩnh Long'),
  ('91', 'Tỉnh An Giang'),
  ('92', 'Thành phố Cần Thơ'),
  ('96', 'Tỉnh Cà Mau')
) AS v(code, name)
WHERE p.code = v.code;--> statement-breakpoint

-- 2. Fix wrong official code for Xã Ia Mơ (Tỉnh Gia Lai, code 52): 23737 -> 23938.
INSERT INTO commune (code, name, province_code)
VALUES ('23938', 'Xã Ia Mơ', '52')
ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, province_code = EXCLUDED.province_code;--> statement-breakpoint

UPDATE unit SET commune = '23938' WHERE commune = '23737';--> statement-breakpoint

DELETE FROM commune WHERE code = '23737';--> statement-breakpoint

-- 3. Upgrade 22 xã -> phường in Thành phố Bắc Ninh (388/NQ-UBTVQH16) and Thành phố Đồng Nai (30/2026/QH16).
UPDATE commune AS c
SET name = v.name
FROM (VALUES
  -- Thành phố Bắc Ninh (24): 12 xã -> phường
  ('07294', 'Phường Bố Hạ'),
  ('07375', 'Phường Lạng Giang'),
  ('07399', 'Phường Kép'),
  ('07444', 'Phường Lục Nam'),
  ('07840', 'Phường Hiệp Hòa'),
  ('09193', 'Phường Yên Phong'),
  ('09292', 'Phường Phù Lãng'),
  ('09313', 'Phường Chi Lăng'),
  ('09319', 'Phường Tiên Du'),
  ('09454', 'Phường Gia Bình'),
  ('09475', 'Phường Nhân Thắng'),
  ('09496', 'Phường Lương Tài'),
  -- Thành phố Đồng Nai (75): 10 xã -> phường
  ('25270', 'Phường Lộc Ninh'),
  ('25357', 'Phường Tân Khai'),
  ('25363', 'Phường Đồng Phú'),
  ('26116', 'Phường Tân Phú'),
  ('26170', 'Phường Trị An'),
  ('26248', 'Phường Trảng Bom'),
  ('26326', 'Phường Dầu Giây'),
  ('26368', 'Phường Long Thành'),
  ('26425', 'Phường Xuân Lộc'),
  ('26485', 'Phường Nhơn Trạch')
) AS v(code, name)
WHERE c.code = v.code;--> statement-breakpoint

-- 4. Normalize all province & commune names to Unicode NFC and replace curly apostrophes (U+2019 -> ASCII ').
UPDATE province
SET name = normalize(replace(name, E'\u2019', ''''), NFC)
WHERE name <> normalize(replace(name, E'\u2019', ''''), NFC);--> statement-breakpoint

UPDATE commune
SET name = normalize(replace(name, E'\u2019', ''''), NFC)
WHERE name <> normalize(replace(name, E'\u2019', ''''), NFC);
