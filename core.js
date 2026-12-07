/* ============================================================
   DUOX Tools Pro — core.js
   Fondasi bersama: util, penyimpanan lokal, tema, toast.
   Semua file memakai namespace global DUOX (bukan ES module
   supaya tetap jalan saat dibuka langsung dari file://).
   ============================================================ */
"use strict";

window.DUOX = window.DUOX || {};

(function (D) {
  /* ---------- util ---------- */
  D.$ = (sel, root) => (root || document).querySelector(sel);
  D.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  D.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  D.REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- toast ---------- */
  let toastTimer = null;
  D.toast = function (msg) {
    const t = D.$("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2400);
  };

  /* ---------- salin ---------- */
  D.copyText = async function (text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      ta.remove();
      return ok;
    }
  };

  /* ---------- fetch dengan batas waktu ---------- */
  D.fetchTimeout = function (url, ms) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    return fetch(url, { signal: ctl.signal }).finally(() => clearTimeout(t));
  };

  /* ---------- unduh file (blob dulu, fallback tab baru) ---------- */
  D.download = async function (url, filename, btn) {
    const old = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Menyiapkan…"; }
    try {
      const r = await D.fetchTimeout(url, 45000);
      if (!r.ok) throw new Error("status " + r.status);
      const b = await r.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
      D.toast("Unduhan dimulai ✏️");
    } catch {
      window.open(url, "_blank", "noopener");
      D.toast("Dibuka di tab baru — simpan dari sana (tahan / Ctrl+S)");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = old; }
    }
  };

  /* ---------- tema ---------- */
  D.initTheme = function () {
    const saved = localStorage.getItem("duox:theme");
    if (saved === "dark" || saved === "light") document.documentElement.dataset.theme = saved;
    D.$("#themeBtn").addEventListener("click", () => {
      const sysDark = matchMedia("(prefers-color-scheme: dark)").matches;
      const cur = document.documentElement.dataset.theme || (sysDark ? "dark" : "light");
      const next = cur === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      localStorage.setItem("duox:theme", next);
      D.toast(next === "dark" ? "Mode gelap ✏️" : "Mode terang ☀️");
    });
  };

  /* ---------- pensil loading ---------- */
  D.startPencil = () => { if (!D.REDUCE) D.$("#pencil").classList.add("on"); };
  D.stopPencil = () => D.$("#pencil").classList.remove("on");

  /* ---------- statistik (localStorage) ---------- */
  const SKEY = "duox:stats:v1";
  D.getStats = function () {
    try { return Object.assign({ resolve: 0, tiktok: 0, yt: 0, clean: 0, qr: 0 }, JSON.parse(localStorage.getItem(SKEY) || "{}")); }
    catch { return { resolve: 0, tiktok: 0, yt: 0, clean: 0, qr: 0 }; }
  };
  D.bumpStat = function (name, n) {
    const s = D.getStats();
    s[name] = (s[name] || 0) + (n || 1);
    try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch {}
  };

  /* ---------- aktivitas terakhir (dashboard) ---------- */
  const AKEY = "duox:activity:v1";
  const AMAX = 40;
  D.pushActivity = function (icon, kind, detail, route) {
    const list = D.getActivity();
    list.unshift({ icon, kind, detail, route, at: Date.now() });
    try { localStorage.setItem(AKEY, JSON.stringify(list.slice(0, AMAX))); } catch {}
  };
  D.getActivity = function () {
    try { return JSON.parse(localStorage.getItem(AKEY) || "[]"); } catch { return []; }
  };
  D.clearActivity = function () {
    try { localStorage.removeItem(AKEY); } catch {}
  };

  /* ---------- riwayat resolver (localStorage) ---------- */
  D.HKEY = "duox:history:v1";
  D.HMAX = 30;
  D.loadHistory = function () {
    try { return JSON.parse(localStorage.getItem(D.HKEY) || "[]"); } catch { return []; }
  };
  D.pushHistory = function (r) {
    const list = [r, ...D.loadHistory().filter((x) => x.input !== r.input)].slice(0, D.HMAX);
    try { localStorage.setItem(D.HKEY, JSON.stringify(list)); } catch {}
  };
  D.clearHistory = function () { try { localStorage.removeItem(D.HKEY); } catch {} };

  /* ---------- util domain ---------- */
  D.registeredDomain = (function () {
    const MULTI = new Set([
      "co.id", "or.id", "web.id", "ac.id", "sch.id", "go.id", "mil.id", "my.id",
      "co.uk", "org.uk", "ac.uk", "gov.uk",
      "com.au", "net.au", "org.au", "co.jp", "or.jp", "ne.jp", "co.in", "co.nz",
      "com.br", "com.mx", "com.sg", "com.my", "com.ph", "com.vn", "com.ar", "com.co",
    ]);
    return function (host) {
      const p = host.split(".");
      if (p.length <= 2) return host;
      if (p.length >= 3 && MULTI.has(p.slice(-2).join("."))) return p.slice(-3).join(".");
      return p.slice(-2).join(".");
    };
  })();

  D.TRACKING = [
    "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id",
    "fbclid", "gclid", "dclid", "msclkid", "mc_cid", "mc_eid", "igshid", "yclid",
    "_hsenc", "_hsmi", "ref_src", "ref_url", "spm",
  ];

  /* normalisasi input (spec 8.1) — hanya http/https, tanpa userinfo, <= 2048 */
  D.normalizeInput = function (raw) {
    let s = String(raw || "").trim();
    if (!s || s.length > 2048) return { err: "URL kosong atau terlalu panjang (> 2048 karakter)." };
    if (!/^([a-z][a-z0-9+.-]*:)?\/\//i.test(s) && !/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s;
    let u;
    try { u = new URL(s); } catch { return { err: "Format URL tidak dikenali." }; }
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      return { err: "Skema \"" + u.protocol.replace(":", "") + "\" tidak didukung — hanya http/https." };
    }
    if (u.username || u.password) return { err: "URL dengan userinfo (user:pass@) tidak diizinkan." };
    if (!u.hostname || /\s/.test(u.hostname)) return { err: "Host tidak valid." };
    u.hash = "";
    return { url: u };
  };

  D.isTikTokHost = (host) => /(^|\.)(tiktok\.com|tiktokv\.com|douyin\.com)$/i.test(host);

  D.cleanUrlOf = function (u) {
    const removed = [];
    const out = new URL(u.href);
    for (const k of [...out.searchParams.keys()]) {
      if (D.TRACKING.includes(k)) { removed.push(k); out.searchParams.delete(k); }
    }
    return { clean: out, removed };
  };

  /* ---------- format kecil ---------- */
  D.fmtNum = function (n) {
    n = Number(n) || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(".", ",") + " jt";
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(".", ",") + " rb";
    return String(n);
  };
  D.fmtDur = (s) => {
    s = Math.round(Number(s) || 0);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  };
  D.slugify = (t) => String(t || "duox").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 40) || "duox";
  D.fmtAgo = (ts) => {
    const m = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (m < 1) return "baru saja";
    if (m < 60) return m + " mnt lalu";
    const h = Math.floor(m / 60);
    if (h < 24) return h + " jam lalu";
    return Math.floor(h / 24) + " hari lalu";
  };

  /* avatar cadangan ala sketsa */
  D.FALLBACK_AVATAR = "data:image/svg+xml;utf8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#f4ecd6" stroke="#1d1b19" stroke-width="3"/><circle cx="32" cy="24" r="10" fill="none" stroke="#1d1b19" stroke-width="3"/><path d="M12 54 Q 32 34 52 54" fill="none" stroke="#1d1b19" stroke-width="3"/></svg>');
})(window.DUOX);
