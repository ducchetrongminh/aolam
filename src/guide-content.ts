// Content of the user guide (spec 010). One entry per article, in reading order. Adding an article
// is one entry here: the index, the previous/next links, the search and the tests read this list.
// A spec that changes a screen must change its article too (glossary: "Hướng dẫn sử dụng").
// Inline text: **bold** and [label](/path). Paths must be existing routes (test/guide.test.ts).

/** Names from docs/domain/actors.md (test/guide.test.ts checks every one is there). */
export type ActorLabel =
  | "Ban Thường vụ" // Gia trưởng, Liên Đoàn trưởng, Liên Đoàn phó, Thư ký, Thủ quỹ
  | "Đoàn trưởng"
  | "Đoàn phó"
  | "Huynh trưởng khác"
  | "Quản trị viên";

export type GuideImage = {
  file: string; // under public/img/huong-dan/
  alt: string;
  width: number;
  height: number;
  caption: string;
};

export type GuideArticle = {
  slug: string;
  title: string;
  summary: string;
  /** "all": every Huynh trưởng đang sinh hoạt of the unit can do it. */
  who: "all" | readonly ActorLabel[];
  /** Numbered steps. */
  steps: readonly string[];
  /** Shown after the steps. */
  images?: readonly GuideImage[];
  faq?: readonly { q: string; a: string }[];
  notes?: readonly string[];
};

const MANAGERS: readonly ActorLabel[] = ["Ban Thường vụ", "Quản trị viên"];

export const GUIDE: readonly GuideArticle[] = [
  {
    slug: "bat-dau",
    title: "Bắt đầu",
    summary: "Đăng nhập, tạo đơn vị hoặc vào đơn vị bằng link mời.",
    who: "all",
    steps: [
      "Mở [trang đăng nhập](/dang-nhap/google) và bấm **Đăng nhập bằng Google**.",
      "Đơn vị chưa có trong Áo Lam: bấm [Tạo đơn vị mới](/tao-don-vi), điền tên đơn vị, chùa, địa chỉ rồi bấm **Tiếp tục** qua từng bước. Người tạo đơn vị là Quản trị viên đầu tiên.",
      "Đơn vị đã có: mở link do Huynh trưởng khác gửi (thường qua Zalo). Email của anh chị đã được người quản lý ghi sẵn thì vào ngay, chưa thì chờ người quản lý duyệt.",
      "Lần sau, đăng nhập rồi bấm **Đơn vị** ở thanh trên để chọn đơn vị.",
    ],
    notes: [
      "Chỉ Huynh trưởng đang sinh hoạt đăng nhập được. Đoàn sinh và phụ huynh không cần tài khoản.",
    ],
  },
  {
    slug: "huynh-truong",
    title: "Huynh trưởng",
    summary: "Mời, duyệt người xin vào, gán chức vụ, phụ trách Đoàn.",
    who: MANAGERS,
    steps: [
      "Vào đơn vị, bấm **Quản lý đơn vị**, rồi **Mời Huynh trưởng**. Bấm **Sao chép** hoặc **Chia sẻ** để gửi link đơn vị cho anh chị em.",
      "Muốn ai đó vào thẳng, không chờ duyệt: ở mục **Cho vào thẳng**, nhập email Google của người đó rồi bấm **Thêm**.",
      "Người xin vào bằng link sẽ hiện ở **Đang chờ duyệt**. Bấm **Duyệt** hoặc **Từ chối**.",
      "Bấm **Huynh trưởng**, chọn một người, bấm **Thêm chức vụ** để gán chức vụ (Gia trưởng, Thư ký, Đoàn trưởng...).",
      "Muốn giao tạm một Đoàn cho người không phải Đoàn trưởng, Đoàn phó: mở người đó, chọn Đoàn phụ trách.",
      "Link bị lộ: ở trang **Mời Huynh trưởng** bấm **Đổi link**. Link cũ sẽ không mở được nữa.",
    ],
    faq: [
      {
        q: "Anh chị không thấy nút Mời Huynh trưởng?",
        a: "Chỉ người quản lý (Ban Thường vụ, Quản trị viên) mới có. Nhờ Gia trưởng hoặc Thư ký của đơn vị.",
      },
    ],
  },
  {
    slug: "doan-sinh",
    title: "Đoàn sinh",
    summary: "Xem, thêm, sửa, chuyển Đoàn, đổi trạng thái.",
    who: "all",
    steps: [
      "Vào đơn vị, bấm **Đoàn sinh** để xem danh sách theo Đoàn, Đội, Chúng, Đàn.",
      "Thêm một em: bấm **Thêm**, chọn Đoàn cho em, điền họ tên, ngày sinh, giới tính rồi lưu.",
      "Sửa thông tin hoặc ghi quá trình tu học (bậc, trại): bấm tên em, chọn mục cần sửa rồi bấm **Lưu**.",
      "Chuyển Đoàn: mở em đó, bấm **Chuyển Đoàn**, chọn Đoàn mới. Chỉ chuyển sang Đoàn cùng giới tính hoặc Đoàn Chung.",
      "Em nghỉ hoặc chuyển đi: đổi **Trạng thái** thành Đã nghỉ hoặc Đã chuyển đi. Hồ sơ em vẫn được giữ.",
    ],
    notes: [
      "Xem danh sách thì Huynh trưởng nào cũng được. Sửa, thêm, chuyển Đoàn thì cần là người quản lý hoặc Đoàn trưởng, Đoàn phó của Đoàn đó.",
    ],
  },
  {
    slug: "ho-so",
    title: "Hồ sơ và số danh bộ",
    summary: "Ghi lý lịch, tu học, số danh bộ; xuất hồ sơ ra PDF hoặc Word.",
    who: "all",
    steps: [
      "Mở một Đoàn sinh hoặc Huynh trưởng, bấm nút sửa trên trang của người đó. Điền thêm những gì có: nơi sinh, địa chỉ, ngày Quy y, Bổn sư truyền giới, tên cha, tên mẹ, số danh bộ BHD. Chưa biết thì để trống, ô nào cũng không bắt buộc.",
      "Ghi bậc và trại đã học: ở mục **Quá trình tu học** bấm **Sửa**, điền ngày và số quyết định cho từng bậc, từng trại. Huynh trưởng ghi được cả bậc Kiên, Trì, Định, Lực và các trại Huynh trưởng.",
      "Số danh bộ Gia đình tự điền khi người đó có ngày phát nguyện, không bao giờ trùng, và sửa tay được. Người quản lý đặt dạng số ở **Thông tin đơn vị**, mục **Số danh bộ Gia đình** (tiền tố, số chữ số, số kế tiếp), rồi bấm **Cập nhật định dạng**.",
      "Người đã phát nguyện mà chưa có số: người quản lý bấm **Điền số danh bộ cho người chưa có**, xem số người sẽ được điền rồi xác nhận.",
      "Xuất hồ sơ: mở người đó, bấm **Xuất hồ sơ**, đọc lưu ý, bấm **Tải tệp PDF** (để in, gửi) hoặc **Tải tệp Word** (để sửa trước khi in). Tệp là một trang A4. Chỗ chưa có thông tin để đường chấm trống, in ra viết tay thêm được.",
    ],
    images: [
      {
        file: "xuat-ho-so.jpg",
        alt: "Màn hình xuất hồ sơ của một Đoàn sinh, có lưu ý về dữ liệu cá nhân và các nút tải tệp PDF, Word",
        width: 400,
        height: 700,
        caption: "Màn hình xuất hồ sơ (dữ liệu giả).",
      },
      {
        file: "so-danh-bo.jpg",
        alt: "Mục số danh bộ Gia đình trong thông tin đơn vị, với tiền tố, số chữ số và số kế tiếp",
        width: 368,
        height: 760,
        caption: "Đặt dạng số danh bộ trong Thông tin đơn vị (dữ liệu giả).",
      },
    ],
    notes: [
      "Hồ sơ Đoàn sinh thì Huynh trưởng nào cũng xuất được. Hồ sơ Huynh trưởng thì người quản lý hoặc chính người đó xuất được.",
      "Tệp có thông tin cá nhân. Chỉ đưa cho chính người đó hoặc phụ huynh, đừng đăng lên Zalo chung.",
    ],
  },
  {
    slug: "nhap-excel",
    title: "Nhập danh sách từ Excel",
    summary: "Đưa danh sách có sẵn vào, khỏi gõ từng em.",
    who: MANAGERS,
    steps: [
      "Tạo trước các Đoàn của đơn vị (bấm **Quản lý đơn vị**, rồi **Đoàn / Đội / Chúng / Đàn**). File nhập chỉ ghi tên Đoàn đã có.",
      "Vào đơn vị, bấm **Quản lý đơn vị**, rồi **Nhập Đoàn sinh từ file**, rồi bấm **Tải file mẫu**.",
      'Mở file mẫu bằng Excel hoặc Google Sheets, chép danh sách vào đúng các cột. Không đổi tên cột. Cột có chữ "Có" là bắt buộc.',
      "Dùng Google Sheets: chọn **Tệp**, **Tải xuống**, dạng .xlsx hoặc .csv.",
      "Bấm **Chọn file**, chọn file vừa điền, bấm **Xem trước**.",
      "Xem từng dòng: dòng sẽ thêm, dòng đã có (bỏ qua), dòng lỗi và lý do. Sửa lỗi trong file rồi bấm **Nhập file khác**.",
      "Hết lỗi, bấm nút **Thêm ... Đoàn sinh**. Đội, Chúng, Đàn chưa có sẽ được tạo luôn.",
    ],
    images: [
      {
        file: "nhap-excel-xem-truoc.jpg",
        alt: "Màn hình xem trước khi nhập: 3 Đoàn sinh sẽ thêm, 0 lỗi, với tên giả",
        width: 400,
        height: 700,
        caption: "Màn hình xem trước (dữ liệu giả): 3 em sẽ thêm, không có lỗi.",
      },
    ],
    notes: ["Nhập nhiều lần được. Người đã có trong Áo Lam sẽ được bỏ qua, không bị thêm hai lần."],
  },
  {
    slug: "sinh-hoat",
    title: "Sinh hoạt hằng tuần",
    summary: "Đặt ngày sinh hoạt, ghi sĩ số, điểm danh.",
    who: "all",
    steps: [
      "Người quản lý đặt ngày sinh hoạt: vào đơn vị, bấm **Quản lý đơn vị**, rồi **Thông tin đơn vị**, chọn **Ngày sinh hoạt hằng tuần** (mặc định Chủ nhật).",
      "Ghi sĩ số gia đình (Huynh trưởng trực): bấm **Sĩ số đơn vị**, bấm **Ghi sĩ số tuần này**, nhập số của từng Đoàn và của Ban Thường vụ, bấm **Lưu**.",
      "Điểm danh: bấm **Điểm danh**, chọn Đoàn mình phụ trách.",
      "Chạm vào ô cạnh tên từng em để chọn Có mặt, Vắng có phép, Vắng không phép. Em có mặt cả thì bấm **Tất cả có mặt** cho nhanh.",
      "Bấm **Lưu**. Muốn xem các tuần trước, bấm **Lịch sử điểm danh**.",
    ],
    images: [
      {
        file: "diem-danh.jpg",
        alt: "Màn hình điểm danh một Đoàn trên điện thoại, tên Đoàn sinh là tên giả",
        width: 400,
        height: 700,
        caption: "Màn hình điểm danh (dữ liệu giả) trên điện thoại.",
      },
    ],
    notes: [
      "Mỗi tuần một buổi. Điểm danh được Đoàn trưởng, Đoàn phó của Đoàn đó và người quản lý. Huynh trưởng khác chỉ xem.",
    ],
  },
  {
    slug: "tro-ly-ai",
    title: "Dùng trợ lý AI",
    summary:
      "Cho Claude, ChatGPT hoặc Gemini làm việc giúp anh chị: xem danh sách, điểm danh, hoạt động, khí mãnh.",
    who: "all",
    steps: [
      "Vào đơn vị, bấm **Quản lý đơn vị**, rồi **Kết nối AI**. Chép địa chỉ ở bước 1.",
      "Trong ứng dụng AI, thêm kết nối tùy chỉnh và dán địa chỉ đó. Đăng nhập Google, chọn đơn vị.",
      "Ở màn hình đồng ý, chọn cho từng mục việc: **Tắt**, **Chỉ đọc** hoặc **Đọc và ghi**. Mặc định tắt hết; phải bật ít nhất một mục mới bấm được **Đồng ý kết nối**.",
      'Nhờ AI làm việc, ví dụ: "ghi sĩ số tuần này", "tạo hoạt động cắm trại, điểm danh 12 em này". Việc ghi luôn có bản xem trước; anh chị xác nhận trong chat thì AI mới ghi.',
      "Muốn dừng: vào **Kết nối AI**, bấm **Thu hồi**. Có hiệu lực ngay.",
    ],
    faq: [
      {
        q: "AI làm được nhiều hơn tôi không?",
        a: "Không. AI chỉ làm được việc mà chính anh chị làm được trên Áo Lam. Đoàn trưởng chỉ sửa được Đoàn mình phụ trách.",
      },
      {
        q: "AI đọc được số điện thoại, địa chỉ của em không?",
        a: "Không. Số điện thoại, địa chỉ, tên phụ huynh, nơi sinh chỉ ghi được, không đọc lại được. AI thấy tên, ngày sinh, bậc, điểm danh, hoạt động.",
      },
      {
        q: "AI có xóa được không?",
        a: "Không. AI không xóa, không đổi chức vụ, không duyệt người vào, không xuất dữ liệu, không đổi kết nối.",
      },
      {
        q: "Dòng có chữ Do AI là gì?",
        a: "Là dòng AI vừa tạo hoặc sửa trong 30 ngày qua (sau khi một Huynh trưởng xác nhận). Mục **Kết nối AI** có nhật ký AI đã làm gì.",
      },
    ],
    notes: [
      "Dữ liệu AI đọc sẽ đến công ty cung cấp AI đó, có thể ở nước ngoài. Chỉ bật mục việc anh chị cần, và nhớ có sự đồng ý của phụ huynh theo mẫu của đơn vị.",
    ],
  },
  {
    slug: "xuat-va-xoa-du-lieu",
    title: "Xuất và xóa dữ liệu",
    summary: "Tải dữ liệu đơn vị về máy; xóa đơn vị.",
    who: MANAGERS,
    steps: [
      "Tải dữ liệu: vào **Quản lý đơn vị**, bấm **Xuất dữ liệu đơn vị**, rồi bấm **Tải tệp Excel**. Tệp có ba trang: Đơn vị, Đoàn sinh, Huynh trưởng.",
      "Giữ tệp cẩn thận. Tệp có thông tin cá nhân của các em, đừng đăng lên Zalo chung.",
      "Xóa đơn vị: vào **Quản lý đơn vị**, bấm **Xóa đơn vị**, đọc kỹ rồi bấm **Tiếp tục xóa**, gõ lại đúng tên đơn vị để xác nhận.",
      "Đơn vị chờ 7 ngày rồi mới bị xóa thật. Trong 7 ngày đó, người quản lý bấm **Hủy xóa** thì đơn vị dùng lại như cũ.",
    ],
    notes: ["Xóa thật là vĩnh viễn. Hãy tải dữ liệu về trước khi xóa."],
  },
  {
    slug: "tro-ly-ai",
    title: "Dùng trợ lý AI",
    summary: "Cho trợ lý AI của mình nhập và sửa danh sách giúp.",
    who: MANAGERS,
    steps: [
      "Trước hết, đơn vị đã xin đồng ý của phụ huynh có nói rõ việc dùng trợ lý AI. Chưa có thì chưa dùng với dữ liệu thật.",
      "Vào **Quản lý đơn vị**, bấm **Kết nối AI**, chọn Claude, ChatGPT hoặc Gemini và làm theo hướng dẫn: dán địa chỉ vào AI, đăng nhập, chọn đơn vị rồi bấm đồng ý.",
      'Trong AI, nói việc cần làm, vd. "nhập danh sách Đoàn sinh trong file này". AI cho xem trước. Đọc kỹ rồi mới bảo AI xác nhận; không đúng thì bảo AI sửa lại.',
      "Xong việc, vào lại **Kết nối AI** xem nhật ký, và bấm **Thu hồi** nếu không dùng nữa.",
    ],
    faq: [
      {
        q: "AI thấy những gì?",
        a: "Chỉ các thông tin cơ bản của Đoàn sinh. Số điện thoại phụ huynh và địa chỉ AI không đọc được, chỉ ghi được. Dữ liệu anh chị đưa cho AI (file, tin nhắn) nằm ở nhà cung cấp AI, có thể ở nước ngoài. Nên tắt tùy chọn dùng cuộc trò chuyện để huấn luyện AI. Đọc [điều khoản](/dieu-khoan), Điều 8a.",
      },
      {
        q: "AI có xóa được dữ liệu không?",
        a: "Không. AI chỉ nhập thêm và sửa, và chỉ sau khi anh chị đồng ý bản xem trước.",
      },
    ],
  },
  {
    slug: "gop-y-bao-loi",
    title: "Góp ý, báo lỗi",
    summary: "Gửi ý kiến hoặc báo chỗ bị lỗi cho người vận hành.",
    who: "all",
    steps: [
      "Bấm **Khác** ở thanh trên, rồi bấm **Góp ý**.",
      "Chọn **Góp ý** hoặc **Báo lỗi**, viết vài dòng. Có thể đính kèm hình chụp màn hình.",
      "Báo lỗi: ứng dụng tự kèm thông tin kỹ thuật (trình duyệt, trang đang mở). Anh chị xem được trước khi gửi. Không kèm dữ liệu của các em.",
      'Bấm gửi. Thấy chữ "Đã gửi, cảm ơn" là xong.',
    ],
  },
  {
    slug: "hoi-dap",
    title: "Hỏi đáp",
    summary: "Những câu hay gặp.",
    who: "all",
    steps: ["Đọc các câu hỏi bên dưới. Không thấy câu mình cần thì [gửi góp ý](/gop-y)."],
    faq: [
      {
        q: "Ai xem được dữ liệu đơn vị mình?",
        a: "Chỉ Huynh trưởng của đơn vị. Đơn vị khác không xem được. Đọc thêm ở [điều khoản về dữ liệu](/dieu-khoan).",
      },
      {
        q: "Đoàn sinh hoặc phụ huynh có đăng nhập được không?",
        a: "Không. Các em và quý phụ huynh không cần tài khoản.",
      },
      {
        q: "Anh chị đã mở link mà chưa vào được đơn vị?",
        a: "Email Google của anh chị chưa được người quản lý ghi sẵn nên đang chờ duyệt. Nhờ Gia trưởng hoặc Thư ký duyệt.",
      },
      {
        q: "Nhập từ Excel báo lỗi?",
        a: "Xem lý do ở từng dòng lỗi trên màn hình xem trước, sửa trong file rồi nhập lại. Xem bài [Nhập danh sách từ Excel](/huong-dan/nhap-excel).",
      },
      {
        q: "Áo Lam có phải của Gia Đình Phật Tử không?",
        a: "Không. Áo Lam là dự án cộng đồng, không phải sản phẩm chính thức.",
      },
    ],
  },
];
