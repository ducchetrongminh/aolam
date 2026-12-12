// "Lưu bản sao lưu lên Drive" on the export page: fetch the Excel file from our own server and send it
// to Drive like any other upload (spec 013, AC 22). The server picks the name and the folder.
import { postJson, sendChunks, UploadError } from "/drive-transfer.js";

const root = document.getElementById("bk");
if (root) {
  const states = root.querySelectorAll("[data-s]");
  const show = (name) => {
    for (const el of states) el.hidden = el.dataset.s === "idle" ? name === "busy" : el.dataset.s !== name;
  };
  const field = (n) => root.querySelector(`[data-f="${n}"]`);
  let running = false;

  const fail = (title, text) => {
    field("err-title").textContent = title;
    field("err-text").textContent = text;
    show("error");
  };

  async function save() {
    if (running) return;
    running = true;
    show("busy");
    field("bar").value = 0;
    field("busy-text").textContent = "Đang lưu lên Drive… 0%";
    try {
      const res = await fetch(root.dataset.file, { credentials: "same-origin" });
      if (!res.ok) throw new UploadError("Không tạo được tệp Excel. Bấm thử lại.", "drive");
      const file = await res.blob();
      const r = await postJson(root.dataset.start, { size: file.size });
      const id = await sendChunks(r.sessionUrl, file, {
        onProgress: (sent, total) => {
          const pct = Math.floor((sent / total) * 100);
          field("bar").value = pct;
          field("busy-text").textContent = `Đang lưu lên Drive… ${pct}%`;
        },
      });
      const done = await postJson(root.dataset.done, { driveId: id });
      field("done-name").textContent = done.name || "";
      if (done.driveId) {
        const a = field("open");
        a.href = `https://drive.google.com/file/d/${encodeURIComponent(done.driveId)}/view`;
        a.target = "_blank";
        a.rel = "noopener";
      }
      show("done");
    } catch (e) {
      if (e instanceof UploadError && e.code === "lost") fail("⚠ Mất kết nối Drive", "Người quản lý cần kết nối lại Drive.");
      else if (e instanceof UploadError) fail(e.kind === "network" ? "⚠ Mất kết nối mạng" : "✕ Lỗi", e.message);
      else fail("✕ Lỗi", "Có lỗi khi lưu lên Drive. Bấm thử lại.");
    } finally {
      running = false;
    }
  }

  root.addEventListener("click", (ev) => {
    if (ev.target.closest('[data-act="save"]')) save();
  });
}
