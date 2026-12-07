/* ============================================================
   DUOX Tools Pro — cleaner.js
   Tool 4: buang parameter pelacakan. 100% lokal di browser.
   ============================================================ */
"use strict";

(function (D) {
  const $ = D.$, $$ = D.$$;

  function runClean(raw) {
    const norm = D.normalizeInput(raw);
    if (norm.err) {
      $("#cleanStatus").innerHTML = '<div class="card"><p class="note err">⚠ ' + D.esc(norm.err) + "</p></div>";
      return;
    }
    const u = norm.url;
    const { clean, removed } = D.cleanUrlOf(u);
    const kept = [...clean.searchParams.keys()];
    const row = (k) => {
      const v = u.searchParams.get(k) || "";
      return "<li><b>" + D.esc(k) + "</b> = " + D.esc(v.length > 40 ? v.slice(0, 40) + "…" : v) + "</li>";
    };
    $("#cleanStatus").innerHTML =
      '<div class="card">' +
      "  <h3>Hasil pembersihan</h3>" +
      (removed.length
        ? "<p>Parameter pelacakan yang dibuang (" + removed.length + "):</p><ul>" + removed.map(row).join("") + "</ul>" +
          (kept.length ? '<p class="meta">Dipertahankan karena penting: ' + D.esc(kept.join(", ")) + "</p>" : "")
        : '<p class="note">Link ini sudah bersih — tidak ada parameter pelacakan yang perlu dibuang. 👍</p>') +
      '  <p>Link bersih:<br><span class="url" style="word-break:break-all"><b>' + D.esc(clean.href) + "</b></span></p>" +
      '  <div class="form-row">' +
      '    <button class="btn small" data-copy>Salin</button>' +
      '    <button class="btn small ghost" data-qr>QR</button>' +
      '    <a class="btn small ghost" href="' + D.esc(clean.href) + '" target="_blank" rel="noopener noreferrer nofollow">Buka ↗</a>' +
      "  </div>" +
      "</div>";
    $("#cleanStatus [data-copy]").addEventListener("click", async (ev) => {
      if (await D.copyText(clean.href)) { ev.currentTarget.textContent = "Tersalin!"; D.toast("Link bersih tersalin ✏️"); }
    });
    $("#cleanStatus [data-qr]").addEventListener("click", () => D.goQR(clean.href));

    D.bumpStat("clean");
    D.pushActivity("🧹", "Bersihin link", u.href, "clean");
    D.renderActivity();
  }

  D.mountCleaner = function () {
    $("#cleanForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("#cleanInput").value.trim();
      if (v) runClean(v);
    });
    $$("#view-clean .chip[data-fill-clean]").forEach((b) =>
      b.addEventListener("click", () => {
        $("#cleanInput").value = b.dataset.fillClean;
        runClean(b.dataset.fillClean);
      }));
  };
})(window.DUOX);
