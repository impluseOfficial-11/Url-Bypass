/* ============================================================
   DUOX Tools Pro — app.js
   Titik masuk: pasang semua modul.
   ============================================================ */
"use strict";

(function (D) {
  const mounts = [D.mountUI, D.mountResolver, D.mountTikTok, D.mountYouTube, D.mountCleaner, D.mountQR];
  for (const m of mounts) {
    try { m(); } catch (e) { console.error("Gagal memasang modul:", e); }
  }
})(window.DUOX);
