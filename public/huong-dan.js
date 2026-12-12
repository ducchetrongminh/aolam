// Search box of the guide index (spec 010): hides rows without the typed words. Without this
// script the box stays hidden and the whole list shows.
(function () {
  var box = document.getElementById("guide-search");
  if (!box) return;
  var fold = function (s) {
    return s
      .toLowerCase()
      .replace(/đ/g, "d")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
  };
  var rows = Array.prototype.slice.call(document.querySelectorAll("[data-guide-row]"));
  var none = document.getElementById("guide-none");
  box.hidden = false;
  box.addEventListener("input", function () {
    var words = fold(box.value).split(/\s+/).filter(Boolean);
    var shown = 0;
    rows.forEach(function (r) {
      var t = fold(r.getAttribute("data-text") || "");
      var ok = words.every(function (w) {
        return t.indexOf(w) !== -1;
      });
      r.hidden = !ok;
      if (ok) shown++;
    });
    none.hidden = shown !== 0;
  });
})();
