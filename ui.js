/* ============================================================
   DUOX Tools Pro — ui.js
   Router hash, drawer sidebar, header wajib (animasi ketik),
   hero, kartu statistik, daftar aktivitas.
   ============================================================ */
"use strict";

(function (D) {
  const $ = D.$, $$ = D.$$;

  /* ---------- definisi rute ---------- */
  const ROUTES = {
    home:     { title: "Dashboard",     sub: "Kotak serbagam DUOX" },
    resolver: { title: "Cek Link",      sub: "Ikuti rantai redirect link pendek" },
    tiktok:   { title: "TikTok DL",     sub: "Unduh video, MP3, sampul & foto" },
    youtube:  { title: "YT Thumbnail",  sub: "Ambil thumbnail YouTube semua resolusi" },
    clean:    { title: "Bersihin Link", sub: "Buang parameter pelacakan" },
    qr:       { title: "QR Code",       sub: "Bikin QR dari teks atau URL" },
  };

  let currentRoute = null;

  function setActiveNav(route) {
    $$(".nav-link").forEach((a) => a.classList.toggle("active", a.dataset.route === route));
  }

  function route() {
    const h = (location.hash || "#/home").replace(/^#\//, "").split("?")[0] || "home";
    const r = ROUTES[h] ? h : "home";
    if (r !== currentRoute) {
      currentRoute = r;
      for (const key of Object.keys(ROUTES)) {
        const v = $("#view-" + key);
        if (v) v.hidden = key !== r;
      }
      $("#pageTitle").textContent = ROUTES[r].title;
      $("#pageSub").textContent = ROUTES[r].sub;
      setActiveNav(r);
      closeDrawer();
      window.scrollTo({ top: 0, behavior: D.REDUCE ? "auto" : "smooth" });
    }
  }
  window.addEventListener("hashchange", route);

  D.go = function (route) { location.hash = "#/" + route; };

  /* ---------- drawer sidebar (mobile) ---------- */
  const sidebar = $("#sidebar");
  const scrim = $("#scrim");
  function openDrawer() {
    sidebar.classList.add("open");
    scrim.hidden = false;
    $("#menuBtn").setAttribute("aria-expanded", "true");
  }
  function closeDrawer() {
    sidebar.classList.remove("open");
    scrim.hidden = true;
    $("#menuBtn").setAttribute("aria-expanded", "false");
  }
  D.openDrawer = openDrawer;
  D.closeDrawer = closeDrawer;

  /* ---------- header wajib: animasi ketik (spec 12.6) ---------- */
  const AUTHOR = "author : SETH QUERY";
  const SALURAN_LABEL = "SALURAN ";
  const SALURAN_TEXT = "\"https://whatsapp.com/channel/0029VbDbBrWAInPkz5Q6kb38\"";
  const TEAM = "> DUOX TEAM";

  function typeInto(node, text, speed) {
    return new Promise((resolve) => {
      let i = 0;
      const timer = setInterval(() => {
        i++;
        node.textContent = text.slice(0, i);
        if (i >= text.length) { clearInterval(timer); resolve(); }
      }, speed);
    });
  }

  function mountHeader() {
    const el = $("#duox-header");
    el.innerHTML =
      '<span class="author"></span>' +
      '<span class="saluran-label"><span class="lbl"></span><span class="saluran-text"></span></span>' +
      '<span class="team"></span><span class="caret">&nbsp;</span>';
    const caret = el.querySelector(".caret");
    const author = el.querySelector(".author");
    const lbl = el.querySelector(".lbl");
    const sal = el.querySelector(".saluran-text");
    const team = el.querySelector(".team");

    if (D.REDUCE) {
      author.textContent = AUTHOR;
      lbl.textContent = SALURAN_LABEL;
      sal.textContent = SALURAN_TEXT;
      team.textContent = TEAM;
      return;
    }

    (async () => {
      await new Promise((r) => setTimeout(r, 250));
      el.style.animation = "hopIn .6s cubic-bezier(.34,1.56,.64,1) both";
      author.appendChild(caret);
      await typeInto(author, AUTHOR, 35);
      await new Promise((r) => setTimeout(r, 120));
      lbl.appendChild(caret);
      await typeInto(lbl, SALURAN_LABEL, 50);
      sal.appendChild(caret);
      await typeInto(sal, SALURAN_TEXT, 20);
      await new Promise((r) => setTimeout(r, 120));
      team.appendChild(caret);
      await typeInto(team, TEAM, 50);
    })();
  }

  /* ---------- hero: huruf muncul satu-satu ---------- */
  function mountHero() {
    const h = $("#heroTitle");
    if (D.REDUCE) return;
    h.innerHTML = h.textContent.split("")
      .map((c, i) => '<span class="ltr" style="animation-delay:' + (0.9 + i * 0.07).toFixed(2) + 's">' +
        (c === " " ? "&nbsp;" : D.esc(c)) + "</span>").join("");
    /* kunci huruf setelah animasi selesai supaya tidak mengulang saat pindah halaman pulang-pergi */
    setTimeout(() => h.classList.add("settled"), 2600);
  }

  /* ---------- kartu statistik: angka naik ---------- */
  function animateCount(el, target) {
    if (D.REDUCE || target === 0) { el.textContent = String(target); return; }
    const t0 = performance.now();
    const dur = 900;
    function tick(t) {
      const k = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(target * eased));
      if (k < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  D.renderStats = function () {
    const s = D.getStats();
    animateCount($("#statResolve"), s.resolve || 0);
    animateCount($("#statTiktok"), s.tiktok || 0);
    animateCount($("#statYt"), s.yt || 0);
    animateCount($("#statQr"), s.qr || 0);
  };

  /* ---------- aktivitas terakhir ---------- */
  D.renderActivity = function () {
    const box = $("#activityBox");
    if (!box) return;
    const list = D.getActivity();
    if (!list.length) {
      box.innerHTML = '<p class="meta">Belum ada aktivitas. Coba salah satu alat — riwayatnya muncul di sini (hanya tersimpan di browser-mu).</p>';
      return;
    }
    box.innerHTML = '<ul class="activity-list">' + list.slice(0, 8).map((a) =>
      "<li data-go=\"" + D.esc(a.route || "home") + "\">" +
      '  <span class="act-icon" aria-hidden="true">' + a.icon + "</span>" +
      '  <span class="act-body"><span class="url">' + D.esc(String(a.detail).slice(0, 72)) + "</span><br>" +
      "  <small>" + D.esc(a.kind) + " • " + D.fmtAgo(a.at) + "</small></span>" +
      "</li>").join("") + "</ul>";
    $$("#activityBox li").forEach((li) =>
      li.addEventListener("click", () => D.go(li.dataset.go)));
  };

  /* ---------- reveal fitur saat scroll ---------- */
  function mountReveal() {
    const items = $$(".reveal");
    if (D.REDUCE || !("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.15 });
    items.forEach((el) => io.observe(el));
  }

  /* ---------- pasang semua event UI ---------- */
  function mount() {
    D.initTheme();
    $("#menuBtn").addEventListener("click", () => {
      sidebar.classList.contains("open") ? closeDrawer() : openDrawer();
    });
    scrim.addEventListener("click", closeDrawer);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDrawer();
    });
    $$(".hero-quick .chip[data-go]").forEach((b) =>
      b.addEventListener("click", () => D.go(b.dataset.go)));

    route();
    mountHeader();
    mountHero();
    D.renderStats();
    D.renderActivity();
    mountReveal();

    $("#clearActivity").addEventListener("click", () => {
      D.clearActivity();
      D.renderActivity();
      D.toast("Aktivitas dikosongkan 🧽");
    });
  }

  D.mountUI = mount;
})(window.DUOX);
