// The upload screen (spec 013, ADR 0024/0025). The page is rendered by the server (`/tep/<id>/tai-len`)
// with every state hidden; this script shows the right one, compresses on the device, starts the
// session with the Worker, sends the bytes straight to Google and tells the Worker when done.
import { canCompressImage, compressImage } from "/image-compress.js";
import { askOffset, dropSession, formatSize, sendChunks, UploadError } from "/drive-transfer.js";

const root = document.getElementById("du");
if (root) run(root);

function run(root) {
  const $ = (sel) => root.querySelector(sel);
  const field = (n) => $(`[data-f="${n}"]`);
  const show = (name) => {
    for (const s of root.querySelectorAll("[data-s]")) s.hidden = s.dataset.s !== name;
  };
  const input = $("#du-file");
  const startUrl = root.dataset.start;
  const doneUrl = root.dataset.done;

  /** What the user picked and what will be sent. */
  let file = null;
  let kind = "other"; // image | pdf-scan | pdf | other
  let compressed = null; // File from the PDF job
  let keepOriginal = false;
  let pdfJob = null;
  let skipJob = null;
  let send = null; // { file, sessionUrl, driveId, stage }
  let abort = null;

  const level = () => root.querySelector('input[name="level"]:checked')?.value ?? "vua";
  const isPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

  function reset() {
    file = compressed = pdfJob = skipJob = send = abort = null;
    keepOriginal = false;
    input.value = "";
    show("pick");
  }

  function chosen(f) {
    file = f;
    compressed = pdfJob = skipJob = null;
    keepOriginal = false;
    field("name").textContent = f.name;
    field("levels").hidden = true;
    field("pdf").hidden = true;
    if (canCompressImage(f.type)) {
      kind = "image";
      field("meta").textContent = formatSize(f.size);
      field("levels").hidden = false;
      field("lv-goc").textContent = `Giữ nguyên, ${formatSize(f.size)}`;
    } else if (isPdf(f)) {
      kind = "pdf";
      field("meta").textContent = formatSize(f.size);
      inspectPdf(f);
    } else {
      kind = "other";
      field("meta").textContent = `${formatSize(f.size)} · giữ nguyên, không nén`;
    }
    show("file");
  }

  function inspectPdf(f) {
    const state = field("pdf-state");
    const note = field("pdf-note");
    const keep = $('[data-act="keep"]');
    field("pdf").hidden = false;
    state.textContent = "Đang kiểm tra PDF…";
    note.textContent = "";
    keep.hidden = true;
    const skipped = new Promise((r) => {
      skipJob = r;
    });
    pdfJob = (async () => {
      try {
        const { isScanPdf, compressPdf } = await import("/pdf-scan.js");
        if (file !== f) return;
        if (!(await isScanPdf(f))) {
          state.textContent = "PDF chữ, giữ nguyên, không nén.";
          return;
        }
        keep.hidden = false;
        keep.textContent = "Bỏ qua, giữ bản gốc";
        const out = await Promise.race([
          compressPdf(f, "vua", (done, total) => {
            if (file === f) state.textContent = `Đang nén trang ${Math.min(done + 1, total)} / ${total}…`;
          }),
          skipped.then(() => null),
        ]);
        if (file !== f) return;
        if (!out || keepOriginal) {
          state.textContent = "Giữ bản gốc.";
          keep.hidden = true;
        } else if (out === f) {
          state.textContent = "Đã thử nén, không nhỏ hơn bản gốc. Giữ nguyên.";
          keep.hidden = true;
        } else {
          compressed = out;
          state.textContent = `✓ Đã nén: ${formatSize(f.size)} → ${formatSize(out.size)}`;
          note.textContent = "Chữ trong PDF không bôi đen, sao chép được nữa.";
          keep.textContent = `Giữ bản gốc (${formatSize(f.size)})`;
        }
      } catch {
        if (file === f) {
          state.textContent = "Không nén được PDF này, giữ nguyên.";
          keep.hidden = true;
        }
      }
    })();
  }

  $('[data-act="keep"]').addEventListener("click", () => {
    keepOriginal = true;
    compressed = null;
    if (skipJob) skipJob();
    field("pdf-state").textContent = "Giữ bản gốc.";
    field("pdf-note").textContent = "";
    $('[data-act="keep"]').hidden = true;
  });

  const pickFile = () => input.click();
  root.querySelectorAll('[data-act="pick"]').forEach((b) => b.addEventListener("click", pickFile));
  $('[data-act="change"]').addEventListener("click", pickFile);
  input.addEventListener("change", () => input.files[0] && chosen(input.files[0]));
  root.querySelectorAll('[data-act="cancel"]').forEach((b) => b.addEventListener("click", reset));
  $('[data-act="more"]').addEventListener("click", reset);

  function fail(title, text, { lost = false } = {}) {
    field("err-name").textContent = send ? send.file.name : file.name;
    field("err-title").textContent = title;
    field("err-text").textContent = text;
    const rc = field("reconnect");
    if (rc) rc.hidden = !lost;
    show("error");
  }

  async function post(url, body) {
    let res;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        credentials: "same-origin",
      });
    } catch {
      throw new UploadError("Mất kết nối mạng. Bấm thử lại.", "network");
    }
    let data = {};
    try {
      data = await res.json();
    } catch {}
    if (!res.ok) {
      const e = new UploadError(data.error || "Có lỗi, thử lại sau.", data.code === "lost" ? "lost" : "drive");
      e.code = data.code;
      throw e;
    }
    return data;
  }

  const progress = (sent, total) => {
    const pct = Math.floor((sent / total) * 100);
    field("bar").value = pct;
    field("busy-text").textContent = `Đang tải ${formatSize(sent)} / ${formatSize(total)} (${pct}%). Giữ màn hình mở.`;
  };

  async function pick() {
    let out = file;
    if (kind === "image") out = await compressImage(file, level());
    else if (kind === "pdf") {
      field("busy-text").textContent = "Đang chuẩn bị…";
      await pdfJob;
      out = keepOriginal || !compressed ? file : compressed;
    }
    return out;
  }

  /** The whole transfer; safe to call again after a failure: it carries on from where it stopped. */
  async function transfer() {
    abort = new AbortController();
    const { signal } = abort;
    try {
      if (!send) {
        show("busy");
        field("busy-name").textContent = file.name;
        field("bar").value = 0;
        field("busy-text").textContent = "Đang chuẩn bị…";
        const out = await pick();
        send = { file: out, sessionUrl: null, driveId: null, from: 0 };
      } else {
        show("busy");
        field("busy-name").textContent = send.file.name;
      }
      if (!send.driveId) {
        if (!send.sessionUrl) {
          const r = await post(startUrl, {
            name: send.file.name,
            size: send.file.size,
            mime: send.file.type || "application/octet-stream",
          });
          send.sessionUrl = r.sessionUrl;
          send.from = 0;
        } else {
          const state = await askOffset(send.sessionUrl, send.file.size, { signal });
          if (state === null) {
            send.sessionUrl = null; // cannot tell how far it got: start a new session
            return transfer();
          }
          if (state.done) send.driveId = state.driveId;
          else send.from = state;
        }
        if (!send.driveId)
          send.driveId = await sendChunks(send.sessionUrl, send.file, { from: send.from, onProgress: progress, signal });
      }
      field("busy-text").textContent = "Đang lưu…";
      const done = await post(doneUrl, { driveId: send.driveId });
      field("done-name").textContent = done.name || send.file.name;
      send = null;
      show("done");
    } catch (e) {
      if (e && e.name === "AbortError") return;
      if (e instanceof UploadError && e.kind === "gone" && send) {
        send.sessionUrl = null;
        send.driveId = null;
        return fail("Phiên tải lên hết hạn", e.message);
      }
      if (e instanceof UploadError && e.kind === "lost") {
        return fail("⚠ Mất kết nối Drive", "Người quản lý cần kết nối lại. File đang chọn không mất, giữ màn hình này mở hoặc thử lại sau.", { lost: true });
      }
      if (e instanceof UploadError)
        return fail(e.kind === "network" ? "⚠ Mất kết nối mạng" : "✕ Lỗi", e.message);
      return fail("✕ Lỗi", "Có lỗi khi tải lên. Bấm thử lại.");
    }
  }

  $('[data-act="upload"]').addEventListener("click", () => {
    send = null;
    transfer();
  });
  $('[data-act="retry"]').addEventListener("click", () => transfer());
  $('[data-act="abort"]').addEventListener("click", () => {
    if (abort) abort.abort();
    if (send?.sessionUrl) dropSession(send.sessionUrl);
    send = null;
    reset();
  });
  window.addEventListener("beforeunload", (ev) => {
    if (root.querySelector('[data-s="busy"]:not([hidden])')) ev.preventDefault();
  });
}
