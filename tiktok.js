/* ============================================================
   DUOX Tools Pro — tiktok.js
   Tool 2: TikTok downloader via tikwm.com (CORS terbuka).
   Video HD tanpa watermark, video + watermark, MP3, sampul,
   foto slideshow.
   ============================================================ */
"use strict";

(function (D) {
  const $ = D.$, $$ = D.$$;

  function ttButton(label, url, filename, cls) {
    return '<button class="btn small ' + (cls || "") + '" type="button" data-dl="' + D.esc(url) + '" data-fn="' + D.esc(filename) + '">' + D.esc(label) + "</button>";
  }

  async function runTikTok(raw) {
    const norm = D.normalizeInput(raw);
    if (norm.err) {
      $("#tiktokStatus").innerHTML = '<div class="card"><p class="note err">⚠ ' + D.esc(norm.err) + "</p></div>";
      return;
    }
    const u = norm.url;
    if (!D.isTikTokHost(u.hostname)) {
      $("#tiktokStatus").innerHTML =
        '<div class="card"><p class="note err">⚠ Ini bukan link TikTok. Contoh yang benar: <b>vt.tiktok.com/ZShx…</b>, <b>tiktok.com/@user/video/123…</b>, atau link photo <b>tiktok.com/@user/photo/…</b></p></div>';
      return;
    }
    D.startPencil();
    $("#tiktokStatus").innerHTML =
      '<div class="skeleton"><div class="sk line w80"></div><div class="sk line w60"></div><div class="sk box"></div><div class="sk line w60"></div></div>';
    try {
      const r = await D.fetchTimeout("https://www.tikwm.com/api/?url=" + encodeURIComponent(u.href) + "&hd=1", 20000);
      if (!r.ok) throw new Error("tikwm merespons " + r.status);
      const j = await r.json();
      if (j.code !== 0 || !j.data) throw new Error(j.msg || "Video tidak ditemukan.");
      const d = j.data;
      const a = d.author || {};
      const isPhoto = Array.isArray(d.images) && d.images.length > 0;
      const slug = D.slugify(d.title);

      const stats = [
        "⏱ " + D.fmtDur(d.duration),
        "▶ " + D.fmtNum(d.play_count) + " tayang",
        "❤ " + D.fmtNum(d.digg_count),
        "💬 " + D.fmtNum(d.comment_count),
        "🔁 " + D.fmtNum(d.share_count),
      ].join(" • ");

      let actions = "";
      if (!isPhoto) {
        if (d.hdplay) actions += ttButton("🎬 Video HD tanpa watermark", d.hdplay, slug + "-hd.mp4", "green");
        if (d.play) actions += ttButton("🎬 Video tanpa watermark", d.play, slug + ".mp4", "");
        if (d.wmplay) actions += ttButton("🎬 Video + watermark", d.wmplay, slug + "-wm.mp4", "ghost");
      }
      if (d.music) actions += ttButton("🎵 MP3 / audio", d.music, slug + ".mp3", "red");
      if (d.cover) actions += ttButton("🖼 Sampul / cover", d.cover, slug + "-cover.jpg", "ghost");
      if (isPhoto) actions += '<button class="btn small green" type="button" id="ttAllPhotos">⬇ Unduh semua foto (' + d.images.length + ")</button>";

      $("#tiktokStatus").innerHTML =
        '<article class="card">' +
        '  <h3>Siap diunduh!</h3>' +
        '  <div class="tt-author">' +
        (a.avatar
          ? '<img src="' + D.esc(a.avatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.src=this.dataset.fb" data-fb=\'' + D.FALLBACK_AVATAR + "'>"
          : '<img src="' + D.FALLBACK_AVATAR + '" alt="">') +
        '    <div><strong>' + D.esc(a.nickname || "Tanpa nama") + '</strong><br><span class="meta">@' + D.esc(a.unique_id || "-") + "</span></div>" +
        "  </div>" +
        '  <p class="url">' + D.esc(d.title || "(tanpa judul)") + "</p>" +
        '  <p class="meta">' + stats + (isPhoto ? " • 📸 postingan foto" : "") + "</p>" +
        (d.cover && !isPhoto
          ? '<img class="tt-cover" src="' + D.esc(d.origin_cover || d.cover) + '" alt="Sampul video" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display=\'none\'">'
          : "") +
        (isPhoto
          ? '<div class="img-grid">' + d.images.map((im, i) =>
              '<figure><img src="' + D.esc(im) + '" alt="Foto ' + (i + 1) + '" loading="lazy" referrerpolicy="no-referrer"></figure>').join("") + "</div>"
          : "") +
        '  <div class="tt-actions">' + actions + "</div>" +
        '  <p class="meta" style="margin-top:12px">Kalau unduhan tidak jalan otomatis, tombol membuka file di tab baru — simpan dari sana. Layanan pihak ketiga: tikwm.com.</p>' +
        "</article>";

      $$("#tiktokStatus [data-dl]").forEach((btn) => {
        btn.addEventListener("click", () => {
          D.download(btn.dataset.dl, btn.dataset.fn, btn);
          D.pushActivity("🎵", "TikTok DL", d.title || u.href, "tiktok");
          D.renderActivity();
        });
      });

      const allBtn = $("#ttAllPhotos");
      if (allBtn) {
        allBtn.addEventListener("click", async () => {
          for (let i = 0; i < d.images.length; i++) {
            await D.download(d.images[i], slug + "-foto-" + (i + 1) + ".jpg", allBtn);
            await new Promise((r2) => setTimeout(r2, 500));
          }
        });
      }

      D.bumpStat("tiktok");
      D.renderStats();
    } catch (e) {
      $("#tiktokStatus").innerHTML =
        '<div class="card"><p class="note err">⚠ ' + D.esc(e.message || "Gagal mengambil video.") +
        '<br><span class="meta">Coba lagi sebentar — layanan unduhan publik punya batas ±1 permintaan/detik.</span></p></div>';
    } finally {
      D.stopPencil();
    }
  }

  D.runTikTok = runTikTok;

  D.mountTikTok = function () {
    $("#tiktokForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("#ttInput").value.trim();
      if (v) runTikTok(v);
    });
  };
})(window.DUOX);
