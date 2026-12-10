import { Hono } from "hono";
import type { AppEnv } from "./auth";
import { btnPrimary, Layout, PageTitle } from "./layout";
import { TERMS_VERSION } from "./terms-wording";

export const termsRoutes = new Hono<AppEnv>();

// Public: a legal document must be readable before logging in (PO, 07/12/2026). The unit records
// who accepted which version (TERMS_VERSION); change the version whenever the text changes.
const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "1. Ai làm gì",
    items: [
      "Mỗi đơn vị GĐPT dùng ứng dụng là bên quyết định dùng dữ liệu của đơn vị mình để làm gì. Dự án chỉ giữ và xử lý dữ liệu đó giúp đơn vị, không dùng cho việc riêng.",
      "Người tạo đơn vị đồng ý các điều khoản này thay mặt đơn vị và chịu trách nhiệm về dữ liệu nhập vào.",
      "Chỉ Huynh trưởng có tài khoản. Đoàn sinh và phụ huynh không có tài khoản, nên không tự đăng nhập hay tự nhập dữ liệu.",
    ],
  },
  {
    title: "2. Dữ liệu được lưu",
    items: [
      "Huynh trưởng: họ tên, pháp danh, email Google, trạng thái, chức vụ, Đoàn phụ trách.",
      "Đoàn sinh (phần lớn là trẻ em): họ tên, pháp danh, ngày sinh, giới tính, Đoàn, Đội/Chúng/Đàn, ngày gia nhập, ngày phát nguyện, trạng thái, bậc học, trại huấn luyện.",
      "Phụ huynh hoặc người đỡ đầu: họ tên, số điện thoại.",
      "Việc sinh hoạt GĐPT và pháp danh cho thấy niềm tin tôn giáo, nên được coi là dữ liệu nhạy cảm và cần giữ kín.",
      "Không lưu: ảnh, địa chỉ nhà, trường học, số giấy tờ tùy thân, ảnh hay tên tài khoản Google.",
    ],
  },
  {
    title: "3. Dùng để làm gì",
    items: [
      "Chỉ để Huynh trưởng đăng nhập, vào đúng đơn vị, và quản lý danh sách Đoàn sinh của đơn vị. Không bán, không quảng cáo, không phân tích hành vi.",
      "Dữ liệu không được đưa cho cá nhân hay tổ chức bên ngoài, trừ khi: được nêu trong điều khoản này, đơn vị tự quyết định xuất ra, hoặc pháp luật yêu cầu.",
    ],
  },
  {
    title: "4. Ai thấy dữ liệu",
    items: [
      "Chỉ Huynh trưởng đang sinh hoạt của đơn vị, sau khi đăng nhập. Đơn vị này không thấy dữ liệu của đơn vị khác.",
      "Người vận hành kỹ thuật của dự án không có tài khoản trong đơn vị nào, nhưng có thể truy cập cơ sở dữ liệu để bảo trì, sao lưu và khắc phục sự cố.",
    ],
  },
  {
    title: "5. Lưu ở đâu",
    items: [
      "Dữ liệu được lưu và xử lý ngoài Việt Nam: cơ sở dữ liệu tại Neon (Singapore), ứng dụng chạy trên Cloudflare, đăng nhập qua Google. Có bản sao lưu.",
      "Khi đồng ý điều khoản này, đơn vị đồng ý việc lưu và xử lý ở nước ngoài như trên. Nếu thêm bên xử lý hạ tầng mới, điều khoản này sẽ được cập nhật.",
    ],
  },
  {
    title: "6. Đồng ý của Đoàn sinh và phụ huynh",
    items: [
      "Đơn vị tự xin đồng ý trước khi nhập dữ liệu vào ứng dụng, và tự giữ bằng chứng (ai đồng ý, lúc nào, nội dung gì). Dự án không làm việc này thay đơn vị.",
      "Cần xin đồng ý của: Đoàn sinh người lớn; cha mẹ hoặc người giám hộ của Đoàn sinh là trẻ em, và cho chính họ tên, số điện thoại của mình; với trẻ từ đủ 7 tuổi, cả của trẻ.",
      "Khi xin đồng ý, đơn vị cần nói rõ: dữ liệu gồm những gì và dùng để làm gì; việc sinh hoạt GĐPT và pháp danh là dữ liệu nhạy cảm; dữ liệu được lưu ở nước ngoài; được rút lại đồng ý bất cứ lúc nào.",
      "Nếu một người rút lại đồng ý hoặc không đồng ý thì đơn vị không nên nhập dữ liệu của người đó, hoặc phải xóa khỏi ứng dụng.",
    ],
  },
  {
    title: "7. Sửa, xóa, rút lại đồng ý",
    items: [
      "Người quản lý của đơn vị sửa dữ liệu, đánh dấu nghỉ hoặc xóa từng người. Dữ liệu đã xóa vẫn có thể còn trong bản sao lưu một thời gian ngắn rồi mất hẳn.",
      "Yêu cầu xem, sửa, xóa dữ liệu hoặc rút lại đồng ý: gửi cho đơn vị của người đó. Đơn vị cần trả lời trong 2 ngày làm việc và hoàn thành trong 10 ngày (xem, sửa), 15 ngày (rút đồng ý), 20 ngày (xóa) theo Nghị định 356/2025/NĐ-CP.",
      "Chức năng xuất toàn bộ dữ liệu của một người và xóa cả đơn vị đã có Đoàn sinh hiện chưa có; đơn vị xử lý thủ công trong lúc chờ.",
      "Dữ liệu còn trong bản sao lưu sau khi xóa sẽ mất khi bản sao lưu hết hạn. Đơn vị không dùng nữa thì xóa Huynh trưởng và Đoàn sinh trong ứng dụng.",
      "Yêu cầu tham gia chưa được duyệt tự xóa sau 30 ngày.",
    ],
  },
  {
    title: "8. Liên hệ",
    items: [
      "Câu hỏi về điều khoản này, hoặc báo lỗi bảo mật: minhducqp97@gmail.com. Yêu cầu về dữ liệu của một người vẫn gửi cho đơn vị của người đó trước.",
    ],
  },
  {
    title: "9. Sự cố và thay đổi",
    items: [
      "Nếu dữ liệu bị lộ, dự án sẽ báo cho các đơn vị bị ảnh hưởng.",
      "Khi điều khoản đổi, đơn vị được báo để đồng ý lại.",
      "Đây là dự án tình nguyện, không thu phí, và chưa có luật sư rà soát. Dự án cố gắng bảo vệ dữ liệu nhưng không cam kết bồi thường.",
    ],
  },
];
termsRoutes.get("/dieu-khoan", (c) => {
  // The consent step opens this page in a new tab; "Tạo đơn vị mới" there would restart the wizard.
  const fromWizard = /^https?:\/\/[^/]+\/tao-don-vi(?:[?#]|$)/.test(c.req.header("referer") ?? "");
  return c.html(
    <Layout title="Điều khoản dữ liệu" loggedIn={Boolean(c.var.email)}>
      <PageTitle>Điều khoản dữ liệu</PageTitle>
      <p class="mt-4 text-base text-stone-600">
        Phiên bản {TERMS_VERSION}. Đây là dự án cộng đồng, không chính thức, không thuộc Giáo hội
        hay Ban Hướng dẫn GĐPT nào.
      </p>
      {SECTIONS.map((sec) => (
        <section class="mt-6">
          <h2 class="text-lg font-semibold text-stone-900">{sec.title}</h2>
          {sec.items.map((t) => (
            <p class="mt-2 text-base text-stone-800">{t}</p>
          ))}
        </section>
      ))}
      {c.var.email &&
        (fromWizard ? (
          <p class="mt-6 text-base text-stone-600">Đóng tab này để quay lại bước đang làm.</p>
        ) : (
          <a href="/tao-don-vi" class={`${btnPrimary} mt-6`}>
            Tạo đơn vị mới
          </a>
        ))}
    </Layout>,
  );
});
