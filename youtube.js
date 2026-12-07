/* ============================================================
   DUOX Tools Pro — youtube.js
   Tool 3: YouTube thumbnail. Gambar diambil langsung dari
   server gambar YouTube (i.ytimg.com) tanpa API key; judul &
   penulis via noembed.com (CORS terbuka).
   ============================================================ */
"use strict";

(function (D) {
  const $ = D.$, $$ = D.$$;

  /* ambil ID video dari semua bentuk link YouTube */
  function extractVideoId(raw) {
    const norm = D.normalizeInput(raw);
    if (norm.err) return { err: norm.err };
    const u = norm.url;
    const h = u.hostname.replace(/^www\.|^m\./i, "").toLowerCase();
    const isYt = h === "youtu.be" || h === "youtube.com" || h === "youtube-nocookie.com";
    if (!isYt) return { err: "Ini bukan link YouTube. Contoh: youtu.be/xxxx atau youtube.com/watch?v=xxxx" };
    let id = null;
    if (h === "youtu.be") {
      id = u.pathname.split("/").filter(Boolean)[0];
    } else {
      const v = u.searchParams.get("v");
      if (v) id = v;
      else {
        const parts = u.pathname.split("/").filter(Boolean);
        if (parts.length >= 2 && ["shorts", "embed", "live", "v"].includes(parts[0].toLowerCase())) id = parts[1];
      }
    }
    if (!id || !/^[a-zA-Z0-9_-]{6,20}$/.test(id)) return { err: "ID video tidak ditemukan di link itu. Pakai link watch, shorts, atau youtu.be." };
    return { id };
  }

  D.extractVideoId = extractVideoId; /* diuji otomatis */

  const SIZES = [
    { key: "maxresdefault", label: "Maksimal (1280×720)" },
    { key: "sddefault", label: "SD (640×480)" },
    { key: "hqdefault", label: "HQ (480×360)" },
    { key: "mqdefault", label: "MQ (320×180)" },
  ];

  async function fetchMeta(id) {
    try {
      const r = await D.fetchTimeout("https://noembed.com/embed?url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id), 9000);
      if (!r.ok) return null;
      const j = await r.json();
      if (!j || j.error) return null;
      return { title: j.title || null, author: j.author_name || null };
    } catch { return null; }
  }

  async function runYouTube(raw) {
    const got = extractVideoId(raw);
    if (got.err) {
      $("#ytStatus").innerHTML = '<div class="card"><p class="note err">⚠ ' + D.esc(got.err) + "</p></div>";
      return;
    }
    const id = got.id;
    D.startPencil();
    $("#ytStatus").innerHTML =
      '<div class="skeleton"><div class="sk line w80"></div><div class="sk box"></div><div class="sk box"></div></div>';
    try {
      const meta = await fetchMeta(id);
      const base = "https://i.ytimg.com/vi/" + id + "/";
      const card =
        '<article class="card">' +
        '  <h3>Thumbnail siap!</h3>' +
        (meta && meta.title ? "<p><strong>" + D.esc(meta.title) + "</strong></p>" : "") +
        (meta && meta.author ? '<p class="meta">oleh ' + D.esc(meta.author) + "</p>" : "") +
        '  <p class="meta">ID video: ' + D.esc(id) + "</p>" +
        '  <div class="yt-grid">' +
        SIZES.map((s) => {
          const url = base + s.key + ".jpg";
          return "<figure>" +
            '<img src="' + url + '" alt="Thumbnail ' + s.label + '" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest(\'figure\').style.display=\'none\'">' +
            "<figcaption><span>" + s.label + "</span>" +
            '<button class="btn small ghost" type="button" data-dl="' + url + '" data-fn="duox-' + id + "-" + s.key + '.jpg">⬇</button>' +
            "</figcaption></figure>";
        }).join("") +
        "  </div>" +
        '  <p class="meta">Resolusi "Maksimal" kadang tidak tersedia untuk video lama — kolomnya otomatis disembunyikan.</p>' +
        "</article>";
      $("#ytStatus").innerHTML = card;
      $$("#ytStatus [data-dl]").forEach((btn) =>
        btn.addEventListener("click", () => D.download(btn.dataset.dl, btn.dataset.fn, btn)));
      D.bumpStat("yt");
      D.renderStats();
      D.pushActivity("▶️", "Thumbnail YT", (meta && meta.title ? meta.title : id), "youtube");
      D.renderActivity();
    } catch (e) {
      $("#ytStatus").innerHTML = '<div class="card"><p class="note err">⚠ ' + D.esc(e.message || "Gagal mengambil thumbnail.") + "</p></div>";
    } finally {
      D.stopPencil();
    }
  }

  D.mountYouTube = function () {
    $("#ytForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = $("#ytInput").value.trim();
      if (v) runYouTube(v);
    });
    $$("#view-youtube .chip[data-fill-yt]").forEach((b) =>
      b.addEventListener("click", () => {
        $("#ytInput").value = b.dataset.fillYt;
        runYouTube(b.dataset.fillYt);
      }));
  };
})(window.DUOX);
