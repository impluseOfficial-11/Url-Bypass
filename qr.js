/* ============================================================
   DUOX Tools Pro — qr.js
   Tool 5: generator QR via api.qrserver.com (CORS terbuka).
   ============================================================ */
"use strict";

(function (D) {
  const $ = D.$;

  D.qrImageUrl = function (text, size) {
    return "https://api.qrserver.com/v1/create-qr-code/?size=" + size + "x" + size + "&margin=2&data=" + encodeURIComponent(text);
  };

  function runQR(text) {
    if (!text) {
      $("#qrStatus").innerHTML = '<div class="card"><p class="note err">⚠ Tulis teks atau URL dulu.</p></div>';
      return;
    }
    const size = Number($("#qrSize").value) || 300;
    const src = D.qrImageUrl(text, size);
    $("#qrStatus").innerHTML =
      '<div class="card qr-box">' +
      "  <h3>QR-mu siap!</h3>" +
      '  <img id="qrImg" alt="QR code dari data: ' + D.esc(text.slice(0, 60)) + '" loading="lazy">' +
      '  <div class="form-row" style="justify-content:center;margin-top:14px">' +
      '    <button class="btn small" id="qrDl" type="button">⬇ Unduh PNG</button>' +
      '    <button class="btn small ghost" id="qrCopy" type="button">Salin teks</button>' +
      "  </div>" +
      '  <p class="meta">' + size + "×" + size + " px • dibuat via api.qrserver.com</p>" +
      "</div>";
    const img = $("#qrImg");
    img.addEventListener("load", () => D.toast("QR jadi ✏️"), { once: true });
    img.src = src;
    $("#qrDl").addEventListener("click", () => D.download(src, "duox-qr-" + size + ".png", $("#qrDl")));
    $("#qrCopy").addEventListener("click", async () => {
      if (await D.copyText(text)) { $("#qrCopy").textContent = "Tersalin!"; D.toast("Teks tersalin ✏️"); }
    });

    D.bumpStat("qr");
    D.pushActivity("🔳", "QR dibuat", text, "qr");
    D.renderActivity();
  }

  /* dipanggil tool lain: lompat ke tab QR, isi teks, langsung buatkan */
  D.goQR = function (text) {
    if (!text) return;
    $("#qrInput").value = text;
    D.go("qr");
    runQR(text);
  };

  D.mountQR = function () {
    $("#qrForm").addEventListener("submit", (e) => {
      e.preventDefault();
      runQR($("#qrInput").value.trim());
    });
  };
})(window.DUOX);
