# Glossary (Thuật ngữ)

Các thuật ngữ nghiệp vụ của tổ chức. Giao diện dùng thuật ngữ tiếng Việt; mã nguồn dùng tên tiếng Anh.
Nguồn chính: [Nội quy GĐPT](noi-quy-gdpt.md), trích dẫn dạng `NQ Chương.Điều.Khoản.Điểm`.
Tên trong mã là đề xuất, chốt khi viết mã.

## Tổ chức

| Thuật ngữ | Tên trong mã (English) | Ý nghĩa |
|---|---|---|
| Gia đình Phật tử (GĐPT) | — | Tổ chức giáo dục đạo đức cho thanh, thiếu, đồng niên tin Phật (`NQ I.1`). |
| Đơn vị cơ sở / Gia đình | `Unit` | Một đơn vị GĐPT, mang tên Chùa / Niệm Phật đường / tên đơn vị (`NQ III.15`), sinh hoạt tại Chùa hoặc Niệm Phật đường (`NQ III.17.4.a`). Các đơn vị dùng chung một ứng dụng nhưng không thấy dữ liệu của nhau (ADR 0006). |
| Phân ban GĐPT cấp Tỉnh / cấp Huyện, Ban Điều hành cấp Huyện | `ProvincialBoard`, `DistrictBoard` | Cấp trên của đơn vị cơ sở (`NQ III.15`). Phân ban cấp Tỉnh công nhận Ban Huynh trưởng (`NQ III.15.4.b`); đơn vị báo cáo lên cấp Tỉnh, cấp Huyện (`NQ III.16.4.b`). |
| Ngành | `Branch` | Nhóm theo tuổi: ngành Đồng (Oanh vũ, 6–12 tuổi), ngành Thiếu (13–18), ngành Thanh (19–50) (`NQ III.15.4.e`). |
| Đoàn | `Troop` | Nhóm Đoàn sinh trong một ngành, do Đoàn trưởng và 1–2 Đoàn phó điều khiển; có 2–4 Đội/Chúng/Đàn (`NQ III.15.4.a`). Mỗi đơn vị có ít nhất 2 Đoàn (Nội quy; ứng dụng không bắt buộc). Trong ứng dụng, Đoàn có giới tính, vd. Đoàn "Oanh Vũ Nam", "Thiếu Nữ" Nam / Nữ / Chung (PO, 06/12/2026; spec 001). |
| Đội / Chúng / Đàn | `Squad` | 6–8 Đoàn sinh trong một Đoàn. Đội (nam), Chúng (nữ) ở ngành Thanh, Thiếu (nam/nữ: PO, 06/12/2026); Đàn ở ngành Đồng, cả nam và nữ (`NQ III.15.4.a`). Loại (`kind`): `doi` (Đội), `chung` (Chúng), `dan` (Đàn). Không bao giờ gọi là "nhóm": ghi Đội, Chúng, Đàn, hoặc "Đội/Chúng/Đàn" khi chưa biết loại (PO, 08/12/2026). |
| Đội trưởng, Chúng trưởng, Đầu đàn / Đội phó, Chúng phó, Thứ đàn | `Member.squadRole` (`leader` / `assistant`) | Đoàn sinh điều khiển Đội/Chúng/Đàn (`NQ III.15.4.a`). |

## Người

| Thuật ngữ | Tên trong mã (English) | Ý nghĩa |
|---|---|---|
| Huynh trưởng | `Member` (`kind = huynh_truong`) | Người hướng dẫn Đoàn sinh. Gồm Huynh trưởng Tập sự và Huynh trưởng có cấp (`NQ VI.30`); không phải ai cũng thuộc Ban Huynh trưởng. Là một thành viên, cùng bảng với Đoàn sinh; chỉ người được mời vào ứng dụng mới có tài khoản (ADR 0011, PO 08/12/2026). |
| Huynh trưởng Tập sự | `TraineeLeader` | Huynh trưởng chưa xếp cấp (`NQ VI.30.2`). |
| Đoàn sinh | `Member` (`kind = doan_sinh`) | Thanh, thiếu, đồng niên sinh hoạt trong Đoàn (`NQ III.15.4.e`). |
| Thành viên | `Member` | Đoàn sinh hoặc Huynh trưởng của đơn vị (ADR 0011). |
| Tài khoản | `Account` | Email và quyền Quản trị viên của một thành viên được mời vào ứng dụng (ADR 0011). Thay cho bảng `Leader` cũ. |
| Bậc đang học | `Member.currentLevel` | Bậc Đoàn sinh đang học, lưu riêng; mới thêm lấy bậc nhỏ nhất của ngành; ứng dụng đề xuất đổi khi sửa ngày lên bậc, ngày trúng cách (PO, 08/12/2026; spec 001). |
| Đoàn sinh chính thức, ngày phát nguyện | `Member.vowOn` | Đoàn sinh đã sinh hoạt liên tục 3 tháng và làm lễ phát nguyện đeo Huy hiệu Hoa Sen (`NQ IV.20.3`). Có ngày phát nguyện = Đoàn sinh chính thức (PO, 06/12/2026). |
| Ngày sinh, giới tính, ngày gia nhập | `Member.birthDate`, `Member.gender` (`nam`, `nu`), `Member.joinedOn` | Hồ sơ Đoàn sinh (spec 001). Ngày gia nhập dùng để nhắc "Đủ 3 tháng, chưa phát nguyện" (`NQ IV.20.3`). |
| Trạng thái sinh hoạt | `Member.status` (`active`, `inactive`, `transferred`) | Spec 001: Đang sinh hoạt / Đã nghỉ / Đã chuyển đi (chuyển đi: `NQ IV.20.4`). |
| Phụ huynh / người đỡ đầu | `Member.guardianName`, `Member.guardianPhone` | Ký đơn gia nhập cho Đoàn sinh dưới 18 tuổi (`NQ IV.20.1`); được liên hệ khi kỷ luật Đoàn sinh (`NQ VIII.43.1`). |
| Ban Huynh trưởng (Gia đình) | `LeadersCouncil` | Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó, Thư ký, Thủ quỹ, các Đoàn trưởng, Đoàn phó; nhiệm kỳ 5 năm (`NQ III.15.4.b`). Cách nói thường ngày (PO, 06/12/2026): "BHT" là mọi Huynh trưởng của đơn vị; tài liệu này viết "Huynh trưởng có chức vụ" khi muốn nói thành phần theo Nội quy. |
| Pháp danh | `Member.dharmaName` | Tên đạo của Phật tử; lưu trong hồ sơ Đoàn sinh (PO, 06/12/2026). |
| Đoàn phả | `MemberRecord` | Sổ in sẵn của đơn vị, mỗi người một trang: số danh bộ, lý lịch, tu học trường kỳ, trại huấn luyện (PO, 11/12/2026; spec 009). Ứng dụng xuất trang này ra PDF, Word. |
| Số danh bộ Gia đình, số danh bộ BHD | `Member.registerNoFamily`, `Member.registerNoBhd` | Số của người trong danh bộ của Gia đình, và của Ban Hướng Dẫn (BHD) cấp trên. Số Gia đình tự điền theo định dạng đơn vị đặt, sửa tay được; số BHD nhập tay (spec 009). |
| Ngày Quy y | `Member.refugeOn` | Ngày lễ Quy y Tam bảo; khác ngày phát nguyện (`vowOn`) (spec 009). |
| Bổn sư truyền giới | `Member.ordinationMaster` | Vị thầy truyền giới Quy y cho người đó (spec 009). |
| Quyết định số | `lv_<bậc>_decision_no`, `camp_<trại>_decision_no` | Số quyết định công nhận vượt bậc hoặc trúng cách trại; chữ, không bắt buộc, đi kèm ngày (spec 009). |
| Bậc Huynh trưởng (Kiên, Trì, Định, Lực), trại Huynh trưởng | `leader_lv_<bậc>_*`, `leader_camp_<trại>_*` | Chương trình tu học 10 năm của Huynh trưởng (`NQ V.26.2`) và các trại Lộc Uyển, A Dục, Huyền Trang, Vạn Hạnh (`NQ V.27`) (spec 009). |
| Phụ trách Đoàn | `troops_in_charge` (`Roles.troopsInCharge`) | Huynh trưởng được quyền sửa Đoàn sinh và tạo, đổi tên Đội/Chúng/Đàn của một Đoàn (spec 001): Đoàn trưởng, Đoàn phó của Đoàn đó, hoặc được giao tạm (PO, 06/12/2026). Một người phụ trách được nhiều Đoàn. |
| Giao tạm (phụ trách Đoàn) | `troop_assignment` (`TroopAssignment`) | Người quản lý cho một Huynh trưởng không phải Đoàn trưởng, Đoàn phó phụ trách một Đoàn (spec 001). Không có ngày hết hạn (PO, 06/12/2026; spec 002). |
| Thường vụ | `Executive` | Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó, Thư ký, Thủ quỹ (`NQ III.15.4.c`). |
| Cố vấn giáo hạnh | `SpiritualAdvisor` | Vị tu sĩ được thỉnh mời làm cố vấn cho đơn vị (`NQ III.15.4.d`). |
| Ban Bảo trợ | `Sponsors` | Các đạo hữu hỗ trợ đơn vị (`NQ III.15.4.d`). |
| Trú trì, Ban Hộ tự | `Abbot`, `TempleCommittee` | Của Chùa / Niệm Phật đường nơi đơn vị sinh hoạt; chấp thuận Gia trưởng (`NQ III.15.4.b`). |

## Chức vụ trong Ban Huynh trưởng (`NQ III.16.4`)

| Thuật ngữ | Tên trong mã (English) | Ý nghĩa |
|---|---|---|
| Chức vụ | `Position` | Vai trò của Huynh trưởng trong Ban Huynh trưởng (các dòng dưới). Một Huynh trưởng có thể không giữ, hoặc giữ nhiều chức vụ (PO, spec 002). |
| Gia trưởng | `UnitHead` | Huynh trưởng có cấp, trên 40 tuổi (`NQ III.15.4.b`); thu nhận Huynh trưởng, Đoàn sinh; triệu tập họp; đại diện về hành chính, tài chính, đối ngoại. |
| Liên Đoàn trưởng | `HeadLeader` | Điều hành chuyên môn; lập kế hoạch sinh hoạt, tu học tháng/quý/năm. |
| Liên Đoàn phó | `DeputyHeadLeader` | Phụ tá Liên Đoàn trưởng. |
| Thư ký | `Secretary` | Hành chính, quản lý hồ sơ Gia đình, lập báo cáo. |
| Thủ quỹ | `Treasurer` | Thu chi, sổ sách kế toán, tài sản; báo cáo tài chính hằng tháng. |
| Đoàn trưởng, Đoàn phó | `TroopLeader`, `AssistantTroopLeader` | Lên chương trình và điều khiển sinh hoạt Đoàn hằng tuần. |

## Tu học, cấp bậc

| Thuật ngữ | Tên trong mã (English) | Ý nghĩa |
|---|---|---|
| Bậc học (Đoàn sinh), ngày lên bậc | `LEVELS` (`src/levels.ts`), `Member.lv_<bậc>_on` | Ngành Đồng: Mở Mắt, Cánh Mềm, Chân Cứng, Tung Bay; ngành Thiếu: Hướng Thiện, Sơ Thiện, Trung Thiện, Chánh Thiện (mỗi bậc 1 năm); ngành Thanh: Hòa, Minh, Kiến, Trực (mỗi bậc 3 năm) (`NQ V.24`). |
| Thi khảo sát / thi vượt bậc, trúng cách | `Member.lv_<bậc>_exam_on` (ngày trúng cách), `Member.camp_<trại>_on` (ngày trúng cách) | Thi sau mỗi bậc học; trúng cách được cấp chứng chỉ để học bậc trên (`NQ V.24.4`). |
| Bậc học (Huynh trưởng) | `LeaderLevel` | Kiên (1 năm), Trì (2), Định (3), Lực (4) (`NQ V.26.2`). |
| Trại huấn luyện | `CAMPS` (`src/levels.ts`), `Member.camp_<trại>_year` (Đoàn sinh) | Đoàn sinh: Tuyết Sơn, Anoma – Ni Liên, Tu Đạt Đa – Tỳ Xá Khư (`NQ V.25`). Huynh trưởng: Lộc Uyển, A Dục, Huyền Trang, Vạn Hạnh (`NQ V.28.1`). |
| Quá trình tu học | `TuHoc`, `tuHocErrors`, `proposeLevel` (`src/member-rules.ts`) | Các bậc, trại đã ghi của một Đoàn sinh; mỗi bậc một chỗ ghi, mỗi trại một dòng; lưu xong thì đề xuất đổi bậc đang học (spec 001). |
| Chương trình tu học (lịch học của Đoàn) | `study_lesson`, `STUDY_SUBJECTS`, `STUDY_STATUSES`, `tuHocRoutes` (`src/tu-hoc-page.tsx`) | Danh sách bài học và lịch dạy theo từng bậc, phân môn (Phật pháp, Tinh thần GĐPT, Chuyên môn, Hoạt động thanh niên, Khác), người đứng lớp và trạng thái (Chưa học, Đã học, Hoãn) của mỗi Đoàn (spec 021). Khác với "Quá trình tu học" cá nhân của từng Đoàn sinh. |
| Chuyển Đoàn | `canTransfer`, trang `chuyen-doan` | Đổi Đoàn của Đoàn sinh trong đơn vị, chỉ sang Đoàn cùng giới tính hoặc Đoàn Chung; vai trò trưởng/phó cũ bị bỏ, quá trình tu học giữ nguyên (spec 001). Khác với chuyển sinh hoạt sang đơn vị khác. |
| Cấp (Huynh trưởng) | `LeaderRank` | Tập, Tín, Tấn, Dũng; điều kiện tuổi, thâm niên, bậc học, trại tại `NQ VI.31`. |
| Xét, xếp cấp / Thọ cấp | `RankReview` / `RankConferral` | Xét hồ sơ lên cấp (`NQ VI.32`); lễ nhận cấp, sau đó mới mang cấp hiệu mới (`NQ VI.35.3`). |
| Sách tịch | `LeaderRecord` | Hồ sơ cá nhân của Huynh trưởng; chuyển theo khi chuyển sinh hoạt (`NQ IV.20.4`, `NQ VI.32`). |
| Thâm niên | `tenure` | Số năm sinh hoạt liên tục làm Huynh trưởng / ở một cấp (`NQ VI.31`). |

## Sinh hoạt

| Thuật ngữ | Tên trong mã (English) | Ý nghĩa |
|---|---|---|
| Sinh hoạt | `Meeting` | Buổi sinh hoạt, tu học: Chủ nhật, ngày lễ, Sóc Vọng, vía Phật, vía Bồ tát, kỷ niệm Chu niên (`NQ III.17.4.b`). |
| Họp Ban Huynh trưởng | `CouncilMeeting` | Mỗi tháng một lần (`NQ III.17.4.c`); họp bất thường khi có Phật sự đặc biệt (`NQ III.18`). |
| Sinh hoạt phí | `Fund` | Đóng góp của Huynh trưởng, Đoàn sinh; tiền tự tạo; tiền hỗ trợ (`NQ III.19`). |
| Sổ thu chi (Quỹ hiện còn, sổ hoạt động) | `finance_book`, `finance_entry`, `thuChiRoutes` (`src/thu-chi.tsx`) | Sổ thu chi gọn nhẹ cho Thủ quỹ theo dõi quỹ chung đơn vị (`Quỹ hiện còn`) và các sổ riêng theo từng hoạt động; mọi Huynh trưởng trong đơn vị đều xem được (spec 023). |
| Chuyển sinh hoạt | `Transfer` | Huynh trưởng, Đoàn sinh chuyển sang đơn vị khác; báo cho cả hai đơn vị (`NQ IV.20.4`). |
| Khen thưởng, Kỷ luật | `Commendation`, `Discipline` | `NQ VIII.42`, `NQ VIII.43`. |
| Ngày sinh hoạt hằng tuần | `Unit.meetingWeekday` | Thứ trong tuần đơn vị sinh hoạt, người quản lý đặt; mặc định Chủ nhật (`NQ III.17.4.b`), có gia đình sinh hoạt Thứ Bảy (PO, spec 007). |
| Giới thiệu đơn vị | `Unit.intro` | Một dòng tối đa 120 ký tự dưới tên đơn vị ở trang chủ đơn vị; người quản lý sửa; chưa đặt thì dùng câu mặc định, xóa hết thì không hiện (PO, spec 015, ADR 0027). |
| Hiện diện trung bình | `averageRate` | Trung bình tỉ lệ hiện diện toàn gia đình chia sĩ số toàn gia đình của các tuần có ghi sĩ số trong 3 tháng gần nhất (PO, spec 015). |
| Sĩ số toàn gia đình (một tuần) | `weekEnrolled` | Sĩ số Đoàn sinh các Đoàn đã lưu tuần đó cộng số Huynh trưởng đang sinh hoạt lúc xem; dùng cho biểu đồ và tỉ lệ ở trang chủ đơn vị (PO, spec 015). |
| Quản lý đơn vị | `/quan-ly` | Trang gom việc ít dùng của đơn vị: Thông tin, Đoàn, Mời Huynh trưởng, Yêu cầu tham gia, Nhập file, Xuất và Xóa dữ liệu, Rời đơn vị; mục nào người dùng không dùng được thì ẩn (PO, spec 015). |
| Sĩ số (gia đình) | `UnitHeadcount` | Con số một tuần, Huynh trưởng trực ghi cho cả đơn vị: mỗi Đoàn sĩ số, Đoàn sinh hiện diện, Đoàn sinh mới, Huynh trưởng hiện diện; cộng dòng Ban Thường vụ (sĩ số, hiện diện). Cộng lại ra hiện diện toàn gia đình (PO, spec 007). |
| Đoàn sinh mới | `newMemberCount` | Người lần đầu đến sinh hoạt tuần đó; Nội quy không có từ riêng, chỉ có "Đoàn sinh chính thức" sau phát nguyện (`NQ IV.20.3`) (spec 007). |
| Điểm danh (Đoàn) | `AttendanceRecord` | Bản ghi một tuần (Thứ Hai–Chủ nhật) của một Đoàn: từng Đoàn sinh và Huynh trưởng phụ trách Đoàn được đánh dấu (không gồm Ban Thường vụ). Không bắt buộc. Mỗi Đoàn nhiều nhất một bản mỗi tuần (PO, spec 007). |
| Có mặt, Vắng có phép, Vắng không phép | `AttendanceMark.status` (`present`, `excused`, `unexcused`) | Trạng thái của một người trong bản điểm danh; "không phép" theo "nghỉ không có lý do" (`NQ VIII.43.1.a`). Không lưu lý do vắng (spec 007). |
| Hoạt động | `Activity` | Trại, lễ, khóa tu hay đợt khác của đơn vị ngoài sinh hoạt hằng tuần: tên, loại (Trại, Lễ, Khóa tu, Khác), ngày bắt đầu, ngày kết thúc, địa điểm, ghi chú. Ngày dương lịch. Trên giao diện và trong tài liệu gọi là "hoạt động", không phải "sự kiện" (PO, spec 012). |
| Văn thư (sổ văn thư) | `troop_document`, `DOC_KINDS`, `DOC_STATUSES`, `vanThuRoutes` (`src/van-thu.tsx`) | Sổ theo dõi báo cáo, kế hoạch, thông báo, văn thư đến/đi, biên bản cuộc họp, quyết định của Cả đơn vị hoặc từng Đoàn; có thể gắn và tải bản scan trực tiếp lên Google Drive dùng lõi spec 013 (spec 022). |
| Điểm danh hoạt động | `ActivityAttendee` | Ai có tham dự một hoạt động (Đoàn sinh, Huynh trưởng) và số khách ngoài đơn vị; chỉ có/không, cả hoạt động (không từng ngày), mỗi hoạt động một bản ghi. Khác "điểm danh Đoàn" hằng tuần (PO, spec 012). |
| Lịch âm | `lunar` | Lịch âm Việt Nam theo múi giờ UTC+7 (khác lịch Trung Quốc ở một số năm); ngày, tháng (có tháng nhuận), năm âm. Khoảng 1900–2100 (PO, spec 014, ADR 0023). |
| Sóc, Vọng | `soc`, `vong` | Sóc là mùng 1 âm, Vọng là ngày 15 âm; ngày sinh hoạt, tu học (`NQ III.17.4.b`) (spec 014). |
| Phật lịch | `phatLich` | Năm Phật lịch, hiện thay can chi; theo chuẩn thế giới (WFB 1950): đổi năm vào Phật đản (rằm tháng Tư âm), năm dương cộng 544 từ ngày đó, cộng 543 trước (PO, spec 014). |

## Tài sản

| Thuật ngữ | Tên trong mã (English) | Ý nghĩa |
|---|---|---|
| Khí mãnh | `Asset` | Vật dụng, tài sản sinh hoạt của đơn vị hoặc Đoàn (cờ, trống, loa, lều, chuông, mõ, kinh sách…), gồm cả pháp khí; ghi theo dòng với số lượng và vị trí, không theo dõi từng cái (PO, 12/12/2026; spec 011). Thuộc "Cả đơn vị" hoặc một Đoàn. |
| Loại khí mãnh | `Asset.kind` | Nghi lễ, Sinh hoạt, Trại và ngoài trời, Văn nghệ, Kinh sách và tài liệu, Khác (spec 011). |

## Ứng dụng

| Thuật ngữ | Tên trong mã (English) | Ý nghĩa |
|---|---|---|
| Tài khoản Google, email | `Account.email` | Huynh trưởng đăng nhập bằng tài khoản Google (PO, 06/12/2026); một tài khoản thuộc được nhiều đơn vị, mỗi đơn vị một hồ sơ Huynh trưởng riêng (PO, spec 002). |
| Link đơn vị | `Unit.joinLink` | Một link chung của mỗi đơn vị, gửi qua Zalo; người quản lý đổi được khi bị lộ (PO, spec 002). |
| Danh sách email | `AllowedEmail` | Email người quản lý nhập sẵn; mở link đơn vị và đăng nhập bằng email này thì vào ngay, không chờ duyệt (PO, spec 002). |
| Yêu cầu tham gia | `JoinRequest` | Người mở link đơn vị mà email không có trong danh sách email; chờ người quản lý duyệt (PO, spec 002). |
| Quản trị viên | `Admin` | Quyền quản lý ứng dụng của đơn vị, không phải chức vụ trong Nội quy; người tạo đơn vị là Quản trị viên đầu tiên; có mọi quyền của Thường vụ ở spec 001 (PO, spec 002). |
| Người quản lý | `isManager` | Thường vụ hoặc Quản trị viên: duyệt người vào, gán chức vụ, phụ trách Đoàn (PO, spec 002). |
| Trạng thái Huynh trưởng | `Member.status` | Đang sinh hoạt / Đã nghỉ; chỉ Đang sinh hoạt mới đăng nhập được (PO, spec 002). |
| Đơn vị của tôi | `MyUnits` | Trang liệt kê các đơn vị mình đang sinh hoạt và yêu cầu đang chờ; chuyển đơn vị như Slack (PO, spec 002). |
| Hướng dẫn sử dụng | `GUIDE` (`src/guide-content.ts`), trang `/huong-dan` | Các bài hướng dẫn từng bước bằng tiếng Việt, đọc được khi chưa đăng nhập, có ô tìm và hình chụp dữ liệu giả (spec 010). Spec đổi hành vi của màn hình nào thì sửa bài tương ứng trong `src/guide-content.ts` cùng lúc. |
| Đơn vị đang mở | `currentUnit` | Đơn vị mà trang đang hiện; mỗi trang ghi rõ đơn vị của nó, không lấy từ trang khác (spec 002). |
| Phiên đăng nhập | `session` | Một lần đăng nhập trên một điện thoại: chỉ giữ email, hết hạn sau 30 ngày không dùng, xóa khi đăng xuất (ADR 0008). |
| Đơn vị mở gần đây | `recent_units` | Cookie trên máy ghi các đơn vị đã mở gần nhất, để chọn đơn vị sau khi đăng nhập; không cấp quyền gì (spec 002). |
| Tỉnh/thành phố, Phường/xã | `Province`, `Commune` | Danh sách hành chính 2 cấp hiện hành (34 tỉnh/thành, 3.321 xã/phường/đặc khu); đơn vị chọn khi tạo, chỉ để phân biệt (PO, spec 002). |
| Điều khoản dữ liệu | `Unit.termsVersion` | Người tạo đơn vị đồng ý khi tạo; ứng dụng ghi ai, bản nào, lúc nào. Nội dung do spec riêng; tạm là bản nháp (spec 002). Bản 2026-12-12c thêm Điều 8a "Trợ lý AI" (spec 016). |
| Rời đơn vị | `retire()` | Huynh trưởng tự chuyển mình sang Đã nghỉ; giống người quản lý đổi trạng thái: mất chức vụ, quyền Quản trị viên, phụ trách Đoàn; hồ sơ còn; đơn vị luôn còn ít nhất một người quản lý đang sinh hoạt (PO, spec 002). |
| Chức vụ then chốt | `canGrantKeyRoles` | Gia trưởng, Liên Đoàn trưởng, Thư ký, Quản trị viên: chỉ những người này gán, gỡ chức vụ Gia trưởng, Liên Đoàn trưởng, Thư ký và quyền Quản trị viên, và tự gán chức vụ cho mình được; người khác không (PO, spec 002). |
| File mẫu nhập danh sách | `importTemplate()`, `IMPORT_COLUMNS` | File Excel có sẵn các cột để điền danh sách Đoàn sinh, tất cả cột dạng Văn bản, kèm trang "Hướng dẫn" (spec 003). |
| Trùng (Đoàn sinh đã có, trùng dòng) | `nameKey()`, `PreviewRow.status` (`add`, `existing`, `error`) | Cùng họ tên (không phân biệt hoa thường, khoảng trắng; giữ dấu) và cùng ngày sinh. Đã có trong đơn vị thì bỏ qua; trùng giữa các dòng thì là lỗi (spec 003). |
| Xem trước khi nhập | `classify()`, `Preview` | Kết quả đọc file: dòng sẽ thêm, đã có, lỗi, cảnh báo, Đội/Chúng/Đàn sẽ tạo; chưa lưu gì (spec 003). |
| Nhập Đoàn sinh từ file | `importRoutes` (`/don-vi/<đơn vị>/nhap-doan-sinh`), `TemplateRow` | Người quản lý tải file đã điền lên, xem trước rồi xác nhận; lối vào ở trang chủ đơn vị. Không lưu gì giữa lúc xem trước và lúc xác nhận: trang xem trước mang theo các ô của cột mẫu (ADR 0012, sửa đổi 08/12/2026). |
| Xác nhận nhập | `readPosted`, `ResultPage`, `POST …/nhap-doan-sinh/xac-nhan` | Nhận lại các ô và dấu vân tay từ trang xem trước, khóa đơn vị, tính lại; khác dấu vân tay thì không thêm gì và hiện bản xem trước mới ("Dữ liệu đã thay đổi"), giống thì thêm Đội/Chúng/Đàn và Đoàn sinh cùng lúc rồi hiện trang kết quả (spec 003). |
| Dấu vân tay bản xem trước | `fingerprint()` | Mã SHA-256 của bản xem trước, để biết dữ liệu có đổi giữa lúc xem và lúc xác nhận (ADR 0012). |
| Trang chủ giới thiệu | `/` (`src/app.tsx`) | Trang cho mọi người, đã đăng nhập hay chưa (nút chính: Đăng nhập, hoặc Đơn vị của tôi): ứng dụng làm gì, ai dùng, cách bắt đầu, dòng "không chính thức" (spec 004). Không nhầm với trang chủ đơn vị (`/don-vi/<đơn vị>`). |
| Góp ý / Báo lỗi | `feedback`, `feedback_submit()` (`/gop-y`) | Huynh trưởng gửi chữ và tối đa 3 hình (nén trên điện thoại) cho người vận hành; Báo lỗi tự kèm thông tin gỡ lỗi (trình duyệt, trang, lỗi gần nhất), không kèm dữ liệu Đoàn sinh. Giữ 6 tháng, xóa khi đơn vị bị xóa; người vận hành đọc bằng bảng dữ liệu (spec 008). |
| Kết nối AI | `ai_connection`, `aiOauth` (`src/ai-oauth.ts`), `aiConsent` (`src/ai-consent.tsx`), `/oauth/*`, `/.well-known/oauth-*` | Huynh trưởng đang sinh hoạt (bất kỳ, không chỉ Thường vụ) cho trợ lý AI của mình làm việc thay mặt họ trong một đơn vị: đăng nhập Google, chọn đơn vị, màn hình đồng ý với các mục việc (mặc định tắt hết, phải bật ít nhất một mục), rồi AI nhận token. AI không bao giờ có quyền hơn người cấp. Hạn 90 ngày, 30 ngày không dùng thì hết hạn, thu hồi có hiệu lực ngay (spec 016, 017; ADR 0030, 0031, 0033). |
| Máy khách AI | `ai_client`, `ai_client_register()` | Ứng dụng AI tự đăng ký (không cần bí mật) để xin kết nối; đăng ký không cấp quyền gì, tối đa 200 cái chưa dùng, xóa sau 24 giờ nếu không ai kết nối. |
| Mã cấp quyền | `ai_auth_code`, `ai_code_issue()`, `ai_code_exchange()` | Mã dùng một lần, sống 10 phút, gắn với đơn vị, người cấp và mã PKCE; đổi mã lấy token ở `/oauth/token`. Chỉ lưu SHA-256. |
| Token AI | `ai_token_lookup()`, `ai_token_rotate()`, `ai_token_revoke()` | Token truy cập sống 1 giờ; token làm mới đổi mới mỗi lần dùng, dùng lại token cũ thì thu hồi kết nối (`revoked_reason = reuse`). Chỉ lưu SHA-256. |
| Cổng AI | `aiGuard` (`src/ai-guard.ts`), `loadUnitContext` (`src/unit.tsx`) | Mỗi lần AI gọi `/mcp`: token → kết nối (kèm `scope`) → đơn vị, kiểm tra lại người cấp còn là Huynh trưởng đang sinh hoạt (không còn thì kết nối bị thu hồi, `left`), đơn vị không chờ xóa, giới hạn 100 lần mỗi 10 phút (`AI_RATE`; một lần ghi tính 5, `WRITE_WEIGHT`). Cùng `loadUnitContext` với cổng của trang web. |
| Công cụ AI | `TOOLS` (`src/ai-tools.ts`), `/mcp` (`src/mcp.ts`) | Bảng các việc AI được làm, mỗi công cụ thuộc một mục việc (hoặc không, như `describe_schema`, `get_guide`). Đọc: `list_*`, `get_*`, `get_week`… Ghi: một cặp `preview_<mục>_change` / `confirm_<mục>_change` cho mỗi mục (đầu vào theo `action`, `tools/list` trải phẳng thành object và liệt kê các action trong mô tả), cùng `preview_import`/`confirm_import`, `preview_member_edit`/`confirm_member_edit`, `preview_upload`/`confirm_upload`. Không có công cụ xóa, đổi chức vụ, duyệt, quản lý kết nối, xuất dữ liệu hay đọc nội dung tệp; test chụp danh sách tên (P5). Công cụ ngoài mục bị chặn theo `scope` của kết nối, kể cả `tools/list`. |
| Phân loại cột cho AI | `AI_CLASSIFICATION`, `classOf`, `unclassified`, `project`, `columnsOf` (`src/ai-schema.ts`) | Mỗi cột của mỗi bảng AI thấy được là `read` (AI đọc), `pii` (chỉ ghi: số điện thoại, địa chỉ, nơi sinh, tên cha mẹ, tên phụ huynh) hoặc `never` (nội bộ: id bảng khác, token, id Drive). Test sẽ hỏng nếu có cột chưa phân loại, nên cột mới phải được chọn có chủ ý (spec 017, ADR 0034). Tên phụ huynh nay cũng chỉ ghi (hẹp hơn spec 016). |
| Xem trước của AI | `ai_preview`, `savePreview`, `takePreview` | Một dòng chỉ có mã băm (không dữ liệu cá nhân), sống 1 giờ, dùng một lần, gắn với kết nối đã tạo nó; `confirm_*` chỉ ghi khi dữ liệu gửi lại và dữ liệu hiện tại của đơn vị khớp bản xem trước. |
| Trang Kết nối AI | `aiPage` (`src/ai-page.tsx`), `/don-vi/:unit/ket-noi-ai` | Mở cho mọi Huynh trưởng: người quản lý thấy kết nối và nhật ký của cả đơn vị, người khác chỉ thấy của mình. Hướng dẫn từng AI, địa chỉ cần dán, kết nối kèm các mục đã bật (Đang dùng / Hết hạn sau N ngày / Hết hạn / Đã thu hồi), nút Thu hồi, nhật ký `listAudit` có lọc theo mục. Mục trong Quản lý đơn vị, nhóm Dữ liệu (spec 016 T4, spec 017 T1, T12). |
| Nhật ký AI | `ai_audit`, `audit()` | Mỗi lần ghi hoặc bị từ chối: người cấp, tên AI, công cụ, mục (`tool_group`), việc (`action`), kết quả, số lượng, giờ. Không tên, ngày sinh, số điện thoại. Giữ 12 tháng. |
| Mục việc của AI | `AI_GROUPS`, `Scope`, `allows` (`src/ai-groups.ts`), `ai_connection.scope` | Tám mục: Đoàn sinh (`members`), Đội/Chúng/Đàn (`structure`), Huynh trưởng (`leaders`), Sĩ số và điểm danh (`attendance`), Hoạt động (`activities`), Khí mãnh (`assets`), Thông tin đơn vị (`unit_info`), Tệp Drive (`files`). Mỗi kết nối có mỗi mục: tắt, chỉ đọc (`read`) hoặc đọc và ghi (`write`). Công cụ không thuộc mục (`describe_schema`, `get_guide`) ai cũng gọi được. Không đổi được sau khi cấp: kết nối lại (spec 017, ADR 0033). |
| Bộ ghi của AI | `defineWrites`, `Action`, `Plan` (`src/ai-kit.ts`), `preview_<mục>_change`, `confirm_<mục>_change` | Mỗi mục có một cặp xem trước / xác nhận; đầu vào là một lựa chọn theo `action` (ví dụ `set_status`). Xem trước chạy luật của web mà không ghi; xác nhận chạy lại dưới khóa đơn vị và chỉ ghi nếu dấu vân tay (giá trị đang lưu + kết quả) khớp. Mỗi lần xem trước tối đa 200 mục (`MAX_ITEMS`). |
| Dấu "Do AI" | `ai_touch`, `aiTouched` (`src/ai-touch.ts`), `AiMark` (`src/layout.tsx`) | Dòng AI vừa tạo hoặc sửa hiện nhãn "Do AI" 30 ngày ở trang chi tiết Đoàn sinh, Huynh trưởng, hoạt động, khí mãnh. Chỉ lưu id, xóa sau 30 ngày. |
| Luật việc nhỏ của Đoàn sinh | `src/member-actions.ts` (`STATUS_FROM`, `statusSet`, `squadFits`, `troopFits`), `src/name-taken.ts` | Luật đổi tình trạng, chuyển Đoàn, tên Đội/Chúng/Đàn dùng chung cho trang web và công cụ AI, để công cụ không có bản sao luật riêng. |
| Luật dùng chung của mục việc AI | `leader-actions.ts` (`mayEditLeader`, `leaderNameChange`, `checkLeaderDates`, `returnToActive`), `asset-write.ts` (`insertAsset`, `updateAsset`, `saveQuantity`), `unit-info-rules.ts` (`checkUnitInfo`, `unitInfoSet`), `headcount-data.ts` (`replaceHeadcountWeek`, `headcountHistory`), `roll-call-data.ts` (`saveRollCall`, `rollCallHistory`), `activity-data.ts` (`saveAttendance`), `drive-actions.ts` (`folderNameCheck`, `insertChildFolder`, `insertUploadedFile`, `systemChildrenOf`), `Drive.uploadBytes` | Phần luật và phần ghi cơ sở dữ liệu đã tách khỏi trang web để trang và công cụ AI cùng gọi; trang không đổi hành vi (test trang giữ nguyên). |
| Tải tệp qua AI | `preview_upload`, `confirm_upload`, `AI_UPLOAD_MAX` (`src/ai-upload.ts`) | AI gửi tệp nhỏ dạng base64 sau khi xem trước; tối đa `AI_UPLOAD_MAX` = 100 KB (đo bằng Node, PO cần đo lại trên gói thật trước khi nâng; ADR 0035). Quá hạn mức thì nhắn dùng trang thư mục trên web. Không công cụ nào đọc nội dung tệp. |
