// Góp ý / Báo lỗi form (spec 008, ADR 0018). Plain script, loaded only on /gop-y.
// Shrinks each chosen image on the phone (longest side 1280 px, JPEG 0.7 down to 0.5 until
// <= 300 KB) and puts the result in the form; shows the bug-report data before sending.
(function () {
  var MAX_IMAGES = 3, MAX_ORIGINAL = 10 * 1024 * 1024, TARGET = 300 * 1024, HARD = 400000, SIDE = 1280, MAX_BODY = 4000;
  var $ = function (id) { return document.getElementById(id); };
  var form = $("feedback-form"), input = $("images"), addLabel = $("add-image"), addText = $("add-label");
  var thumbs = $("thumbs"), errBox = $("image-error"), body = $("body"), send = $("send");
  if (!form || !input) return;
  var KINDS = {
    gop_y: { field: "Nội dung", hint: "Viết ngắn gọn, tối đa 4000 ký tự.", send: "Gửi góp ý" },
    bao_loi: { field: "Mô tả lỗi", hint: "Bạn đã bấm gì, mong thấy gì và thực tế thấy gì.", send: "Gửi báo lỗi" }
  };
  var kept = []; // { file, name, from, to }
  var pending = 0, waiting = null;

  var mb = function (n) { return (n / 1048576).toFixed(1).replace(".", ",") + " MB"; };
  var size = function (n) { return n >= 1048576 ? mb(n) : Math.max(1, Math.round(n / 1024)) + " KB"; };

  // The browser can run this: show the add button.
  addLabel.hidden = false;

  function showErrors(list) {
    errBox.textContent = "";
    list.forEach(function (t) {
      var s = document.createElement("span");
      s.className = "block";
      s.textContent = "⚠ " + t;
      errBox.appendChild(s);
    });
  }

  function sync() {
    var dt = new DataTransfer();
    kept.forEach(function (k) { if (k.file) dt.items.add(k.file); });
    input.files = dt.files;
    thumbs.textContent = "";
    kept.forEach(function (k, i) {
      var li = document.createElement("li");
      li.className = "flex items-center gap-3 rounded-xl border border-stone-200 p-2";
      var img = document.createElement("span");
      img.className = "size-14 flex-none overflow-hidden rounded-lg bg-stone-100";
      if (k.url) { var im = document.createElement("img"); im.src = k.url; im.alt = ""; im.className = "size-full object-cover"; img.appendChild(im); }
      var txt = document.createElement("span");
      txt.className = "min-w-0 flex-1";
      var n = document.createElement("b");
      n.className = "block truncate text-base font-semibold";
      n.textContent = k.name;
      var st = document.createElement("span");
      st.className = "text-sm text-stone-500";
      st.textContent = k.file ? size(k.from) + " → " + size(k.to) : "Đang thu nhỏ…";
      txt.appendChild(n); txt.appendChild(st);
      var rm = document.createElement("button");
      rm.type = "button";
      rm.className = "inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl px-2 font-semibold underline";
      rm.textContent = "Bỏ";
      rm.setAttribute("aria-label", "Bỏ hình " + k.name);
      rm.onclick = function () { if (k.url) URL.revokeObjectURL(k.url); kept.splice(i, 1); showErrors([]); sync(); };
      li.appendChild(img); li.appendChild(txt); li.appendChild(rm);
      thumbs.appendChild(li);
    });
    var left = MAX_IMAGES - kept.length;
    addText.textContent = left <= 0 ? "Đã đủ 3 hình" : kept.length ? "+ Thêm hình (còn " + left + ")" : "+ Thêm hình";
    addLabel.classList.toggle("opacity-50", left <= 0);
    // Not `disabled`: a disabled field is not sent, and the kept images ride in it.
    addLabel.classList.toggle("pointer-events-none", left <= 0);
    addLabel.setAttribute("aria-disabled", left <= 0 ? "true" : "false");
    input.tabIndex = left <= 0 ? -1 : 0;
  }

  function load(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () { return viaImg(file); });
    }
    return viaImg(file);
  }
  function viaImg(file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); res(im); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error("decode")); };
      im.src = u;
    });
  }
  function toBlob(c, q) { return new Promise(function (res) { c.toBlob(res, "image/jpeg", q); }); }

  function shrink(file) {
    return load(file).then(function (src) {
      var w = src.width, h = src.height, k = Math.min(1, SIDE / Math.max(w, h));
      var c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      var g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); // PNG transparency
      g.drawImage(src, 0, 0, c.width, c.height);
      var q = 0.7;
      return toBlob(c, q).then(function step(b) {
        if (b && b.size > TARGET && q > 0.5) { q = Math.max(0.5, q - 0.1); return toBlob(c, q).then(step); }
        return b;
      });
    });
  }

  input.addEventListener("change", function () {
    var errors = [], files = Array.prototype.slice.call(input.files || []);
    // The browser replaced the list with only the new picks; the old ones live in `kept`.
    var fresh = files.filter(function (f) { return !kept.some(function (k) { return k.file === f; }); });
    fresh.forEach(function (f) {
      if (kept.length >= MAX_IMAGES) { errors.indexOf("Chỉ gửi tối đa 3 hình. Bỏ bớt hình.") < 0 && errors.push("Chỉ gửi tối đa 3 hình. Bỏ bớt hình."); return; }
      if (f.size > MAX_ORIGINAL) { errors.push("Hình " + f.name + " quá lớn, tối đa 10 MB."); return; }
      if (!/^image\//.test(f.type)) { errors.push("Tệp " + f.name + " không phải hình. Chọn hình JPG, PNG hoặc WebP."); return; }
      var rec = { file: null, name: f.name, from: f.size, to: 0, url: URL.createObjectURL(f) };
      kept.push(rec);
      pending++;
      shrink(f).then(function (b) {
        if (!b || b.size > HARD) throw new Error("big");
        rec.file = new File([b], f.name.replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" });
        rec.to = b.size;
      }).catch(function (e) {
        var i = kept.indexOf(rec);
        if (i >= 0) kept.splice(i, 1);
        errors.push(e && e.message === "big" ? "Hình " + f.name + " vẫn quá lớn sau khi thu nhỏ. Chọn hình khác." : "Không đọc được hình " + f.name + ". Chọn hình khác.");
      }).then(function () {
        pending--; showErrors(errors); sync();
        if (pending === 0 && waiting) { var w = waiting; waiting = null; w(); }
      });
    });
    showErrors(errors); sync();
  });

  // Counter
  var count = $("body-count");
  function counter() { count.textContent = "Còn " + (MAX_BODY - body.value.length) + " ký tự"; }
  body.addEventListener("input", counter); counter();

  // Kind: wording and the bug-report data
  var box = $("debug-box"), view = $("debug-view"), hidden = $("debug");
  function read(k, d) { try { return JSON.parse(sessionStorage.getItem(k)) || d; } catch (e) { return d; } }
  function collect() {
    var o = {
      trang: form.elements.tu.value,
      gio: new Date().toISOString(),
      trinh_duyet: navigator.userAgent,
      man_hinh: screen.width + "×" + screen.height,
      cua_so: innerWidth + "×" + innerHeight,
      ngon_ngu: navigator.language
    };
    var e = read("aolam-err", null);
    if (e) o.loi_gan_nhat = e;
    o.yeu_cau_gan_day = read("aolam-req", []);
    return o;
  }
  function kind() { var r = form.querySelector("input[name=kind]:checked"); return r ? r.value : "gop_y"; }
  function onKind() {
    var k = kind(), t = KINDS[k];
    $("body-field").textContent = t.field; $("body-hint").textContent = t.hint; send.textContent = t.send;
    box.hidden = k !== "bao_loi";
    if (k === "bao_loi") { var o = collect(); view.textContent = JSON.stringify(o, null, 2); hidden.value = JSON.stringify(o); }
    else { view.textContent = ""; hidden.value = ""; }
  }
  Array.prototype.forEach.call(form.querySelectorAll("input[name=kind]"), function (r) { r.addEventListener("change", onKind); });
  onKind();

  // Do not send while an image is still being shrunk; show that it is sending.
  form.addEventListener("submit", function (ev) {
    if (pending > 0) { ev.preventDefault(); waiting = function () { form.requestSubmit(); }; }
    send.setAttribute("aria-busy", "true");
    send.style.opacity = "0.7";
  });
  sync();
})();
