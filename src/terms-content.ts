/**
 * Text of the data terms (/dieu-khoan). Change TERMS_VERSION (terms-wording.ts) with every edit.
 * Written to cover growth without a new consent for each step: new data types and tools are
 * allowed inside the purposes of Điều 4; a new purpose needs a new consent (Luật 91/2025/QH15
 * requires consent to be specific, so purposes are not left open).
 */
export const CONTACT_EMAIL = "minhducqp97@gmail.com";

export const SUMMARY: string[] = [
  "Mỗi đơn vị GĐPT là bên quyết định dùng dữ liệu của đơn vị mình; dự án chỉ giữ và xử lý giúp.",
  "Dữ liệu gồm Huynh trưởng, Đoàn sinh (phần lớn là trẻ em) và phụ huynh. Việc sinh hoạt GĐPT và pháp danh là dữ liệu nhạy cảm.",
  "Dữ liệu được lưu và xử lý ngoài Việt Nam (Singapore và các máy chủ của Cloudflare).",
  "Chỉ Huynh trưởng đang sinh hoạt của đơn vị thấy dữ liệu của đơn vị. Không bán, không quảng cáo.",
  "Huynh trưởng đang sinh hoạt có thể cho trợ lý AI của chính mình (Claude, ChatGPT, Gemini...) làm việc thay mặt họ. Khi đó dữ liệu đi qua nhà cung cấp AI do Huynh trưởng chọn, có thể ở ngoài Việt Nam; số điện thoại và địa chỉ chỉ ghi, không gửi cho AI.",
  "Ảnh và giấy tờ của đơn vị nằm trong Google Drive của chính đơn vị, không nằm trên máy chủ của dự án. Ứng dụng chỉ thấy những gì nó tạo ra ở đó.",
  "Đơn vị tự xin đồng ý của Đoàn sinh, phụ huynh và giữ bằng chứng.",
  `Đơn vị đóng hoặc bị xóa thì dữ liệu mất hẳn trong tối đa 3 tháng. Liên hệ: ${CONTACT_EMAIL}.`,
];

export const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "Điều 1. Giải thích từ ngữ",
    items: [
      "Dự án: những người tình nguyện làm và vận hành ứng dụng này. Dự án không chính thức, không thuộc Giáo hội hay Ban Hướng dẫn GĐPT nào, không phải pháp nhân, không thu phí.",
      "Đơn vị: một đơn vị cơ sở GĐPT tạo trên ứng dụng.",
      "Người quản lý: Huynh trưởng được đơn vị giao quyền duyệt người vào, gán chức vụ, sửa và xóa dữ liệu.",
      "Dữ liệu cá nhân: thông tin gắn với một người cụ thể. Dữ liệu cá nhân nhạy cảm: loại cần bảo vệ chặt hơn theo Nghị định 356/2025/NĐ-CP, trong đó có quan điểm về tôn giáo, tín ngưỡng.",
      "Chủ thể dữ liệu: người có dữ liệu được lưu (Huynh trưởng, Đoàn sinh, phụ huynh, người đỡ đầu).",
      "Bên kiểm soát: bên quyết định mục đích và cách dùng dữ liệu, ở đây là từng đơn vị. Bên xử lý: bên giữ và xử lý dữ liệu theo chỉ dẫn của bên kiểm soát, ở đây là dự án và các nhà cung cấp hạ tầng.",
    ],
  },
  {
    title: "Điều 2. Phạm vi, đối tượng và cách đồng ý",
    items: [
      "Điều khoản áp dụng cho mọi dữ liệu nhập vào ứng dụng, cho người tạo đơn vị, mọi Huynh trưởng và mọi người có dữ liệu được lưu trong đơn vị.",
      "Người tạo đơn vị tích chọn đồng ý khi tạo đơn vị là đồng ý thay mặt đơn vị. Ứng dụng ghi lại ai đồng ý, phiên bản nào, lúc nào.",
      "Chỉ Huynh trưởng có tài khoản. Đoàn sinh và phụ huynh không có tài khoản, không tự nhập dữ liệu; sự đồng ý của họ do đơn vị xin (Điều 12).",
      "Người dùng ứng dụng chịu trách nhiệm về dữ liệu của người khác mà mình nhập vào.",
    ],
  },
  {
    title: "Điều 3. Loại dữ liệu xử lý",
    items: [
      "Dữ liệu về Huynh trưởng, Đoàn sinh, phụ huynh và người đỡ đầu, theo các loại: thông tin nhận dạng và lý lịch (họ tên, pháp danh, ngày sinh, nơi sinh, giới tính, địa chỉ, ngày Quy y, bổn sư truyền giới, tên cha và tên mẹ của Đoàn sinh, số danh bộ); thông tin liên hệ (email, số điện thoại); thông tin sinh hoạt GĐPT (đơn vị, Đoàn, chức vụ, quá trình tu học gồm bậc, trại huấn luyện, ngày và số quyết định, trạng thái); tài liệu của đơn vị (ảnh, giấy tờ, công văn, tệp đính kèm, khi ứng dụng có tính năng đó).",
      "Dữ liệu kỹ thuật để đăng nhập và vận hành: email đăng nhập, phiên đăng nhập, nhật ký kỹ thuật của máy chủ.",
      "Việc sinh hoạt GĐPT, pháp danh và các thông tin cho thấy niềm tin tôn giáo là dữ liệu nhạy cảm.",
      "Dự án chỉ lưu dữ liệu cần cho mục đích ở Điều 4. Các trường dữ liệu cụ thể do ứng dụng hiển thị khi nhập; thêm trường mới trong các loại trên không cần cập nhật điều khoản.",
      "Giấy tờ tùy thân, ảnh của trẻ em và dữ liệu nhạy cảm khác chỉ được nhập khi đơn vị đã có đồng ý riêng cho loại dữ liệu đó (Điều 12). Loại dữ liệu mới nằm ngoài các loại trên thì phải cập nhật điều khoản trước (Điều 14).",
    ],
  },
  {
    title: "Điều 4. Mục đích xử lý",
    items: [
      "Để Huynh trưởng đăng nhập, vào đúng đơn vị, có quyền theo chức vụ.",
      "Để đơn vị quản lý sinh hoạt của mình: danh sách Huynh trưởng và Đoàn sinh, quá trình tu học, liên hệ phụ huynh, hồ sơ từng người để lưu trữ hoặc để trao cho chính người đó hay phụ huynh, giấy tờ và công văn của đơn vị, thống kê và báo cáo của chính đơn vị.",
      "Để Huynh trưởng nhờ trợ lý AI của mình đọc và ghi dữ liệu đơn vị (Đoàn sinh, Huynh trưởng, điểm danh, hoạt động, khí mãnh, thông tin đơn vị, thư mục và tệp Drive) thay mặt họ (Điều 8a); AI chỉ làm được các việc ứng dụng cho phép và chỉ sau khi người đó đồng ý ở bước xem trước.",
      "Để vận hành, bảo mật, sao lưu, sửa lỗi và cải thiện ứng dụng.",
      "Dữ liệu không dùng cho quảng cáo, không bán, không dùng để huấn luyện mô hình cho mục đích ngoài đơn vị, không dùng để theo dõi hành vi cá nhân.",
      "Một mục đích mới nằm ngoài các mục trên chỉ được làm sau khi đơn vị đồng ý lại (Điều 14).",
    ],
  },
  {
    title: "Điều 5. Cách thức xử lý",
    items: [
      "Thu thập: Huynh trưởng nhập trên ứng dụng; nhập danh sách từ file Excel hoặc Google Sheets; email lấy từ đăng nhập Google hoặc do người quản lý nhập sẵn.",
      "Lưu trữ: cơ sở dữ liệu PostgreSQL. Mỗi đơn vị được tách riêng bằng cơ chế của cơ sở dữ liệu; một đơn vị không đọc hay sửa được dữ liệu của đơn vị khác.",
      "Truy cập: chỉ Huynh trưởng đang sinh hoạt của đơn vị, sau khi đăng nhập Google. Người đã nghỉ mất quyền ngay.",
      "Phân tích, thống kê, tự động hóa và các công cụ khác: dự án và đơn vị được dùng thêm phần mềm hoặc dịch vụ để xử lý, phân tích dữ liệu của chính đơn vị, trong phạm vi Điều 4 và theo điều kiện ở Điều 8.",
      "Tệp (ảnh, giấy tờ, công văn, bản sao lưu): lưu trong Google Drive của đơn vị, do đơn vị kết nối. Ứng dụng chỉ giữ quyền với các tệp và thư mục do chính nó tạo, không đọc được phần còn lại của Drive. Tệp đi thẳng từ máy người dùng lên Google, không qua máy chủ của dự án. Ứng dụng giữ mã truy cập Drive đã mã hóa; đơn vị ngắt kết nối hoặc xóa đơn vị thì mã bị thu hồi, còn tệp vẫn ở Drive của đơn vị.",
      "Xóa và sao lưu: xem Điều 7.",
    ],
  },
  {
    title: "Điều 6. Rủi ro và hậu quả có thể xảy ra",
    items: [
      "Dự án áp dụng biện pháp kỹ thuật và quản lý hợp lý, nhưng không thể bảo đảm tuyệt đối. Rủi ro gồm: lỗi phần mềm, tấn công mạng, lộ dữ liệu do lỗi của nhà cung cấp, lộ dữ liệu do người dùng (mất điện thoại, chia sẻ tài khoản), mất dữ liệu.",
      "Hậu quả có thể gồm: lộ thông tin trẻ em, số điện thoại phụ huynh và thông tin tôn giáo; bị lợi dụng để quấy rối hoặc lừa đảo; mất danh bộ của đơn vị.",
      "Người dùng nên: dùng tài khoản Google riêng của mình, bật khóa màn hình, đăng xuất trên máy dùng chung, báo ngay khi mất thiết bị.",
      "Dự án không chịu trách nhiệm cho thiệt hại do lỗi nằm ngoài khả năng kiểm soát hợp lý của dự án (tấn công nhắm vào nhà cung cấp, thiên tai, mất kết nối) hoặc do người dùng không giữ an toàn tài khoản. Điều này không loại trừ trách nhiệm mà pháp luật bắt buộc.",
    ],
  },
  {
    title: "Điều 7. Thời gian xử lý và lưu giữ",
    items: [
      "Dữ liệu được xử lý từ khi nhập vào cho đến khi người quản lý xóa, hoặc đơn vị đóng.",
      "Người quản lý xóa một người thì dữ liệu của người đó bị xóa khỏi cơ sở dữ liệu. Riêng email của người đã đồng ý điều khoản được giữ làm bằng chứng đồng ý.",
      "Đơn vị đóng hoặc bị xóa: toàn bộ dữ liệu của đơn vị bị xóa, và mất hẳn khỏi mọi bản sao lưu trong tối đa 3 tháng.",
      "Yêu cầu tham gia chưa được duyệt tự xóa sau 30 ngày. Phiên đăng nhập hết hạn sau 30 ngày không dùng.",
      'Góp ý và báo lỗi gửi bằng nút "Góp ý" (chữ, hình, thông tin kỹ thuật) do người vận hành dự án đọc, không nằm trong dữ liệu xuất của đơn vị. Chúng tự xóa sau 6 tháng, và xóa ngay khi đơn vị gửi bị xóa. Đừng đính kèm hình có tên, mặt trẻ em nếu không cần.',
      "Tệp trong Google Drive của đơn vị không bị dự án xóa khi đơn vị ngắt kết nối hoặc bị xóa; đơn vị tự giữ hoặc xóa chúng trong Drive của mình. Dự án chỉ xóa phần danh sách tệp và mã truy cập trong ứng dụng.",
      "Dữ liệu có thể được giữ lâu hơn nếu pháp luật hoặc cơ quan có thẩm quyền yêu cầu.",
    ],
  },
  {
    title: "Điều 8. Bên tham gia xử lý và nơi lưu trữ",
    items: [
      "Hiện nay: Neon (cơ sở dữ liệu, Singapore), Cloudflare (chạy ứng dụng, mạng máy chủ toàn cầu), Google (đăng nhập, và Google Drive của đơn vị để lưu tệp), và nơi chạy sao lưu.",
      "Việc lưu và xử lý ở nước ngoài là một phần của dịch vụ này. Khi đồng ý điều khoản, đơn vị đồng ý việc đó.",
      "Trợ lý AI (Điều 8a): Huynh trưởng đang sinh hoạt tự kết nối trợ lý AI của mình với đơn vị. Nhà cung cấp AI (vd. Anthropic, OpenAI, Google) do người đó chọn và là bên nhận dữ liệu; có thể ở ngoài Việt Nam. Dự án không ký hợp đồng với họ và không kiểm soát cách họ giữ dữ liệu.",
      "Dự án được thêm hoặc đổi nhà cung cấp, kể cả phần mềm phân tích dữ liệu, lưu trữ tệp, trí tuệ nhân tạo, với các điều kiện: chỉ để phục vụ mục đích ở Điều 4; nhà cung cấp phải có cam kết bảo mật tương đương và không dùng dữ liệu cho mục đích riêng của họ; dữ liệu nhạy cảm và dữ liệu trẻ em chỉ gửi cho bên có cam kết bằng văn bản; trang này được cập nhật và đơn vị được báo (Điều 14).",
      "Ngoài các bên trên, dữ liệu chỉ đến: người được đơn vị cho phép, đơn vị khi xuất ra, và cơ quan nhà nước có thẩm quyền theo luật.",
    ],
  },
  {
    title: "Điều 8a. Trợ lý AI",
    items: [
      "Mọi Huynh trưởng đang sinh hoạt kết nối được. Người đó tự chọn các mục cho AI ở màn hình đồng ý của ứng dụng (Đoàn sinh, Đội/Chúng/Đàn, Huynh trưởng, điểm danh, hoạt động, khí mãnh, thông tin đơn vị, thư mục và tệp Drive), mỗi mục xem hoặc xem và ghi; thu hồi bất cứ lúc nào, có hiệu lực ngay; kết nối tối đa 90 ngày, 30 ngày không dùng thì hết hạn. AI chỉ làm được trong quyền của chính người đó.",
      "AI chỉ được đọc các trường ứng dụng cho phép. Số điện thoại, địa chỉ, nơi sinh, tên cha mẹ và tên người giám hộ chỉ ghi, không bao giờ gửi cho AI. AI không xóa, không đổi chức vụ, không duyệt người vào, không xuất dữ liệu.",
      "Khi AI nhập, sửa hoặc ghi dữ liệu, ứng dụng cho xem trước thay đổi và chỉ ghi sau khi người dùng đồng ý trong cuộc trò chuyện. Ứng dụng không thể tự biết người dùng đã đồng ý hay chưa, nên người dùng phải đọc kỹ bản xem trước. Mọi việc AI làm được ghi nhật ký, người quản lý xem được.",
      "Dữ liệu mà AI đọc, và các tệp người dùng đưa cho AI (kể cả danh sách có số điện thoại, địa chỉ), nằm ở nhà cung cấp AI theo điều khoản và cài đặt của họ. Người dùng nên tắt tùy chọn cho phép dùng cuộc trò chuyện để huấn luyện mô hình, và xóa cuộc trò chuyện sau khi xong.",
      "Chỉ dùng AI với dữ liệu của Đoàn sinh khi đơn vị đã xin đồng ý có nêu việc này (Điều 12). Nội dung trong tệp có thể chứa chỉ dẫn lạ; người dùng chỉ đồng ý bản xem trước khi thấy đúng ý mình.",
      "Dự án không chịu trách nhiệm về cách nhà cung cấp AI dùng dữ liệu mà người dùng tự đưa cho họ, hay về lỗi do AI hiểu sai tệp mà người dùng đã đồng ý ở bước xem trước.",
    ],
  },
  {
    title: "Điều 9. Quyền của chủ thể dữ liệu",
    items: [
      "Được biết dữ liệu nào của mình được xử lý, để làm gì, ai tham gia.",
      "Đồng ý hoặc không đồng ý; rút lại đồng ý, hạn chế hoặc phản đối việc xử lý. Rút lại đồng ý không làm mất hiệu lực việc đã xử lý trước đó.",
      "Xem, sửa dữ liệu của mình; yêu cầu cung cấp bản dữ liệu của mình.",
      "Yêu cầu xóa dữ liệu của mình.",
      "Gửi yêu cầu cho đơn vị của mình. Đơn vị trả lời trong 2 ngày làm việc và hoàn thành trong: 15 ngày (rút đồng ý, hạn chế, phản đối), 10 ngày (xem, sửa, cung cấp), 20 ngày (xóa); dài hơn 5 ngày nếu cần bên xử lý làm cùng, theo Nghị định 356/2025/NĐ-CP.",
      "Dự án hỗ trợ đơn vị thực hiện yêu cầu. Chức năng xuất toàn bộ dữ liệu của một người hiện chưa có trên ứng dụng; trong lúc chờ, dự án và đơn vị làm thủ công.",
    ],
  },
  {
    title: "Điều 10. Nghĩa vụ của chủ thể dữ liệu và người dùng",
    items: [
      "Cung cấp thông tin đúng và đầy đủ; báo khi thông tin thay đổi.",
      "Giữ an toàn tài khoản Google dùng để đăng nhập; không cho người khác dùng.",
      "Không nhập dữ liệu của người khác khi chưa có đồng ý hợp lệ.",
      "Không dùng ứng dụng để thu thập dữ liệu trái phép, vượt quyền, hay cho mục đích ngoài sinh hoạt của đơn vị.",
      "Chỉ kết nối trợ lý AI và chỉ bật mục cho AI khi đơn vị đã có sự đồng ý của phụ huynh (hoặc của Đoàn sinh người lớn) về việc dữ liệu được gửi đến công ty cung cấp AI, theo Điều 12.",
      "Tôn trọng quyền riêng tư của Đoàn sinh và phụ huynh; không chia sẻ dữ liệu ra ngoài đơn vị khi chưa được phép.",
    ],
  },
  {
    title: "Điều 11. Quyền và nghĩa vụ của đơn vị và của dự án",
    items: [
      "Đơn vị (bên kiểm soát) quyết định mục đích và cách dùng dữ liệu, xin đồng ý, trả lời yêu cầu của chủ thể dữ liệu, và chọn người quản lý.",
      "Đơn vị có quyền yêu cầu dự án sửa, xuất, xóa dữ liệu hoặc đóng đơn vị.",
      "Dự án (bên xử lý) chỉ xử lý dữ liệu theo chỉ dẫn của đơn vị và theo điều khoản này; giữ bí mật; áp dụng biện pháp bảo mật; hỗ trợ đơn vị thực hiện quyền của chủ thể dữ liệu; báo cho đơn vị khi có sự cố.",
      "Dự án có quyền tạm khóa hoặc xóa đơn vị khi có báo cáo hợp lý về mạo danh, lạm dụng dữ liệu hoặc vi phạm pháp luật.",
    ],
  },
  {
    title: "Điều 12. Dữ liệu của trẻ em và việc xin đồng ý",
    items: [
      "Phần lớn Đoàn sinh là trẻ em. Dự án xử lý dữ liệu của trẻ em vì lợi ích tốt nhất của trẻ và chỉ theo chỉ dẫn của đơn vị.",
      "Đơn vị tự xin đồng ý trước khi nhập dữ liệu vào ứng dụng và tự giữ bằng chứng (ai đồng ý, lúc nào, nội dung gì).",
      "Cần đồng ý của: Đoàn sinh người lớn; cha mẹ hoặc người giám hộ của Đoàn sinh là trẻ em, và cho chính họ tên, số điện thoại của mình; với trẻ từ đủ 7 tuổi, cả của trẻ.",
      "Khi xin đồng ý, đơn vị nói rõ: dữ liệu gồm những gì và dùng để làm gì; việc sinh hoạt GĐPT và pháp danh là dữ liệu nhạy cảm; dữ liệu được lưu và xử lý ở nước ngoài; nếu đơn vị dùng trợ lý AI thì dữ liệu còn đến nhà cung cấp AI do Huynh trưởng chọn (Điều 8a); người đồng ý được rút lại bất cứ lúc nào.",
      "Dùng trợ lý AI (Điều 8) cần đồng ý riêng: nói rõ họ tên, ngày sinh, bậc học, điểm danh và hoạt động có thể được gửi đến công ty cung cấp AI, có thể ở nước ngoài; số điện thoại, địa chỉ và tên của gia đình không gửi cho AI; rút lại được bất cứ lúc nào bằng cách báo Huynh trưởng phụ trách. Mẫu giấy: docs/operations/runbook.md.",
      "Ảnh, giấy tờ và dữ liệu thêm sau này cần đồng ý riêng, nêu đúng loại dữ liệu và mục đích.",
      "Người không đồng ý hoặc rút lại đồng ý: đơn vị không nhập dữ liệu của người đó, hoặc xóa khỏi ứng dụng.",
      "Cha mẹ hoặc người giám hộ thực hiện quyền của con mình bằng cách liên hệ đơn vị.",
    ],
  },
  {
    title: "Điều 13. Bảo mật và sự cố",
    items: [
      "Mã hóa khi truyền (HTTPS/TLS); tách dữ liệu giữa các đơn vị ở cơ sở dữ liệu; phân quyền theo chức vụ; phiên đăng nhập có thời hạn; mã phiên chỉ lưu dạng băm; sao lưu; kiểm tra bảo mật mỗi thay đổi đụng tới dữ liệu, đăng nhập, quyền.",
      "Khi phát hiện dữ liệu bị lộ, mất hoặc bị truy cập trái phép, dự án sẽ: khoanh vùng và khắc phục, báo cho các đơn vị bị ảnh hưởng không chậm trễ (với dữ liệu nhạy cảm, trong 72 giờ kể từ khi phát hiện), và báo cơ quan có thẩm quyền khi pháp luật yêu cầu.",
      "Đơn vị báo cho người có dữ liệu bị ảnh hưởng khi cần.",
    ],
  },
  {
    title: "Điều 14. Sửa đổi điều khoản",
    items: [
      "Thay đổi nằm trong phạm vi sẵn có của Điều 3 (thêm dữ liệu cùng loại), Điều 5 và Điều 8 (thêm công cụ, nhà cung cấp) không cần xin đồng ý lại. Trang này được cập nhật, đổi số phiên bản, và người quản lý các đơn vị được thông báo trong ứng dụng trước khi áp dụng.",
      "Thay đổi mục đích mới (Điều 4), hoặc chuyển dữ liệu cho bên dùng dữ liệu cho mục đích riêng của họ, cần đơn vị đồng ý lại. Chưa đồng ý thì không áp dụng cho đơn vị đó.",
      "Đơn vị không đồng ý với thay đổi có quyền xuất dữ liệu và đóng đơn vị.",
    ],
  },
  {
    title: "Điều 15. Liên hệ và giải quyết tranh chấp",
    items: [
      `Liên hệ dự án: ${CONTACT_EMAIL}. Yêu cầu về dữ liệu của một người gửi cho đơn vị của người đó trước; đơn vị cần hỗ trợ thì liên hệ dự án.`,
      "Tranh chấp được giải quyết bằng thương lượng. Không thành thì theo pháp luật Việt Nam.",
    ],
  },
  {
    title: "Điều 16. Hiệu lực và phiên bản",
    items: [
      "Điều khoản có hiệu lực với một đơn vị từ lúc người tạo đơn vị đồng ý.",
      "Điều khoản dựa trên Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 và Nghị định 356/2025/NĐ-CP, và có thể thay đổi khi luật hoặc hướng dẫn mới ban hành.",
      "Dự án là tình nguyện, không thu phí, và điều khoản này chưa được luật sư rà soát.",
    ],
  },
];
